// 人物外貌·细版：每个角色单独 1 次调用，写 6 版（前 3 版把上一轮 A/B/C 写细，后 3 版新方向），
// 每版按三视图模板需要的栏位写全：外观、身高比例、配色、从头到脚的造型、侧/背面要看见什么、手、不要画什么。
// 用法：NODE_USE_ENV_PROXY=1 node looks2.mjs <slug> [人物名,人物名]
// 输出：out/<slug>.looks2.json + stories/deepseek剧本/人物外貌/<剧名>-细版.md
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const [slug, only] = process.argv.slice(2);
const story = JSON.parse(fs.readFileSync(path.join(HERE, 'out', `${slug}.json`), 'utf8'));
const brief = fs.readFileSync(path.join(HERE, 'briefs', `${slug}.md`), 'utf8');
const v3 = JSON.parse(fs.readFileSync(path.join(HERE, 'out', `${slug}.v3.json`), 'utf8'));
const prev = JSON.parse(fs.readFileSync(path.join(HERE, 'out', `${slug}.looks.json`), 'utf8'));
const outFile = path.join(HERE, 'out', `${slug}.looks2.json`);
const done = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : { characters: [] };

const system = `你是古装剧和历史片的人物造型指导，做过真人剧的定妆，也给画师写过角色设定。你写的设定要让画师和 AI 画图都能照着画出同一个人，三张视图、几十张剧情图都对得上；而且画出来像一个真实活过的人，不像 AI 美女/AI 帅哥。`;

function prompt(ch) {
  const p = prev.characters.find((x) => x.name === ch.name);
  return `用户最初的设定：
${brief}

剧名：${story.title}
时代：${story.setting}
全部人物：${story.characters.map((c) => `${c.name}（${c.role}，${c.age || ''}）`).join('、')}
现在只写：${ch.name}（${ch.role}）：${ch.personality}；秘密：${ch.secret || '无'}

第1集剧本（看他在戏里干什么）：
${v3.episodes[0].screens.join('\n')}

上一轮写过的三个方向（用户觉得不够细）：
${p.versions.map((v, i) => `${'ABC'[i]}·${v.label}：${v.appearance}`).join('\n')}

请写 6 版：第 1–3 版把上面 A、B、C 三个方向各自写细、写准（可以修正不合时代的地方，比如蒙古可汗不穿中原团龙袍）；第 4–6 版是三个全新方向，和前面明显不同。

每一版都要写全下面这些（不准省略，不准写“同上”）：
- label：方向，6 字以内
- feel：一句话，观众第一眼的感觉
- appearance：换衣服也不变的外观，200–280 字：年龄感、脸型、五官各自什么样（眉、眼、鼻、嘴、耳）、肤色和皮肤上的痕迹、发际和发质、体型、永久的疤和痣、长期配饰。写具体的、不完美的真实特征，不准写“精致/绝美/白皙如玉/深邃迷人/完美比例”。
- body：身高（大约多少厘米）、头身比、体型；并写出和其他人物站在一起时的对比（比如“到窝阔台汗的胸口”）
- palette：这个人的 3–4 个固定主色，写成“颜色名（用在哪里）”
- outfit：从头到脚只写一套当前造型，按穿的顺序一层层写：头发怎么梳、头上戴什么怎么系；内衣、外袍、腰带、下装、鞋；每件的颜色、料子、旧到什么程度、补丁和污渍在什么位置；每个配饰挂在左边还是右边、什么高度。120–200 字。
- sideBack：侧面和背面必须看得见的东西（选哪一侧、为什么；背后的辫子/补丁/挂件），50–100 字
- hands：两只手的样子：大小、骨节、指甲、茧、疤在哪只手哪个位置、戴什么。${ch.role.includes('女主') ? '她是第一人称女主，剧情图不画她的脸、只画她的手，所以手要写得最细，80–150 字。' : '30–60 字。'}
- avoid：画这个人最容易被画错、被多画出来的 4–6 样具体东西（例如“卷发披散”“第二件外袍”“手里拿锅”），不要写“不要干净衣服”这种空话
衣服和物品上不能有任何文字。符合 1230 年代撒马尔罕/蒙古的服饰依据。

只输出 JSON：{"name":"${ch.name}","versions":[{"label":"","feel":"","appearance":"","body":"","palette":"","outfit":"","sideBack":"","hands":"","avoid":""}]}`;
}

const want = only ? only.split(',') : story.characters.map((c) => c.name);
for (const ch of story.characters.filter((c) => want.includes(c.name) && !done.characters.some((d) => d.name === c.name))) {
  const t = Date.now();
  const r = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer dummy' },
    body: JSON.stringify({ model: process.env.DS_MODEL || 'deepseek-flash', messages: [{ role: 'system', content: system }, { role: 'user', content: prompt(ch) }], response_format: { type: 'json_object' }, temperature: 1.0, max_tokens: 24000 }),
  });
  if (!r.ok) { console.log(`✗ ${ch.name} HTTP ${r.status} ${(await r.text()).slice(0, 160)}`); break; }
  const j = await r.json();
  const c = j.choices[0];
  fs.writeFileSync(path.join(HERE, 'out', `${slug}.looks2.${ch.name}.raw.txt`), c.message.content);
  const o = JSON.parse(c.message.content);
  done.characters = [...done.characters.filter((d) => d.name !== o.name), o];
  done.characters.sort((a, b) => want.indexOf(a.name) - want.indexOf(b.name));
  fs.writeFileSync(outFile, JSON.stringify(done, null, 1));
  console.log(`✓ ${ch.name} ${((Date.now() - t) / 1000).toFixed(0)}s tokens=${j.usage?.total_tokens} finish=${c.finish_reason} 版数=${o.versions.length}`);
}

const order = story.characters.map((c) => c.name);
const md = [`# ${story.title} · 人物外貌细版（每人 6 版：1–3 是上一轮 A/B/C 写细，4–6 是新方向）`, '',
  ...done.characters.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name)).flatMap((ch) => [`## ${ch.name}`, '',
    ...ch.versions.flatMap((v, i) => [`### ${ch.name} ${i + 1} 版 · ${v.label}`, `*${v.feel}*`, '',
      `**外观**：${v.appearance}`, '', `**身高体型**：${v.body}`, '', `**配色**：${v.palette}`, '', `**造型（从头到脚）**：${v.outfit}`, '',
      `**侧面/背面**：${v.sideBack}`, '', `**手**：${v.hands}`, '', `**不要画**：${v.avoid}`, ''])])].join('\n');
const dir = path.join(HERE, '..', '..', 'stories', 'deepseek剧本', '人物外貌');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, `${story.title}-细版.md`), md);
