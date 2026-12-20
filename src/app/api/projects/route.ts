import { NextResponse } from 'next/server';
import { listProjects, saveProject } from '@/lib/store';
import { newProject } from '@/lib/actions';

export async function GET() {
  return NextResponse.json(await listProjects());
}
export async function POST() {
  const p = newProject();
  await saveProject(p);
  return NextResponse.json({ id: p.id });
}
