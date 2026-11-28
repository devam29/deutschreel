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
