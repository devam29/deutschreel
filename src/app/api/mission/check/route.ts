import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { requireLogin } from '@/lib/auth/guard';
import { checkTypedStep, MissionError } from '@/lib/mission/store';

// A typed word card: is it right, and what is the word? Body: { missionId, stepIndex, typed }. Changes nothing.
export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => null)) as { missionId?: unknown; stepIndex?: unknown; typed?: unknown } | null;
    const missionId = Number(body?.missionId);
    const stepIndex = Number(body?.stepIndex);
    if (!Number.isInteger(missionId) || !Number.isInteger(stepIndex) || typeof body?.typed !== 'string') {
      return NextResponse.json({ error: 'missionId, stepIndex and typed are required' }, { status: 400 });
    }
    return NextResponse.json(await checkTypedStep(await ensureDbReady(), { missionId, stepIndex, typed: body.typed }));
  } catch (err) {
    if (err instanceof MissionError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not check the answer' }, { status: 500 });
  }
}
