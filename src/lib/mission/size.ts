/*
 * How big today's mission is. Dev picks the minutes in Me; everything follows from it:
 *   grammar     about 35 % of the time (30 % on days without a new lesson)
 *   listening   one item
 *   sentences   two "write your own sentence" cards
 *   vocabulary  the rest: yesterday's words and the due reviews first (up to 70 % of it),
 *               new words only get the time that is left
 * Safe to import in the browser. Tested in tests/mission-size.test.ts.
 */

export const DAILY_OPTIONS = [15, 20, 30, 45, 60] as const;
export type DailyMinutes = (typeof DAILY_OPTIONS)[number];
export const DEFAULT_MINUTES: DailyMinutes = 20;

export const asDailyMinutes = (n: unknown): DailyMinutes =>
  DAILY_OPTIONS.includes(Number(n) as DailyMinutes) ? (Number(n) as DailyMinutes) : DEFAULT_MINUTES;

/** Seconds per kind of card. */
export const SECONDS = { review: 20, produce: 30, new: 45, repeat: 12, lesson: 90, exercise: 45, listen: 45, sentence: 45 } as const;
/** A new word costs its first look plus two quick repeats. */
export const NEW_WORD_SECONDS = SECONDS.new + 2 * SECONDS.repeat;

export const GRAMMAR_SHARE = 0.35;
/** Reviews may use this much of the vocabulary time (yesterday's words may use more). */
export const REVIEW_SHARE_OF_VOCAB = 0.7;
/** A review costs this on average: about half are typed. */
export const AVERAGE_REVIEW_SECONDS = (SECONDS.review + SECONDS.produce) / 2;
export const MIN_REVIEW_DRILLS = 4;
/** Sentence cards the time is set aside for. */
export const SENTENCES_PLANNED = 2;

const LIMITS: Record<DailyMinutes, { reviewDrills: number; newWords: number }> = {
  15: { reviewDrills: 8, newWords: 8 },
  20: { reviewDrills: 8, newWords: 12 },
  30: { reviewDrills: 12, newWords: 18 },
  45: { reviewDrills: 18, newWords: 24 },
  60: { reviewDrills: 24, newWords: 30 },
};

export interface MissionSize {
  minutes: DailyMinutes;
  /** Practice drills that follow the lesson card. */
  introDrills: number;
  reviewDrills: number;
  grammarSeconds: number;
  /** Most word reviews today (yesterday's words are always asked, even beyond this). */
  maxReviews: number;
  /** New words in the time left after this many word reviews. Can be 0 on a heavy day. */
  newWords: (reviews: number) => number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function missionSize(minutes: number, hasLesson: boolean): MissionSize {
  const m = asDailyMinutes(minutes);
  const total = m * 60;
  const introDrills = hasLesson ? (m === 15 ? 1 : 2) : 0;
  const lessonSeconds = hasLesson ? SECONDS.lesson + introDrills * SECONDS.exercise : 0;
  const reviewDrills = clamp(
    Math.round((GRAMMAR_SHARE * total - lessonSeconds) / SECONDS.exercise),
    MIN_REVIEW_DRILLS,
    LIMITS[m].reviewDrills
  );
  const grammarSeconds = lessonSeconds + reviewDrills * SECONDS.exercise;
  const vocabSeconds = total - grammarSeconds - SECONDS.listen - SENTENCES_PLANNED * SECONDS.sentence;
  const maxReviews = Math.floor((vocabSeconds * REVIEW_SHARE_OF_VOCAB) / AVERAGE_REVIEW_SECONDS);
  return {
    minutes: m,
    introDrills,
    reviewDrills,
    grammarSeconds,
    maxReviews,
    newWords: (reviews) =>
      clamp(Math.floor((vocabSeconds - reviews * AVERAGE_REVIEW_SECONDS) / NEW_WORD_SECONDS), 0, LIMITS[m].newWords),
  };
}
