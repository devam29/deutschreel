import type { Sm2State } from '@/db/sm2';
import { computeSm2Update } from '@/db/sm2';
import { formatInterval, RATING_QUALITY, ratingAction, type Rating } from '@/lib/sm2-preview';
import type { LearnInfo, MissionStep, StepResult } from './types';

/*
 * Anki-style learning steps ON TOP of src/db/sm2.ts (sm2.ts itself is unchanged).
 *
 *   new word ──Good/Hard/Again──▶ step 1 (after 3-5 other cards) ──Good──▶ step 2 (later) ──Good──▶ graduate
 *       │                              │ Hard: repeat step 1 once more        │ Hard: repeat step 2
 *       └─"I know this"/Easy─▶ graduate└ Again: back to step 1               └ Again: back to step 1
 *
 *   old review ──Hard/Good/Easy──▶ normal SM-2 (as before)
 *       └─Again (a "lapse")──▶ SM-2 'again' NOW (ease drops, as sm2.ts does) ──▶ step 1 ──▶ step 2 ──▶ graduate
 *
 * "Graduate" = run the normal SM-2 update, which gives the real next date (1 day, 3 days, …).
 * Repeats live only inside today's mission (they are extra steps in missions.steps_json),
 * so the review data in user_memory_state keeps its old meaning.
 */

/** Set to false to only repeat forgotten words (new words then graduate on the first Good). */
export const NEW_WORDS_USE_LEARNING_STEPS = true;
/** Stop repeating a word after this many appearances in one mission (it comes back tomorrow). */
export const MAX_APPEARANCES = 6;
/** Stage 2 comes back after this many other cards. */
export const LATER_GAP = 8;
export const SESSION_LABEL = 'this session';

/** Step 1 comes back after 3, 4 or 5 other cards (varies per word so repeats don't clump). */
export function soonGap(itemId: number): number {
  return 3 + (Math.abs(itemId) % 3);
}

type WordStep = Extract<MissionStep, { kind: 'review' | 'new' }>;

export function isWordStep(s: MissionStep): s is WordStep {
  return s.kind === 'review' || s.kind === 'new';
}

export function learnStage(s: WordStep): 0 | 1 | 2 {
  return s.kind === 'review' && s.learn ? s.learn.stage : 0;
}

export interface LearningDecision {
  /** Learning steps still to pass, in order (empty = done with this word today). */
  needs: (1 | 2)[];
  /** Run the normal SM-2 update now with this answer (word leaves learning). */
  graduate: boolean;
  /** Old review forgotten: apply SM-2 'again' now, then relearn. */
  lapse: boolean;
  /** A new word enters learning: mark it 'learning' in the DB (no SM-2 progress yet). */
  startsLearning: boolean;
  /** Count as a vocab mistake (forgot something already learned). */
  mistake: boolean;
  /** Repeated too often today: stop for now, it comes back tomorrow. */
  gaveUp: boolean;
}

function after(stage: 0 | 1 | 2): (1 | 2)[] {
  return stage === 0 ? [1, 2] : stage === 1 ? [2] : [];
}

/**
 * What happens to a word after one rating.
 * `appearances` = how many times this word has been on screen in this mission, including now.
 */
export function decideLearning(step: WordStep, rating: Rating, appearances: number): LearningDecision {
  const base: LearningDecision = { needs: [], graduate: false, lapse: false, startsLearning: false, mistake: false, gaveUp: false };
  const stage = learnStage(step);
  const capped = appearances >= MAX_APPEARANCES;

  // First time a new word is shown today
  if (step.kind === 'new') {
    if (rating === 'know' || rating === 'easy' || !NEW_WORDS_USE_LEARNING_STEPS) {
      if (rating === 'again' && !NEW_WORDS_USE_LEARNING_STEPS) return { ...base, needs: [1, 2], startsLearning: true };
      return { ...base, graduate: true };
    }
    return { ...base, needs: [1, 2], startsLearning: true };
  }

  // An old review card (not a repeat)
  if (stage === 0) {
    if (rating === 'again') return { ...base, needs: [1, 2], lapse: true, mistake: true };
    return { ...base, graduate: true };
  }

  // A repeat card (learning step 1 or 2)
  if (rating === 'again') {
    return capped ? { ...base, mistake: true, gaveUp: true } : { ...base, needs: [1, 2], mistake: true };
  }
  if (rating === 'easy') return { ...base, graduate: true };
  if (rating === 'hard' && !capped) return { ...base, needs: [stage, ...after(stage)] };
  // Good (or Hard when capped): move on to the next stage, or graduate after stage 2
  const rest = after(stage);
  return rest.length ? { ...base, needs: rest } : { ...base, graduate: true };
}

