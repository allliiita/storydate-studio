'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Character, Project, Sheet, Aspect } from '@/lib/types';
import { useProject } from '@/lib/client';
import { clientGates } from '@/lib/gates-client';
import { ImageCard } from '@/components/ImageCard';
import {
  parseSkeleton,
  DS_FILL_RULE,
  TURNAROUND_VIEWS,
  VIMAX_FRONT_TEMPLATE,
  VIMAX_FRONT_CHANGE_NOTE,
  getStyleById,
  type SkeletonLine,
} from '@/lib/prompts';

type ActFn = (action: { type: string; [k: string]: unknown }, busyLabel?: string) => Promise<boolean>;

function SheetCard({
  sheet,
  char,
  project,
  busy,
  act,
  styleLocked,
  skeleton,
}: {
  sheet: Sheet;
  char: Character;
  project: Project;
  busy: string | null;
  act: ActFn;
  styleLocked: boolean;
  skeleton: SkeletonLine[];
}) {
  const [title, setTitle] = useState(sheet.title);
  const [aspect, setAspect] = useState<Aspect>(sheet.aspect || '2:3');
  const [viewId, setViewId] = useState<string>(sheet.viewId || 'front');
  const [values, setValues] = useState<Record<string, string>>(sheet.values || {});

  const lockedStyle = getStyleById(project.style.presetId);
  const inputsDisabled = busy !== null || sheet.confirmed || char.locked;

  const handleSave = async () => {
    await act(
      {
        type: 'updateSheet',
        charId: char.id,
        sheetId: sheet.id,
        title,
        values,
        viewId: sheet.kind === 'turnaround' ? viewId : undefined,
        aspect,
      },
      '保存设定图…',
    );
  };

  const handleGenerate = async () => {
    if (!window.confirm('将调用生图模型生成 1 张图，产生费用。继续？')) return;
    await act({ type: 'generateSheet', charId: char.id, sheetId: sheet.id }, '正在生成设定图…');
  };

  const handleConfirm = async () => {
    await act({ type: 'confirmSheet', charId: char.id, sheetId: sheet.id }, '确认设定图…');
  };

  const handleUnconfirm = async () => {
    await act({ type: 'unconfirmSheet', charId: char.id, sheetId: sheet.id }, '撤销确认…');
  };

  const handleDelete = async () => {
    await act({ type: 'deleteSheet', charId: char.id, sheetId: sheet.id }, '删除设定图…');
  };

  return (
    <div className="mt-3 rounded border border-neutral-200 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="w-40 rounded border border-neutral-300 px-2 py-1 text-sm disabled:bg-neutral-100"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={inputsDisabled}
          placeholder="设定图标题"
        />
        <select
          className="rounded border border-neutral-300 px-2 py-1 text-sm disabled:bg-neutral-100"
          value={aspect}
          onChange={(e) => setAspect(e.target.value as Aspect)}
          disabled={inputsDisabled}
        >
          <option value="2:3">2:3</option>
          <option value="16:9">16:9</option>
        </select>
        <span className="text-xs text-neutral-500">16:9 仅建议用于横排三视图</span>
      </div>

      {sheet.kind === 'ds' ? (
        <div className="mt-2">
          <div className="text-xs font-medium text-neutral-600">drama-skills 骨架</div>
          {skeleton.map((line) => (
            <div key={line.no} className="mt-2 text-sm">
              <div className="font-medium text-neutral-700">
                {line.no}. {line.label}
              </div>
              <div className="mt-1 flex flex-wrap items-start gap-1">
                {line.segments.map((seg, idx) => {
                  if (seg.kind === 'text') {
                    return (
                      <span key={idx} className="py-1 text-neutral-500">
                        {seg.text}
                      </span>
                    );
                  }
                  if (seg.key === 'style') {
                    return (
                      <span key={idx} className="rounded bg-neutral-100 px-2 py-1 text-neutral-700">
                        {lockedStyle?.promptFragment ?? '未锁定画风'}
                      </span>
                    );
                  }
                  if (seg.key === 'l2s0') {
                    return (
                      <span key={idx} className="rounded bg-neutral-100 px-2 py-1 text-neutral-700">
                        {char.appearance}
                      </span>
                    );
                  }
                  return (
                    <textarea
                      key={idx}
                      className="w-40 rounded border border-neutral-300 px-2 py-1 text-sm disabled:bg-neutral-100"
                      rows={1}
                      placeholder={seg.hint}
                      value={values[seg.key] || ''}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [seg.key]: e.target.value }))
                      }
                      disabled={inputsDisabled}
                    />
                  );
                })}
              </div>
            </div>
          ))}
          <div className="mt-2 text-xs text-neutral-500">自动逐字填入已确认外貌</div>
          <pre className="mt-2 whitespace-pre-wrap rounded bg-neutral-50 p-2 text-xs text-neutral-600">{DS_FILL_RULE}</pre>
          <div className="mt-1 text-xs text-neutral-500">来源 drama-skills docs/character-turnaround-sheet-prompts.md（MIT）</div>
        </div>
      ) : (
        <div className="mt-2">
          <select
            className="rounded border border-neutral-300 px-2 py-1 text-sm disabled:bg-neutral-100"
            value={viewId}
            onChange={(e) => setViewId(e.target.value)}
            disabled={inputsDisabled}
          >
            {TURNAROUND_VIEWS.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
          <div className="mt-1 text-xs text-neutral-500">来源 wind-comic lib/character-studio.ts（MIT）</div>
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        <button
          className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
          onClick={handleSave}
          disabled={inputsDisabled}
        >
          保存
        </button>
        <button
          className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
          onClick={handleGenerate}
          disabled={busy !== null || !styleLocked || sheet.confirmed || char.locked}
        >
          生成设定图（1 张）
        </button>
        {!sheet.confirmed ? (
          <button
            className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
            onClick={handleConfirm}
            disabled={busy !== null || !sheet.imageId}
          >
            确认
          </button>
        ) : (
          !char.locked && (
            <button
              className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
              onClick={handleUnconfirm}
              disabled={busy !== null}
            >
              撤销确认
            </button>
          )
        )}
        <button
          className="rounded border border-neutral-300 px-3 py-1.5 text-sm text-red-600 disabled:opacity-40"
          onClick={handleDelete}
          disabled={busy !== null || char.locked}
        >
          删除
        </button>
      </div>

      <ImageCard project={project} imageId={sheet.imageId} caption={sheet.title} className="mt-2" />
    </div>
  );
}

