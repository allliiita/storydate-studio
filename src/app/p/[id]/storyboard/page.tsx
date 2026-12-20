'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useProject } from '@/lib/client';
import type { Project, Shot, Character, Scene } from '@/lib/types';
import { clientGates } from '@/lib/gates-client';
import { STORYBOARD_SYSTEM_TEMPLATE, STORYBOARD_FORMAT_INSTRUCTIONS } from '@/lib/prompts';
import { ImageCard } from '@/components/ImageCard';

function statusLabel(status: Shot['status']) {
  switch (status) {
    case 'approved':
      return '已通过';
    case 'rework':
      return '返工';
    default:
      return '未出图';
  }
}

function statusClass(status: Shot['status']) {
  switch (status) {
    case 'approved':
      return 'bg-emerald-100 text-emerald-800';
    case 'rework':
      return 'bg-amber-100 text-amber-800';
    default:
      return 'bg-neutral-100 text-neutral-600';
  }
}

interface ShotRowProps {
  project: Project;
  shot: Shot;
  characters: Character[];
  scenes: Scene[];
  disabled: boolean;
  busy: boolean;
  onSave: (id: string, payload: { visualDesc: string; audioDesc: string; characterIds: string[]; sceneId?: string }) => void;
  onDelete: (id: string) => void;
}

