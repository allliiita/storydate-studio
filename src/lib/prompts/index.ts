/**
 * StoryDate 提示词库。
 *
 * 规则：
 *  - 标注【原文】的常量/模板逐字来自规格书中 MIT 协议仓库原文（scripts/verify-prompts.mjs 逐字校验）。
 *  - 标注【经您批准的改动】的地方，按您 2026-12-20 的确认修改，并在界面中显示改动说明。
 *  - 标注【平台自写】的是把原文模板拼接起来所必需的连接文字，界面中同样显示。
 *  - 不含任何 huobao-drama（CC BY-NC-SA 4.0）或 agent-skills（无协议）原文。
 */
import presetsJson from './style-presets.json';
import templates from './templates.json';

export interface StylePreset {
  n: number;
  id: string;
  name: string;
  nameEn: string;
  category: 'realistic' | 'anime' | 'artistic' | 'retro' | 'experimental';
  promptFragment: string;
  negativePrompt?: string;
  source: string;
}

export const ALL_STYLE_PRESETS = presetsJson as StylePreset[];

/** 【经您批准的改动】隐藏：提示词里直接写了工作室/个人名字的 34 个 + 写了作品/品牌名的 20 个。 */
export const HIDDEN_STUDIO_OR_PERSON = [
  'modern-anime', 'ghibli', 'makoto-shinkai', 'kyoani', 'mihoyo-game', 'kyoani-softlight', 'mappa-dark-action',
  'shojo-sakura', 'toei-classic-70s', 'shinkai-godray', 'retro-space-opera', 'trigger-explosive',
  'oil-painting', 'woodcut', 'pop-art', 'art-nouveau', 'impressionism', 'surrealism', 'gothic', 'psychedelic-poster',
  'bauhaus', 'expressionism', 'abstract-expressionism', 'pointillism', 'etching-intaglio',
  'hk-90s', 'black-white-classic', 'ukiyoe', 'technicolor50s', 'soviet-constructivism', 'spaghetti-western',
  'euro-art-cinema', 'biopunk', 'abstract',
];
export const HIDDEN_WORK_OR_BRAND = [
  'fashion-editorial', 'mecha', 'seinen-dark', 'donghua', 'american-comic', 'wushan-ink', 'haitang-ethereal',
  'donghua-3d-toon', 'sports-anime-kinetic', 'retro-super-robot', 'gothic-lolita-dark', 'manga-bw-screentone',
  'magical-girl-burst', 'seinen-dark-realism', 'xianxia-donghua', 'neo-noir-rain', 'pulp-cover', 'wartime-newsreel',
  'cyberpunk', 'afrofuturism',
];
const HIDDEN = new Set([...HIDDEN_STUDIO_OR_PERSON, ...HIDDEN_WORK_OR_BRAND]);
export const STYLE_PRESETS = ALL_STYLE_PRESETS.filter((p) => !HIDDEN.has(p.id));

export function getStyleById(id?: string): StylePreset | undefined {
  return ALL_STYLE_PRESETS.find((p) => p.id === id);
}

/** 【原文】wind-comic lib/style-presets.ts（MIT）：分类与中文标签 */
export const STYLE_CATEGORIES: { id: StylePreset['category']; label: string }[] = [
  { id: 'realistic', label: '写实' },
  { id: 'anime', label: '动漫' },
  { id: 'artistic', label: '艺术' },
  { id: 'retro', label: '复古' },
  { id: 'experimental', label: '实验' },
];
export function categoryLabel(category: string): string {
  return STYLE_CATEGORIES.find((c) => c.id === category)?.label ?? category;
}

/** 【原文】wind-comic lib/style-presets.ts（MIT）：画风搜索逻辑 */
export function searchStyles(query: string, presets: StylePreset[] = STYLE_PRESETS): StylePreset[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return presets;
  return presets.filter((p) =>
    p.name.toLowerCase().includes(q) ||
    p.nameEn.toLowerCase().includes(q) ||
    p.category.toLowerCase().includes(q) ||
    categoryLabel(p.category).includes(q) ||
    (p.promptFragment || '').toLowerCase().includes(q),
  );
}

