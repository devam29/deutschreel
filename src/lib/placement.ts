import type { DbClient } from '@/db/client';
import { computeSm2Update } from '@/db/sm2';
import { PLACEMENT_GRAMMAR, type PlacementQuestion } from '@/data/placement-grammar';
import { grammar as grammarContent } from '@/lib/grammar/content';
import { applyLevelToGrammar } from '@/lib/grammar/store';
import { recordMistake } from '@/lib/mistakes';
import { skipReason, toWordCard, type LexiconRow } from '@/lib/mission/quality';
import { resetTodayMissionIfUntouched } from '@/lib/mission/store';
import {
  PLACEMENT_LEVELS,
  type LevelScore,
  type PlacementCheck,
  type PlacementLevel,
  type PlacementOutcome,
  type PlacementResult,
  type PlacementWord,
} from '@/lib/placement-shared';

export { needsQuiz, PLACEMENT_LEVELS, QUIZ_EVERY } from '@/lib/placement-shared';
export type { PlacementCheck, PlacementLevel, PlacementOutcome, PlacementResult, PlacementWord } from '@/lib/placement-shared';

/*
 * Placement check (≈5 min): "Do you know this word?" taps (6 per level that has
 * words: A1.1 → A2.2 for now, B1 later) plus 8 grammar questions up to B1. About 1 in 5 "Yes" taps gets a quick
 * "pick the meaning" check, so the result stays honest.
 *
 * Result: Dev's current level (for grammar bites + new-word order), and the
 * A1 words he clearly knows are fast-tracked, so they come back as reviews
 * (spread over the next weeks) instead of as "new" words.
 */

export const WORDS_PER_LEVEL = 6;
/**
 * A level counts as "solid" when vocab ≥ 60 % and the mixed score ≥ 60 %.
 * Generous on purpose: Dev is rusty, not new. Words he misses below his level
 * still come back as "gaps" (max 4 per mission), so nothing gets lost.
 */
export const SOLID = 0.6;
/** Before any meaning check we assume honesty, like 3 passed checks (so one slip can't sink everything). */
const TRUST_PRIOR = 3;
/** A1 levels with vocab ≥ 80 % are fast-tracked in bulk ("clearly knows"). */
export const CLEARLY_KNOWN = 0.8;
/* ==================== Scoring (pure, tested) ==================== */

export interface WordAnswer {
  level: PlacementLevel;
  known: boolean;
  /** Only for quizzed words: was the meaning right? */
  quizCorrect?: boolean;
}

export interface GrammarAnswer {
  level: PlacementLevel;
  label: string;
  correct: boolean;
}

const pct = (x: number) => Math.round(x * 100);

export function scorePlacement(words: WordAnswer[], grammar: GrammarAnswer[]): PlacementResult {
  const quizzed = words.filter((w) => w.known && w.quizCorrect !== undefined);
  const quizRight = quizzed.filter((w) => w.quizCorrect).length;
  // How far to trust a "Yes" that was NOT checked: the hit rate of the checked ones,
  // smoothed (only ~4 checks happen, so a single slip shouldn't cut every level by 25 %).
  const trust = (quizRight + TRUST_PRIOR) / (quizzed.length + TRUST_PRIOR);

  const perLevel = {} as Record<PlacementLevel, LevelScore>;
  for (const L of PLACEMENT_LEVELS) {
    const ws = words.filter((w) => w.level === L);
    const known = ws.reduce((s, w) => {
      if (!w.known) return s;
      if (w.quizCorrect === undefined) return s + trust;
      return s + (w.quizCorrect ? 1 : 0);
    }, 0);
    const vocab = ws.length ? known / ws.length : 0;
    const gs = grammar.filter((g) => g.level === L);
    const g = gs.length ? gs.filter((x) => x.correct).length / gs.length : null;
    // No words asked at this level (B1 not added yet): grammar is all we know about it.
    const score = ws.length === 0 ? (g ?? 0) : g === null ? vocab : 0.7 * vocab + 0.3 * g;
    perLevel[L] = { vocab, asked: ws.length > 0, grammar: g, score, solid: vocab >= SOLID && score >= SOLID };
  }

  // Current level = the first level that is not solid yet (all solid → B1).
  const level = PLACEMENT_LEVELS.find((L) => !perLevel[L].solid) ?? 'B1';

  // "Rusty" = wrong at or below his level. Missing a topic above it is just "not learned yet".
  const rank = (L: string) => PLACEMENT_LEVELS.indexOf(L as PlacementLevel);
  const weakTopics = grammar.filter((g) => !g.correct && rank(g.level) <= rank(level)).map((g) => g.label);
  const a1 = words.filter((w) => w.level.startsWith('A1'));
  const a1Vocab = a1.length ? (perLevel['A1.1'].vocab * countAt(words, 'A1.1') + perLevel['A1.2'].vocab * countAt(words, 'A1.2')) / a1.length : 0;
  const vocabLine =
    a1Vocab >= 0.9 ? 'A1 vocab is solid' : a1Vocab >= SOLID ? 'A1 vocab mostly fine' : 'some A1 words need a refresh';
  const list = (xs: string[]) => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const grammarLine =
    weakTopics.length === 0
      ? 'grammar looks solid'
      : `${list(weakTopics)} ${weakTopics.length > 1 || /s$/.test(weakTopics[0]) ? 'are' : 'is'} rusty`; // "articles are", "Dativ is"
  const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  // One topic reads well in one sentence ("A1 vocab mostly fine, Dativ is rusty."); more get their own.
  let fridayLine =
    weakTopics.length <= 1
      ? `You're around ${level}. ${sentence(vocabLine)}, ${grammarLine}.`
      : `You're around ${level}. ${sentence(vocabLine)}. ${sentence(grammarLine)}.`;
  if (quizzed.length >= 2 && quizRight / quizzed.length < 0.5) {
    fridayLine += ' And Dev… a few of those "Yes" taps were optimistic. I noticed.';
  }

  return { level, perLevel, weakTopics, quiz: { asked: quizzed.length, correct: quizRight }, vocabLine, grammarLine, fridayLine };
}

