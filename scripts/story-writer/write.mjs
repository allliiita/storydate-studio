// DeepSeek 写剧本：只看用户的原始简报，从零写；输出格式直接对上 StoryDate 工作台。
// 用法：NODE_USE_ENV_PROXY=1 node write.mjs <slug>    （briefs/<slug>.md → out/<slug>.json + out/<slug>.md）
// 第 1 步：人物设定 + 场景 + 分集大纲（1 次调用）；第 2 步：每集正文 + 关键画面（每集 1 次，并行）。
// 不自动重写：每一步只调用 1 次；结果由人来看、来改。
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const slug = process.argv[2];
const MODEL = process.env.DS_MODEL || 'deepseek-v4-pro';
const brief = fs.readFileSync(path.join(HERE, 'briefs', `${slug}.md`), 'utf8');
fs.mkdirSync(path.join(HERE, 'out'), { recursive: true });

const CRAFT = `你是一位写出过多部爆款的女频短剧编剧兼网文作者，擅长第一人称、强网感的爽文。
你的手艺：
- 爽点要“看得见”：打脸、身份反转、被所有人看见、被偏爱、当场拿到实打实的回报（钱、地位、名字、东西）。每一集至少一个让读者想拍桌子的瞬间。
- 钩子要狠：每集最后一句话让人非点下一集不可，用新信息、新威胁、新身份，而不是含糊的“一切才刚刚开始”。
- 女主有私心、有小毛病、有好笑的嘴；她赢是因为她的本事和脑子，不是因为运气和男人救场。男性角色要有魅力和张力，但不抢她的戏。
- 文字具体到能闻到味道；对白短、狠、好笑；不解释情绪，只写动作和细节。
- 禁止：陈词滥调（命运的齿轮、心中一震、眼神里闪过一丝、仿佛、嘴角勾起一抹弧度、空气凝固）；排比抒情；总结句；真实明星或网红的名字；说教。
- 一眼看懂：不写需要猜的双关和复杂阴谋，人物关系三秒说清。`;

async function call(model, system, user, json = true) {
  const r = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer dummy' },
    body: JSON.stringify({ model, stream: true, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], ...(json ? { response_format: { type: 'json_object' } } : {}), temperature: 1.0, max_tokens: 32000 }),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);
  let text = '', buf = '', usage;
  const dec = new TextDecoder();
  for await (const chunk of r.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
      if (!line.startsWith('data:') || line === 'data: [DONE]') continue;
      const j = JSON.parse(line.slice(5));
      text += j.choices?.[0]?.delta?.content || '';
      if (j.usage) usage = j.usage;
    }
  }
  return { text, usage };
}
// 网络断开时重连（那次调用没有拿到任何结果）；JSON 格式坏了，用 flash 只修格式、不改内容
async function ds(system, user, label) {
  const t = Date.now();
  let res;
  for (let k = 0; ; k++) {
    try { res = await call(MODEL, system, user); break; }
    catch (e) { if (k >= 2 || /402/.test(e.message)) throw new Error(`${label}: ${e.message}`); console.log(`… ${label} 连接断开，重连 (${e.message.slice(0, 60)})`); await new Promise((z) => setTimeout(z, /429/.test(e.message) ? 20000 * (k + 1) : 2000)); }
  }
  console.log(`✓ ${label} ${((Date.now() - t) / 1000).toFixed(0)}s tokens=${res.usage?.total_tokens}`);
  try { return JSON.parse(res.text); } catch {}
  fs.writeFileSync(path.join(HERE, 'out', `${slug}.${label}.raw.txt`), res.text);
  const fixed = await call('deepseek-flash', '你是 JSON 修复器。', `下面的 JSON 有语法错误。只修正语法（例如数组里混入了键值对就改成字符串），一个字的内容都不要改，输出合法 JSON：\n\n${res.text}`);
  console.log(`  ${label} JSON 已修复格式`);
  return JSON.parse(fixed.text);
}

