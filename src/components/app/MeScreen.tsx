'use client';

import { useState } from 'react';
import { FileUp, Gauge, LogOut, Volume2, VolumeX } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { PressButton } from '@/components/ui/PressButton';
import { FridayCards } from '@/components/friday/FridayCards';
import { useAppState } from './AppStateProvider';
import { DailyTimeCard } from './DailyTimeCard';
import { MemoryCard } from './MemoryCard';
import { PageHeader } from './AppShell';
import { goalProgress, wordsReviewed } from './progress';

const LEVELS = ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1'];

function Stat({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <Card className="flex flex-col gap-1">
      <span className="font-display text-[30px] font-bold leading-none tabular-nums" style={{ color }}>
        {value}
      </span>
      <span className="text-[14px] font-bold text-ink-3">{label}</span>
    </Card>
  );
}

async function logOut() {
  await fetch('/api/logout', { method: 'POST' }).catch(() => null);
  window.location.replace('/login');
}

export function MeScreen() {
  const { statsData, soundMuted, toggleSound, openSyllabusImport, refreshStats } = useAppState();
  const level = statsData?.stats.currentActiveLevel ?? null;
  const [savingLevel, setSavingLevel] = useState<string | null>(null);
  const setLevel = async (L: string) => {
    if (L === level || savingLevel) return;
    setSavingLevel(L);
    try {
      await fetch('/api/stats', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentActiveLevel: L }),
      });
      await refreshStats();
    } finally {
      setSavingLevel(null);
    }
  };
  const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '–' : n.toLocaleString('en-US'));
  const goal = goalProgress(statsData);
  const reviewed = wordsReviewed(statsData);

  return (
    <>
      <PageHeader title="Me" subtitle="Your progress so far" />
      {/* Laptop: the cards flow into 2 or 3 columns. */}
      <div className="flex flex-col gap-4 px-5 desk:block desk:columns-2 desk:gap-5 desk:px-8 wide:columns-3 desk:[&>*]:mb-5 desk:[&>*]:break-inside-avoid">
        <div className="grid grid-cols-2 gap-3">
          <Stat value={fmt(statsData?.stats.xp)} label="XP" color="var(--primary)" />
          <Stat value={fmt(statsData?.stats.streakDays)} label="day streak" color="var(--streak)" />
          <Stat value={fmt(reviewed)} label="words reviewed" color="var(--cyan)" />
          <Stat value={fmt(statsData?.memorySummary.dueReviewsCount)} label="due for review" color="var(--das)" />
        </div>

        <Card className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[18px] font-semibold text-ink">{goal ? `${goal.goal} goal` : 'Goal'}</h2>
            <span className="text-[15px] font-extrabold text-cyan">{goal ? `${goal.percent}%` : '–'}</span>
          </div>
          <ProgressBar value={goal?.percent ?? 0} label={goal ? `${goal.goal} goal progress` : 'Goal progress'} tone="cyan" />
          <p className="text-[13px] font-semibold text-ink-3">
            {goal
              ? `${fmt(goal.learned)} of ${fmt(goal.total)} items learned (mastered or fast-tracked).`
              : 'Loading…'}
          </p>
        </Card>

        <MemoryCard />

        <DailyTimeCard />

        <Card className="flex flex-col gap-3">
          <h2 id="level-title" className="text-[18px] font-semibold text-ink">
            Your level
          </h2>
          <div role="radiogroup" aria-labelledby="level-title" className="grid grid-cols-5 gap-1.5">
            {LEVELS.map((L) => {
              const active = (savingLevel ?? level) === L;
              return (
                <button
                  key={L}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={Boolean(savingLevel)}
                  onClick={() => void setLevel(L)}
                  className={`flex min-h-[48px] cursor-pointer items-center justify-center rounded-[14px] text-[14px] font-extrabold transition-transform active:translate-y-[3px] ${
                    active
                      ? 'bg-primary text-on-primary shadow-[0_4px_0_var(--primary-shadow)]'
                      : 'bg-inner text-ink-2 shadow-[0_4px_0_var(--shadow-deep)]'
                  }`}
                >
                  {L}
                </button>
              );
            })}
          </div>
          <p className="text-[13px] font-semibold text-ink-3">
            Grammar topics and new words follow this level. If you haven&apos;t started today&apos;s mission, it updates right away.
          </p>
          {level === 'B1' && statsData?.goal?.b1.total === 0 && (
            <p className="text-[13px] font-semibold text-streak">
              B1 words aren&apos;t added yet. New words come from A1 and A2 until they are.
            </p>
          )}
          <PressButton href="/placement" variant="secondary" fullWidth>
            <Gauge className="h-5 w-5 text-cyan" aria-hidden="true" />
            {statsData?.stats.placementState === 'done' ? 'Redo the level check' : 'Take the level check (5 min)'}
          </PressButton>
        </Card>

        <FridayCards />

        <Card className="flex flex-col gap-1" padded={false}>
          <h2 className="px-5 pt-5 pb-2 text-[18px] font-semibold text-ink">Settings</h2>
          <button
            type="button"
            role="switch"
            aria-checked={!soundMuted}
            onClick={toggleSound}
            className="flex min-h-[56px] cursor-pointer items-center justify-between gap-3 px-5 text-left"
          >
            <span className="flex items-center gap-3 text-[16px] font-bold text-ink">
              {soundMuted ? (
                <VolumeX className="h-5 w-5 text-ink-3" aria-hidden="true" />
              ) : (
                <Volume2 className="h-5 w-5 text-primary" aria-hidden="true" />
              )}
              Sound effects
            </span>
            <span
              aria-hidden="true"
              className={`relative h-8 w-[52px] rounded-full transition-colors ${soundMuted ? 'bg-inner' : 'bg-primary'}`}
            >
              <span
                className={`absolute top-1 h-6 w-6 rounded-full transition-[left] ${
                  soundMuted ? 'left-1 bg-ink-3' : 'left-[24px] bg-on-primary'
                }`}
              />
            </span>
          </button>
          <div className="px-5 pt-2 pb-5">
            <PressButton variant="secondary" fullWidth onClick={openSyllabusImport}>
              <FileUp className="h-5 w-5" aria-hidden="true" />
              Import a syllabus PDF
            </PressButton>
            <PressButton variant="secondary" fullWidth onClick={() => void logOut()} className="mt-3">
              <LogOut className="h-5 w-5" aria-hidden="true" />
              Log out on this device
            </PressButton>
          </div>
        </Card>
      </div>
    </>
  );
}
