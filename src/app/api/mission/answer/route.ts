import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { answerStep, MissionError, toClientMission } from '@/lib/mission/store';
import type { StepAnswer } from '@/lib/mission/types';
import { requireLogin } from '@/lib/auth/guard';

// Body: { missionId, stepIndex, answer }, answer one of
//   { kind: 'word', rating }  { kind: 'lesson' }  { kind: 'exercise', text | choice }  { kind: 'choice', choiceIndex }
export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json()) as { missionId?: number; stepIndex?: number; answer?: StepAnswer };
    const missionId = Number(body.missionId);
    const stepIndex = Number(body.stepIndex);
    if (!Number.isInteger(missionId) || !Number.isInteger(stepIndex) || !body.answer) {
      return NextResponse.json({ error: 'missionId, stepIndex and answer are required' }, { status: 400 });
    }
    const db = await ensureDbReady();
    const row = await answerStep(db, { missionId, stepIndex, answer: body.answer });
    return NextResponse.json(await toClientMission(db, row));
  } catch (err) {
    if (err instanceof MissionError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('[mission] answer failed', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save answer' },
      { status: 500 }
    );
  }
}
