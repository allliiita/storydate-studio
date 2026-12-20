'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { ProjectSummary } from '@/lib/types';

function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return '刚刚';
  if (s < 3600) return `${Math.floor(s / 60)} 分钟前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小时前`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} 天前`;
  return new Date(iso).toLocaleDateString('zh-CN');
}

export default function HomePage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [deleting, setDeleting] = useState<ProjectSummary | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  const load = async () => {
    try {
      const res = await fetch('/api/projects', { cache: 'no-store' });
      if (res.status === 401) return router.push('/login');
      if (!res.ok) throw new Error('加载故事列表失败');
      setProjects(await res.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败');
    }
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useMemo(
    () => (projects ?? []).filter((p) => !q.trim() || `${p.title} ${p.synopsis ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())),
    [projects, q],
  );
  const totalCost = (projects ?? []).reduce((a, p) => a + (p.costUsd ?? 0), 0);

  async function create() {
    if (creating) return;
    setCreating(true);
    try {
      const res = await fetch('/api/projects', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: newTitle.trim() }) });
      if (!res.ok) throw new Error('新建失败');
      const { id } = await res.json();
      router.push(`/p/${id}/story`);
    } catch (e) {
      setError(e instanceof Error ? e.message : '新建失败');
      setCreating(false);
    }
  }

  async function remove() {
    if (!deleting) return;
    setDelBusy(true);
    const res = await fetch(`/api/projects/${deleting.id}`, { method: 'DELETE' });
    setDelBusy(false);
    if (!res.ok) return setError('删除失败');
    setProjects((x) => (x ?? []).filter((p) => p.id !== deleting.id));
    setDeleting(null);
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-24 pt-10 md:px-6">
      <header className="flex flex-wrap items-end gap-4">
        <div className="flex-1">
          <div className="text-xs font-medium uppercase tracking-[0.2em] text-accent">StoryDate Studio</div>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">故事制作台</h1>
          <p className="mt-2 text-sm text-sub">故事卡 → 画风 → 角色 → 场景 → 分镜 → 剧情图 → 验收 → 封面，每一步你确认后才会进入下一步。</p>
        </div>
        <button className="btn btn-primary btn-lg" onClick={() => { setNewTitle(''); setNewOpen(true); }}>＋ 新建故事</button>
      </header>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <input className="input max-w-xs" placeholder="搜索故事标题或简介" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="ml-auto text-xs text-faint">
          {projects && `${projects.length} 个故事 · 累计生图约 $${totalCost.toFixed(2)}`}
          <span className="mx-2">·</span>
          <Link href="/agents" className="underline decoration-dotted underline-offset-2 hover:text-ink">给 agent 的接口说明</Link>
        </div>
      </div>

      {error && <div className="notice mt-4 flex justify-between"><span>{error}</span><button className="text-xs underline" onClick={() => setError(null)}>关闭</button></div>}

      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {projects === null &&
          Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="overflow-hidden rounded-2xl border border-line bg-white">
              <div className="skeleton aspect-[3/4]" />
              <div className="space-y-2 p-4"><div className="skeleton h-4 w-3/4 rounded" /><div className="skeleton h-3 w-1/2 rounded" /></div>
            </div>
          ))}

        {projects !== null && (
          <button onClick={() => { setNewTitle(''); setNewOpen(true); }}
            className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line text-sub transition hover:border-accent/50 hover:bg-white hover:text-accent">
            <span className="text-3xl font-light">＋</span>
            <span className="text-sm">新建故事</span>
          </button>
        )}

        {shown.map((p) => {
          const pct = p.totalSteps ? Math.round(((p.doneSteps ?? 0) / p.totalSteps) * 100) : 0;
          return (
            <div key={p.id} className="group relative overflow-hidden rounded-2xl border border-line bg-white shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-pop)]">
              <Link href={`/p/${p.id}/story`} className="block">
                <div className="relative aspect-[3/4] overflow-hidden bg-gradient-to-br from-[#fbe9ee] via-[#f7efe9] to-[#efe8f6]">
                  {p.thumbPath ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/img/${p.thumbPath}?thumb=1`} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-[1.03]" />
                  ) : (
                    <div className="flex size-full items-center justify-center p-6 text-center text-lg font-semibold leading-7 text-accent-ink/70">{p.title}</div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-black/10"><div className="h-full bg-accent" style={{ width: `${pct}%` }} /></div>
                </div>
                <div className="p-4">
                  <div className="line-clamp-2 font-semibold leading-6">{p.title}</div>
                  {p.synopsis && <div className="mt-1 line-clamp-2 text-xs leading-5 text-sub">{p.synopsis}</div>}
                  <div className="mt-3 flex items-center gap-2 text-[11px] text-faint">
                    <span className={`badge ${pct === 100 ? 'badge-ok' : 'badge-accent'}`}>{pct === 100 ? '已完成' : `进行中 · ${p.current ?? ''}`}</span>
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] text-faint">
                    <span>{p.imageCount ?? 0} 张图 · ${(p.costUsd ?? 0).toFixed(2)}</span>
                    <span>{timeAgo(p.updatedAt)}</span>
                  </div>
                </div>
              </Link>
              <button title="删除故事" onClick={() => setDeleting(p)}
                className="absolute right-2 top-2 flex size-8 items-center justify-center rounded-full bg-white/90 text-sm text-sub opacity-0 shadow transition hover:text-[#c2410c] group-hover:opacity-100">
                🗑
              </button>
            </div>
          );
        })}
      </div>
      {projects && projects.length > 0 && shown.length === 0 && <div className="mt-10 text-center text-sm text-faint">没有找到「{q}」</div>}

      {newOpen && (
        <Modal onClose={() => setNewOpen(false)}>
          <div className="text-lg font-semibold">新建故事</div>
          <p className="mt-1 text-sm text-sub">先起个名字，之后在故事卡里还能改。</p>
          <input className="input mt-4" autoFocus placeholder="例如：加班到凌晨，总裁给我点了外卖" value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && create()} />
          <div className="mt-6 flex justify-end gap-2">
            <button className="btn" onClick={() => setNewOpen(false)}>取消</button>
            <button className="btn btn-primary" disabled={creating} onClick={create}>{creating ? '创建中…' : '创建并开始'}</button>
          </div>
        </Modal>
      )}

      {deleting && (
        <Modal onClose={() => !delBusy && setDeleting(null)}>
          <div className="text-lg font-semibold">删除「{deleting.title}」？</div>
          <p className="mt-2 text-sm leading-6 text-sub">故事和它的 {deleting.imageCount ?? 0} 张图片会被永久删除，不能恢复。</p>
          <div className="mt-6 flex justify-end gap-2">
            <button className="btn" disabled={delBusy} onClick={() => setDeleting(null)}>取消</button>
            <button className="btn btn-danger" disabled={delBusy} onClick={remove}>{delBusy ? '删除中…' : '永久删除'}</button>
          </div>
        </Modal>
      )}
    </main>
  );
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="animate-fade fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div className="animate-pop w-full max-w-md rounded-2xl bg-white p-6 shadow-[var(--shadow-pop)]" onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  );
}
