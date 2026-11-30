/**
 * SM-2 Spaced Repetition Scheduler for DeutschReel.
 *
 * Early on, fixed short steps (step 8): a new word comes back the NEXT learning day,
 * then after about 3, 7 and 16 days. After that the normal SM-2 growth (interval × ease).
 *
 * Quality scale:
 * - 0 / 1 / 2: Forgot            → tomorrow again, then up the steps from the bottom; ease drops
 * - 3: Hard                      → a smaller step
 * - 4: Good                      → the next step
 * - 5: Easy                      → skips a step
 *
 * Special starts for a word that has never been scheduled:
 * - 'graduate'    passed today's learning steps           → 1 day   (also after relearning a forgotten word)
 * - 'new_easy'    "Easy" on a brand-new word              → 4 days
 * - 'fast_tracked' "I know this" on a new word            → 7 days  (a known word: 21 days or more)
 * - 'level_check' words the level check marked as known   → 21 days
 *
 * "In N days" means: due from the START of that learning day (03:00 in Zurich), so
 * yesterday's words are there for the first mission of the morning.
 */
import { addDays, learningDate, learningDayStart } from '@/lib/zurich-date';

export const EARLY_STEPS = [1, 3, 7, 16];
export const NEW_EASY_DAYS = 4;
export const NEW_KNOWN_DAYS = 7;
export const LEVEL_CHECK_DAYS = 21;

export interface Sm2State {
  status: 'unseen' | 'learning' | 'fast_tracked' | 'mastered';
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  mistake_count: number;
}

export interface Sm2Update extends Sm2State {
  next_review_at: Date;
}

export type Sm2Action = 'mastered' | 'fast_tracked' | 'again' | 'learning' | 'graduate' | 'new_easy' | 'level_check';

/** When a word due "in `days` days" becomes due. */
export function dueIn(days: number, now: Date = new Date()): Date {
  return learningDayStart(addDays(learningDate(now), days));
}

/** The next early step above `interval`, or null once the early steps are used up. */
const stepAbove = (interval: number) => EARLY_STEPS.find((d) => d > interval) ?? null;

/** The new interval after a passed review of an already scheduled word. */
export function nextInterval(interval: number, ease: number, quality: number): number {
  const step = stepAbove(interval);
  const good = step ?? Math.max(interval + 1, Math.round(interval * ease));
  if (quality <= 3) {
    // Hard: halfway to the next step; for long intervals only a little further.
    return step ? Math.max(interval + 1, Math.floor((interval + step) / 2)) : Math.max(interval + 1, Math.round(interval * 1.2));
  }
  if (quality >= 5) {
    // Easy: one step further than Good.
    const skip = step ? stepAbove(step) : null;
    return skip ?? Math.max(good + 1, Math.round((step ?? interval * ease) * (step ? ease : 1.3)));
  }
  return good;
}

export function computeSm2Update(
  current: Partial<Sm2State> | null | undefined,
  quality: number,
  action?: Sm2Action,
  now: Date = new Date()
): Sm2Update {
  let ease = Number(current?.ease_factor ?? 2.5);
  const interval = Number(current?.interval_days ?? 0);
  const reps = Number(current?.repetitions ?? 0);
  let mistakes = Number(current?.mistake_count ?? 0);

  const q = Math.max(0, Math.min(5, Math.round(quality)));
  /** Never scheduled yet (a word still in its first learning steps has 0 and 0). */
  const isNew = reps === 0 && interval === 0;

  const result = (status: Sm2State['status'], days: number, repetitions: number): Sm2Update => ({
    status,
    ease_factor: ease,
    interval_days: days,
    repetitions,
    mistake_count: mistakes,
    next_review_at: dueIn(days, now),
  });
  const raiseEase = (by: number) => {
    ease = Math.max(1.3, Math.min(3.0, Number((ease + by).toFixed(2))));
  };

  if (action === 'level_check') {
    raiseEase(0.1);
    return result('fast_tracked', LEVEL_CHECK_DAYS, 3);
  }

  if (action === 'fast_tracked') {
    raiseEase(0.1);
    if (isNew) return result('fast_tracked', NEW_KNOWN_DAYS, 3);
    const days = Math.max(21, interval > 0 ? Math.round(interval * 2.5) : 21);
    return result('fast_tracked', days, Math.max(3, reps + 1));
  }

  if (action === 'again' || q < 3) {
    mistakes += 1;
    raiseEase(-0.2);
    return result('learning', 1, 0);
  }

  if (action === 'graduate') {
    // Passed the learning steps (a new word, or a forgotten one): first check tomorrow.
    return result('learning', 1, Math.max(1, reps));
  }

  if (action === 'new_easy') {
    raiseEase(0.1);
    return result('mastered', NEW_EASY_DAYS, 2);
  }

  // Standard SM-2 ease update
  raiseEase(0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));

  const days = isNew ? (q >= 5 ? NEW_EASY_DAYS : 1) : nextInterval(interval, ease, q);
  const repetitions = reps + 1;
  const status: Sm2State['status'] = action === 'mastered' || days >= 7 || repetitions >= 2 ? 'mastered' : 'learning';
  return result(status, days, repetitions);
}
