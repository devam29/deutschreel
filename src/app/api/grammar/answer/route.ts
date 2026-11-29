import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { requireLogin } from '@/lib/auth/guard';
import { practiceAnswer } from '@/lib/grammar/view';

// A practice answer. Body: { drillId, text } or { drillId, choice }. Checked on the server.
export const maxDuration = 60; // a typed translation may be judged by Friday

export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => null)) as { drillId?: unknown; text?: unknown; choice?: unknown } | null;
    const text = typeof body?.text === 'string' ? body.text.slice(0, 400) : undefined;
    const choice = Number.isInteger(body?.choice) ? (body!.choice as number) : undefined;
    if (typeof body?.drillId !== 'string' || (text === undefined && choice === undefined)) {
      return NextResponse.json({ error: 'drillId and an answer are required' }, { status: 400 });
    }
    const result = await practiceAnswer(await ensureDbReady(), body.drillId, { text, choice });
    return result ? NextResponse.json(result) : NextResponse.json({ error: 'No such drill' }, { status: 404 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not check the answer' }, { status: 500 });
  }
}
