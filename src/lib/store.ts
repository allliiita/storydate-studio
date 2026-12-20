import 'server-only';
import { put, get, list, del, BlobPreconditionFailedError } from '@vercel/blob';
import { after } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Project, ProjectSummary } from './types';
import { projectSummary } from './summary';

/**
 * 有 BLOB_READ_WRITE_TOKEN 时用 Vercel Blob（私有）；本地开发没有时退回到 .data 目录。
 *
 * 文件布局：
 *   projects/{id}.json   项目完整状态（每次保存整体覆盖，带版本号 rev 防止多人同时写互相覆盖）
 *   meta/{id}.json       项目摘要（标题、进度、封面缩略图），首页列表只读这个，快
 *   images/{id}/{imageId}.{ext}  生成的图片，永不覆盖
 */
const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
const LOCAL = path.join(process.cwd(), '.data');

/** 别人在你读取之后已经保存过：需要重新读取再改 */
export class ConflictError extends Error {}

async function writeFile(p: string, body: Buffer | string, contentType: string, ifMatch?: string) {
  if (useBlob) {
    try {
      await put(p, body, { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType, ...(ifMatch ? { ifMatch } : {}) });
    } catch (e) {
      if (e instanceof BlobPreconditionFailedError) throw new ConflictError('项目刚被别人修改过');
      throw e;
    }
    return;
  }
  const f = path.join(LOCAL, p);
  await fs.mkdir(path.dirname(f), { recursive: true });
  // 先写临时文件再改名，读的人永远不会读到写了一半的文件
  const tmp = `${f}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await fs.writeFile(tmp, body);
  await fs.rename(tmp, f);
}

export async function readFile(p: string): Promise<{ data: Buffer; contentType: string; etag?: string } | null> {
  if (useBlob) {
    const r = await get(p, { access: 'private', useCache: false });
    if (!r || !r.stream) return null;
    const data = Buffer.from(await new Response(r.stream).arrayBuffer());
    return { data, contentType: r.blob.contentType || 'application/octet-stream', etag: r.blob.etag };
  }
  try {
    const data = await fs.readFile(path.join(LOCAL, p));
    const contentType = p.endsWith('.json') ? 'application/json' : p.endsWith('.jpg') ? 'image/jpeg' : p.endsWith('.webp') ? 'image/webp' : 'image/png';
    return { data, contentType };
  } catch {
    return null;
  }
}

/** 老项目没有 rev 字段时补上 */
function normalize(p: Project): Project {
  p.rev ??= 0;
  return p;
}

export async function loadProject(id: string): Promise<Project | null> {
  return (await loadProjectForWrite(id))?.project ?? null;
}

/** 读取项目，同时拿到存储版本标记，保存时用来检测冲突 */
export async function loadProjectForWrite(id: string): Promise<{ project: Project; etag?: string } | null> {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return null;
  const r = await readFile(`projects/${id}.json`);
  return r ? { project: normalize(JSON.parse(r.data.toString('utf8')) as Project), etag: r.etag } : null;
}

/**
 * 保存项目。传 etag/expectRev 时只有在存储里的版本仍是你读到的那个时才写入，否则抛 ConflictError。
 *
 * Blob 模式：先用 ifMatch 做原子的条件写入。Blob 的 etag 在刚写完的几秒内可能还没更新，
 * 会误报“冲突”；这时再读一次真实的 rev，确认确实没人改过就直接写入，真有人改过才报冲突。
 * 本地模式：同一项目的“检查版本 + 写入”串行执行。
 */
const localLocks = new Map<string, Promise<unknown>>();
export async function saveProject(p: Project, opts: { etag?: string; expectRev?: number } = {}) {
  const baseRev = opts.expectRev;
  p.rev = (p.rev ?? 0) + 1;
  p.updatedAt = new Date().toISOString();
  if (useBlob) {
    try {
      await doSave(p, opts.etag);
    } catch (e) {
      if (!(e instanceof ConflictError) || baseRev === undefined) throw e;
      const cur = await loadProject(p.id);
      if (!cur || (cur.rev ?? 0) !== baseRev) throw e; // 真的有人改过：交给上层重放
      await doSave(p); // 误报：没人改过，直接写
    }
    return;
  }
  const prev = localLocks.get(p.id) ?? Promise.resolve();
  const run = prev.catch(() => {}).then(async () => {
    if (baseRev !== undefined) {
      const cur = await loadProject(p.id);
      if (cur && (cur.rev ?? 0) !== baseRev) throw new ConflictError('项目刚被别人修改过');
    }
    await doSave(p);
  });
  localLocks.set(p.id, run);
  return run;
}

async function doSave(p: Project, etag?: string) {
  await writeFile(`projects/${p.id}.json`, JSON.stringify(p), 'application/json', etag);
  // 首页摘要放到响应之后再写，不拖慢操作；失败也不影响主数据（列表会自动回退到读完整项目）
  const meta = JSON.stringify(projectSummary(p));
  const writeMeta = () => writeFile(`meta/${p.id}.json`, meta, 'application/json').catch(() => {});
  try {
    after(writeMeta);
  } catch {
    await writeMeta(); // 不在请求上下文里（例如脚本）时直接写
  }
}

async function listIds(prefix: string): Promise<string[]> {
  const ids: string[] = [];
  if (useBlob) {
    let cursor: string | undefined;
    do {
      const r = await list({ prefix, cursor, limit: 1000 });
      for (const b of r.blobs) ids.push(b.pathname.slice(prefix.length).replace(/\.json$/, ''));
      cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
  } else {
    try {
      for (const f of await fs.readdir(path.join(LOCAL, prefix))) ids.push(f.replace(/\.json$/, ''));
    } catch { /* empty */ }
  }
  return ids;
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const ids = await listIds('projects/');
  const out = await Promise.all(
    ids.map(async (id) => {
      const m = await readFile(`meta/${id}.json`);
      if (m) return JSON.parse(m.data.toString('utf8')) as ProjectSummary;
      // 旧项目还没有摘要：读完整项目并补写摘要
      const p = await loadProject(id);
      if (!p) return null;
      const s = projectSummary(p);
      await writeFile(`meta/${id}.json`, JSON.stringify(s), 'application/json').catch(() => {});
      return s;
    }),
  );
  return (out.filter(Boolean) as ProjectSummary[]).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** 删除项目：项目文件、摘要和它的全部图片 */
export async function deleteProject(id: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return;
  if (useBlob) {
    const paths: string[] = [`projects/${id}.json`, `meta/${id}.json`];
    for (const prefix of [`images/${id}/`, `thumbs/${id}/`]) {
      let cursor: string | undefined;
      do {
        const r = await list({ prefix, cursor, limit: 1000 });
        paths.push(...r.blobs.map((b) => b.pathname));
        cursor = r.hasMore ? r.cursor : undefined;
      } while (cursor);
    }
    for (let i = 0; i < paths.length; i += 500) await del(paths.slice(i, i + 500));
    return;
  }
  await fs.rm(path.join(LOCAL, 'projects', `${id}.json`), { force: true });
  await fs.rm(path.join(LOCAL, 'meta', `${id}.json`), { force: true });
  await fs.rm(path.join(LOCAL, 'images', id), { recursive: true, force: true });
  await fs.rm(path.join(LOCAL, 'thumbs', id), { recursive: true, force: true });
}

export async function saveImage(projectId: string, imageId: string, data: Uint8Array, mediaType: string) {
  const ext = mediaType.includes('jpeg') ? 'jpg' : 'png';
  const p = `images/${projectId}/${imageId}.${ext}`;
  await writeFile(p, Buffer.from(data), mediaType);
  await makeThumb(p, Buffer.from(data)).catch(() => {}); // 缩略图失败不影响原图，读取时会再补
  return p;
}

/** 列表里显示用的小图：宽 480 的 webp，通常只有原图的 1/10 大小 */
export const THUMB_WIDTH = 480;
const thumbPath = (p: string) => `thumbs/${p.replace(/^images\//, '').replace(/\.[a-z]+$/, '')}.webp`;

async function makeThumb(p: string, data: Buffer): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const out = await sharp(data).resize({ width: THUMB_WIDTH, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  await writeFile(thumbPath(p), out, 'image/webp');
  return out;
}

/** 读缩略图；旧图还没有缩略图时现做一张并存起来 */
export async function readThumb(p: string): Promise<{ data: Buffer; contentType: string } | null> {
  const t = await readFile(thumbPath(p));
  if (t) return { data: t.data, contentType: 'image/webp' };
  const orig = await readFile(p);
  if (!orig) return null;
  try {
    return { data: await makeThumb(p, orig.data), contentType: 'image/webp' };
  } catch {
    return orig;
  }
}
