import 'server-only';
import { generateText, generateImage } from 'ai';
import { gateway } from '@ai-sdk/gateway';
import type { Aspect } from './types';

/** 可选生图模型（全部能把参考图作为真实图片传入）。价格为 Vercel AI Gateway 公示单价，仅作估算。 */
export const IMAGE_MODELS = [
  { id: 'google/gemini-3.1-flash-image', label: 'Nano Banana 2（默认）', estUsd: 0.067, kind: 'gemini' as const },
  { id: 'google/gemini-3-pro-image', label: 'Nano Banana Pro（质量更高）', estUsd: 0.134, kind: 'gemini' as const },
  { id: 'bytedance/seedream-5.5', label: 'Seedream 5.5（便宜）', estUsd: 0.035, kind: 'image' as const },
];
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
  const m = IMAGE_MODELS.find((x) => x.id === opts.modelId);
  if (!m) throw new Error('未知模型: ' + opts.modelId);

  // 仅供本地免费测试流程：返回占位图，不调用任何模型。线上部署不设置该变量。
  if (process.env.MOCK_IMAGES === '1' && !process.env.VERCEL) {
    const { mockPng } = await import('./mock');
    return { data: mockPng(opts.aspect, opts.refs.length), mediaType: 'image/png' };
  }

  if (m.kind === 'gemini') {
    const result = await generateText({
      model: gateway(m.id),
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

  const { image } = await generateImage({
    model: gateway.image(m.id),
    maxRetries: 0,
    n: 1,
    aspectRatio: opts.aspect as `${number}:${number}`,
    prompt: opts.refs.length ? { text: opts.text, images: opts.refs.map((r) => r.data) } : opts.text,
  });
  return { data: image.uint8Array, mediaType: image.mediaType || 'image/png' };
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