/** 【原文】wind-comic applyStyleToPrompt（MIT）：画风片段用英文逗号拼到提示词末尾 */
export function applyStyleToPrompt(basePrompt: string, style?: StylePreset): string {
  if (!style) return basePrompt;
  return `${basePrompt}, ${style.promptFragment}`;
}

/**
 * 【平台自写】画风负向词的传递方式。生图模型接口没有独立的负向参数，
 * 沿用 wind-comic 封面模板自己的写法 `Negative: ...`（见 buildCoverPrompts）附在末尾。
 */
export function appendStyleNegative(prompt: string, style?: StylePreset): string {
  if (!style?.negativePrompt) return prompt;
  return `${prompt} Negative: ${style.negativePrompt}.`;
}

// ───────────────────────── 画风确认图（Style Bible） ─────────────────────────

/** 题材选项。【平台自写】wind-comic 的 isAncient() 来自 genre-vocab.ts，规格书未收录，这里改为由您直接选题材。 */
export const GENRES = [
  { id: '', label: '（不指定，默认）' },
  { id: 'ancient', label: '古装 / 古风' },
  { id: '言情 甜宠 romance', label: '言情 / 甜宠' },
  { id: '校园 青春', label: '校园 / 青春' },
  { id: '职场 都市', label: '职场 / 都市' },
  { id: '悬疑 惊悚', label: '悬疑 / 惊悚' },
  { id: '科幻 赛博', label: '科幻 / 赛博' },
  { id: '民国', label: '民国' },
  { id: '童话', label: '童话 / 动画' },
];

/** 【原文】wind-comic lib/style-bible.ts（MIT）getMoodWordsForGenre */
function getMoodWordsForGenre(genre: string): string {
  const g = genre.toLowerCase();
  if (g === 'ancient') {
    return 'warm amber lighting, soft volumetric haze, ink-wash painterly grade, jade and crimson palette, low contrast highlights';
  }
  if (/赛博|科幻|未来|cyber|sci-fi|future|mech/.test(g)) {
    return 'neon cyan and magenta bloom, deep teal shadows, anamorphic lens flares, high contrast cinematic grade, wet asphalt highlights';
  }
  if (/恐怖|惊悚|悬疑|horror|thriller|mystery/.test(g)) {
    return 'cold steel-blue shadows, single source key light, hard shadow falloff, desaturated palette, grainy film noise';
  }
  if (/校园|青春|youth|campus|slice/.test(g)) {
    return 'soft golden hour backlight, pastel palette, low contrast film grain, dreamy bokeh, lifted shadows';
  }
  if (/言情|甜宠|romance/.test(g)) {
    return 'warm peach highlights, soft rim light, creamy bokeh, gentle film grain, lifted milk shadows';
  }
  if (/职场|都市|urban|workplace/.test(g)) {
    return 'cool tungsten white balance, sharp practical lighting, glass and steel reflections, balanced cinematic grade';
  }
  if (/民国|1920|1930|republic/.test(g)) {
    return 'sepia warm tones, oil-lamp glow, fine film grain, vintage Kodachrome palette, soft halation around highlights';
  }
  if (/动画|cartoon|kids|童话|fable/.test(g)) {
    return 'saturated primary colors, soft cel-shading, even diffuse lighting, clean line work, no grain';
  }
  return 'balanced cinematic grade, natural lighting, controlled contrast, fine film grain';
}

/** 【经您批准的改动】buildStyleBiblePrompt 末尾删除的 Midjourney 参数 */
export const STYLE_BIBLE_REMOVED_FLAGS = '--ar ${aspect} --s 250 --no people --no person --no character --no face';

/**
 * 【原文】wind-comic lib/style-bible.ts（MIT）buildStyleBiblePrompt。
 * 【经您批准的改动】删除末尾 Midjourney 参数（见 STYLE_BIBLE_REMOVED_FLAGS），画幅改由接口参数设置。
 */
