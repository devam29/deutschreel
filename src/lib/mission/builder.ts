import type { DbClient } from '@/db/client';
import { ALL_GRAMMAR_TOPICS, type GrammarTopicFull } from '@/data/grammar-curriculum';
import { STARTER_CARDS } from '@/data/curriculum';
import { zurichDate } from '@/lib/zurich-date';
import type { EarCheckCard } from '@/types';
import { emptySkipCounts, fold, reviewSkipReason, skipReason, toWordCard, type LexiconRow, type SkipReason } from './quality';
import type { GrammarDrill, ListenOption, MissionBuildStats, MissionStep, SkipCounts } from './types';

/* ==================== Settings ==================== */

export const MAX_REVIEWS = 20;
export const NEW_PER_DAY = 12; // Dev's pace for A2 by mid-Feb
export const MAX_DRILLS = 3;
const NEW_LEVEL_ORDER = ['A1.1', 'A1.2', 'A2.1', 'A2.2'];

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
  check: (row: LexiconRow) => SkipReason | null = skipReason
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

  const withMistakes = pool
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

export function estimateMinutes(steps: MissionStep[]): number {
  const sec = steps.reduce((s, st) => s + STEP_SECONDS[st.kind], 0);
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
  l.english_meaning, l.hindi_devanagari, l.example_sentence_de, l.example_sentence_en, l.source_pdf`;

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
    `SELECT COUNT(*)::text AS cnt FROM user_memory_state
     WHERE status IN ('learning','mastered','fast_tracked') AND next_review_at <= $1`,
    [nowIso]
  );
  const dueRows = await db.query<LexiconRow>(
    `SELECT ${ROW_COLUMNS}
     FROM user_memory_state m
     JOIN lexicon_items l ON l.id = m.item_id
     JOIN curriculum_units u ON u.id = l.unit_id
     WHERE m.status IN ('learning','mastered','fast_tracked') AND m.next_review_at <= $1
     ORDER BY m.next_review_at ASC, l.id ASC
     LIMIT 300`,
    [nowIso]
  );
  const seen = new Set<string>();
  const reviewSel = selectItems(dueRows.rows, MAX_REVIEWS, seen, reviewSkipReason);

  // Headwords Dev already studied must not come back as "new".
  const known = await db.query<{ german_text: string }>(
    `SELECT l.german_text FROM user_memory_state m JOIN lexicon_items l ON l.id = m.item_id
     WHERE m.status <> 'unseen'`
  );
  for (const k of known.rows) seen.add(fold(k.german_text.trim()));

  // ---- b) New words: A1 first, then A2; page through until 12 good ones ----
  let newPicked: LexiconRow[] = [];
  let newSkipped = emptySkipCounts();
  let newScanned = 0;
  const PAGE = 400;
  for (let offset = 0; newPicked.length < NEW_PER_DAY; offset += PAGE) {
    const page = await db.query<LexiconRow>(
      `SELECT ${ROW_COLUMNS}
       FROM lexicon_items l
       JOIN curriculum_units u ON u.id = l.unit_id
       LEFT JOIN user_memory_state m ON m.item_id = l.id
       WHERE (m.item_id IS NULL OR m.status = 'unseen')
         AND l.item_type IN ('word', 'phrase')
         AND u.cefr_level IN ('A1.1', 'A1.2', 'A2.1', 'A2.2')
       ORDER BY
         CASE u.cefr_level WHEN 'A1.1' THEN 1 WHEN 'A1.2' THEN 2 WHEN 'A2.1' THEN 3 ELSE 4 END,
         u.unit_order ASC, l.frequency_rank ASC, l.id ASC
       LIMIT ${PAGE} OFFSET ${offset}`
    );
    if (page.rows.length === 0) break;
    const sel = selectItems(page.rows, NEW_PER_DAY - newPicked.length, seen);
    newPicked = newPicked.concat(sel.picked);
    newSkipped = addSkips(newSkipped, sel.skipped);
    newScanned += sel.scanned;
  }

  // ---- c) Grammar bite at Dev's level ----
  const stats = await db.query<{ current_active_level: string }>(
    `SELECT current_active_level FROM user_stats WHERE id = 1`
  );
  const level = stats.rows[0]?.current_active_level ?? 'A1.1';
  const mistakeRows = await db.query<{ topic_id: string; total: string }>(
    `SELECT topic_id, SUM(count)::text AS total FROM mistakes WHERE topic_id IS NOT NULL GROUP BY topic_id`
  );
  const mistakesByTopic = new Map(mistakeRows.rows.map((r) => [r.topic_id, Number(r.total)]));
  const grammar = pickGrammarTopic(ALL_GRAMMAR_TOPICS, level, mistakesByTopic, recentTopicIds);

  // ---- d) Listening: hand-written ear-checks first, then sentences Dev already knows ----
  const starter = starterListenSteps().find((s) => !usedListen.has(s.sourceId)) ?? null;
  let listen: Extract<MissionStep, { kind: 'listen' }> | null = starter
    ? { ...starter, options: rotateBySeed(starter.options, `${starter.sourceId}:${zurichDate(now)}`) }
    : null;
  let listenSource: MissionBuildStats['listenSource'] = listen ? 'starter' : 'none';
  if (!listen) {
    const pool = await db.query<LexiconRow>(
      `SELECT ${ROW_COLUMNS}
       FROM user_memory_state m
       JOIN lexicon_items l ON l.id = m.item_id
       JOIN curriculum_units u ON u.id = l.unit_id
       WHERE m.status <> 'unseen' AND l.example_sentence_de <> '' AND l.example_sentence_en <> ''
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
        options: rotateBySeed(raw, `item-${target.id}:${zurichDate(now)}`),
      };
      listenSource = 'lexicon';
    }
  }

  const steps = assembleSteps({
    reviews: reviewSel.picked,
    newItems: newPicked,
    topic: grammar?.topic ?? null,
    drills: grammar ? pickDrills(grammar.topic) : [],
    listen,
  });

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
