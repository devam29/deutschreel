import type { Rating } from '@/lib/sm2-preview';

/* Data shapes for Today's Mission (stored as JSON in the `missions` table). */

export interface WordCardData {
  itemId: number;
  german: string; // without the article, e.g. "Haltestelle"
  article: 'der' | 'die' | 'das' | null;
  plural: string;
  english: string;
  hindi: string | null; // only real Devanagari, never placeholders
  exampleDe: string;
  exampleEn: string;
  chNote: string | null;
  level: string;
}

export interface GrammarDrill {
  id: string;
  promptDe: string;
  promptEn: string;
  options: string[];
  correctIndex: number;
  explanationEn: string;
}

export interface ListenOption {
  id: string;
  en: string;
  isCorrect: boolean;
}

export type MissionStep =
  | { kind: 'review'; word: WordCardData }
  | { kind: 'new'; word: WordCardData; canFastTrack: boolean }
  | {
      kind: 'grammar-intro';
      topicId: string;
      category: string;
      title: string;
      rule: string;
      hindiBridge: string;
      examples: { de: string; en: string }[];
    }
  | { kind: 'grammar-drill'; topicId: string; category: string; topicTitle: string; drill: GrammarDrill }
  | {
      kind: 'listen';
      sourceId: string; // starter card id or `item-<id>`
      itemId: number | null;
      audioText: string;
      options: ListenOption[];
    };

export type StepKind = MissionStep['kind'];

export type StepAnswer =
  | { kind: 'word'; rating: Rating }
  | { kind: 'grammar-intro' }
  | { kind: 'choice'; choiceIndex: number };

export interface StepResult {
  answer: StepAnswer;
  correct: boolean | null;
  xp: number;
}

export interface SkipCounts {
  hindiPlaceholder: number;
  templateScript: number;
  exampleMissingWord: number;
  brokenMeaning: number;
  placeholderExample: number;
  duplicate: number;
}

export interface MissionBuildStats {
  newSkipped: SkipCounts;
  newScanned: number;
  reviewSkipped: SkipCounts;
  reviewsDueTotal: number;
  grammarReason: 'mistakes' | 'rotation';
  listenSource: 'starter' | 'lexicon' | 'none';
}

export interface MissionSummary {
  xpEarned: number;
  completionBonus: number;
  streakBefore: number;
  streakAfter: number;
  streakChange: string;
  shieldsAfter: number;
  shieldEarned: boolean;
  wordsLearned: number;
  correctChoices: number;
  totalChoices: number;
  fridayLine: string;
}

/** What the browser receives. */
export interface ClientMission {
  id: number;
  date: string;
  steps: (MissionStep & { intervals?: Record<'again' | 'hard' | 'good' | 'easy', string>; friday: string })[];
  results: (StepResult | null)[];
  currentIndex: number;
  total: number;
  estimatedMinutes: number;
  counts: { reviews: number; newWords: number; grammarDrills: number; listening: number };
  xpEarned: number;
  completed: boolean;
  summary: MissionSummary | null;
}
