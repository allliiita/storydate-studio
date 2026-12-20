'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import { useParams } from 'next/navigation';
import { useProject, imgUrl } from '@/lib/client';
import type { Project } from '@/lib/types';
import { clientGates } from '@/lib/gates-client';
import { COVER_COMPOSITIONS, buildCoverPrompt, getTitleSafeArea, pickProtagonist, getStyleById } from '@/lib/prompts';
import { ImageCard } from '@/components/ImageCard';
import { PageHeader, GateNotice } from '@/components/StepNav';

export default function CoverPage() {
  const { id } = useParams<{ id: string }>();
  const { project, busy, act, generate, toast } = useProject();

  const [protagonistId, setProtagonistId] = useState<string | undefined>(undefined);
  const [selectedComp, setSelectedComp] = useState<string>(COVER_COMPOSITIONS[0]?.key ?? '');
  const [overlayDraft, setOverlayDraft] = useState<Project['cover']['overlay']>({
    fontSize: 55,
    color: '#ffffff',
    shadow: true,
    topPct: 18,
  });
  const [overlaySaved, setOverlaySaved] = useState<Project['cover']['overlay']>(overlayDraft);
  const [overlayDirty, setOverlayDirty] = useState(false);

  // 自动挑选主角（与旧逻辑一致）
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

  // 同步已保存的封面文字设置（仅在无未保存改动时）
  useEffect(() => {
    if (!project || overlayDirty) return;
    setOverlayDraft({ ...project.cover.overlay });
    setOverlaySaved({ ...project.cover.overlay });
  }, [project, overlayDirty]);

  const handleSaveOverlay = async () => {
    const ok = await act({ type: 'updateOverlay', overlay: overlayDraft }, '正在保存封面文字…');
    if (ok) {
      setOverlaySaved(overlayDraft);
      setOverlayDirty(false);
      toast('已保存');
    }
  };

  if (!project) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-10 w-48 rounded-xl" />
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-6">
            <div className="skeleton h-40 rounded-2xl" />
            <div className="skeleton h-64 rounded-2xl" />
            <div className="skeleton h-80 rounded-2xl" />
          </div>
          <div className="space-y-6">
            <div className="skeleton h-80 rounded-2xl" />
            <div className="skeleton h-64 rounded-2xl" />
            <div className="skeleton h-32 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  const gates = clientGates(project);
  const locked = !gates.allCharsLocked;
  const gateTo = !project.style.locked ? 'style' : 'characters';
  const gateText = !project.style.locked ? '需先完成：画风锁定' : '需先完成：所有角色锁定';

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
    <div className="space-y-6">
      <PageHeader
        title="封面"
        desc="选择主角与构图，生成候选封面，调整标题并导出带标题的 PNG。"
      />

      <GateNotice id={id} show={locked} to={gateTo}>
        {gateText}
      </GateNotice>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* 左列：控制与候选 */}
        <div className="space-y-6">
          {/* 主角 */}
          <section className="card">
            <h2 className="card-title">主角</h2>
            <p className="card-sub">选择封面上出现的主角（仅锁定角色）。</p>
            <label className="label mt-4">主角</label>
            <select
              className="select"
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
              <p className="hint mt-2">
                {protagonist.name}: {protagonist.appearance}
              </p>
            )}
          </section>

          {/* 构图 */}
          <section className="card">
            <h2 className="card-title">构图</h2>
            <p className="card-sub">选择一种构图风格，生成 1 张封面候选。</p>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {COVER_COMPOSITIONS.map((comp) => {
                const prompt = `${buildCoverPrompt({
                  key: comp.key,
                  title: project.story.title,
                  protagonist: protagonist?.name,
                  style: style?.promptFragment ?? '',
                  withReference: true,
                })}${protagonist ? `\n${protagonist.name}: ${protagonist.appearance}` : ''}`;
                const selected = selectedComp === comp.key;
                return (
                  <div
                    key={comp.key}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedComp(comp.key)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedComp(comp.key);
                      }
                    }}
                    className={`cursor-pointer rounded-xl border p-4 transition ${
                      selected
                        ? 'border-accent bg-accent-soft shadow-sm'
                        : 'border-line bg-white hover:border-[#d8cfcc] hover:bg-[#fbf8f7]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="font-medium">{comp.label}</div>
                      {selected && <span className="badge badge-accent">已选</span>}
                    </div>
                    <div className="hint mt-1">{comp.hint}</div>
                    <details className="mt-2" onClick={(e) => e.stopPropagation()}>
                      <summary className="cursor-pointer text-xs text-sub">查看提示词</summary>
                      <pre className="verbatim mt-2 text-xs">{prompt}</pre>
                    </details>
                  </div>
                );
              })}
            </div>
            <button
              className="btn btn-paid mt-4 w-full"
              disabled={busy !== null || locked || !protagonistId || !style || !selectedComp}
              onClick={async () => {
                if (!protagonistId || !style || !selectedComp) return;
                await generate({ type: 'generateCover', key: selectedComp, protagonistId }, '正在生成封面…', '封面');
              }}
            >
              生成此构图（1 张）
            </button>
            <p className="source mt-2">
              来源 wind-comic lib/cover-candidates.ts（MIT）；只在您点击时生成，每次 1 张
            </p>
          </section>

          {/* 候选封面 */}
          <section className="card">
            <h2 className="card-title">候选封面</h2>
            <p className="card-sub">从已生成候选中选择一张作为封面。</p>
            {project.cover.candidates.length === 0 ? (
              <p className="hint mt-4">尚未生成候选封面，先生成一张吧。</p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {project.cover.candidates.map((cand) => {
                  const isChosen = project.cover.chosenImageId === cand.imageId;
                  return (
                    <ImageCard
                      key={`${cand.key}-${cand.imageId}`}
                      project={project}
                      imageId={cand.imageId}
                      aspect="9/16"
                      caption={`构图 ${cand.key}`}
                      badge={isChosen ? <span className="badge badge-ok">已选封面</span> : undefined}
                      actions={
                        <button
                          className="btn btn-sm"
                          disabled={busy !== null || locked || isChosen}
                          onClick={async () => {
                            const ok = await act({ type: 'chooseCover', imageId: cand.imageId }, '正在选为封面…');
                            if (ok) toast('已选为封面');
                          }}
                        >
                          {isChosen ? '当前封面' : '选为封面'}
                        </button>
                      }
                    />
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* 右列：预览、文字、导出 */}
        <div className="space-y-6">
          {/* 封面预览 */}
          <section className="card">
            <h2 className="card-title">封面预览</h2>
            <p className="card-sub">最终封面效果（使用已保存的文字设置）。</p>
            {chosenUrl ? (
              <div className="mt-4 flex justify-center">
                <div className="relative aspect-[9/16] w-72 overflow-hidden rounded-[2rem] border-8 border-ink bg-[#f1ebe8]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={chosenUrl} alt="已选封面" className="size-full object-cover" />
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
              </div>
            ) : (
              <p className="hint mt-4">尚未选择定版封面。</p>
            )}
          </section>

          {/* 封面文字 */}
          <section className="card">
            <div className="flex items-center gap-2">
              <h2 className="card-title">封面文字</h2>
              {overlayDirty && <span className="badge badge-warn">未保存</span>}
            </div>
            <p className="card-sub">调整标题在封面上的样式。</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-sm">
                字号 {overlayDraft.fontSize}px
                <input
                  type="range"
                  min={24}
                  max={80}
                  value={overlayDraft.fontSize}
                  disabled={busy !== null || locked}
                  onChange={(e) => {
                    setOverlayDraft((prev) => ({ ...prev, fontSize: Number(e.target.value) }));
                    setOverlayDirty(true);
                  }}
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
                  onChange={(e) => {
                    setOverlayDraft((prev) => ({ ...prev, topPct: Number(e.target.value) }));
                    setOverlayDirty(true);
                  }}
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                颜色
                <input
                  type="color"
                  value={overlayDraft.color}
                  disabled={busy !== null || locked}
                  onChange={(e) => {
                    setOverlayDraft((prev) => ({ ...prev, color: e.target.value }));
                    setOverlayDirty(true);
                  }}
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={overlayDraft.shadow}
                  disabled={busy !== null || locked}
                  onChange={(e) => {
                    setOverlayDraft((prev) => ({ ...prev, shadow: e.target.checked }));
                    setOverlayDirty(true);
                  }}
                />
                阴影
              </label>
            </div>
            <button
              className="btn btn-primary mt-4 w-full"
              disabled={busy !== null || locked}
              onClick={handleSaveOverlay}
            >
              保存文字设置
            </button>
          </section>

          {/* 定版与导出 */}
          <section className="card">
            <h2 className="card-title">定版与导出</h2>
            <p className="card-sub">导出带标题的 PNG 或下载净图。</p>
            {chosenUrl ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  className="btn btn-primary"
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
                  className="btn"
                >
                  下载净图
                </a>
                <span className="muted">
                  已定版：{chosenCover?.key ?? project.cover.chosenImageId}
                </span>
              </div>
            ) : (
              <p className="hint mt-4">尚未选择定版封面。</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}