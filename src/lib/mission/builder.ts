import type { DbClient } from '@/db/client';
import { ALL_GRAMMAR_TOPICS, type GrammarTopicFull } from '@/data/grammar-curriculum';
import { STARTER_CARDS } from '@/data/curriculum';
import { learningDate } from '@/lib/zurich-date';
import type { EarCheckCard } from '@/types';
import { planNewWordRepeats } from './learning';
import { emptySkipCounts, fold, reviewSkipReason, skipReason, toWordCard, type LexiconRow, type SkipReason } from './quality';
import type { GrammarDrill, ListenOption, MissionBuildStats, MissionStep, SkipCounts } from './types';

/* ==================== Settings ==================== */

export const MAX_REVIEWS = 20;
export const NEW_PER_DAY = 12; // Dev's pace for A2 by mid-Feb
export const MAX_DRILLS = 3;
/** Words from below Dev's level that he hasn't learned yet ("gaps"), mixed in per mission. */
export const MAX_GAPS_PER_MISSION = 4;
/** Mix topics: at most this many new words from one topic in a mission. */
export const MAX_NEW_PER_TOPIC = 3;
export const LEVEL_ORDER = ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1'] as const;
/** A repeat card is quicker than a first look: see it, recall, rate. */
export const REPEAT_SECONDS = 12;

/** Seconds per step, used for the time estimate shown on Today. */
export const STEP_SECONDS: Record<MissionStep['kind'], number> = {
  review: 20,
  new: 45,
  'grammar-intro': 60,
  'grammar-drill': 30,
  listen: 45,
};

/* ==================== Pure helpers (tested in tests/mission-builder.test.ts) ==================== */

export interface SelectResult {
  picked: LexiconRow[];
  skipped: SkipCounts;
  scanned: number;
}

/**
 * Walks candidates in order and keeps the first `n` good ones.
 * `seenHeadwords` (folded German text) prevents the same word twice.
 */
export function selectItems(
  rows: LexiconRow[],
  n: number,
  seenHeadwords: Set<string> = new Set(),
  check: (row: LexiconRow) => SkipReason | null = skipReason,
  /** Words already picked per topic. When given, a topic never goes above MAX_NEW_PER_TOPIC. */
  topicCounts?: Map<string, number>
): SelectResult {
  const picked: LexiconRow[] = [];
  const skipped = emptySkipCounts();
  let scanned = 0;
  for (const row of rows) {
    if (picked.length >= n) break;
    scanned += 1;
    const reason = check(row);
    if (reason) {
      skipped[reason] += 1;
      continue;
    }
    const key = fold(row.german_text.trim());
    if (seenHeadwords.has(key)) {
      skipped.duplicate += 1;
      continue;
    }
    if (topicCounts && row.topic) {
      // Full topic: leave the word for another day (not "seen", not a quality skip).
      const used = topicCounts.get(row.topic) ?? 0;
      if (used >= MAX_NEW_PER_TOPIC) continue;
      topicCounts.set(row.topic, used + 1);
    }
    seenHeadwords.add(key);
    picked.push(row);
  }
  return { picked, skipped, scanned };
}

export function addSkips(a: SkipCounts, b: SkipCounts): SkipCounts {
  return {
    hindiPlaceholder: a.hindiPlaceholder + b.hindiPlaceholder,
    templateScript: a.templateScript + b.templateScript,
    exampleMissingWord: a.exampleMissingWord + b.exampleMissingWord,
    brokenMeaning: a.brokenMeaning + b.brokenMeaning,
    placeholderExample: a.placeholderExample + b.placeholderExample,
    duplicate: a.duplicate + b.duplicate,
  };
}

/**
 * Grammar topic at Dev's level. Prefers the topic with the most mistakes;
 * otherwise rotates to the topic least recently used in past missions.
 */
