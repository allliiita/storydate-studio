import 'server-only';
import { nanoid } from 'nanoid';
import type { Aspect, Character, ImageRecord, Project, Shot } from './types';
import * as P from './prompts';
import { DEFAULT_IMAGE_MODEL, IMAGE_MODELS, TEXT_MODEL, deepseekJson, generateOneImage, type RefImage } from './models';
import { readFile, saveImage } from './store';
import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * 付费调用的“只调一次”记录：如果保存时发现项目被别人同时改过，服务器会读取最新项目重放这次操作，
 * 这时已经生成好的图、已经拿到的 DeepSeek 结果直接复用，绝不再花第二次钱。
 */
export const paidCalls = new AsyncLocalStorage<{ results: unknown[]; i: number }>();
async function once<T>(fn: () => Promise<T>): Promise<T> {
  const m = paidCalls.getStore();
  if (!m) return fn();
  const i = m.i++;
  if (i < m.results.length) return m.results[i] as T;
  const r = await fn();
  m.results[i] = r;
  return r;
}

export class GateError extends Error {}
const gate = (cond: unknown, msg: string) => {
  if (!cond) throw new GateError(msg);
};

export function newProject(): Project {
  const now = new Date().toISOString();
  return {
    id: nanoid(12),
    createdAt: now,
    updatedAt: now,
    imageModel: DEFAULT_IMAGE_MODEL,
    story: { title: '', synopsis: '', setting: '', genre: '', script: '', confirmed: false },
    style: { locked: false, history: [] },
    characters: [],
    scenes: [],
    storyboard: { requirement: '', shots: [] },
    cover: { candidates: [], overlay: { fontSize: 44, color: '#ffffff', shadow: true, topPct: 12 } },
    images: {},
    llmCalls: [],
  };
}

// ───────── 门禁（服务器端强制，前端只是同步禁用按钮） ─────────
export function gates(p: Project) {
  const style = P.getStyleById(p.style.presetId);
  const allCharsLocked = p.characters.length > 0 && p.characters.every((c) => c.locked);
  return {
    storyOk: p.story.confirmed,
    styleLocked: p.story.confirmed && p.style.locked && !!style,
    allCharsLocked: p.style.locked && allCharsLocked,
    canScenes: p.style.locked && allCharsLocked,
    canStoryboard: p.style.locked && allCharsLocked,
  };
}

const findChar = (p: Project, id: string) => {
  const c = p.characters.find((x) => x.id === id);
  gate(c, '角色不存在');
  return c!;
};
const lockedStyle = (p: Project) => {
  gate(p.style.locked, '画风未锁定：请先在「画风确认」确认并锁定画风');
  return P.getStyleById(p.style.presetId)!;
};

async function loadRef(p: Project, imageId: string | undefined, label: string): Promise<{ ref: RefImage; meta: { label: string; imageId: string } } | null> {
  if (!imageId) return null;
  const rec = p.images[imageId];
  if (!rec) return null;
  const f = await readFile(rec.path);
  if (!f) return null;
  return { ref: { label, data: new Uint8Array(f.data), mediaType: f.contentType }, meta: { label, imageId } };
}

