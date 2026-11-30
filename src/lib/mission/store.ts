import type { DbClient } from '@/db/client';
import type { Transport } from '@/lib/ai/gateway';
import { grammar } from '@/lib/grammar/content';
import { currentTopicId, gradeDrill, markTaught, recordAnswer } from '@/lib/grammar/store';
import { clientDrill } from '@/lib/grammar/types';
import { addXp, applyReview, startLearning } from '@/lib/review';
import { activeMistakes, mistakeTypeForCategory, recordMistake, recordRight, type MistakeType } from '@/lib/mistakes';
import { RATING_QUALITY, type Rating } from '@/lib/sm2-preview';
import { applyMissionCompletion, effectiveStreak } from '@/lib/streak';
import { learningDate } from '@/lib/zurich-date';
import { checkSentence, hooksFor, latestSentences, MAX_SENTENCE } from '@/lib/friday/words';
import { checkTypedWord, typeable } from '@/lib/words/typing';
import { buildMission } from './builder';
import { addHardSentence } from './sentences';
import { appearancesUpTo, decideLearning, isWordStep, previewForStep, reschedule } from './learning';
import { fridayLineForFinish, fridayLineForStep } from './friday-lines';
import { daysSinceLastSession } from '@/lib/friday/context';
import { isLifeWord, lifeWordSet } from '@/lib/friday/life-words';
import { listFacts } from '@/lib/friday/memory';
import { QUIET_MODES, type QuietMode } from '@/lib/friday/types';
import type { ClientMission, MissionBuildStats, MissionStep, MissionSummary, StepAnswer, StepResult, WordCardData } from './types';

export const COMPLETION_BONUS_XP = 50;
const CHOICE_XP = 10;
const MAX_TYPED = 400;
const SENTENCE_XP = 10;
const SENTENCE_TRY_XP = 5;

/** The German a typed card asks for, with every other answer that counts. */
export const acceptedFor = (word: WordCardData): string[] =>
  word.accept?.length ? word.accept : [word.article ? `${word.article} ${word.german}` : word.german];
const LEARN_XP = 5; // a passed repeat card, or meeting a new word
const RATINGS: Rating[] = ['again', 'hard', 'good', 'easy', 'know'];

interface MissionRow {
  id: number;
  mission_date: string;
  steps_json: MissionStep[];
  results_json: (StepResult | null)[];
  current_index: number;
  estimated_minutes: number;
  build_stats_json: MissionBuildStats;
  xp_earned: number;
  summary_json: MissionSummary | null;
  completed_at: string | null;
}

export class MissionError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function loadByDate(db: DbClient, date: string): Promise<MissionRow | null> {
  const res = await db.query<MissionRow>(`SELECT * FROM missions WHERE mission_date = $1`, [date]);
  return res.rows[0] ?? null;
}

/** Today's mission (Zurich day). Built and saved the first time it is asked for. */
export async function getOrCreateTodayMission(db: DbClient, now: Date = new Date()): Promise<MissionRow> {
  const date = learningDate(now);
  const existing = await loadByDate(db, date);
  if (existing) return existing;

  const built = await buildMission(db, now);
  // ON CONFLICT: if two requests race, the first one wins and both read the same row.
  await db.query(
    `INSERT INTO missions (mission_date, steps_json, results_json, estimated_minutes, build_stats_json)
     VALUES ($1, $2::jsonb, $3::jsonb, $4, $5::jsonb)
     ON CONFLICT (mission_date) DO NOTHING`,
    [
      date,
      JSON.stringify(built.steps),
      JSON.stringify(built.steps.map(() => null)),
      built.estimatedMinutes,
      JSON.stringify(built.stats),
    ]
  );
  const row = await loadByDate(db, date);
  if (!row) throw new MissionError('Could not create mission', 500);
  return row;
}

