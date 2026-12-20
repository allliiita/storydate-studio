'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

type ProjectSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

export default function HomePage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let ignore = false;

    async function loadProjects() {
      try {
        const res = await fetch('/api/projects');

        if (res.status === 401) {
          router.push('/login');
          return;
        }

        if (!res.ok) {
          throw new Error('加载项目失败');
        }

        const data: ProjectSummary[] = await res.json();

        if (!ignore) {
          setProjects(data);
        }
      } catch (err) {
        if (!ignore) {
          setError(err instanceof Error ? err.message : '加载失败');
        }
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    loadProjects();

    return () => {
      ignore = true;
    };
  }, [router]);

  async function handleCreateProject() {
    if (creating) return;

    setCreating(true);
    setError(null);

    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
      });

      if (res.status === 401) {
        router.push('/login');
        return;
      }

      if (!res.ok) {
        throw new Error('创建项目失败');
      }

      const data: { id: string } = await res.json();
      router.push(`/p/${data.id}/story`);
    } catch (err) {
      setError(err instanceof Error ? err.message : '创建失败');
      setCreating(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <header className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">
          StoryDate 互动故事制作台
        </h1>
        <p className="mt-3 text-sm leading-6 text-gray-600">
          流程：故事卡 → 画风确认 → 角色定妆与设定图 → 场景设定图 → 分镜 → 剧情图 → 逐张验收 → 封面
        </p>
      </header>

      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-gray-800">故事列表</h2>
        <button
          type="button"
          onClick={handleCreateProject}
          disabled={creating}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {creating ? '创建中…' : '+ 新建故事'}
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-gray-500">加载中…</div>
      ) : projects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 py-12 text-center text-sm text-gray-500">
          还没有故事项目，点击「+ 新建故事」开始创作。
        </div>
      ) : (
        <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200 bg-white shadow-sm">
          {projects.map((project) => (
            <li key={project.id}>
              <Link
                href={`/p/${project.id}/story`}
                className="flex items-center justify-between px-4 py-3 transition hover:bg-gray-50"
              >
                <span className="font-medium text-gray-900">
                  {project.title || '未命名故事'}
                </span>
                <time className="text-sm text-gray-500" dateTime={project.updatedAt}>
                  {new Date(project.updatedAt).toLocaleString('zh-CN', {
                    hour12: false,
                  })}
                </time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}