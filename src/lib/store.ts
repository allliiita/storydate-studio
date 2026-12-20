import 'server-only';
import { put, get, list } from '@vercel/blob';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Project, ProjectSummary } from './types';

/** 有 BLOB_READ_WRITE_TOKEN 时用 Vercel Blob（私有）；本地开发没有时退回到 .data 目录。 */
const useBlob = !!process.env.BLOB_READ_WRITE_TOKEN;
const LOCAL = path.join(process.cwd(), '.data');

async function writeFile(p: string, body: Buffer | string, contentType: string) {
  if (useBlob) {
    await put(p, body, { access: 'private', allowOverwrite: true, addRandomSuffix: false, contentType });
    return;
  }
  const f = path.join(LOCAL, p);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, body);
}

export async function readFile(p: string): Promise<{ data: Buffer; contentType: string } | null> {
  if (useBlob) {
    const r = await get(p, { access: 'private', useCache: false });
    if (!r || !r.stream) return null;
    const data = Buffer.from(await new Response(r.stream).arrayBuffer());
    return { data, contentType: r.blob.contentType || 'application/octet-stream' };
  }
  try {
    const data = await fs.readFile(path.join(LOCAL, p));
    return { data, contentType: p.endsWith('.json') ? 'application/json' : p.endsWith('.jpg') ? 'image/jpeg' : 'image/png' };
  } catch {
    return null;
  }
}

export async function loadProject(id: string): Promise<Project | null> {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return null;
  const r = await readFile(`projects/${id}.json`);
  return r ? (JSON.parse(r.data.toString('utf8')) as Project) : null;
}

export async function saveProject(p: Project) {
  p.updatedAt = new Date().toISOString();
  await writeFile(`projects/${p.id}.json`, JSON.stringify(p), 'application/json');
}

export async function listProjects(): Promise<ProjectSummary[]> {
  const ids: string[] = [];
  if (useBlob) {
    let cursor: string | undefined;
    do {
      const r = await list({ prefix: 'projects/', cursor, limit: 1000 });
      for (const b of r.blobs) ids.push(b.pathname.replace('projects/', '').replace('.json', ''));
      cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
  } else {
    try {
      for (const f of await fs.readdir(path.join(LOCAL, 'projects'))) ids.push(f.replace('.json', ''));
    } catch { /* empty */ }
  }
  const out: ProjectSummary[] = [];
  for (const id of ids) {
    const p = await loadProject(id);
    if (p) out.push({ id, title: p.story.title || '（未命名故事）', updatedAt: p.updatedAt });
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveImage(projectId: string, imageId: string, data: Uint8Array, mediaType: string) {
  const ext = mediaType.includes('jpeg') ? 'jpg' : 'png';
  const p = `images/${projectId}/${imageId}.${ext}`;
  await writeFile(p, Buffer.from(data), mediaType);
  return p;
}
