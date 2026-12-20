import { NextResponse } from 'next/server';
import { listProjects, saveProject } from '@/lib/store';
import { newProject } from '@/lib/actions';

export async function GET() {
  return NextResponse.json(await listProjects());
}
/** 新建项目。可选 body：{ "title": "..." } */
export async function POST(req: Request) {
  const p = newProject();
  const body = await req.json().catch(() => null);
  if (body && typeof body.title === 'string') p.story.title = body.title;
  await saveProject(p);
  return NextResponse.json({ id: p.id });
}
