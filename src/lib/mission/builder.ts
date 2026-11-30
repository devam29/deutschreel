import type { DbClient } from '@/db/client';
import { STARTER_CARDS } from '@/data/curriculum';
import { grammar } from '@/lib/grammar/content';
import { pickLesson } from '@/lib/grammar/srs';
import { drillHistory, loadStates, studiedWords, userLevel } from '@/lib/grammar/store';
import { addDays, learningDate, learningDayStart } from '@/lib/zurich-date';
import { forgotten, LEECH_AT } from '@/lib/friday/words';
import { CLEAR_TO_TYPE, typeable } from '@/lib/words/typing';
import type { EarCheckCard } from '@/types';
import { grammarSteps, weaveGrammar } from './grammar-steps';
import { LATER_GAP, planNewWordRepeats } from './learning';
import { chooseProduction } from './production';
import { planSentences } from './sentences';
import { fromYesterday, sleepCandidates, type PastMission } from './sleep';
import { emptySkipCounts, fold, reviewSkipReason, skipReason, toWordCard, type LexiconRow, type SkipReason } from './quality';
import { missionSize, SECONDS } from './size';
import type { ListenOption, MissionBuildStats, MissionStep, SkipCounts } from './types';

/* ==================== Settings ==================== */

/** Words from below Dev's level that he hasn't learned yet ("gaps"), mixed in per mission. */
export const MAX_GAPS_PER_MISSION = 4;
/** Mix topics: at most this many new words from one topic in a mission. */
export const MAX_NEW_PER_TOPIC = 3;
export const LEVEL_ORDER = ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1'] as const;

/** Seconds per step, used for the time estimate shown on Today. */
export const STEP_SECONDS: Record<MissionStep['kind'], number> = {
  review: SECONDS.review,
  new: SECONDS.new,
  lesson: SECONDS.lesson,
  exercise: SECONDS.exercise,
  listen: SECONDS.listen,
  sentence: SECONDS.sentence,
  // missions from before step 7
  'grammar-intro': 60,
  'grammar-drill': 30,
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
  const sec = steps.reduce((s, st) => {
    if (st.kind !== 'review') return s + STEP_SECONDS[st.kind];
    return s + (st.learn ? SECONDS.repeat : st.mode === 'produce' ? SECONDS.produce : SECONDS.review);
  }, 0);
  return Math.max(1, Math.round(sec / 60));
}

type ReviewStep = Extract<MissionStep, { kind: 'review' }>;

/** The word cards after the sleep test, in order: reviews, then the new words with their planned repeats. */
export function wordSteps(reviews: ReviewStep[], newItems: LexiconRow[]): MissionStep[] {
  const steps: MissionStep[] = [...reviews];
  for (const r of newItems) steps.push({ kind: 'new', word: toWordCard(r), canFastTrack: r.cefr_level.startsWith('A1') });
  // Every new word gets its two learning-step repeats planned in (see learning.ts).
  return planNewWordRepeats(steps);
}

