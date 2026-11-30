import type { DbClient } from '@/db/client';
import { computeSm2Update, dueIn, type Sm2Action, type Sm2Update } from '@/db/sm2';

/*
 * Applies one SM-2 review to a word and awards XP. Moved here unchanged from
 * /api/memory/review so the Reels feed and Today's Mission share one code path.
 */

export type ReviewAction = Sm2Action;

export interface ReviewResult {
  sm2: Sm2Update;
  xpDelta: number;
  unlockedUnitTitle: string | null;
}

export function defaultQuality(action?: ReviewAction): number {
  if (action === 'fast_tracked') return 5;
  if (action === 'mastered') return 4;
  if (action === 'again') return 1;
  return 3;
}

export async function applyReview(
  db: DbClient,
  itemId: number,
  opts: { quality?: number; action?: ReviewAction; durationSec?: number; now?: Date }
): Promise<ReviewResult> {
  const now = opts.now ?? new Date();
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
  }>(
    `SELECT status, ease_factor, interval_days, repetitions, mistake_count
     FROM user_memory_state WHERE item_id = $1`,
    [itemId]
  );

  const quality = typeof opts.quality === 'number' ? opts.quality : defaultQuality(opts.action);
  const sm2 = computeSm2Update(existingRes.rows[0], quality, opts.action, now);

  await db.query(
    `UPDATE user_memory_state
     SET status = $1, ease_factor = $2, interval_days = $3, repetitions = $4,
         next_review_at = $5, mistake_count = $6, last_reviewed_at = $8, updated_at = NOW()
     WHERE item_id = $7`,
    [
      sm2.status,
      sm2.ease_factor,
      sm2.interval_days,
      sm2.repetitions,
      sm2.next_review_at.toISOString(),
      sm2.mistake_count,
      itemId,
      now.toISOString(),
    ]
  );

  const xpDelta = sm2.status === 'fast_tracked' ? 25 : sm2.status === 'mastered' ? 20 : 10;
  const secDelta = Math.max(10, Math.min(120, Number(opts.durationSec ?? 20)));

  await db.query(
    `UPDATE user_stats
     SET xp = xp + $1, daily_xp_seconds = daily_xp_seconds + $2,
         last_active_date = CURRENT_DATE, updated_at = NOW()
     WHERE id = 1`,
    [xpDelta, secDelta]
  );

  // Unlock the next unit once >= 5 items of this item's unit are mastered/fast-tracked.
  let unlockedUnitTitle: string | null = null;
  const unitInfo = await db.query<{ unit_id: number }>(
    `SELECT unit_id FROM lexicon_items WHERE id = $1`,
    [itemId]
  );
  if (unitInfo.rows[0]) {
    const doneRes = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
       FROM lexicon_items l JOIN user_memory_state m ON m.item_id = l.id
       WHERE l.unit_id = $1 AND m.status IN ('mastered', 'fast_tracked')`,
      [unitInfo.rows[0].unit_id]
    );
    if (Number(doneRes.rows[0]?.cnt ?? 0) >= 5) {
      const nextUnitRes = await db.query<{ id: number; title: string; cefr_level: string }>(
        `SELECT id, title, cefr_level FROM curriculum_units
         WHERE unlocked = FALSE
         ORDER BY
           CASE cefr_level WHEN 'A1.1' THEN 1 WHEN 'A1.2' THEN 2 WHEN 'A2.1' THEN 3 WHEN 'A2.2' THEN 4 ELSE 5 END,
           unit_order ASC
         LIMIT 1`
      );
      if (nextUnitRes.rows[0]) {
        await db.query(`UPDATE curriculum_units SET unlocked = TRUE WHERE id = $1`, [nextUnitRes.rows[0].id]);
        unlockedUnitTitle = `${nextUnitRes.rows[0].cefr_level}: ${nextUnitRes.rows[0].title}`;
      }
    }
  }

  return { sm2, xpDelta, unlockedUnitTitle };
}

/**
 * A new word enters today's learning steps. No SM-2 progress yet (that happens
 * when it graduates), but it is no longer "unseen": if Dev stops mid-mission,
 * it comes back as a review in tomorrow's mission.
 * Only touches words that are still unseen.
 */
export async function startLearning(db: DbClient, itemId: number, now: Date = new Date()): Promise<void> {
  await db.query(
    `INSERT INTO user_memory_state (item_id, status, repetitions, interval_days, next_review_at, last_reviewed_at)
     VALUES ($1, 'learning', 0, 0, $2, $3)
     ON CONFLICT (item_id) DO UPDATE
       SET status = 'learning', repetitions = 0, interval_days = 0,
           next_review_at = $2, last_reviewed_at = $3, updated_at = NOW()
       WHERE user_memory_state.status = 'unseen'`,
    [itemId, dueIn(1, now).toISOString(), now.toISOString()]
  );
}

/** Small XP for a learning step (no SM-2 change). */
export async function addXp(db: DbClient, xp: number, seconds = 10): Promise<void> {
  if (xp <= 0) return;
  await db.query(
    `UPDATE user_stats
     SET xp = xp + $1, daily_xp_seconds = daily_xp_seconds + $2, last_active_date = CURRENT_DATE, updated_at = NOW()
     WHERE id = 1`,
    [xp, seconds]
  );
}
