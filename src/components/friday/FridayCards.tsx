'use client';

import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { PressButton } from '@/components/ui/PressButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import type { UsageSummary } from '@/lib/ai/meter';
import type { MemoryFact, QuietMode } from '@/lib/friday/types';

/* The Me tab's Friday section: her budget, how chatty she is, what she remembers. */

interface FridayMe {
  budget: UsageSummary;
  quiet: QuietMode;
  facts: MemoryFact[];
  hasKey: boolean;
}

const QUIET: { id: QuietMode; label: string; hint: string }[] = [
  { id: 'normal', label: 'Normal', hint: 'At most 6 comments in a mission, with at least 4 cards between them.' },
  { id: 'fewer', label: 'Fewer', hint: 'At most 3 comments in a mission, with at least 8 cards between them.' },
  { id: 'off', label: 'Off', hint: 'She says nothing during missions. You can still tap her to ask.' },
];

/** Small amounts need more decimals, or everything reads $0.00. */
export function dollars(v: number): string {
  if (v === 0) return '$0.00';
  return v < 0.1 ? `$${v.toFixed(4)}` : `$${v.toFixed(2)}`;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-[14px] font-bold text-ink-3">{label}</dt>
      <dd className="text-[16px] font-extrabold tabular-nums text-ink">{value}</dd>
    </div>
  );
}

export function FridayCards() {
  const [data, setData] = useState<FridayMe | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/friday/me', { cache: 'no-store' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setData(d as FridayMe);
      setError(null);
    } catch {
      setError('Could not load Friday’s details.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setQuiet = async (quiet: QuietMode) => {
    setData((d) => (d ? { ...d, quiet } : d));
    const res = await fetch('/api/friday/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quiet }),
    }).catch(() => null);
    if (!res?.ok) await load();
  };

  const forget = async (id: number) => {
    setConfirming(null);
    await fetch(`/api/friday/memory?id=${id}`, { method: 'DELETE' }).catch(() => null);
    await load();
  };

  if (error) {
    return (
      <Card className="flex flex-col gap-3">
        <p role="alert" className="text-[14px] font-bold text-danger">{error}</p>
        <PressButton variant="secondary" onClick={() => void load()}>Try again</PressButton>
      </Card>
    );
  }
  const b = data?.budget;

  return (
    <>
      <Card className="flex flex-col gap-3">
        <h2 className="text-[18px] font-semibold text-ink">Friday&apos;s budget</h2>
        {b ? (
          <>
            <dl className="flex flex-col gap-1.5">
              <Row label="Today" value={dollars(b.todayUsd)} />
              <Row label="This month" value={dollars(b.monthUsd)} />
              <Row label="Left this month" value={`${dollars(b.leftUsd)} of ${dollars(b.budgetUsd)}`} />
              <Row label="Calls today" value={`${b.callsToday} of ${b.dailyCap}`} />
            </dl>
            <ProgressBar value={b.budgetUsd ? (b.monthUsd / b.budgetUsd) * 100 : 100} label="Share of this month's budget used" tone="cyan" />
            <p className="text-[13px] font-semibold text-ink-3">
              Estimates for every Gemini call in the app, including speaking, stories and the studio voice.
            </p>
            {b.capped && (
              <p className="text-[13px] font-bold text-streak">
                {b.capped === 'daily-cap' ? "Today's calls are used up." : "This month's budget is used up."} Friday uses her short notes.
              </p>
            )}
            {data && !data.hasKey && <p className="text-[13px] font-bold text-streak">No Gemini key: Friday is in offline mode.</p>}
          </>
        ) : (
          <p className="text-[14px] font-semibold text-ink-3">Loading…</p>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 id="quiet-title" className="text-[18px] font-semibold text-ink">Friday in missions</h2>
        <div role="radiogroup" aria-labelledby="quiet-title" className="grid grid-cols-3 gap-2">
          {QUIET.map((q) => {
            const active = data?.quiet === q.id;
            return (
              <button
                key={q.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={!data}
                onClick={() => void setQuiet(q.id)}
                className={`min-h-[48px] cursor-pointer rounded-[14px] text-[14px] font-extrabold transition-transform active:translate-y-[3px] ${
                  active ? 'bg-primary text-on-primary shadow-[0_4px_0_var(--primary-shadow)]' : 'bg-inner text-ink-2 shadow-[0_4px_0_var(--shadow-deep)]'
                }`}
              >
                {q.label}
              </button>
            );
          })}
        </div>
        <p className="text-[13px] font-semibold text-ink-3">{QUIET.find((q) => q.id === data?.quiet)?.hint ?? ''}</p>
      </Card>

      <Card className="flex flex-col gap-2">
        <h2 className="text-[18px] font-semibold text-ink">What Friday knows about you</h2>
        <p className="text-[13px] font-semibold text-ink-3">
          Collected from your chats (never passwords, money, health or very private things). Delete anything you like.
        </p>
        {data && data.facts.length === 0 && <p className="py-2 text-[14px] font-bold text-ink-2">Nothing yet.</p>}
        <ul className="flex flex-col">
          {data?.facts.map((f) => (
            <li key={f.id} className="flex min-h-[56px] items-center justify-between gap-3 border-t border-[color:var(--line)] py-1.5">
              <span className="text-[15px] text-ink">{f.fact}</span>
              {confirming === f.id ? (
                <span className="flex shrink-0 gap-1.5">
                  <button type="button" onClick={() => void forget(f.id)} className="min-h-[44px] cursor-pointer rounded-[12px] bg-[rgba(255,155,155,0.16)] px-3 text-[13px] font-extrabold text-danger">
                    Delete
                  </button>
                  <button type="button" onClick={() => setConfirming(null)} className="min-h-[44px] cursor-pointer rounded-[12px] bg-inner px-3 text-[13px] font-extrabold text-ink-2">
                    Keep
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirming(f.id)}
                  aria-label={`Delete: ${f.fact}`}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] bg-inner text-ink-3 hover:text-danger"
                >
                  <Trash2 className="h-[18px] w-[18px]" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
