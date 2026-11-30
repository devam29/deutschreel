import { sleepEnd } from './learning';
import type { MissionStep, StepResult, WordCardData } from './types';

/*
 * Where "write your own sentence" cards go (pure, tested).
 *   planned when the mission is built: up to 2, for words Dev found hard before;
 *     if there are not enough, today's new words fill in
 *   added while he plays: a word he finds hard today takes a filler's place,
 *     or gets its own card (never more than 3)
 */

export const SENTENCE_TARGET = 2;
export const SENTENCE_MAX = 3;
/** Cards between meeting a word and writing about it. */
export const SENTENCE_GAP = 5;

const itemOf = (s: MissionStep) => (s.kind === 'review' || s.kind === 'new' || s.kind === 'sentence' ? s.word.itemId : null);
/** Listening closes the mission: sentence cards go before it. */
const endOf = (steps: MissionStep[]) => (steps.at(-1)?.kind === 'listen' ? steps.length - 1 : steps.length);

const lastAppearance = (steps: MissionStep[], itemId: number) =>
  steps.reduce((at, s, i) => (itemOf(s) === itemId ? i : at), -1);

export interface SentenceCandidate {
  word: WordCardData;
  /** How often it was forgotten before (0 = not hard). */
  hardness: number;
}

export function planSentences(steps: MissionStep[], hard: SentenceCandidate[], fresh: WordCardData[]): MissionStep[] {
  const chosen: { word: WordCardData; why: 'hard' | 'today' }[] = hard
    .filter((c) => c.hardness > 0)
    .sort((a, b) => b.hardness - a.hardness)
    .slice(0, SENTENCE_TARGET)
    .map((c) => ({ word: c.word, why: 'hard' }));
  for (const word of fresh) {
    if (chosen.length >= SENTENCE_TARGET) break;
    if (!chosen.some((c) => c.word.itemId === word.itemId)) chosen.push({ word, why: 'today' });
  }
  const out = [...steps];
  chosen.forEach((c, k) => {
    // In the second half, some cards after the word was last on screen, the two apart.
    const floor = Math.floor(out.length * (0.55 + 0.25 * k));
    const after = lastAppearance(out, c.word.itemId) + 1 + SENTENCE_GAP;
    out.splice(Math.min(Math.max(floor, after), endOf(out)), 0, { kind: 'sentence', word: c.word, why: c.why });
  });
  return out;
}

/** Dev just found `word` hard (card `index`): make sure he gets to write with it. */
export function addHardSentence(
  steps: MissionStep[],
  results: (StepResult | null)[],
  index: number,
  word: WordCardData
): { steps: MissionStep[]; results: (StepResult | null)[] } {
  const unchanged = { steps, results };
  if (steps.some((s) => s.kind === 'sentence' && s.word.itemId === word.itemId)) return unchanged;
  const outSteps = [...steps];
  const outResults = [...results];
  const filler = steps.findIndex((s, i) => i > index && s.kind === 'sentence' && s.why === 'today' && !results[i]);
  if (filler >= 0) {
    outSteps.splice(filler, 1);
    outResults.splice(filler, 1);
  } else if (steps.filter((s) => s.kind === 'sentence').length >= SENTENCE_MAX) {
    return unchanged;
  }
  // After the word's own repeats, and not right away.
  const at = Math.min(
    Math.max(Math.max(lastAppearance(outSteps, word.itemId), index) + 1 + SENTENCE_GAP, sleepEnd(outSteps, outResults)),
    endOf(outSteps)
  );
  outSteps.splice(at, 0, { kind: 'sentence', word, why: 'hard' });
  outResults.splice(at, 0, null);
  return { steps: outSteps, results: outResults };
}
