import 'server-only';
import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import type { Aspect } from './types';
import { IMAGE_MODEL_LIST } from './model-labels';

/** 可选生图模型：直接调用 Google Gemini API（您自己的 key，环境变量 GEMINI_API_KEY）。价格为 Google 公示单价，仅作估算。 */
export const IMAGE_MODELS = IMAGE_MODEL_LIST;
export const DEFAULT_IMAGE_MODEL = IMAGE_MODELS[0].id;
export const TEXT_MODEL = 'deepseek-flash';

export interface RefImage { label: string; data: Uint8Array; mediaType: string }

/**
 * 生成 1 张图。严格控费：
 *  - 只请求 1 张（n 默认 1），
 *  - maxRetries: 0 —— SDK 默认会自动重试 2 次，这里关掉；失败直接报错给界面，由您决定是否再点。
 *  - 参考图以文件形式真实传给模型，并在文字最前面按 vimax 写法标明每张参考图是什么。
 */
export async function generateOneImage(opts: {
  modelId: string;
  text: string; // 已包含参考图编号说明的完整文字
  refs: RefImage[];
  aspect: Aspect;
}): Promise<{ data: Uint8Array; mediaType: string }> {
  // 旧项目里存的是 Gateway 写法 "google/xxx"，同一个模型，去掉前缀即可
  const modelId = opts.modelId.replace(/^google\//, '');
  const m = IMAGE_MODELS.find((x) => x.id === modelId);
  if (!m) throw new Error('该模型已不再提供，请在「故事卡」重新选择生图模型: ' + opts.modelId);

  // 仅供本地免费测试流程：返回占位图，不调用任何模型。线上部署不设置该变量。
  if (process.env.MOCK_IMAGES === '1' && !process.env.VERCEL) {
    const { mockPng } = await import('./mock');
    if (process.env.MOCK_DELAY_MS) await new Promise((r) => setTimeout(r, Number(process.env.MOCK_DELAY_MS)));
    return { data: mockPng(opts.aspect, opts.refs.length), mediaType: 'image/png' };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('未配置 GEMINI_API_KEY（请在 Vercel 项目环境变量中填写您的 Gemini API key）');
  const google = createGoogleGenerativeAI({ apiKey });
  const result = await generateText({
    model: google(m.id),
    maxRetries: 0,
    providerOptions: {
      google: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: opts.aspect } },
    },
    messages: [
      {
        role: 'user',
        content: [
          ...opts.refs.map((r) => ({ type: 'file' as const, data: r.data, mediaType: r.mediaType })),
          { type: 'text' as const, text: opts.text },
        ],
      },
    ],
  });
  const img = result.files.find((f) => f.mediaType.startsWith('image/'));
  if (!img) throw new Error('模型没有返回图片（未自动重试）。模型文字回复：' + (result.text || '无'));
  return { data: img.uint8Array, mediaType: img.mediaType };
}

/** DeepSeek（OpenAI 兼容接口）。同样不自动重试。 */
export async function deepseekJson(opts: {
  system: string;
  user: string;
  images?: Array<{ data: Uint8Array; mediaType: string }>;
}): Promise<{ json: unknown; usage?: { prompt_tokens: number; completion_tokens: number } }> {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error('未配置 DEEPSEEK_API_KEY（请在 Vercel 项目环境变量中填写）');
  const content = opts.images?.length
    ? [
        { type: 'text', text: opts.user },
        ...opts.images.map((i) => ({
          type: 'image_url',
          image_url: { url: `data:${i.mediaType};base64,${Buffer.from(i.data).toString('base64')}` },
        })),
      ]
    : opts.user;
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: TEXT_MODEL,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: opts.system },
        { role: 'user', content },
      ],
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error('DeepSeek 调用失败：' + (body?.error?.message || res.status));
  const text: string = body.choices?.[0]?.message?.content || '';
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
  } catch {
    throw new Error('DeepSeek 返回的不是合法 JSON：' + text.slice(0, 200));
  }
  return { json, usage: body.usage };
}
