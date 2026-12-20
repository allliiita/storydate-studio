'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useProject } from '@/lib/client';
import type { Project, Shot, Character, Scene } from '@/lib/types';
import { clientGates } from '@/lib/gates-client';
import { STORYBOARD_SYSTEM_TEMPLATE, STORYBOARD_FORMAT_INSTRUCTIONS } from '@/lib/prompts';
import { ImageCard } from '@/components/ImageCard';
import { PageHeader, GateNotice } from '@/components/StepNav';

function shotStatusBadge(status: Shot['status']): string {
  switch (status) {
    case 'approved':
      return 'badge-ok';
    case 'rework':
      return 'badge-warn';
    default:
      return 'badge';
  }
}

function shotStatusText(status: Shot['status']): string {
  switch (status) {
    case 'approved':
      return '已通过';
    case 'rework':
      return '返工';
    default:
      return '未出图';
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
  const editable = !approved && !disabled;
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
    if (!editable) return;
    setCharacterIds((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

  const handleSave = () => {
    onSave(shot.id, { visualDesc, audioDesc, characterIds, sceneId });
  };

  const dirty =
    visualDesc !== shot.visualDesc ||
    audioDesc !== shot.audioDesc ||
    characterIds.join(',') !== charSig ||
    (sceneId ?? '') !== (shot.sceneId ?? '');

  return (
    <div className="rounded-lg border border-line bg-white p-4 shadow-[var(--shadow-card)] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="badge badge-dark">镜 {shot.idx + 1}</span>
          <span className={`badge ${shotStatusBadge(shot.status)}`}>{shotStatusText(shot.status)}</span>
          {dirty && <span className="badge badge-warn">未保存</span>}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[88px_1fr]">
        <div className="w-20 md:w-auto">
          <ImageCard project={project} imageId={shot.imageId} />
        </div>

        <div className="space-y-2.5">
          <div className="grid gap-2.5 lg:grid-cols-[3fr_2fr]">
            <div>
              <label className="label">画面描述（用 &lt;角色名&gt; 标注出场角色）</label>
              <textarea rows={3} className="textarea min-h-0" value={visualDesc}
                onChange={(e) => setVisualDesc(e.target.value)} disabled={!editable} placeholder="画面描述" />
            </div>
            <div>
              <label className="label">台词/声音</label>
              <textarea rows={3} className="textarea min-h-0" value={audioDesc}
                onChange={(e) => setAudioDesc(e.target.value)} disabled={!editable} placeholder="台词/声音" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-sub">出场角色</span>
              {characters.map((c) => (
                <button key={c.id} type="button" onClick={() => toggleCharacter(c.id)} disabled={!editable}
                  className={`chip h-7 px-2.5 text-xs ${characterIds.includes(c.id) ? 'chip-on' : ''} ${!editable ? 'opacity-60' : ''}`}>
                  {c.name}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-sub">场景</span>
              <select className="select h-8 w-44" value={sceneId ?? ''} onChange={(e) => setSceneId(e.target.value || undefined)} disabled={!editable}>
                <option value="">无</option>
                {scenes.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="ml-auto flex gap-2">
              <button className="btn btn-danger btn-sm" onClick={() => onDelete(shot.id)} disabled={!editable || busy}>删除</button>
              <button className="btn btn-primary btn-sm" onClick={handleSave} disabled={!editable || busy || !dirty}>保存</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function StoryboardPage() {
  const { project, busy, act, confirm, toast } = useProject();
  const [reqDraft, setReqDraft] = useState('');

  useEffect(() => {
    if (project) setReqDraft(project.storyboard.requirement);
  }, [project?.storyboard.requirement]);

  if (!project) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-36 rounded-2xl" />
        <div className="skeleton h-64 rounded-2xl" />
        <div className="skeleton h-48 rounded-2xl" />
      </div>
    );
  }

  const gates = clientGates(project);
  const canStoryboard = gates.canStoryboard;
  const isBusy = busy !== null;

  const allCharsLocked = project.characters.length > 0 && project.characters.every((c) => c.locked);
  const missing: string[] = [];
  if (!project.story.confirmed) missing.push('故事卡确认');
  if (!project.style.locked) missing.push('锁定画风');
  if (!allCharsLocked) missing.push('锁定全部角色');
  const nextBlockedStep = !project.story.confirmed ? 'story' : !project.style.locked ? 'style' : 'characters';

  const script = project.story.script.trim();
  const reqDirty = reqDraft !== project.storyboard.requirement;

  const handleSaveRequirement = async () => {
    const ok = await act({ type: 'setRequirement', value: reqDraft }, '正在保存额外要求…');
    if (ok) toast('已保存');
  };

  const handleDraftStoryboard = async () => {
    const ok = await confirm({
      title: '生成分镜草稿？',
      body: '会替换所有还没出图的分镜，已出图的保留。',
      okText: '生成草稿',
    });
    if (!ok) return;
    await act({ type: 'draftStoryboard' }, 'DeepSeek 正在拆分镜…');
  };

  const handleAddShot = async () => {
    const ok = await act({ type: 'addShot' }, '正在添加分镜…');
    if (ok) toast('已添加分镜');
  };

  const handleUpdateShot = async (
    id: string,
    payload: { visualDesc: string; audioDesc: string; characterIds: string[]; sceneId?: string }
  ) => {
    const ok = await act({ type: 'updateShot', id, ...payload }, '正在保存分镜…');
    if (ok) toast('已保存');
  };

  const handleDeleteShot = async (id: string) => {
    const ok = await confirm({
      title: '删除分镜？',
      body: '该分镜的图片（如果有）不会删除，但分镜信息将被移除。',
      okText: '删除',
      tone: 'danger',
    });
    if (!ok) return;
    await act({ type: 'deleteShot', id }, '正在删除分镜…');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="分镜"
        desc="拆分镜头，描述画面与台词，确认后即可生成剧情图。"
        right={
          <Link
            href={`/p/${project.id}/shots`}
            className={`btn ${isBusy ? 'pointer-events-none opacity-45' : ''}`}
          >
            下一步：剧情图生成 →
          </Link>
        }
      />

      <GateNotice id={project.id} show={!canStoryboard} to={nextBlockedStep}>
        需先完成：{missing.join('、') || '？'}
      </GateNotice>

      <section className="card space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="card-title">生成分镜草稿（DeepSeek）</h2>
            <div className="card-sub">根据故事卡剧情自动拆分镜头，后续可手动调整</div>
          </div>
          {script ? <span className="badge badge-ok">剧情已就绪</span> : <span className="badge badge-warn">缺剧情</span>}
        </div>

        {script ? (
          <div>
            <div className="label">故事剧情</div>
            <pre className="verbatim max-h-40">{script}</pre>
          </div>
        ) : (
          <div className="notice">
            请先在 <Link href={`/p/${project.id}/story`} className="underline">故事卡</Link> 填写剧情文本
          </div>
        )}

        <div>
          <label className="label">额外要求（可选）</label>
          <textarea
            rows={3}
            className="textarea"
            value={reqDraft}
            onChange={(e) => setReqDraft(e.target.value)}
            disabled={!canStoryboard || isBusy}
            placeholder="例如：第一镜要特写、不要转场等"
          />
          <div className="mt-1 flex justify-end gap-2">
            {reqDirty && <span className="badge badge-warn">未保存</span>}
            <button className="btn btn-primary" onClick={handleSaveRequirement} disabled={!canStoryboard || isBusy}>
              保存
            </button>
          </div>
        </div>

        <button
          className="btn btn-primary"
          onClick={handleDraftStoryboard}
          disabled={!canStoryboard || isBusy || !script}
        >
          用 DeepSeek 生成分镜草稿
        </button>

        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-sub">查看原文模板</summary>
          <pre className="verbatim mt-2">{STORYBOARD_SYSTEM_TEMPLATE}</pre>
          <p className="source mt-2">
            {`来源 vimax agents/storyboard_artist.py（MIT）；{format_instructions} 由平台补写：${STORYBOARD_FORMAT_INSTRUCTIONS}`}
          </p>
        </details>
      </section>

      <section className="card space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="card-title">分镜列表（{project.storyboard.shots.length}）</h2>
            <div className="card-sub">排序按镜头号，保存后生效</div>
          </div>
          <button className="btn" onClick={handleAddShot} disabled={!canStoryboard || isBusy}>
            + 手动添加分镜
          </button>
        </div>

        {project.storyboard.shots.length === 0 ? (
          <div className="notice-info">暂无分镜，可生成或手动添加。</div>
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