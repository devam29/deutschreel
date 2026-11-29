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
 * (mastered or fast-tracked). Goal is A2 until Dev reaches B1 level
 * AND the B1 word list has been added (it isn't yet).
 */
export function goalProgress(stats: PersistentStatsPayload | null): GoalProgress | null {
  if (!stats) return null;
  const b1Missing = Boolean(stats.goal && stats.goal.a2.total > 0 && stats.goal.b1.total === 0);
  const goal = stats.stats.currentActiveLevel.startsWith('B1') && !b1Missing ? 'B1' : 'A2';
  let total: number;
  let learned: number;
  const real = stats.goal?.[goal === 'A2' ? 'a2' : 'b1'];
  if (real && real.total > 0) {
    // The real Goethe word lists (step 4)
    total = real.total;
    learned = real.learned;
  } else {
    const units = goal === 'A2' ? stats.units.filter((u) => A2_LEVELS.includes(u.cefrLevel)) : stats.units;
    total = units.reduce((s, u) => s + u.totalItems, 0);
    learned = units.reduce((s, u) => s + u.masteredItems + u.fastTrackedItems, 0);
  }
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