const GENRES = ['ancient', '言情 甜宠 romance', '校园 青春', '职场 都市', '悬疑 惊悚', '科幻 赛博', '民国', '童话', ''];
const SCENE_KEYS = ['场景名、室内外、地理或建筑类型、时段与天气', '进入空间的元素', '主要活动区与固定物件', '边界及远处结构', '出入口、通道、稳定地标及必要的相对位置', '剧情所需活动空间', '材质、配色、真实表面痕迹，及符合画风的光照或平涂方式', '观察高度和方向'];

const bibleUser = `下面是制作人的原始简报。你可以推翻其中的草案，但简报里的“背景设定”“必须保留的画面”“硬性要求”必须遵守。

${brief}

请先做“剧本圣经”，只输出一个 JSON 对象，字段如下（全部用中文，除了 lookMood）：
{
  "title": "一眼看懂的剧名",
  "tagline": "一句话卖点（30 字内，让人想点开）",
  "synopsis": "简介（100–150 字，一眼看懂主角是谁、想要什么、爽在哪）",
  "setting": "时代与地点（一句话）",
  "genre": "从这些里选一个：${GENRES.map((g) => JSON.stringify(g)).join('、')}",
  "lookMood": "英文，60–80 个字符，描述一个没有人物的标志性环境画面，用于确定画风氛围",
  "sellingPoints": ["这部剧最上头的 3–5 个点"],
  "characters": [
    {
      "name": "名字",
      "role": "女主 / 男主 / 对手 / 配角",
      "age": 18,
      "personality": "性格（一两句，带缺点）",
      "want": "他/她想要什么",
      "secret": "藏着的秘密或反转（没有就写空字符串）",
      "voice": "说话方式、口头禅",
      "appearance": "纯视觉的固定外貌，可直接用于画图，150–220 字：年龄感、体型、脸型、肤色、眼睛、眉毛、发型发色（写清楚直发还是卷发）、永久特征、长期佩戴的配饰及位置、一套固定的服装从头到脚。不写性格、不写动作、不写剧情。",
      "sheet": { "l1s1": "这套造型的名字", "l3s0": "当前造型：从头到脚只写一套（发型整理方式、上衣、下装、鞋、配饰及佩戴位置）", "l5s0": "侧面、背面也要看得见的特征", "l9s0": "这张设定图最可能多画出来的东西（如第二套衣服、手持道具、通用美颜套话）" }
    }
  ],
  "scenes": [
    { "name": "场景名", "values": { ${SCENE_KEYS.map((k) => `"${k}": "……"`).join(', ')} } }
  ],
  "episodes": [
    { "no": 1, "title": "集标题（一眼看懂、带钩子）", "logline": "一句话剧情", "beats": "起 → 承 → 爽点瞬间 → 钩子（写成一个字符串）", "shuang": "这一集的爽点（被看轻 → 怎么翻盘 → 拿到什么）", "hook": "结尾钩子（最后一句的大意）" }
  ]
}
约束：
- 角色 3–5 个（女主必须有）；场景 3 个，是全剧反复出现的主场景，场景描述里不出现任何人物。
- 分 8 集；第 8 集结尾必须是让人想追第二季的大悬念。
- 只输出 JSON。`;

const bibleFile = path.join(HERE, 'out', `${slug}.bible.json`);
const rawFile = path.join(HERE, 'out', `${slug}.bible.raw.txt`);
let bible;
if (fs.existsSync(bibleFile)) { bible = JSON.parse(fs.readFileSync(bibleFile, 'utf8')); console.log('沿用已有的剧本圣经'); }
else if (fs.existsSync(rawFile)) {
  const fixed = await call('deepseek-flash', '你是 JSON 修复器。', `下面的 JSON 有语法错误。只修正语法（例如数组里混入了键值对就改成字符串），一个字的内容都不要改，输出合法 JSON：\n\n${fs.readFileSync(rawFile, 'utf8')}`);
  bible = JSON.parse(fixed.text); console.log('用上次的剧本圣经原文修复格式');
} else bible = await ds(CRAFT, bibleUser, 'bible');
fs.writeFileSync(bibleFile, JSON.stringify(bible, null, 1));
if (!GENRES.includes(bible.genre)) bible.genre = '';

