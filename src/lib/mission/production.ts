/*
 * Which review cards ask Dev to TYPE the German (pure, tested).
 *   - a word seen fewer than twice: recognition first, about a third typed
 *   - a word seen twice or more: at least half of those cards are typed
 */

/** `repetitions` from this value on means: met as a new word AND reviewed at least once. */
export const SEEN_TWICE = 2;
export const FRESH_SHARE = 1 / 3;

export interface ReviewCandidate {
  itemId: number;
  repetitions: number;
  /** Can this word be typed at all (see words/typing.ts)? */
  typeable: boolean;
  /** Typed first: nouns, verbs, adjectives. ("but" or "from" fit several German words.) */
  preferred?: boolean;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The ids of the cards to type today. The same seed gives the same choice. */
export function chooseProduction(cards: ReviewCandidate[], seed: string): Set<number> {
  const known = cards.filter((c) => c.repetitions >= SEEN_TWICE);
  const fresh = cards.filter((c) => c.repetitions < SEEN_TWICE);
  const take = (list: ReviewCandidate[], n: number) =>
    list
      .filter((c) => c.typeable)
      .sort((a, b) => Number(Boolean(b.preferred)) - Number(Boolean(a.preferred)) || hash(`${seed}:${a.itemId}`) - hash(`${seed}:${b.itemId}`))
      .slice(0, n)
      .map((c) => c.itemId);
  // With only one or two fresh cards, still ask for one: recall starts at the first review.
  const freshCount = fresh.length ? Math.max(1, Math.floor(fresh.length * FRESH_SHARE)) : 0;
  return new Set([...take(known, Math.ceil(known.length / 2)), ...take(fresh, freshCount)]);
}
