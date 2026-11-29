import type { DbClient } from '@/db/client';

/*
 * Mistakes, twice:
 *   `mistakes`        one row per (word or grammar topic) + type with a lifetime count and a label
 *   `mistake_events`  every wrong AND right answer with its time
 *
 * Friday's strictness is worked out from the EVENTS, so that old slips fade:
 *   - only the last 30 days count, and
 *   - 3 right answers in a row wipe the slate ("cooled down") for that word or type.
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

export const MISTAKE_WINDOW_DAYS = 30;
export const COOL_DOWN_RIGHT = 3;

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

/** Mistakes that still count, from answers listed oldest first. */
export function activeCount(answers: { correct: boolean }[]): number {
  let wrong = 0;
  let rightInRow = 0;
  for (const a of answers) {
    if (a.correct) {
      rightInRow += 1;
      if (rightInRow >= COOL_DOWN_RIGHT) wrong = 0;
    } else {
      rightInRow = 0;
      wrong += 1;
    }
  }
  return wrong;
}

async function addEvent(db: DbClient, type: MistakeType, itemId: number | null, correct: boolean, now: Date): Promise<void> {
  await db.query(`INSERT INTO mistake_events (mistake_type, item_id, correct, at) VALUES ($1, $2, $3, $4)`, [
    type,
    itemId,
    correct,
    now.toISOString(),
  ]);
}

export async function recordMistake(
  db: DbClient,
  m: { itemId?: number | null; topicId?: string | null; type: MistakeType; label: string },
  now: Date = new Date()
): Promise<void> {
  const key = m.itemId ? `item:${m.itemId}:${m.type}` : `topic:${m.topicId}:${m.type}`;
  await db.query(
    `INSERT INTO mistakes (mistake_key, item_id, topic_id, mistake_type, label)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (mistake_key)
     DO UPDATE SET count = mistakes.count + 1, last_seen = NOW(), label = EXCLUDED.label`,
    [key, m.itemId ?? null, m.topicId ?? null, m.type, m.label]
  );
  await addEvent(db, m.type, m.itemId ?? null, false, now);
}

/** A right answer on a word or grammar type (it can cool an earlier mistake down). */
export async function recordRight(
  db: DbClient,
  r: { type: MistakeType; itemId?: number | null },
  now: Date = new Date()
): Promise<void> {
  await addEvent(db, r.type, r.itemId ?? null, true, now);
}

export interface ActiveMistakes {
  /** Per word (any type of mistake on it). */
  byItem: Map<number, number>;
  /** Per mistake type, over all words and topics. */
  byType: Map<MistakeType, number>;
}

export async function activeMistakes(db: DbClient, now: Date = new Date()): Promise<ActiveMistakes> {
  const since = new Date(now.getTime() - MISTAKE_WINDOW_DAYS * 86_400_000).toISOString();
  const r = await db.query<{ mistake_type: MistakeType; item_id: number | null; correct: boolean }>(
    `SELECT mistake_type, item_id, correct FROM mistake_events WHERE at >= $1 ORDER BY at, id`,
    [since]
  );
  const items = new Map<number, { correct: boolean }[]>();
  const types = new Map<MistakeType, { correct: boolean }[]>();
  for (const e of r.rows) {
    if (e.item_id !== null) {
      const id = Number(e.item_id);
      items.set(id, [...(items.get(id) ?? []), e]);
    }
    types.set(e.mistake_type, [...(types.get(e.mistake_type) ?? []), e]);
  }
  const count = <K,>(m: Map<K, { correct: boolean }[]>) => new Map([...m].map(([k, v]) => [k, activeCount(v)]));
  return { byItem: count(items), byType: count(types) };
}