const names = bible.characters.map((c) => c.name);
const outline = bible.episodes.map((e) => `第${e.no}集《${e.title}》：${e.logline}｜爽点：${e.shuang}｜钩子：${e.hook}`).join('\n');
const sceneNames = bible.scenes.map((s) => s.name);

async function writeEp(ep) {
  const user = `原始简报：
${brief}

剧本圣经（人物、场景、全剧大纲，必须遵守）：
剧名：${bible.title}
人物：
${bible.characters.map((c) => `- ${c.name}（${c.role}，${c.age}）：${c.personality}；想要：${c.want}；秘密：${c.secret}；说话：${c.voice}`).join('\n')}
主场景：${sceneNames.join('、')}
全剧大纲：
${outline}

现在写第 ${ep.no} 集《${ep.title}》。节拍：${[].concat(ep.beats).join(' → ')}。
只输出一个 JSON 对象：
{
  "no": ${ep.no},
  "title": "${ep.title}",
  "text": "第一人称正文，1500–2200 字，可以直接发表。开头三行必须抓人；对白用中文引号；分段用 \\n\\n。",
  "shuang": "本集爽点（一句话）",
  "hook": "本集结尾钩子（原文最后一两句）",
  "keyFrames": [
    { "visual": "一张 2:3 竖图的画面描述，60–120 字。只写看得见的：谁、在哪、在做什么、表情、构图景别、光线。出场人物名字用尖括号标出，如 <${names[0]}>。不写对白、不写心理活动、画面里不能出现任何文字。", "chars": ["出场人物名字"], "scene": "如果发生在主场景里就填场景名（${sceneNames.join(' / ')}），否则填空字符串" }
  ]
}
关键画面 4–6 个，要挑本集最有爽感、最好看的瞬间。人物名字只能用：${names.join('、')}。只输出 JSON。`;
  return ds(CRAFT, user, `ep${ep.no}`);
}

const prevFile = path.join(HERE, 'out', `${slug}.json`);
const prev = fs.existsSync(prevFile) ? JSON.parse(fs.readFileSync(prevFile, 'utf8')).episodes : [];
const done = (no) => prev.find((x) => x.no === no && x.text && !x.error);
const eps = await Promise.all(bible.episodes.map((e) => done(e.no) || writeEp(e).catch((err) => ({ no: e.no, title: e.title, error: String(err) }))));
const story = { slug, model: MODEL, createdAt: new Date().toISOString(), ...bible, episodes: bible.episodes.map((e, i) => ({ ...e, ...eps[i] })) };
fs.writeFileSync(path.join(HERE, 'out', `${slug}.json`), JSON.stringify(story, null, 1));

// 可读版
const md = [
  `# ${story.title}`, '', `> ${story.tagline}`, '', story.synopsis, '',
  `- **时代地点**：${story.setting}`, `- **上头的点**：${(story.sellingPoints || []).join('；')}`, '', '---', '', '## 人物', '',
  ...story.characters.flatMap((c) => [`**${c.name}**（${c.role}，${c.age}）`, `${c.personality} 想要：${c.want}。${c.secret ? '秘密：' + c.secret + '。' : ''}说话：${c.voice}`, '', `> 外貌（生图用）：${c.appearance}`, '']),
  '---', '', '## 主场景', '', ...story.scenes.map((s) => `- **${s.name}**：${s.values[SCENE_KEYS[0]]}`), '', '---', '',
  ...story.episodes.flatMap((e) => [`## 第 ${e.no} 集 · ${e.title}`, '', e.error ? `（这一集生成失败：${e.error}）` : e.text, '', `**爽点**：${e.shuang}`, '', `**钩子**：${e.hook}`, '', '**关键画面**', ...(e.keyFrames || []).map((k, i) => `${i + 1}. ${k.visual}`), '', '---', '']),
].join('\n');
fs.writeFileSync(path.join(HERE, 'out', `${slug}.md`), md);
console.log('done', slug, story.title, story.episodes.filter((e) => e.error).length, 'failed');