function ShotRow({ project, shot, characters, scenes, disabled, busy, onSave, onDelete }: ShotRowProps) {
  const approved = shot.status === 'approved';
  const charSig = shot.characterIds.join(',');

  const [visualDesc, setVisualDesc] = useState(shot.visualDesc);
  const [audioDesc, setAudioDesc] = useState(shot.audioDesc);
  const [characterIds, setCharacterIds] = useState<string[]>(shot.characterIds);
  const [sceneId, setSceneId] = useState<string | undefined>(shot.sceneId);

  useEffect(() => {
    setVisualDesc(shot.visualDesc);
    setAudioDesc(shot.audioDesc);
    setCharacterIds(shot.characterIds);
    setSceneId(shot.sceneId);
  }, [shot.id, shot.visualDesc, shot.audioDesc, charSig, shot.sceneId]);

  const toggleCharacter = (id: string) => {
    if (approved || disabled) return;
    setCharacterIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const handleSave = () => {
    onSave(shot.id, { visualDesc, audioDesc, characterIds, sceneId });
  };

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="font-medium">镜 {shot.idx + 1}</div>
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${statusClass(shot.status)}`}>{statusLabel(shot.status)}</span>
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_160px]">
        <div className="space-y-2">
          <textarea
            rows={4}
            value={visualDesc}
            onChange={(e) => setVisualDesc(e.target.value)}
            disabled={approved || disabled}
            placeholder="画面描述（用 <角色名> 标注出场角色）"
            className="w-full rounded border border-neutral-300 p-2 text-sm disabled:bg-neutral-100 disabled:text-neutral-500"
          />
          <textarea
            rows={2}
            value={audioDesc}
            onChange={(e) => setAudioDesc(e.target.value)}
            disabled={approved || disabled}
            placeholder="台词/声音"
            className="w-full rounded border border-neutral-300 p-2 text-sm disabled:bg-neutral-100 disabled:text-neutral-500"
          />
        </div>
        <ImageCard project={project} imageId={shot.imageId} caption={`镜 ${shot.idx + 1}`} className="w-full" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-neutral-500">出场角色：</span>
        {characters.map((c) => (
          <label key={c.id} className={`text-sm ${approved || disabled ? 'opacity-60' : ''}`}>
            <input
              type="checkbox"
              checked={characterIds.includes(c.id)}
              onChange={() => toggleCharacter(c.id)}
              disabled={approved || disabled}
              className="mr-1"
            />
            {c.name}
          </label>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <label className="text-sm text-neutral-500">场景：</label>
        <select
          value={sceneId ?? ''}
          onChange={(e) => setSceneId(e.target.value || undefined)}
          disabled={approved || disabled}
          className="rounded border border-neutral-300 p-1 text-sm disabled:bg-neutral-100"
        >
          <option value="">无</option>
          {scenes.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex gap-2 pt-1">
        <button className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40" onClick={handleSave} disabled={approved || disabled || busy}>
          保存
        </button>
        <button className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40" onClick={() => onDelete(shot.id)} disabled={approved || disabled || busy}>
          删除
        </button>
      </div>
    </div>
  );
}

export default function StoryboardPage() {
  const { project, busy, act } = useProject();
  const [reqDraft, setReqDraft] = useState('');

  useEffect(() => {
    if (project) setReqDraft(project.storyboard.requirement);
  }, [project?.storyboard.requirement]);

  if (!project) return <div>加载中…</div>;

  const gates = clientGates(project);
  const canStoryboard = gates.canStoryboard;
  const isBusy = busy !== null;

  const allCharsLocked = project.characters.length > 0 && project.characters.every((c) => c.locked);
  const missing: string[] = [];
  if (!project.story.confirmed) missing.push('故事卡确认');
  if (!project.style.locked) missing.push('锁定画风');
  if (!allCharsLocked) missing.push('锁定全部角色');
  const lockHint = `🔒 需先完成：${missing.join('、') || '？'}`;

  const script = project.story.script.trim();

  const handleSaveRequirement = () => {
    void act({ type: 'setRequirement', value: reqDraft }, '正在保存额外要求…');
  };

  const handleDraftStoryboard = () => {
    if (!window.confirm('会替换所有还没出图的分镜，已出图的保留。继续？')) return;
    void act({ type: 'draftStoryboard' }, 'DeepSeek 正在拆分镜…');
  };

  const handleAddShot = () => {
    void act({ type: 'addShot' }, '正在添加分镜…');
  };

  const handleUpdateShot = (id: string, payload: { visualDesc: string; audioDesc: string; characterIds: string[]; sceneId?: string }) => {
    void act({ type: 'updateShot', id, ...payload }, '正在保存分镜…');
  };

  const handleDeleteShot = (id: string) => {
    void act({ type: 'deleteShot', id }, '正在删除分镜…');
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">分镜</h1>
        <Link href={`/p/${project.id}/shots`} className={`rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40 ${isBusy ? 'pointer-events-none opacity-40' : ''}`}>
          下一步：剧情图生成 →
        </Link>
      </div>

      {!canStoryboard && <div className="rounded border border-neutral-200 bg-neutral-50 p-3 text-sm text-neutral-500">{lockHint}</div>}

      <section className="rounded-lg border border-neutral-200 bg-white p-4 space-y-3">
        <h2 className="font-medium">生成分镜草稿（DeepSeek）</h2>

        <div>
          <div className="mb-1 text-sm font-medium">故事剧情</div>
          {script ? (
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-neutral-50 p-3 text-sm">{script}</pre>
          ) : (
            <div className="rounded bg-amber-50 p-3 text-sm text-amber-800">
              请先在 <Link href={`/p/${project.id}/story`} className="underline">故事卡</Link>填写剧情文本
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">额外要求（可选）</label>
          <textarea
            rows={3}
            value={reqDraft}
            onChange={(e) => setReqDraft(e.target.value)}
            disabled={!canStoryboard}
            className="w-full rounded border border-neutral-300 p-2 text-sm disabled:bg-neutral-100"
            placeholder="例如：第一镜要特写、不要转场等"
          />
          <div className="mt-1 flex justify-end">
            <button className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40" onClick={handleSaveRequirement} disabled={!canStoryboard || isBusy}>
              保存
            </button>
          </div>
        </div>

        <button className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40" onClick={handleDraftStoryboard} disabled={!canStoryboard || isBusy || !script}>
          用 DeepSeek 生成分镜草稿
        </button>

        <details className="text-sm">
          <summary className="cursor-pointer text-blue-600">查看系统提示词</summary>
          <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-neutral-50 p-3 text-xs">{STORYBOARD_SYSTEM_TEMPLATE}</pre>
          <p className="mt-2 text-neutral-600">{`来源 vimax agents/storyboard_artist.py（MIT）；{format_instructions} 由平台补写：${STORYBOARD_FORMAT_INSTRUCTIONS}`}</p>
        </details>
      </section>

      <section className="rounded-lg border border-neutral-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">分镜列表（{project.storyboard.shots.length}）</h2>
          <button className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40" onClick={handleAddShot} disabled={!canStoryboard || isBusy}>
            + 手动添加分镜
          </button>
        </div>

        {project.storyboard.shots.length === 0 ? (
          <div className="rounded bg-neutral-50 p-4 text-sm text-neutral-500">暂无分镜，可生成或手动添加。</div>
        ) : (
          <div className="space-y-3">
            {[...project.storyboard.shots]
              .sort((a, b) => a.idx - b.idx)
              .map((shot) => (
                <ShotRow
                  key={shot.id}
                  project={project}
                  shot={shot}
                  characters={project.characters}
                  scenes={project.scenes.filter((s) => s.confirmed)}
                  disabled={!canStoryboard}
                  busy={isBusy}
                  onSave={handleUpdateShot}
                  onDelete={handleDeleteShot}
                />
              ))}
          </div>
        )}
      </section>
    </div>
  );
}