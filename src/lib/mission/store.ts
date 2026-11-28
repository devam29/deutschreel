import type { DbClient } from '@/db/client';
import { applyReview } from '@/lib/review';
import { mistakeTypeForCategory, recordMistake } from '@/lib/mistakes';
import { previewIntervals, RATING_QUALITY, ratingAction, type Rating } from '@/lib/sm2-preview';
import { applyMissionCompletion, effectiveStreak } from '@/lib/streak';
import { zurichDate } from '@/lib/zurich-date';
import { buildMission } from './builder';
import { fridayLineForFinish, fridayLineForStep } from './friday-lines';
import type { ClientMission, MissionBuildStats, MissionStep, MissionSummary, StepAnswer, StepResult } from './types';

export const COMPLETION_BONUS_XP = 50;
const CHOICE_XP = 10;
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
  const date = zurichDate(now);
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
  now: Date = new Date()
): Promise<MissionRow> {
  const res = await db.query<MissionRow>(`SELECT * FROM missions WHERE id = $1`, [input.missionId]);
  const row = res.rows[0];
  if (!row) throw new MissionError('Mission not found', 404);
  if (row.mission_date !== zurichDate(now)) {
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

  if ((step.kind === 'review' || step.kind === 'new') && a.kind === 'word') {
    const review = await applyReview(db, step.word.itemId, {
      quality: RATING_QUALITY[a.rating],
      action: ratingAction(a.rating),
    });
    if (a.rating === 'again') {
      const label = `${step.word.article ? `${step.word.article} ` : ''}${step.word.german}`;
      await recordMistake(db, { itemId: step.word.itemId, type: 'vocab', label });
    }
    result = { answer: a, correct: a.rating !== 'again', xp: review.xpDelta };
  } else if (step.kind === 'grammar-intro') {
    result = { answer: { kind: 'grammar-intro' }, correct: null, xp: 0 };
  } else if ((step.kind === 'grammar-drill' || step.kind === 'listen') && a.kind === 'choice') {
    const correct =
      step.kind === 'grammar-drill' ? a.choiceIndex === step.drill.correctIndex : step.options[a.choiceIndex].isCorrect;
    if (!correct) {
      if (step.kind === 'grammar-drill') {
        await recordMistake(db, {
          topicId: step.topicId,
          type: mistakeTypeForCategory(step.category),
          label: step.topicTitle,
        });
      } else {
        await recordMistake(db, {
          itemId: step.itemId,
          topicId: step.itemId ? null : `listen:${step.sourceId}`,
          type: 'listening',
          label: step.audioText,
        });
      }
    }
    const xp = correct ? CHOICE_XP : 0;
    if (xp) await db.query(`UPDATE user_stats SET xp = xp + $1, updated_at = NOW() WHERE id = 1`, [xp]);
    result = { answer: a, correct, xp };
  } else {
    throw new MissionError('Answer does not fit this step', 400); // unreachable after validateAnswer
  }

  const results = [...row.results_json];
  results[input.stepIndex] = result;
  const nextIndex = input.stepIndex + 1;
  let xpEarned = row.xp_earned + result.xp;
  const finished = nextIndex >= row.steps_json.length;

  let summary: MissionSummary | null = null;
  if (finished) {
    summary = await completeMission(db, row, results, xpEarned);
    xpEarned = summary.xpEarned;
  }

  // The step is already claimed (current_index = nextIndex); store its result.
  await db.query(
    `UPDATE missions
     SET results_json = $1::jsonb, xp_earned = $2, summary_json = $3::jsonb,
         completed_at = CASE WHEN $4::boolean THEN NOW() ELSE completed_at END, updated_at = NOW()
     WHERE id = $5 AND current_index = $6`,
    [JSON.stringify(results), xpEarned, summary ? JSON.stringify(summary) : null, finished, row.id, nextIndex]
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
    return;
  }
  if (step.kind === 'grammar-intro') return;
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

  const wordsLearned = row.steps_json.filter((st, i) => {
    const r = results[i];
    return st.kind === 'new' && r?.answer.kind === 'word' && r.answer.rating !== 'again';
  }).length;
  const choices = results.filter((r, i) => {
    const k = row.steps_json[i].kind;
    return r && (k === 'grammar-drill' || k === 'listen');
  });

  const partial = { streakAfter: next.streakDays, wordsLearned, streakChange: next.change };
  return {
    xpEarned: xpSoFar + COMPLETION_BONUS_XP,
    completionBonus: COMPLETION_BONUS_XP,
    streakBefore: before,
    streakAfter: next.streakDays,
    streakChange: next.change,
    shieldsAfter: next.shields,
    shieldEarned: next.shieldEarned,
    wordsLearned,
    correctChoices: choices.filter((r) => r?.correct).length,
    totalChoices: choices.length,
    fridayLine: fridayLineForFinish(partial),
  };
}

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

  const mistakeRows = await db.query<{ item_id: number | null; topic_id: string | null; count: number }>(
    `SELECT item_id, topic_id, count FROM mistakes`
  );
  const byItem = new Map<number, number>();
  const byTopic = new Map<string, number>();
  for (const m of mistakeRows.rows) {
    if (m.item_id) byItem.set(Number(m.item_id), (byItem.get(Number(m.item_id)) ?? 0) + Number(m.count));
    if (m.topic_id) byTopic.set(m.topic_id, (byTopic.get(m.topic_id) ?? 0) + Number(m.count));
  }

  const clientSteps = steps.map((s, i) => {
    if (s.kind === 'review' || s.kind === 'new') {
      return {
        ...s,
        intervals: previewIntervals(states.get(s.word.itemId), now),
        friday: fridayLineForStep(s, i, byItem.get(s.word.itemId) ?? 0),
      };
    }
    const topicCount = s.kind === 'grammar-intro' || s.kind === 'grammar-drill' ? (byTopic.get(s.topicId) ?? 0) : 0;
    return { ...s, friday: fridayLineForStep(s, i, topicCount) };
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
      reviews: steps.filter((s) => s.kind === 'review').length,
      newWords: steps.filter((s) => s.kind === 'new').length,
      grammarDrills: steps.filter((s) => s.kind === 'grammar-drill').length,
      listening: steps.filter((s) => s.kind === 'listen').length,
    },
    xpEarned: row.xp_earned,
    completed: Boolean(row.completed_at),
    summary: row.summary_json,
  };
}
