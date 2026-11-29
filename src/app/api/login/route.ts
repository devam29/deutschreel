import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { NO_PASSWORD_MESSAGE } from '@/lib/auth/guard';
import { attemptSucceeded, reserveAttempt, samePassword } from '@/lib/auth/rate-limit';
import { appPassword, cookieSettings, createSession, SESSION_COOKIE } from '@/lib/auth/session';

// The one API route that works without being logged in.

/** Vercel sets these itself, so a visitor cannot fake them. */
function visitorAddress(req: Request): string {
  return req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local';
}

export async function POST(req: NextRequest) {
  try {
    const password = appPassword();
    if (!password) return NextResponse.json({ error: NO_PASSWORD_MESSAGE }, { status: 503 });
    const body = (await req.json().catch(() => null)) as { password?: unknown } | null;
    const given = typeof body?.password === 'string' ? body.password.slice(0, 200) : '';
    if (!given) return NextResponse.json({ error: 'Type your password.' }, { status: 400 });

    const db = await ensureDbReady();
    const ip = visitorAddress(req);
    const attempt = await reserveAttempt(db, ip);
    if (!attempt.allowed) {
      const minutes = Math.ceil(attempt.retryAfterSeconds / 60);
      return NextResponse.json(
        { error: `Too many wrong tries. Wait ${minutes} minute${minutes === 1 ? '' : 's'}, then try again.` },
        { status: 429, headers: { 'Retry-After': String(attempt.retryAfterSeconds) } }
      );
    }
    if (!samePassword(given.trim(), password)) {
      return NextResponse.json({ error: 'Wrong password.' }, { status: 401 });
    }
    await attemptSucceeded(db, ip);
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE, await createSession(password), cookieSettings());
    return res;
  } catch (err) {
    console.error('[login]', err);
    // If anything is broken, stay locked.
    return NextResponse.json({ error: 'Login is not working right now. Try again in a minute.' }, { status: 500 });
  }
}
