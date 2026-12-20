'use client';

import { useProject } from '@/lib/client';
import { ImageCard } from '@/components/ImageCard';
import type { Project, ImageRecord, LlmCall } from '@/lib/types';

const KIND_LABELS: Record<ImageRecord['kind'], string> = {
  lookdev: '画风确认图',
  portrait: '定妆照',
  sheet: '设定图',
  scene: '场景图',
  shot: '剧情图',
  cover: '封面',
};

const PURPOSE_LABELS: Record<LlmCall['purpose'], string> = {
  storyboard: '分镜',
  dna: 'DNA',
};

export default function LedgerPage() {
  const { project } = useProject();

  if (!project) {
    return <div>加载中…</div>;
  }

  const images = Object.values(project.images).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const llmCalls = [...project.llmCalls].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const totalCost = images.reduce((sum, img) => sum + img.estCostUsd, 0);

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-6">
      <h1 className="text-2xl font-bold">生图记录</h1>

      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <div className="text-sm text-neutral-600 mb-2">图片总数：{images.length}</div>
        <div className="text-sm text-neutral-600">
          预估总费用：${totalCost.toFixed(3)}
          <span className="text-xs text-neutral-400 ml-2">
            美元，按公示单价估算，实际以 Vercel 账单为准
          </span>
        </div>
      </div>

      <section>
        <h2 className="text-lg font-semibold mb-2">图片记录</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white">
            <thead className="bg-neutral-50">
              <tr>
                <th className="px-4 py-2 text-left text-sm font-medium text-neutral-500">时间</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-neutral-500">类型</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-neutral-500">方式</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-neutral-500">模型</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-neutral-500">画幅</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-neutral-500">预估费用 (USD)</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-neutral-500">缩略图</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {images.map((img) => (
                <tr key={img.id}>
                  <td className="px-4 py-2 text-sm">{new Date(img.createdAt).toLocaleString()}</td>
                  <td className="px-4 py-2 text-sm">{KIND_LABELS[img.kind] || img.kind}</td>
                  <td className="px-4 py-2 text-sm">{img.mode === 'edit' ? '局部重绘' : '生成'}</td>
                  <td className="px-4 py-2 text-sm">{img.model}</td>
                  <td className="px-4 py-2 text-sm">{img.aspect}</td>
                  <td className="px-4 py-2 text-sm">{img.estCostUsd.toFixed(3)}</td>
                  <td className="px-4 py-2">
                    <ImageCard project={project} imageId={img.id} className="w-20" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold mb-2">LLM 调用记录</h2>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white">
            <thead className="bg-neutral-50">
              <tr>
                <th className="px-4 py-2 text-left text-sm font-medium text-neutral-500">时间</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-neutral-500">用途</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-neutral-500">模型</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-neutral-500">Tokens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {llmCalls.map((call) => {
                const prompt = call.promptTokens ?? 0;
                const completion = call.completionTokens ?? 0;
                const total = prompt + completion;
                return (
                  <tr key={call.id}>
                    <td className="px-4 py-2 text-sm">{new Date(call.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-2 text-sm">{PURPOSE_LABELS[call.purpose] || call.purpose}</td>
                    <td className="px-4 py-2 text-sm">{call.model}</td>
                    <td className="px-4 py-2 text-sm">{total}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-xs text-neutral-500">
        平台不会自动重试或多抽；每条记录都对应一次您的手动点击。
      </p>
    </div>
  );
}