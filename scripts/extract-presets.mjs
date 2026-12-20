// 从规格书 1.1 节逐字解析 wind-comic 155 个画风预设（MIT）。用法: node scripts/extract-presets.mjs <spec.md>
import fs from 'node:fs';
const spec = fs.readFileSync(process.argv[2], 'utf8');
const lines = spec.split('\n');
const start = lines.findIndex(l => l.startsWith('### 1.1 `wind-comic`'));
const end = lines.findIndex(l => l.startsWith('### 1.2 `wind-comic`'));
const out = [];
for (const l of lines.slice(start, end)) {
  if (!/^\| \d+ \|/.test(l)) continue;
  const cells = l.split(' | ');
  if (cells.length !== 8) throw new Error('列数异常: ' + l);
  const [num, id, name, nameEn, cat, frag, neg, src] = cells;
  const strip = s => s.replace(/^`|`$/g, '');
  out.push({
    n: Number(num.replace('| ', '')), id: strip(id), name, nameEn, category: strip(cat),
    promptFragment: frag, negativePrompt: neg === '（无）' ? undefined : neg,
    source: strip(src.replace(/ \|$/, '')),
  });
}
if (out.length !== 155) throw new Error('数量不是 155: ' + out.length);
// 自检：每条都能在原文行中逐字还原
for (const p of out) {
  const row = `| ${p.n} | \`${p.id}\` | ${p.name} | ${p.nameEn} | \`${p.category}\` | ${p.promptFragment} | ${p.negativePrompt ?? '（无）'} |`;
  if (!spec.includes(row)) throw new Error('还原失败: ' + p.id);
}
fs.writeFileSync('src/lib/prompts/style-presets.json', JSON.stringify(out, null, 1));
console.log('ok', out.length, 'with negative:', out.filter(p => p.negativePrompt).map(p => p.id).join(','));
