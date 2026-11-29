import type { QuietMode, Trigger } from './types';

/*
 * Decides WHEN Friday speaks on her own during a mission (the AI only decides
 * WHAT she says). Pure functions, no browser or database: tested in
 * tests/friday-triggers.test.ts.
 *
 *   At least MIN_GAP silent cards between two comments.
 *   At most maxDuringCards comments while cards are running, plus one at the end
 *   (normal: 5 + 1 = 6 per mission).
 *   Each trigger only fires with some probability, so sometimes she stays quiet.
 */

export const LIMITS: Record<Exclude<QuietMode, 'off'>, { minGap: number; maxDuringCards: number; chance: number }> = {
  normal: { minGap: 4, maxDuringCards: 5, chance: 1 },
  fewer: { minGap: 8, maxDuringCards: 2, chance: 0.6 },
};

/** Most AI comment requests per mission (some are prepared but never needed). */
export const MAX_REQUESTS_PER_MISSION = 10;

export const CHANCE: Record<Trigger, number> = {
  'same-mistake': 0.9,
  'five-streak': 0.8,
  hesitation: 0.5,
  'life-word': 0.5,
  'after-break': 1,
  'late-night': 0.7,
  'mission-complete': 1,
};

/** How often one trigger may fire in a single mission. */
const PER_MISSION: Partial<Record<Trigger, number>> = {
  'after-break': 1,
  'late-night': 1,
  'five-streak': 2,
  'life-word': 2,
  hesitation: 2,
  'mission-complete': 1,
};

export const HESITATION_SECONDS = 15;
/** The hesitation comment is fetched a bit earlier, so it appears right on time. */
export const HESITATION_PREFETCH_SECONDS = 10;
export const STREAK_FOR_COMMENT = 5;
export const BREAK_DAYS = 2;

export interface EngineState {
  /** Cards shown since Friday last spoke. Starts high: she may speak on the first card. */
  cardsSinceComment: number;
  commentsInMission: number;
  correctRun: number;
  requests: number;
  used: Partial<Record<Trigger, number>>;
}

export function newEngineState(): EngineState {
  return { cardsSinceComment: 99, commentsInMission: 0, correctRun: 0, requests: 0, used: {} };
}

export function onNewCard(s: EngineState): EngineState {
  return { ...s, cardsSinceComment: s.cardsSinceComment + 1 };
}

/**
 * A new card appears. `carried` = a comment about the previous answer that shows
 * on THIS card, so the silent-card count starts again from here.
 */
export function enterCard(s: EngineState, carried: Trigger | null = null): EngineState {
  const next = onNewCard(s);
  return carried ? onSpoke(next, carried) : next;
}

export function onAnswer(s: EngineState, correct: boolean | null): EngineState {
  if (correct === null) return s;
  return { ...s, correctRun: correct ? s.correctRun + 1 : 0 };
}

/** May this trigger produce a comment right now? (No randomness here.) */
export function allowed(s: EngineState, quiet: QuietMode, trigger: Trigger): boolean {
  if (quiet === 'off') return false;
  if (s.requests >= MAX_REQUESTS_PER_MISSION && trigger !== 'mission-complete') return false;
  if ((s.used[trigger] ?? 0) >= (PER_MISSION[trigger] ?? Infinity)) return false;
  if (trigger === 'mission-complete') return true; // the one closing line
  const limit = LIMITS[quiet];
  // "At least N cards between comments": the card counter must be past N.
  return s.cardsSinceComment > limit.minGap && s.commentsInMission < limit.maxDuringCards;
}

/** The first candidate (in order of importance) that is allowed and wins its dice roll. */
export function decide(s: EngineState, quiet: QuietMode, candidates: Trigger[], rng: () => number = Math.random): Trigger | null {
  if (quiet === 'off') return null;
  for (const t of candidates) {
    if (!allowed(s, quiet, t)) continue;
    const factor = t === 'mission-complete' ? 1 : LIMITS[quiet].chance;
    if (rng() < CHANCE[t] * factor) return t;
  }
  return null;
}

/** An AI comment was requested (it may never be shown). */
export function onRequest(s: EngineState): EngineState {
  return { ...s, requests: s.requests + 1 };
}

/** A comment actually appeared on screen. */
export function onSpoke(s: EngineState, trigger: Trigger): EngineState {
  return {
    ...s,
    cardsSinceComment: trigger === 'mission-complete' ? s.cardsSinceComment : 0,
    commentsInMission: s.commentsInMission + 1,
    used: { ...s.used, [trigger]: (s.used[trigger] ?? 0) + 1 },
  };
}

export interface CardInfo {
  /** First card Dev sees in this visit. */
  isFirstInSession: boolean;
  isLastCard: boolean;
  isRepeatCard: boolean;
  lifeWord: boolean;
  /** Earlier mistakes on this word or topic. */
  mistakeCount: number;
  daysSinceLastSession: number | null;
  /** Hour in Zürich, 0-23. */
  zurichHour: number;
}

export interface CardPlan {
  /** Comment that belongs to this card as soon as it is shown. */
  now: Trigger | null;
  /** Comment to prepare, shown only if the answer turns out that way. */
  pending: { trigger: Trigger; when: 'wrong' | 'right' | 'finish' } | null;
}

export const isLateNight = (hour: number) => hour >= 23 || hour < 3;

/**
 * Third wrong answer (or later) on the same thing: Dev types it correctly.
 * This is a drill, not chatter, so the silent-card rule does not hold it back.
 * A new word has no "wrong" yet, and listening has nothing short to type.
 */
export function mustType(quiet: QuietMode, kind: string, earlierMistakes: number, correct: boolean | null): boolean {
  return quiet !== 'off' && correct === false && (kind === 'review' || kind === 'grammar-drill' || kind === 'exercise') && earlierMistakes + 1 >= 3;
}

/** What to prepare while Dev looks at a new card. */
export function planCard(s: EngineState, quiet: QuietMode, card: CardInfo, rng: () => number = Math.random): CardPlan {
  const atShow: Trigger[] = [];
  if (card.isFirstInSession && (card.daysSinceLastSession ?? 0) >= BREAK_DAYS) atShow.push('after-break');
  if (isLateNight(card.zurichHour)) atShow.push('late-night');
  if (card.lifeWord && !card.isRepeatCard) atShow.push('life-word');
  const now = decide(s, quiet, atShow, rng);

  // The closing line is prepared on the last card, whatever else happens there.
  if (card.isLastCard && allowed(s, quiet, 'mission-complete')) {
    return { now, pending: { trigger: 'mission-complete', when: 'finish' } };
  }
  if (now) return { now, pending: null };

  // The comment would appear on the NEXT card, so count that card in.
  const next = onNewCard(s);
  if (card.mistakeCount >= 1) {
    const t = decide(next, quiet, ['same-mistake'], rng);
    if (t) return { now: null, pending: { trigger: t, when: 'wrong' } };
  }
  if (s.correctRun === STREAK_FOR_COMMENT - 1) {
    const t = decide(next, quiet, ['five-streak'], rng);
    if (t) return { now: null, pending: { trigger: t, when: 'right' } };
  }
  return { now: null, pending: null };
}
