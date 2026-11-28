import { daysBetween } from './zurich-date';

/*
 * Streak rules (pure functions, no database):
 * - Completing the day's mission adds +1, at most once per day.
 * - Completing on the next day continues the streak.
 * - Each fully missed day needs one shield. Enough shields → they are used up
 *   and the streak survives. Not enough → the streak restarts.
 * - Every 7-day milestone (7, 14, 21 …) earns 1 shield, max 2.
 *
 * A streak with no recorded date (lastStreakDate = null) is the old fake
 * default value from before step 3, so it counts as 0.
 */

export const MAX_SHIELDS = 2;
export const SHIELD_EVERY_DAYS = 7;

export interface StreakState {
  streakDays: number;
  shields: number;
  /** Zurich date of the last completed mission, 'YYYY-MM-DD', or null. */
  lastStreakDate: string | null;
}

export type StreakChange = 'first' | 'same-day' | 'continued' | 'shield-saved' | 'reset';

export interface StreakResult extends StreakState {
  change: StreakChange;
  shieldsUsed: number;
  shieldEarned: boolean;
}

/** Days fully missed between the last completion and `today` (0 if none). */
function missedDays(last: string, today: string): number {
  return Math.max(0, daysBetween(last, today) - 1);
}

/**
 * The streak to SHOW today, before today's mission is done.
 * Shows the current run if it is still alive (or can still be saved by shields), else 0.
 */
export function effectiveStreak(state: StreakState, today: string): number {
  if (!state.lastStreakDate) return 0;
  const missed = missedDays(state.lastStreakDate, today);
  if (missed === 0) return state.streakDays;
  return missed <= state.shields ? state.streakDays : 0;
}

/** New streak state after completing today's mission. */
export function applyMissionCompletion(state: StreakState, today: string): StreakResult {
  const base = { shieldsUsed: 0, shieldEarned: false };

  if (state.lastStreakDate === today) {
    return { ...state, ...base, change: 'same-day' };
  }

  let streakDays: number;
  let shields = state.shields;
  let change: StreakChange;
  let shieldsUsed = 0;

  if (!state.lastStreakDate) {
    streakDays = 1;
    change = 'first';
  } else {
    const missed = missedDays(state.lastStreakDate, today);
    if (missed === 0) {
      streakDays = state.streakDays + 1;
      change = 'continued';
    } else if (missed <= shields) {
      shieldsUsed = missed;
      shields -= missed;
      streakDays = state.streakDays + 1;
      change = 'shield-saved';
    } else {
      streakDays = 1;
      change = 'reset';
    }
  }

  let shieldEarned = false;
  if (streakDays % SHIELD_EVERY_DAYS === 0 && shields < MAX_SHIELDS) {
    shields += 1;
    shieldEarned = true;
  }

  return { streakDays, shields, lastStreakDate: today, change, shieldsUsed, shieldEarned };
}