/** Times the word of step `index` has appeared in the mission up to and including `index`. */
export function appearancesUpTo(steps: MissionStep[], index: number): number {
  const s = steps[index];
  if (!s || !isWordStep(s)) return 0;
  let n = 0;
  for (let i = 0; i <= index; i++) {
    const x = steps[i];
    if (isWordStep(x) && x.word.itemId === s.word.itemId) n += 1;
  }
  return n;
}

/**
 * Removes the word's FUTURE repeat steps and inserts the ones in `needs`.
 * Steps up to `fromIndex` (done or on screen) are never touched.
 * First repeat: after soonGap other cards (or LATER_GAP when moving on to stage 2 after a Good).
 */
export function reschedule(
  steps: MissionStep[],
  results: (StepResult | null)[],
  fromIndex: number,
  needs: (1 | 2)[],
  rating: Rating
): { steps: MissionStep[]; results: (StepResult | null)[] } {
  const current = steps[fromIndex];
  if (!current || !isWordStep(current)) return { steps, results };
  const itemId = current.word.itemId;
  const origin: LearnInfo['origin'] =
    current.kind === 'new' ? 'new' : current.learn ? current.learn.origin : 'lapse';

  const isPending = (s: MissionStep, i: number) =>
    i > fromIndex && s.kind === 'review' && Boolean(s.learn) && s.word.itemId === itemId && !results[i];

  // Already planned exactly like this (e.g. a new word answered Good): keep the plan, nothing moves.
  const planned = steps.flatMap((s, i) => (isPending(s, i) && s.kind === 'review' && s.learn ? [s.learn.stage] : []));
  if (planned.length === needs.length && planned.every((st, k) => st === needs[k])) return { steps, results };

  const outSteps: MissionStep[] = [];
  const outResults: (StepResult | null)[] = [];
  steps.forEach((s, i) => {
    if (isPending(s, i)) return;
    outSteps.push(s);
    outResults.push(results[i] ?? null);
  });

  let pos = fromIndex; // index of the previous appearance
  needs.forEach((stage, k) => {
    const soon = k === 0 && (rating === 'again' || rating === 'hard' || current.kind === 'new' || stage === 1);
    const gap = soon ? soonGap(itemId) : LATER_GAP;
    const at = Math.min(pos + 1 + gap, outSteps.length);
    outSteps.splice(at, 0, { kind: 'review', word: current.word, learn: { stage, origin } });
    outResults.splice(at, 0, null);
    pos = at;
  });

  return { steps: outSteps, results: outResults };
}

/** Planned repeats for every new word, added when the mission is built (assumes Good). */
export function planNewWordRepeats(steps: MissionStep[]): MissionStep[] {
  if (!NEW_WORDS_USE_LEARNING_STEPS) return steps;
  let out = steps;
  let results: (StepResult | null)[] = steps.map(() => null);
  for (let i = 0; i < out.length; i++) {
    if (out[i].kind !== 'new') continue;
    ({ steps: out, results } = reschedule(out, results, i, [1, 2], 'good'));
  }
  return out;
}

/** The labels under the four buttons: where the card goes next, e.g. "this session", "3 days". */
export function previewForStep(
  step: WordStep,
  state: Partial<Sm2State> | null | undefined,
  appearances: number,
  now: Date = new Date()
): Record<Exclude<Rating, 'know'>, string> {
  const sm2 = (r: Exclude<Rating, 'know'>) => {
    const next = computeSm2Update(state, RATING_QUALITY[r], ratingAction(r));
    return formatInterval(next.next_review_at.getTime() - now.getTime());
  };
  const label = (r: Exclude<Rating, 'know'>) => {
    const d = decideLearning(step, r, appearances);
    if (d.needs.length > 0) return SESSION_LABEL;
    if (d.gaveUp) return 'tomorrow';
    return sm2(r);
  };
  return { again: label('again'), hard: label('hard'), good: label('good'), easy: label('easy') };
}
