import { NextResponse } from 'next/server';
import { loadProject, saveProject } from '@/lib/store';
import { applyAction, GateError } from '@/lib/actions';

export const maxDuration = 300;

/** 所有修改与生成都走这里；门禁在 applyAction 中强制。失败不重试。 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const p = await loadProject(id);
  if (!p) return NextResponse.json({ error: '项目不存在' }, { status: 404 });
  const action = await req.json();
  try {
    await applyAction(p, action);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // 生成失败时，若已经付费出图并保存（极少见），这里不会丢：produce 在登记前才会抛错
    return NextResponse.json({ error: msg }, { status: e instanceof GateError ? 409 : 502 });
  }
  await saveProject(p);
  return NextResponse.json(p);
}
