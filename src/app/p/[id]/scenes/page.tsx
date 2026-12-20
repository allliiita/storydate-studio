'use client';

import { useState, type ChangeEvent } from 'react';
import { useParams } from 'next/navigation';
import { useProject } from '@/lib/client';
import { clientGates } from '@/lib/gates-client';
import {
  TOONFLOW_SCENE_TEMPLATE,
  parseSceneSlots,
  SCENE_NO_PEOPLE_RULE,
  getStyleById,
  buildScenePrompt,
  type StylePreset,
} from '@/lib/prompts';
import { ImageCard } from '@/components/ImageCard';
import { PageHeader, GateNotice } from '@/components/StepNav';
import type { Project, Scene } from '@/lib/types';

export default function ScenesPage() {
  const { id } = useParams<{ id: string }>();
  const { project, busy, act } = useProject();

  if (!project) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-24 rounded-2xl" />
        <div className="skeleton h-40 rounded-2xl" />
        <div className="skeleton h-64 rounded-2xl" />
      </div>
    );
  }

  const gates = clientGates(project);

  if (!gates.canScenes) {
    return (
      <div>
        <PageHeader
          title="场景设定图"
          desc="为每个镜头地点生成一张 2:3 空镜图，确认画风与空镜是否一致。"
        />
        <GateNotice id={id} show to={project.style.locked ? 'characters' : 'style'}>
          需先锁定画风和全部角色
        </GateNotice>
      </div>
    );
  }

  const style = getStyleById(project.style.presetId);
  if (!style) {
    return (
      <div>
        <PageHeader
          title="场景设定图"
          desc="为每个镜头地点生成一张 2:3 空镜图，确认画风与空镜是否一致。"
        />
        <div className="notice">画风未锁定，请先锁定画风。</div>
      </div>
    );
  }

  const slots = parseSceneSlots();

  const addScene = async () => {
    await act({ type: 'addScene', name: '新场景' });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="场景设定图"
        desc="为每个镜头地点生成一张 2:3 空镜图，确认画风、透视与空镜是否一致；空镜不能出现人物。"
        right={
          <button onClick={addScene} disabled={!!busy} className="btn btn-primary">
            + 添加场景
          </button>
        }
      />

      <details className="card">
        <summary className="cursor-pointer text-xs text-sub">查看原文模板</summary>
        <div className="source mt-3">
          场景模板（Toonflow-app assets.md 四、场景主视图（MIT））
        </div>
        <pre className="verbatim mt-1">{TOONFLOW_SCENE_TEMPLATE}</pre>
        <div className="source mt-3">末尾追加（经您批准、自写）：</div>
        <pre className="verbatim mt-1">{SCENE_NO_PEOPLE_RULE}</pre>
      </details>

      <div className="space-y-4">
        {project.scenes.map((scene) => (
          <SceneCard key={scene.id} scene={scene} project={project} slots={slots} style={style} />
        ))}
        {project.scenes.length === 0 && (
          <div className="card flex items-center justify-center py-10 text-sm text-faint">
            暂无场景，点击右上角「添加场景」开始。
          </div>
        )}
      </div>

      <div className="source">
        请检查空镜里有没有误入人物（含背影、剪影、倒影）、透视是否合理、画风是否与确认图一致
      </div>
    </div>
  );
}

function SceneCard({
  scene,
  project,
  slots,
  style,
}: {
  scene: Scene;
  project: Project;
  slots: string[];
  style: StylePreset;
}) {
  const { busy, act, generate, confirm, toast } = useProject();
  const [name, setName] = useState(scene.name);
  const [values, setValues] = useState<Record<string, string>>(scene.values);

  const isConfirmed = scene.confirmed;
  const isBusy = !!busy;

  const dirty =
    name !== scene.name ||
    slots.some((slot) => (values[slot] || '') !== (scene.values[slot] || '')) ||
    (values.refLine || '') !== (scene.values.refLine || '');

  const handleNameChange = (e: ChangeEvent<HTMLInputElement>) => setName(e.target.value);
  const handleValueChange = (key: string, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const save = async () => {
    const ok = await act(
      { type: 'updateScene', id: scene.id, name, values },
      '保存场景中…'
    );
    if (ok) toast('已保存');
  };

  const generateScene = async () => {
    await generate({ type: 'generateScene', id: scene.id }, '正在生成场景图…', '场景图');
  };

  const confirmScene = async () => {
    await act({ type: 'confirmScene', id: scene.id }, '确认入库中…');
  };

  const unconfirmScene = async () => {
    await act({ type: 'unconfirmScene', id: scene.id }, '撤销确认中…');
  };

  const deleteScene = async () => {
    const ok = await confirm({
      title: '删除场景？',
      body: '删除后不可恢复，确定要删除这个场景吗？',
      okText: '删除',
      tone: 'danger',
    });
    if (!ok) return;
    await act({ type: 'deleteScene', id: scene.id }, '删除场景中…');
  };

  const preview = buildScenePrompt(values, style);

  return (
    <div className="card space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <input
            value={name}
            onChange={handleNameChange}
            disabled={isConfirmed || isBusy}
            className="input font-medium"
            placeholder="场景名称"
          />
          {dirty && !isConfirmed && <span className="badge badge-warn shrink-0">未保存</span>}
          {isConfirmed && <span className="badge badge-ok shrink-0">已确认</span>}
        </div>
        <div className="flex shrink-0 gap-2">
          <button onClick={save} disabled={isConfirmed || isBusy} className="btn btn-primary">
            保存
          </button>
          <button
            onClick={generateScene}
            disabled={isConfirmed || isBusy}
            className="btn btn-paid"
          >
            生成场景图（1 张）
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          {[...slots, '有真实参考才填写'].map((slot) => {
            const isRefLine = slot.startsWith('有真实参考才填写');
            const key = isRefLine ? 'refLine' : slot;
            const label = isRefLine
              ? '有真实参考才填写（可留空，留空则整行删除）'
              : slot;
            return (
              <div key={key}>
                <label className="label">{label}</label>
                <textarea
                  value={values[key] || ''}
                  onChange={(e) => handleValueChange(key, e.target.value)}
                  disabled={isConfirmed || isBusy}
                  rows={2}
                  className="textarea"
                />
              </div>
            );
          })}
        </div>

        <div className="space-y-3">
          <div>
            <div className="label">实时预览</div>
            <pre className="verbatim">{preview}</pre>
          </div>
          <div className="flex items-start gap-4">
            <div className="w-40 flex-1 md:w-auto">
              <ImageCard
                project={project}
                imageId={scene.imageId}
                caption="场景图"
                aspect="2/3"
              />
            </div>
            <div className="flex shrink-0 flex-col gap-2">
              {isConfirmed ? (
                <button onClick={unconfirmScene} disabled={isBusy} className="btn">
                  撤销确认
                </button>
              ) : (
                <button onClick={confirmScene} disabled={isBusy} className="btn btn-success">
                  确认入库
                </button>
              )}
              {!isConfirmed && (
                <button onClick={deleteScene} disabled={isBusy} className="btn btn-danger">
                  删除
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}