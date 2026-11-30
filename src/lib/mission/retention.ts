import { addDays } from '@/lib/zurich-date';
import { newWordsOf, type PastMission } from './sleep';

/*
 * "How much do I keep?" (pure, tested), worked out from the missions themselves:
 *   sleep test   words from last time, asked first thing the next day
 *   reviews      every spaced review (not the quick repeats inside a mission)
 * "Knew it" = any answer except Again.
 */

export const TREND_WEEKS = 4;

export interface Score {
  knew: number;
  total: number;
  /** null while there is nothing to measure. */
  percent: number | null;
}

export interface WeekScore {
  from: string;
  to: string;
  reviews: Score;
  sleep: Score;
}

export interface Retention {
  /** The newest morning check. */
  last: (Score & { day: string; today: boolean }) | null;
  week: Score;
  /** Oldest first; the last one ends today. */
  trend: WeekScore[];
}

export const score = (knew: number, total: number): Score => ({
  knew,
  total,
  percent: total ? Math.round((100 * knew) / total) : null,
});

interface Answer {
  day: string;
  knew: boolean;
  sleep: boolean;
}

function answers(missions: PastMission[]): Answer[] {
  const ordered = [...missions].sort((a, b) => a.mission_date.localeCompare(b.mission_date));
  const out: Answer[] = [];
  let lastNew = new Set<number>();
  for (const m of ordered) {
    (m.steps_json ?? []).forEach((s, i) => {
      const r = m.results_json?.[i];
      if (s.kind !== 'review' || s.learn || !r || r.answer.kind !== 'word') return;
      // Missions from before step 8 don't mark the sleep test: a word that was new last time counts.
      out.push({ day: m.mission_date, knew: r.answer.rating !== 'again', sleep: Boolean(s.sleep) || lastNew.has(s.word.itemId) });
    });
    const fresh = newWordsOf(m);
    if (fresh.length) lastNew = new Set(fresh);
  }
  return out;
}

export function retention(missions: PastMission[], today: string): Retention {
  const all = answers(missions);
  const of = (list: Answer[]) => score(list.filter((a) => a.knew).length, list.length);
  const between = (from: string, to: string) => all.filter((a) => a.day >= from && a.day <= to);
  const lastDay = all.filter((a) => a.sleep && a.day <= today).map((a) => a.day).sort().at(-1);
  const trend = Array.from({ length: TREND_WEEKS }, (_, i) => {
    const to = addDays(today, -7 * (TREND_WEEKS - 1 - i));
    const from = addDays(to, -6);
    const week = between(from, to);
    return { from, to, reviews: of(week), sleep: of(week.filter((a) => a.sleep)) };
  });
  return {
    last: lastDay ? { day: lastDay, today: lastDay === today, ...of(all.filter((a) => a.sleep && a.day === lastDay)) } : null,
    week: of(between(addDays(today, -6), today)),
    trend,
  };
}
