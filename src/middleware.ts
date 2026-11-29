import { NextRequest, NextResponse } from 'next/server';
import { appPassword, cookieSettings, createSession, readSession, SESSION_COOKIE } from '@/lib/auth/session';
import { safeNext } from '@/lib/auth/next-path';
import { NO_PASSWORD_MESSAGE } from '@/lib/auth/guard';

/*
 * First lock: runs before every page and every API route.
 * Only the files below are public. None of them contains anything of Dev's:
 * the login page, and what a phone needs to install the app.
 */

export const config = {
  runtime: 'nodejs',
  // Everything except the built script and style files.
  matcher: ['/((?!_next/static/).*)'],
};

const PUBLIC_PATHS = new Set(['/login', '/api/login', '/manifest.webmanifest', '/sw.js', '/offline.html', '/robots.txt', '/favicon.ico']);

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.has(pathname) || /^\/icons\/[\w-]+\.(png|svg)$/.test(pathname);
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (isPublicPath(pathname)) return NextResponse.next();
  const isApi = pathname === '/api' || pathname.startsWith('/api/');

  const password = appPassword();
  if (!password) {
    // Locked, never open: an app without a password must not spend Gemini credit for strangers.
    return isApi
      ? NextResponse.json({ error: NO_PASSWORD_MESSAGE }, { status: 503 })
      : new NextResponse(NO_PASSWORD_MESSAGE, { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }

  const session = await readSession(req.cookies.get(SESSION_COOKIE)?.value, password);
  if (session) {
    const res = NextResponse.next();
    if (session.renew) res.cookies.set(SESSION_COOKIE, await createSession(password), cookieSettings());
    return res;
  }

  if (isApi) return NextResponse.json({ error: 'Please log in.' }, { status: 401 });
  const login = new URL('/login', req.url);
  const next = safeNext(`${pathname}${search}`);
  if (next !== '/') login.searchParams.set('next', next);
  return NextResponse.redirect(login);
}
