import type { DbClient } from '@/db/client';
import { addDays, learningDate, learningDayStart } from '@/lib/zurich-date';
import { newWordsOf, type PastMission } from './sleep';

/*
 * ONE TIME ONLY (step 8): the words learned (or forgotten and relearned) in the
 * last 3 days were scheduled with the old, long gaps. Any of them due later than
 * the start of tomorrow is pulled to tomorrow, and climbs the new steps from there.
 * Words the level check marked as known are not in any mission, so they stay.
 * Today's mission, if the old version built it and nothing is answered yet, is
 * thrown away so the next visit builds one with the new rules.
 */

export const PULL_KEY = 'recent_words_pulled_v1';
export const PULL_DAYS = 3;

export async function pullRecentWords(db: DbClient, now: Date = new Date()): Promise<string[] | null> {
  return db.transaction(async (tx) => {
    const claim = await tx.query(
      `INSERT INTO friday_state (key, value) VALUES ($1, '1') ON CONFLICT (key) DO NOTHING RETURNING key`,
      [PULL_KEY]
    );
    if (claim.rows.length === 0) return null;
    const today = learningDate(now);
    const missions = await tx.query<PastMission>(
      `SELECT mission_date, steps_json, results_json FROM missions WHERE mission_date >= $1 ORDER BY mission_date`,
      [addDays(today, -PULL_DAYS)]
    );
    await tx.query(`DELETE FROM missions WHERE mission_date = $1 AND current_index = 0 AND completed_at IS NULL`, [today]);
    const ids = new Set<number>();
    for (const m of missions.rows) {
      for (const id of newWordsOf(m)) ids.add(id);
      (m.steps_json ?? []).forEach((s, i) => {
        if (s.kind === 'review' && m.results_json?.[i]?.lapse) ids.add(s.word.itemId);
      });
    }
    if (ids.size === 0) return [];
    const moved = await tx.query<{ item_id: number }>(
      `UPDATE user_memory_state SET next_review_at = $2, interval_days = 1, repetitions = 1, updated_at = NOW()
       WHERE item_id = ANY($1::int[]) AND status <> 'unseen' AND next_review_at > $2
       RETURNING item_id`,
      [[...ids], learningDayStart(addDays(today, 1)).toISOString()]
    );
    if (moved.rows.length === 0) return [];
    const words = await tx.query<{ german_text: string }>(
      `SELECT german_text FROM lexicon_items WHERE id = ANY($1::int[]) ORDER BY german_text`,
      [moved.rows.map((r) => r.item_id)]
    );
    return words.rows.map((w) => w.german_text);
  });
}
