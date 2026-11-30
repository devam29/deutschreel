'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { sleepLine } from '@/lib/mission/sleep';
import type { Retention, Score, WeekScore } from '@/lib/mission/retention';

/*
 * Me → how much Dev actually keeps: two headline numbers and a 4-week trend.
 * The trend is two small bar charts with one measure each (never two scales in one),
 * every bar labelled with its number.
 */

const WEEK_NAMES = ['3 wks ago', '2 wks ago', 'Last week', 'This week'];
const BAR_HEIGHT = 72;

function Headline({ label, value, color }: { label: string; value: Score | null; color: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-[18px] bg-inner p-3.5">
      <span className="font-display text-[30px] font-bold leading-none tabular-nums" style={{ color }}>
        {value?.percent == null ? '–' : `${value.percent}%`}
      </span>
      <span className="text-[13px] font-bold leading-snug text-ink-2">{label}</span>
      <span className="text-[12px] font-semibold text-ink-3">
        {value?.total ? `${value.knew} of ${value.total}` : 'Nothing to count yet'}
      </span>
    </div>
  );
}

function Trend({ title, weeks, pick }: { title: string; weeks: WeekScore[]; pick: (w: WeekScore) => Score }) {
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-[13px] font-extrabold text-ink-2">{title}</figcaption>
      <ul className="grid grid-cols-4 gap-2">
        {weeks.map((w, i) => {
          const s = pick(w);
          const what = s.percent === null ? 'no answers' : `${s.percent}%, ${s.knew} of ${s.total}`;
          return (
            <li key={w.to} title={`${w.from} to ${w.to}: ${what}`} className="flex flex-col items-center gap-1">
              <span className="sr-only">{`${WEEK_NAMES[i]}: ${what}`}</span>
              <span aria-hidden="true" className="text-[12px] font-extrabold tabular-nums text-ink">
                {s.percent === null ? '–' : `${s.percent}%`}
              </span>
              <span aria-hidden="true" className="flex w-full items-end justify-center border-b border-[color:var(--line-strong)]" style={{ height: BAR_HEIGHT }}>
                <span
                  className="w-6 rounded-t-[4px] bg-cyan"
                  style={{ height: s.percent === null ? 0 : Math.max(2, Math.round((s.percent / 100) * BAR_HEIGHT)) }}
                />
              </span>
              <span aria-hidden="true" className="text-[11px] font-bold text-ink-3">{WEEK_NAMES[i]}</span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

export function MemoryCard() {
  const [data, setData] = useState<Retention | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/retention', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('retention'))))
      .then((d: Retention) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const last = data?.last ?? null;
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-[18px] font-semibold text-ink">Memory</h2>
      {failed ? (
        <p className="text-[14px] font-semibold text-ink-3">Could not load your retention.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <Headline label={last && !last.today ? 'Kept at the last morning check' : 'Yesterday’s words you knew today'} value={last} color="var(--primary)" />
            <Headline label="Reviews right this week" value={data?.week ?? null} color="var(--cyan)" />
          </div>
          {last && (
            <p className="flex items-start gap-2.5 text-[14px] font-bold leading-snug text-ink">
              <FridayOrb size="sm" />
              <span>
                <span className="sr-only">Friday says: </span>
                {sleepLine(last.knew, last.total)}
              </span>
            </p>
          )}
          {data && (
            <>
              <Trend title="Reviews right, last 4 weeks" weeks={data.trend} pick={(w) => w.reviews} />
              <Trend title="Morning check, last 4 weeks" weeks={data.trend} pick={(w) => w.sleep} />
            </>
          )}
          <p className="text-[12px] font-semibold text-ink-3">“Knew it” means any answer except Again. Counted from your missions.</p>
        </>
      )}
    </Card>
  );
}
