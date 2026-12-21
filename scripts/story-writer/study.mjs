// 让 DeepSeek 先“学短剧台词”：读真实爆款字幕 + 写法文章，对照我们现有的一屏一句稿，
// 写一份《短剧台词手册》到 research/台词手册.md。只调用一次模型，不重试多抽。
// 用法：NODE_USE_ENV_PROXY=1 node scripts/story-writer/study.mjs
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const R = path.join(HERE, 'research');
const read = (f) => fs.readFileSync(path.join(R, f), 'utf8');

const corpus = ['01-高铁蓝牙.txt', '02-影卫.txt', '03-写法文章.md', '04-爆款标题.md'].map((f) => `===== ${f} =====\n${read(f)}`).join('\n\n');

const ours = ['khan', 'hu', 'mem'].map((slug) => {
  const f = path.join(HERE, 'out', `${slug}.screens.json`);
  if (!fs.existsSync(f)) return '';
  const s = JSON.parse(fs.readFileSync(f, 'utf8'));
  const e = s.episodes[0];
  return `===== 我们的稿：${s.title} 第1集《${e.title}》 =====\n${e.screens.map((x, i) => `${i + 1}. ${x}`).join('\n')}`;
}).join('\n\n');

const system = `你是做过几十部爆款女频短剧的编剧总监，专门带新人。你说话直接，不客套，不写空话，每条结论都要拿原文台词当证据。`;

const user = `下面是两部百万播放女频短剧的真实字幕节选、两篇行业写法文章、一批爆款标题。
再下面是我们自己写的三个故事第1集（“一屏一句”格式，用户说“太AI了，不够爽”）。

请你先认真学真实台词，再诊断我们的稿，最后写一份新人能照着用的《短剧台词手册》。用 Markdown 输出，结构如下：

# 一、真实爆款台词是怎么说话的
挑出 15–20 句最有效的原句（直接引用），每句后面一行说清楚：它在干什么（立人设/挑衅/打脸/埋钩子/反转/情绪爆点），为什么观众不用动脑就懂、就上头。
然后总结出规律（比如：口语、短、具体物件和数字、反问、当众、对比“苦日子/好日子”、誓言回旋镖、倒计时……以你从原文看到的为准，不要编）。

# 二、我们的稿为什么“AI味”
从我们三集里各挑 5–8 句最典型的问题句，原句照抄，指出毛病（文绉绉、比喻、意象、旁白腔、没冲突、观众要想一下才懂、情绪靠形容词……），再给出按真实短剧口吻改好的一句。

# 三、手册：写台词的 15 条硬规则
每条一句话规则 + 一个“反例→正例”。

# 四、套到我们三个故事上
三个故事（可汗/胡姬/破碎女孩）各写：第1集应该用哪种开场钩子；3 句可以直接用的狠台词；女主一句口头禅；反派一句让观众恨得牙痒的台词；第3集的大爽点是什么（当众、谁跪、谁脸色变）。

不要写任何开场白和结尾客套。

${corpus}

${ours}`;

const t = Date.now();
const r = await fetch('https://api.deepseek.com/chat/completions', {
  method: 'POST',
  headers: { 'content-type': 'application/json', authorization: 'Bearer dummy' },
  body: JSON.stringify({ model: 'deepseek-v4-pro', messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.8, max_tokens: 16000 }),
});
if (!r.ok) { console.log(`✗ HTTP ${r.status} ${(await r.text()).slice(0, 200)}`); process.exit(1); }
const j = await r.json();
const out = path.join(R, '台词手册.md');
fs.writeFileSync(out, j.choices[0].message.content);
console.log(`✓ ${((Date.now() - t) / 1000).toFixed(0)}s tokens=${j.usage?.total_tokens} → ${out}`);
