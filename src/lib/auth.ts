// 单用户密码登录：cookie 值 = HMAC(APP_PASSWORD)。
export const COOKIE = 'sd_auth';
export async function tokenFor(password: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode('storydate-studio'));
  return Buffer.from(sig).toString('hex');
}
export async function isAuthed(cookieValue: string | undefined): Promise<boolean> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return false;
  return !!cookieValue && cookieValue === (await tokenFor(pw));
}
