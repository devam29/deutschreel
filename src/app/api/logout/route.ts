import { NextRequest, NextResponse } from 'next/server';
import { requireLogin } from '@/lib/auth/guard';
import { cookieSettings, SESSION_COOKIE } from '@/lib/auth/session';

/** Logs this device out. */
export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', cookieSettings(0));
  return res;
}
