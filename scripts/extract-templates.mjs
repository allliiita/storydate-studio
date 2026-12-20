// 从规格书按起止标记逐字截取 MIT 来源的提示词模板。用法: node scripts/extract-templates.mjs <spec.md>
import fs from 'node:fs';
const spec = fs.readFileSync(process.argv[2], 'utf8');
function cut(startMarker, endMarker, { includeEnd = true } = {}) {
  const s = spec.indexOf(startMarker);
  if (s < 0 || spec.indexOf(startMarker, s + 1) >= 0 && false) throw new Error('start not found: ' + startMarker);
  const e = spec.indexOf(endMarker, s);
  if (e < 0) throw new Error('end not found: ' + endMarker);
  return spec.slice(s, includeEnd ? e + endMarker.length : e);
}
const t = {
  vimaxFront: {
    source: 'vimax · agents/character_portraits_generator.py · MIT',
    text: cut('Generate a full-body, front-view portrait', 'Style: {style}'),
  },
  dramaSkillsSheetSkeleton: {
    source: 'drama-skills · docs/character-turnaround-sheet-prompts.md · MIT',
    text: cut('1. 【项目风格标签】人物设定参考图', '不出现可读文字。'),
  },
  dramaSkillsSheetFillRule: {
    source: 'drama-skills · docs/character-turnaround-sheet-prompts.md · MIT',
    text: cut('填完删掉空项、括号和', '设计描述本身不带风格词。'),
  },
  toonflowScene: {
    source: 'Toonflow-app · packages/skills/workflow/references/methods/formatRules/assets.md（四、场景主视图）· MIT',
    text: cut('{画风文字}场景主视图：', '仅改变哪个时段、状态或视角。}'),
  },
  vimaxStoryboardSystem: {
    source: 'vimax · agents/storyboard_artist.py（system_prompt_template_design_storyboard）· MIT',
    text: cut('[Role]\nYou are a professional storyboard artist', 'When describing a character, it is necessary to indicate the direction they are facing.\n"""', { includeEnd: false })
      + 'When describing a character, it is necessary to indicate the direction they are facing.\n',
  },
  vimaxStoryboardHuman: {
    source: 'vimax · agents/storyboard_artist.py（human_prompt_template_design_storyboard）· MIT',
    text: cut('<SCRIPT>\n{script_str}', '</USER_REQUIREMENT>'),
  },
  windDnaSystem: {
    source: 'wind-comic · lib/character-dna.ts（SYSTEM_PROMPT）· MIT',
    text: cut('你是 AI 视频后期的角色识别师。', '未识别的字段写空字符串 "" — 不要用 null.'),
  },
};
// vimaxStoryboardSystem 的截取：确认是 design_storyboard 那一段（不是 decompose）
if (!t.vimaxStoryboardSystem.text.includes('storyboard artist') || t.vimaxStoryboardSystem.text.includes('visual text analyst'))
  throw new Error('storyboard system 截取范围异常');
for (const [k, v] of Object.entries(t)) if (!spec.includes(v.text.trimEnd())) throw new Error('verbatim fail ' + k);
fs.writeFileSync('src/lib/prompts/templates.json', JSON.stringify(t, null, 1));
for (const [k, v] of Object.entries(t)) console.log(k, v.text.length);
