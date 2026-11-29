/* What the grammar endpoints send to the browser. Safe to import there. */

import type { TopicStatus } from './srs';
import type { DrillFeedback, GrammarLevel, Lesson } from './types';

export interface TopicRow {
  id: string;
  order: number;
  level: GrammarLevel;
  title: string;
  mastery: number;
  status: TopicStatus;
  /** Learned at least once (lesson, level check or enough practice). */
  introduced: boolean;
  rusty: boolean;
  due: boolean;
  answers: number;
}

export interface GrammarOverview {
  level: GrammarLevel;
  topics: TopicRow[];
  /** "You are here": today's lesson, or the next one coming. */
  hereId: string | null;
}

export interface TopicPage {
  topic: TopicRow & { lesson: Lesson; drillCount: number; requires: { id: string; title: string; done: boolean }[] };
}

export interface PracticeResult {
  feedback: DrillFeedback;
  mastery: number;
  xp: number;
}
