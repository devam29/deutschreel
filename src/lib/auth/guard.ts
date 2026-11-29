import { NextResponse } from 'next/server';
import { appPassword, readSession, SESSION_COOKIE } from './session';

/*
 * Second lock: every API route starts with
 *     const denied = await requireLogin(req); if (denied) return denied;
 * (tests/auth.test.ts checks that none is missing). The first lock is src/middleware.ts.
 */

export const NO_PASSWORD_MESSAGE = 'APP_PASSWORD is not set, so the app stays locked. Add it to the settings and restart.';

export function cookieValue(req: Request, name: string): string | null {
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

export async function requireLogin(req: Request): Promise<NextResponse | null> {
  const password = appPassword();
  if (!password) return NextResponse.json({ error: NO_PASSWORD_MESSAGE }, { status: 503 });
  if (await readSession(cookieValue(req, SESSION_COOKIE), password)) return null;
  return NextResponse.json({ error: 'Please log in.' }, { status: 401 });
}