function countAt(words: WordAnswer[], L: PlacementLevel) {
  return words.filter((w) => w.level === L).length;
}

/** Human summary for the report / result screen, e.g. "A1.1 92 % · A1.2 83 % …". */
export function formatPerLevel(r: PlacementResult): string {
  return PLACEMENT_LEVELS.map((L) => `${L} ${pct(r.perLevel[L].score)} %`).join(' · ');
}

/* ==================== Database part ==================== */

const ROW_COLUMNS = `
  l.id, u.cefr_level, l.item_type, l.german_text, l.article_or_pos, l.plural_form,
  l.english_meaning, l.hindi_devanagari, l.example_sentence_de, l.example_sentence_en, l.source_pdf, l.ch_note`;

/** Small seeded random generator so a check can be rebuilt the same way in tests. */
function rng(seed: number) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Clean, unseen words per level (same quality filter as missions). */
async function cleanUnseen(db: DbClient, level: string, limit = 400): Promise<LexiconRow[]> {
  const r = await db.query<LexiconRow>(
    `SELECT ${ROW_COLUMNS}
     FROM lexicon_items l
     JOIN curriculum_units u ON u.id = l.unit_id
     LEFT JOIN user_memory_state m ON m.item_id = l.id
     WHERE u.cefr_level = $1 AND l.item_type = 'word' AND (m.item_id IS NULL OR m.status = 'unseen')
       AND l.content_id IS NOT NULL AND l.is_active AND l.source_pdf LIKE 'goethe-%'
     ORDER BY l.frequency_rank ASC, l.id ASC
     LIMIT ${limit}`,
    [level]
  );
  const seen = new Set<string>();
  return r.rows.filter((row) => {
    if (skipReason(row)) return false;
    const key = row.german_text.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function buildPlacementCheck(db: DbClient, seed = Date.now()): Promise<PlacementCheck> {
  const rand = rng(seed);
  const words: PlacementWord[] = [];
  for (const L of PLACEMENT_LEVELS) {
    const pool = await cleanUnseen(db, L);
    const picked = shuffle(pool, rand).slice(0, WORDS_PER_LEVEL);
    for (const row of picked) {
      const card = toWordCard(row);
      const others = shuffle(
        pool.filter((p) => p.id !== row.id && p.english_meaning.trim().toLowerCase() !== card.english.toLowerCase()),
        rand
      )
        .slice(0, 3)
        .map((p) => p.english_meaning.trim());
      if (others.length < 3) continue; // not enough material for a fair meaning check
      const options = shuffle([card.english, ...others], rand);
      words.push({
        itemId: row.id,
        level: L,
        article: card.article,
        german: card.german,
        options,
        correctIndex: options.indexOf(card.english),
      });
    }
  }
  const grammar = PLACEMENT_GRAMMAR.map(({ topicId: _topicId, ...q }) => q);
  return { words, grammar };
}

export interface PlacementSubmission {
  words: { itemId: number; known: boolean; quizChoice?: string }[];
  grammar: { id: string; choiceIndex: number }[];
}

/** Scores a finished check and applies it: level, fast-tracks, weak topics. */
export async function applyPlacement(db: DbClient, sub: PlacementSubmission, now: Date = new Date()): Promise<PlacementOutcome> {
  const ids = [...new Set(sub.words.map((w) => Number(w.itemId)).filter(Number.isInteger))];
  const rows = ids.length
    ? (await db.query<LexiconRow>(
        `SELECT ${ROW_COLUMNS} FROM lexicon_items l JOIN curriculum_units u ON u.id = l.unit_id WHERE l.id = ANY($1::int[])`,
        [ids]
      )).rows
    : [];
  const byId = new Map(rows.map((r) => [r.id, r]));

  const wordAnswers: (WordAnswer & { itemId: number })[] = [];
  for (const w of sub.words) {
    const row = byId.get(Number(w.itemId));
    if (!row || !PLACEMENT_LEVELS.includes(row.cefr_level as PlacementLevel)) continue;
    const quizCorrect =
      w.known && typeof w.quizChoice === 'string'
        ? w.quizChoice.trim() === row.english_meaning.trim()
        : undefined;
    wordAnswers.push({ itemId: row.id, level: row.cefr_level as PlacementLevel, known: Boolean(w.known), quizCorrect });
  }

  const grammarAnswers: (GrammarAnswer & { q: PlacementQuestion })[] = [];
  for (const g of sub.grammar) {
    const q = PLACEMENT_GRAMMAR.find((x) => x.id === g.id);
    if (!q) continue;
    grammarAnswers.push({ level: q.level, label: q.label, correct: g.choiceIndex === q.correctIndex, q });
  }

  const result = scorePlacement(wordAnswers, grammarAnswers);
  const prev = await db.query<{ current_active_level: string }>(`SELECT current_active_level FROM user_stats WHERE id = 1`);

  // 1) Sampled words Dev knows (and didn't fail the meaning check) → fast-tracked.
  const sampledKnown = wordAnswers.filter((w) => w.known && w.quizCorrect !== false).map((w) => w.itemId);
  // 2) A1 levels below his level that he clearly knows → all their clean words fast-tracked too.
  const rank = (L: string) => PLACEMENT_LEVELS.indexOf(L as PlacementLevel);
  const bulkLevels = PLACEMENT_LEVELS.filter(
    (L) => L.startsWith('A1') && rank(L) < rank(result.level) && result.perLevel[L].vocab >= CLEARLY_KNOWN
  );
  // Words he said "No" to (or failed the meaning check) stay new: they are his A1 gaps.
  const missed = new Set(wordAnswers.filter((w) => !w.known || w.quizCorrect === false).map((w) => w.itemId));
  const bulkIds: number[] = [];
  for (const L of bulkLevels) {
    for (const row of await cleanUnseen(db, L, 5000)) if (!missed.has(row.id)) bulkIds.push(row.id);
  }
  const allIds = [...new Set([...sampledKnown, ...bulkIds])];
  const changed = await fastTrackSpread(db, allIds);

  // 3) Wrong grammar answers → rusty topics (taught and drilled first).
  const rusty: string[] = [];
  for (const g of grammarAnswers) {
    if (g.correct || !result.weakTopics.includes(g.label)) continue; // above his level = not a mistake
    const topic = grammarContent().byId.get(g.q.topicId);
    if (!topic) continue;
    rusty.push(topic.id);
    await recordMistake(db, { topicId: topic.id, type: topic.type, label: topic.title }, now);
  }
  await applyLevelToGrammar(db, result.level, rusty, now);

  const outcome: PlacementOutcome = {
    ...result,
    previousLevel: prev.rows[0]?.current_active_level ?? 'A1.1',
    fastTracked: { sampled: sampledKnown.length, bulk: Math.max(0, changed - sampledKnown.length) },
    finishedAt: now.toISOString(),
  };

  await db.query(
    `UPDATE user_stats SET current_active_level = $1, placement_state = 'done', placement_result_json = $2::jsonb, updated_at = NOW()
     WHERE id = 1`,
    [result.level, JSON.stringify(outcome)]
  );
  // Today's mission was built for the old level: rebuild it if Dev hasn't started it yet.
  await resetTodayMissionIfUntouched(db, now);
  return outcome;
}

/**
 * Fast-tracks words with the normal sm2.ts fast-track values, but spreads their
 * next review over 3-28 days, so they come back as a few reviews per day
 * (a gentle check that Dev really knows them) instead of all at once.
 * Only words that are still unseen are changed. Returns how many changed.
 */
export async function fastTrackSpread(db: DbClient, itemIds: number[]): Promise<number> {
  if (itemIds.length === 0) return 0;
  const ft = computeSm2Update(null, 5, 'fast_tracked');
  const days = itemIds.map((_, k) => 3 + (k % 26));
  const r = await db.query<{ item_id: number }>(
    `INSERT INTO user_memory_state (item_id, status, ease_factor, interval_days, repetitions, next_review_at, last_reviewed_at)
     SELECT t.id, 'fast_tracked', $3, $4, $5, NOW() + (t.d || ' days')::interval, NOW()
     FROM unnest($1::int[], $2::int[]) AS t(id, d)
     ON CONFLICT (item_id) DO UPDATE
       SET status = 'fast_tracked', ease_factor = EXCLUDED.ease_factor, interval_days = EXCLUDED.interval_days,
           repetitions = EXCLUDED.repetitions, next_review_at = EXCLUDED.next_review_at,
           last_reviewed_at = NOW(), updated_at = NOW()
       WHERE user_memory_state.status = 'unseen'
     RETURNING item_id`,
    [itemIds, days, ft.ease_factor, ft.interval_days, ft.repetitions]
  );
  return r.rows.length;
}

export async function skipPlacement(db: DbClient): Promise<void> {
  await db.query(`UPDATE user_stats SET placement_state = 'skipped', updated_at = NOW() WHERE id = 1 AND placement_state IS NULL`);
}
