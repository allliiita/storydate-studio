'use client';

import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Character, Project, Sheet, Aspect } from '@/lib/types';
import { useProject } from '@/lib/client';
import { clientGates } from '@/lib/gates-client';
import { ImageCard } from '@/components/ImageCard';
import { PageHeader, GateNotice } from '@/components/StepNav';
import {
  parseSkeleton,
  DS_FILL_RULE,
  TURNAROUND_VIEWS,
  VIMAX_FRONT_TEMPLATE,
  VIMAX_FRONT_CHANGE_NOTE,
  getStyleById,
  type SkeletonLine,
} from '@/lib/prompts';
import { useParams } from 'next/navigation';

type ActFn = (action: { type: string; [k: string]: unknown }, busyLabel?: string) => Promise<boolean>;
type GenerateFn = (action: { type: string; [k: string]: unknown }, busyLabel?: string, what?: string) => Promise<boolean>;
type ConfirmFn = (opts: { title: string; body?: ReactNode; okText?: string; cancelText?: string; tone?: 'paid' | 'danger' | 'normal' }) => Promise<boolean>;
type ToastFn = (text: string, kind?: 'ok' | 'error' | 'info') => void;

function StepBadge({ step, done }: { step: number; done: boolean }) {
  return (
    <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${done ? 'bg-[#16a34a] text-white' : 'bg-accent-soft text-accent-ink'}`}>
      {done ? '✓' : step}
    </span>
  );
}

function SheetCard({
  sheet,
  char,
  project,
  busy,
  act,
  generate,
  confirm,
  toast,
  styleLocked,
  skeleton,
}: {
  sheet: Sheet;
  char: Character;
  project: Project;
  busy: string | null;
  act: ActFn;
  generate: GenerateFn;
  confirm: ConfirmFn;
  toast: ToastFn;
  styleLocked: boolean;
  skeleton: SkeletonLine[];
}) {
  const [title, setTitle] = useState(sheet.title);
  const [aspect, setAspect] = useState<Aspect>(sheet.aspect || '2:3');
  const [viewId, setViewId] = useState<string>(sheet.viewId || 'front');
  const [values, setValues] = useState<Record<string, string>>(sheet.values || {});

  const lockedStyle = getStyleById(project.style.presetId);
  const inputsDisabled = busy !== null || sheet.confirmed || char.locked;

  const dirty =
    title !== sheet.title ||
    aspect !== (sheet.aspect || '2:3') ||
    viewId !== (sheet.viewId || 'front') ||
    JSON.stringify(values) !== JSON.stringify(sheet.values || {});

  const handleSave = async () => {
    const ok = await act(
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
    if (ok) toast('已保存');
  };

  const handleGenerate = async () => {
    await generate({ type: 'generateSheet', charId: char.id, sheetId: sheet.id }, '正在生成设定图…', '设定图');
  };

  const handleConfirm = async () => {
    await act({ type: 'confirmSheet', charId: char.id, sheetId: sheet.id }, '确认设定图…');
  };

  const handleUnconfirm = async () => {
    await act({ type: 'unconfirmSheet', charId: char.id, sheetId: sheet.id }, '撤销确认…');
  };

  const handleDelete = async () => {
    const ok = await confirm({
      title: '删除设定图？',
      body: `将删除「${sheet.title}」，且已生成的图片也会一并删除。`,
      okText: '删除',
      tone: 'danger',
    });
    if (!ok) return;
    await act({ type: 'deleteSheet', charId: char.id, sheetId: sheet.id }, '删除设定图…');
  };

  const formFields = (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <input
          className="input w-40"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={inputsDisabled}
          placeholder="设定图标题"
        />
        <select
          className="select w-28"
          value={aspect}
          onChange={(e) => setAspect(e.target.value as Aspect)}
          disabled={inputsDisabled}
        >
          <option value="2:3">2:3</option>
          <option value="16:9">16:9</option>
        </select>
        <span className="hint">16:9 仅建议用于横排三视图</span>
      </div>

      {sheet.kind === 'ds' ? (
        <div>
          <div className="label">drama-skills 骨架</div>
          {skeleton.map((line) => (
            <div key={line.no} className="mt-2 text-sm">
              <div className="font-medium text-ink">
                {line.no}. {line.label}
              </div>
              <div className="mt-1 flex flex-wrap items-start gap-1">
                {line.segments.map((seg, idx) => {
                  if (seg.kind === 'text') {
                    return (
                      <span key={idx} className="py-1 text-sub">
                        {seg.text}
                      </span>
                    );
                  }
                  if (seg.key === 'style') {
                    return (
                      <span key={idx} className="badge">
                        {lockedStyle?.promptFragment ?? '未锁定画风'}
                      </span>
                    );
                  }
                  if (seg.key === 'l2s0') {
                    return (
                      <span key={idx} className="badge max-w-48 truncate">
                        {char.appearance}
                      </span>
                    );
                  }
                  return (
                    <textarea
                      key={idx}
                      className="textarea w-40"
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
          <div className="hint mt-2">自动逐字填入已确认外貌</div>
          <pre className="verbatim mt-2">{DS_FILL_RULE}</pre>
          <div className="source mt-1">来源 drama-skills docs/character-turnaround-sheet-prompts.md（MIT）</div>
        </div>
      ) : (
        <div>
          <select
            className="select w-40"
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
          <div className="source mt-1">来源 wind-comic lib/character-studio.ts（MIT）</div>
        </div>
      )}

      <button className="btn" onClick={handleSave} disabled={inputsDisabled}>
        保存
      </button>
    </>
  );

  return (
    <div className="rounded-xl border border-line bg-white p-4">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium">{sheet.title}</span>
        {sheet.confirmed ? (
          <span className="badge badge-ok">已确认</span>
        ) : dirty ? (
          <span className="badge badge-warn">未保存</span>
        ) : null}
      </div>
      <ImageCard project={project} imageId={sheet.imageId} caption={sheet.title} className="mt-3 w-56 max-w-full" />
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          className="btn btn-paid"
          onClick={handleGenerate}
          disabled={busy !== null || !styleLocked || sheet.confirmed || char.locked}
        >
          生成设定图（1 张）
        </button>
        {!sheet.confirmed ? (
          <button
            className="btn btn-primary"
            onClick={handleConfirm}
            disabled={busy !== null || !sheet.imageId}
          >
            确认
          </button>
        ) : (
          !char.locked && (
            <button
              className="btn btn-ghost"
              onClick={handleUnconfirm}
              disabled={busy !== null}
            >
              撤销确认
            </button>
          )
        )}
        <button
          className="btn btn-danger"
          onClick={handleDelete}
          disabled={busy !== null || char.locked}
        >
          删除
        </button>
      </div>
      {sheet.confirmed ? (
        <details className="mt-2">
          <summary className="cursor-pointer text-xs text-sub">查看设定图表单（已确认）</summary>
          <div className="mt-2 space-y-2">{formFields}</div>
        </details>
      ) : (
        <div className="mt-2 space-y-2">{formFields}</div>
      )}
    </div>
  );
}

function CharacterDetail({
  char,
  project,
  busy,
  act,
  generate,
  confirm,
  toast,
  styleLocked,
  skeleton,
}: {
  char: Character;
  project: Project;
  busy: string | null;
  act: ActFn;
  generate: GenerateFn;
  confirm: ConfirmFn;
  toast: ToastFn;
  styleLocked: boolean;
  skeleton: SkeletonLine[];
}) {
  const [name, setName] = useState(char.name);
  const [appearance, setAppearance] = useState(char.appearance);

  const locked = char.locked || busy !== null;
  const appearanceLocked = char.appearanceConfirmed || char.locked || busy !== null;
  const dirty = name !== char.name || appearance !== char.appearance;

  const handleSaveCharacter = async () => {
    const ok = await act({ type: 'updateCharacter', id: char.id, name, appearance }, '保存角色…');
    if (ok) toast('已保存');
  };

  const handleConfirmAppearance = async () => {
    await act({ type: 'confirmAppearance', id: char.id }, '确认外貌…');
  };

  const handleUnconfirmAppearance = async () => {
    await act({ type: 'unconfirmAppearance', id: char.id }, '修改外貌…');
  };

  const handleDeleteCharacter = async () => {
    const ok = await confirm({
      title: '删除角色？',
      body: `将删除「${char.name}」及所有定妆照、设定图，无法恢复。`,
      okText: '删除',
      tone: 'danger',
    });
    if (!ok) return;
    await act({ type: 'deleteCharacter', id: char.id }, '删除角色…');
  };

  const handleGeneratePortrait = async () => {
    await generate({ type: 'generatePortrait', id: char.id }, '正在生成定妆照…', '定妆照');
  };

  const handleConfirmPortrait = async () => {
    await act({ type: 'confirmPortrait', id: char.id }, '确认定妆照…');
  };

  const handleUnconfirmPortrait = async () => {
    await act({ type: 'unconfirmPortrait', id: char.id }, '撤销确认…');
  };

  const handleExtractDna = async () => {
    const ok = await confirm({
      title: '提取角色 DNA？',
      body: '将调用 DeepSeek 提取 8 维 DNA，预计少量费用。',
      okText: '提取',
    });
    if (!ok) return;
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
    await act({ type: 'unlockCharacter', id: char.id }, '解锁角色…');
  };

  const hasConfirmedSheet = char.sheets.some((s) => s.confirmed);
  const lockDisabled = busy !== null || !char.portraitConfirmed || !hasConfirmedSheet;

  return (
    <div className="space-y-4">
      {/* 1. 外貌文字 */}
      <section className="card">
        <div className="flex items-center gap-2">
          <StepBadge step={1} done={char.appearanceConfirmed} />
          <h2 className="card-title">外貌文字</h2>
          {char.appearanceConfirmed && <span className="badge badge-ok">已确认</span>}
        </div>
        <p className="card-sub">这段文字会逐字放进每一张含该角色的生图提示词。</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <input
            className="input w-48"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={appearanceLocked}
            placeholder="角色名"
          />
          <button className="btn" onClick={handleSaveCharacter} disabled={appearanceLocked}>
            保存
          </button>
          {dirty && <span className="badge badge-warn">未保存</span>}
          {!char.appearanceConfirmed ? (
            <button
              className="btn btn-primary"
              onClick={handleConfirmAppearance}
              disabled={busy !== null || char.locked}
            >
              确认外貌
            </button>
          ) : (
            !char.locked && (
              <button
                className="btn btn-ghost"
                onClick={handleUnconfirmAppearance}
                disabled={busy !== null}
              >
                修改外貌
              </button>
            )
          )}
          {!char.locked && (
            <button
              className="btn btn-danger"
              onClick={handleDeleteCharacter}
              disabled={busy !== null}
            >
              删除角色
            </button>
          )}
        </div>
        <textarea
          className="textarea mt-3"
          rows={5}
          value={appearance}
          onChange={(e) => setAppearance(e.target.value)}
          disabled={appearanceLocked}
          placeholder="外貌描述"
        />
      </section>

      {/* 2. 定妆照 */}
      {char.appearanceConfirmed && (
        <section className="card">
          <div className="flex items-center gap-2">
            <StepBadge step={2} done={char.portraitConfirmed} />
            <h2 className="card-title">定妆照</h2>
            {char.portraitConfirmed && <span className="badge badge-ok">已确认</span>}
          </div>
          <details className="mt-2">
            <summary className="cursor-pointer text-xs text-sub">查看原文模板</summary>
            <pre className="verbatim mt-2">{VIMAX_FRONT_TEMPLATE}</pre>
            <div className="source mt-1">{VIMAX_FRONT_CHANGE_NOTE}</div>
            <div className="source">来源 vimax agents/character_portraits_generator.py（MIT）</div>
          </details>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              className="btn btn-paid"
              onClick={handleGeneratePortrait}
              disabled={busy !== null || !styleLocked || char.portraitConfirmed || char.locked}
            >
              生成定妆照（1 张）
            </button>
            {!char.portraitConfirmed ? (
              <button
                className="btn btn-primary"
                onClick={handleConfirmPortrait}
                disabled={busy !== null || !char.portraitImageId}
              >
                确认定妆照
              </button>
            ) : (
              !char.locked && (
                <button
                  className="btn btn-ghost"
                  onClick={handleUnconfirmPortrait}
                  disabled={busy !== null}
                >
                  撤销确认
                </button>
              )
            )}
          </div>
          <div className="mt-4 w-60 max-w-full">
            <ImageCard project={project} imageId={char.portraitImageId} caption="定妆照" />
          </div>
        </section>
      )}

      {/* 3. 角色 DNA（可选） */}
      {char.portraitConfirmed && (
        <section className="card">
          <div className="flex items-center gap-2">
            <StepBadge step={3} done={!!char.dna} />
            <h2 className="card-title">角色 DNA（可选）</h2>
            {char.dna && <span className="badge badge-accent">已提取</span>}
          </div>
          <button
            className="btn mt-3"
            onClick={handleExtractDna}
            disabled={busy !== null || char.locked}
          >
            用 DeepSeek 提取 8 维 DNA
          </button>
          {char.dna && (
            <>
              <pre className="verbatim mt-3">{char.dna.block}</pre>
              <table className="mt-3 w-full border-collapse text-sm">
                <tbody>
                  {Object.entries(char.dna.signature).map(([k, v]) => (
                    <tr key={k} className="border-b border-line">
                      <td className="py-1.5 pr-3 text-sub">{k}</td>
                      <td className="py-1.5">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={char.useDna}
              onChange={(e) => act({ type: 'setUseDna', id: char.id, value: e.target.checked }, '保存 DNA 开关…')}
              disabled={busy !== null || char.locked}
            />
            生图时附加 DNA
          </label>
          <div className="source mt-1">来源 wind-comic lib/character-dna.ts（MIT）；可选，外貌描述始终逐字使用</div>
        </section>
      )}

      {/* 4. 角色设定图 */}
      {char.portraitConfirmed && (
        <section className="card">
          <div className="flex items-center gap-2">
            <StepBadge step={4} done={hasConfirmedSheet} />
            <h2 className="card-title">角色设定图</h2>
            {hasConfirmedSheet && (
              <span className="badge badge-ok">已确认 {char.sheets.filter((s) => s.confirmed).length} 张</span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              className="btn"
              onClick={handleAddDs}
              disabled={busy !== null || char.locked}
            >
              + 设定图（drama-skills 骨架）
            </button>
            <button
              className="btn"
              onClick={handleAddTurnaround}
              disabled={busy !== null || char.locked}
            >
              + 单视图（wind-comic 四视图）
            </button>
          </div>
          <div className="mt-3 grid gap-3 xl:grid-cols-2">
            {char.sheets.map((sheet) => (
              <SheetCard
                key={sheet.id}
                sheet={sheet}
                char={char}
                project={project}
                busy={busy}
                act={act}
                generate={generate}
                confirm={confirm}
                toast={toast}
                styleLocked={styleLocked}
                skeleton={skeleton}
              />
            ))}
          </div>
        </section>
      )}

      {/* 5. 锁定角色 */}
      <section className="card">
        <div className="flex items-center gap-2">
          <StepBadge step={5} done={char.locked} />
          <h2 className="card-title">锁定角色</h2>
          {char.locked && <span className="badge badge-dark">已锁定</span>}
        </div>
        {!char.locked ? (
          <>
            <button
              className="btn btn-primary btn-lg mt-3"
              onClick={handleLock}
              disabled={lockDisabled}
            >
              确认并锁定角色
            </button>
            {lockDisabled && (
              <div className="hint mt-2">需先确认定妆照并至少确认 1 张设定图</div>
            )}
          </>
        ) : (
          <button
            className="btn btn-ghost mt-3"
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
  const params = useParams<{ id: string }>();
  const { project, busy, act, generate, confirm, toast } = useProject();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const skeleton = useMemo(() => parseSkeleton(), []);

  useEffect(() => {
    if (!project) return;
    if (project.characters.length === 0) {
      setSelectedId(null);
    } else if (!selectedId || !project.characters.some((c) => c.id === selectedId)) {
      setSelectedId(project.characters[0].id);
    }
  }, [project, selectedId]);

  if (!project) {
    return (
      <div className="space-y-4">
        <div className="skeleton h-40 rounded-2xl" />
        <div className="skeleton h-40 rounded-2xl" />
      </div>
    );
  }

  const id = params.id;
  const gates = clientGates(project);
  const styleLocked = !!gates.styleLocked;
  const selected =
    project.characters.find((c) => c.id === selectedId) ?? project.characters[0] ?? null;

  const handleAddCharacter = async () => {
    await act({ type: 'addCharacter', name: '新角色' }, '添加角色…');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="角色"
        desc="创建角色，先写外貌、生成定妆照，再生成设定图并锁定。全部角色锁定后可进入 ④ 场景设定图。"
      />
      <GateNotice id={id} show={!styleLocked} to="style">
        🔒 需先锁定画风，才能生成角色图片。
      </GateNotice>

      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start">
        <div className="card p-3">
          <div className="px-2 pb-2 text-sm font-medium text-sub">角色列表</div>
          <div className="space-y-1">
            {project.characters.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`w-full rounded-lg px-3 py-2 text-left transition ${
                  selected?.id === c.id ? 'bg-ink text-white' : 'hover:bg-[#f7f4f3]'
                }`}
              >
                <div className="font-medium">{c.name}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {c.appearanceConfirmed && <span className="badge badge-ok">外貌已确认</span>}
                  {c.portraitConfirmed && <span className="badge badge-accent">定妆已确认</span>}
                  {c.locked && <span className="badge badge-dark">已锁定</span>}
                </div>
              </button>
            ))}
          </div>
          <button
            className="btn mt-3 w-full"
            onClick={handleAddCharacter}
            disabled={!!busy}
          >
            + 添加角色
          </button>
        </div>

        <div className="min-w-0">
          {selected ? (
            <CharacterDetail
              key={selected.id}
              char={selected}
              project={project}
              busy={busy}
              act={act}
              generate={generate}
              confirm={confirm}
              toast={toast}
              styleLocked={styleLocked}
              skeleton={skeleton}
            />
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-line bg-white/50 p-8 text-center text-sm text-faint">
              请添加角色
            </div>
          )}
        </div>
      </div>
    </div>
  );
}