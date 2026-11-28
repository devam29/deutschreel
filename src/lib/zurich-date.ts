/*
 * Calendar days in Dev's timezone (Europe/Zurich), as 'YYYY-MM-DD' text.
 * A "day" for missions and streaks always means a Zurich day, even if the
 * server runs elsewhere (e.g. Vercel in the US later).
 */

const ZURICH_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Zurich',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** 'YYYY-MM-DD' for the given moment in Zurich. */
export function zurichDate(now: Date = new Date()): string {
  return ZURICH_DAY.format(now); // en-CA formats as YYYY-MM-DD
}

/** Whole calendar days from a to b ('YYYY-MM-DD'), e.g. ('2026-11-27','2026-11-28') = 1. */
export function daysBetween(a: string, b: string): number {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/*
 * Midnight grace: a "learning day" ends at 03:00 Zurich time, not at midnight.
 * A mission started at 23:40 can be finished at 00:30 and still counts for
 * the day it was started. Missions and streaks use this date.
 */
export const DAY_ROLLOVER_HOUR = 3;

const ZURICH_PARTS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Zurich',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});

/** 'YYYY-MM-DD' of the learning day: before 03:00 in Zurich it is still the previous day. */
export function learningDate(now: Date = new Date()): string {
  const p = Object.fromEntries(ZURICH_PARTS.formatToParts(now).map((x) => [x.type, x.value]));
  const y = Number(p.year);
  const m = Number(p.month);
  const d = Number(p.day);
  const hour = Number(p.hour);
  if (hour >= DAY_ROLLOVER_HOUR) return `${p.year}-${p.month}-${p.day}`;
  const prev = new Date(Date.UTC(y, m - 1, d - 1)); // plain calendar maths, no timezone involved
  return prev.toISOString().slice(0, 10);
}
