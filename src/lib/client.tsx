'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Project } from './types';

interface Ctx {
  project: Project | null;
  busy: string | null; // 正在执行的操作说明；非空时所有按钮应禁用
  error: string | null;
  /** 执行一次操作（修改或生成）。生成类操作每次只出 1 张图，失败不重试。 */
  act: (action: { type: string; [k: string]: unknown }, busyLabel?: string) => Promise<boolean>;
  clearError: () => void;
}
const ProjectCtx = createContext<Ctx | null>(null);

export function ProjectProvider({ id, children }: { id: string; children: React.ReactNode }) {
  const [project, setProject] = useState<Project | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch(`/api/projects/${id}`).then(async (r) => {
      const j = await r.json();
      if (r.ok) setProject(j); else setError(j.error);
    });
  }, [id]);
  const act = useCallback(async (action: { type: string; [k: string]: unknown }, busyLabel?: string) => {
    setBusy(busyLabel || '保存中…');
    setError(null);
    try {
      const r = await fetch(`/api/projects/${id}/action`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) });
      const j = await r.json();
      if (!r.ok) { setError(j.error || '操作失败'); return false; }
      setProject(j);
      return true;
    } catch (e) {
      setError(String(e));
      return false;
    } finally {
      setBusy(null);
    }
  }, [id]);
  return <ProjectCtx.Provider value={{ project, busy, error, act, clearError: () => setError(null) }}>{children}</ProjectCtx.Provider>;
}

export function useProject() {
  const c = useContext(ProjectCtx);
  if (!c) throw new Error('useProject outside provider');
  return c;
}

/** 图片地址：传 imageId，返回可用于 <img src> 的 URL */
export function imgUrl(project: Project, imageId?: string): string | undefined {
  if (!imageId) return undefined;
  const rec = project.images[imageId];
  return rec ? `/api/img/${rec.path}` : undefined;
}
