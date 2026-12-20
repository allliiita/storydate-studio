'use client';
import { useEffect, useState } from 'react';
import { imgUrl, useProject } from '@/lib/client';
import { getStyleById } from '@/lib/prompts';

const KIND: Record<string, string> = {
  lookdev: '画风确认图', portrait: '定妆照', sheet: '角色设定图', scene: '场景设定图', shot: '剧情图', cover: '封面',
};

/** 大图查看：左边原图，右边生成快照（最终提示词、实传参考图、模型、画幅、费用） */
export function Lightbox() {
  const { project, viewing, closeImage, openImage, toast } = useProject();
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    if (!viewing) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && closeImage();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [viewing, closeImage]);
  if (!project || !viewing) return null;
  const rec = project.images[viewing];
  if (!rec) return null;
  const src = imgUrl(project, rec.id)!;
  const copy = async () => {
    await navigator.clipboard.writeText(rec.finalPrompt);
    toast('提示词已复制');
  };
  return (
    <div className="animate-fade fixed inset-0 z-[65] flex bg-[#151112]/90 backdrop-blur-sm" onClick={closeImage}>
      <div className="flex min-w-0 flex-1 items-center justify-center p-4 md:p-8">
        {loaded !== rec.id && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imgUrl(project, rec.id, true)} alt="" className="absolute max-h-[calc(100vh-4rem)] max-w-full scale-[0.999] object-contain opacity-60 blur-sm" />
        )}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={KIND[rec.kind] || rec.kind} onLoad={() => setLoaded(rec.id)} onClick={(e) => e.stopPropagation()}
          className="relative max-h-[calc(100vh-4rem)] max-w-full rounded-lg object-contain shadow-2xl" />
      </div>
      <aside className="hidden w-[380px] shrink-0 flex-col overflow-y-auto bg-white p-5 text-sm md:flex" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="text-base font-semibold">{KIND[rec.kind] || rec.kind}</div>
          <button className="btn btn-ghost btn-sm" onClick={closeImage}>关闭 ✕</button>
        </div>
        <dl className="mt-4 grid grid-cols-[72px_1fr] gap-y-2 text-[13px]">
          <dt className="text-faint">方式</dt><dd>{rec.mode === 'edit' ? '局部修改' : '生成'}</dd>
          <dt className="text-faint">模型</dt><dd>{rec.model}</dd>
          <dt className="text-faint">画幅</dt><dd>{rec.aspect}</dd>
          <dt className="text-faint">画风</dt><dd>{getStyleById(rec.styleId)?.name || '—'}</dd>
          <dt className="text-faint">费用</dt><dd>约 ${rec.estCostUsd}</dd>
          <dt className="text-faint">时间</dt><dd>{new Date(rec.createdAt).toLocaleString('zh-CN', { hour12: false })}</dd>
        </dl>
        <div className="mt-5 text-xs font-medium text-sub">实际传给模型的参考图（{rec.refs.length}）</div>
        {rec.refs.length ? (
          <div className="mt-2 grid grid-cols-4 gap-2">
            {rec.refs.map((r) => (
              <button key={r.imageId + r.label} title={r.label} onClick={() => project.images[r.imageId] && openImage(r.imageId)}
                className="overflow-hidden rounded-md ring-1 ring-line hover:ring-accent">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={imgUrl(project, r.imageId, true)} alt={r.label} className="aspect-[2/3] w-full object-cover" />
              </button>
            ))}
          </div>
        ) : <div className="hint mt-1">无</div>}
        <div className="mt-5 flex items-center justify-between">
          <div className="text-xs font-medium text-sub">最终提示词（原样发送）</div>
          <button className="btn btn-ghost btn-sm" onClick={copy}>复制</button>
        </div>
        <pre className="verbatim mt-2 max-h-none flex-1">{rec.finalPrompt}</pre>
        <div className="mt-4 flex gap-2">
          <a className="btn btn-sm" href={src} target="_blank" rel="noreferrer">新窗口打开原图</a>
          <a className="btn btn-sm" href={src} download>下载</a>
        </div>
      </aside>
    </div>
  );
}
