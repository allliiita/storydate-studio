'use client';
import { useState } from 'react';
import type { Project } from '@/lib/types';
import { imgUrl, useProject } from '@/lib/client';
import { getStyleById } from '@/lib/prompts';

/**
 * 显示一张图（列表里用缩略图，点开看原图 + 生成快照）。
 * actions：放在图片下方的按钮。
 */
export function ImageCard({
  project, imageId, className = '', caption, actions, aspect = '2/3', badge,
}: {
  project: Project; imageId?: string; className?: string; caption?: React.ReactNode; actions?: React.ReactNode;
  aspect?: '2/3' | '9/16' | '16/9' | '1/1'; badge?: React.ReactNode;
}) {
  const { openImage } = useProject();
  const [loaded, setLoaded] = useState(false);
  const rec = imageId ? project.images[imageId] : undefined;
  const ratio = { '2/3': 'aspect-[2/3]', '9/16': 'aspect-[9/16]', '16/9': 'aspect-video', '1/1': 'aspect-square' }[rec ? (rec.aspect.replace(':', '/') as '2/3') : aspect] ?? 'aspect-[2/3]';
  if (!rec) {
    return (
      <div className={className}>
        <div className={`flex ${ratio} w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line bg-white/50 text-xs text-faint`}>
          <span className="text-xl opacity-40">◌</span>
          尚未生成
        </div>
      </div>
    );
  }
  const oldStyle = project.style.presetId && rec.styleId && rec.styleId !== project.style.presetId;
  return (
    <div className={`group ${className}`}>
      <div role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); openImage(rec.id); }}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), openImage(rec.id))}
        className={`relative block ${ratio} w-full cursor-zoom-in overflow-hidden rounded-xl bg-[#f1ebe8] ring-1 ring-line transition hover:ring-2 hover:ring-accent/40`}>
        {!loaded && <div className="skeleton absolute inset-0" />}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imgUrl(project, rec.id, true)} alt={typeof caption === 'string' ? caption : rec.kind} loading="lazy" decoding="async"
          onLoad={() => setLoaded(true)}
          className={`size-full object-contain transition duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`} />
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {badge}
          {rec.mode === 'edit' && <span className="badge bg-white/90">局部修改</span>}
          {oldStyle && <span className="badge badge-warn">旧画风</span>}
        </div>
        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/45 px-1 text-[10px] leading-4 text-white opacity-0 transition group-hover:opacity-100">⤢</span>
      </div>
      {(caption || actions) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {caption && <div className="mr-auto text-sm font-medium">{caption}</div>}
          {actions}
        </div>
      )}
      {oldStyle && <div className="mt-1 text-[11px] text-[#b45309]">用旧画风「{getStyleById(rec.styleId)?.name}」生成</div>}
    </div>
  );
}
