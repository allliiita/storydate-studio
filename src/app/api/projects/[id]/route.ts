import { NextResponse } from 'next/server';
import { deleteProject, loadProject } from '@/lib/store';
import { currentStep, stepStates } from '@/lib/summary';

/** GET 完整项目；?view=status 只返回各步骤进度和下一步提示（给 agent 用，体积小） */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const p = await loadProject(id);
  if (!p) return NextResponse.json({ error: '项目不存在' }, { status: 404 });
  if (new URL(req.url).searchParams.get('view') === 'status') {
    return NextResponse.json({ id: p.id, rev: p.rev, title: p.story.title, steps: stepStates(p), next: currentStep(p) });
  }
  return NextResponse.json(p);
}

export async function DELETE(_: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const p = await loadProject(id);
  if (!p) return NextResponse.json({ error: '项目不存在' }, { status: 404 });
  await deleteProject(id);
  return NextResponse.json({ ok: true });
}
