import type { DbClient } from '@/db/client';

/*
 * Mistake counter (foundation for Friday in step 5).
 * One row per (word or grammar topic) + mistake type; repeats increment `count`.
 */

export type MistakeType =
  | 'vocab'
  | 'article'
  | 'case'
  | 'word order'
  | 'verb'
  | 'preposition'
  | 'adjective'
  | 'listening'
  // from Friday's corrections
  | 'plural'
  | 'spelling';

/** Grammar Lab category → mistake type. */
export function mistakeTypeForCategory(category: string): MistakeType {
  switch (category) {
    case 'Cases & Articles':
      return 'case';
    case 'Sentence Structure':
      return 'word order';
    case 'Verbs & Tenses':
      return 'verb';
    case 'Prepositions':
      return 'preposition';
    default:
      return 'adjective';
  }
}

export async function recordMistake(
  db: DbClient,
  m: { itemId?: number | null; topicId?: string | null; type: MistakeType; label: string }
): Promise<number> {
  const key = m.itemId ? `item:${m.itemId}:${m.type}` : `topic:${m.topicId}:${m.type}`;
  const res = await db.query<{ count: number }>(
    `INSERT INTO mistakes (mistake_key, item_id, topic_id, mistake_type, label)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (mistake_key)
     DO UPDATE SET count = mistakes.count + 1, last_seen = NOW(), label = EXCLUDED.label
     RETURNING count`,
    [key, m.itemId ?? null, m.topicId ?? null, m.type, m.label]
  );
  return Number(res.rows[0]?.count ?? 1);
}
