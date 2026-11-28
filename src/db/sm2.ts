/**
 * SM-2 Spaced Repetition Scheduler for DeutschReel.
 * Quality scale:
 * - 0 / 1 / 2: Forgot / Hard mistake -> reset interval to 1 day, increment mistake_count, status = 'learning'
 * - 3: Good recall -> standard SM-2 progression, status = 'learning' (or 'mastered' once interval >= 14)
 * - 4: Easy / Confident recall -> accelerated SM-2 progression, status = 'mastered' once repetitions >= 2
 * - 5: Instant Memory Unlock -> status = 'fast_tracked', interval = 21 days
 */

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

export function computeSm2Update(
  current: Partial<Sm2State> | null | undefined,
  quality: number,
  action?: 'mastered' | 'fast_tracked' | 'again' | 'learning'
): Sm2Update {
  let ease = Number(current?.ease_factor ?? 2.5);
  let interval = Number(current?.interval_days ?? 0);
  let reps = Number(current?.repetitions ?? 0);
  let mistakes = Number(current?.mistake_count ?? 0);

  const q = Math.max(0, Math.min(5, Math.round(quality)));
  const now = new Date();

  if (action === 'fast_tracked' || q === 5) {
    const nextInterval = Math.max(21, interval > 0 ? Math.round(interval * 2.5) : 21);
    const nextReview = new Date(now.getTime() + nextInterval * 86400 * 1000);
    return {
      status: 'fast_tracked',
      ease_factor: Math.min(3.0, Number((ease + 0.1).toFixed(2))),
      interval_days: nextInterval,
      repetitions: Math.max(3, reps + 1),
      mistake_count: mistakes,
      next_review_at: nextReview,
    };
  }

  if (action === 'again' || q < 3) {
    mistakes += 1;
    reps = 0;
    interval = 1;
    ease = Math.max(1.3, Number((ease - 0.2).toFixed(2)));
    const nextReview = new Date(now.getTime() + 12 * 3600 * 1000); // Review again in 12 hours
    return {
      status: 'learning',
      ease_factor: ease,
      interval_days: interval,
      repetitions: reps,
      mistake_count: mistakes,
      next_review_at: nextReview,
    };
  }

  // Standard SM-2 ease update
  ease = ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  ease = Math.max(1.3, Math.min(3.0, Number(ease.toFixed(2))));

  if (reps === 0) {
    interval = q >= 4 ? 3 : 1;
  } else if (reps === 1) {
    interval = q >= 4 ? 7 : 6;
  } else {
    interval = Math.max(1, Math.round(interval * ease));
  }
  reps += 1;

  const status: Sm2State['status'] =
    action === 'mastered' || interval >= 7 || reps >= 2
      ? 'mastered'
      : 'learning';

  const nextReview = new Date(now.getTime() + interval * 86400 * 1000);

  return {
    status,
    ease_factor: ease,
    interval_days: interval,
    repetitions: reps,
    mistake_count: mistakes,
    next_review_at: nextReview,
  };
}
