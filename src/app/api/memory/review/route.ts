import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { computeSm2Update } from '@/db/sm2';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      itemId?: number;
      quality?: number;
      action?: 'mastered' | 'fast_tracked' | 'again' | 'learning' | 'toggle_save';
      durationSec?: number;
    };

    const itemId = Number(body.itemId);
    if (!itemId || Number.isNaN(itemId)) {
      return NextResponse.json({ error: 'Valid itemId is required' }, { status: 400 });
    }

    const db = await ensureDbReady();

    // Ensure row exists
    await db.query(
      `INSERT INTO user_memory_state (item_id, status) VALUES ($1, 'unseen') ON CONFLICT (item_id) DO NOTHING`,
      [itemId]
    );

    const existingRes = await db.query<{
      status: 'unseen' | 'learning' | 'fast_tracked' | 'mastered';
      ease_factor: number;
      interval_days: number;
      repetitions: number;
      mistake_count: number;
      is_saved: boolean;
    }>(
      `SELECT status, ease_factor, interval_days, repetitions, mistake_count, is_saved
       FROM user_memory_state WHERE item_id = $1`,
      [itemId]
    );

    const current = existingRes.rows[0];

    if (body.action === 'toggle_save') {
      const nextSaved = !current?.is_saved;
      await db.query(
        `UPDATE user_memory_state SET is_saved = $1, updated_at = NOW() WHERE item_id = $2`,
        [nextSaved, itemId]
      );
      return NextResponse.json({ ok: true, itemId, isSaved: nextSaved });
    }

    const defaultQuality =
      body.action === 'fast_tracked'
        ? 5
        : body.action === 'mastered'
          ? 4
          : body.action === 'again'
            ? 1
            : 3;

    const quality = typeof body.quality === 'number' ? body.quality : defaultQuality;
    const sm2 = computeSm2Update(current, quality, body.action);

    await db.query(
      `UPDATE user_memory_state
       SET status = $1,
           ease_factor = $2,
           interval_days = $3,
           repetitions = $4,
           next_review_at = $5,
           mistake_count = $6,
           last_reviewed_at = NOW(),
           updated_at = NOW()
       WHERE item_id = $7`,
      [
        sm2.status,
        sm2.ease_factor,
        sm2.interval_days,
        sm2.repetitions,
        sm2.next_review_at.toISOString(),
        sm2.mistake_count,
        itemId,
      ]
    );

    // Award XP and track daily seconds in user_stats
    const xpDelta =
      sm2.status === 'fast_tracked' ? 25 : sm2.status === 'mastered' ? 20 : 10;
    const secDelta = Math.max(10, Math.min(120, Number(body.durationSec ?? 20)));

    await db.query(
      `UPDATE user_stats
       SET xp = xp + $1,
           daily_xp_seconds = daily_xp_seconds + $2,
           last_active_date = CURRENT_DATE,
           updated_at = NOW()
       WHERE id = 1`,
      [xpDelta, secDelta]
    );

    // Check if the item's unit has enough mastered/fast-tracked items (>= 5) to unlock the next unit!
    const unitInfo = await db.query<{ unit_id: number; cefr_level: string; unit_order: number }>(
      `SELECT l.unit_id, u.cefr_level, u.unit_order
       FROM lexicon_items l
       JOIN curriculum_units u ON u.id = l.unit_id
       WHERE l.id = $1`,
      [itemId]
    );

    let unlockedUnitTitle: string | null = null;
    if (unitInfo.rows[0]) {
      const doneRes = await db.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt
         FROM lexicon_items l
         JOIN user_memory_state m ON m.item_id = l.id
         WHERE l.unit_id = $1 AND m.status IN ('mastered', 'fast_tracked')`,
        [unitInfo.rows[0].unit_id]
      );
      if (Number(doneRes.rows[0]?.cnt ?? 0) >= 5) {
        const nextUnitRes = await db.query<{ id: number; title: string; cefr_level: string }>(
          `SELECT id, title, cefr_level
           FROM curriculum_units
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
          unlockedUnitTitle = `${nextUnitRes.rows[0].cefr_level}: ${nextUnitRes.rows[0].title}`;
        }
      }
    }

    return NextResponse.json({
      ok: true,
      itemId,
      sm2,
      xpDelta,
      unlockedUnitTitle,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update SM-2 memory state' },
      { status: 500 }
    );
  }
}
