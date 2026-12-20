import { readFile } from '@/lib/store';

export async function GET(_: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const p = path.join('/');
  if (!p.startsWith('images/') || p.includes('..')) return new Response('bad path', { status: 400 });
  const f = await readFile(p);
  if (!f) return new Response('not found', { status: 404 });
  return new Response(new Uint8Array(f.data), { headers: { 'Content-Type': f.contentType, 'Cache-Control': 'private, max-age=31536000, immutable' } });
}
