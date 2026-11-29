import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { remember } from '@/lib/friday/brain';
import { forgetFact } from '@/lib/friday/memory';
import { requireLogin } from '@/lib/auth/guard';

/** One small AI call, with a fallback. */
export const maxDuration = 60;

/*
 *   POST   { messages: string[] }  after a chat: keep a few durable facts from what Dev said
 *   DELETE ?id=12                  forget one fact
 */

export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => null)) as { messages?: unknown } | null;
    const messages = Array.isArray(body?.messages) ? body.messages.filter((m): m is string => typeof m === 'string') : [];
    const db = await ensureDbReady();
    return NextResponse.json({ saved: await remember(db, messages) });
  } catch (err) {
    console.error('[friday memory]', err);
    return NextResponse.json({ saved: [] });
  }
}

export async function DELETE(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const id = Number(req.nextUrl.searchParams.get('id'));
    if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'id is required' }, { status: 400 });
    const db = await ensureDbReady();
    const removed = await forgetFact(db, id);
    return NextResponse.json({ removed }, { status: removed ? 200 : 404 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not delete' }, { status: 500 });
  }
}
