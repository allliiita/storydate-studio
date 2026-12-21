// 人物外貌多版本：DeepSeek 为某个故事的每个角色各写 3 版外貌 + 三视图要点，给用户挑。只调用 1 次模型。
// 用法：NODE_USE_ENV_PROXY=1 node looks.mjs <slug>
// 输出：out/<slug>.looks.json + stories/deepseek剧本/人物外貌/<剧名>.md
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const slug = process.argv[2];
const story = JSON.parse(fs.readFileSync(path.join(HERE, 'out', `${slug}.json`), 'utf8'));
const brief = fs.readFileSync(path.join(HERE, 'briefs', `${slug}.md`), 'utf8');
const v3 = JSON.parse(fs.readFileSync(path.join(HERE, 'out', `${slug}.v3.json`), 'utf8'));

const system = `你是古装剧和历史片的人物造型指导，做过真人剧的定妆。你给的外貌描述要让画师一看就画得出来，而且画出来像“一个真实活过的人”，不像 AI 美女/AI 帅哥。`;

const user = `用户最初的设定：
${brief}

剧名：${story.title}
时代：${story.setting}
人物（性格、秘密，供你参考气质）：
${story.characters.map((c) => `- ${c.name}（${c.role}，${c.age || ''}）：${c.personality}；秘密：${c.secret || '无'}`).join('\n')}

第1集的剧本（看人物在戏里干什么、站在哪个阶层）：
${v3.episodes[0].screens.join('\n')}

请给每个人物各写 3 版不同方向的外貌设计，让用户挑。三版要真的不一样（比如：一版更粗粝、一版更俏、一版更有反差），不是换几个形容词。

要求：
- 有人味儿：写具体、不完美的真实特征——晒斑、冻疮、豁牙、手上的老茧和烫疤、衣服上的补丁和油渍、不对称的眉毛。不准写“精致”“绝美”“白皙如玉”“深邃迷人”“完美比例”这类 AI 套话。
- 符合 1230 年代：撒马尔罕的穆斯林平民女子、蒙古贵族、蒙古宫廷厨役、混血侍卫，服饰发型要有依据，不要写成现代或泛古装。
- 每版只写看得见的：年龄感、身形、脸、头发、肤色、手、衣服（颜色、材质、旧到什么程度）、随身小物。一个“一眼认出他”的标志物。
- 衣服和随身物品上不能有任何文字。

只输出 JSON：
{"characters":[{"name":"人物名","versions":[{"label":"这一版的方向，6字以内","feel":"一句话说这一版给观众的感觉","appearance":"完整外貌描述，150–220字，可以直接用作定妆描述","sheet":{"l1s1":"三视图要表现的造型，一句","l3s0":"服装和随身物件清单，用分号隔开","l5s0":"一眼认出他的 2–3 个标志","l9s0":"三视图里不要出现的东西"}}]}]}
人物顺序：${story.characters.map((c) => c.name).join('、')}。`;

const t = Date.now();
const r = await fetch('https://api.deepseek.com/chat/completions', {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: 'Bearer dummy' },
  body: JSON.stringify({ model: 'deepseek-v4-pro', messages: [{ role: 'system', content: system }, { role: 'user', content: user }], response_format: { type: 'json_object' }, temperature: 1.0, max_tokens: 24000 }),
});
if (!r.ok) { console.log(`✗ HTTP ${r.status} ${(await r.text()).slice(0, 200)}`); process.exit(1); }
const j = await r.json();
const c = j.choices[0];
fs.writeFileSync(path.join(HERE, 'out', `${slug}.looks.raw.txt`), c.message.content);
const out = JSON.parse(c.message.content);
fs.writeFileSync(path.join(HERE, 'out', `${slug}.looks.json`), JSON.stringify(out, null, 1));
const md = [`# ${story.title} · 人物外貌（每人 3 版，挑一版）`, '',
  ...out.characters.flatMap((ch) => [`## ${ch.name}`, '',
    ...ch.versions.flatMap((v, i) => [`### ${ch.name} ${String.fromCharCode(65 + i)} 版 · ${v.label}`, `*${v.feel}*`, '', v.appearance, '',
      `- 三视图造型：${v.sheet.l1s1}`, `- 服装/物件：${v.sheet.l3s0}`, `- 标志：${v.sheet.l5s0}`, `- 不要：${v.sheet.l9s0}`, ''])])].join('\n');
const dir = path.join(HERE, '..', '..', 'stories', 'deepseek剧本', '人物外貌');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, `${story.title}.md`), md);
console.log(`✓ ${((Date.now() - t) / 1000).toFixed(0)}s tokens=${j.usage?.total_tokens} finish=${c.finish_reason}`);
