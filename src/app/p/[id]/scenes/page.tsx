'use client';

import { useState } from 'react';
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
import type { Project, Scene } from '@/lib/types';

type ActFn = (action: { type: string; [k: string]: unknown }, busyLabel?: string) => Promise<boolean>;

export default function ScenesPage() {
  const { project, busy, act } = useProject();
  if (!project) return <div>加载中…</div>;

  const gates = clientGates(project);
  if (!gates.canScenes) {
    return (
      <div className="rounded-lg border border-neutral-200 bg-white p-4 text-neutral-500">
        🔒 需先锁定画风和全部角色
      </div>
    );
  }

  const slots = parseSceneSlots();
  const style = getStyleById(project.style.presetId);
  if (!style) {
    // canScenes gate implies style locked, so style should be present; but defensive fallback.
    return <div className="text-neutral-500">画风未锁定，请先锁定画风。</div>;
  }

  const addScene = async () => {
    await act({ type: 'addScene', name: '新场景' });
  };

  return (
    <div className="space-y-6 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">场景设定图</h1>
        <button
          onClick={addScene}
          disabled={busy !== null}
          className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
        >
          + 添加场景
        </button>
      </div>

      <div className="rounded-lg border border-neutral-200 bg-white p-4">
        <div className="mb-2 text-sm font-medium">
          场景模板（Toonflow-app assets.md 四、场景主视图（MIT））
        </div>
        <pre className="whitespace-pre-wrap rounded bg-neutral-50 p-3 text-xs">
          {TOONFLOW_SCENE_TEMPLATE}
        </pre>
        <div className="mt-2 text-xs text-neutral-500">末尾追加（经您批准、自写）：</div>
        <pre className="whitespace-pre-wrap rounded bg-neutral-50 p-3 text-xs">
          {SCENE_NO_PEOPLE_RULE}
        </pre>
      </div>

      <div className="space-y-4">
        {project.scenes.map((scene) => (
          <SceneCard
            key={scene.id}
            scene={scene}
            project={project}
            busy={busy}
            act={act}
            slots={slots}
            style={style}
          />
        ))}
        {project.scenes.length === 0 && (
          <div className="text-neutral-400">暂无场景，点击上方添加。</div>
        )}
      </div>

      <div className="text-xs text-neutral-500">
        请检查空镜里有没有误入人物（含背影、剪影、倒影）、透视是否合理、画风是否与确认图一致
      </div>
    </div>
  );
}

function SceneCard({
  scene,
  project,
  busy,
  act,
  slots,
  style,
}: {
  scene: Scene;
  project: Project;
  busy: string | null;
  act: ActFn;
  slots: string[];
  style: StylePreset;
}) {
  const [name, setName] = useState(scene.name);
  const [values, setValues] = useState<Record<string, string>>(scene.values);

  const isConfirmed = scene.confirmed;
  const isBusy = busy !== null;

  const handleNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setName(e.target.value);
  };

  const handleValueChange = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
  };

  const save = async () => {
    await act(
      { type: 'updateScene', id: scene.id, name, values },
      '保存场景中…'
    );
  };

  const generate = async () => {
    if (!window.confirm('将调用生图模型生成 1 张图，产生费用。继续？')) return;
    await act({ type: 'generateScene', id: scene.id }, '正在生成场景图…');
  };

  const confirm = async () => {
    await act({ type: 'confirmScene', id: scene.id }, '确认入库中…');
  };

  const unconfirm = async () => {
    await act({ type: 'unconfirmScene', id: scene.id }, '撤销确认中…');
  };

  const deleteScene = async () => {
    await act({ type: 'deleteScene', id: scene.id }, '删除场景中…');
  };

  const preview = buildScenePrompt(values, style);

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <input
            value={name}
            onChange={handleNameChange}
            disabled={isConfirmed || isBusy}
            className="w-full rounded border border-neutral-300 px-2 py-1 text-sm disabled:bg-neutral-100 disabled:opacity-60"
            placeholder="场景名称"
          />
          <div className="ml-2 flex shrink-0 space-x-2">
            <button
              onClick={save}
              disabled={isConfirmed || isBusy}
              className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
            >
              保存
            </button>
            <button
              onClick={generate}
              disabled={isConfirmed || isBusy}
              className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
            >
              生成场景图（1 张，2:3）
            </button>
          </div>
        </div>

        {[...slots, '有真实参考才填写'].map((slot) => {
          const isRefLine = slot.startsWith('有真实参考才填写');
          const key = isRefLine ? 'refLine' : slot;
          const label = isRefLine
            ? '有真实参考才填写（可留空，留空则整行删除）'
            : slot;

          return (
            <div key={key}>
              <label className="mb-1 block text-sm font-medium text-neutral-700">
                {label}
              </label>
              <textarea
                value={values[key] || ''}
                onChange={(e) => handleValueChange(key, e.target.value)}
                disabled={isConfirmed || isBusy}
                rows={2}
                className="w-full rounded border border-neutral-300 px-2 py-1 text-sm disabled:bg-neutral-100 disabled:opacity-60"
              />
            </div>
          );
        })}

        <div>
          <div className="mb-1 text-sm font-medium text-neutral-700">实时预览</div>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-neutral-50 p-3 text-xs">
            {preview}
          </pre>
        </div>

        <div className="flex items-start space-x-4">
          <div className="flex-1">
            <ImageCard
              project={project}
              imageId={scene.imageId}
              caption="场景图"
            />
          </div>
          <div className="flex shrink-0 flex-col space-y-2">
            {isConfirmed ? (
              <button
                onClick={unconfirm}
                disabled={isBusy}
                className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
              >
                撤销确认
              </button>
            ) : (
              <button
                onClick={confirm}
                disabled={isBusy}
                className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
              >
                确认入库
              </button>
            )}
            {!isConfirmed && (
              <button
                onClick={deleteScene}
                disabled={isBusy}
                className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-600 disabled:opacity-40"
              >
                删除
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}