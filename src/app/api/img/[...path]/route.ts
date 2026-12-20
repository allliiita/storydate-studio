import { readFile, readThumb } from '@/lib/store';

/**
 * 原图：/api/img/images/...；缩略图：/api/img/images/...?thumb=1
 * 图片文件不会被覆盖（每次生成都是新文件名），所以可以让 CDN 和浏览器永久缓存。
 */
export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const p = path.join('/');
  if (!p.startsWith('images/') || p.includes('..')) return new Response('bad path', { status: 400 });
  const thumb = new URL(req.url).searchParams.has('thumb');
  const f = thumb ? await readThumb(p) : await readFile(p);
  if (!f) return new Response('not found', { status: 404 });
  return new Response(new Uint8Array(f.data), {
    headers: { 'Content-Type': f.contentType, 'Cache-Control': 'public, max-age=31536000, immutable' },
  });
}
