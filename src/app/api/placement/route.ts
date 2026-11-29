import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { applyPlacement, buildPlacementCheck, skipPlacement, type PlacementSubmission } from '@/lib/placement';
import { requireLogin } from '@/lib/auth/guard';

export const dynamic = 'force-dynamic';

/** State of the level check, plus a fresh set of questions. */
export async function GET(req: Request) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const db = await ensureDbReady();
    const s = await db.query<{ placement_state: string | null; placement_result_json: unknown; current_active_level: string }>(
      `SELECT placement_state, placement_result_json, current_active_level FROM user_stats WHERE id = 1`
    );
    const check = await buildPlacementCheck(db);
    return NextResponse.json({
      state: s.rows[0]?.placement_state ?? null,
      result: s.rows[0]?.placement_result_json ?? null,
      currentLevel: s.rows[0]?.current_active_level ?? 'A1.1',
      check,
    });
  } catch (e) {
    console.error('placement GET', e);
    return NextResponse.json({ error: 'Could not load the level check' }, { status: 500 });
  }
}

/** { action: 'skip' } or { action: 'submit', words, grammar }. */
export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const db = await ensureDbReady();
    const body = (await req.json()) as { action?: string } & Partial<PlacementSubmission>;
    if (body.action === 'skip') {
      await skipPlacement(db);
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'submit' && Array.isArray(body.words) && Array.isArray(body.grammar)) {
      const result = await applyPlacement(db, { words: body.words, grammar: body.grammar });
      return NextResponse.json({ ok: true, result });
    }
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (e) {
    console.error('placement POST', e);
    return NextResponse.json({ error: 'Could not save the level check' }, { status: 500 });
  }
}
