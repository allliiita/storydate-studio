// 第三版：按 research/台词手册.md（DeepSeek 学真实爆款短剧台词后写的）重写“一屏一句”稿。每集只调用 1 次；已写好的集跳过。
// 用法：NODE_USE_ENV_PROXY=1 node rewrite.mjs <slug> <集号,集号,...|all>
// 输出：out/<slug>.v3.json（全部集）+ out/<slug>.v3.md（可读版）
import fs from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const [slug, which = 'all'] = process.argv.slice(2);
const story = JSON.parse(fs.readFileSync(path.join(HERE, 'out', `${slug}.json`), 'utf8'));
const names = story.characters.map((c) => c.name);
const heroine = story.characters.find((c) => c.role.includes('女主'))?.name || names[0];
const outFile = path.join(HERE, 'out', `${slug}.v3.json`);
const brief = fs.readFileSync(path.join(HERE, 'briefs', `${slug}.md`), 'utf8');
const prev = JSON.parse(fs.readFileSync(path.join(HERE, 'out', `${slug}.screens.json`), 'utf8'));
// 台词手册：只取 一（真实台词）、三（硬规则）和 四 里本故事那一段；不取“一·补”（模型凭记忆写的，不可靠）
const hb = fs.readFileSync(path.join(HERE, 'research', '台词手册.md'), 'utf8').split(/\n(?=# )/);
const sec = (k) => hb.find((x) => x.startsWith(`# ${k}`)) || '';
const part4 = sec('四、').split(/\n(?=## )/).find((x) => x.startsWith(`## ${{ khan: 1, hu: 2, mem: 3 }[slug]}.`)) || '';
const part2 = sec('二、').split(/\n(?=## )/).find((x) => x.startsWith(`## ${{ khan: 1, hu: 2, mem: 3 }[slug]}.`)) || '';
const HANDBOOK = [sec('一、'), sec('三、'), '# 上一版被点名的坏句子（一律不准再出现，也不准换个说法照搬同一个意象）\n' + part2, '# 四、本故事的方向（参考，不是死命令）\n' + part4].join('\n\n');
const EXTRA = {
  mem: '这个故事的女主是“破碎女孩”：先碎、先忍、先被踩到底，观众心疼她；狠劲儿要攒到后面才当众爆，不要一上来就是毒舌强势女，第1集不要让她当众赢。不写车震之类的下三路桥段。证据逻辑：陆行舟的疤在左腕，周若晴对外说是右臂——这才是破绽；不要拿女主自己身上的伤当证据。',
  hu: '女主的黑发完全顺直，不要写成卷发。',
  khan: '',
}[slug];
const done = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : { episodes: [] };

const system = `你是做过几十部爆款女频短剧的编剧，刚带新人学完一份《短剧台词手册》。现在你亲自按手册重写。
读者在深夜刷手机，一屏只看一句话，不动脑子就要懂、就要有情绪。

${HANDBOOK}

格式铁律：
- 一屏一句。对白单独成屏，写成 名字：「……」，女主写成 我：「……」；对白尽量 ≤15 字，像人在吵架。动作屏 ≤20 字，只写看得见的那一下。
- 第一人称“我”就是女主${heroine}。
- 一集 25–40 屏。第一屏就是冲突。中间至少 3 个爽点，当场兑现，落到具体数字、物件、谁跪、谁脸色变。最后一屏是让人非点下一集的问题。
- 不用比喻、不写意象、不写内心旁白和总结句、不用“仿佛/似乎/一抹/竟然/突然”。情绪靠台词和动作，不靠形容词。
- 不写真实明星、品牌。
${EXTRA}`;

function userPrompt(ep) {
  return `用户最初给的设定（最优先，不能违背）：\n${brief}\n\n剧名：${story.title}
人物：
${story.characters.map((c) => `- ${c.name}（${c.role}）：${c.personality}；秘密：${c.secret || '无'}；说话：${c.voice}`).join('\n')}
全剧大纲：
${story.episodes.map((e) => `第${e.no}集《${e.title}》：${e.logline || ''}｜爽点：${[].concat(e.shuang || '').join('；')}｜钩子：${e.hook || ''}`).join('\n')}

按手册从零写第 ${ep.no} 集（旧稿已作废，不给你看）。按上面大纲里这一集的情节写，可以为了更爽更狠改细节，但不能和前后集冲突。
每一屏写完都自问：这是真实短剧里演员会说出口的话吗？观众不动脑能懂吗？不是就重写这一屏。
做饭、跳舞、走路这类过程最多 2 屏，只写最爽的那一下。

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
      body: JSON.stringify({ model: 'deepseek-v4-pro', messages: [{ role: 'system', content: system }, { role: 'user', content: userPrompt(ep) }], response_format: { type: 'json_object' }, temperature: 1.0, max_tokens: 24000 }),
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
fs.writeFileSync(path.join(HERE, 'out', `${slug}.v3.md`), md);
