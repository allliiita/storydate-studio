'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useProject } from '@/lib/client';
import { clientGates } from '@/lib/gates-client';

export function StepNav({ id }: { id: string }) {
  const path = usePathname();
  const { project, busy, error, clearError } = useProject();
  const g = project ? clientGates(project) : null;
  const steps = [
    { href: 'story', label: '① 故事卡', ok: true },
    { href: 'style', label: '② 画风确认', ok: !!g?.storyOk },
    { href: 'characters', label: '③ 角色定妆与设定图', ok: !!g?.styleLocked },
    { href: 'scenes', label: '④ 场景设定图', ok: !!g?.canScenes },
    { href: 'storyboard', label: '⑤ 分镜', ok: !!g?.canStoryboard },
    { href: 'shots', label: '⑥ 剧情图生成', ok: !!g?.canStoryboard },
    { href: 'review', label: '⑦ 逐张验收', ok: !!g?.canStoryboard },
    { href: 'cover', label: '⑧ 封面', ok: !!g?.allCharsLocked },
    { href: 'ledger', label: '生图记录', ok: true },
  ];
  return (
    <div className="sticky top-0 z-10 -mx-4 border-b border-neutral-200 bg-white/95 px-4 py-2 backdrop-blur">
      <div className="flex items-center gap-3">
        <Link href="/" className="text-sm text-neutral-500">← 全部故事</Link>
        <div className="font-semibold">{project?.story.title || '（未命名故事）'}</div>
        {busy && <div className="rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-800">{busy}</div>}
      </div>
      <nav className="mt-2 flex flex-wrap gap-1 text-sm">
        {steps.map((s) => {
          const active = path.endsWith('/' + s.href);
          return (
            <Link key={s.href} href={`/p/${id}/${s.href}`}
              className={`rounded px-2 py-1 ${active ? 'bg-neutral-900 text-white' : s.ok ? 'bg-neutral-100 text-neutral-800' : 'bg-neutral-50 text-neutral-400'}`}>
              {s.label}{!s.ok && ' 🔒'}
            </Link>
          );
        })}
      </nav>
      {error && (
        <div className="mt-2 flex items-start justify-between rounded bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>{error}</span><button onClick={clearError} className="ml-4 text-xs underline">关闭</button>
        </div>
      )}
    </div>
  );
}
