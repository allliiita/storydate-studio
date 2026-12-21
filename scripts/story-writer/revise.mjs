// 按编辑意见改某一集：短、爽。只调用 1 次，结果存为 out/<slug>.ep<N>.v2.json / .md，原稿不动。
// 用法：NODE_USE_ENV_PROXY=1 node revise.mjs <slug> <集号> "<这一集的专门意见>"
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const [slug, noStr, notes = ''] = process.argv.slice(2);
const no = Number(noStr);
const story = JSON.parse(fs.readFileSync(path.join(HERE, 'out', `${slug}.json`), 'utf8'));
const ep = story.episodes.find((e) => e.no === no);
const names = story.characters.map((c) => c.name);

const system = `你是女频短剧的王牌编剧，专写“三秒一爽、十秒一反转”的竖屏短剧和网文。
铁律：
- 短：正文 500–800 字。删掉所有铺垫、环境描写和心理解释，只留动作、对白和爽点。
- 开头第一句就是冲突或打脸，不准从醒来、天气、背景介绍开始。
- 一集至少 3 个爽点：被看轻 → 当场反杀 → 当场拿到看得见的回报（钱、身份、对手跪下或改口、众人倒戈）。回报要具体到数字或物件。
- 反派要坏得具体，倒台要倒得难看；男主的偏爱要明着给，但赢必须是女主自己赢。
- 对白短、狠、好笑，像能直接念出来的台词。
- 结尾最后一句是钩子：一个新身份、新威胁或新秘密，让人非点下一集不可。
- 禁止：陈词滥调（仿佛、心中一震、眼神闪过一丝、嘴角勾起、空气凝固、命运）、排比抒情、总结句、真实明星名字、说教。`;

const user = `剧名：${story.title}
人物：
${story.characters.map((c) => `- ${c.name}（${c.role}）：${c.personality}；秘密：${c.secret || '无'}；说话：${c.voice}`).join('\n')}
全剧大纲：
${story.episodes.map((e) => `第${e.no}集《${e.title}》：${e.logline || ''}｜爽点：${e.shuang || ''}｜钩子：${e.hook || ''}`).join('\n')}

下面是第 ${no} 集的旧稿，太长、不够爽。按铁律重写。
编辑对这一集的专门意见：${notes || '无'}

旧稿：
${ep.text || '（这一集还没写，按大纲直接写）'}

只输出一个 JSON 对象：
{"no": ${no}, "title": "集标题（一眼看懂、有爽感，可以改）", "text": "正文，500–800 字，分段用 \\n\\n", "shuang": ["本集的爽点，按出现顺序，每条一句"], "hook": "结尾钩子原句", "keyFrames": [{"visual": "一张 2:3 竖图画面，60–100 字，只写看得见的：谁在哪做什么、表情、景别、光线；人物名字用尖括号如 <${names[0]}>；不写对白，画面里不能有任何文字", "chars": ["人物名"]}]}
关键画面 5 个，挑最爽、最好看的瞬间。人物名只能用：${names.join('、')}。只输出 JSON。`;

const t = Date.now();
const r = await fetch('https://api.deepseek.com/chat/completions', {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: 'Bearer dummy' },
  body: JSON.stringify({ model: 'deepseek-v4-pro', messages: [{ role: 'system', content: system }, { role: 'user', content: user }], response_format: { type: 'json_object' }, temperature: 1.0, max_tokens: 16000 }),
});
const j = await r.json();
if (!r.ok) { console.log(JSON.stringify(j).slice(0, 300)); process.exit(1); }
const out = JSON.parse(j.choices[0].message.content);
fs.writeFileSync(path.join(HERE, 'out', `${slug}.ep${no}.v2.json`), JSON.stringify(out, null, 1));
const md = `## 第 ${out.no} 集 · ${out.title}\n\n${out.text}\n\n**爽点**\n${out.shuang.map((s) => `- ${s}`).join('\n')}\n\n**钩子**：${out.hook}\n\n**关键画面**\n${out.keyFrames.map((k, i) => `${i + 1}. ${k.visual}`).join('\n')}\n`;
fs.writeFileSync(path.join(HERE, 'out', `${slug}.ep${no}.v2.md`), md);
console.log(`✓ ${slug} ep${no} ${((Date.now() - t) / 1000).toFixed(0)}s tokens=${j.usage?.total_tokens} 字数=${out.text.length}`);
