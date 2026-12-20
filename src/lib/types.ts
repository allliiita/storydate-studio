export type Aspect = '2:3' | '16:9' | '9:16';

export interface ImageRecord {
  id: string;
  path: string; // 存储路径（通过 /api/img/<path> 访问）
  kind: 'lookdev' | 'portrait' | 'sheet' | 'scene' | 'shot' | 'cover';
  ownerId?: string; // 角色/场景/分镜 id
  mode: 'generate' | 'edit';
  parentId?: string; // 局部重绘时的原图
  /** 完整快照：最终发给模型的文字（含参考图编号说明） */
  finalPrompt: string;
  refs: Array<{ label: string; imageId: string }>;
  model: string;
  aspect: Aspect;
  styleId: string; // 生成时使用的画风
  createdAt: string;
  estCostUsd: number;
}

export interface LlmCall {
  id: string;
  purpose: 'storyboard' | 'dna';
  model: string;
  createdAt: string;
  promptTokens?: number;
  completionTokens?: number;
}

export interface Character {
  id: string;
  name: string;
  appearance: string;
  appearanceConfirmed: boolean;
  dna?: { signature: Record<string, string>; block: string };
  useDna: boolean;
  portraitImageId?: string;
  portraitConfirmed: boolean;
  sheets: Sheet[];
  locked: boolean;
}

export interface Sheet {
  id: string;
  kind: 'ds' | 'turnaround';
  title: string;
  values: Record<string, string>; // drama-skills 骨架填空
  viewId?: string; // turnaround 视图
  aspect: Aspect;
  imageId?: string;
  confirmed: boolean;
}

export interface Scene {
  id: string;
  name: string;
  values: Record<string, string>; // Toonflow 场景模板填空
  imageId?: string;
  confirmed: boolean;
}

export interface Shot {
  id: string;
  idx: number;
  visualDesc: string;
  audioDesc: string;
  characterIds: string[];
  sceneId?: string;
  imageId?: string;
  history: string[]; // 该镜所有生成过的 imageId（含当前）
  status: 'pending' | 'approved' | 'rework';
  note: string;
}

export interface Project {
  id: string;
  /** 每次保存 +1，用来发现多人/多个 agent 同时修改 */
  rev?: number;
  createdAt: string;
  updatedAt: string;
  imageModel: string;
  story: {
    title: string; synopsis: string; setting: string; genre: string; script: string; confirmed: boolean;
    /** 选填：只给画风确认图用的氛围提示；留空时沿用简介 */
    lookMood?: string;
  };
  style: {
    presetId?: string;
    lookdevImageId?: string;
    locked: boolean;
    history: Array<{ presetId: string; lookdevImageId?: string; lockedAt: string; unlockedAt?: string }>;
  };
  characters: Character[];
  scenes: Scene[];
  storyboard: { requirement: string; shots: Shot[] };
  cover: { candidates: Array<{ key: string; imageId: string }>; chosenImageId?: string; overlay: { fontSize: number; color: string; shadow: boolean; topPct: number } };
  images: Record<string, ImageRecord>;
  llmCalls: LlmCall[];
}

export interface ProjectSummary {
  id: string;
  title: string;
  synopsis?: string;
  createdAt?: string;
  updatedAt: string;
  thumbPath?: string; // 封面/首张剧情图/画风图的存储路径
  doneSteps?: number;
  totalSteps?: number;
  current?: string; // 当前步骤名
  imageCount?: number;
  costUsd?: number;
}
