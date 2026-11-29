import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { requireLogin } from '@/lib/auth/guard';
import { asDailyMinutes, DAILY_OPTIONS } from '@/lib/mission/size';
import { resetTodayMissionIfUntouched } from '@/lib/mission/store';

// App settings shown in Me. For now: how long the daily mission should be.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const db = await ensureDbReady();
    const r = await db.query<{ daily_minutes: number }>(`SELECT daily_minutes FROM user_stats WHERE id = 1`);
    return NextResponse.json({ dailyMinutes: asDailyMinutes(r.rows[0]?.daily_minutes) });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not load settings' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => null)) as { dailyMinutes?: unknown } | null;
    const minutes = Number(body?.dailyMinutes);
    if (!(DAILY_OPTIONS as readonly number[]).includes(minutes)) {
      return NextResponse.json({ error: `dailyMinutes must be one of ${DAILY_OPTIONS.join(', ')}` }, { status: 400 });
    }
    const db = await ensureDbReady();
    await db.query(`UPDATE user_stats SET daily_minutes = $1, updated_at = NOW() WHERE id = 1`, [minutes]);
    // A mission Dev hasn't started yet is rebuilt in the new size.
    const todayRebuilt = await resetTodayMissionIfUntouched(db);
    return NextResponse.json({ dailyMinutes: minutes, todayRebuilt });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not save' }, { status: 500 });
  }
}
