import { NextResponse } from 'next/server';
import { loadProjectForWrite, saveProject, ConflictError } from '@/lib/store';
import { applyAction, GateError, paidCalls } from '@/lib/actions';

export const maxDuration = 300;

/**
 * 所有修改与生成都走这里；门禁在 applyAction 中强制。生成失败不重试。
 * 多人/多个 agent 同时操作同一项目时：保存前检查版本，若期间有人保存过，就读取最新项目重放本次操作
 * （已生成的图和 DeepSeek 结果直接复用，不会重复花钱），最多 8 次。
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let action: { type?: string };
  try {
    action = await req.json();
  } catch {
    return NextResponse.json({ error: '请求体不是 JSON' }, { status: 400 });
  }
  if (!action || typeof action.type !== 'string') return NextResponse.json({ error: '缺少 type 字段' }, { status: 400 });
  const memo = { results: [] as unknown[], i: 0 };
  for (let attempt = 0; attempt < 8; attempt++) {
    const loaded = await loadProjectForWrite(id);
    if (!loaded) return NextResponse.json({ error: '项目不存在' }, { status: 404 });
    const { project: p, etag } = loaded;
    const rev = p.rev ?? 0;
    memo.i = 0;
    try {
      await paidCalls.run(memo, () => applyAction(p, action as { type: string }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      return NextResponse.json({ error: msg }, { status: e instanceof GateError ? 409 : 502 });
    }
    try {
      await saveProject(p, { etag, expectRev: rev });
      return NextResponse.json(p);
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
      await new Promise((r) => setTimeout(r, 150 + Math.random() * 300));
    }
  }
  return NextResponse.json({ error: '项目正被频繁修改，请稍后重试' }, { status: 503 });
}
