'use client';

import { FileUp, Volume2, VolumeX } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { PressButton } from '@/components/ui/PressButton';
import { useAppState } from './AppStateProvider';
import { PageHeader } from './AppShell';
import { goalProgress, wordsReviewed } from './progress';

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

export function MeScreen() {
  const { statsData, soundMuted, toggleSound, openSyllabusImport } = useAppState();
  const fmt = (n: number | null | undefined) => (n === null || n === undefined ? '–' : n.toLocaleString('en-US'));
  const goal = goalProgress(statsData);
  const reviewed = wordsReviewed(statsData);

  return (
    <>
      <PageHeader title="Me" subtitle="Your progress so far" />
      <div className="flex flex-col gap-4 px-5">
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
          </div>
        </Card>
      </div>
    </>
  );
}
