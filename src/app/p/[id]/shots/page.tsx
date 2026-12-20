'use client';
import Link from 'next/link';
import { useProject } from '@/lib/client';
import { clientGates } from '@/lib/gates-client';
import { ImageCard } from '@/components/ImageCard';
import { buildShotPrompt, getStyleById } from '@/lib/prompts';
import type { Character, Scene, Shot } from '@/lib/types';

export default function ShotsPage() {
  const { project, busy, act } = useProject();
  if (!project) return <div>加载中…</div>;

  const gates = clientGates(project);
  const style = getStyleById(project.style.presetId);
  const shots = project.storyboard.shots.slice().sort((a, b) => a.idx - b.idx);
  const total = shots.length;
  const withImage = shots.filter((s) => s.imageId).length;
  const approved = shots.filter((s) => s.status === 'approved').length;

  const genShot = async (shot: Shot) => {
    if (!window.confirm('将调用生图模型生成 1 张图，产生费用。继续？')) return;
    await act({ type: 'generateShot', id: shot.id }, `正在生成第 ${shot.idx + 1} 镜…`);
  };

  const missingGates: string[] = [];
  if (!project.story.confirmed) missingGates.push('故事确认');
  if (!project.style.locked) missingGates.push('画风锁定');
  else if (!project.characters.every((c) => c.locked)) missingGates.push('全部角色锁定');
  if (project.style.locked && project.characters.length === 0) missingGates.push('至少一个角色并锁定');

  return (
    <div className="space-y-4">
      <div className="text-sm text-neutral-500">
        每镜手动点击生成，2:3，每次 1 张，不自动重试。提示词 = 画面描述 + 每个出场角色已确认外貌（逐字）+ 锁定画风片段（wind-comic applyStyleToPrompt，逗号拼在末尾）。参考图实传：画风确认图 + 本镜出场角色的已确认设定图（无则定妆照）+ 本镜场景图；没出场的角色不传。
      </div>

      {!gates.canStoryboard && (
        <div className="rounded border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-600">
          🔒 需先完成：{missingGates.join('、')}
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="text-sm">
          共 {total} 镜，已出图 {withImage}，已通过 {approved}。
        </div>
        <Link href={`/p/${project.id}/review`} className="text-sm text-blue-600 hover:underline">
          去逐张验收 →
        </Link>
      </div>

      <div className="space-y-4">
        {shots.map((shot) => {
          const chars = shot.characterIds
            .map((id) => project.characters.find((c) => c.id === id))
            .filter(Boolean) as Character[];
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
            // busy must be null (false when busy is string, true when null)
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
            <div key={shot.id} className="rounded-lg border border-neutral-200 bg-white p-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Left */}
                <div className="space-y-1 text-sm">
                  <div className="font-medium">第 {shot.idx + 1} 镜</div>
                  <div>
                    <span className="text-neutral-500">画面：</span>
                    {shot.visualDesc || '（空）'}
                  </div>
                  <div>
                    <span className="text-neutral-500">声音：</span>
                    {shot.audioDesc || '（无）'}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {shot.characterIds.map((id) => {
                      const c = project.characters.find((c) => c.id === id);
                      if (!c) {
                        return (
                          <span key={id} className="rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-700">
                            未知角色
                          </span>
                        );
                      }
                      return (
                        <span
                          key={id}
                          className={`rounded px-1.5 py-0.5 text-xs ${
                            c.locked ? 'bg-neutral-100 text-neutral-700' : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {c.name}
                          {!c.locked && '（未锁定）'}
                        </span>
                      );
                    })}
                    {scene && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-xs ${
                          scene.confirmed ? 'bg-neutral-100 text-neutral-700' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        场景：{scene.name}
                        {!scene.confirmed && '（未确认）'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Middle - reference thumbnails */}
                <div>
                  <div className="text-xs text-neutral-500 mb-1">参考图</div>
                  <div className="flex flex-wrap gap-2">
                    <div className="w-24">
                      <div className="text-xs text-neutral-400">画风</div>
                      <ImageCard project={project} imageId={lookdevImageId} className="w-24" />
                    </div>
                    {charRefs.map((cr) => (
                      <div key={cr.id} className="w-24">
                        <div className="text-xs text-neutral-400">{cr.name}</div>
                        <ImageCard project={project} imageId={cr.refImageId} className="w-24" />
                      </div>
                    ))}
                    {scene && (
                      <div className="w-24">
                        <div className="text-xs text-neutral-400">场景</div>
                        <ImageCard project={project} imageId={sceneRefImageId} className="w-24" />
                      </div>
                    )}
                  </div>
                </div>

                {/* Right - own image, status, prompt, generate button */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <ImageCard project={project} imageId={shot.imageId} className="w-48" />
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-medium ${
                        shot.status === 'approved'
                          ? 'bg-green-100 text-green-700'
                          : shot.status === 'rework'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-yellow-100 text-yellow-700'
                      }`}
                    >
                      {shot.status === 'approved' ? '已通过' : shot.status === 'rework' ? '需返修' : '待验收'}
                    </span>
                  </div>
                  <details>
                    <summary className="cursor-pointer text-sm text-blue-600">提示词预览</summary>
                    <pre className="mt-1 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-neutral-50 p-2 text-xs">
                      {prompt || '（画风未锁定或画面描述为空）'}
                    </pre>
                  </details>
                  <button
                    onClick={() => genShot(shot)}
                    disabled={!canGenerate}
                    className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
                  >
                    {shot.imageId ? '重新生成整张（1 张）' : '生成剧情图（1 张）'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}