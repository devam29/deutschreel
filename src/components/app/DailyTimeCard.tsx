'use client';

import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { DAILY_OPTIONS } from '@/lib/mission/size';

/* Me → how long today's mission should be. */

export function DailyTimeCard() {
  const [minutes, setMinutes] = useState<number | null>(null);
  const [saving, setSaving] = useState<number | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/settings', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('settings'))))
      .then((d: { dailyMinutes: number }) => setMinutes(d.dailyMinutes))
      .catch(() => setNote('Could not load your daily time.'));
  }, []);

  const choose = async (m: number) => {
    if (saving !== null || m === minutes) return;
    setSaving(m);
    setNote(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dailyMinutes: m }),
      });
      const d = (await res.json()) as { dailyMinutes?: number; todayRebuilt?: boolean; error?: string };
      if (!res.ok) throw new Error(d.error);
      setMinutes(d.dailyMinutes ?? m);
      setNote(d.todayRebuilt ? 'Today’s mission is rebuilt in the new size.' : 'Applies from your next new mission.');
    } catch {
      setNote('Could not save. Try again.');
    } finally {
      setSaving(null);
    }
  };

  return (
    <Card className="flex flex-col gap-3">
      <h2 id="daily-title" className="text-[18px] font-semibold text-ink">
        Daily time
      </h2>
      <div role="radiogroup" aria-labelledby="daily-title" className="grid grid-cols-5 gap-1.5">
        {DAILY_OPTIONS.map((m) => {
          const active = (saving ?? minutes) === m;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={active}
              aria-label={`${m} minutes`}
              disabled={saving !== null || minutes === null}
              onClick={() => void choose(m)}
              className={`flex min-h-[52px] cursor-pointer flex-col items-center justify-center rounded-[14px] text-[16px] font-extrabold leading-none transition-transform active:translate-y-[3px] ${
                active
                  ? 'bg-primary text-on-primary shadow-[0_4px_0_var(--primary-shadow)]'
                  : 'bg-inner text-ink-2 shadow-[0_4px_0_var(--shadow-deep)]'
              }`}
            >
              {m}
              <span aria-hidden="true" className="text-[11px] font-bold">
                min
              </span>
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="text-[13px] font-semibold text-ink-3">
        {note ?? 'More minutes means more new words, more reviews and more grammar drills.'}
      </p>
    </Card>
  );
}
