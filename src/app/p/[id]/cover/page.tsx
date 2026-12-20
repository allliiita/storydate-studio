'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { useProject, imgUrl } from '@/lib/client';
import type { Project } from '@/lib/types';
import { clientGates } from '@/lib/gates-client';
import { COVER_COMPOSITIONS, buildCoverPrompt, getTitleSafeArea, pickProtagonist, getStyleById } from '@/lib/prompts';
import { ImageCard } from '@/components/ImageCard';

export default function CoverPage() {
  const { project, busy, act } = useProject();
  const [protagonistId, setProtagonistId] = useState<string | undefined>(undefined);
  const [overlayDraft, setOverlayDraft] = useState<Project['cover']['overlay']>({
    fontSize: 55,
    color: '#ffffff',
    shadow: true,
    topPct: 18,
  });

  useEffect(() => {
    if (!project || protagonistId !== undefined) return;
    const locked = project.characters.filter((c) => c.locked);
    const shotChars = project.storyboard.shots.map((s) => ({
      characters: s.characterIds.map((id) => project.characters.find((c) => c.id === id)?.name ?? ''),
    }));
    const pickedName = pickProtagonist(shotChars);
    const picked = locked.find((c) => c.name === pickedName) ?? locked[0];
    setProtagonistId(picked?.id);
  }, [project, protagonistId]);

  useEffect(() => {
    if (project) setOverlayDraft({ ...project.cover.overlay });
  }, [project]);

  if (!project) return <div>加载中…</div>;

  const gates = clientGates(project);
  const locked = !gates.allCharsLocked;
  const style = getStyleById(project.style.presetId);
  const lockedChars = project.characters.filter((c) => c.locked);
  const protagonist = protagonistId ? project.characters.find((c) => c.id === protagonistId) : undefined;
  const safe = getTitleSafeArea();
  const chosenCover = project.cover.candidates.find((c) => c.imageId === project.cover.chosenImageId);
  const chosenUrl = imgUrl(project, project.cover.chosenImageId);

  const overlayStyle: CSSProperties = {
    top: `${project.cover.overlay.topPct}%`,
    left: `${safe.leftPct}%`,
    width: `${safe.widthPct}%`,
    height: `${safe.heightPct}%`,
  };

  const exportPng = async () => {
    if (!chosenUrl) return;
    const img = new Image();
    img.src = chosenUrl;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);

    const o = project.cover.overlay;
    const fontSize = Math.round((o.fontSize * img.naturalWidth) / 540);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = o.color;
    if (o.shadow) {
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = fontSize * 0.3;
      ctx.shadowOffsetY = Math.max(1, fontSize * 0.05);
    } else {
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    }

    const bandLeft = (safe.leftPct / 100) * img.naturalWidth;
    const bandWidth = (safe.widthPct / 100) * img.naturalWidth;
    const bandTop = (o.topPct / 100) * img.naturalHeight;
    const bandHeight = (safe.heightPct / 100) * img.naturalHeight;
    const cx = bandLeft + bandWidth / 2;
    const cy = bandTop + bandHeight / 2;

    const title = project.story.title || '';
    let displayFontSize = fontSize;
    ctx.font = `bold ${displayFontSize}px sans-serif`;
    const maxTextWidth = bandWidth * 0.9;
    while (title && displayFontSize > 10 && ctx.measureText(title).width > maxTextWidth) {
      displayFontSize -= 1;
      ctx.font = `bold ${displayFontSize}px sans-serif`;
    }
    if (title) ctx.fillText(title, cx, cy);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'cover.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  };

  return (
    <div className="space-y-4 p-4">
      {locked && (
        <div className="rounded bg-neutral-100 p-3 text-sm text-neutral-500">🔒 需先完成：所有角色锁定</div>
      )}

      <section className="rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="text-base font-medium">主角</h2>
        <select
          className="mt-2 w-full rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
          disabled={busy !== null || locked || lockedChars.length === 0}
          value={protagonistId ?? ''}
          onChange={(e) => setProtagonistId(e.target.value || undefined)}
        >
          {lockedChars.length === 0 && <option value="">暂无锁定角色</option>}
          {lockedChars.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        {protagonist && (
          <p className="mt-1 text-xs text-neutral-500">{protagonist.name}: {protagonist.appearance}</p>
        )}
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="text-base font-medium">构图</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {COVER_COMPOSITIONS.map((comp) => {
            const prompt = `${buildCoverPrompt({
              key: comp.key,
              title: project.story.title,
              protagonist: protagonist?.name,
              style: style?.promptFragment ?? '',
              withReference: true,
            })}${protagonist ? `\n${protagonist.name}: ${protagonist.appearance}` : ''}`;

            return (
              <div key={comp.key} className="rounded-lg border border-neutral-200 p-3">
                <div className="text-sm font-medium">{comp.label}</div>
                <div className="mt-1 text-xs text-neutral-500">{comp.hint}</div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-sm text-blue-600">查看提示词</summary>
                  <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-neutral-50 p-2 text-xs">{prompt}</pre>
                </details>
                <button
                  className="mt-3 w-full rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
                  disabled={busy !== null || locked || !protagonistId || !style}
                  onClick={() => {
                    if (!protagonistId || !style) return;
                    const ok = window.confirm('将调用生图模型生成 1 张图，产生费用。继续？');
                    if (!ok) return;
                    void act({ type: 'generateCover', key: comp.key, protagonistId }, '正在生成封面…');
                  }}
                >
                  生成此构图（1 张，9:16）
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-neutral-400">
          来源 wind-comic lib/cover-candidates.ts（MIT）；只在您点击时生成，每次 1 张
        </p>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="text-base font-medium">候选封面</h2>
        {project.cover.candidates.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-400">尚未生成候选封面</p>
        ) : (
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {project.cover.candidates.map((cand) => {
              const candUrl = imgUrl(project, cand.imageId);
              const isChosen = project.cover.chosenImageId === cand.imageId;
              return (
                <div key={`${cand.key}-${cand.imageId}`} className="rounded-lg border border-neutral-200 bg-white p-3">
                  <div className={`relative mx-auto w-full max-w-[270px] overflow-hidden rounded-lg ${isChosen ? 'ring-2 ring-green-500' : ''}`}>
                    <div className="aspect-[9/16] bg-neutral-100">
                      {candUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={candUrl} alt={cand.key} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-sm text-neutral-400">未生成</div>
                      )}
                    </div>
                    <div
                      style={overlayStyle}
                      className="pointer-events-none absolute flex items-center justify-center border border-dashed border-white/80"
                    >
                      <span
                        style={{
                          fontSize: `${project.cover.overlay.fontSize / 2}px`,
                          color: project.cover.overlay.color,
                          textShadow: project.cover.overlay.shadow
                            ? '0 1px 3px rgba(0,0,0,0.8)'
                            : 'none',
                          fontWeight: 700,
                        }}
                      >
                        {project.story.title}
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="text-sm text-neutral-600">{cand.key}</span>
                    <button
                      className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
                      disabled={busy !== null || locked}
                      onClick={() => {
                        void act({ type: 'chooseCover', imageId: cand.imageId }, '正在选为定版…');
                      }}
                    >
                      选为定版
                    </button>
                  </div>
                  <ImageCard project={project} imageId={cand.imageId} caption={`构图 ${cand.key}`} className="mt-2 max-w-[170px]" />
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="text-base font-medium">封面文字</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            字号 {overlayDraft.fontSize}px
            <input
              type="range"
              min={24}
              max={80}
              value={overlayDraft.fontSize}
              disabled={busy !== null || locked}
              onChange={(e) => setOverlayDraft((prev) => ({ ...prev, fontSize: Number(e.target.value) }))}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            顶部位置 {overlayDraft.topPct}%
            <input
              type="range"
              min={8}
              max={40}
              value={overlayDraft.topPct}
              disabled={busy !== null || locked}
              onChange={(e) => setOverlayDraft((prev) => ({ ...prev, topPct: Number(e.target.value) }))}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            颜色
            <input
              type="color"
              value={overlayDraft.color}
              disabled={busy !== null || locked}
              onChange={(e) => setOverlayDraft((prev) => ({ ...prev, color: e.target.value }))}
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={overlayDraft.shadow}
              disabled={busy !== null || locked}
              onChange={(e) => setOverlayDraft((prev) => ({ ...prev, shadow: e.target.checked }))}
            />
            阴影
          </label>
        </div>
        <button
          className="mt-3 rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
          disabled={busy !== null || locked}
          onClick={() => {
            void act({ type: 'updateOverlay', overlay: overlayDraft }, '正在保存封面文字…');
          }}
        >
          保存文字设置
        </button>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-4">
        <h2 className="text-base font-medium">定版与导出</h2>
        {chosenUrl ? (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
              disabled={busy !== null}
              onClick={() => {
                void exportPng();
              }}
            >
              导出带标题封面 PNG
            </button>
            <a
              href={chosenUrl}
              download
              target="_blank"
              rel="noreferrer"
              className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
            >
              下载净图
            </a>
            <span className="text-sm text-neutral-500">已定版：{chosenCover?.key ?? project.cover.chosenImageId}</span>
          </div>
        ) : (
          <p className="mt-2 text-sm text-neutral-400">尚未选择定版封面</p>
        )}
      </section>
    </div>
  );
}