/** Applies one answer to the CURRENT step. Answers for other steps are ignored (no double counting). */
export async function answerStep(
  db: DbClient,
  input: { missionId: number; stepIndex: number; answer: StepAnswer },
  now: Date = new Date(),
  /** Tests inject a fake Friday here (typed translations). */
  transport?: Transport
): Promise<MissionRow> {
  const res = await db.query<MissionRow>(`SELECT * FROM missions WHERE id = $1`, [input.missionId]);
  const row = res.rows[0];
  if (!row) throw new MissionError('Mission not found', 404);
  if (row.mission_date !== learningDate(now)) {
    throw new MissionError('This mission belongs to another day. Reload to get today\'s mission.', 409);
  }
  if (row.completed_at || input.stepIndex !== row.current_index) return row; // stale or repeated tap

  const step = row.steps_json[input.stepIndex];
  if (!step) throw new MissionError('Step not found', 400);
  const a = input.answer;
  validateAnswer(step, a);

  // Claim the step atomically BEFORE any side effect (XP, SM-2, mistakes).
  // If two taps arrive together, only one gets the claim; the other is a no-op.
  const claim = await db.query<{ id: number }>(
    `UPDATE missions SET current_index = current_index + 1, updated_at = NOW()
     WHERE id = $1 AND current_index = $2 AND completed_at IS NULL
     RETURNING id`,
    [row.id, input.stepIndex]
  );
  if (claim.rows.length === 0) {
    const again = await db.query<MissionRow>(`SELECT * FROM missions WHERE id = $1`, [row.id]);
    return again.rows[0];
  }

  let result: StepResult;
  let steps = row.steps_json;
  let results = [...row.results_json];

  if ((step.kind === 'review' || step.kind === 'new') && a.kind === 'word') {
    // Learning steps (see learning.ts): repeat in this mission, or graduate to normal SM-2.
    const d = decideLearning(step, a.rating, appearancesUpTo(steps, input.stepIndex));
    let xp = 0;
    if (d.graduate || d.lapse) {
      const review = await applyReview(db, step.word.itemId, {
        quality: RATING_QUALITY[a.rating],
        action: d.action,
        now,
      });
      xp = review.xpDelta;
    } else {
      if (d.startsLearning) await startLearning(db, step.word.itemId, now);
      xp = a.rating === 'again' && !d.startsLearning ? 0 : LEARN_XP;
      await addXp(db, xp);
    }
    // A correction card keeps its kind ("case", "verb" …); other cards are vocabulary.
    const type = (step.word.fix?.type as MistakeType | undefined) ?? 'vocab';
    if (d.mistake) {
      const label = `${step.word.article ? `${step.word.article} ` : ''}${step.word.german}`;
      await recordMistake(db, { itemId: step.word.itemId, type, label }, now);
    } else if (step.kind === 'review' && !step.learn && a.rating !== 'again') {
      // Only spaced reviews count as "got it right": a repeat a few cards later proves little.
      await recordRight(db, { type, itemId: step.word.itemId }, now);
    }
    ({ steps, results } = reschedule(steps, results, input.stepIndex, d.needs, a.rating));
    // A word that proved hard today gets a "write your own sentence" card.
    const struggled = a.rating === 'hard' || (a.rating === 'again' && step.kind === 'review');
    if (struggled && !step.word.fix && typeable(step.word.german, step.word.pos)) {
      ({ steps, results } = addHardSentence(steps, results, input.stepIndex, step.word));
    }
    const typedCard = step.kind === 'review' && step.mode === 'produce';
    result = {
      answer: a,
      correct: a.rating !== 'again',
      xp,
      ...(typedCard ? { typedCorrect: checkTypedWord(acceptedFor(step.word), a.typed ?? '').correct } : {}),
      ...(d.graduate ? { graduated: true } : {}),
      ...(d.lapse ? { lapse: true } : {}),
    };
  } else if (step.kind === 'sentence' && a.kind === 'sentence') {
    if (a.skip) {
      result = { answer: { kind: 'sentence', skip: true }, correct: null, xp: 0 };
    } else {
      const feedback = await checkSentence(db, step.word.itemId, a.text ?? '', { now, transport });
      const xp = feedback.good ? SENTENCE_XP : SENTENCE_TRY_XP;
      await addXp(db, xp);
      result = { answer: a, correct: feedback.good, xp, sentence: feedback };
    }
  } else if (step.kind === 'lesson') {
    await markTaught(db, step.topicId, now);
    result = { answer: { kind: 'lesson' }, correct: null, xp: 0 };
  } else if (step.kind === 'exercise' && a.kind === 'exercise') {
    const topic = grammar().byId.get(step.topicId);
    if (!topic) throw new MissionError('This grammar topic no longer exists', 409);
    const { feedback } = await gradeDrill(db, step.drill, topic, a, 'mission', now, transport);
    const xp = feedback.correct ? CHOICE_XP : 0;
    if (xp) await addXp(db, xp);
    result = { answer: a, correct: feedback.judgedBy === 'unjudged' ? null : feedback.correct, xp, feedback };
  } else if (step.kind === 'grammar-intro') {
    result = { answer: { kind: 'grammar-intro' }, correct: null, xp: 0 };
  } else if ((step.kind === 'grammar-drill' || step.kind === 'listen') && a.kind === 'choice') {
    const correct =
      step.kind === 'grammar-drill' ? a.choiceIndex === step.drill.correctIndex : step.options[a.choiceIndex].isCorrect;
    if (!correct) {
      if (step.kind === 'grammar-drill') {
        await recordMistake(
          db,
          { topicId: currentTopicId(step.topicId), type: mistakeTypeForCategory(step.category), label: step.topicTitle },
          now
        );
      } else {
        await recordMistake(
          db,
          { itemId: step.itemId, topicId: step.itemId ? null : `listen:${step.sourceId}`, type: 'listening', label: step.audioText },
          now
        );
      }
    } else if (step.kind === 'grammar-drill') {
      await recordRight(db, { type: mistakeTypeForCategory(step.category) }, now);
    } else {
      await recordRight(db, { type: 'listening', itemId: step.itemId }, now);
    }
    // A drill from an old-style mission still counts for its topic.
    if (step.kind === 'grammar-drill') {
      const topicId = currentTopicId(step.topicId);
      if (grammar().byId.has(topicId)) {
        await recordAnswer(db, { topicId, drillId: step.drill.id, difficulty: 1, correct, typed: '', source: 'mission' }, now);
      }
    }
    const xp = correct ? CHOICE_XP : 0;
    if (xp) await addXp(db, xp);
    result = { answer: a, correct, xp };
  } else {
    throw new MissionError('Answer does not fit this step', 400); // unreachable after validateAnswer
  }

  results[input.stepIndex] = result;
  const nextIndex = input.stepIndex + 1;
  let xpEarned = row.xp_earned + result.xp;
  const finished = nextIndex >= steps.length; // repeats may have added steps

  let summary: MissionSummary | null = null;
  if (finished) {
    summary = await completeMission(db, { ...row, steps_json: steps }, results, xpEarned);
    xpEarned = summary.xpEarned;
  }

  // The step is already claimed (current_index = nextIndex); store its result (+ any new repeat steps).
  await db.query(
    `UPDATE missions
     SET steps_json = $1::jsonb, results_json = $2::jsonb, xp_earned = $3, summary_json = $4::jsonb,
         completed_at = CASE WHEN $5::boolean THEN NOW() ELSE completed_at END, updated_at = NOW()
     WHERE id = $6 AND current_index = $7`,
    [JSON.stringify(steps), JSON.stringify(results), xpEarned, summary ? JSON.stringify(summary) : null, finished, row.id, nextIndex]
  );
  const updated = await db.query<MissionRow>(`SELECT * FROM missions WHERE id = $1`, [row.id]);
  return updated.rows[0];
}

