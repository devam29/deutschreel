import { addDays } from '@/lib/zurich-date';
import type { MissionStep, StepResult } from './types';

/*
 * The morning "sleep test" (pure, tested): which words to ask before anything else.
 *   - the new words of the last mission before today (at most 3 days back)
 *   - words forgotten in the last 2 days
 */

export interface PastMission {
  mission_date: string;
  steps_json: MissionStep[];
  results_json: (StepResult | null)[];
}

export const NEW_LOOKBACK_DAYS = 3;
export const LAPSE_LOOKBACK_DAYS = 2;

/** Ids of the new words Dev actually met in one mission. */
export function newWordsOf(m: PastMission): number[] {
  return (m.steps_json ?? []).flatMap((s, i) => (s.kind === 'new' && m.results_json?.[i] ? [s.word.itemId] : []));
}

const before = (missions: PastMission[], today: string) =>
  missions.filter((m) => m.mission_date < today).sort((a, b) => b.mission_date.localeCompare(a.mission_date));

const lastNewMission = (earlier: PastMission[], today: string) =>
  earlier.find((m) => m.mission_date >= addDays(today, -NEW_LOOKBACK_DAYS) && newWordsOf(m).length > 0);

/** Are the morning words really from yesterday (and not from before a day off)? */
export const fromYesterday = (missions: PastMission[], today: string) =>
  lastNewMission(before(missions, today), today)?.mission_date === addDays(today, -1);

export function sleepCandidates(missions: PastMission[], today: string): number[] {
  const earlier = before(missions, today);
  const ids = new Set<number>();
  const lastWithNew = lastNewMission(earlier, today);
  if (lastWithNew) for (const id of newWordsOf(lastWithNew)) ids.add(id);
  for (const m of earlier) {
    if (m.mission_date < addDays(today, -LAPSE_LOOKBACK_DAYS)) continue;
    (m.steps_json ?? []).forEach((s, i) => {
      if (s.kind === 'review' && m.results_json?.[i]?.lapse) ids.add(s.word.itemId);
    });
  }
  return [...ids];
}

/** Friday's verdict once the sleep test is done. */
export function sleepLine(knew: number, total: number): string {
  if (total === 0) return '';
  const score = `You kept ${knew} of ${total} from last time.`;
  if (knew === total) return `${score} All of them. That's how it's done.`;
  if (knew / total >= 0.8) return `${score} That's how it's done.`;
  if (knew / total >= 0.5) return `${score} The rest get another round today.`;
  return `${score} Rough night. We go again, and they will stick.`;
}
