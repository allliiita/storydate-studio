'use client';
import Link from 'next/link';
import { useProject } from '@/lib/client';
import { clientGates } from '@/lib/gates-client';
import { ImageCard } from '@/components/ImageCard';
import { PageHeader, GateNotice } from '@/components/StepNav';
import { buildShotPrompt, getStyleById } from '@/lib/prompts';
import type { Character, Shot } from '@/lib/types';

function SkeletonShots() {
  return (
    <div className="space-y-4">
      <div className="skeleton h-10 w-48 rounded-lg" />
      <div className="skeleton h-4 w-2/3 rounded" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="skeleton h-72 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

export default function ShotsPage() {
  const { project, busy, generate } = useProject();
  if (!project) return <SkeletonShots />;

  const gates = clientGates(project);
  const style = getStyleById(project.style.presetId);
  const shots = project.storyboard.shots.slice().sort((a, b) => a.idx - b.idx);
  const total = shots.length;
  const withImage = shots.filter((s) => s.imageId).length;
  const approved = shots.filter((s) => s.status === 'approved').length;

  const missingGates: string[] = [];
  let gateTo: string | undefined;
  if (!project.story.confirmed) {
    missingGates.push('故事确认');
    gateTo = gateTo || 'story';
  }
  if (!project.style.locked) {
    missingGates.push('画风锁定');
    gateTo = gateTo || 'style';
  } else if (!project.characters.every((c) => c.locked)) {
    missingGates.push('全部角色锁定');
    gateTo = gateTo || 'characters';
  }
  if (project.style.locked && project.characters.length === 0) {
    missingGates.push('至少一个角色并锁定');
    gateTo = gateTo || 'characters';
  }

  const genShot = async (shot: Shot) => {
    await generate(
      { type: 'generateShot', id: shot.id },
      `正在生成第 ${shot.idx + 1} 镜…`,
      '分镜图'
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="分镜图"
        desc="每镜手动点击生成，2:3，每次 1 张；提示词 = 画面描述 + 角色外貌 + 锁定画风片段。"
        right={
          <Link href={`/p/${project.id}/review`} className="btn btn-ghost btn-sm">
            去逐张验收 →
          </Link>
        }
      />

      <GateNotice id={project.id} show={!gates.canStoryboard} to={gateTo}>
        需先完成：{missingGates.join('、')}
      </GateNotice>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="badge badge-dark">共 {total} 镜</span>
        <span className="badge">已出图 {withImage}</span>
        <span className="badge badge-ok">已通过 {approved}</span>
      </div>

      <p className="muted mb-4">
        每镜手动点击生成，2:3，每次 1 张，不自动重试。提示词 = 画面描述 + 每个出场角色已确认外貌（逐字）+ 锁定画风片段（wind-comic applyStyleToPrompt，逗号拼在末尾）。参考图实传：画风确认图 + 本镜出场角色的已确认设定图（无则定妆照）+ 本镜场景图；没出场的角色不传。
      </p>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {shots.map((shot) => {
          const chars = shot.characterIds
            .map((id) => project.characters.find((c) => c.id === id))
            .filter((c): c is Character => Boolean(c));
          const scene = shot.sceneId ? project.scenes.find((s) => s.id === shot.sceneId) : undefined;

          const charRefs = chars.map((c) => {
            const confirmedSheet = c.sheets.find((s) => s.confirmed && s.imageId);
            const refImageId = confirmedSheet?.imageId || c.portraitImageId;
            return { id: c.id, name: c.name, locked: c.locked, refImageId };
          });

          const sceneRefImageId = scene?.imageId;
          const lookdevImageId = project.style.lookdevImageId;

          const allCharsLocked = shot.characterIds.every((id) => {
            const c = project.characters.find((c) => c.id === id);
            return c && c.locked;
          });
          const sceneConfirmed = scene?.confirmed;
          const visualDescNonEmpty = shot.visualDesc.trim().length > 0;
          const styleOk = !!style;

          const canGenerate =
            busy === null &&
            shot.status !== 'approved' &&
            allCharsLocked &&
            sceneConfirmed &&
            visualDescNonEmpty &&
            styleOk;

          const prompt =
            style && visualDescNonEmpty
              ? buildShotPrompt({
                  visualDesc: shot.visualDesc,
                  characters: chars.map((c) => ({
                    name: c.name,
                    appearance: c.appearance,
                    dna: c.useDna ? c.dna?.block : undefined,
                  })),
                  style,
                })
              : '';

          return (
            <div key={shot.id} className="card flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="card-title">第 {shot.idx + 1} 镜</span>
                {shot.status === 'approved' ? (
                  <span className="badge badge-ok">已通过</span>
                ) : shot.status === 'rework' ? (
                  <span className="badge badge-accent">需返修</span>
                ) : (
                  <span className="badge badge-warn">待验收</span>
                )}
              </div>

              <p className="line-clamp-3 text-sm">
                <span className="text-sub">画面：</span>
                {shot.visualDesc || '（空）'}
              </p>
              <p className="muted">
                <span className="text-sub">声音：</span>
                {shot.audioDesc || '（无）'}
              </p>

              <div className="flex flex-wrap gap-1">
                {shot.characterIds.map((id) => {
                  const c = project.characters.find((c) => c.id === id);
                  if (!c) {
                    return (
                      <span key={id} className="badge badge-warn">
                        未知角色
                      </span>
                    );
                  }
                  return (
                    <span key={id} className={c.locked ? 'badge' : 'badge badge-warn'}>
                      {c.name}
                      {!c.locked && '（未锁定）'}
                    </span>
                  );
                })}
                {scene && (
                  <span className={scene.confirmed ? 'badge' : 'badge badge-warn'}>
                    场景：{scene.name}
                    {!scene.confirmed && '（未确认）'}
                  </span>
                )}
              </div>

              <div>
                <div className="label mb-2">参考图</div>
                <div className="flex flex-wrap gap-2">
                  <div className="w-10">
                    <div className="mb-1 text-[10px] leading-tight text-faint">画风</div>
                    <ImageCard project={project} imageId={lookdevImageId} className="w-10" />
                  </div>
                  {charRefs.map((cr) => (
                    <div key={cr.id} className="w-10">
                      <div className="mb-1 text-[10px] leading-tight text-faint">{cr.name}</div>
                      <ImageCard project={project} imageId={cr.refImageId} className="w-10" />
                    </div>
                  ))}
                  {scene && (
                    <div className="w-10">
                      <div className="mb-1 text-[10px] leading-tight text-faint">场景</div>
                      <ImageCard project={project} imageId={sceneRefImageId} className="w-10" />
                    </div>
                  )}
                </div>
              </div>

              <ImageCard project={project} imageId={shot.imageId} className="mx-auto w-full max-w-[260px]" />
              <details>
                <summary className="cursor-pointer text-xs text-sub">提示词预览</summary>
                <pre className="verbatim mt-1">{prompt || '（画风未锁定或画面描述为空）'}</pre>
              </details>
              <button
                onClick={() => void genShot(shot)}
                disabled={!canGenerate}
                className="btn btn-paid mt-auto w-full"
              >
                {shot.imageId ? '重新生成（1 张）' : '生成（1 张）'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}