export function buildStyleBiblePrompt(input: { styleKeywords: string; genre?: string; moodHint?: string }): string {
  const style = (input.styleKeywords || '').trim() || 'cinematic, 35mm, professional cinematography';
  const moodWords = getMoodWordsForGenre(input.genre || '');
  const moodHint = (input.moodHint || '').trim().slice(0, 80);
  const parts: string[] = [
    'cinematic key art poster, single canonical look frame',
    style,
    moodWords,
  ];
  if (moodHint) parts.push(`overall mood: ${moodHint}`);
  parts.push(
    'establishing wide composition, atmospheric depth, foreground midground background separation',
    'no specific characters, no faces, no body figures, environmental abstract composition',
    'matte painting quality, controlled palette, consistent rendering language',
    'this frame defines the visual identity for the entire series',
  );
  return parts.join(', ');
}

// ───────────────────────── 角色定妆照 ─────────────────────────

export const VIMAX_FRONT_ORIGINAL = templates.vimaxFront.text;
const VIMAX_FRONT_OLD = 'Use a wide 16:9 landscape canvas, not a vertical portrait canvas. The character should be centered in the image, occupying the middle of the wide frame with enough horizontal empty space.';
const VIMAX_FRONT_NEW = 'Use a vertical 2:3 portrait canvas. The character should be centered in the image, occupying the middle of the frame.';
export const VIMAX_FRONT_CHANGE_NOTE =
  `【经您批准的改动】原文「${VIMAX_FRONT_OLD}」改为「${VIMAX_FRONT_NEW}」，其余逐字保留。`;
if (!VIMAX_FRONT_ORIGINAL.includes(VIMAX_FRONT_OLD)) throw new Error('vimax 定妆模板原文与预期不符');
export const VIMAX_FRONT_TEMPLATE = VIMAX_FRONT_ORIGINAL.replace(VIMAX_FRONT_OLD, VIMAX_FRONT_NEW);

/** vimax 定妆模板填空：identifier=角色名，features=已确认外貌（逐字），style=锁定画风片段（逐字） */
export function buildPortraitPrompt(name: string, appearance: string, style: StylePreset): string {
  return VIMAX_FRONT_TEMPLATE
    .replace('{identifier}', name)
    .replace('{features}', appearance)
    .replace('{style}', style.promptFragment);
}

// ───────────────────────── 角色设定图（drama-skills 骨架） ─────────────────────────

export const DS_SKELETON = templates.dramaSkillsSheetSkeleton.text;
export const DS_FILL_RULE = templates.dramaSkillsSheetFillRule.text;

/** 把骨架切成「固定文字 + 〔填空〕」片段，供界面逐格填写 */
export interface SkeletonLine {
  no: number;
  label: string; // 字段名（拼装时删除）
  segments: Array<{ kind: 'text'; text: string } | { kind: 'slot'; key: string; hint: string }>;
}
export function parseSkeleton(): SkeletonLine[] {
  return DS_SKELETON.split('\n').map((raw) => {
    const m = raw.match(/^(\d+)\. (.*)$/);
    if (!m) throw new Error('骨架行异常: ' + raw);
    const no = Number(m[1]);
    let body = m[2];
    let label = '';
    const lm = body.match(/^([^〔【：]+)：/);
    if (lm && no !== 1) { label = lm[1]; body = body.slice(lm[0].length); }
    const segments: SkeletonLine['segments'] = [];
    let i = 0, k = 0;
    const re = /〔([^〕]*)〕|【项目风格标签】/g;
    let mm: RegExpExecArray | null;
    while ((mm = re.exec(body))) {
      if (mm.index > i) segments.push({ kind: 'text', text: body.slice(i, mm.index) });
      if (mm[0] === '【项目风格标签】') segments.push({ kind: 'slot', key: 'style', hint: '项目风格标签（自动填入已锁定画风）' });
      else segments.push({ kind: 'slot', key: `l${no}s${k++}`, hint: mm[1] });
      i = mm.index + mm[0].length;
    }
    if (i < body.length) segments.push({ kind: 'text', text: body.slice(i) });
    return { no, label, segments };
  });
}

/**
 * 按 drama-skills 填写规则拼装：「填完删掉空项、括号和字段名」。
 * 第 1 行【项目风格标签】填入锁定画风片段（逐字，按原文规则前置）；第 2 行“外观特征”整格填入已确认外貌（逐字）。
 * 某行全部填空都留空 → 整行删除（空项）。
 */
