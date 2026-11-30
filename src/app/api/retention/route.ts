import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { requireLogin } from '@/lib/auth/guard';
import { retention } from '@/lib/mission/retention';
import type { PastMission } from '@/lib/mission/sleep';
import { learningDate } from '@/lib/zurich-date';

// How much Dev keeps (Me tab): last morning check, this week, and a 4-week trend.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const db = await ensureDbReady();
    const r = await db.query<PastMission>(
      `SELECT mission_date, steps_json, results_json FROM missions ORDER BY mission_date DESC LIMIT 40`
    );
    return NextResponse.json(retention(r.rows, learningDate()));
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not load your progress' }, { status: 500 });
  }
}