/** Throws a 400 for an answer that doesn't fit the step (checked before claiming it). */
export function validateAnswer(step: MissionStep, a: StepAnswer): void {
  if (step.kind === 'review' || step.kind === 'new') {
    if (a.kind !== 'word' || !RATINGS.includes(a.rating)) throw new MissionError('Expected a rating', 400);
    if (a.rating === 'know' && !(step.kind === 'new' && step.canFastTrack)) {
      throw new MissionError('"I know this" is only for new A1 words', 400);
    }
    // A typed card is passed only with an answer that counts (or Dev saying his was right too).
    if (step.kind === 'review' && step.mode === 'produce' && a.rating !== 'again') {
      const typed = typeof a.typed === 'string' ? a.typed.trim() : '';
      if (!typed || typed.length > MAX_TYPED) throw new MissionError('Type the German word first', 400);
      if (!a.override && !checkTypedWord(acceptedFor(step.word), typed).correct) {
        throw new MissionError('That answer is not right yet', 400);
      }
    }
    return;
  }
  if (step.kind === 'sentence') {
    if (a.kind !== 'sentence') throw new MissionError('Answer does not fit this step', 400);
    const text = typeof a.text === 'string' ? a.text.trim() : '';
    if (!a.skip && (!text || text.length > MAX_SENTENCE)) throw new MissionError('Write one sentence first', 400);
    return;
  }
  if (step.kind === 'grammar-intro') {
    if (a.kind !== 'grammar-intro') throw new MissionError('Answer does not fit this step', 400);
    return;
  }
  if (step.kind === 'lesson') {
    if (a.kind !== 'lesson') throw new MissionError('Answer does not fit this step', 400);
    return;
  }
  if (step.kind === 'exercise') {
    if (a.kind !== 'exercise') throw new MissionError('Expected an answer', 400);
    if (step.drill.type === 'mc') {
      const n = step.drill.options!.length;
      if (!Number.isInteger(a.choice) || a.choice! < 0 || a.choice! >= n) throw new MissionError('Choice out of range', 400);
    } else if (typeof a.text !== 'string' || a.text.length > MAX_TYPED) {
      throw new MissionError('Expected a typed answer', 400);
    }
    return;
  }
  if (a.kind !== 'choice') throw new MissionError('Expected a choice', 400);
  const n = step.kind === 'grammar-drill' ? step.drill.options.length : step.options.length;
  if (!Number.isInteger(a.choiceIndex) || a.choiceIndex < 0 || a.choiceIndex >= n) {
    throw new MissionError('Choice out of range', 400);
  }
}