export function pickGrammarTopic(
  topics: GrammarTopicFull[],
  level: string,
  mistakesByTopic: Map<string, number>,
  recentTopicIds: string[] // most recent first
): { topic: GrammarTopicFull; reason: 'mistakes' | 'rotation' } | null {
  const atLevel = topics.filter((t) => t.level === level && t.drills.length > 0);
  const pool = atLevel.length > 0 ? atLevel : topics.filter((t) => t.drills.length > 0);
  if (pool.length === 0) return null;

  // Weak topics may come from Dev's level OR below (e.g. a rusty Dativ for an A2 learner).
  const rank = (l: string) => LEVEL_ORDER.indexOf(l as (typeof LEVEL_ORDER)[number]);
  const weakPool = topics.filter((t) => t.drills.length > 0 && rank(t.level) <= rank(level));
  const withMistakes = (weakPool.length ? weakPool : pool)
    .map((t) => ({ t, n: mistakesByTopic.get(t.id) ?? 0 }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  // Don't drill the same weak topic two days in a row.
  const weak = withMistakes.find((x) => x.t.id !== recentTopicIds[0]);
  if (weak) return { topic: weak.t, reason: 'mistakes' };

  const neverUsed = pool.find((t) => !recentTopicIds.includes(t.id));
  if (neverUsed) return { topic: neverUsed, reason: 'rotation' };
  // All used: pick the one used longest ago.
  const byAge = [...pool].sort((a, b) => recentTopicIds.indexOf(b.id) - recentTopicIds.indexOf(a.id));
  return { topic: byAge[0], reason: 'rotation' };
}

export function pickDrills(topic: GrammarTopicFull, max = MAX_DRILLS): GrammarDrill[] {
  return topic.drills.slice(0, Math.max(1, max)).map((d) => ({
    id: d.id,
    promptDe: d.promptDe,
    promptEn: d.promptEn,
    options: d.options,
    correctIndex: d.correctIndex,
    explanationEn: d.explanationEn,
  }));
}

/**
 * Stable shuffle: same seed → same order (no jumping on reload), different
 * seeds → the right answer lands in different places. The hand-written
 * listening cards always list the right answer first, so this matters.
 */
export function rotateBySeed<T>(items: T[], seed: string): T[] {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const shift = items.length ? h % items.length : 0;
  return [...items.slice(shift), ...items.slice(0, shift)];
}

/** Levels for new words: Dev's level and above (in order), and the "gap" levels below it. */
export function splitLevels(level: string): { primaryLevels: string[]; gapLevels: string[] } {
  const idx = Math.max(0, LEVEL_ORDER.indexOf(level as (typeof LEVEL_ORDER)[number]));
  return { primaryLevels: LEVEL_ORDER.slice(idx), gapLevels: LEVEL_ORDER.slice(0, idx) };
}

/** Spreads the gap words evenly between the words at Dev's level: m m g m m g … */
export function mixNewWords<T>(main: T[], gaps: T[]): T[] {
  if (gaps.length === 0) return main;
  if (main.length === 0) return gaps;
  const every = Math.max(1, Math.floor(main.length / gaps.length));
  const out: T[] = [];
  let g = 0;
  main.forEach((m, i) => {
    out.push(m);
    if (g < gaps.length && (i + 1) % every === 0) out.push(gaps[g++]);
  });
  while (g < gaps.length) out.push(gaps[g++]);
  return out;
}

export function estimateMinutes(steps: MissionStep[]): number {
  const sec = steps.reduce((s, st) => s + (st.kind === 'review' && st.learn ? REPEAT_SECONDS : STEP_SECONDS[st.kind]), 0);
  return Math.max(1, Math.round(sec / 60));
}

export function assembleSteps(parts: {
  reviews: LexiconRow[];
  newItems: LexiconRow[];
  topic: GrammarTopicFull | null;
  drills: GrammarDrill[];
  listen: Extract<MissionStep, { kind: 'listen' }> | null;
}): MissionStep[] {
  const steps: MissionStep[] = [];
  for (const r of parts.reviews) steps.push({ kind: 'review', word: toWordCard(r) });
  for (const r of parts.newItems) {
    steps.push({ kind: 'new', word: toWordCard(r), canFastTrack: r.cefr_level.startsWith('A1') });
  }
  if (parts.topic) {
    const t = parts.topic;
    steps.push({
      kind: 'grammar-intro',
      topicId: t.id,
      category: t.category,
      title: t.title,
      rule: t.englishRule,
      hindiBridge: t.hindiParallel,
      examples: t.examples.slice(0, 2).map((e) => ({ de: e.de, en: e.en })),
    });
    for (const d of parts.drills) {
      steps.push({ kind: 'grammar-drill', topicId: t.id, category: t.category, topicTitle: t.title, drill: d });
    }
  }
  if (parts.listen) steps.push(parts.listen);
  return steps;
}

/** The hand-written ear-check cards, in level order. */
export function starterListenSteps(): Extract<MissionStep, { kind: 'listen' }>[] {
  return STARTER_CARDS.filter((c): c is EarCheckCard => c.kind === 'ear-check').map((c) => ({
    kind: 'listen',
    sourceId: c.id,
    itemId: null,
    audioText: c.spokenGerman,
    options: c.options.map((o) => ({ id: o.id, en: o.en, isCorrect: o.isCorrect })),
  }));
}

/* ==================== Database part ==================== */

const ROW_COLUMNS = `
  l.id, u.cefr_level, l.item_type, l.german_text, l.article_or_pos, l.plural_form,
  l.english_meaning, l.hindi_devanagari, l.example_sentence_de, l.example_sentence_en, l.source_pdf, l.ch_note,
  l.topics->>0 AS topic, l.fix_wrong, l.fix_note, l.fix_type`;

export interface BuiltMission {
  steps: MissionStep[];
  estimatedMinutes: number;
  stats: MissionBuildStats;
}

export async function buildMission(db: DbClient, now: Date = new Date()): Promise<BuiltMission> {
  const nowIso = now.toISOString();

  // ---- Previous missions (for rotation of grammar + listening) ----
  const prev = await db.query<{ steps_json: MissionStep[] }>(
    `SELECT steps_json FROM missions ORDER BY mission_date DESC LIMIT 30`
  );
  const recentTopicIds: string[] = [];
  const usedListen = new Set<string>();
  for (const m of prev.rows) {
    for (const s of m.steps_json ?? []) {
      if (s.kind === 'grammar-intro' && !recentTopicIds.includes(s.topicId)) recentTopicIds.push(s.topicId);
      if (s.kind === 'listen') usedListen.add(s.sourceId);
    }
  }

  // ---- a) Reviews: due now, most overdue first ----
  const dueCount = await db.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM user_memory_state m JOIN lexicon_items l ON l.id = m.item_id
     WHERE m.status IN ('learning','mastered','fast_tracked') AND m.next_review_at <= $1 AND l.is_active`,
    [nowIso]
  );
  const dueRows = await db.query<LexiconRow>(
    `SELECT ${ROW_COLUMNS}
     FROM user_memory_state m
     JOIN lexicon_items l ON l.id = m.item_id
     JOIN curriculum_units u ON u.id = l.unit_id
     WHERE m.status IN ('learning','mastered','fast_tracked') AND m.next_review_at <= $1 AND l.is_active
     ORDER BY m.next_review_at ASC, l.id ASC
     LIMIT 300`,
    [nowIso]
  );
  const seen = new Set<string>();
  const reviewSel = selectItems(dueRows.rows, MAX_REVIEWS, seen, reviewSkipReason);

  // Headwords Dev already studied must not come back as "new".
  const known = await db.query<{ german_text: string }>(
    `SELECT l.german_text FROM user_memory_state m JOIN lexicon_items l ON l.id = m.item_id
     WHERE m.status <> 'unseen' AND l.is_active`
  );
  for (const k of known.rows) seen.add(fold(k.german_text.trim()));

  // ---- b) New words: Dev's level first, plus up to 4 "gaps" from below it ----
  const statsRow = await db.query<{ current_active_level: string }>(
    `SELECT current_active_level FROM user_stats WHERE id = 1`
  );
  const level = statsRow.rows[0]?.current_active_level ?? 'A1.1';
  const { primaryLevels, gapLevels } = splitLevels(level);
  let newSkipped = emptySkipCounts();
  let newScanned = 0;
  const PAGE = 400;
  const pickFrom = async (levels: string[], n: number, topics?: Map<string, number>): Promise<LexiconRow[]> => {
    let picked: LexiconRow[] = [];
    if (levels.length === 0 || n <= 0) return picked;
    for (let offset = 0; picked.length < n; offset += PAGE) {
      const page = await db.query<LexiconRow>(
        `SELECT ${ROW_COLUMNS}
         FROM lexicon_items l
         JOIN curriculum_units u ON u.id = l.unit_id
         LEFT JOIN user_memory_state m ON m.item_id = l.id
         WHERE (m.item_id IS NULL OR m.status = 'unseen')
           AND l.item_type IN ('word', 'phrase')
           AND l.content_id IS NOT NULL AND l.is_active
           AND u.cefr_level = ANY($1::text[])
         ORDER BY array_position($1::text[], u.cefr_level),
           -- Goethe and Swiss words are numbered separately: compare how far down its OWN list
           -- each word is, so the small Swiss list is spread out instead of coming all at once.
           percent_rank() OVER (PARTITION BY u.cefr_level, l.source_pdf = 'ch-layer' ORDER BY l.frequency_rank),
           u.unit_order ASC, l.id ASC
         LIMIT ${PAGE} OFFSET ${offset}`,
        [levels]
      );
      if (page.rows.length === 0) break;
      const sel = selectItems(page.rows, n - picked.length, seen, skipReason, topics);
      picked = picked.concat(sel.picked);
      newSkipped = addSkips(newSkipped, sel.skipped);
      newScanned += sel.scanned;
    }
    return picked;
  };
  // One topic counter for the whole mission: gaps and level words share the limit of 3 per topic.
  const topics = new Map<string, number>();
  const gaps = await pickFrom(gapLevels, MAX_GAPS_PER_MISSION, topics);
  const main = await pickFrom(primaryLevels, NEW_PER_DAY - gaps.length, topics);
  // If Dev's level runs out of words, fill up with more gaps.
  gaps.push(...(await pickFrom(gapLevels, NEW_PER_DAY - gaps.length - main.length, topics)));
  // Only when no other topic has words left may a topic go above the limit (a short mission is worse).
  main.push(...(await pickFrom([...primaryLevels, ...gapLevels], NEW_PER_DAY - gaps.length - main.length)));
  const newPicked = mixNewWords(main, gaps);

  // ---- c) Grammar bite at Dev's level (weak topics from below his level allowed) ----
  const mistakeRows = await db.query<{ topic_id: string; total: string }>(
    `SELECT topic_id, SUM(count)::text AS total FROM mistakes WHERE topic_id IS NOT NULL GROUP BY topic_id`
  );
  const mistakesByTopic = new Map(mistakeRows.rows.map((r) => [r.topic_id, Number(r.total)]));
  const grammar = pickGrammarTopic(ALL_GRAMMAR_TOPICS, level, mistakesByTopic, recentTopicIds);

  // ---- d) Listening: hand-written ear-checks first, then sentences Dev already knows ----
  const starter = starterListenSteps().find((s) => !usedListen.has(s.sourceId)) ?? null;
  let listen: Extract<MissionStep, { kind: 'listen' }> | null = starter
    ? { ...starter, options: rotateBySeed(starter.options, `${starter.sourceId}:${learningDate(now)}`) }
    : null;
  let listenSource: MissionBuildStats['listenSource'] = listen ? 'starter' : 'none';
  if (!listen) {
    const pool = await db.query<LexiconRow>(
      `SELECT ${ROW_COLUMNS}
       FROM user_memory_state m
       JOIN lexicon_items l ON l.id = m.item_id
       JOIN curriculum_units u ON u.id = l.unit_id
       WHERE m.status <> 'unseen' AND l.is_active AND l.example_sentence_de <> '' AND l.example_sentence_en <> ''
       ORDER BY m.last_reviewed_at DESC NULLS LAST
       LIMIT 60`
    );
    const good = pool.rows.filter((r) => !skipReason(r));
    const target = good.find((r) => !usedListen.has(`item-${r.id}`));
    const wrong = good.filter((r) => target && r.id !== target.id && r.example_sentence_en !== target.example_sentence_en);
    if (target && wrong.length >= 2) {
      const raw: ListenOption[] = [
        { id: `opt-${target.id}`, en: target.example_sentence_en, isCorrect: true },
        { id: `opt-${wrong[0].id}`, en: wrong[0].example_sentence_en, isCorrect: false },
        { id: `opt-${wrong[1].id}`, en: wrong[1].example_sentence_en, isCorrect: false },
      ];
      listen = {
        kind: 'listen',
        sourceId: `item-${target.id}`,
        itemId: target.id,
        audioText: target.example_sentence_de,
        options: rotateBySeed(raw, `item-${target.id}:${learningDate(now)}`),
      };
      listenSource = 'lexicon';
    }
  }

  const baseSteps = assembleSteps({
    reviews: reviewSel.picked,
    newItems: newPicked,
    topic: grammar?.topic ?? null,
    drills: grammar ? pickDrills(grammar.topic) : [],
    listen,
  });
  // Every new word gets its two learning-step repeats planned in (see learning.ts).
  const steps = planNewWordRepeats(baseSteps);

  return {
    steps,
    estimatedMinutes: estimateMinutes(steps),
    stats: {
      newSkipped,
      newScanned,
      reviewSkipped: reviewSel.skipped,
      reviewsDueTotal: Number(dueCount.rows[0]?.cnt ?? 0),
      grammarReason: grammar?.reason ?? 'rotation',
      listenSource,
    },
  };
}