function CharacterDetail({
  char,
  project,
  busy,
  act,
  styleLocked,
  skeleton,
}: {
  char: Character;
  project: Project;
  busy: string | null;
  act: ActFn;
  styleLocked: boolean;
  skeleton: SkeletonLine[];
}) {
  const [name, setName] = useState(char.name);
  const [appearance, setAppearance] = useState(char.appearance);

  const locked = char.locked || busy !== null;
  const appearanceLocked = char.appearanceConfirmed || char.locked || busy !== null;

  const handleSaveCharacter = async () => {
    await act({ type: 'updateCharacter', id: char.id, name, appearance }, '保存角色…');
  };

  const handleConfirmAppearance = async () => {
    await act({ type: 'confirmAppearance', id: char.id }, '确认外貌…');
  };

  const handleUnconfirmAppearance = async () => {
    if (!window.confirm('会撤销定妆照和设定图的确认')) return;
    await act({ type: 'unconfirmAppearance', id: char.id }, '修改外貌…');
  };

  const handleDeleteCharacter = async () => {
    await act({ type: 'deleteCharacter', id: char.id }, '删除角色…');
  };

  const handleGeneratePortrait = async () => {
    if (!window.confirm('将调用生图模型生成 1 张图，产生费用。继续？')) return;
    await act({ type: 'generatePortrait', id: char.id }, '正在生成定妆照…');
  };

  const handleConfirmPortrait = async () => {
    await act({ type: 'confirmPortrait', id: char.id }, '确认定妆照…');
  };

  const handleUnconfirmPortrait = async () => {
    await act({ type: 'unconfirmPortrait', id: char.id }, '撤销确认…');
  };

  const handleExtractDna = async () => {
    await act({ type: 'extractDna', id: char.id }, '提取中…');
  };

  const handleAddDs = async () => {
    await act({ type: 'addSheet', charId: char.id, kind: 'ds', title: '设定图' }, '添加设定图…');
  };

  const handleAddTurnaround = async () => {
    await act({ type: 'addSheet', charId: char.id, kind: 'turnaround', title: '单视图', viewId: 'front' }, '添加单视图…');
  };

  const handleLock = async () => {
    await act({ type: 'lockCharacter', id: char.id }, '锁定角色…');
  };

  const handleUnlock = async () => {
    if (!window.confirm('确定要解锁该角色？')) return;
    await act({ type: 'unlockCharacter', id: char.id }, '解锁角色…');
  };

  const hasConfirmedSheet = char.sheets.some((s) => s.confirmed);
  const lockDisabled = busy !== null || !char.portraitConfirmed || !hasConfirmedSheet;

  return (
    <div>
      {/* A. 角色名 + 外貌描述 */}
      <section className="rounded-lg border border-neutral-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2">
          <input
            className="w-48 rounded border border-neutral-300 px-2 py-1 text-sm disabled:bg-neutral-100"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={appearanceLocked}
            placeholder="角色名"
          />
          <button
            className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
            onClick={handleSaveCharacter}
            disabled={appearanceLocked}
          >
            保存
          </button>
          {!char.appearanceConfirmed ? (
            <button
              className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
              onClick={handleConfirmAppearance}
              disabled={busy !== null || char.locked}
            >
              确认外貌
            </button>
          ) : (
            !char.locked && (
              <button
                className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
                onClick={handleUnconfirmAppearance}
                disabled={busy !== null}
              >
                修改外貌
              </button>
            )
          )}
          {!char.locked && (
            <button
              className="rounded border border-neutral-300 px-3 py-1.5 text-sm text-red-600 disabled:opacity-40"
              onClick={handleDeleteCharacter}
              disabled={busy !== null}
            >
              删除角色
            </button>
          )}
        </div>
        <textarea
          className="mt-2 w-full rounded border border-neutral-300 px-2 py-1 text-sm disabled:bg-neutral-100"
          rows={5}
          value={appearance}
          onChange={(e) => setAppearance(e.target.value)}
          disabled={appearanceLocked}
          placeholder="外貌描述"
        />
        <div className="mt-1 text-xs text-neutral-500">这段文字会逐字放进每一张含该角色的生图提示词</div>
      </section>

      {/* B. 定妆照 */}
      {char.appearanceConfirmed && (
        <section className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
          <h3 className="text-sm font-medium">定妆照</h3>
          <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-neutral-50 p-2 text-xs text-neutral-700">
            {VIMAX_FRONT_TEMPLATE}
          </pre>
          <div className="mt-1 text-xs text-amber-700">{VIMAX_FRONT_CHANGE_NOTE}</div>
          <div className="text-xs text-neutral-500">来源 vimax agents/character_portraits_generator.py（MIT）</div>
          <button
            className="mt-2 rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
            onClick={handleGeneratePortrait}
            disabled={busy !== null || !styleLocked || char.portraitConfirmed || char.locked}
          >
            生成定妆照（1 张）
          </button>
          <ImageCard project={project} imageId={char.portraitImageId} caption="定妆照" className="mt-2" />
          {!char.portraitConfirmed ? (
            <button
              className="mt-2 rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
              onClick={handleConfirmPortrait}
              disabled={busy !== null || !char.portraitImageId}
            >
              确认定妆照
            </button>
          ) : (
            !char.locked && (
              <button
                className="mt-2 rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
                onClick={handleUnconfirmPortrait}
                disabled={busy !== null}
              >
                撤销确认
              </button>
            )
          )}
        </section>
      )}

      {/* C. 角色 DNA（可选） */}
      {char.portraitConfirmed && (
        <section className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
          <h3 className="text-sm font-medium">角色 DNA（可选）</h3>
          <button
            className="mt-2 rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
            onClick={handleExtractDna}
            disabled={busy !== null || char.locked}
          >
            用 DeepSeek 提取 8 维 DNA
          </button>
          {char.dna && (
            <>
              <pre className="mt-2 whitespace-pre-wrap rounded bg-neutral-50 p-2 text-xs text-neutral-700">
                {char.dna.block}
              </pre>
              <table className="mt-2 w-full border-collapse text-sm">
                <tbody>
                  {Object.entries(char.dna.signature).map(([k, v]) => (
                    <tr key={k} className="border-b border-neutral-100">
                      <td className="py-1 pr-2 text-neutral-500">{k}</td>
                      <td className="py-1">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={char.useDna}
              onChange={(e) => act({ type: 'setUseDna', id: char.id, value: e.target.checked }, '保存 DNA 开关…')}
              disabled={busy !== null || char.locked}
            />
            生图时附加 DNA
          </label>
          <div className="mt-1 text-xs text-neutral-500">来源 wind-comic lib/character-dna.ts（MIT）；可选，外貌描述始终逐字使用</div>
        </section>
      )}

      {/* D. 角色设定图 */}
      {char.portraitConfirmed && (
        <section className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
          <h3 className="text-sm font-medium">角色设定图</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
              onClick={handleAddDs}
              disabled={busy !== null || char.locked}
            >
              + 设定图（drama-skills 骨架）
            </button>
            <button
              className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
              onClick={handleAddTurnaround}
              disabled={busy !== null || char.locked}
            >
              + 单视图（wind-comic 四视图）
            </button>
          </div>
          {char.sheets.map((sheet) => (
            <SheetCard
              key={sheet.id}
              sheet={sheet}
              char={char}
              project={project}
              busy={busy}
              act={act}
              styleLocked={styleLocked}
              skeleton={skeleton}
            />
          ))}
        </section>
      )}

      {/* E. 锁定角色 */}
      <section className="mt-4 rounded-lg border border-neutral-200 bg-white p-4">
        {!char.locked ? (
          <>
            <button
              className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40"
              onClick={handleLock}
              disabled={lockDisabled}
            >
              确认并锁定角色
            </button>
            {lockDisabled && (
              <div className="mt-1 text-xs text-neutral-500">
                需先确认定妆照并至少确认 1 张设定图
              </div>
            )}
          </>
        ) : (
          <button
            className="rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
            onClick={handleUnlock}
            disabled={busy !== null}
          >
            解锁角色
          </button>
        )}
      </section>
    </div>
  );
}

export default function CharactersPage() {
  const { project, busy, act } = useProject();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const gates = project ? clientGates(project) : null;
  const styleLocked = !!gates?.styleLocked;
  const skeleton = useMemo(() => parseSkeleton(), []);

  useEffect(() => {
    if (!project) return;
    if (project.characters.length === 0) {
      setSelectedId(null);
    } else if (!selectedId || !project.characters.some((c) => c.id === selectedId)) {
      setSelectedId(project.characters[0].id);
    }
  }, [project, selectedId]);

  if (!project) return <div>加载中…</div>;

  const selected =
    project.characters.find((c) => c.id === selectedId) ?? project.characters[0] ?? null;

  const handleAddCharacter = async () => {
    await act({ type: 'addCharacter', name: '新角色' }, '添加角色…');
  };

  return (
    <div className="p-4">
      <div className="mb-2 text-sm text-neutral-500">全部角色锁定后才能进入 ④ 场景设定图</div>
      {!styleLocked && (
        <div className="mb-2 rounded bg-amber-50 px-3 py-1.5 text-sm text-amber-800">
          🔒 需先锁定画风
        </div>
      )}

      <div className="flex gap-4">
        <div className="w-64 shrink-0 rounded-lg border border-neutral-200 bg-white p-3">
          <div className="text-sm font-medium text-neutral-700">角色列表</div>
          <div className="mt-2 space-y-1">
            {project.characters.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`w-full rounded px-2 py-1.5 text-left ${
                  selected?.id === c.id ? 'bg-neutral-900 text-white' : 'hover:bg-neutral-100'
                }`}
              >
                <div className="font-medium">{c.name}</div>
                <div className="flex flex-wrap gap-1 text-xs">
                  {c.appearanceConfirmed && (
                    <span className="rounded bg-green-100 px-1.5 py-0.5 text-green-800">外貌已确认</span>
                  )}
                  {c.portraitConfirmed && (
                    <span className="rounded bg-blue-100 px-1.5 py-0.5 text-blue-800">定妆已确认</span>
                  )}
                  {c.locked && (
                    <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-white">已锁定</span>
                  )}
                </div>
              </button>
            ))}
          </div>
          <button
            className="mt-3 w-full rounded border border-neutral-300 px-3 py-1.5 text-sm disabled:opacity-40"
            onClick={handleAddCharacter}
            disabled={busy !== null}
          >
            + 添加角色
          </button>
        </div>

        <div className="flex-1">
          {selected ? (
            <CharacterDetail
              key={selected.id}
              char={selected}
              project={project}
              busy={busy}
              act={act}
              styleLocked={styleLocked}
              skeleton={skeleton}
            />
          ) : (
            <div className="rounded-lg border border-dashed border-neutral-300 p-6 text-center text-sm text-neutral-400">
              请添加角色
            </div>
          )}
        </div>
      </div>
    </div>
  );
}