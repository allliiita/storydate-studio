'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Project } from './types';
import { IMAGE_MODEL_LABELS } from './model-labels';

type Action = { type: string; [k: string]: unknown };
type ToastKind = 'ok' | 'error' | 'info';
interface Toast { id: number; kind: ToastKind; text: string }
interface ConfirmOpts { title: string; body?: React.ReactNode; okText?: string; cancelText?: string; tone?: 'paid' | 'danger' | 'normal' }

interface Ctx {
  project: Project | null;
  /** 正在执行的操作说明；非空时所有按钮应禁用 */
  busy: string | null;
  /** 最近一次错误（同时会弹出提示） */
  error: string | null;
  /** 执行一次操作（修改或生成）。失败不重试。 */
  act: (action: Action, busyLabel?: string) => Promise<boolean>;
  /** 生图专用：先弹窗显示模型和费用，确认后才调用；每次只出 1 张图 */
  generate: (action: Action, busyLabel?: string, what?: string) => Promise<boolean>;
  /** 漂亮的确认弹窗，替代 window.confirm */
  confirm: (opts: ConfirmOpts) => Promise<boolean>;
  toast: (text: string, kind?: ToastKind) => void;
  /** 打开大图查看 */
  openImage: (imageId: string) => void;
  viewing: string | null;
  closeImage: () => void;
  reload: () => Promise<void>;
  clearError: () => void;
}
const ProjectCtx = createContext<Ctx | null>(null);

function isTyping() {
  const el = document.activeElement as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
}

export function ProjectProvider({ id, children }: { id: string; children: React.ReactNode }) {
  const [project, setProject] = useState<Project | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dialog, setDialog] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [busySince, setBusySince] = useState<number | null>(null);
  const busyRef = useRef<string | null>(null);
  const revRef = useRef<number | undefined>(undefined);

  const toast = useCallback((text: string, kind: ToastKind = 'ok') => {
    const t = { id: Date.now() + Math.random(), kind, text };
    setToasts((x) => [...x.slice(-3), t]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== t.id)), kind === 'error' ? 7000 : 3200);
  }, []);

  const setFresh = useCallback((p: Project) => {
    revRef.current = p.rev;
    setProject(p);
  }, []);

  const reload = useCallback(async () => {
    const r = await fetch(`/api/projects/${id}`, { cache: 'no-store' });
    const j = await r.json();
    if (r.ok) setFresh(j);
    else setError(j.error);
  }, [id, setFresh]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    reload();
  }, [reload]);

  // 其他人或 agent 改了这个项目时自动同步（正在输入时不打扰）
  useEffect(() => {
    const check = async () => {
      if (document.hidden || busyRef.current || isTyping()) return;
      try {
        const r = await fetch(`/api/projects/${id}?view=status`, { cache: 'no-store' });
        if (!r.ok) return;
        const s = await r.json();
        if (s.rev !== undefined && revRef.current !== undefined && s.rev !== revRef.current && !busyRef.current && !isTyping()) {
          await reload();
          toast('已同步最新改动（来自其他窗口或 agent）', 'info');
        }
      } catch { /* 网络抖动忽略 */ }
    };
    const t = setInterval(check, 12000);
    const onFocus = () => check();
    window.addEventListener('focus', onFocus);
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); };
  }, [id, reload, toast]);

  const act = useCallback(async (action: Action, busyLabel?: string) => {
    if (busyRef.current) return false;
    busyRef.current = busyLabel || '保存中…';
    setBusy(busyRef.current);
    setBusySince(Date.now());
    setError(null);
    try {
      const r = await fetch(`/api/projects/${id}/action`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) });
      const j = await r.json().catch(() => ({ error: `服务器返回 ${r.status}` }));
      if (!r.ok) {
        setError(j.error || '操作失败');
        toast(j.error || '操作失败', 'error');
        return false;
      }
      setFresh(j);
      return true;
    } catch (e) {
      const msg = `网络错误：${String(e)}`;
      setError(msg);
      toast(msg, 'error');
      return false;
    } finally {
      busyRef.current = null;
      setBusy(null);
      setBusySince(null);
    }
  }, [id, toast, setFresh]);

  const confirm = useCallback((opts: ConfirmOpts) => new Promise<boolean>((resolve) => setDialog({ ...opts, resolve })), []);

  const generate = useCallback(async (action: Action, busyLabel?: string, what?: string) => {
    const m = project ? IMAGE_MODEL_LABELS[project.imageModel.replace(/^google\//, '')] : undefined;
    const ok = await confirm({
      title: `生成 1 张${what ? `「${what}」` : '图'}`,
      body: (
        <div className="space-y-1.5">
          <div>模型：<b>{m?.label ?? project?.imageModel}</b></div>
          <div>预计费用：<b>约 ${m?.estUsd ?? '?'}</b>，一般 10–30 秒</div>
          <div className="hint">只生成这 1 张，不会自动重抽。不满意可以在验收时手动重画或修改。</div>
        </div>
      ),
      okText: '生成',
      tone: 'paid',
    });
    if (!ok) return false;
    const t0 = Date.now();
    const done = await act(action, busyLabel || '正在生成图片…');
    if (done) toast(`已生成 1 张图 · 用时 ${Math.round((Date.now() - t0) / 1000)} 秒`);
    return done;
  }, [project, confirm, act, toast]);

  const value: Ctx = {
    project, busy, error, act, generate, confirm, toast, reload,
    openImage: setViewing, viewing, closeImage: () => setViewing(null),
    clearError: () => setError(null),
  };
  return (
    <ProjectCtx.Provider value={value}>
      {children}
      <BusyPill label={busy} since={busySince} />
      <Toasts toasts={toasts} onClose={(tid) => setToasts((x) => x.filter((y) => y.id !== tid))} />
      {dialog && (
        <ConfirmDialog
          opts={dialog}
          onClose={(v) => { dialog.resolve(v); setDialog(null); }}
        />
      )}
    </ProjectCtx.Provider>
  );
}

export function useProject() {
  const c = useContext(ProjectCtx);
  if (!c) throw new Error('useProject outside provider');
  return c;
}

/** 图片地址：传 imageId，返回可用于 <img src> 的 URL；thumb=true 时返回小图（列表用，快很多） */
export function imgUrl(project: Project, imageId?: string, thumb = false): string | undefined {
  if (!imageId) return undefined;
  const rec = project.images[imageId];
  return rec ? `/api/img/${rec.path}${thumb ? '?thumb=1' : ''}` : undefined;
}

// ───────── 全局小组件 ─────────

function BusyPill({ label, since }: { label: string | null; since: number | null }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!since) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [since]);
  if (!label) return null;
  const secs = since && now > since ? Math.floor((now - since) / 1000) : 0;
  return (
    <div className="animate-pop fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-ink px-5 py-2.5 text-sm text-white shadow-[var(--shadow-pop)]">
      <span className="relative flex size-2.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-75" />
        <span className="relative inline-flex size-2.5 rounded-full bg-accent" />
      </span>
      <span>{label}</span>
      {secs > 1 && <span className="tabular-nums text-white/60">{secs}s</span>}
    </div>
  );
}

