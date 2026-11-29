import crypto from 'node:crypto';
import type { DbClient } from '@/db/client';
import { computeSm2Update } from '@/db/sm2';
import { activeMistakes, recordMistake, recordRight, type MistakeType } from '@/lib/mistakes';
import { plain } from './diff';
import { strictnessFor, type Fix } from './types';

/*
 * Mistakes Friday finds in Roleplay and Write become
 *   1. a row in `mistakes` (counted, drives her strictness), and
 *   2. an SRS review: either the existing word card (wrong article, plural,
 *      spelling of a word from the lists) or a "fix card" with the corrected
 *      sentence.
 */

export const FIX_TYPES = ['article', 'case', 'verb', 'word order', 'preposition', 'adjective', 'plural', 'spelling', 'word choice'];
export const MAX_FIXES = 8;
/** Mistake types that can point at one word on the lists. */
const WORD_TYPES = new Set<MistakeType>(['article', 'plural', 'spelling', 'vocab']);
const FIX_UNIT_ORDER = 2000;

export interface RawFix {
  wrong?: string;
  right?: string;
  /** The whole corrected sentence. */
  sentence?: string;
  /** English meaning of the corrected sentence. */
  english?: string;
  reason?: string;
  type?: string;
  /** Dictionary form with article if the mistake is about one word, e.g. "die Tasche". */
  word?: string;
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Puts a card back into learning (due in 12 hours), exactly like tapping "Again". No XP. */
export async function scheduleAgain(db: DbClient, itemId: number, now: Date = new Date()): Promise<void> {
  const cur = await db.query<{ status: 'unseen' | 'learning' | 'fast_tracked' | 'mastered'; ease_factor: number; interval_days: number; repetitions: number; mistake_count: number }>(
    `SELECT status, ease_factor, interval_days, repetitions, mistake_count FROM user_memory_state WHERE item_id = $1`,
    [itemId]
  );
  const next = computeSm2Update(cur.rows[0], 1, 'again');
  // sm2.ts counts 12 hours from the real clock; keep the same gap from `now` so tests can set the time.
  const due = new Date(now.getTime() + 12 * 3600 * 1000);
  await db.query(
    `INSERT INTO user_memory_state (item_id, status, ease_factor, interval_days, repetitions, next_review_at, mistake_count, last_reviewed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (item_id) DO UPDATE SET status = EXCLUDED.status, ease_factor = EXCLUDED.ease_factor,
       interval_days = EXCLUDED.interval_days, repetitions = EXCLUDED.repetitions,
       next_review_at = EXCLUDED.next_review_at, mistake_count = EXCLUDED.mistake_count,
       last_reviewed_at = NOW(), updated_at = NOW()`,
    [itemId, next.status, next.ease_factor, next.interval_days, next.repetitions, due.toISOString(), next.mistake_count]
  );
}

async function findWordItem(db: DbClient, word: string): Promise<{ id: number; german_text: string } | null> {
  const r = await db.query<{ id: number; german_text: string }>(
    `SELECT id, german_text FROM lexicon_items
     WHERE content_id IS NOT NULL AND is_active AND lower(german_text) = lower($1) ORDER BY id LIMIT 1`,
    [word]
  );
  return r.rows[0] ?? null;
}

async function fixUnit(db: DbClient): Promise<number> {
  const level = (await db.query<{ current_active_level: string }>(`SELECT current_active_level FROM user_stats WHERE id = 1`)).rows[0]
    ?.current_active_level ?? 'A1.1';
  const r = await db.query<{ id: number }>(
    `INSERT INTO curriculum_units (cefr_level, unit_order, title, hindi_subtitle, summary, source_pdf, unlocked)
     VALUES ($1, $2, $3, '', 'Sentences Friday corrected for you', 'friday', TRUE)
     ON CONFLICT (cefr_level, unit_order) DO UPDATE SET title = EXCLUDED.title
     RETURNING id`,
    [level, FIX_UNIT_ORDER, "Friday's fixes"]
  );
  return r.rows[0].id;
}

async function upsertFixCard(
  db: DbClient,
  card: { sentence: string; english: string; wrong: string; note: string; type: string }
): Promise<number> {
  const key = `friday:${crypto.createHash('sha1').update(plain(card.sentence)).digest('hex').slice(0, 20)}`;
  const r = await db.query<{ id: number }>(
    `INSERT INTO lexicon_items (unit_id, item_type, german_text, article_or_pos, english_meaning, hindi_bridge_note,
       frequency_rank, source_pdf, normalized_key, fix_wrong, fix_note, fix_type)
     VALUES ($1, 'sentence', $2, 'correction', $3, '', 100000, 'friday', $4, $5, $6, $7)
     ON CONFLICT (normalized_key) DO UPDATE SET english_meaning = EXCLUDED.english_meaning,
       fix_wrong = EXCLUDED.fix_wrong, fix_note = EXCLUDED.fix_note, fix_type = EXCLUDED.fix_type, is_active = TRUE
     RETURNING id`,
    [await fixUnit(db), card.sentence, card.english, key, card.wrong, card.note, card.type]
  );
  return r.rows[0].id;
}

/** A kind counts as "right" only if the same message has no correction of that kind. */
async function saveRights(db: DbClient, fixes: unknown, gotRight: unknown, now: Date): Promise<void> {
  if (!Array.isArray(gotRight)) return;
  const wrong = new Set((Array.isArray(fixes) ? (fixes as RawFix[]) : []).map((f) => text(f?.type, 20).toLowerCase()));
  const right = new Set(gotRight.map((t) => text(t, 20).toLowerCase()));
  for (const t of right) {
    if (!FIX_TYPES.includes(t) || t === 'word choice' || wrong.has(t)) continue;
    await recordRight(db, { type: t as MistakeType }, now);
  }
}

/**
 * Checks the AI's corrections against what Dev actually wrote, saves the real
 * ones, and returns them for the "small fixes" card. `gotRight` = kinds of
 * grammar the AI saw him use correctly (3 in a row cool a mistake down).
 */
export async function saveFixes(
  db: DbClient,
  raw: unknown,
  userText: string,
  now: Date = new Date(),
  gotRight: unknown = []
): Promise<Fix[]> {
  await saveRights(db, raw, gotRight, now);
  if (!Array.isArray(raw)) return [];
  const said = ` ${plain(userText)} `;
  const done = new Set<string>();
  const scheduled = new Set<number>();
  const out: Fix[] = [];

  for (const r of raw as RawFix[]) {
    if (out.length >= MAX_FIXES) break;
    const wrong = text(r?.wrong, 200);
    const right = text(r?.right, 200);
    const reason = text(r?.reason, 240);
    if (!wrong || !right || wrong === right) continue;
    // The AI must quote something Dev really wrote (whole words).
    if (!plain(wrong) || !said.includes(` ${plain(wrong)} `)) continue;
    const key = `${wrong}>${right}`;
    if (done.has(key)) continue;
    done.add(key);

    const rawType = text(r.type, 20).toLowerCase();
    const shownType = FIX_TYPES.includes(rawType) ? rawType : 'word choice';
    const type = (shownType === 'word choice' ? 'vocab' : shownType) as MistakeType;
    const fix: Fix = { wrong, right, reason, type: shownType, saved: null };

    // Only capitals or punctuation differ: show it, but don't fill the reviews with it.
    if (plain(wrong) === plain(right)) {
      out.push(fix);
      continue;
    }

    const word = text(r.word, 60);
    const item = word && WORD_TYPES.has(type) ? await findWordItem(db, word) : null;
    if (item) {
      await recordMistake(db, { itemId: item.id, type, label: item.german_text }, now);
      if (!scheduled.has(item.id)) await scheduleAgain(db, item.id, now);
      scheduled.add(item.id);
      fix.saved = 'word';
    } else {
      const sentence = text(r.sentence, 200) || right;
      const cardId = await upsertFixCard(db, {
        sentence,
        english: text(r.english, 200) || `Correct this: ${wrong}`,
        wrong,
        note: reason,
        type,
      });
      if (!scheduled.has(cardId)) await scheduleAgain(db, cardId, now);
      scheduled.add(cardId);
      // One row per mistake type ("topic:friday:case"): its count drives Friday's strictness.
      await recordMistake(db, { topicId: 'friday', type, label: `${wrong} → ${right}` }, now);
      fix.saved = 'card';
    }
    // Count per mistake type; a word-choice slip on a known word counts for that word.
    const active = await activeMistakes(db, now);
    fix.count = type === 'vocab' && item ? (active.byItem.get(item.id) ?? 1) : (active.byType.get(type) ?? 1);
    fix.strictness = strictnessFor(fix.count);
    if (fix.strictness === 'firm') fix.typeThis = right;
    out.push(fix);
  }
  return out;
}
