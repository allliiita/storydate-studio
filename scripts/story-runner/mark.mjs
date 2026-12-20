// 只改状态/文字，不花钱：标记“需重画”并写明原因，供用户验收时手动触发重画
import fs from 'node:fs';
const [slug, ...pairs] = process.argv.slice(2);
const st = JSON.parse(fs.readFileSync(`${slug}/state.json`,'utf8'));
const B='https://storydate-studio.vercel.app';
async function act(a){const r=await fetch(`${B}/api/projects/${st.id}/action`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(a)});const j=await r.json();console.log(r.ok?'✓':'✗',a.type,a.id,r.ok?'':j.error);}
const notes = JSON.parse(pairs[0]);
for (const [key, v] of Object.entries(notes)) {
  if (v.visual) await act({type:'updateShot', id: st.shots[key], visualDesc: v.visual});
  await act({type:'markRework', id: st.shots[key], note: v.note});
}