/** One more short check, some cards later, for each hard word among `reviews`. */
export function addExtraChecks(cards: MissionStep[], reviews: ReviewStep[]): MissionStep[] {
  const out = [...cards];
  for (const r of reviews) {
    if (!r.word.leech) continue;
    const at = out.findIndex((s) => s.kind === 'review' && !s.learn && s.word.itemId === r.word.itemId);
    out.splice(Math.min(at + 1 + LATER_GAP, out.length), 0, {
      kind: 'review',
      word: r.word,
      learn: { stage: 2, origin: 'extra' },
    });
  }
  return out;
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

/** For typed cards: the card's word, plus other words on the lists with the very same meaning. */
async function acceptedForms(db: DbClient, rows: LexiconRow[]): Promise<Map<number, string[]>> {
  if (rows.length === 0) return new Map();
  const r = await db.query<{ meaning: string; german_text: string }>(
    `SELECT lower(english_meaning) AS meaning, german_text FROM lexicon_items
     WHERE content_id IS NOT NULL AND is_active AND lower(english_meaning) = ANY($1::text[])
     ORDER BY id`,
    [rows.map((x) => x.english_meaning.trim().toLowerCase())]
  );
  return new Map(
    rows.map((row) => {
      const own = row.german_text.trim();
      const others = r.rows
        .filter((x) => x.meaning === row.english_meaning.trim().toLowerCase())
        .map((x) => x.german_text.trim())
        .filter((g) => typeable(g) && fold(g) !== fold(own));
      return [row.id, [own, ...new Set(others)]];
    })
  );
}

const ROW_COLUMNS = `
  l.id, u.cefr_level, l.item_type, l.german_text, l.article_or_pos, l.plural_form,
  l.english_meaning, l.hindi_devanagari, l.example_sentence_de, l.example_sentence_en, l.source_pdf, l.ch_note,
  l.topics->>0 AS topic, l.fix_wrong, l.fix_note, l.fix_type, l.content_id, l.pos`;

export interface BuiltMission {
  steps: MissionStep[];
  estimatedMinutes: number;
  stats: MissionBuildStats;
}

export async function buildMission(db: DbClient, now: Date = new Date()): Promise<BuiltMission> {
  // ---- Previous missions (sleep test, and rotation of listening) ----
  const prev = await db.query<PastMission>(
    `SELECT mission_date, steps_json, results_json FROM missions ORDER BY mission_date DESC LIMIT 30`
  );
  const usedListen = new Set<string>();
  for (const m of prev.rows) {
    for (const s of m.steps_json ?? []) {
      if (s.kind === 'listen') usedListen.add(s.sourceId);
    }
  }

  // ---- Size: Dev's daily time, and whether today brings a new grammar topic ----
  const today = learningDate(now);
  const settings = await db.query<{ daily_minutes: number }>(`SELECT daily_minutes FROM user_stats WHERE id = 1`);
  const level = await userLevel(db);
  const topicList = grammar().topics;
  const states = await loadStates(db);
  const lessonTopic = pickLesson(topicList, states, level, today);
  const size = missionSize(Number(settings.rows[0]?.daily_minutes), Boolean(lessonTopic));

  // "Due today" = before the next learning day begins.
  const dueBefore = learningDayStart(addDays(today, 1)).toISOString();
  const memoryRows = `SELECT ${ROW_COLUMNS}, m.repetitions
     FROM user_memory_state m
     JOIN lexicon_items l ON l.id = m.item_id
     JOIN curriculum_units u ON u.id = l.unit_id
     WHERE m.status IN ('learning','mastered','fast_tracked') AND l.is_active`;

  // ---- a) Sleep test: yesterday's new words and recent lapses, before anything else ----
  const wanted = sleepCandidates(prev.rows, today);
  const sleepFound = wanted.length
    ? await db.query<LexiconRow>(
        // Due today or tomorrow: words marked Easy or "I know this" keep their later date.
        `${memoryRows} AND l.id = ANY($1::int[]) AND m.next_review_at < $2`,
        [wanted, learningDayStart(addDays(today, 2)).toISOString()]
      )
    : { rows: [] as LexiconRow[] };
  sleepFound.rows.sort((a, b) => wanted.indexOf(a.id) - wanted.indexOf(b.id));
  const seen = new Set<string>();
  const sleepSel = selectItems(sleepFound.rows, sleepFound.rows.length, seen, reviewSkipReason);
  const sleepIds = sleepSel.picked.map((r) => r.id);

  // ---- Other reviews: due today, most overdue first ----
  const dueCount = await db.query<{ cnt: string }>(
    `SELECT COUNT(*)::text AS cnt FROM user_memory_state m JOIN lexicon_items l ON l.id = m.item_id
     WHERE m.status IN ('learning','mastered','fast_tracked') AND m.next_review_at < $1 AND l.is_active`,
    [dueBefore]
  );
  const dueRows = await db.query<LexiconRow>(
    `${memoryRows} AND m.next_review_at < $1 AND NOT (l.id = ANY($2::int[]))
     ORDER BY m.next_review_at ASC, l.id ASC
     LIMIT 300`,
    [dueBefore, sleepIds]
  );
  const reviewSel = selectItems(dueRows.rows, Math.max(0, size.maxReviews - sleepSel.picked.length), seen, reviewSkipReason);

  // Headwords Dev already studied must not come back as "new".
  const known = await db.query<{ german_text: string }>(
    `SELECT l.german_text FROM user_memory_state m JOIN lexicon_items l ON l.id = m.item_id
     WHERE m.status <> 'unseen' AND l.is_active`
  );
  for (const k of known.rows) seen.add(fold(k.german_text.trim()));

  // ---- b) New words (only in the time reviews leave): Dev's level first, plus up to 4 "gaps" ----
  const newCount = size.newWords(sleepSel.picked.length + reviewSel.picked.length);
  const maxGaps = Math.min(MAX_GAPS_PER_MISSION, Math.ceil(newCount / 3));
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
  const gaps = await pickFrom(gapLevels, maxGaps, topics);
  const main = await pickFrom(primaryLevels, newCount - gaps.length, topics);
  // If Dev's level runs out of words, fill up with more gaps.
  gaps.push(...(await pickFrom(gapLevels, newCount - gaps.length - main.length, topics)));
  // Only when no other topic has words left may a topic go above the limit (a short mission is worse).
  main.push(...(await pickFrom([...primaryLevels, ...gapLevels], newCount - gaps.length - main.length)));
  const newPicked = mixNewWords(main, gaps);

  // ---- c) Grammar: today's lesson + review drills (weak topics first, words Dev knows) ----
  const words = await studiedWords(db);
  for (const r of newPicked) if (r.content_id) words.add(r.content_id);
  const bite = grammarSteps({
    topics: topicList,
    states,
    lesson: lessonTopic,
    size,
    today,
    history: await drillHistory(db, now),
    words,
  });

  // ---- d) Listening: hand-written ear-checks first, then sentences Dev already knows ----
  const starter = starterListenSteps().find((s) => !usedListen.has(s.sourceId)) ?? null;
  let listen: Extract<MissionStep, { kind: 'listen' }> | null = starter
    ? { ...starter, options: rotateBySeed(starter.options, `${starter.sourceId}:${today}`) }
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
        options: rotateBySeed(raw, `item-${target.id}:${today}`),
      };
      listenSource = 'lexicon';
    }
  }

  // ---- e) The word cards: some typed, hard ones marked ----
  const allReviews = [...sleepSel.picked, ...reviewSel.picked];
  const missed = await forgotten(db, allReviews.map((r) => r.id));
  const typed = chooseProduction(
    allReviews
      .filter((r) => r.source_pdf !== 'friday') // correction cards already ask for German
      .map((r) => ({
        itemId: r.id,
        repetitions: Number(r.repetitions ?? 0),
        typeable: typeable(r.german_text, r.pos),
        preferred: CLEAR_TO_TYPE.includes(r.pos ?? ''),
      })),
    today
  );
  const accepted = await acceptedForms(db, allReviews.filter((r) => typed.has(r.id)));
  const reviewStep = (r: LexiconRow, sleep: boolean): ReviewStep => {
    const word = toWordCard(r);
    if ((missed.get(r.id) ?? 0) >= LEECH_AT) word.leech = true;
    const produce = typed.has(r.id);
    if (produce) word.accept = accepted.get(r.id);
    return { kind: 'review', word, ...(sleep ? { sleep: true } : {}), ...(produce ? { mode: 'produce' as const } : {}) };
  };
  const sleepSteps = sleepSel.picked.map((r) => reviewStep(r, true));
  const otherSteps = reviewSel.picked.map((r) => reviewStep(r, false));

  const words2 = addExtraChecks(wordSteps(otherSteps, newPicked), [...sleepSteps, ...otherSteps]);
  const body: MissionStep[] = [...sleepSteps, ...weaveGrammar(words2, bite.lesson, bite.review)];
  if (listen) body.push(listen);

  // ---- f) "Write your own sentence": hard words first ----
  const writable = (r: LexiconRow) => r.source_pdf !== 'friday' && typeable(r.german_text, r.pos);
  const steps = planSentences(
    body,
    allReviews.filter(writable).map((r) => ({ word: toWordCard(r), hardness: missed.get(r.id) ?? 0 })),
    newPicked.filter(writable).map(toWordCard)
  );

  return {
    steps,
    estimatedMinutes: estimateMinutes(steps),
    stats: {
      newSkipped,
      newScanned,
      reviewSkipped: addSkips(sleepSel.skipped, reviewSel.skipped),
      reviewsDueTotal: Number(dueCount.rows[0]?.cnt ?? 0),
      grammar: {
        minutes: size.minutes,
        lessonTopic: lessonTopic?.id ?? null,
        reviewTopics: [...new Set(bite.review.flatMap((x) => (x.kind === 'exercise' ? [x.topicId] : [])))],
      },
      listenSource,
      memory: {
        sleep: sleepSteps.length,
        yesterday: fromYesterday(prev.rows, today),
        produced: typed.size,
        leeches: [...sleepSteps, ...otherSteps].filter((s) => s.word.leech).length,
        sentences: steps.filter((s) => s.kind === 'sentence').length,
      },
    },
  };
}
