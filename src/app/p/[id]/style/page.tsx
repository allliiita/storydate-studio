'use client';
import { useState } from 'react';
import { useProject } from '@/lib/client';
import { clientGates } from '@/lib/gates-client';
import { ImageCard } from '@/components/ImageCard';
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
  const { project, busy, act } = useProject();
  const [category, setCategory] = useState<StylePreset['category'] | 'all'>('all');
  const [query, setQuery] = useState('');

  if (!project) return <div>加载中…</div>;

  const gates = clientGates(project);
  if (!gates.storyOk) {
    return <div className="rounded-lg border border-neutral-200 bg-white p-4 text-sm">🔒 需先确认故事卡</div>;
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
    if (!window.confirm('将调用生图模型生成 1 张图，产生费用。继续？')) return;
    await act({ type: 'generateLookdev' }, '正在生成画风确认图…');
  };

  const handleLock = async () => {
    if (!selectedPreset || !project.style.lookdevImageId || locked || busy) return;
    if (!window.confirm('确认并锁定画风？锁定后下游将依据此画风生成。')) return;
    await act({ type: 'lockStyle' }, '正在锁定画风…');
  };

  const handleUnlock = async () => {
    if (busy) return;
    if (!window.confirm('解锁后下游所有生成按钮会被禁用，直到重新锁定。已生成的图会保留。确定解锁？')) return;
    await act({ type: 'unlockStyle' }, '正在解锁画风…');
  };

  const handleSelect = async (presetId: string) => {
    if (locked || busy) return;
    await act({ type: 'selectStyle', presetId }, '正在选择画风…');
  };

  return (
    <div className="space-y-6">
      {/* 状态栏 */}
      {locked ? (
        <div className="flex items-center justify-between rounded-lg border border-green-300 bg-green-50 p-4">
          <div className="text-sm font-medium text-green-800">
            画风已锁定：{selectedPreset?.name}（{selectedPreset?.nameEn}）
          </div>
          <button
            className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700 disabled:opacity-40"
            disabled={busy !== null}
            onClick={() => { void handleUnlock(); }}
          >
            解锁画风
          </button>
        </div>
      ) : (
        <div className="rounded-lg border border-neutral-200 bg-white p-4 text-sm text-neutral-500">
          画风未锁定，请从下方选择画风并生成确认图后锁定。
        </div>
      )}

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* 左侧：画风图库 */}
        <section className="flex-1 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button
              className={`rounded px-3 py-1.5 text-sm ${category === 'all' ? 'bg-neutral-900 text-white' : 'border border-neutral-300'} disabled:opacity-40`}
              disabled={locked || busy !== null}
              onClick={() => setCategory('all')}
            >
              全部
            </button>
            {STYLE_CATEGORIES.map((c) => (
              <button
                key={c.id}
                className={`rounded px-3 py-1.5 text-sm ${category === c.id ? 'bg-neutral-900 text-white' : 'border border-neutral-300'} disabled:opacity-40`}
                disabled={locked || busy !== null}
                onClick={() => setCategory(c.id)}
              >
                {c.label}
              </button>
            ))}
          </div>

          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索画风…"
            className="w-full rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
            disabled={locked || busy !== null}
          />

          <div className="text-xs text-neutral-500">
            共 {STYLE_PRESETS.length} 个画风（已隐藏含工作室/个人/作品名的 54 个）
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {filtered.map((p) => {
              const isSelected = project.style.presetId === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={locked || busy !== null}
                  onClick={() => { void handleSelect(p.id); }}
                  className={`rounded-lg border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                    isSelected
                      ? 'border-neutral-900 ring-2 ring-neutral-900'
                      : 'border-neutral-200 hover:border-neutral-300'
                  }`}
                >
                  <div className="text-sm font-semibold">{p.name}</div>
                  <div className="text-xs text-neutral-500">
                    {p.nameEn} · {categoryLabel(p.category)}
                  </div>
                  <div className="mt-2 break-words text-xs text-neutral-500">{p.promptFragment}</div>
                  {p.negativePrompt && (
                    <div className="mt-1 text-xs text-neutral-400">负向：{p.negativePrompt}</div>
                  )}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="col-span-full text-sm text-neutral-400">未找到匹配画风</div>
            )}
          </div>
        </section>

        {/* 右侧：画风确认图 */}
        <aside className="w-full shrink-0 space-y-4 lg:w-96">
          <div className="rounded-lg border border-neutral-200 bg-white p-4">
            <h2 className="mb-2 text-sm font-semibold">画风确认图</h2>
            {selectedPreset ? (
              <>
                <div className="mb-2 text-sm">
                  当前画风：{selectedPreset.name}（{selectedPreset.nameEn}）
                </div>
                <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-neutral-50 p-2 text-xs">
                  {preview}
                </pre>
                <div className="mt-2 text-xs text-neutral-500">
                  来源：wind-comic lib/style-bible.ts（MIT）。经您批准删除了末尾 Midjourney 参数：
                  {STYLE_BIBLE_REMOVED_FLAGS}；画幅 2:3 通过接口参数设置。
                </div>
                <div className="mt-3 flex flex-col gap-2">
                  <button
                    className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
                    disabled={!selectedPreset || locked || busy !== null}
                    onClick={() => { void handleGenerate(); }}
                  >
                    生成画风确认图（1 张）
                  </button>
                  <button
                    className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
                    disabled={!selectedPreset || !project.style.lookdevImageId || locked || busy !== null}
                    onClick={() => { void handleLock(); }}
                  >
                    确认并锁定画风
                  </button>
                </div>
                <div className="mt-3">
                  <ImageCard
                    project={project}
                    imageId={project.style.lookdevImageId}
                    caption="画风确认图"
                  />
                </div>
              </>
            ) : (
              <div className="text-sm text-neutral-400">未选择画风</div>
            )}
          </div>

          {project.style.history.length > 0 && (
            <div className="rounded-lg border border-neutral-200 bg-white p-4">
              <h3 className="mb-2 text-sm font-semibold">历史锁定记录</h3>
              <ul className="space-y-3">
                {project.style.history.map((h, i) => {
                  const hStyle = getStyleById(h.presetId);
                  return (
                    <li key={i} className="flex gap-3">
                      <ImageCard
                        project={project}
                        imageId={h.lookdevImageId}
                        className="w-[120px]"
                      />
                      <div className="text-xs">
                        <div className="font-medium">{hStyle?.name ?? h.presetId}</div>
                        <div className="text-neutral-500">
                          锁定：{new Date(h.lockedAt).toLocaleString('zh-CN')}
                        </div>
                        <div className="text-neutral-500">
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