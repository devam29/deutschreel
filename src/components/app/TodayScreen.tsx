'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Flame, Gauge, Target } from 'lucide-react';
import { PressButton } from '@/components/ui/PressButton';
import type { ClientMission } from '@/lib/mission/types';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { Pill } from '@/components/ui/Pill';
import { STARTER_STORIES } from '@/data/curriculum';
import { useAppState } from './AppStateProvider';
import { goalProgress, wordsReviewed } from './progress';

/* Layout follows the approved mockup board "A+B · Today". */

function fridayLine(mission: ClientMission | null, due: number | null, reviewed: number | null): string {
  if (mission?.completed) return 'Done for today. The bonus reels are all yours, champion.';
  if (mission && mission.currentIndex > 0) return `You stopped at step ${mission.currentIndex}. I saved your spot. Shall we?`;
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

const shortTitle = (title: string) => title.split(/[(:,—]/)[0].trim();

/** Today's grammar in one line: the new topic, or the topics being practised. */
function grammarLine(mission: ClientMission | null): string | null {
  for (const s of mission?.steps ?? []) {
    if (s.kind === 'lesson' || s.kind === 'grammar-intro') return `New grammar: ${shortTitle(s.title)}`;
  }
  const practised = [...new Set((mission?.steps ?? []).flatMap((s) => (s.kind === 'exercise' ? [shortTitle(s.topicTitle)] : [])))];
  return practised.length ? `Grammar practice: ${practised.slice(0, 2).join(', ')}` : null;
}

export function TodayScreen() {
  const { statsData, refreshStats } = useAppState();
  const [skipping, setSkipping] = useState(false);
  // Offer the level check once: until Dev starts it or taps Skip.
  const offerPlacement = Boolean(statsData) && !statsData?.stats.placementState && !skipping;
  const skipPlacement = async () => {
    setSkipping(true);
    await fetch('/api/placement', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'skip' }),
    });
    void refreshStats();
  };
  const streak = statsData?.stats.streakDays ?? null;
  const goal = goalProgress(statsData);
  const reviewed = wordsReviewed(statsData);
  const [mission, setMission] = useState<ClientMission | null>(null);
  const [missionError, setMissionError] = useState(false);

  // Today's mission is built (once per Zurich day) the first time it is requested.
  useEffect(() => {
    let alive = true;
    fetch('/api/mission', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('mission'))))
      .then((m: ClientMission) => {
        if (alive) setMission(m);
      })
      .catch(() => {
        if (alive) setMissionError(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const due = mission ? mission.counts.reviews : statsData ? statsData.memorySummary.dueReviewsCount : null;
  const started = Boolean(mission && mission.currentIndex > 0 && !mission.completed);
  const topic = grammarLine(mission);
  const morning = mission && !mission.completed && mission.currentIndex < mission.counts.sleep ? mission.counts.sleep : 0;
  const morningLine = morning
    ? `${mission?.sleepYesterday ? 'Yesterday’s' : 'Last time’s'} ${morning === 1 ? 'word: check it first' : `${morning} words: check them first`}`
    : null;

  const chips = mission
    ? [
        { top: String(mission.counts.reviews), bottom: 'review' },
        { top: String(mission.counts.newWords), bottom: 'new' },
        { top: `${mission.counts.grammarDrills} Qs`, bottom: 'grammar' },
        { top: mission.counts.listening ? '1 clip' : '–', bottom: 'listen' },
      ]
    : ['review', 'new', 'grammar', 'listen'].map((b) => ({ top: '–', bottom: b }));

  let headline = 'Loading…';
  if (missionError) headline = 'Tap to open';
  else if (mission?.completed) headline = 'Mission geschafft!';
  else if (started && mission) headline = `Continue mission (${mission.currentIndex}/${mission.total})`;
  else if (mission) headline = `${mission.estimatedMinutes} min · ${mission.total} steps`;

  return (
    <div className="flex flex-col gap-5 px-5 pt-7 desk:grid desk:grid-cols-2 desk:items-start desk:gap-x-8 desk:px-8 desk:pt-10">
      {/* Greeting + pills */}
      <div className="flex items-center justify-between gap-3 desk:col-span-2">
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
      <div className="flex items-end gap-3.5 desk:col-start-2 desk:row-start-2">
        <FridayOrb size="lg" />
        <p
          aria-live="polite"
          className="rounded-[20px_20px_20px_6px] border border-[color:var(--line)] bg-surface px-3.5 py-3 text-[15px] font-semibold leading-snug text-ink"
        >
          <span className="sr-only">Friday says: </span>
          {fridayLine(mission, due, reviewed)}
        </p>
      </div>

      {/* One-time offer: level check */}
      {offerPlacement && (
        <section
          aria-labelledby="placement-title"
          className="flex flex-col gap-3 rounded-[28px] border border-[rgba(143,230,255,0.35)] bg-surface p-5 shadow-[0_6px_0_var(--shadow-deep)] desk:col-start-2"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-inner text-cyan" aria-hidden="true">
              <Gauge className="h-5 w-5" />
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id="placement-title" className="text-[18px] font-semibold leading-tight text-ink">
                Quick level check (5 min)
              </h2>
              <p className="text-[14px] leading-snug text-ink-2">
                You&apos;re rusty A2, not a beginner. Let me find your level, so missions skip what you already know.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2.5">
            <PressButton href="/placement" fullWidth>
              Start check
            </PressButton>
            <PressButton variant="secondary" onClick={() => void skipPlacement()}>
              Skip
            </PressButton>
          </div>
        </section>
      )}

      {/* Today's Mission */}
      <Link
        href="/mission"
        className="group flex flex-col gap-3.5 rounded-[28px] bg-primary p-5 text-on-primary shadow-[0_5px_0_var(--primary-shadow),0_18px_40px_-12px_rgba(237,200,94,0.25)] transition-[transform,box-shadow] duration-100 active:translate-y-[5px] active:shadow-none desk:col-start-1 desk:row-span-2 desk:row-start-2 desk:p-7"
      >
        <span className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-[12px] font-extrabold tracking-[0.08em] text-on-primary-muted">
              TODAY&apos;S MISSION
            </span>
            <span className="font-display text-[26px] font-bold leading-tight">{headline}</span>
            {morningLine && <span className="text-[14px] font-extrabold">{morningLine}</span>}
            {topic && !mission?.completed && (
              <span className="text-[13px] font-bold text-on-primary-muted">{topic}</span>
            )}
          </span>
          <span
            aria-hidden="true"
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-on-primary transition-transform group-hover:scale-105"
          >
            {mission?.completed ? (
              <Check className="h-6 w-6 text-primary" strokeWidth={3} />
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24">
                <path d="M8 5l11 7-11 7z" fill="#EDC85E" />
              </svg>
            )}
          </span>
        </span>
        {mission?.completed && mission.summary ? (
          <span className="rounded-[12px] bg-[rgba(255,255,255,0.7)] px-3 py-2 text-center text-[13px] font-extrabold">
            +{mission.summary.xpEarned} XP · {mission.summary.wordsLearned} new words · streak {mission.summary.streakAfter}
          </span>
        ) : (
          <>
            {started && mission && (
              <span className="h-2.5 overflow-hidden rounded-full bg-[rgba(26,16,48,0.15)]" aria-hidden="true">
                <span
                  className="block h-full rounded-full bg-on-primary"
                  style={{ width: `${(mission.currentIndex / mission.total) * 100}%` }}
                />
              </span>
            )}
            <span className="grid grid-cols-4 gap-1.5 text-center text-[12px] font-extrabold leading-tight">
              {chips.map((c) => (
                <span key={c.bottom} className="rounded-[12px] bg-[rgba(255,255,255,0.7)] px-0.5 py-2">
                  {c.top}
                  <br />
                  {c.bottom}
                </span>
              ))}
            </span>
          </>
        )}
        <span className="sr-only">{mission?.completed ? "See today's results" : "Start today's mission"}</span>
      </Link>

      {/* Bonus reels */}
      <section aria-labelledby="bonus-title" className="flex min-w-0 flex-col gap-2.5 desk:col-start-2">
        <div className="flex items-baseline justify-between">
          <h2 id="bonus-title" className="text-[18px] font-semibold text-ink">
            Bonus reels
          </h2>
          <span className="text-[12px] font-bold text-ink-3">
            {mission?.completed ? 'all yours today' : 'best after your mission'}
          </span>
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
