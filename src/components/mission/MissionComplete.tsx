'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useShortcuts } from '@/lib/ui/useShortcuts';
import { Flame, ShieldCheck, Sparkles, Trophy } from 'lucide-react';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { PressButton } from '@/components/ui/PressButton';
import type { MissionSummary } from '@/lib/mission/types';
import { sleepLine } from '@/lib/mission/sleep';

export function MissionComplete({
  summary,
  fridayLine,
  onFridayShown,
}: {
  summary: MissionSummary;
  /** Friday's own closing line (AI); without it the short note from the summary shows. */
  fridayLine?: string | null;
  onFridayShown?: () => void;
}) {
  useEffect(() => {
    if (fridayLine) onFridayShown?.();
  }, [fridayLine, onFridayShown]);

  const router = useRouter();
  useShortcuts({ escape: () => router.push('/'), enter: () => router.push('/') });
  const streakUp = summary.streakAfter > summary.streakBefore;
  return (
    <div className="flex dr-screen flex-col items-center gap-6 px-5 pt-14 pb-[calc(2.5rem+var(--safe-bottom))] text-center desk:mx-auto desk:max-w-[640px]">
      <div className="relative">
        <div
          aria-hidden="true"
          className="absolute -inset-10 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(255,138,76,0.35), transparent 70%)' }}
        />
        <FridayOrb size="lg" animated className="relative scale-125" />
      </div>

      <div className="flex flex-col gap-2">
        <h1 lang="de" className="text-[36px] font-bold leading-tight text-primary">
          Mission geschafft!
        </h1>
        <p className="mx-auto max-w-[320px] text-[16px] font-semibold leading-snug text-ink-2">
          <span className="sr-only">Friday says: </span>
          {fridayLine ?? summary.fridayLine}
        </p>
      </div>

      <ul className="grid w-full grid-cols-3 gap-2.5">
        <li className="flex flex-col items-center gap-1 rounded-[20px] border border-[color:var(--line)] bg-surface px-2 py-4">
          <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
          <span className="font-display text-[26px] font-bold text-primary">+{summary.xpEarned}</span>
          <span className="text-[12px] font-bold text-ink-3">XP earned</span>
        </li>
        <li className="flex flex-col items-center gap-1 rounded-[20px] border border-[color:var(--line)] bg-surface px-2 py-4">
          <Flame className="h-5 w-5 text-streak" aria-hidden="true" />
          <span className="font-display text-[26px] font-bold text-streak">
            {summary.streakAfter}
            {streakUp && <span className="text-[16px]"> (+1)</span>}
          </span>
          <span className="text-[12px] font-bold text-ink-3">day streak</span>
        </li>
        <li className="flex flex-col items-center gap-1 rounded-[20px] border border-[color:var(--line)] bg-surface px-2 py-4">
          <Trophy className="h-5 w-5 text-cyan" aria-hidden="true" />
          <span className="font-display text-[26px] font-bold text-cyan">{summary.wordsLearned}</span>
          <span className="text-[12px] font-bold text-ink-3">words learned</span>
        </li>
      </ul>

      {summary.sleep && (
        <p className="rounded-[16px] bg-inner px-4 py-3 text-[15px] font-bold leading-snug text-ink">
          {sleepLine(summary.sleep.knew, summary.sleep.total)}
        </p>
      )}
      {summary.shieldEarned && (
        <p className="flex items-center gap-2 rounded-full bg-[color:var(--success-bg)] px-4 py-2 text-[14px] font-bold text-das">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" /> New streak shield earned ({summary.shieldsAfter}/2)
        </p>
      )}
      {summary.totalChoices > 0 && (
        <p className="text-[14px] font-semibold text-ink-3">
          Quiz: {summary.correctChoices} of {summary.totalChoices} right
          {summary.relearned ? ` · ${summary.relearned} forgotten ${summary.relearned === 1 ? 'word' : 'words'} relearned` : ''}
        </p>
      )}

      <div className="mt-auto flex w-full flex-col gap-3">
        <PressButton href="/practice/reels" size="lg" fullWidth>
          Bonus reels
        </PressButton>
        <PressButton href="/" variant="secondary" fullWidth>
          Back to Today
        </PressButton>
      </div>
    </div>
  );
}