export function buildSheetPrompt(values: Record<string, string>): string {
  const lines = parseSkeleton();
  const out: string[] = [];
  for (const line of lines) {
    const slots = line.segments.filter((s) => s.kind === 'slot');
    const filled = slots.filter((s) => (values[(s as { key: string }).key] || '').trim());
    if (slots.length > 0 && filled.length === 0) continue;
    let text = '';
    for (const seg of line.segments) {
      if (seg.kind === 'text') text += seg.text;
      else {
        const v = (values[seg.key] || '').trim();
        text += seg.key === 'style' ? `【${v}】` : v;
      }
    }
    out.push(text.trim());
  }
  return out.join('');
}

/** 【原文】wind-comic lib/character-studio.ts（MIT）四视图 */
export const TURNAROUND_VIEWS = [
  { id: 'front', label: '正面', directive: 'front view, facing camera directly, symmetrical pose' },
  { id: 'three_quarter', label: '四分之三侧', directive: 'three-quarter view, body turned about 45 degrees' },
  { id: 'side', label: '正侧面', directive: 'full side profile view, turned 90 degrees' },
  { id: 'back', label: '背面', directive: 'back view, facing away from the camera' },
] as const;
const SHEET_CONSTRAINT =
  'full body, neutral A-pose, plain light-grey studio background, character model sheet, ' +
  'identical character across all views, same face, same outfit, consistent proportions, no text';

/**
 * 【原文】wind-comic buildTurnaroundPrompts（MIT）单视图版本：主体(name + 身份块) + 视图机位 + 一致性约束 + 风格。
 * 身份块固定传入已确认外貌（逐字），以满足“外貌逐字进入每张图”的要求。
 */
export function buildTurnaroundPrompt(name: string, appearance: string, viewId: string, style: StylePreset): string {
  const v = TURNAROUND_VIEWS.find((x) => x.id === viewId) ?? TURNAROUND_VIEWS[0];
  const parts = [name.trim() || 'the character'];
  if (appearance.trim()) parts.push(appearance.trim());
  parts.push(v.directive);
  parts.push(SHEET_CONSTRAINT);
  parts.push(style.promptFragment);
  return parts.join(', ');
}

// ───────────────────────── 场景设定图（Toonflow-app 场景主视图） ─────────────────────────

export const TOONFLOW_SCENE_TEMPLATE = templates.toonflowScene.text;
/** 【平台自写】经您批准借鉴的思路 (a)，用自己的文字实现 */
/**
 * 【自写，非原文】所有生图提示词末尾统一追加：画面里不出现任何文字。
 * 原因：画风确认图模板以 “cinematic key art poster” 开头，模型会自己加海报标题；简介里的对白也会被写进图里。
 */
export const NO_TEXT_RULE = 'No text of any kind in the image: no title, no letters, no captions, no signature, no watermark.';

export const SCENE_NO_PEOPLE_RULE = '画面中不出现任何人物，包括背影、剪影，以及镜子、玻璃、水面等倒影中的人影。';

export function parseSceneSlots(): string[] {
  // “有真实参考才填写”那一行整体作为一个可选项（refLine），其中的 {{ref N}} 不算填空
  const body = TOONFLOW_SCENE_TEMPLATE.split('\n').filter((l) => !l.startsWith('{有真实参考才填写')).join('\n');
  return [...body.matchAll(/\{([^{}]+)\}/g)].map((m) => m[1]).filter((s) => s !== '画风文字');
}

/** 填空拼装：{画风文字} = 锁定画风片段（逐字）；“有真实参考才填写”那一行没填就整行删除（原文规则）。 */
export function buildScenePrompt(values: Record<string, string>, style: StylePreset): string {
  const lines = TOONFLOW_SCENE_TEMPLATE.split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if (line.startsWith('{有真实参考才填写')) {
      const v = (values['refLine'] || '').trim();
      if (v) out.push(v);
      continue;
    }
    let l = line.replace('{画风文字}', style.promptFragment);
    l = l.replace(/\{([^{}]+)\}/g, (_, k) => (values[k] || '').trim());
    out.push(l);
  }
  out.push(SCENE_NO_PEOPLE_RULE);
  return out.join('\n');
}

