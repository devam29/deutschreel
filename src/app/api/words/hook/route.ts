import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { requireLogin } from '@/lib/auth/guard';
import { memoryHook } from '@/lib/friday/words';

// Friday's memory hook for a hard word (made once, then kept). Body: { itemId }. hook null = none (yet).
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => null)) as { itemId?: unknown } | null;
    const itemId = Number(body?.itemId);
    if (!Number.isInteger(itemId) || itemId <= 0) return NextResponse.json({ error: 'itemId is required' }, { status: 400 });
    return NextResponse.json({ hook: await memoryHook(await ensureDbReady(), itemId) });
  } catch (err) {
    console.error('[hook]', err);
    return NextResponse.json({ hook: null });
  }
}
