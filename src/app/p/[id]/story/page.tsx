'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useProject } from '@/lib/client';
import { GENRES } from '@/lib/prompts';

const IMAGE_MODELS = [
  { id: 'google/gemini-3.1-flash-image', label: 'Nano Banana 2（默认，约 $0.067/张）' },
  { id: 'google/gemini-3-pro-image', label: 'Nano Banana Pro（约 $0.134/张）' },
  { id: 'bytedance/seedream-5.5', label: 'Seedream 5.5（约 $0.035/张）' },
];

const SELF_CHECK_ITEMS = [
  '目标用户：深夜刷手机的女性用户',
  '标题一眼看懂',
  '简介一眼看懂',
  '没有复杂剧情',
  '没有需要猜测的双关语',
];

export default function StoryPage() {
  const { project, busy, act, error } = useProject();
  const [draft, setDraft] = useState({
    title: '',
    synopsis: '',
    setting: '',
    genre: '',
    script: '',
  });
  const [dirty, setDirty] = useState(false);
  const [checklist, setChecklist] = useState<boolean[]>(Array(SELF_CHECK_ITEMS.length).fill(false));

  useEffect(() => {
    if (project && !dirty) {
      setDraft({
        title: project.story.title,
        synopsis: project.story.synopsis,
        setting: project.story.setting,
        genre: project.story.genre,
        script: project.story.script,
      });
    }
  }, [project, dirty]);

  if (!project) {
    return <div>加载中…</div>;
  }

  const handleSave = async () => {
    const ok = await act({ type: 'updateStory', story: draft }, '保存故事卡…');
    if (ok) setDirty(false);
  };

  const handleConfirm = async () => {
    if (dirty) {
      const ok = await act({ type: 'updateStory', story: draft }, '保存故事卡…');
      if (!ok) return;
      setDirty(false);
    }
    await act({ type: 'confirmStory' }, '确认故事卡…');
  };

  const handleUnconfirm = async () => {
    await act({ type: 'unconfirmStory' }, '修改故事卡…');
  };

  const handleModelChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    await act({ type: 'setImageModel', modelId: e.target.value }, '切换生图模型…');
  };

  const updateDraft = (field: keyof typeof draft, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setDirty(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">故事卡</h1>
        {project.story.confirmed && (
          <span className="rounded bg-green-100 px-2 py-1 text-sm text-green-800">已确认</span>
        )}
      </div>

      {error && <div className="rounded bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* 左侧：表单 */}
        <div className="space-y-4 lg:col-span-2">
          <section className="space-y-3 rounded-lg border border-neutral-200 bg-white p-4">
            <div>
              <label className="text-sm font-medium">标题</label>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => updateDraft('title', e.target.value)}
                disabled={busy !== null || project.story.confirmed}
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm disabled:bg-neutral-100"
              />
              <div className="mt-1 text-xs text-neutral-500">标题长度：{draft.title.length}</div>
            </div>
            <div>
              <label className="text-sm font-medium">简介</label>
              <textarea
                rows={3}
                value={draft.synopsis}
                onChange={(e) => updateDraft('synopsis', e.target.value)}
                disabled={busy !== null || project.story.confirmed}
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm disabled:bg-neutral-100"
              />
            </div>
            <div>
              <label className="text-sm font-medium">基础设定</label>
              <textarea
                rows={4}
                value={draft.setting}
                onChange={(e) => updateDraft('setting', e.target.value)}
                disabled={busy !== null || project.story.confirmed}
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm disabled:bg-neutral-100"
              />
            </div>
            <div>
              <label className="text-sm font-medium">题材</label>
              <select
                value={draft.genre}
                onChange={(e) => updateDraft('genre', e.target.value)}
                disabled={busy !== null || project.story.confirmed}
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm disabled:bg-neutral-100"
              >
                {GENRES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-sm font-medium">剧情文本</label>
              <textarea
                rows={12}
                value={draft.script}
                onChange={(e) => updateDraft('script', e.target.value)}
                disabled={busy !== null || project.story.confirmed}
                className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm disabled:bg-neutral-100"
              />
              <div className="mt-1 text-xs text-neutral-500">粘贴本节互动剧情，⑤分镜会用它生成分镜草稿</div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleSave}
                disabled={busy !== null || project.story.confirmed}
                className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
              >
                保存
              </button>
              {!project.story.confirmed ? (
                <button
                  onClick={handleConfirm}
                  disabled={busy !== null}
                  className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
                >
                  确认故事卡
                </button>
              ) : (
                <button
                  onClick={handleUnconfirm}
                  disabled={busy !== null}
                  className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
                >
                  修改故事卡
                </button>
              )}
            </div>
          </section>

          <section className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-2 text-lg font-semibold">生图模型</h2>
            <select
              value={project.imageModel}
              onChange={handleModelChange}
              disabled={busy !== null}
              className="w-full rounded border border-neutral-300 px-3 py-2 text-sm disabled:bg-neutral-100"
            >
              {IMAGE_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-neutral-500">选择用于后续所有生图的模型，可随时切换。</p>
          </section>

          {project.story.confirmed && (
            <div className="mt-4">
              <Link
                href={`/p/${project.id}/style`}
                className="inline-block rounded bg-neutral-900 px-3 py-1.5 text-sm text-white"
              >
                下一步：画风确认 →
              </Link>
            </div>
          )}
        </div>

        {/* 右侧：自查清单 */}
        <aside className="space-y-4">
          <section className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-3 text-lg font-semibold">自查清单</h2>
            <ul className="space-y-2">
              {SELF_CHECK_ITEMS.map((label, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    checked={checklist[idx]}
                    onChange={() =>
                      setChecklist((prev) => prev.map((v, i) => (i === idx ? !v : v)))
                    }
                    className="mt-1"
                  />
                  <span className="text-sm">{label}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}