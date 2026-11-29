import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { getOrCreateTodayMission, toClientMission } from '@/lib/mission/store';
import { requireLogin } from '@/lib/auth/guard';

// Today's mission (Europe/Zurich day). Created on first request of the day, then reused.
export async function GET(req: Request) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const db = await ensureDbReady();
    const row = await getOrCreateTodayMission(db);
    return NextResponse.json(await toClientMission(db, row));
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load mission' },
      { status: 500 }
    );
  }
}