async function completeMission(
  db: DbClient,
  row: MissionRow,
  results: (StepResult | null)[],
  xpSoFar: number
): Promise<MissionSummary> {
  const s = await db.query<{ streak_days: number; streak_shields: number; last_streak_date: string | null }>(
    `SELECT streak_days, streak_shields, last_streak_date FROM user_stats WHERE id = 1`
  );
  const state = {
    streakDays: Number(s.rows[0]?.streak_days ?? 0),
    shields: Number(s.rows[0]?.streak_shields ?? 0),
    lastStreakDate: s.rows[0]?.last_streak_date ?? null,
  };
  const before = effectiveStreak(state, row.mission_date);
  const next = applyMissionCompletion(state, row.mission_date);

  await db.query(
    `UPDATE user_stats
     SET streak_days = $1, streak_shields = $2, last_streak_date = $3, xp = xp + $4, updated_at = NOW()
     WHERE id = 1`,
    [next.streakDays, next.shields, next.lastStreakDate, COMPLETION_BONUS_XP]
  );

  // A new word counts as learned once it graduated today (or was fast-tracked).
  // Results saved before step 3b have no `graduated` flag: then "not Again" counts, as before.
  const graduatedIds = new Set<number>();
  row.steps_json.forEach((st, i) => {
    if (isWordStep(st) && results[i]?.graduated) graduatedIds.add(st.word.itemId);
  });
  const wordsLearned = row.steps_json.filter((st, i) => {
    if (st.kind !== 'new') return false;
    const r = results[i];
    if (graduatedIds.has(st.word.itemId)) return true;
    return r?.graduated === undefined && !r?.lapse && r?.answer.kind === 'word' && r.answer.rating !== 'again' &&
      !row.steps_json.some((x) => x.kind === 'review' && x.learn && x.word.itemId === st.word.itemId);
  }).length;
  const relearned = results.filter((r) => r?.lapse).length;
  const repeatsDone = row.steps_json.filter((st, i) => st.kind === 'review' && st.learn && results[i]).length;
  const choices = results.filter((r, i) => {
    const k = row.steps_json[i].kind;
    return r && r.correct !== null && (k === 'exercise' || k === 'grammar-drill' || k === 'listen');
  });

  const morning = results.filter((r, i) => {
    const st = row.steps_json[i];
    return r && st.kind === 'review' && st.sleep && !st.learn;
  });
  const partial = { streakAfter: next.streakDays, wordsLearned, streakChange: next.change, relearned };
  return {
    xpEarned: xpSoFar + COMPLETION_BONUS_XP,
    completionBonus: COMPLETION_BONUS_XP,
    streakBefore: before,
    streakAfter: next.streakDays,
    streakChange: next.change,
    shieldsAfter: next.shields,
    shieldEarned: next.shieldEarned,
    wordsLearned,
    relearned,
    repeatsDone,
    correctChoices: choices.filter((r) => r?.correct).length,
    totalChoices: choices.length,
    ...(morning.length ? { sleep: { knew: morning.filter((r) => r?.correct).length, total: morning.length } } : {}),
    fridayLine: fridayLineForFinish(partial),
  };
}

