import type { DbClient } from '@/db/client';
import { goalCounts } from '@/lib/goal';
import { effectiveStreak } from '@/lib/streak';
import { daysBetween, learningDate } from '@/lib/zurich-date';
import { listFacts } from './memory';
import { strictnessFor } from './types';

/* The few lines Friday gets with every request. Kept small on purpose: tokens cost money. */

export const GERMAN_SHARE: Record<string, number> = { 'A1.1': 15, 'A1.2': 25, 'A2.1': 35, 'A2.2': 50, B1: 70 };

/** Whole learning days since the last day Dev did something in a mission (null = never). */
export async function daysSinceLastSession(db: DbClient, now: Date = new Date()): Promise<number | null> {
  const today = learningDate(now);
  const r = await db.query<{ last: string | null }>(
    `SELECT MAX(mission_date) AS last FROM missions
     WHERE (current_index > 0 OR completed_at IS NOT NULL) AND mission_date < $1`,
    [today]
  );
  return r.rows[0]?.last ? daysBetween(r.rows[0].last, today) : null;
}

export interface FridayContext {
  level: string;
  a2Percent: number;
  streak: number;
  zurichTime: string;
  daysSinceLast: number | null;
  mistakes: { label: string; type: string; count: number }[];
  facts: string[];
}

export async function buildContext(db: DbClient, now: Date = new Date()): Promise<FridayContext> {
  const s = await db.query<{ current_active_level: string; streak_days: number; streak_shields: number; last_streak_date: string | null }>(
    `SELECT current_active_level, streak_days, streak_shields, last_streak_date FROM user_stats WHERE id = 1`
  );
  const stats = s.rows[0];
  const goal = await goalCounts(db);
  const mistakes = await db.query<{ label: string; mistake_type: string; count: number }>(
    `SELECT label, mistake_type, count FROM mistakes ORDER BY count DESC, last_seen DESC LIMIT 5`
  );
  const facts = await listFacts(db);
  return {
    level: stats?.current_active_level ?? 'A1.1',
    a2Percent: goal.a2.total ? Math.round((goal.a2.learned / goal.a2.total) * 100) : 0,
    streak: stats
      ? effectiveStreak(
          { streakDays: stats.streak_days, shields: stats.streak_shields, lastStreakDate: stats.last_streak_date },
          learningDate(now)
        )
      : 0,
    zurichTime: new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(now),
    daysSinceLast: await daysSinceLastSession(db, now),
    mistakes: mistakes.rows.map((m) => ({ label: m.label.slice(0, 80), type: m.mistake_type, count: Number(m.count) })),
    facts: facts.slice(0, 10).map((f) => f.fact),
  };
}

export function contextText(c: FridayContext): string {
  const share = GERMAN_SHARE[c.level] ?? 30;
  return [
    `Dev's level: ${c.level}. Use about ${share}% German, and only German he can follow at this level.`,
    `A2 goal: ${c.a2Percent}%. Streak: ${c.streak} day(s). Zurich time: ${c.zurichTime}.`,
    c.daysSinceLast === null ? 'No earlier session recorded.' : `Days since the last session: ${c.daysSinceLast}.`,
    c.mistakes.length
      ? `Recent mistakes: ${c.mistakes.map((m) => `${m.type} "${m.label}" x${m.count} (${strictnessFor(m.count)})`).join('; ')}.`
      : 'No recorded mistakes.',
    c.facts.length ? `What you remember about him: ${c.facts.join(' ')}` : 'You remember nothing about him yet.',
  ].join('\n');
}
