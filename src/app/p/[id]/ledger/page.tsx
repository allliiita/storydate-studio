'use client';

import { useState } from 'react';
import { useProject } from '@/lib/client';
import { ImageCard } from '@/components/ImageCard';
import { PageHeader } from '@/components/StepNav';
import type { ImageRecord, LlmCall } from '@/lib/types';

const KIND_LABELS: Record<ImageRecord['kind'], string> = {
  lookdev: '画风确认图',
  portrait: '定妆照',
  sheet: '设定图',
  scene: '场景图',
  shot: '剧情图',
  cover: '封面',
};

const KIND_ORDER: Array<ImageRecord['kind'] | 'all'> = [
  'all',
  'lookdev',
  'portrait',
  'sheet',
  'scene',
  'shot',
  'cover',
];

const PURPOSE_LABELS: Record<LlmCall['purpose'], string> = {
  storyboard: '分镜',
  dna: 'DNA',
};

export default function LedgerPage() {
  const { project } = useProject();
  const [filterKind, setFilterKind] = useState<ImageRecord['kind'] | 'all'>('all');

  if (!project) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-10 w-56 rounded-xl" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
        <div className="skeleton h-64 rounded-2xl" />
        <div className="skeleton h-64 rounded-2xl" />
      </div>
    );
  }

  const images = Object.values(project.images).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const filteredImages =
    filterKind === 'all' ? images : images.filter((img) => img.kind === filterKind);
  const llmCalls = [...project.llmCalls].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const totalCost = images.reduce((sum, img) => sum + img.estCostUsd, 0);

  const modelCounts = images.reduce<Record<string, number>>((acc, img) => {
    acc[img.model] = (acc[img.model] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <PageHeader
        title="生图记录"
        desc="查看所有生成图片与 LLM 调用的明细，费用为预估值。"
      />

      {/* 统计卡片 */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="card">
          <div className="card-sub">总图片数</div>
          <div className="mt-2 text-3xl font-semibold tabular-nums">{images.length}</div>
        </div>
        <div className="card">
          <div className="card-sub">预估总费用</div>
          <div className="mt-2 text-3xl font-semibold tabular-nums">
            ${totalCost.toFixed(3)}
          </div>
          <div className="hint mt-1">美元，按公示单价估算，实际以 Vercel 账单为准</div>
        </div>
        <div className="card">
          <div className="card-sub">各模型图片数</div>
          <div className="mt-2 space-y-1">
            {Object.entries(modelCounts).map(([model, count]) => (
              <div key={model} className="flex items-center justify-between text-sm">
                <span className="text-sub">{model}</span>
                <span className="font-medium tabular-nums">{count}</span>
              </div>
            ))}
            {Object.keys(modelCounts).length === 0 && (
              <div className="text-sm text-faint">暂无记录</div>
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-sub">DeepSeek 调用</div>
          <div className="mt-2 text-3xl font-semibold tabular-nums">{llmCalls.length}</div>
          <div className="hint mt-1">分镜与 DNA 提取</div>
        </div>
      </div>

      {/* 图片记录 */}
      <section className="card p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 className="card-title">图片记录</h2>
            <p className="card-sub">按生成时间倒序，点击缩略图可查看大图与提示词。</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {KIND_ORDER.map((k) => (
              <button
                key={k}
                onClick={() => setFilterKind(k)}
                className={`chip ${filterKind === k ? 'chip-on' : ''}`}
              >
                {k === 'all' ? '全部' : KIND_LABELS[k]}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-line">
            <thead className="bg-paper">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-faint">时间</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-faint">类型</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-faint">缩略图</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-faint">方式</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-faint">模型</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-faint">画幅</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-faint">参考图数</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-faint">
                  预估费用 (USD)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line bg-card">
              {filteredImages.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-sm text-faint">
                    暂无图片记录
                  </td>
                </tr>
              ) : (
                filteredImages.map((img) => (
                  <tr key={img.id} className="hover:bg-[#fbf8f7]">
                    <td className="px-4 py-3 text-sm whitespace-nowrap">
                      {new Date(img.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span className="badge">{KIND_LABELS[img.kind] || img.kind}</span>
                    </td>
                    <td className="px-4 py-3">
                      <ImageCard project={project} imageId={img.id} className="w-12" />
                    </td>
                    <td className="px-4 py-3">
                      <span className={`badge ${img.mode === 'edit' ? 'badge-accent' : 'badge-ok'}`}>
                        {img.mode === 'edit' ? '局部重绘' : '生成'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm">{img.model}</td>
                    <td className="px-4 py-3 text-sm">{img.aspect}</td>
                    <td className="px-4 py-3 text-sm tabular-nums">{img.refs.length}</td>
                    <td className="px-4 py-3 text-right text-sm tabular-nums">
                      {img.estCostUsd.toFixed(3)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* LLM 调用记录 */}
      <section className="card p-0">
        <div className="border-b border-line px-5 py-4">
          <h2 className="card-title">LLM 调用记录</h2>
          <p className="card-sub">DeepSeek 调用明细，Token 用量仅供参考。</p>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-line">
            <thead className="bg-paper">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-faint">时间</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-faint">用途</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-faint">模型</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-faint">Tokens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line bg-card">
              {llmCalls.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-12 text-center text-sm text-faint">
                    暂无 LLM 调用记录
                  </td>
                </tr>
              ) : (
                llmCalls.map((call) => {
                  const prompt = call.promptTokens ?? 0;
                  const completion = call.completionTokens ?? 0;
                  const total = prompt + completion;
                  return (
                    <tr key={call.id} className="hover:bg-[#fbf8f7]">
                      <td className="px-4 py-3 text-sm whitespace-nowrap">
                        {new Date(call.createdAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <span className="badge">
                          {PURPOSE_LABELS[call.purpose] || call.purpose}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm">{call.model}</td>
                      <td className="px-4 py-3 text-right text-sm tabular-nums">
                        {total}{' '}
                        <span className="text-faint">
                          (输入 {prompt} + 输出 {completion})
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="source">
        平台不会自动重试或多抽；每条记录都对应一次您的手动点击。
      </p>
    </div>
  );
}