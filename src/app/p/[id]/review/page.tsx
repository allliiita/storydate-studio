'use client';

import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { useProject, imgUrl } from '@/lib/client';
import { clientGates } from '@/lib/gates-client';
import { buildEditPrompt } from '@/lib/prompts';
import { ImageCard } from '@/components/ImageCard';
import { PageHeader, GateNotice } from '@/components/StepNav';

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { project, busy, act, generate } = useProject();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [editText, setEditText] = useState('');
  const [reworkNote, setReworkNote] = useState('');

  const gates = project ? clientGates(project) : null;
  const locked = gates ? !gates.canStoryboard : false;

  const reviewableShots = useMemo(() => (project ? project.storyboard.shots.filter((s) => s.imageId) : []), [project]);
  const total = reviewableShots.length;
  const safeIndex = Math.min(currentIndex, total - 1);
  const currentShot = total > 0 ? reviewableShots[safeIndex] : undefined;
  const approvedCount = reviewableShots.filter((s) => s.status === 'approved').length;

  useEffect(() => {
    if (currentIndex >= total && total > 0) {
      setCurrentIndex(0);
    }
  }, [currentIndex, total]);

  useEffect(() => {
    if (currentShot) {
      setEditText('');
      setReworkNote(currentShot.note || '');
    }
  }, [currentShot?.id, project]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.isContentEditable);
      if (typing) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentIndex((i) => (i > 0 ? i - 1 : 0));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCurrentIndex((i) => (i < total - 1 ? i + 1 : i));
      } else if (e.key.toLowerCase() === 'a') {
        if (busy || locked || !currentShot || currentShot.status === 'approved') return;
        e.preventDefault();
        void act({ type: 'approveShot', id: currentShot.id }, '通过中…');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, total, currentShot, locked, act]);

  const prev = () => setCurrentIndex((i) => Math.max(0, i - 1));
  const next = () => setCurrentIndex((i) => Math.min(total - 1, i + 1));

  async function handleApprove() {
    if (!currentShot) return;
    if (currentShot.status === 'approved') {
      await act({ type: 'reopenShot', id: currentShot.id }, '撤销通过中…');
    } else {
      await act({ type: 'approveShot', id: currentShot.id }, '通过中…');
    }
  }

  async function handleMarkRework() {
    if (!currentShot || !reworkNote.trim()) return;
    await act({ type: 'markRework', id: currentShot.id, note: reworkNote.trim() }, '标记返修中…');
  }

  async function handleEdit() {
    if (!currentShot || !editText.trim()) return;
    await generate({ type: 'editShot', id: currentShot.id, focusHint: editText.trim() }, '正在局部重绘…', '局部重绘');
  }

  async function handleRegenerate() {
    if (!currentShot) return;
    await generate({ type: 'generateShot', id: currentShot.id }, '正在整张重生…', '整张重生');
  }

  async function handleRestoreVersion(imageId: string) {
    if (!currentShot || imageId === currentShot.imageId) return;
    await act({ type: 'restoreShotVersion', id: currentShot.id, imageId }, '恢复版本中…');
  }

  if (!project) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-12 w-48 rounded-2xl" />
        <div className="skeleton h-40 rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="skeleton h-80 rounded-2xl lg:col-span-2" />
          <div className="skeleton h-80 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (total === 0) {
    return (
      <div className="space-y-4">
        <PageHeader title="逐张验收" desc="逐张查看分镜图，设置通过或需返工。" />
        <div className="card">
          <div className="text-sm text-sub">暂无可验收的分镜图。请先在 ⑤ 分镜 中生成图片。</div>
        </div>
      </div>
    );
  }

  const shot = currentShot!;
  const shotChars = shot.characterIds
    .map((cid) => project.characters.find((c) => c.id === cid))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const shotScene = shot.sceneId ? project.scenes.find((s) => s.id === shot.sceneId) : undefined;

  const missingGateKey = !gates!.styleLocked ? 'style' : !gates!.allCharsLocked ? 'characters' : undefined;
  const lockText = !gates!.styleLocked
    ? '先锁定画风风格（② 画风）'
    : !gates!.allCharsLocked
      ? '先锁定全部角色（③④ 角色）'
      : '先完成画风与角色锁定';

  const statusDot = (status: string) => {
    if (status === 'approved') return 'bg-[#16a34a]';
    if (status === 'rework') return 'bg-[#f59e0b]';
    return 'bg-[#a8a29e]';
  };

  const isDirtyEdit = editText.trim().length > 0;
  const isDirtyRework = reworkNote !== (currentShot?.note || '');

  return (
    <div className="space-y-6">
      <PageHeader
        title="逐张验收"
        desc="逐张查看分镜图，确认画面质量，标记通过或需返工。"
        right={
          <div className="flex items-center gap-2">
            <span className="badge badge-dark">{approvedCount}/{total} 已通过</span>
            <span className="text-sm text-sub">当前 {safeIndex + 1} / {total}</span>
          </div>
        }
      />

      <GateNotice id={id} show={locked} to={missingGateKey}>
        🔒 {lockText}
      </GateNotice>

      <div className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="card-title">镜头缩略图</h2>
          <div className="flex gap-1.5 text-xs text-faint">
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-[#16a34a]" />已通过</span>
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-[#f59e0b]" />需返修</span>
            <span className="inline-flex items-center gap-1"><span className="size-2 rounded-full bg-[#a8a29e]" />待验收</span>
          </div>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {reviewableShots.map((s, i) => (
            <button
              key={s.id}
              onClick={() => setCurrentIndex(i)}
              disabled={!!busy}
              className={`relative shrink-0 rounded-xl transition ${i === safeIndex ? 'ring-2 ring-accent' : 'ring-1 ring-line hover:ring-2 hover:ring-accent/50'}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imgUrl(project, s.imageId, true)} alt={`镜头 ${s.idx + 1}`} loading="lazy"
                className="aspect-[2/3] w-20 rounded-xl bg-[#f1ebe8] object-cover" />
              <span className={`absolute left-1.5 top-1.5 size-2.5 rounded-full ring-2 ring-white ${statusDot(s.status)}`} />
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-ink px-1.5 text-[10px] text-white">
                {s.idx + 1}
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="card">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="mx-auto w-full max-w-sm sm:w-80 sm:shrink-0 sm:mx-0">
                <ImageCard
                  project={project}
                  imageId={shot.imageId}
                  caption={`镜头 ${shot.idx + 1}`}
                  className="w-full"
                  aspect="2/3"
                  badge={
                    shot.status === 'approved' ? <span className="badge badge-ok">已通过</span> :
                    shot.status === 'rework' ? <span className="badge badge-warn">需返修</span> :
                    <span className="badge">待验收</span>
                  }
                />
              </div>
              <div className="flex-1 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="card-title">镜头 {shot.idx + 1}</h2>
                  <div className="flex gap-2">
                    <button className="btn btn-sm" onClick={prev} disabled={currentIndex === 0 || !!busy}>← 上一张</button>
                    <button className="btn btn-sm" onClick={next} disabled={currentIndex >= total - 1 || !!busy}>下一张 →</button>
                  </div>
                </div>
                <div className="whitespace-pre-wrap text-sm leading-6">{shot.visualDesc}</div>
                {shot.note && shot.status === 'rework' && (
                  <div className="rounded-lg bg-[#fff4e0] px-3 py-2 text-sm text-[#8a5a00]">返修备注：{shot.note}</div>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                className={`btn ${shot.status === 'approved' ? 'btn-ghost' : 'btn-success'}`}
                onClick={handleApprove}
                disabled={!!busy || locked}
              >
                {shot.status === 'approved' ? '撤销通过' : '通过'}
              </button>
              <button
                className="btn"
                onClick={handleMarkRework}
                disabled={!!busy || locked || !reworkNote.trim()}
              >
                标记需返修
              </button>
              <button
                className="btn btn-paid"
                onClick={handleRegenerate}
                disabled={!!busy || locked}
              >
                整张重生（1 张）
              </button>
            </div>

            <div className="mt-4">
              <label className="label" htmlFor="reworkNote">返修备注</label>
              <div className="flex items-start gap-2">
                <textarea
                  id="reworkNote"
                  className="textarea flex-1"
                  rows={2}
                  placeholder="说明需要修改的地方（例：人物表情不对 / 场景透视有误）"
                  value={reworkNote}
                  onChange={(e) => setReworkNote(e.target.value)}
                  disabled={!!busy || locked}
                />
                {isDirtyRework && <span className="badge badge-warn mt-1 shrink-0">未保存</span>}
              </div>
              <p className="hint mt-1">填写后点击「标记需返修」生效。</p>
            </div>

            <div className="mt-5 border-t border-line pt-5">
              <div className="flex items-center justify-between">
                <label className="label" htmlFor="editText">局部重绘</label>
                {isDirtyEdit && <span className="badge badge-warn">未保存</span>}
              </div>
              <textarea
                id="editText"
                className="textarea"
                rows={3}
                placeholder="要改哪里（例：右手多了一根手指 / 表情改成含泪微笑）"
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                disabled={!!busy || locked}
              />
              {editText.trim() && (
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs text-sub">查看原文模板</summary>
                  <div className="verbatim mt-1">{buildEditPrompt(editText)}</div>
                </details>
              )}
              <p className="source mt-1.5">来源 wind-comic lib/repair-strategy.ts buildEditPrompt（MIT）；会把当前图和角色参考图一起实传给模型</p>
              <button
                className="btn btn-paid mt-3"
                onClick={handleEdit}
                disabled={!!busy || locked || !editText.trim()}
              >
                局部重绘（1 张）
              </button>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title">版本历史</h2>
            <p className="card-sub">点击「设为当前」可回退到任意历史版本。</p>
            <div className="mt-3 flex flex-wrap gap-3">
              {shot.history.map((imageId) => (
                <div key={imageId} className="relative w-24">
                  <ImageCard
                    project={project}
                    imageId={imageId}
                    className="w-full"
                    aspect="2/3"
                    badge={imageId === shot.imageId ? <span className="badge badge-ok">当前</span> : undefined}
                  />
                  {imageId !== shot.imageId && (
                    <button
                      className="btn btn-sm btn-primary mt-1 w-full"
                      onClick={() => handleRestoreVersion(imageId)}
                      disabled={!!busy || locked}
                    >
                      设为当前
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="card">
            <h2 className="card-title">参考设定图</h2>
            <p className="card-sub">对照角色、场景和画风，确保画面一致。</p>
            {shotChars.length === 0 && <div className="mt-3 text-sm text-sub">本镜头无角色</div>}
            {shotChars.map((char) => (
              <div key={char.id} className="mt-4 border-t border-line pt-4 first:mt-0 first:border-t-0 first:pt-0">
                <div className="font-medium">{char.name}</div>
                <div className="mt-1 text-sm text-sub">{char.appearance}</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <ImageCard project={project} imageId={char.portraitImageId} caption="定妆照" className="w-24" />
                  {char.sheets
                    .filter((s) => s.confirmed)
                    .map((sheet) => (
                      <ImageCard
                        key={sheet.id}
                        project={project}
                        imageId={sheet.imageId}
                        caption={sheet.title}
                        className="w-24"
                      />
                    ))}
                </div>
              </div>
            ))}
            {shotScene && (
              <div className="mt-4 border-t border-line pt-4">
                <div className="font-medium">场景：{shotScene.name}</div>
                <div className="mt-3">
                  <ImageCard project={project} imageId={shotScene.imageId} caption="场景设定图" className="w-24" />
                </div>
              </div>
            )}
            {project.style.lookdevImageId && (
              <div className="mt-4 border-t border-line pt-4">
                <div className="font-medium">画风确认图</div>
                <div className="mt-3">
                  <ImageCard project={project} imageId={project.style.lookdevImageId} caption="画风确认图" className="w-24" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}