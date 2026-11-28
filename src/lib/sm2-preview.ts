import { computeSm2Update, type Sm2State } from '@/db/sm2';

/*
 * What each answer button would do, computed with the REAL scheduler in
 * src/db/sm2.ts (which stays unchanged). Button → SM-2 quality:
 *   Again = 1 (forgot)   Hard = 3 (recalled with effort)
 *   Good  = 4 (recalled) Easy = 5 (instant; sm2.ts treats 5 as fast-track)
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

/** Human label for a delay in ms: "12 h", "1 day", "21 days", "45 min". */
export function formatInterval(ms: number): string {
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${Math.max(1, min)} min`;
  const hours = Math.round(ms / 3_600_000);
  if (hours < 24) return `${hours} h`;
  const days = Math.round(ms / 86_400_000);
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

export function previewIntervals(
  current: Partial<Sm2State> | null | undefined,
  now: Date = new Date()
): Record<Exclude<Rating, 'know'>, string> {
  const label = (r: Exclude<Rating, 'know'>) => {
    const next = computeSm2Update(current, RATING_QUALITY[r], ratingAction(r));
    return formatInterval(next.next_review_at.getTime() - now.getTime());
  };
  return { again: label('again'), hard: label('hard'), good: label('good'), easy: label('easy') };
}