/** Checks what Dev typed on the current card, and shows the word. Changes nothing. */
export async function checkTypedStep(
  db: DbClient,
  input: { missionId: number; stepIndex: number; typed: string }
): Promise<{ correct: boolean; note: string; word: WordCardData }> {
  const r = await db.query<MissionRow>(`SELECT * FROM missions WHERE id = $1`, [input.missionId]);
  const row = r.rows[0];
  const step = row?.steps_json[input.stepIndex];
  if (!row || step?.kind !== 'review' || step.mode !== 'produce' || input.stepIndex > row.current_index) {
    throw new MissionError('There is nothing to check here', 400);
  }
  return { ...checkTypedWord(acceptedFor(step.word), input.typed.slice(0, MAX_TYPED)), word: step.word };
}

/** A typed card before it is answered: the meaning, but nothing that gives the German away. */
const hidden = (word: WordCardData): WordCardData => ({
  ...word,
  german: '',
  article: null,
  plural: '',
  exampleDe: '',
  chNote: null,
  accept: undefined,
});

/** Adds live interval labels + Friday lines, and counts, for the browser. */
export async function toClientMission(db: DbClient, row: MissionRow, now: Date = new Date()): Promise<ClientMission> {
  const steps = row.steps_json;
  const itemIds = steps.flatMap((s) => (s.kind === 'review' || s.kind === 'new' ? [s.word.itemId] : []));

  const states = new Map<number, { ease_factor: number; interval_days: number; repetitions: number; mistake_count: number }>();
  if (itemIds.length) {
    const r = await db.query<{ item_id: number; ease_factor: number; interval_days: number; repetitions: number; mistake_count: number }>(
      `SELECT item_id, ease_factor, interval_days, repetitions, mistake_count
       FROM user_memory_state WHERE item_id = ANY($1::int[])`,
      [itemIds]
    );
    for (const x of r.rows) states.set(Number(x.item_id), x);
  }

  // Only mistakes that still count (last 30 days, not cooled down): per word, per grammar type.
  const mistakes = await activeMistakes(db, now);

  const lifeWords = lifeWordSet((await listFacts(db)).map((f) => f.fact));
  const quietRow = await db.query<{ friday_quiet: string }>(`SELECT friday_quiet FROM user_stats WHERE id = 1`);
  const quiet = quietRow.rows[0]?.friday_quiet as QuietMode;
  const wordIds = steps.flatMap((s) => (s.kind === 'review' || s.kind === 'new' || s.kind === 'sentence' ? [s.word.itemId] : []));
  const hooks = await hooksFor(db, wordIds);
  const mine = await latestSentences(db, wordIds);

  const clientSteps = steps.map((s, i) => {
    if (s.kind === 'review' || s.kind === 'new') {
      const mistakeCount = s.word.fix?.type
        ? (mistakes.byType.get(s.word.fix.type as MistakeType) ?? 0)
        : (mistakes.byItem.get(s.word.itemId) ?? 0);
      const unseen = s.kind === 'review' && s.mode === 'produce' && !row.results_json[i];
      return {
        ...s,
        word: unseen ? hidden(s.word) : s.word,
        intervals: previewForStep(s, states.get(s.word.itemId), appearancesUpTo(steps, i), now),
        friday: fridayLineForStep(s, i, mistakeCount),
        mistakeCount,
        lifeWord: !s.word.fix && isLifeWord(s.word.german, lifeWords),
        // Neither is shown before the card is turned over.
        hook: hooks.get(s.word.itemId),
        mySentence: unseen ? undefined : mine.get(s.word.itemId),
      };
    }
    if (s.kind === 'sentence') return { ...s, friday: fridayLineForStep(s, i, 0), mistakeCount: 0 };
    const type =
      s.kind === 'lesson' || s.kind === 'exercise'
        ? grammar().byId.get(s.topicId)?.type
        : s.kind === 'grammar-intro' || s.kind === 'grammar-drill'
          ? mistakeTypeForCategory(s.category)
          : undefined;
    const topicCount = type ? (mistakes.byType.get(type) ?? 0) : 0;
    const extra = { friday: fridayLineForStep(s, i, topicCount), mistakeCount: topicCount };
    // The answers stay on the server until Dev has answered.
    return s.kind === 'exercise' ? { ...s, drill: clientDrill(s.drill), ...extra } : { ...s, ...extra };
  });

  return {
    id: row.id,
    date: row.mission_date,
    steps: clientSteps,
    results: row.results_json,
    currentIndex: row.current_index,
    total: steps.length,
    estimatedMinutes: row.estimated_minutes,
    counts: {
      reviews: steps.filter((s) => s.kind === 'review' && !s.learn).length,
      repeats: steps.filter((s) => s.kind === 'review' && s.learn).length,
      newWords: steps.filter((s) => s.kind === 'new').length,
      lessons: steps.filter((s) => s.kind === 'lesson' || s.kind === 'grammar-intro').length,
      grammarDrills: steps.filter((s) => s.kind === 'exercise' || s.kind === 'grammar-drill').length,
      listening: steps.filter((s) => s.kind === 'listen').length,
      sleep: steps.filter((s) => s.kind === 'review' && s.sleep).length,
      sentences: steps.filter((s) => s.kind === 'sentence').length,
    },
    xpEarned: row.xp_earned,
    completed: Boolean(row.completed_at),
    summary: row.summary_json,
    sleepYesterday: row.build_stats_json?.memory?.yesterday ?? false,
    fridayInfo: {
      quiet: QUIET_MODES.includes(quiet) ? quiet : 'normal',
      daysSinceLast: await daysSinceLastSession(db, now),
    },
  };
}

/**
 * Throws away today's mission if Dev hasn't answered anything yet, so the next
 * visit builds a fresh one (used after the level changes). A started or
 * finished mission is never touched.
 */
export async function resetTodayMissionIfUntouched(db: DbClient, now: Date = new Date()): Promise<boolean> {
  const r = await db.query<{ id: number }>(
    `DELETE FROM missions WHERE mission_date = $1 AND current_index = 0 AND completed_at IS NULL RETURNING id`,
    [learningDate(now)]
  );
  return r.rows.length > 0;
}
