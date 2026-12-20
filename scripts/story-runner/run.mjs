// StoryDate 跑图脚本：幂等，每个条目最多生成 1 张图；已有图的一律跳过，绝不自动重画。
// 用法: node run.mjs <spec.json> <command> [args]
//   status                     看进度和花费
//   setup                      建项目 + 故事卡 + 选画风 + 选模型（不花钱）
//   lookdev | portraits | sheets | scenes | shots | cover   生成该阶段缺图的条目（花钱，每条 1 张）
//   confirm <style|portraits|sheets|scenes|shots|cover>     确认该阶段（不花钱）
//   redo <kind> <key>          只有设置 REDO_OK=1 时才允许（留给总负责人）
import fs from 'node:fs';
import path from 'node:path';

const B = 'https://storydate-studio.vercel.app';
const H = { 'content-type': 'application/json' };
const [specPath, cmd, ...rest] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
const dir = path.join(path.dirname(path.resolve(specPath)), spec.slug);
fs.mkdirSync(path.join(dir, 'img'), { recursive: true });
const stFile = path.join(dir, 'state.json');
const st = fs.existsSync(stFile) ? JSON.parse(fs.readFileSync(stFile, 'utf8')) : { id: spec.projectId, chars: {}, scenes: {}, shots: {} };
const save = () => fs.writeFileSync(stFile, JSON.stringify(st, null, 1));
let P;

