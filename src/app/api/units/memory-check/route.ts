import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { requireLogin } from '@/lib/auth/guard';

export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json()) as {
      unitId?: number;
      action?: 'fast-track' | 'teach-from-scratch';
    };

    const unitId = Number(body.unitId);
    if (!unitId || Number.isNaN(unitId)) {
      return NextResponse.json({ error: 'Valid unitId is required' }, { status: 400 });
    }

    const db = await ensureDbReady();

    // Always unlock the unit
    await db.query(`UPDATE curriculum_units SET unlocked = TRUE WHERE id = $1`, [unitId]);

    if (body.action === 'fast-track') {
      // Mark all items in this unit as fast_tracked with 21-day SM-2 interval
      await db.query(
        `UPDATE user_memory_state m
         SET status = 'fast_tracked',
             interval_days = GREATEST(21, interval_days),
             next_review_at = NOW() + INTERVAL '21 days',
             updated_at = NOW()
         FROM (SELECT * FROM lexicon_items WHERE is_active) l
         WHERE m.item_id = l.id AND l.unit_id = $1`,
        [unitId]
      );

      // Unlock the next sequential unit too!
      const nextUnitRes = await db.query<{ id: number; cefr_level: string }>(
        `SELECT id, cefr_level FROM curriculum_units
         WHERE unlocked = FALSE
         ORDER BY
           CASE cefr_level WHEN 'A1.1' THEN 1 WHEN 'A1.2' THEN 2 WHEN 'A2.1' THEN 3 WHEN 'A2.2' THEN 4 ELSE 5 END,
           unit_order ASC
         LIMIT 1`
      );
      if (nextUnitRes.rows[0]) {
        await db.query(`UPDATE curriculum_units SET unlocked = TRUE WHERE id = $1`, [
          nextUnitRes.rows[0].id,
        ]);
        await db.query(
          `UPDATE user_stats
           SET current_unit_id = $1,
               current_active_level = $2,
               xp = xp + 100,
               updated_at = NOW()
           WHERE id = 1`,
          [nextUnitRes.rows[0].id, nextUnitRes.rows[0].cefr_level]
        );
      } else {
        await db.query(`UPDATE user_stats SET xp = xp + 100, updated_at = NOW() WHERE id = 1`);
      }

      return NextResponse.json({
        ok: true,
        action: 'fast-track',
        unitId,
        nextUnitId: nextUnitRes.rows[0]?.id ?? null,
      });
    } else {
      // Teach from scratch: set this unit as the active unit and mark items ready for learning
      const uRes = await db.query<{ cefr_level: string }>(
        `SELECT cefr_level FROM curriculum_units WHERE id = $1`,
        [unitId]
      );
      await db.query(
        `UPDATE user_stats
         SET current_unit_id = $1,
             current_active_level = COALESCE($2, current_active_level),
             updated_at = NOW()
         WHERE id = 1`,
        [unitId, uRes.rows[0]?.cefr_level ?? 'A1.1']
      );

      return NextResponse.json({
        ok: true,
        action: 'teach-from-scratch',
        unitId,
      });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to process memory check' },
      { status: 500 }
    );
  }
}
