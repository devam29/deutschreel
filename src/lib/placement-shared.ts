/* Placement-check bits that the browser also needs (no database code here). */

export const PLACEMENT_LEVELS = ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1'] as const;
export type PlacementLevel = (typeof PLACEMENT_LEVELS)[number];

/** 1 in every 5 "Yes" taps gets a meaning check. */
export const QUIZ_EVERY = 5;

/** Should the n-th "Yes" tap (1-based) get a meaning check? → the 2nd, 7th, 12th … */
export function needsQuiz(yesCount: number): boolean {
  return yesCount % QUIZ_EVERY === 2;
}

export interface PlacementWord {
  itemId: number;
  level: PlacementLevel;
  article: 'der' | 'die' | 'das' | null;
  german: string;
  /** 4 meanings for the follow-up check (the server re-checks the answer). */
  options: string[];
  correctIndex: number;
}

export interface PlacementGrammarQ {
  id: string;
  level: PlacementLevel;
  label: string;
  promptDe: string;
  promptEn: string;
  options: string[];
  correctIndex: number;
  explanationEn: string;
}

export interface PlacementCheck {
  words: PlacementWord[];
  grammar: PlacementGrammarQ[];
}

export interface LevelScore {
  vocab: number; // 0..1
  /** False when no words were asked at this level (B1 has no word list yet). */
  asked?: boolean;
  grammar: number | null; // 0..1, null = no question at this level
  score: number;
  solid: boolean;
}

export interface PlacementResult {
  level: PlacementLevel;
  perLevel: Record<PlacementLevel, LevelScore>;
  weakTopics: string[];
  quiz: { asked: number; correct: number };
  vocabLine: string;
  grammarLine: string;
  fridayLine: string;
}

export interface PlacementOutcome extends PlacementResult {
  previousLevel: string;
  fastTracked: { sampled: number; bulk: number };
  finishedAt: string;
}
