'use client';

import { useEffect, useState } from 'react';
import { useProject } from '@/lib/client';
import { clientGates } from '@/lib/gates-client';
import { buildEditPrompt } from '@/lib/prompts';
import { ImageCard } from '@/components/ImageCard';

export default function ReviewPage() {
  const { project, busy, act } = useProject();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [editText, setEditText] = useState('');
  const [reworkNote, setReworkNote] = useState('');

  const gates = project ? clientGates(project) : null;
  const locked = gates ? !gates.canStoryboard : false;
  const lockHint = !project
    ? ''
    : !gates!.styleLocked
      ? '先锁定画风风格（② 画风）'
      : !gates!.allCharsLocked
        ? '先锁定全部角色（③④ 角色）'
        : '先完成画风与角色锁定';

  const reviewableShots = project ? project.storyboard.shots.filter((s) => s.imageId) : [];
  const total = reviewableShots.length;
  const currentShot = total > 0 ? reviewableShots[Math.min(currentIndex, total - 1)] : undefined;
  const approvedCount = reviewableShots.filter((s) => s.status === 'approved').length;

  useEffect(() => {
    if (!project) return;
    const shots = project.storyboard.shots.filter((s) => s.imageId);
    if (currentIndex >= shots.length) {
      setCurrentIndex(0);
    }
  }, [project, currentIndex]);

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
        if (busy || locked) return;
        e.preventDefault();
        if (currentShot && currentShot.status !== 'approved') {
          void act({ type: 'approveShot', id: currentShot.id }, '通过中…');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, total, currentShot, locked, act]);

  if (!project) {
    return <div className="p-6">加载中…</div>;
  }

  if (total === 0) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-semibold">逐张验收</h1>
        <div className="mt-4 rounded-lg border border-neutral-200 bg-white p-6 text-sm text-neutral-600">
          暂无可验收的分镜图。请先在 ⑤ 分镜 中生成图片。
        </div>
      </div>
    );
  }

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

  async function handleEdit() {
    if (!currentShot || !editText.trim()) return;
    if (!window.confirm('将调用生图模型生成 1 张图，产生费用。继续？')) return;
    await act({ type: 'editShot', id: currentShot.id, focusHint: editText.trim() }, '正在局部重绘…');
  }

  async function handleRegenerate() {
    if (!currentShot) return;
    if (!window.confirm('将调用生图模型生成 1 张图，产生费用。继续？')) return;
    await act({ type: 'generateShot', id: currentShot.id }, '正在整张重生…');
  }

  async function handleMarkRework() {
    if (!currentShot) return;
    await act({ type: 'markRework', id: currentShot.id, note: reworkNote.trim() }, '标记返修中…');
  }

  async function handleRestoreVersion(imageId: string) {
    if (!currentShot || imageId === currentShot.imageId) return;
    await act({ type: 'restoreShotVersion', id: currentShot.id, imageId }, '恢复版本中…');
  }

  const shot = currentShot!;
  const shotChars = shot.characterIds
    .map((id) => project.characters.find((c) => c.id === id))
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  const shotScene = shot.sceneId ? project.scenes.find((s) => s.id === shot.sceneId) : undefined;

  return (
    <div className="p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">逐张验收</h1>
        {locked && <div className="text-sm text-neutral-500">🔒 需先完成：{lockHint}</div>}
      </div>

      <div className="mt-4 flex items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3">
        <div className="text-sm">
          第 {currentIndex + 1} / {total} 张，已通过 {approvedCount}
        </div>
        <div className="ml-auto flex gap-2">
          <button
            className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
            onClick={prev}
            disabled={currentIndex === 0 || busy !== null}
          >
            上一张
          </button>
          <button
            className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
            onClick={next}
            disabled={currentIndex >= total - 1 || busy !== null}
          >
            下一张
          </button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-lg border border-neutral-200 bg-white p-4">
            <ImageCard project={project} imageId={shot.imageId} caption={`镜头 ${shot.idx + 1}`} />
            <div className="mt-2 whitespace-pre-wrap text-sm">{shot.visualDesc}</div>
            <div className="mt-2 text-sm text-neutral-500">
              状态：
              {shot.status === 'approved' ? '✅ 已通过' : shot.status === 'rework' ? '⚠️ 需返修' : '⏳ 待验收'}
            </div>
            {shot.note && shot.status === 'rework' && (
              <div className="mt-1 rounded bg-amber-50 p-2 text-sm text-amber-800">返修备注：{shot.note}</div>
            )}
          </div>

          <div className="rounded-lg border border-neutral-200 bg-white p-4">
            <div className="text-sm font-medium">版本历史</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {shot.history.map((imageId) => (
                <div key={imageId} className="relative">
                  <ImageCard project={project} imageId={imageId} className="w-20" />
                  {imageId !== shot.imageId && (
                    <button
                      className="mt-1 w-full rounded bg-neutral-900 px-1 py-0.5 text-xs text-white disabled:opacity-40"
                      onClick={() => handleRestoreVersion(imageId)}
                      disabled={busy !== null || locked}
                    >
                      设为当前
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-lg border border-neutral-200 bg-white p-4">
            <div className="text-sm font-medium">对照：已确认的角色设定图</div>
            {shotChars.length === 0 && <div className="mt-2 text-sm text-neutral-500">本镜头无角色</div>}
            {shotChars.map((char) => (
              <div key={char.id} className="mt-3 border-t border-neutral-100 pt-3">
                <div className="text-sm font-medium">{char.name}</div>
                <div className="mt-1 text-sm text-neutral-600">{char.appearance}</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <ImageCard project={project} imageId={char.portraitImageId} caption="定妆照" className="w-40" />
                  {char.sheets
                    .filter((s) => s.confirmed)
                    .map((sheet) => (
                      <ImageCard
                        key={sheet.id}
                        project={project}
                        imageId={sheet.imageId}
                        caption={sheet.title}
                        className="w-40"
                      />
                    ))}
                </div>
              </div>
            ))}
            {shotScene && (
              <div className="mt-3 border-t border-neutral-100 pt-3">
                <div className="text-sm font-medium">场景：{shotScene.name}</div>
                <div className="mt-2">
                  <ImageCard project={project} imageId={shotScene.imageId} caption="场景设定图" className="w-40" />
                </div>
              </div>
            )}
            {project.style.lookdevImageId && (
              <div className="mt-3 border-t border-neutral-100 pt-3">
                <div className="text-sm font-medium">画风确认图</div>
                <div className="mt-2">
                  <ImageCard project={project} imageId={project.style.lookdevImageId} caption="Lookdev" className="w-40" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
            onClick={handleApprove}
            disabled={busy !== null || locked}
          >
            {shot.status === 'approved' ? '撤销通过' : '通过'}
          </button>

          <div className="flex items-start gap-2">
            <input
              className="rounded border border-neutral-300 px-2 py-1.5 text-sm disabled:opacity-40"
              placeholder="返修备注"
              value={reworkNote}
              onChange={(e) => setReworkNote(e.target.value)}
              disabled={busy !== null || locked}
            />
            <button
              className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
              onClick={handleMarkRework}
              disabled={busy !== null || locked || !reworkNote.trim()}
            >
              标记需返修
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="text-sm font-medium">局部重绘（1 张）</div>
            <textarea
              className="w-full rounded border border-neutral-300 p-2 text-sm disabled:opacity-40"
              rows={3}
              placeholder="要改哪里（例：右手多了一根手指 / 表情改成含泪微笑）"
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              disabled={busy !== null || locked}
            />
            {editText.trim() && (
              <div className="rounded bg-neutral-50 p-2 text-xs text-neutral-600">
                <div className="font-medium">预览提示词：</div>
                <pre className="whitespace-pre-wrap">{buildEditPrompt(editText)}</pre>
              </div>
            )}
            <div className="text-xs text-neutral-500">
              来源 wind-comic lib/repair-strategy.ts buildEditPrompt（MIT）；会把当前图和角色参考图一起实传给模型
            </div>
            <button
              className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
              onClick={handleEdit}
              disabled={busy !== null || locked || !editText.trim()}
            >
              局部重绘（1 张）
            </button>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">整张重生（1 张）</div>
            <div className="text-xs text-neutral-500">可先到 ⑤ 分镜 修改画面描述再重生</div>
            <button
              className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
              onClick={handleRegenerate}
              disabled={busy !== null || locked}
            >
              整张重生（1 张）
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}