'use client';
import { useState } from 'react';
import type { Project } from '@/lib/types';
import { imgUrl } from '@/lib/client';
import { getStyleById } from '@/lib/prompts';

/** 显示一张图 + 可展开的生成快照（最终提示词、实传参考图、模型、画幅、画风） */
export function ImageCard({ project, imageId, className = '', caption }: { project: Project; imageId?: string; className?: string; caption?: string }) {
  const [open, setOpen] = useState(false);
  const rec = imageId ? project.images[imageId] : undefined;
  if (!rec) return <div className={`flex aspect-[2/3] items-center justify-center rounded border border-dashed border-neutral-300 text-sm text-neutral-400 ${className}`}>尚未生成</div>;
  const oldStyle = project.style.presetId && rec.styleId !== project.style.presetId;
  return (
    <div className={`rounded border border-neutral-200 bg-white p-2 ${className}`}>
      <a href={imgUrl(project, imageId)} target="_blank" rel="noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imgUrl(project, imageId)} alt={caption || rec.kind} className="mx-auto max-h-[420px] w-auto max-w-full rounded" />
      </a>
      {caption && <div className="mt-1 text-sm font-medium">{caption}</div>}
      {oldStyle && <div className="mt-1 rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">旧画风生成：{getStyleById(rec.styleId)?.name}</div>}
      <button className="mt-1 text-xs text-blue-600 underline" onClick={() => setOpen(!open)}>{open ? '收起快照' : '查看生成快照'}</button>
      {open && (
        <div className="mt-1 space-y-1 text-xs text-neutral-600">
          <div>模型：{rec.model} · 画幅 {rec.aspect} · {rec.mode === 'edit' ? '局部重绘' : '生成'} · 约 ${rec.estCostUsd}</div>
          <div>实传参考图：{rec.refs.length ? rec.refs.map((r) => r.label).join('；') : '无'}</div>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-neutral-50 p-2">{rec.finalPrompt}</pre>
        </div>
      )}
    </div>
  );
}
