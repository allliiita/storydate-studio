/** 前端可用的模型显示信息（与 models.ts 的 IMAGE_MODELS 保持一致） */
export const IMAGE_MODEL_LIST = [
  { id: 'gemini-3.1-flash-image', label: 'Gemini 3.1 Flash Image', note: '默认，速度快', estUsd: 0.067 },
  { id: 'gemini-3-pro-image', label: 'Gemini 3 Pro Image', note: '质量更高', estUsd: 0.134 },
];
export const IMAGE_MODEL_LABELS: Record<string, (typeof IMAGE_MODEL_LIST)[number]> = Object.fromEntries(IMAGE_MODEL_LIST.map((m) => [m.id, m]));
