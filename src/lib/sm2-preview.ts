import { computeSm2Update, type Sm2State } from '@/db/sm2';
import { daysBetween, learningDate } from '@/lib/zurich-date';

/*
 * What each answer button would do, computed with the REAL scheduler in
 * src/db/sm2.ts. Button → SM-2 quality:
 *   Again = 1 (forgot)   Hard = 3 (recalled with effort)
 *   Good  = 4 (recalled) Easy = 5 (instant)
 * "I know this" (new A1 words only) = fast_tracked action.
 */

export type Rating = 'again' | 'hard' | 'good' | 'easy' | 'know';

export const RATING_QUALITY: Record<Rating, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5,
  know: 5,
};

export function ratingAction(rating: Rating): 'again' | 'fast_tracked' | undefined {
  if (rating === 'again') return 'again';
  if (rating === 'know') return 'fast_tracked';
  return undefined;
}

/** The label for a due date: "tomorrow", "4 days" (counted in learning days). */
export function dueLabel(next: Date, now: Date = new Date()): string {
  const days = daysBetween(learningDate(now), learningDate(next));
  return days <= 1 ? 'tomorrow' : `${days} days`;
}

export function previewIntervals(
  current: Partial<Sm2State> | null | undefined,
  now: Date = new Date()
): Record<Exclude<Rating, 'know'>, string> {
  const label = (r: Exclude<Rating, 'know'>) => {
    const next = computeSm2Update(current, RATING_QUALITY[r], ratingAction(r), now);
    return dueLabel(next.next_review_at, now);
  };
  return { again: label('again'), hard: label('hard'), good: label('good'), easy: label('easy') };
}