// ───────────────────────── 分镜（vimax 分镜师） ─────────────────────────

export const STORYBOARD_SYSTEM_TEMPLATE = templates.vimaxStoryboardSystem.text;
export const STORYBOARD_HUMAN_TEMPLATE = templates.vimaxStoryboardHuman.text;
/** 【平台自写】vimax 原代码中 {format_instructions} 由 LangChain 自动生成，规格书未收录，这里写明 JSON 结构。 */
export const STORYBOARD_FORMAT_INSTRUCTIONS =
  'Return a single JSON object: {"storyboard": [{"idx": 0, "is_last": false, "cam_idx": 0, "visual_desc": "...", "audio_desc": "..."}]}. ' +
  'idx counts from 0; is_last is true only for the final shot; cam_idx is the camera position index; ' +
  'visual_desc is the visual description of the shot; audio_desc is the dialogue / sound of the shot (empty string if none).';

export function buildStoryboardMessages(script: string, characters: string[], requirement: string) {
  const system = STORYBOARD_SYSTEM_TEMPLATE.replace('{format_instructions}', STORYBOARD_FORMAT_INSTRUCTIONS);
  const human = STORYBOARD_HUMAN_TEMPLATE
    .replace('{script_str}', script.trim())
    .replace('{characters_str}', characters.map((c, i) => `Character ${i}: ${c}`).join('\n'))
    .replace('{user_requirement_str}', requirement.trim());
  return { system, human };
}

// ───────────────────────── 角色 DNA（wind-comic） ─────────────────────────

export const DNA_SYSTEM_PROMPT = templates.windDnaSystem.text;
export type DnaSignature = Partial<Record<
  'eyeShape' | 'jawShape' | 'noseShape' | 'mouthShape' | 'hairStyle' | 'hairColor' | 'skinTone' | 'signatureOutfit', string>>;

/** 【原文】wind-comic normalizeSignature（MIT） */
export function normalizeSignature(raw: unknown): DnaSignature {
  if (!raw || typeof raw !== 'object') return {};
  const out: DnaSignature = {};
  const keys: (keyof DnaSignature)[] = ['eyeShape', 'jawShape', 'noseShape', 'mouthShape', 'hairStyle', 'hairColor', 'skinTone', 'signatureOutfit'];
  for (const k of keys) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === 'string' && v.trim().length > 0) out[k] = v.trim().slice(0, 80);
  }
  return out;
}

/** 【原文】wind-comic buildPromptBlock（MIT） */
export function buildPromptBlock(name: string, sig: DnaSignature): string {
  const fields: string[] = [];
  if (sig.eyeShape) fields.push(`eyes: ${sig.eyeShape}`);
  if (sig.jawShape) fields.push(`jaw: ${sig.jawShape}`);
  if (sig.noseShape) fields.push(`nose: ${sig.noseShape}`);
  if (sig.mouthShape) fields.push(`mouth: ${sig.mouthShape}`);
  if (sig.hairStyle) fields.push(`hair: ${sig.hairStyle}`);
  if (sig.hairColor) fields.push(`hair color: ${sig.hairColor}`);
  if (sig.skinTone) fields.push(`skin: ${sig.skinTone}`);
  if (sig.signatureOutfit) fields.push(`signature: ${sig.signatureOutfit}`);
  if (fields.length === 0) return '';
  const joined = fields.join('; ');
  const body = joined.length > 200 ? joined.slice(0, 200) : joined;
  return `${name} visual DNA: ${body}`;
}

// ───────────────────────── 剧情图拼装 ─────────────────────────

/** 【平台自写】角色外貌块：把每个出场角色的已确认外貌逐字放进提示词 */
export function characterBlock(name: string, appearance: string, dna?: string): string {
  return `${name}: ${appearance}${dna ? ` (${dna})` : ''}`;
}

/** 【平台自写】参考图编号说明，格式沿用 vimax 的 “Reference Image N: …” 写法 */
export function referenceLines(refs: Array<{ label: string }>): string {
  if (!refs.length) return '';
  return refs.map((r, i) => `Reference Image ${i}: ${r.label}`).join('\n');
}