function Toasts({ toasts, onClose }: { toasts: Toast[]; onClose: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed right-4 top-4 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
      {toasts.map((t) => (
        <div key={t.id}
          className={`animate-pop pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-[var(--shadow-pop)] ${
            t.kind === 'error' ? 'border-[#fecaca] bg-[#fff5f5] text-[#b42318]' : t.kind === 'info' ? 'border-line bg-white text-sub' : 'border-[#bbe5c8] bg-[#f3fbf5] text-[#166534]'
          }`}>
          <span className="mt-px">{t.kind === 'error' ? '⚠️' : t.kind === 'info' ? '↻' : '✓'}</span>
          <span className="flex-1 leading-5">{t.text}</span>
          <button className="text-xs opacity-60 hover:opacity-100" onClick={() => onClose(t.id)}>✕</button>
        </div>
      ))}
    </div>
  );
}

function ConfirmDialog({ opts, onClose }: { opts: ConfirmOpts; onClose: (v: boolean) => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose(false);
      if (e.key === 'Enter') onClose(true);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  const okCls = opts.tone === 'paid' ? 'btn-paid' : opts.tone === 'danger' ? 'btn-danger' : 'btn-primary';
  return (
    <div className="animate-fade fixed inset-0 z-[70] flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]" onClick={() => onClose(false)}>
      <div className="animate-pop w-full max-w-sm rounded-2xl bg-white p-6 shadow-[var(--shadow-pop)]" onClick={(e) => e.stopPropagation()}>
        <div className="text-lg font-semibold">{opts.title}</div>
        {opts.body && <div className="mt-3 text-sm leading-6 text-sub">{opts.body}</div>}
        <div className="mt-6 flex justify-end gap-2">
          <button className="btn" onClick={() => onClose(false)}>{opts.cancelText || '取消'}</button>
          <button className={`btn ${okCls}`} autoFocus onClick={() => onClose(true)}>{opts.okText || '确定'}</button>
        </div>
      </div>
    </div>
  );
}