async function get() { const r = await fetch(`${B}/api/projects/${st.id}`); P = await r.json(); return P; }
async function act(a) {
  const t = Date.now();
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${B}/api/projects/${st.id}/action`, { method: 'POST', headers: H, body: JSON.stringify(a) });
    const j = await r.json().catch(() => ({}));
    const tag = `${a.type} ${a.id || a.charId || a.key || ''}`;
    if (r.ok) { P = j; console.log('✓', tag, `${((Date.now() - t) / 1000).toFixed(1)}s`); return j; }
    // 只有不花钱的动作才允许重试；生成类失败直接停（服务器端不会重复扣费，但也不擅自再试）
    if (r.status === 503 && !/^generate|^edit/.test(a.type)) { await new Promise((s) => setTimeout(s, 1500)); continue; }
    console.log('✗', tag, r.status, j.error);
    throw new Error(j.error || `HTTP ${r.status}`);
  }
}
async function dl(imageId, name) {
  const rec = P.images[imageId];
  const file = path.join(dir, 'img', `${name}.${rec.path.split('.').pop()}`);
  const r = await fetch(`${B}/api/img/${rec.path}`);
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  console.log('  ↓', file);
}
const imgCount = () => Object.keys(P.images).length;
function budget() {
  if (spec.maxImages && imgCount() >= spec.maxImages) throw new Error(`已到图片上限 ${spec.maxImages} 张，停止。`);
}
const C = (key) => P.characters.find((c) => c.id === st.chars[key]);
const S = (key) => P.scenes.find((s) => s.id === st.scenes[key]);
const SH = (key) => P.storyboard.shots.find((s) => s.id === st.shots[key]);

async function setup() {
  if (!st.id) {
    const r = await fetch(`${B}/api/projects`, { method: 'POST', headers: H, body: JSON.stringify({ title: spec.story.title }) });
    st.id = (await r.json()).id; save(); console.log('新项目', st.id);
  }
  await get();
  if (!P.story.confirmed) { await act({ type: 'updateStory', story: spec.story }); await act({ type: 'confirmStory' }); }
  if (P.imageModel !== spec.model) await act({ type: 'setImageModel', modelId: spec.model }).catch(() => {});
  if (!P.style.locked && P.style.presetId !== spec.style) await act({ type: 'selectStyle', presetId: spec.style });
  for (const c of spec.chars) {
    if (!st.chars[c.key]) { await act({ type: 'addCharacter', name: c.name }); st.chars[c.key] = P.characters.at(-1).id; save(); }
    const cur = C(c.key);
    if (!cur.appearanceConfirmed) {
      await act({ type: 'updateCharacter', id: cur.id, name: c.name, appearance: c.appearance });
      await act({ type: 'confirmAppearance', id: cur.id });
    }
  }
}

async function lookdev() {
  await get();
  if (P.style.lookdevImageId) return console.log('跳过：已有画风图');
  budget(); await act({ type: 'generateLookdev' }); await dl(P.style.lookdevImageId, '00-lookdev');
}
async function portraits() {
  await get();
  for (const c of spec.chars) {
    const cur = C(c.key);
    if (cur.portraitImageId) { console.log('跳过：', c.name, '已有定妆照'); continue; }
    budget(); await act({ type: 'generatePortrait', id: cur.id }); await dl(C(c.key).portraitImageId, `10-portrait-${c.key}`);
  }
}
async function sheets() {
  await get();
  for (const c of spec.chars) {
    let cur = C(c.key);
    if (!cur.portraitConfirmed) { console.log('跳过：', c.name, '定妆照未确认'); continue; }
    const sh = c.sheet;
    let s = cur.sheets[0];
    if (!s) {
      await act({ type: 'addSheet', charId: cur.id, kind: sh.kind, title: sh.title || '设定图', viewId: sh.viewId });
      cur = C(c.key); s = cur.sheets[0];
      await act({ type: 'updateSheet', charId: cur.id, sheetId: s.id, values: sh.values || {}, viewId: sh.viewId, aspect: sh.aspect || '2:3' });
      cur = C(c.key); s = cur.sheets[0];
    }
    if (s.imageId) { console.log('跳过：', c.name, '已有设定图'); continue; }
    budget(); await act({ type: 'generateSheet', charId: cur.id, sheetId: s.id });
    await dl(C(c.key).sheets[0].imageId, `20-sheet-${c.key}`);
  }
}
async function scenes() {
  await get();
  for (const sc of spec.scenes) {
    if (!st.scenes[sc.key]) { await act({ type: 'addScene', name: sc.name }); st.scenes[sc.key] = P.scenes.at(-1).id; save(); }
    let s = S(sc.key);
    if (!s.imageId) {
      await act({ type: 'updateScene', id: s.id, name: sc.name, values: sc.values });
      budget(); await act({ type: 'generateScene', id: s.id }); await dl(S(sc.key).imageId, `30-scene-${sc.key}`);
    } else console.log('跳过：', sc.name, '已有场景图');
  }
}
async function shots() {
  await get();
  for (const [i, sh] of spec.shots.entries()) {
    const key = sh.key || `s${String(i + 1).padStart(2, '0')}`;
    if (!st.shots[key]) { await act({ type: 'addShot' }); st.shots[key] = P.storyboard.shots.at(-1).id; save(); }
    let s = SH(key);
    if (s.imageId) { console.log('跳过：', key, '已有图'); continue; }
    await act({ type: 'updateShot', id: s.id, visualDesc: sh.visual, audioDesc: sh.audio || '', characterIds: (sh.chars || []).map((k) => st.chars[k]), sceneId: sh.scene ? st.scenes[sh.scene] : '' });
    budget(); await act({ type: 'generateShot', id: s.id }); await dl(SH(key).imageId, `40-shot-${key}`);
  }
}
async function cover() {
  await get();
  if (P.cover.candidates.length) return console.log('跳过：已有封面');
  budget(); await act({ type: 'generateCover', key: spec.cover.key, protagonistId: st.chars[spec.cover.protagonist] });
  await dl(P.cover.candidates.at(-1).imageId, '50-cover');
}

async function confirm(what) {
  await get();
  if (what === 'style') { if (!P.style.locked) await act({ type: 'lockStyle' }); return; }
  if (what === 'portraits') for (const c of spec.chars) { const cur = C(c.key); if (cur.portraitImageId && !cur.portraitConfirmed) await act({ type: 'confirmPortrait', id: cur.id }); }
  if (what === 'sheets') for (const c of spec.chars) {
    const cur = C(c.key); const s = cur.sheets[0];
    if (s?.imageId && !s.confirmed) await act({ type: 'confirmSheet', charId: cur.id, sheetId: s.id });
    if (!C(c.key).locked && C(c.key).sheets.some((x) => x.confirmed)) await act({ type: 'lockCharacter', id: cur.id });
  }
  if (what === 'scenes') for (const sc of spec.scenes) { const s = S(sc.key); if (s?.imageId && !s.confirmed) await act({ type: 'confirmScene', id: s.id }); }
  if (what === 'shots') {
    const only = rest.slice(1);
    for (const [key, id] of Object.entries(st.shots)) {
      if (only.length && !only.includes(key)) continue;
      const s = P.storyboard.shots.find((x) => x.id === id);
      if (s?.imageId && s.status !== 'approved') await act({ type: 'approveShot', id });
    }
  }
  if (what === 'cover') { const c = P.cover.candidates.at(-1); if (c && P.cover.chosenImageId !== c.imageId) await act({ type: 'chooseCover', imageId: c.imageId }); }
}

async function status() {
  await get();
  const recs = Object.values(P.images);
  const usd = recs.reduce((a, r) => a + (r.model?.includes('pro') ? 0.134 : 0.067), 0);
  console.log(`${P.story.title}  ${B}/p/${st.id}  图片 ${recs.length} 张  约 $${usd.toFixed(2)}  上限 ${spec.maxImages ?? '-'}`);
  console.log('画风', P.style.presetId, P.style.locked ? '已锁' : '未锁', P.style.lookdevImageId ? '有图' : '无图');
  for (const c of P.characters) console.log('角色', c.name, c.portraitImageId ? '定妆✓' : '定妆✗', c.portraitConfirmed ? '已确认' : '', c.sheets.map((s) => (s.imageId ? '设定图✓' : '设定图✗') + (s.confirmed ? '已确认' : '')).join(','), c.locked ? '锁定' : '');
  for (const s of P.scenes) console.log('场景', s.name, s.imageId ? '✓' : '✗', s.confirmed ? '已确认' : '');
  for (const s of P.storyboard.shots) console.log('镜头', s.idx + 1, s.imageId ? '✓' : '✗', s.status, s.note || '');
  console.log('封面', P.cover.candidates.length, P.cover.chosenImageId ? '已选' : '');
}

async function redo(kind, key) {
  if (process.env.REDO_OK !== '1') throw new Error('redo 需要总负责人批准（REDO_OK=1）');
  await get(); budget();
  if (kind === 'shot') { const id = st.shots[key]; await act({ type: 'generateShot', id }); return dl(SH(key).imageId, `40-shot-${key}-v${SH(key).history.length}`); }
  if (kind === 'edit') { const id = st.shots[key]; await act({ type: 'editShot', id, focusHint: rest[2] }); return dl(SH(key).imageId, `40-shot-${key}-v${SH(key).history.length}`); }
  if (kind === 'scene') { await act({ type: 'generateScene', id: st.scenes[key] }); return dl(S(key).imageId, `30-scene-${key}-v2`); }
  if (kind === 'portrait') { await act({ type: 'generatePortrait', id: st.chars[key] }); return dl(C(key).portraitImageId, `10-portrait-${key}-v2`); }
  if (kind === 'sheet') { const c = C(key); await act({ type: 'generateSheet', charId: c.id, sheetId: c.sheets[0].id }); return dl(C(key).sheets[0].imageId, `20-sheet-${key}-v2`); }
  if (kind === 'cover') { await act({ type: 'generateCover', key: spec.cover.key, protagonistId: st.chars[spec.cover.protagonist] }); return dl(P.cover.candidates.at(-1).imageId, '50-cover-v2'); }
}

const map = { status, setup, lookdev, portraits, sheets, scenes, shots, cover, confirm: () => confirm(rest[0]), redo: () => redo(rest[0], rest[1]) };
if (!map[cmd]) { console.log('未知命令', cmd); process.exit(1); }
await map[cmd]();
