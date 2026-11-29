/* Shapes of the grammar track. Safe to import in the browser. */

import type { MistakeType } from '@/lib/mistakes';

export type GrammarLevel = 'A1.1' | 'A1.2' | 'A2.1' | 'A2.2' | 'B1';
export const GRAMMAR_LEVELS: GrammarLevel[] = ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1'];

export type DrillType = 'gap' | 'mc' | 'order' | 'transform' | 'fix' | 'translate';
export const DRILL_TYPES: DrillType[] = ['gap', 'mc', 'order', 'transform', 'fix', 'translate'];

export const DRILL_TYPE_LABEL: Record<DrillType, string> = {
  gap: 'Fill the gap',
  mc: 'Choose one',
  order: 'Build the sentence',
  transform: 'Change the sentence',
  fix: 'Find the mistake',
  translate: 'Say it in German',
};

export interface Drill {
  id: string;
  topicId: string;
  type: DrillType;
  difficulty: 1 | 2 | 3;
  /** The question: a sentence with ___, an instruction, a faulty sentence, or English to translate. */
  prompt: string;
  /** English meaning or context ('' for translate). */
  english: string;
  /** Every accepted answer. Multiple choice: the right option. */
  answers: string[];
  /** Multiple choice only. */
  options?: string[];
  correct?: number;
  /** Word order only. */
  tiles?: string[];
  explanation: string;
  /** Ids of words from content/vocab used in the drill. */
  vocab: string[];
}

export interface GrammarTable {
  title: string;
  head: string[];
  rows: string[][];
}

export interface Topic {
  id: string;
  /** Teaching order (from the file name). */
  order: number;
  level: GrammarLevel;
  /** Kind of mistake a wrong answer counts as. */
  type: MistakeType;
  title: string;
  requires: string[];
  /** Ids this topic had in the old Grammar Lab. */
  oldIds: string[];
  explanation: string;
  tables: GrammarTable[];
  rule: string;
  examples: { de: string; en: string }[];
  mistakes: { wrong: string; right: string; why: string }[];
  /** Only where Hindi really helps; otherwise ''. */
  hindi: string;
  /** Swiss usage where relevant; otherwise ''. */
  ch: string;
  drills: Drill[];
}

/** The explanation of a topic, as shown on the lesson card and the topic page. */
export type Lesson = Pick<Topic, 'explanation' | 'tables' | 'rule' | 'examples' | 'mistakes' | 'hindi' | 'ch'>;

export const lessonOf = (t: Topic): Lesson => ({
  explanation: t.explanation,
  tables: t.tables,
  rule: t.rule,
  examples: t.examples,
  mistakes: t.mistakes,
  hindi: t.hindi,
  ch: t.ch,
});

export const clientDrill = (d: Drill): ClientDrill => ({
  id: d.id,
  topicId: d.topicId,
  type: d.type,
  difficulty: d.difficulty,
  prompt: d.prompt,
  english: d.english,
  ...(d.options ? { options: d.options } : {}),
  ...(d.tiles ? { tiles: d.tiles } : {}),
});

/** What the phone gets: the question without the answers. */
export interface ClientDrill {
  id: string;
  topicId: string;
  type: DrillType;
  difficulty: number;
  prompt: string;
  english: string;
  options?: string[];
  tiles?: string[];
}

export interface DrillFeedback {
  correct: boolean;
  /** Short hint about what was wrong, or a gentle note when right. */
  note: string;
  /** A correct answer to show. */
  expected: string;
  explanation: string;
  /** 'friday' = a free translation Friday judged; 'unjudged' = she couldn't, so it doesn't count. */
  judgedBy?: 'friday' | 'unjudged';
  /** Row in grammar_answers, for "Why?". */
  answerId?: number;
}

export interface DrillResponse {
  text?: string;
  choice?: number;
}
