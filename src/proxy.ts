import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, isAuthed } from './lib/auth';

/**
 * 默认不需要登录（你和其他 agent 都能直接用）。
 * 如果以后想重新加密码：在 Vercel 环境变量里设置 APP_PASSWORD 并重新部署即可。
 */
export async function proxy(req: NextRequest) {
  if (!process.env.APP_PASSWORD) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname.startsWith('/login') || pathname.startsWith('/api/login')) return NextResponse.next();
  if (await isAuthed(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  if (pathname.startsWith('/api/')) return NextResponse.json({ error: '未登录' }, { status: 401 });
  return NextResponse.redirect(new URL('/login', req.url));
}

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };
