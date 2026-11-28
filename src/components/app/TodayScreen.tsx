'use client';

import Link from 'next/link';
import { Flame, Target } from 'lucide-react';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { Pill } from '@/components/ui/Pill';
import { STARTER_STORIES } from '@/data/curriculum';
import { useAppState } from './AppStateProvider';
import { goalProgress, missionPreview, wordsReviewed } from './progress';

/* Layout follows the approved mockup board "A+B · Today". */

function fridayLine(due: number | null, reviewed: number | null): string {
  if (due === null || reviewed === null) return 'Moin Dev! Let me look at your notes for a second…';
  if (reviewed === 0) return 'Our first mission together! I will keep it short. Promise.';
  if (due >= 20) return `${due} words are piling up for review. Let's rescue them before they fade.`;
  if (due > 0) return `${due} ${due === 1 ? 'word is' : 'words are'} waiting for a review. Quick win before Kaffee?`;
  return 'No reviews due. Perfect day to learn something new.';
}

const BONUS_REELS = [
  {
    href: '/practice/reels',
    kicker: 'REELS',
    title: 'Listen & feel cards',
    bg: 'linear-gradient(180deg, #3B2D8C, #1E1650)',
    shadow: '#120C33',
    kickerColor: '#C9BEFF',
  },
  {
    href: '/practice/games',
    kicker: 'SPEED GAME',
    title: 'der, die, das in 60s',
    bg: 'linear-gradient(180deg, #13685A, #0B3530)',
    shadow: '#062420',
    kickerColor: '#9DF2DA',
  },
  {
    href: '/practice/read',
    kicker: 'STORY',
    title: STARTER_STORIES[0]?.title ?? 'A short story',
    bg: 'linear-gradient(180deg, #8C3A2A, #4A1D14)',
    shadow: '#2E110B',
    kickerColor: '#FFC6A8',
  },
];

export function TodayScreen() {
  const { statsData } = useAppState();
  const streak = statsData?.stats.streakDays ?? null;
  const goal = goalProgress(statsData);
  const mission = missionPreview(statsData);
  const due = statsData ? statsData.memorySummary.dueReviewsCount : null;
  const reviewed = wordsReviewed(statsData);

  const chips = [
    { top: mission ? String(mission.reviews) : '–', bottom: 'review' },
    { top: mission ? String(mission.newItems) : '–', bottom: 'new' },
    { top: '1 bite', bottom: 'grammar' },
    { top: '1 clip', bottom: 'listen' },
  ];

  return (
    <div className="flex flex-col gap-5 px-5 pt-7">
      {/* Greeting + pills */}
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[28px] font-bold leading-none text-ink">Hallo Dev!</h1>
        <div className="flex gap-1.5">
          <Pill
            tone="streak"
            icon={<Flame className="h-3.5 w-3.5" aria-hidden="true" />}
            label={streak === null ? 'Streak loading' : `${streak}-day streak`}
          >
            {streak === null ? '–' : `${streak} ${streak === 1 ? 'day' : 'days'}`}
          </Pill>
          <Pill
            tone="cyan"
            icon={<Target className="h-3.5 w-3.5" aria-hidden="true" />}
            label={goal ? `${goal.goal} goal ${goal.percent}% done` : 'Goal progress loading'}
          >
            {goal ? `${goal.goal} · ${goal.percent}%` : '–'}
          </Pill>
        </div>
      </div>

      {/* Friday + speech bubble */}
      <div className="flex items-end gap-3.5">
        <FridayOrb size="lg" />
        <p
          aria-live="polite"
          className="rounded-[20px_20px_20px_6px] border border-[color:var(--line)] bg-surface px-3.5 py-3 text-[15px] font-semibold leading-snug text-ink"
        >
          <span className="sr-only">Friday says: </span>
          {fridayLine(due, reviewed)}
        </p>
      </div>

      {/* Today's Mission (opens the Reels feed until step 3 builds the real mission) */}
      <Link
        href="/practice/reels"
        className="group flex flex-col gap-3.5 rounded-[28px] bg-primary p-5 text-on-primary shadow-[0_5px_0_var(--primary-shadow),0_18px_40px_-12px_rgba(237,200,94,0.25)] transition-[transform,box-shadow] duration-100 active:translate-y-[5px] active:shadow-none"
      >
        <span className="flex items-center justify-between gap-3">
          <span className="flex flex-col gap-0.5">
            <span className="text-[12px] font-extrabold tracking-[0.08em] text-on-primary-muted">
              TODAY&apos;S MISSION
            </span>
            <span className="font-display text-[26px] font-bold leading-tight">
              {mission ? `${mission.minutes} min · 4 steps` : 'Loading…'}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-on-primary transition-transform group-hover:scale-105"
          >
            <svg width="22" height="22" viewBox="0 0 24 24">
              <path d="M8 5l11 7-11 7z" fill="#EDC85E" />
            </svg>
          </span>
        </span>
        <span className="grid grid-cols-4 gap-1.5 text-center text-[12px] font-extrabold leading-tight">
          {chips.map((c) => (
            <span key={c.bottom} className="rounded-[12px] bg-[rgba(255,255,255,0.7)] px-0.5 py-2">
              {c.top}
              <br />
              {c.bottom}
            </span>
          ))}
        </span>
        <span className="sr-only">Start today&apos;s mission</span>
      </Link>

      {/* Bonus reels */}
      <section aria-labelledby="bonus-title" className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between">
          <h2 id="bonus-title" className="text-[18px] font-semibold text-ink">
            Bonus reels
          </h2>
          <span className="text-[12px] font-bold text-ink-3">best after your mission</span>
        </div>
        <ul className="no-scrollbar -mx-5 flex gap-2.5 overflow-x-auto px-5 pb-2">
          {BONUS_REELS.map((r) => (
            <li key={r.href} className="shrink-0">
              <Link
                href={r.href}
                className="flex h-[168px] w-[130px] flex-col justify-between rounded-[22px] p-3 text-ink transition-transform active:translate-y-[4px]"
                style={{ background: r.bg, boxShadow: `0 4px 0 ${r.shadow}` }}
              >
                <span className="text-[11px] font-extrabold" style={{ color: r.kickerColor }}>
                  {r.kicker}
                </span>
                <span className="font-display text-[16px] font-semibold leading-snug">{r.title}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
