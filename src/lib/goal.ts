import type { DbClient } from '@/db/client';

/**
 * Goal progress against the REAL Goethe lists (step 4): A2 goal = all A1 + A2
 * words, B1 goal = A1 + A2 + B1 words. Learned = mastered or fast-tracked.
 */
export async function goalCounts(db: DbClient) {
  const r = await db.query<{ a2_total: string; a2_learned: string; b1_total: string; b1_learned: string }>(`
    SELECT
      COUNT(*) FILTER (WHERE l.source_pdf IN ('goethe-a1', 'goethe-a2'))::text AS a2_total,
      COUNT(*) FILTER (WHERE l.source_pdf IN ('goethe-a1', 'goethe-a2') AND m.status IN ('mastered', 'fast_tracked'))::text AS a2_learned,
      CASE WHEN COUNT(*) FILTER (WHERE l.source_pdf = 'goethe-b1') = 0 THEN '0'
        ELSE COUNT(*) FILTER (WHERE l.source_pdf LIKE 'goethe-%')::text END AS b1_total,
      CASE WHEN COUNT(*) FILTER (WHERE l.source_pdf = 'goethe-b1') = 0 THEN '0'
        ELSE COUNT(*) FILTER (WHERE l.source_pdf LIKE 'goethe-%' AND m.status IN ('mastered', 'fast_tracked'))::text END AS b1_learned
    FROM lexicon_items l LEFT JOIN user_memory_state m ON m.item_id = l.id
    WHERE l.is_active AND l.content_id IS NOT NULL
  `);
  const x = r.rows[0];
  return {
    a2: { total: Number(x?.a2_total ?? 0), learned: Number(x?.a2_learned ?? 0) },
    b1: { total: Number(x?.b1_total ?? 0), learned: Number(x?.b1_learned ?? 0) },
  };
}
