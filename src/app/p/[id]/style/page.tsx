'use client';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useProject } from '@/lib/client';
import { clientGates } from '@/lib/gates-client';
import { ImageCard } from '@/components/ImageCard';
import { PageHeader, GateNotice } from '@/components/StepNav';
import {
  STYLE_PRESETS,
  STYLE_CATEGORIES,
  searchStyles,
  getStyleById,
  categoryLabel,
  buildStyleBiblePrompt,
  STYLE_BIBLE_REMOVED_FLAGS,
} from '@/lib/prompts';
import type { StylePreset } from '@/lib/prompts';

export default function StylePage() {
  const { project, busy, act, generate, confirm } = useProject();
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [category, setCategory] = useState<StylePreset['category'] | 'all'>('all');
  const [query, setQuery] = useState('');

  if (!project) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-8 w-48 rounded-lg" />
        <div className="skeleton h-40 rounded-2xl" />
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          <div className="skeleton h-48 rounded-xl" />
          <div className="skeleton h-48 rounded-xl" />
          <div className="skeleton h-48 rounded-xl" />
          <div className="skeleton h-48 rounded-xl" />
        </div>
      </div>
    );
  }

  const gates = clientGates(project);
  if (!gates.storyOk) {
    return (
      <>
        <PageHeader
          title="画风"
          desc="从预设库中挑选一种画风，生成确认图后锁定。"
        />
        <GateNotice id={id} show to="story">
          需先确认故事卡，才能选择画风。
        </GateNotice>
      </>
    );
  }

  const locked = project.style.locked;
  const selectedPreset = project.style.presetId ? getStyleById(project.style.presetId) : undefined;

  const filteredByCategory = STYLE_PRESETS.filter(
    (p) => category === 'all' || p.category === category
  );
  const filtered = searchStyles(query, filteredByCategory);

  const previewBase = selectedPreset
    ? buildStyleBiblePrompt({
        styleKeywords: selectedPreset.promptFragment,
        genre: project.story.genre,
        moodHint: project.story.synopsis,
      })
    : '';
  const preview = selectedPreset?.negativePrompt
    ? `${previewBase} Negative: ${selectedPreset.negativePrompt}.`
    : previewBase;

  const handleGenerate = async () => {
    if (!selectedPreset || locked || busy) return;
    await generate(
      { type: 'generateLookdev' },
      '正在生成画风确认图…',
      '画风确认图'
    );
  };

  const handleLock = async () => {
    if (!selectedPreset || !project.style.lookdevImageId || locked || busy) return;
    const ok = await confirm({
      title: '锁定画风？',
      body: '锁定后下游将依据此画风生成。',
      okText: '确认并锁定',
    });
    if (!ok) return;
    await act({ type: 'lockStyle' }, '正在锁定画风…');
  };

  const handleUnlock = async () => {
    if (busy) return;
    await act({ type: 'unlockStyle' }, '正在解锁画风…');
  };

  const handleSelect = async (presetId: string) => {
    if (locked || busy) return;
    await act({ type: 'selectStyle', presetId }, '正在选择画风…');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="画风"
        desc="先挑选画风，生成一张确认图后锁定，下游镜头将统一沿用此画风。"
        right={
          <div className="flex flex-wrap items-center gap-2">
            {locked ? (
              <span className="badge badge-dark">已锁定</span>
            ) : (
              <span className="badge badge-warn">待锁定</span>
            )}
            {selectedPreset && (
              <span className="badge badge-accent">{selectedPreset.name}</span>
            )}
          </div>
        }
      />

      <div className="flex flex-col gap-6 lg:flex-row">
        <section className="flex-1 space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={`chip ${category === 'all' ? 'chip-on' : ''}`}
              disabled={locked || !!busy}
              onClick={() => setCategory('all')}
            >
              全部
            </button>
            {STYLE_CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`chip ${category === c.id ? 'chip-on' : ''}`}
                disabled={locked || !!busy}
                onClick={() => setCategory(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索画风…"
            className="input"
            disabled={locked || !!busy}
          />

          <p className="hint">
            共 {STYLE_PRESETS.length} 个画风（已隐藏含工作室/个人/作品名的 54 个）
          </p>

          <div
            className={`grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 ${
              locked ? 'pointer-events-none opacity-60' : ''
            }`}
          >
            {filtered.map((p) => {
              const isSelected = project.style.presetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={locked || !!busy}
                  onClick={() => {
                    void handleSelect(p.id);
                  }}
                  className={`rounded-xl border p-3 text-left transition disabled:pointer-events-none disabled:opacity-50 ${
                    isSelected
                      ? 'border-accent/60 bg-accent-soft/40 ring-2 ring-accent'
                      : 'border-line bg-card hover:border-[#d8cfcc] hover:bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-semibold text-ink">{p.name}</div>
                    <span className="badge badge-accent shrink-0">
                      {categoryLabel(p.category)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-sub">{p.nameEn}</div>
                  <p className="mt-2 line-clamp-3 break-words text-xs leading-5 text-sub">
                    {p.promptFragment}
                  </p>
                  {p.negativePrompt && (
                    <p className="mt-1.5 line-clamp-1 text-xs text-faint">
                      负向：{p.negativePrompt}
                    </p>
                  )}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="col-span-full text-sm text-faint">未找到匹配画风</div>
            )}
          </div>
        </section>

        <aside className="w-full shrink-0 space-y-4 lg:w-96">
          <div className="card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="card-title">画风确认图</h2>
              {locked ? (
                <span className="badge badge-dark">已锁定</span>
              ) : project.style.lookdevImageId ? (
                <span className="badge badge-warn">待锁定</span>
              ) : null}
            </div>

            {selectedPreset ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">当前画风：{selectedPreset.name}</span>
                  <span className="text-xs text-sub">{selectedPreset.nameEn}</span>
                  <span className="badge badge-accent">
                    {categoryLabel(selectedPreset.category)}
                  </span>
                </div>

                <details className="rounded-lg border border-line bg-[#faf7f5] p-2">
                  <summary className="cursor-pointer text-xs font-medium text-sub">
                    查看画风提示词原文
                  </summary>
                  <pre className="verbatim mt-2">{preview}</pre>
                  <p className="source mt-2">
                    来源：wind-comic lib/style-bible.ts（MIT）。经您批准删除了末尾 Midjourney 参数：
                    {STYLE_BIBLE_REMOVED_FLAGS}；画幅 2:3 通过接口参数设置。
                  </p>
                </details>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    className="btn btn-paid"
                    disabled={!selectedPreset || locked || !!busy}
                    onClick={() => {
                      void handleGenerate();
                    }}
                  >
                    生成画风确认图（1 张）
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!selectedPreset || !project.style.lookdevImageId || locked || !!busy}
                    onClick={() => {
                      void handleLock();
                    }}
                  >
                    确认并锁定画风
                  </button>
                  {locked && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={!!busy}
                      onClick={() => {
                        void handleUnlock();
                      }}
                    >
                      解锁画风
                    </button>
                  )}
                </div>

                <div className="mx-auto w-full max-w-xs">
                  <ImageCard
                    project={project}
                    imageId={project.style.lookdevImageId}
                    caption="画风确认图"
                    aspect="2/3"
                  />
                </div>
              </>
            ) : (
              <div className="flex items-center gap-2 text-sm text-faint">
                <span className="badge">未选择</span> 从左侧挑选一个画风
              </div>
            )}
          </div>

          {project.style.history.length > 0 && (
            <div className="card space-y-3">
              <h3 className="card-title">历史锁定记录</h3>
              <ul className="space-y-3">
                {project.style.history.map((h, i) => {
                  const hStyle = getStyleById(h.presetId);
                  return (
                    <li key={i} className="flex items-start gap-3">
                      <div className="w-20 shrink-0">
                        <ImageCard
                          project={project}
                          imageId={h.lookdevImageId}
                          className="w-20"
                          aspect="2/3"
                        />
                      </div>
                      <div className="min-w-0 text-xs">
                        <div className="font-medium text-ink">
                          {hStyle?.name ?? h.presetId}
                        </div>
                        <div className="text-sub">
                          锁定：{new Date(h.lockedAt).toLocaleString('zh-CN')}
                        </div>
                        <div className="text-sub">
                          {h.unlockedAt
                            ? `解锁：${new Date(h.unlockedAt).toLocaleString('zh-CN')}`
                            : '未解锁'}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}