'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useProject } from '@/lib/client';
import { stepStates } from '@/lib/summary';

/** 顶部：返回、故事名、8 步进度条（✓ 完成 / 当前 / 🔒 未放行），鼠标停留显示还差什么 */
export function StepNav({ id }: { id: string }) {
  const path = usePathname();
  const { project } = useProject();
  const st = project ? stepStates(project) : [];
  const done = st.filter((s) => s.done).length;
  const onLedger = path.endsWith('/ledger');
  const cost = project ? Object.values(project.images).reduce((a, b) => a + (b.estCostUsd || 0), 0) : 0;
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 pt-3 md:px-6">
        <Link href="/" className="btn btn-ghost btn-sm -ml-2">← 全部故事</Link>
        <div className="min-w-0 flex-1 truncate font-semibold">{project ? project.story.title || '未命名故事' : <span className="skeleton inline-block h-4 w-40 rounded" />}</div>
        <span className="hidden text-xs text-faint sm:inline">已完成 {done}/8</span>
        <Link href={`/p/${id}/ledger`} className={`btn btn-sm ${onLedger ? 'btn-primary' : ''}`}>
          生图记录 · ${cost.toFixed(2)}
        </Link>
      </div>
      <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2.5 pt-2.5 md:px-6">
        {(st.length ? st : Array.from({ length: 8 }, () => null)).map((s, i) => {
          if (!s) return <span key={i} className="skeleton h-9 w-24 shrink-0 rounded-lg" />;
          const active = path.endsWith('/' + s.key);
          return (
            <Link key={s.key} href={`/p/${id}/${s.key}`} title={s.hint}
              className={`group flex h-9 shrink-0 items-center gap-2 rounded-lg px-2.5 text-sm transition ${
                active ? 'bg-ink text-white shadow-sm' : s.open ? 'text-ink hover:bg-white' : 'text-faint hover:bg-white/60'
              }`}>
              <span className={`flex size-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                s.done ? (active ? 'bg-white text-ink' : 'bg-[#16a34a] text-white')
                  : active ? 'bg-accent text-white' : s.open ? 'border border-[#cfc5c1] text-sub' : 'border border-dashed border-[#d9d0cc]'
              }`}>
                {s.done ? '✓' : s.open ? i + 1 : '🔒'}
              </span>
              <span className="whitespace-nowrap">{s.label}</span>
              {i < 7 && <span className={`ml-1 hidden h-px w-3 lg:block ${active ? 'bg-white/30' : 'bg-line'}`} />}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

/** 页面顶部的标题区：标题 + 这一步还差什么 + 右侧按钮 */
export function PageHeader({ title, desc, right }: { title: string; desc?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end gap-4">
      <div className="min-w-0 flex-1">
        <h1 className="page-title">{title}</h1>
        {desc && <div className="mt-1 text-sm text-sub">{desc}</div>}
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

/** 门禁没放行时的提示条，带跳转 */
export function GateNotice({ id, show, children, to }: { id: string; show: boolean; children: React.ReactNode; to?: string }) {
  if (!show) return null;
  return (
    <div className="notice mb-5 flex items-center gap-3">
      <span>🔒</span>
      <span className="flex-1">{children}</span>
      {to && <Link href={`/p/${id}/${to}`} className="btn btn-sm">去完成 →</Link>}
    </div>
  );
}
