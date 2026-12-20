import { NextResponse } from 'next/server';
import { COOKIE, tokenFor } from '@/lib/auth';

export async function POST(req: Request) {
  const { password } = await req.json().catch(() => ({}));
  const pw = process.env.APP_PASSWORD;
  if (!pw) return NextResponse.json({ error: '服务器未设置 APP_PASSWORD' }, { status: 500 });
  if (password !== pw) return NextResponse.json({ error: '密码错误' }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, await tokenFor(pw), { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 30 });
  return res;
}
