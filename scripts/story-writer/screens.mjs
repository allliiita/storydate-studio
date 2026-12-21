// 每屏一句：把某个故事的若干集改写成手机竖屏的“一屏一句”格式。每集只调用 1 次；已写好的集跳过。
// 用法：NODE_USE_ENV_PROXY=1 node screens.mjs <slug> <集号,集号,...|all>
// 输出：out/<slug>.screens.json（全部集）+ out/<slug>.screens.md（可读版）
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const [slug, which = 'all'] = process.argv.slice(2);
const story = JSON.parse(fs.readFileSync(path.join(HERE, 'out', `${slug}.json`), 'utf8'));
const names = story.characters.map((c) => c.name);
const heroine = story.characters.find((c) => c.role.includes('女主'))?.name || names[0];
const outFile = path.join(HERE, 'out', `${slug}.screens.json`);
const done = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : { episodes: [] };

const EXAMPLES = `参考文风（另一部作品里的句子，学它的手法，不要照抄内容）：
- 兵部来人收兵符，翻遍了灵堂，最后在萧烈那只空袖管里摸到了——他把兵符缝进了断臂的袖子。
- 萧烈坐在门槛上，用仅剩的右手给自己斟酒，斟一杯，洒一半。
- 圣旨下得很快，追封金册上把「婉」字写成了「宛」。陛下说，反正念起来一样。
- 「鹤顶红磨得这样细，倒比尚宫局的手艺还好。」她仍旧把粉扑上了脸。
- 陈戈在府门外坐到天明，雪埋到了腰。
手法：一个具体到能看见的细节 + 一个反差或一句狠话；不解释情绪，让读者自己疼、自己爽。`;

const system = `你是竖屏短剧和手机互动小说的王牌编剧。读者在深夜刷手机，一屏只看一句话。
铁律：
- 一屏一句：每一屏只有一句话，12–32 个字。读者不用动脑子就能看懂，并且立刻有情绪（爽、气、心疼、好笑、发毛）。
- 每一句都要抓人：要么是一个看得见的具体细节，要么是一句狠话或好笑的台词，要么是一个反转。没有过渡句、没有铺垫句、没有解释句。
- 每一屏都要过“删除测试”：删掉这一屏，读者会少一份情绪吗？不会就删。不准写流水账（做菜、走路、换衣服的步骤最多一屏，而且要写成最馋人、最好看的那一下）。
- 每屏都想想读者在这一刻的情绪：爽、气、心疼、笑、发毛，至少占一种；连续三屏同一个情绪就要换节奏。
- 对白单独成屏，用「」，前面写说话人，如：巴图：「你也配？」。女主“我”的对白写成：我：「……」。
- 第一人称“我”，“我”就是女主${heroine}。
- 一集 28–40 屏。第一屏就是冲突或打脸。中间至少 3 个爽点，回报要当场兑现、具体到数字或物件。最后一屏是钩子，让人非点下一集不可。
- 禁止：仿佛、似乎、心中一震、眼神闪过一丝、嘴角勾起、一抹、空气凝固、命运、不禁、竟然连用；排比抒情；总结句；真实明星或品牌名字；说教。
${EXAMPLES}`;

function userPrompt(ep) {
  return `剧名：${story.title}
人物：
${story.characters.map((c) => `- ${c.name}（${c.role}）：${c.personality}；秘密：${c.secret || '无'}；说话：${c.voice}`).join('\n')}
全剧大纲：
${story.episodes.map((e) => `第${e.no}集《${e.title}》：${e.logline || ''}｜爽点：${[].concat(e.shuang || '').join('；')}｜钩子：${e.hook || ''}`).join('\n')}

把第 ${ep.no} 集改写成“一屏一句”。下面是这一集的旧稿，情节可以保留，也可以为了更爽更狠而改动，但不能和大纲的前后集冲突：
${ep.text || '（旧稿缺失，按大纲直接写）'}

只输出一个 JSON 对象：
{"no": ${ep.no}, "title": "集标题（一眼看懂、有爽感）", "screens": ["第一屏", "第二屏", "……"], "shuang": ["本集爽点，按顺序"], "hook": "最后一屏原句", "keyFrames": [{"at": 屏号, "visual": "这一屏配的 2:3 竖图：60–100 字，只写看得见的（谁在哪、在做什么、表情、景别、光线），人物名字用尖括号如 <${names[0]}>；不写对白，画面里不能有任何文字", "chars": ["人物名"]}]}
keyFrames 4–6 个，放在最爽、最好看的那几屏。人物名只能用：${names.join('、')}。只输出 JSON。`;
}

async function call(ep) {
  const t = Date.now();
  for (let k = 0; ; k++) {
    const r = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer dummy' },
      body: JSON.stringify({ model: 'deepseek-v4-pro', messages: [{ role: 'system', content: system }, { role: 'user', content: userPrompt(ep) }], response_format: { type: 'json_object' }, temperature: 1.0, max_tokens: 16000 }),
    }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
    if (r.ok) {
      const j = await r.json();
      const out = JSON.parse(j.choices[0].message.content);
      console.log(`✓ ${slug} ep${ep.no} ${((Date.now() - t) / 1000).toFixed(0)}s tokens=${j.usage?.total_tokens} 屏数=${out.screens.length}`);
      return out;
    }
    const msg = await r.text();
    if (r.status === 402 || k >= 3) throw new Error(`${slug} ep${ep.no}: HTTP ${r.status} ${msg.slice(0, 120)}`);
    console.log(`… ${slug} ep${ep.no} HTTP ${r.status}，稍后重连`);
    await new Promise((z) => setTimeout(z, r.status === 429 ? 30000 : 3000));
  }
}

const wanted = which === 'all' ? story.episodes.map((e) => e.no) : which.split(',').map(Number);
const todo = story.episodes.filter((e) => wanted.includes(e.no) && !done.episodes.some((d) => d.no === e.no));
// 用最新的改稿（v2）当旧稿
for (const e of todo) {
  const v2 = path.join(HERE, 'out', `${slug}.ep${e.no}.v2.json`);
  if (fs.existsSync(v2)) e.text = JSON.parse(fs.readFileSync(v2, 'utf8')).text;
}
// 同时最多 3 个请求，避免限流
const queue = [...todo];
await Promise.all(Array.from({ length: 3 }, async () => {
  while (queue.length) {
    const ep = queue.shift();
    try {
      const out = await call(ep);
      done.episodes = [...done.episodes.filter((d) => d.no !== out.no), out].sort((a, b) => a.no - b.no);
      fs.writeFileSync(outFile, JSON.stringify({ slug, title: story.title, episodes: done.episodes }, null, 1));
    } catch (e) { console.log('✗', e.message); }
  }
}));

const md = [`# ${story.title}`, '', ...done.episodes.flatMap((e) => [
  `## 第 ${e.no} 集 · ${e.title}`, '',
  ...e.screens.map((s, i) => { const f = e.keyFrames?.find((k) => k.at === i + 1); return `${i + 1}. ${s}${f ? `\n   > 🖼 ${f.visual}` : ''}`; }),
  '', `**爽点**：${[].concat(e.shuang).join('；')}`, '', '---', '',
])].join('\n');
fs.writeFileSync(path.join(HERE, 'out', `${slug}.screens.md`), md);
