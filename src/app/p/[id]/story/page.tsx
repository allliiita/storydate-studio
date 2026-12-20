'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useProject } from '@/lib/client';
import { PageHeader } from '@/components/StepNav';
import { GENRES } from '@/lib/prompts';
import { IMAGE_MODEL_LIST } from '@/lib/model-labels';

const SELF_CHECK_ITEMS = [
  '目标用户：深夜刷手机的女性用户',
  '标题一眼看懂',
  '简介一眼看懂',
  '没有复杂剧情',
  '没有需要猜测的双关语',
];

export default function StoryPage() {
  const { id } = useParams<{ id: string }>();
  const { project, busy, act, toast } = useProject();
  const [draft, setDraft] = useState({
    title: '',
    synopsis: '',
    setting: '',
    genre: '',
    script: '',
    lookMood: '',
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
        lookMood: project.story.lookMood ?? '',
      });
    }
  }, [project, dirty]);

  if (!project) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-10 w-48 rounded-xl" />
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="skeleton h-40 rounded-2xl" />
            <div className="skeleton h-24 rounded-2xl" />
          </div>
          <div className="space-y-4">
            <div className="skeleton h-40 rounded-2xl" />
            <div className="skeleton h-24 rounded-2xl" />
          </div>
        </div>
      </div>
    );
  }

  const isConfirmed = project.story.confirmed;

  const updateDraft = (field: keyof typeof draft, value: string) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setDirty(true);
  };

  const handleSave = async () => {
    const ok = await act({ type: 'updateStory', story: draft }, '保存故事卡…');
    if (ok) {
      setDirty(false);
      toast('已保存');
    }
  };

  const handleConfirm = async () => {
    if (dirty) {
      const ok = await act({ type: 'updateStory', story: draft }, '保存故事卡…');
      if (!ok) return;
      setDirty(false);
    }
    const ok = await act({ type: 'confirmStory' }, '确认故事卡…');
    if (ok) toast('故事卡已确认');
  };

  const handleUnconfirm = async () => {
    await act({ type: 'unconfirmStory' }, '修改故事卡…');
  };

  const handleModelChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    await act({ type: 'setImageModel', modelId: e.target.value }, '切换生图模型…');
  };

  return (
    <div>
      <PageHeader
        title="故事卡"
        desc="写清楚标题、简介和基础设定；后续的画风、角色与分镜都会围绕这个方向推进。"
        right={
          isConfirmed ? (
            <>
              <span className="badge badge-ok">已确认</span>
              <Link href={`/p/${id}/style`} className="btn btn-primary btn-sm">
                下一步：画风确认 →
              </Link>
            </>
          ) : (
            <span className="badge badge-warn">待确认</span>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* 左侧：故事信息表单 */}
        <form
          className="card space-y-5 lg:col-span-2"
          onSubmit={(e) => {
            e.preventDefault();
          }}
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="card-title">故事信息</h2>
              <p className="card-sub">建议先用一句话想清楚：谁、在什么处境、要做什么。</p>
            </div>
            {dirty && <span className="badge badge-warn">未保存</span>}
          </div>

          <div>
            <label className="label" htmlFor="story-title">标题</label>
            <input
              id="story-title"
              className="input"
              type="text"
              value={draft.title}
              onChange={(e) => updateDraft('title', e.target.value)}
              disabled={!!busy || isConfirmed}
              placeholder="例如：重生后我成了豪门对照组"
            />
            <div className="hint mt-1">标题长度：{draft.title.length}</div>
          </div>

          <div>
            <label className="label" htmlFor="story-synopsis">简介</label>
            <textarea
              id="story-synopsis"
              className="textarea"
              rows={3}
              value={draft.synopsis}
              onChange={(e) => updateDraft('synopsis', e.target.value)}
              disabled={!!busy || isConfirmed}
              placeholder="用一两句话让读者知道这个故事的钩子"
            />
          </div>

          <div>
            <label className="label" htmlFor="story-setting">基础设定</label>
            <textarea
              id="story-setting"
              className="textarea"
              rows={4}
              value={draft.setting}
              onChange={(e) => updateDraft('setting', e.target.value)}
              disabled={!!busy || isConfirmed}
              placeholder="时代、地点、身份、金手指、核心矛盾…"
            />
          </div>

          <div>
            <label className="label" htmlFor="story-lookmood">画风图氛围（选填）</label>
            <textarea
              id="story-lookmood"
              className="textarea min-h-0"
              rows={2}
              value={draft.lookMood}
              onChange={(e) => updateDraft('lookMood', e.target.value)}
              disabled={!!busy || isConfirmed}
              placeholder="只用于 ② 画风确认图，描述画面氛围，建议写英文，不要写对白。留空则用简介。例如：saffron pilaf steam inside a Mongol felt tent at night"
            />
            <p className="hint mt-1">简介里如果有带引号的对白，模型可能会把字写进画风图里，这时在这里另写一句氛围描述。</p>
          </div>

          <div>
            <label className="label" htmlFor="story-genre">题材</label>
            <select
              id="story-genre"
              className="select"
              value={draft.genre}
              onChange={(e) => updateDraft('genre', e.target.value)}
              disabled={!!busy || isConfirmed}
            >
              {GENRES.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="story-script">剧情文本</label>
            <textarea
              id="story-script"
              className="textarea"
              rows={12}
              value={draft.script}
              onChange={(e) => updateDraft('script', e.target.value)}
              disabled={!!busy || isConfirmed}
              placeholder="粘贴本节互动剧情，⑤分镜会用它生成分镜草稿"
            />
            <div className="hint mt-1">粘贴本节互动剧情，⑤分镜会用它生成分镜草稿</div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
            <button type="button" className="btn" onClick={handleSave} disabled={!!busy || isConfirmed}>
              保存
            </button>
            {!isConfirmed ? (
              <button type="button" className="btn btn-primary btn-lg" onClick={handleConfirm} disabled={!!busy}>
                确认故事卡
              </button>
            ) : (
              <button type="button" className="btn btn-ghost" onClick={handleUnconfirm} disabled={!!busy}>
                修改故事卡
              </button>
            )}
          </div>
        </form>

        {/* 右侧：自查清单 + 模型选择 */}
        <aside className="space-y-4 lg:sticky lg:top-24 self-start">
          <section className="card">
            <h2 className="card-title">确认前自查</h2>
            <p className="card-sub">逐项打勾，确认前别忘了。</p>
            <ul className="mt-3 space-y-2">
              {SELF_CHECK_ITEMS.map((label, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <input
                    id={`check-${idx}`}
                    type="checkbox"
                    className="mt-0.5 size-4"
                    checked={checklist[idx]}
                    onChange={() =>
                      setChecklist((prev) => prev.map((v, i) => (i === idx ? !v : v)))
                    }
                  />
                  <label htmlFor={`check-${idx}`} className="text-sm">{label}</label>
                </li>
              ))}
            </ul>
          </section>

          <section className="card">
            <h2 className="card-title">生图模型</h2>
            <p className="card-sub">选择用于后续所有生图的模型，可随时切换。</p>
            <div className="mt-3">
              <label className="label" htmlFor="image-model">当前模型</label>
              <select
                id="image-model"
                className="select"
                value={project.imageModel}
                onChange={handleModelChange}
                disabled={!!busy}
              >
                {IMAGE_MODEL_LIST.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}（{m.note}，约 ${m.estUsd.toFixed(3)}/张）
                  </option>
                ))}
              </select>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}