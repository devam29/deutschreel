import type { PersistentStatsPayload } from '@/types';

/*
 * Small calculations shared by Today and Me. Everything here is derived
 * from the real /api/stats payload; placeholders are marked as such.
 */

const A2_LEVELS = ['A1.1', 'A1.2', 'A2.1', 'A2.2'];

export interface GoalProgress {
  goal: 'A2' | 'B1';
  percent: number;
  learned: number;
  total: number;
}

/**
 * Share of items in the goal's levels that are "learned"
 * (mastered or fast-tracked). Goal is A2 until Dev reaches B1 level.
 */
export function goalProgress(stats: PersistentStatsPayload | null): GoalProgress | null {
  if (!stats) return null;
  const goal = stats.stats.currentActiveLevel.startsWith('B1') ? 'B1' : 'A2';
  const units = goal === 'A2' ? stats.units.filter((u) => A2_LEVELS.includes(u.cefrLevel)) : stats.units;
  const total = units.reduce((s, u) => s + u.totalItems, 0);
  const learned = units.reduce((s, u) => s + u.masteredItems + u.fastTrackedItems, 0);
  const raw = total > 0 ? (learned / total) * 100 : 0;
  // Never show "0%" once something is learned; Math.round would hide small wins.
  const percent = learned > 0 ? Math.max(1, Math.round(raw)) : 0;
  return { goal, percent, learned, total };
}

/** Items Dev has touched at least once (learning + fast-tracked + mastered). */
export function wordsReviewed(stats: PersistentStatsPayload | null): number | null {
  if (!stats) return null;
  const m = stats.memorySummary;
  return m.learningCount + m.fastTrackedCount + m.masteredCount;
}

/* ---------- Today's Mission preview (step 3 builds the real mission) ---------- */

/** PLACEHOLDER: planned new items per day until step 3 decides the real number. */
export const PLANNED_NEW_PER_DAY = 8;
/** PLACEHOLDER: cap on reviews in one mission, so a backlog can't make it huge. */
export const MISSION_REVIEW_CAP = 20;

export interface MissionPreview {
  reviews: number;
  newItems: number;
  minutes: number;
}

export function missionPreview(stats: PersistentStatsPayload | null): MissionPreview | null {
  if (!stats) return null;
  const reviews = Math.min(stats.memorySummary.dueReviewsCount, MISSION_REVIEW_CAP);
  const newItems = Math.min(PLANNED_NEW_PER_DAY, stats.memorySummary.unseenCount);
  // PLACEHOLDER estimate: ~20s per review, ~45s per new item, 3 min grammar, 2 min listening.
  const est = reviews * (20 / 60) + newItems * (45 / 60) + 3 + 2;
  const minutes = Math.max(10, Math.min(20, Math.round(est)));
  return { reviews, newItems, minutes };
}