/** 生成并登记 1 张图：参考图实传 + 编号说明 + 完整快照。 */
async function produce(
  p: Project,
  args: {
    kind: ImageRecord['kind'];
    ownerId?: string;
    prompt: string;
    refs: Array<{ imageId?: string; label: string }>;
    aspect: Aspect;
    mode?: 'generate' | 'edit';
    parentId?: string;
  },
): Promise<ImageRecord> {
  const loaded = (await Promise.all(args.refs.map((r) => loadRef(p, r.imageId, r.label)))).filter(Boolean) as Array<{
    ref: RefImage;
    meta: { label: string; imageId: string };
  }>;
  const refText = P.referenceLines(loaded.map((l) => l.meta));
  const body = `${args.prompt}\n${P.NO_TEXT_RULE}`;
  const finalPrompt = refText ? `${refText}\n\n${body}` : body;
  const { id, path } = await once(async () => {
    const out = await generateOneImage({ modelId: p.imageModel, text: finalPrompt, refs: loaded.map((l) => l.ref), aspect: args.aspect });
    const id = nanoid(10);
    return { id, path: await saveImage(p.id, id, out.data, out.mediaType) };
  });
  const rec: ImageRecord = {
    id,
    path,
    kind: args.kind,
    ownerId: args.ownerId,
    mode: args.mode ?? 'generate',
    parentId: args.parentId,
    finalPrompt,
    refs: loaded.map((l) => l.meta),
    model: p.imageModel,
    aspect: args.aspect,
    styleId: p.style.presetId || '',
    createdAt: new Date().toISOString(),
    estCostUsd: IMAGE_MODELS.find((m) => m.id === p.imageModel.replace(/^google\//, ''))?.estUsd ?? 0,
  };
  p.images[id] = rec;
  return rec;
}

const styleRef = (p: Project) => ({ imageId: p.style.lookdevImageId, label: 'style reference (look, color, rendering only; not the content)' });
const charRef = (c: Character) => {
  const sheet = c.sheets.find((s) => s.confirmed && s.imageId);
  return { imageId: sheet?.imageId ?? c.portraitImageId, label: `character ${c.name}` };
};
const charPromptInfo = (c: Character) => ({ name: c.name, appearance: c.appearance, dna: c.useDna ? c.dna?.block : undefined });

/** 从分镜文字里识别 <角色名>（vimax 写法），映射到角色 id */
function detectCharacters(p: Project, text: string): string[] {
  const names = [...text.matchAll(/<([^<>]+)>/g)].map((m) => m[1].trim());
  return p.characters.filter((c) => names.includes(c.name)).map((c) => c.id);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Action = { type: string; [k: string]: any };

export async function applyAction(p: Project, a: Action): Promise<void> {
  const g = gates(p);
  switch (a.type) {
    // ───── 故事卡
    case 'updateStory':
      gate(!p.story.confirmed, '故事卡已确认，需先点「修改故事卡」');
      Object.assign(p.story, pick(a.story, ['title', 'synopsis', 'setting', 'genre', 'script', 'lookMood']));
      return;
    case 'confirmStory':
      gate(p.story.title.trim() && p.story.synopsis.trim(), '标题和简介不能为空');
      p.story.confirmed = true;
      return;
    case 'unconfirmStory':
      p.story.confirmed = false;
      return;
    case 'setImageModel':
      gate(IMAGE_MODELS.some((m) => m.id === a.modelId), '未知模型');
      p.imageModel = a.modelId;
      return;

    // ───── 画风
    case 'selectStyle':
      gate(g.storyOk, '请先确认故事卡');
      gate(!p.style.locked, '画风已锁定，如需更换请先解锁');
      gate(P.STYLE_PRESETS.some((s) => s.id === a.presetId), '画风不存在或已隐藏');
      p.style.presetId = a.presetId;
      p.style.lookdevImageId = undefined;
      return;
    case 'generateLookdev': {
      gate(g.storyOk, '请先确认故事卡');
      gate(!p.style.locked, '画风已锁定');
      const style = P.getStyleById(p.style.presetId);
      gate(style, '请先选择画风');
      const prompt = P.appendStyleNegative(
        P.buildStyleBiblePrompt({ styleKeywords: style!.promptFragment, genre: p.story.genre, moodHint: p.story.lookMood?.trim() || p.story.synopsis }),
        style,
      );
      const rec = await produce(p, { kind: 'lookdev', prompt, refs: [], aspect: '2:3' });
      p.style.lookdevImageId = rec.id;
      return;
    }
    case 'lockStyle':
      gate(p.style.presetId && p.style.lookdevImageId, '请先生成画风确认图');
      p.style.locked = true;
      p.style.history.push({ presetId: p.style.presetId!, lookdevImageId: p.style.lookdevImageId, lockedAt: new Date().toISOString() });
      return;
    case 'unlockStyle': {
      gate(p.style.locked, '画风未锁定');
      p.style.locked = false;
      const last = p.style.history[p.style.history.length - 1];
      if (last) last.unlockedAt = new Date().toISOString();
      return;
    }

    // ───── 角色
    case 'addCharacter':
      p.characters.push({ id: nanoid(8), name: a.name || '新角色', appearance: '', appearanceConfirmed: false, useDna: false, portraitConfirmed: false, sheets: [], locked: false });
      return;
    case 'deleteCharacter': {
      const c = findChar(p, a.id);
      gate(!c.locked, '角色已锁定');
      p.characters = p.characters.filter((x) => x.id !== a.id);
      return;
    }
    case 'updateCharacter': {
      const c = findChar(p, a.id);
      gate(!c.appearanceConfirmed, '外貌已确认，需先「修改外貌」（会同时撤销定妆照与设定图的确认）');
      if (typeof a.name === 'string') c.name = a.name;
      if (typeof a.appearance === 'string') c.appearance = a.appearance;
      return;
    }
    case 'confirmAppearance': {
      const c = findChar(p, a.id);
      gate(c.name.trim() && c.appearance.trim(), '角色名和外貌描述不能为空');
      c.appearanceConfirmed = true;
      return;
    }
    case 'unconfirmAppearance': {
      const c = findChar(p, a.id);
      gate(!c.locked, '角色已锁定，请先解锁角色');
      c.appearanceConfirmed = false;
      c.portraitConfirmed = false;
      c.sheets.forEach((s) => (s.confirmed = false));
      return;
    }
    case 'generatePortrait': {
      const style = lockedStyle(p);
      const c = findChar(p, a.id);
      gate(c.appearanceConfirmed, '请先确认外貌描述');
      gate(!c.portraitConfirmed, '定妆照已确认');
      const prompt = P.appendStyleNegative(P.buildPortraitPrompt(c.name, c.appearance, style), style);
      const rec = await produce(p, { kind: 'portrait', ownerId: c.id, prompt, refs: [styleRef(p)], aspect: '2:3' });
      c.portraitImageId = rec.id;
      return;
    }
    case 'confirmPortrait': {
      const c = findChar(p, a.id);
      gate(c.portraitImageId, '还没有定妆照');
      c.portraitConfirmed = true;
      return;
    }
    case 'unconfirmPortrait': {
      const c = findChar(p, a.id);
      gate(!c.locked, '角色已锁定，请先解锁角色');
      c.portraitConfirmed = false;
      c.sheets.forEach((s) => (s.confirmed = false));
      return;
    }
    case 'extractDna': {
      const c = findChar(p, a.id);
      gate(c.portraitConfirmed, '请先确认定妆照');
      const src = c.sheets.find((s) => s.confirmed && s.imageId)?.imageId ?? c.portraitImageId!;
      const f = await readFile(p.images[src].path);
      gate(f, '图片读取失败');
      const { json, usage } = await once(() => deepseekJson({
        system: P.DNA_SYSTEM_PROMPT,
        user: '',
        images: [{ data: new Uint8Array(f!.data), mediaType: f!.contentType }],
      }));
      const signature = P.normalizeSignature(json);
      c.dna = { signature: signature as Record<string, string>, block: P.buildPromptBlock(c.name, signature) };
      p.llmCalls.push({ id: nanoid(8), purpose: 'dna', model: TEXT_MODEL, createdAt: new Date().toISOString(), promptTokens: usage?.prompt_tokens, completionTokens: usage?.completion_tokens });
      return;
    }
    case 'setUseDna': {
      const c = findChar(p, a.id);
      gate(!c.locked, '角色已锁定');
      c.useDna = !!a.value && !!c.dna?.block;
      return;
    }
    case 'addSheet': {
      const c = findChar(p, a.charId);
      gate(!c.locked, '角色已锁定');
      c.sheets.push({ id: nanoid(8), kind: a.kind === 'turnaround' ? 'turnaround' : 'ds', title: a.title || '设定图', values: {}, viewId: a.viewId, aspect: '2:3', confirmed: false });
      return;
    }
    case 'updateSheet': {
      const c = findChar(p, a.charId);
      const s = c.sheets.find((x) => x.id === a.sheetId);
      gate(s && !s.confirmed, '设定图已确认，不能修改');
      if (a.values) s!.values = { ...a.values };
      if (a.title) s!.title = a.title;
      if (a.viewId) s!.viewId = a.viewId;
      if (a.aspect === '2:3' || a.aspect === '16:9') s!.aspect = a.aspect;
      return;
    }
    case 'deleteSheet': {
      const c = findChar(p, a.charId);
      gate(!c.locked, '角色已锁定');
      c.sheets = c.sheets.filter((x) => x.id !== a.sheetId);
      return;
    }
    case 'generateSheet': {
      const style = lockedStyle(p);
      const c = findChar(p, a.charId);
      gate(c.portraitConfirmed, '请先确认定妆照');
      const s = c.sheets.find((x) => x.id === a.sheetId);
      gate(s && !s.confirmed, '设定图不存在或已确认');
      const prompt =
        s!.kind === 'turnaround'
          ? P.buildTurnaroundPrompt(c.name, c.appearance, s!.viewId || 'front', style)
          : P.buildSheetPrompt({ ...s!.values, style: style.promptFragment, l2s0: c.appearance });
      const rec = await produce(p, {
        kind: 'sheet',
        ownerId: c.id,
        prompt: P.appendStyleNegative(prompt, style),
        refs: [styleRef(p), { imageId: c.portraitImageId, label: `character ${c.name} (confirmed portrait)` }],
        aspect: s!.aspect,
      });
      s!.imageId = rec.id;
      return;
    }
    case 'confirmSheet': {
      const c = findChar(p, a.charId);
      const s = c.sheets.find((x) => x.id === a.sheetId);
      gate(s?.imageId, '还没有生成图片');
      s!.confirmed = true;
      return;
    }
    case 'unconfirmSheet': {
      const c = findChar(p, a.charId);
      gate(!c.locked, '角色已锁定，请先解锁角色');
      const s = c.sheets.find((x) => x.id === a.sheetId);
      if (s) s.confirmed = false;
      return;
    }
    case 'lockCharacter': {
      const c = findChar(p, a.id);
      gate(c.portraitConfirmed, '请先确认定妆照');
      gate(c.sheets.some((s) => s.confirmed), '至少需要确认 1 张角色设定图');
      c.locked = true;
      return;
    }
    case 'unlockCharacter':
      findChar(p, a.id).locked = false;
      return;

    // ───── 场景
    case 'addScene':
      p.scenes.push({ id: nanoid(8), name: a.name || '新场景', values: {}, confirmed: false });
      return;
    case 'updateScene': {
      const s = p.scenes.find((x) => x.id === a.id);
      gate(s && !s.confirmed, '场景已确认，不能修改');
      if (typeof a.name === 'string') s!.name = a.name;
      if (a.values) s!.values = { ...a.values };
      return;
    }
    case 'deleteScene':
      p.scenes = p.scenes.filter((x) => x.id !== a.id || x.confirmed);
      return;
    case 'generateScene': {
      const style = lockedStyle(p);
      gate(g.canScenes, '请先锁定全部角色（角色定妆与设定图需确认）');
      const s = p.scenes.find((x) => x.id === a.id);
      gate(s && !s.confirmed, '场景不存在或已确认');
      const missing = P.parseSceneSlots().filter((k) => !k.startsWith('有真实参考才填写') && !(s!.values[k] || '').trim());
      gate(!missing.length, `场景模板的必填项还没填（Toonflow 原文规则：{…} 必填）：${missing.join('；')}`);
      const prompt = P.appendStyleNegative(P.buildScenePrompt(s!.values, style), style);
      const rec = await produce(p, { kind: 'scene', ownerId: s!.id, prompt, refs: [styleRef(p)], aspect: '2:3' });
      s!.imageId = rec.id;
      return;
    }
    case 'confirmScene': {
      const s = p.scenes.find((x) => x.id === a.id);
      gate(s?.imageId, '还没有生成图片');
      s!.confirmed = true;
      return;
    }
    case 'unconfirmScene': {
      const s = p.scenes.find((x) => x.id === a.id);
      if (s) s.confirmed = false;
      return;
    }

    // ───── 分镜
    case 'setRequirement':
      p.storyboard.requirement = String(a.value ?? '');
      return;
    case 'draftStoryboard': {
      gate(g.canStoryboard, '请先锁定画风和全部角色');
      gate(p.story.script.trim(), '故事卡里还没有剧情文本（剧本）');
      const { system, human } = P.buildStoryboardMessages(
        p.story.script,
        p.characters.map((c) => `${c.name}: ${c.appearance}`),
        p.storyboard.requirement,
      );
      const { json, usage } = await once(() => deepseekJson({ system, user: human }));
      const arr = (json as { storyboard?: Array<Record<string, unknown>> }).storyboard;
      gate(Array.isArray(arr) && arr.length, 'DeepSeek 没有返回分镜');
      const keep = p.storyboard.shots.filter((s) => s.imageId); // 已出图的镜头保留
      const drafted: Shot[] = arr!.map((r, i) => {
        const visualDesc = String(r.visual_desc ?? '');
        return {
          id: nanoid(8), idx: keep.length + i, visualDesc, audioDesc: String(r.audio_desc ?? ''),
          characterIds: detectCharacters(p, visualDesc), history: [], status: 'pending', note: '',
        };
      });
      p.storyboard.shots = [...keep, ...drafted];
      p.llmCalls.push({ id: nanoid(8), purpose: 'storyboard', model: TEXT_MODEL, createdAt: new Date().toISOString(), promptTokens: usage?.prompt_tokens, completionTokens: usage?.completion_tokens });
      return;
    }
    case 'addShot':
      p.storyboard.shots.push({ id: nanoid(8), idx: p.storyboard.shots.length, visualDesc: '', audioDesc: '', characterIds: [], history: [], status: 'pending', note: '' });
      return;
    case 'updateShot': {
      const s = p.storyboard.shots.find((x) => x.id === a.id);
      gate(s, '分镜不存在');
      gate(s!.status !== 'approved', '已通过验收的镜头不能修改');
      if (typeof a.visualDesc === 'string') s!.visualDesc = a.visualDesc;
      if (typeof a.audioDesc === 'string') s!.audioDesc = a.audioDesc;
      if (Array.isArray(a.characterIds)) s!.characterIds = a.characterIds.filter((id: string) => p.characters.some((c) => c.id === id));
      if ('sceneId' in a) s!.sceneId = a.sceneId || undefined;
      return;
    }
    case 'deleteShot':
      p.storyboard.shots = p.storyboard.shots.filter((x) => x.id !== a.id).map((s, i) => ({ ...s, idx: i }));
      return;
    case 'generateShot': {
      const style = lockedStyle(p);
      const s = p.storyboard.shots.find((x) => x.id === a.id);
      gate(s, '分镜不存在');
      gate(s!.status !== 'approved', '已通过验收');
      gate(s!.visualDesc.trim(), '画面描述为空');
      const chars = s!.characterIds.map((id) => findChar(p, id));
      gate(chars.every((c) => c.locked), '本镜有角色还没锁定');
      const scene = s!.sceneId ? p.scenes.find((x) => x.id === s!.sceneId) : undefined;
      gate(!s!.sceneId || scene?.confirmed, '本镜场景还没确认');
      const prompt = P.buildShotPrompt({ visualDesc: s!.visualDesc, characters: chars.map(charPromptInfo), style });
      const refs = [styleRef(p), ...chars.map(charRef)];
      if (scene) refs.push({ imageId: scene.imageId, label: `location ${scene.name} (layout and materials)` });
      const rec = await produce(p, { kind: 'shot', ownerId: s!.id, prompt, refs, aspect: '2:3' });
      s!.imageId = rec.id;
      s!.history.push(rec.id);
      s!.status = 'pending';
      return;
    }

    // ───── 逐张验收
    case 'approveShot': {
      const s = p.storyboard.shots.find((x) => x.id === a.id);
      gate(s?.imageId, '还没有图片');
      s!.status = 'approved';
      return;
    }
    case 'reopenShot': {
      const s = p.storyboard.shots.find((x) => x.id === a.id);
      if (s) s.status = 'pending';
      return;
    }
    case 'markRework': {
      const s = p.storyboard.shots.find((x) => x.id === a.id);
      if (s) { s.status = 'rework'; s.note = String(a.note ?? s.note); }
      return;
    }
    case 'restoreShotVersion': {
      const s = p.storyboard.shots.find((x) => x.id === a.id);
      gate(s && s.history.includes(a.imageId) && s.status !== 'approved', '无法切换版本');
      s!.imageId = a.imageId;
      return;
    }
    case 'editShot': {
      // 局部重绘：您手动触发，1 次 1 张
      const style = lockedStyle(p);
      const s = p.storyboard.shots.find((x) => x.id === a.id);
      gate(s?.imageId && s.status !== 'approved', '没有可修改的图片');
      gate(String(a.focusHint || '').trim(), '请写明要改哪里');
      const chars = s!.characterIds.map((id) => findChar(p, id));
      const editPrompt = P.buildEditPrompt(a.focusHint);
      const prompt = chars.length
        ? `${editPrompt}\n${chars.map((c) => P.characterBlock(c.name, c.appearance, c.useDna ? c.dna?.block : undefined)).join('\n')}`
        : editPrompt;
      const refs = [{ imageId: s!.imageId, label: 'the image to edit' }, ...chars.map(charRef)];
      const rec = await produce(p, { kind: 'shot', ownerId: s!.id, prompt, refs, aspect: '2:3', mode: 'edit', parentId: s!.imageId });
      void style;
      s!.imageId = rec.id;
      s!.history.push(rec.id);
      s!.status = 'pending';
      s!.note = String(a.focusHint);
      return;
    }

    // ───── 封面
    case 'generateCover': {
      const style = lockedStyle(p);
      const name = P.pickProtagonist(p.storyboard.shots.map((s) => ({ characters: s.characterIds.map((id) => p.characters.find((c) => c.id === id)?.name) })));
      const protagonist = p.characters.find((c) => c.id === a.protagonistId) ?? p.characters.find((c) => c.name === name) ?? p.characters[0];
      gate(protagonist?.locked, '主角还没锁定');
      gate(P.COVER_COMPOSITIONS.some((c) => c.key === a.key), '未知构图');
      const base = P.buildCoverPrompt({ key: a.key, title: p.story.title, protagonist: protagonist!.name, style: style.promptFragment, withReference: true });
      const prompt = `${base}\n${P.characterBlock(protagonist!.name, protagonist!.appearance, protagonist!.useDna ? protagonist!.dna?.block : undefined)}`;
      const rec = await produce(p, { kind: 'cover', prompt, refs: [styleRef(p), charRef(protagonist!)], aspect: '9:16' });
      p.cover.candidates.push({ key: a.key, imageId: rec.id });
      return;
    }
    case 'chooseCover':
      gate(p.cover.candidates.some((c) => c.imageId === a.imageId), '封面不存在');
      p.cover.chosenImageId = a.imageId;
      return;
    case 'updateOverlay':
      p.cover.overlay = { ...p.cover.overlay, ...pick(a.overlay, ['fontSize', 'color', 'shadow', 'topPct']) };
      return;

    default:
      throw new GateError('未知操作: ' + a.type);
  }
}

function pick<T extends object>(o: T | undefined, keys: string[]): Partial<T> {
  const out: Record<string, unknown> = {};
  if (!o) return out as Partial<T>;
  for (const k of keys) if (k in o) out[k] = (o as Record<string, unknown>)[k];
  return out as Partial<T>;
}