export function buildShotPrompt(input: {
  visualDesc: string;
  characters: Array<{ name: string; appearance: string; dna?: string }>;
  style: StylePreset;
}): string {
  let p = input.visualDesc.trim();
  if (input.characters.length) {
    p += '\n' + input.characters.map((c) => characterBlock(c.name, c.appearance, c.dna)).join('\n');
  }
  return appendStyleNegative(applyStyleToPrompt(p, input.style), input.style);
}

// ───────────────────────── 局部重绘（wind-comic repair-strategy） ─────────────────────────

/** 【原文】wind-comic buildEditPrompt（MIT） */
export function buildEditPrompt(focusHint: string): string {
  const keep = '保持角色长相、服装、画风、光线与整体构图不变';
  const fix = focusHint?.trim() || '修正与剧本描述不符之处';
  return `${fix}。${keep}。只修改需要修改的区域,其余像素尽量保持原样。`;
}

// ───────────────────────── 封面（wind-comic cover-candidates） ─────────────────────────

export const COVER_ASPECT = '9:16';
/** 【原文】wind-comic lib/cover-candidates.ts（MIT） */
export const COVER_COMPOSITIONS = [
  { key: 'portrait', label: '主角特写', hint: 'extreme close-up dramatic portrait of the {SUBJECT}, intense emotional expression, cinematic key light, shallow depth of field' },
  { key: 'dramatic', label: '冲突场面', hint: 'dynamic wide cinematic shot of the {SUBJECT} at the story’s central conflict, dramatic atmosphere, strong silhouette' },
  { key: 'symbolic', label: '意象象征', hint: 'symbolic poster of a single striking visual metaphor of the story featuring the {SUBJECT}, bold color blocking, moody lighting, centered subject' },
] as const;
const COVER_NEGATIVE = 'no text, no words, no letters, no chinese characters, no captions, no watermark, no logo';

/** 【原文】wind-comic buildCoverPrompts（MIT），只取所选的 1 个构图 */
export function buildCoverPrompt(input: { key: string; title: string; protagonist?: string; style?: string; withReference?: boolean }): string {
  const c = COVER_COMPOSITIONS.find((x) => x.key === input.key) ?? COVER_COMPOSITIONS[0];
  const protagonist = (input.protagonist || '').trim();
  const style = (input.style || '').trim() || 'cinematic';
  const title = (input.title || '').trim();
  const subject = protagonist ? `protagonist ${protagonist}` : 'protagonist';
  return [
    `vertical 9:16 short-drama poster key art, ${style} style.`,
    c.hint.replace('{SUBJECT}', subject) + '.',
    title ? `mood evokes the story "${title}".` : '',
    input.withReference ? 'the protagonist must be the same person as in the reference image: same face, hairstyle and outfit.' : '',
    'keep clean negative space in the top and bottom thirds for a title overlay; do NOT render any text in the image.',
    'ultra detailed, professional poster, high contrast, 4k.',
    `Negative: ${COVER_NEGATIVE}.`,
  ].filter(Boolean).join(' ');
}

/** 【原文】wind-comic getTitleSafeArea（MIT） */
export function getTitleSafeArea() {
  return { topPct: 12, leftPct: 8, widthPct: 84, heightPct: 20 };
}

/** 【原文】wind-comic pickProtagonist（MIT）：出场次数最多的角色 */
export function pickProtagonist(shots: Array<{ characters?: unknown }> | undefined): string {
  if (!Array.isArray(shots)) return '';
  const counts = new Map<string, number>();
  const order: string[] = [];
  for (const s of shots) {
    const chars = Array.isArray(s?.characters) ? s.characters : [];
    for (const raw of chars) {
      const name = typeof raw === 'string' ? raw.trim() : '';
      if (!name) continue;
      if (!counts.has(name)) order.push(name);
      counts.set(name, (counts.get(name) || 0) + 1);
    }
  }
  let best = '';
  let bestN = 0;
  for (const name of order) {
    const n = counts.get(name) || 0;
    if (n > bestN) { best = name; bestN = n; }
  }
  return best;
}
