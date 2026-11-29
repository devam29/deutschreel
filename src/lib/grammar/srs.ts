import { daysBetween } from '@/lib/zurich-date';
import { GRAMMAR_LEVELS, type Drill, type GrammarLevel, type Topic } from './types';

/*
 * Spaced repetition per GRAMMAR TOPIC (words keep their own SM-2 in src/db/sm2.ts).
 * Pure rules, no database: tests/grammar-srs.test.ts.
 *
 *   mastery 0-100   up with right answers (harder drills count more), down with wrong ones
 *   due             wrong → tomorrow; right → 1, 2, 4, 7 or 14 days as mastery grows
 *   lesson          at most one new topic a day, rusty topics first, prerequisites done
 */

export type TopicStatus = 'new' | 'learning' | 'known';

export interface TopicState {
  topicId: string;
  mastery: number;
  /** Learning day of the real lesson; null = no lesson yet. */
  taughtOn: string | null;
  /** Taken as already known because it is below Dev's level. */
  assumed: boolean;
  /** Weak in the level check or in earlier mistakes: taught first. */
  rusty: boolean;
  /** Learning day it should come back; null = not scheduled. */
  dueOn: string | null;
  answers: number;
  correct: number;
}

export const emptyState = (topicId: string): TopicState => ({
  topicId, mastery: 0, taughtOn: null, assumed: false, rusty: false, dueOn: null, answers: 0, correct: 0,
});

export const START_ASSUMED = 60;
export const START_RUSTY = 25;
/** Enough to count a topic as a foundation for the next one. */
export const DONE_MASTERY = 40;
export const KNOWN_MASTERY = 80;
export const KNOWN_ANSWERS = 8;
/** After this many answers a topic counts as introduced even without a lesson card. */
export const SELF_TAUGHT_ANSWERS = 8;
/** A weak last lesson holds the next one back for at most this many days. */
export const MAX_LESSON_WAIT_DAYS = 3;
export const MAX_REVIEW_TOPICS = 4;

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function newMastery(mastery: number, correct: boolean, difficulty: number): number {
  const next = correct ? mastery + (100 - mastery) * (0.1 + 0.05 * difficulty) : mastery - mastery * (0.35 - 0.05 * difficulty);
  return Math.min(100, Math.max(0, Math.round(next * 10) / 10));
}

export function intervalDays(mastery: number): number {
  if (mastery < 40) return 1;
  if (mastery < 60) return 2;
  if (mastery < 75) return 4;
  if (mastery < 88) return 7;
  return 14;
}

export function statusOf(s: TopicState): TopicStatus {
  if (s.mastery >= KNOWN_MASTERY && s.answers >= KNOWN_ANSWERS) return 'known';
  return s.answers > 0 || s.taughtOn || s.assumed || s.rusty ? 'learning' : 'new';
}

/** The topic's state after one judged answer. `wrongToday` = it was already missed today. */
export function applyAnswer(s: TopicState, correct: boolean, difficulty: number, today: string, wrongToday = false): TopicState {
  const mastery = newMastery(s.mastery, correct, difficulty);
  return {
    ...s,
    mastery,
    answers: s.answers + 1,
    correct: s.correct + (correct ? 1 : 0),
    dueOn: addDays(today, !correct || wrongToday ? 1 : intervalDays(mastery)),
  };
}

export const introduced = (s: TopicState | undefined) =>
  Boolean(s && (s.taughtOn || s.assumed || s.answers >= SELF_TAUGHT_ANSWERS));
export const done = (s: TopicState | undefined) => introduced(s) && s!.mastery >= DONE_MASTERY;

const rank = (level: GrammarLevel) => GRAMMAR_LEVELS.indexOf(level);

/** The next topic that can be taught: rusty ones first, then the path at his level, then beyond. */
export function nextLessonTopic(topics: Topic[], states: Map<string, TopicState>, level: GrammarLevel): Topic | null {
  const open = topics.filter(
    (t) => !introduced(states.get(t.id)) && t.requires.every((r) => done(states.get(r)))
  );
  return (
    open.find((t) => states.get(t.id)?.rusty) ??
    open.find((t) => rank(t.level) <= rank(level)) ??
    open[0] ??
    null
  );
}

