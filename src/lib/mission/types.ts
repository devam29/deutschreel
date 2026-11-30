import type { Rating } from '@/lib/sm2-preview';
import type { QuietMode } from '@/lib/friday/types';
import type { ClientDrill, Drill, DrillFeedback, GrammarLevel, Lesson } from '@/lib/grammar/types';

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
  /** Kind of word from the lists ("noun", "verb" …). */
  pos?: string;
  /** Typed cards: every German answer that counts (the card's word first). */
  accept?: string[];
  /** A word forgotten 3 times or more. */
  leech?: boolean;
  /** A correction card from Friday: show the English first, ask for the German. */
  fix?: { wrong: string; note: string; /** Kind of mistake, e.g. "case". */ type?: string };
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

/**
 * A repeat of a word inside the same mission (Anki-style learning step).
 * stage 1 = soon (after 3-5 other cards), stage 2 = later in the mission.
 * origin 'new' = a word met today, 'lapse' = an old word Dev forgot.
 */
export interface LearnInfo {
  stage: 1 | 2;
  /** 'extra' = one more short check of a hard word, not a learning step. */
  origin: 'new' | 'lapse' | 'extra';
}

/** Friday's memory hook for a hard word. */
export interface WordHook {
  text: string;
  /** Only when Hindi really helps. */
  hindi: string;
}

/** What Friday said about Dev's own sentence. */
export interface SentenceFeedback {
  /** null = she could not check it (offline or limit reached). */
  good: boolean | null;
  note: string;
  corrected: string;
}

export type MissionStep =
  /** sleep = the morning check of yesterday's words; mode 'produce' = type the German. */
  | { kind: 'review'; word: WordCardData; learn?: LearnInfo; sleep?: boolean; mode?: 'produce' }
  /** "Write your own sentence with …" (why: a hard word, or one of today's). */
  | { kind: 'sentence'; word: WordCardData; why: 'hard' | 'today' }
  /** Today's new grammar topic. */
  | { kind: 'lesson'; topicId: string; title: string; level: GrammarLevel; lesson: Lesson }
  /** One grammar drill. The stored copy has the answers; the browser gets them only after answering. */
  | { kind: 'exercise'; topicId: string; topicTitle: string; drill: Drill; purpose: 'intro' | 'review' }
  | { kind: 'new'; word: WordCardData; canFastTrack: boolean }
  // Missions built before step 7 (old Grammar Lab); kept so a started one can be finished.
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
  /** typed = what Dev wrote on a typed card; override = "my answer was right too". */
  | { kind: 'word'; rating: Rating; typed?: string; override?: boolean }
  | { kind: 'sentence'; text?: string; skip?: boolean }
  | { kind: 'grammar-intro' }
  | { kind: 'lesson' }
  | { kind: 'exercise'; text?: string; choice?: number }
  | { kind: 'choice'; choiceIndex: number };

export interface StepResult {
  answer: StepAnswer;
  correct: boolean | null;
  xp: number;
  /** Word left the learning steps with this answer and got a normal SM-2 date. */
  graduated?: boolean;
  /** An old review card was forgotten and went back into learning. */
  lapse?: boolean;
  /** Grammar drills: the right answer and why. */
  feedback?: DrillFeedback;
  /** Typed word cards: was the typed answer right? */
  typedCorrect?: boolean;
  /** Own-sentence cards. */
  sentence?: SentenceFeedback;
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
  grammar: { minutes: number; lessonTopic: string | null; reviewTopics: string[] };
  /** Yesterday's words checked first, and how many reviews are typed. */
  memory?: { sleep: number; yesterday: boolean; produced: number; leeches: number; sentences: number };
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
  /** Old words forgotten today and relearned in the mission. */
  relearned?: number;
  /** Extra repeat cards answered (learning steps). */
  repeatsDone?: number;
  correctChoices: number;
  totalChoices: number;
  /** The morning check: how many of last time's words Dev still knew. */
  sleep?: { knew: number; total: number };
  fridayLine: string;
}

type DistributeOmit<T, K extends string> = T extends unknown ? Omit<T, K> : never;

/** A step as the browser gets it: drills without their answers. */
export type ClientMissionStep =
  | Exclude<MissionStep, { kind: 'exercise' }>
  | (DistributeOmit<Extract<MissionStep, { kind: 'exercise' }>, 'drill'> & { drill: ClientDrill });

/** What the browser receives. */
export interface ClientMission {
  id: number;
  date: string;
  steps: (ClientMissionStep & {
    intervals?: Record<'again' | 'hard' | 'good' | 'easy', string>;
    friday: string;
    /** Earlier mistakes on this word or topic. */
    mistakeCount?: number;
    /** The word touches Dev's life (from Friday's memory). */
    lifeWord?: boolean;
    /** Memory hook for a hard word (shown on the back). */
    hook?: WordHook;
    /** Dev's own sentence with this word (shown on the back). */
    mySentence?: string;
  })[];
  /** What Friday's trigger engine needs. */
  fridayInfo?: { quiet: QuietMode; daysSinceLast: number | null };
  /** The words checked first are yesterday's (false: from before a day off). */
  sleepYesterday?: boolean;
  results: (StepResult | null)[];
  currentIndex: number;
  total: number;
  estimatedMinutes: number;
  counts: {
    reviews: number;
    newWords: number;
    lessons: number;
    grammarDrills: number;
    listening: number;
    repeats: number;
    /** Yesterday's words at the start. */
    sleep: number;
    sentences: number;
  };
  xpEarned: number;
  completed: boolean;
  summary: MissionSummary | null;
}
