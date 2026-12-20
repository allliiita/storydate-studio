// 逐字校验：列出 src/lib/prompts/index.ts 里所有长字符串字面量，标出规格书原文中找不到的（应只剩【平台自写】/【改动】）。
import fs from 'node:fs';
const spec = fs.readFileSync(process.argv[2], 'utf8');
const src = fs.readFileSync('src/lib/prompts/index.ts', 'utf8');
const lits = [...src.matchAll(/'((?:[^'\\\n]|\\.){12,})'/g)].map(m => m[1].replace(/\\'/g, "'"));
let miss = 0;
for (const l of lits) {
  const probe = l.replace(/\$\{[^}]+\}/g, '\u0000').split('\u0000').filter(x => x.length >= 8);
  const ok = probe.every(p => spec.includes(p));
  if (!ok) { miss++; console.log('NOT IN SPEC:', l.slice(0, 140)); }
}
console.log(`checked ${lits.length} literals, ${miss} not found in spec`);