/** Today's lesson, or null: one a day, and only once the last one has settled. */
export function pickLesson(topics: Topic[], states: Map<string, TopicState>, level: GrammarLevel, today: string): Topic | null {
  const lessons = [...states.values()].filter((s) => s.taughtOn).sort((a, b) => b.taughtOn!.localeCompare(a.taughtOn!));
  const last = lessons[0];
  if (last) {
    const age = daysBetween(last.taughtOn!, today);
    if (age < 1) return null;
    // Of the topics taught on that day, all must have settled (or enough days passed).
    const unsettled = lessons.some((s) => s.taughtOn === last.taughtOn && s.mastery < DONE_MASTERY);
    if (unsettled && age < MAX_LESSON_WAIT_DAYS) return null;
  }
  return nextLessonTopic(topics, states, level);
}

/** Topics with something to review: introduced ones, plus rusty ones waiting for their lesson. */
const reviewable = (s: TopicState | undefined) => Boolean(s && (introduced(s) || s.rusty || s.answers > 0));

/**
 * Which topics the review drills come from, one entry per drill.
 * Due topics first, weakest first; if too few are due, the weakest others fill in.
 */
export function reviewPlan(topics: Topic[], states: Map<string, TopicState>, n: number, today: string, exclude: string[] = []): Topic[] {
  const pool = topics.filter((t) => !exclude.includes(t.id) && reviewable(states.get(t.id)) && t.drills.length > 0);
  if (n <= 0 || pool.length === 0) return [];
  const due = (t: Topic) => {
    const d = states.get(t.id)!.dueOn;
    return d !== null && d <= today;
  };
  const ordered = [...pool].sort(
    (a, b) => Number(due(b)) - Number(due(a)) || states.get(a.id)!.mastery - states.get(b.id)!.mastery || a.order - b.order
  );
  const chosen = ordered.slice(0, Math.min(MAX_REVIEW_TOPICS, Math.ceil(n / 2)));
  // Round robin, so the weakest topic gets any extra drill.
  return Array.from({ length: n }, (_, i) => chosen[i % chosen.length]);
}

export interface DrillHistory {
  /** Times answered, per drill id. */
  seen: Map<string, number>;
  /** Drills answered in the last few days. */
  recent: Set<string>;
}

export const noHistory = (): DrillHistory => ({ seen: new Map(), recent: new Set() });

/** How well a drill's difficulty suits the topic's mastery (0 = best). */
export function difficultyDistance(difficulty: number, mastery: number): number {
  const wanted = mastery < 40 ? 1 : mastery < 70 ? 2 : 3;
  return Math.abs(difficulty - wanted);
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface PickOptions {
  mastery: number;
  history: DrillHistory;
  /** Content ids of words Dev is learning or has learned. */
  words: Set<string>;
  /** Drills already chosen (this mission or this practice run). */
  taken: Drill[];
  seed: string;
  /** Most translations in one mission (each may cost an AI call). */
  maxTranslate?: number;
}

/**
 * The best next drill of a topic. In order of weight: not already chosen, not seen lately,
 * right difficulty, a type not used much yet, words Dev knows, least practised.
 */
export function pickDrill(topic: Topic, o: PickOptions): Drill | null {
  const takenIds = new Set(o.taken.map((d) => d.id));
  const translations = o.taken.filter((d) => d.type === 'translate').length;
  const typeCount = (type: string) => o.taken.filter((d) => d.type === type).length;
  const pool = topic.drills.filter(
    (d) => !takenIds.has(d.id) && !(d.type === 'translate' && translations >= (o.maxTranslate ?? Infinity))
  );
  const key = (d: Drill): number[] => [
    o.history.recent.has(d.id) ? 1 : 0,
    difficultyDistance(d.difficulty, o.mastery),
    typeCount(d.type),
    -Math.min(2, d.vocab.filter((v) => o.words.has(v)).length),
    o.history.seen.get(d.id) ?? 0,
    hash(`${o.seed}:${d.id}`),
  ];
  const keys = new Map(pool.map((d) => [d.id, key(d)]));
  const compare = (a: Drill, b: Drill) => {
    const x = keys.get(a.id)!;
    const y = keys.get(b.id)!;
    const i = x.findIndex((v, k) => v !== y[k]);
    return i < 0 ? 0 : x[i] - y[i];
  };
  return [...pool].sort(compare)[0] ?? null;
}
