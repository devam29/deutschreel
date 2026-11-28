'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileUp,
  Flame,
  Gamepad2,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import type {
  CefrLevel,
  DbUnitSummary,
  NavTab,
  PersistentStatsPayload,
  ReelCard,
  TopicNode,
} from '@/types';
import { ReelCardView } from './ReelCardView';

interface FeedViewProps {
  cards: ReelCard[];
  isLoadingFeed: boolean;
  bucketBreakdown: { active: number; memoryUnlock: number; srsReview: number };
  statsData: PersistentStatsPayload | null;
  topics: TopicNode[];
  levelFilter: CefrLevel | 'ALL' | 'PDF';
  unitFilter: number | null;
  masteredIds: Set<string>;
  fastTrackedIds: Set<string>;
  savedIds: Set<string>;
  sessionReelsDone: number;
  sessionGamesDone: number;
  comboCount: number;
  onChangeLevelFilter: (filter: CefrLevel | 'ALL' | 'PDF') => void;
  onClearUnitFilter: () => void;
  onRefreshBatch: () => void;
  onReviewCard: (
    card: ReelCard,
    action: 'mastered' | 'fast_tracked' | 'again'
  ) => void;
  onToggleSave: (card: ReelCard) => void;
  onOpenMemoryCheck: (topic: TopicNode) => void;
  onOpenSyllabusModal: () => void;
  onJumpToTab: (tab: NavTab) => void;
}

const FILTER_OPTIONS: { id: CefrLevel | 'ALL' | 'PDF'; label: string }[] = [
  { id: 'ALL', label: 'Adaptive 15-Mix' },
  { id: 'A1.1', label: 'A1.1' },
  { id: 'A1.2', label: 'A1.2' },
  { id: 'A2.1', label: 'A2.1' },
  { id: 'A2.2', label: 'A2.2' },
  { id: 'B1', label: 'B1' },
  { id: 'PDF', label: 'My PDFs' },
];

export function FeedView({
  cards,
  isLoadingFeed,
  bucketBreakdown,
  statsData,
  topics,
  levelFilter,
  unitFilter,
  masteredIds,
  fastTrackedIds,
  savedIds,
  sessionReelsDone,
  sessionGamesDone,
  comboCount,
  onChangeLevelFilter,
  onClearUnitFilter,
  onRefreshBatch,
  onReviewCard,
  onToggleSave,
  onOpenMemoryCheck,
  onOpenSyllabusModal,
  onJumpToTab,
}: FeedViewProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    setActiveIndex(0);
  }, [levelFilter, unitFilter, cards.length]);

  const safeIndex = cards.length > 0 ? Math.min(activeIndex, cards.length - 1) : 0;
  const currentCard = cards[safeIndex] ?? null;

  const goNext = () => {
    if (cards.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % cards.length);
  };

  const goPrev = () => {
    if (cards.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + cards.length) % cards.length);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        goPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const activeUnit: DbUnitSummary | undefined = statsData?.units.find(
    (u) => u.id === (unitFilter ?? statsData.stats.currentUnitId)
  );
  const nextCheckTopic = topics[0];
  const lowBatteryMode = Boolean(statsData?.stats.lowBatteryMode);

  // Daily 3-Minute Mission: 5 reels + 1 mini-game = Daily Win!
  const reelGoal = 5;
  const missionPct = Math.min(
    100,
    Math.round(((Math.min(sessionReelsDone, reelGoal) + Math.min(sessionGamesDone, 1) * 2) / (reelGoal + 2)) * 100)
  );

  return (
    <section
      aria-label="German Learning Reel Feed"
      className="max-w-6xl mx-auto px-3 sm:px-6 pt-3 pb-24 md:py-6 space-y-5"
    >
      {/* Daily 3-Minute Mission Hero Banner (Zero-Overwhelm Dopamine Strip) */}
      <div className="dr-surface rounded-2xl border p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1.5 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold"
            >
              <Trophy className="w-3 h-3" aria-hidden="true" />
              Daily 3-Min Mission
            </span>
            {comboCount >= 2 && (
              <span
                style={{
                  backgroundColor: 'var(--hindi-bg)',
                  color: 'var(--hindi-text)',
                }}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono"
              >
                <Flame className="w-3 h-3" aria-hidden="true" />
                {comboCount}x Streak Combo
              </span>
            )}
            <span style={{ color: 'var(--text-muted)' }} className="text-xs font-mono">
              {missionPct}% complete
            </span>
          </div>
          <p style={{ color: 'var(--text-primary)' }} className="text-sm font-semibold">
            {missionPct >= 100
              ? 'Today’s mission crushed! Everything extra is pure bonus XP.'
              : `Finish ${Math.max(0, reelGoal - sessionReelsDone)} more reels & 1 quick game — zero guilt, real momentum.`}
          </p>
          <div
            style={{ backgroundColor: 'var(--bg-subtle)' }}
            className="h-2 rounded-full overflow-hidden max-w-md"
          >
            <div
              style={{
                width: `${Math.max(6, missionPct)}%`,
                backgroundColor: missionPct >= 100 ? 'var(--success-text)' : 'var(--accent)',
              }}
              className="h-full rounded-full transition-all duration-500"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => onJumpToTab('arcade')}
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-ink)',
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
          >
            <Gamepad2 className="w-4 h-4" aria-hidden="true" />
            <span>60s der/die/das Blitz</span>
          </button>
          <button
            type="button"
            onClick={() => onJumpToTab('grammar')}
            style={{
              backgroundColor: 'var(--bg-surface-2)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold hover:opacity-85 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--hindi-text)' }} aria-hidden="true" />
            <span>Grammar Lab</span>
          </button>
        </div>
      </div>

      {/* Top Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Filter feed by CEFR level"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
          className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 rounded-xl max-w-full"
        >
          {FILTER_OPTIONS.map((opt) => {
            const isSelected = !unitFilter && levelFilter === opt.id;
            const pdfPacks = statsData?.importedPacks.length ?? 0;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  onClearUnitFilter();
                  onChangeLevelFilter(opt.id);
                }}
                style={
                  isSelected
                    ? {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                      }
                    : { color: 'var(--text-secondary)' }
                }
                className="px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                {opt.label}
                {opt.id === 'PDF' && pdfPacks > 0 ? ` (${pdfPacks})` : ''}
              </button>
            );
          })}
        </div>

        <div style={{ color: 'var(--text-secondary)' }} className="flex items-center gap-2.5 text-xs">
          {unitFilter && activeUnit && (
            <button
              type="button"
              onClick={onClearUnitFilter}
              style={{ color: 'var(--accent)' }}
              className="font-semibold hover:underline cursor-pointer"
            >
              Unit: {activeUnit.title} · Show Adaptive Mix
            </button>
          )}
          <button
            type="button"
            onClick={onRefreshBatch}
            disabled={isLoadingFeed}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingFeed ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>New 15-Batch</span>
          </button>
          <span
            style={{ color: 'var(--text-primary)' }}
            className="font-mono tabular-nums font-semibold"
          >
            {cards.length > 0
              ? `${String(safeIndex + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}`
              : '00 / 00'}
          </span>
        </div>
      </div>

      {/* Main 2-Column Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className="lg:col-span-7 xl:col-span-7"
          onTouchStart={(e) => {
            touchStartY.current = e.touches[0]?.clientY ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartY.current === null) return;
            const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
            const deltaY = touchStartY.current - endY;
            touchStartY.current = null;
            if (deltaY > 65) goNext();
            else if (deltaY < -65) goPrev();
          }}
        >
          {cards.length > 0 && (
            <div className="mb-2.5 flex items-center gap-2.5">
              <div
                style={{ backgroundColor: 'var(--bg-subtle)' }}
                className="flex-1 h-1.5 rounded-full overflow-hidden"
              >
                <div
                  style={{
                    width: `${Math.round(((safeIndex + 1) / cards.length) * 100)}%`,
                    backgroundColor: 'var(--accent)',
                  }}
                  className="h-full transition-all duration-300"
                />
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous reel card"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  className="w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer"
                >
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next reel card"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  className="w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {isLoadingFeed && cards.length === 0 ? (
            <div className="dr-surface rounded-3xl border p-12 text-center space-y-3">
              <Loader2 className="w-6 h-6 animate-spin mx-auto" style={{ color: 'var(--accent)' }} />
              <p style={{ color: 'var(--text-secondary)' }} className="text-sm font-medium">
                Mixing your adaptive 15-card batch from Postgres...
              </p>
            </div>
          ) : currentCard ? (
            <ReelCardView
              card={currentCard}
              isMastered={
                masteredIds.has(currentCard.id) ||
                currentCard.memoryStatus === 'mastered'
              }
              isFastTracked={
                fastTrackedIds.has(currentCard.id) ||
                currentCard.memoryStatus === 'fast_tracked'
              }
              isSaved={savedIds.has(currentCard.id)}
              lowBatteryMode={lowBatteryMode}
              onReviewCard={onReviewCard}
              onToggleSave={onToggleSave}
              onNextCard={goNext}
            />
          ) : (
            <div className="dr-surface rounded-3xl border p-8 text-center space-y-4">
              <h3 style={{ color: 'var(--text-primary)' }} className="font-display text-lg font-bold">
                {levelFilter === 'PDF' ? 'No syllabus PDFs imported yet' : 'No reels match this filter'}
              </h3>
              <div className="flex items-center justify-center gap-3 pt-1">
                {levelFilter === 'PDF' ? (
                  <button
                    type="button"
                    onClick={onOpenSyllabusModal}
                    style={{ backgroundColor: 'var(--accent)' }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[color:var(--accent-ink)] text-sm font-semibold cursor-pointer"
                  >
                    <FileUp className="w-4 h-4" />
                    <span>Import Course PDF</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onClearUnitFilter();
                      onChangeLevelFilter('ALL');
                    }}
                    style={{
                      backgroundColor: 'var(--btn-dark-bg)',
                      color: 'var(--btn-dark-text)',
                    }}
                    className="px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
                  >
                    Back to Adaptive Feed
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Gender Color Legend */}
          <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[11px]">
            <span className="px-2 py-0.5 rounded-md border font-mono font-bold gender-der">
              der = Masculine
            </span>
            <span className="px-2 py-0.5 rounded-md border font-mono font-bold gender-die">
              die = Feminine
            </span>
            <span className="px-2 py-0.5 rounded-md border font-mono font-bold gender-das">
              das = Neuter
            </span>
          </div>
        </div>

        {/* Right Companion Studio Rail */}
        <aside aria-label="Session companion panel" className="lg:col-span-5 space-y-4">
          {/* Adaptive 40 / 30 / 30 Mix */}
          <div className="dr-surface rounded-2xl border p-5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span style={{ color: 'var(--text-primary)' }} className="font-bold">
                Adaptive Batch Engine
              </span>
              <span style={{ color: 'var(--accent)' }} className="font-mono font-bold">
                {activeUnit ? `${activeUnit.cefrLevel} · Unit ${activeUnit.unitOrder}` : 'A1.1 · Unit 1'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent-border)',
                }}
                className="rounded-xl border py-2.5 px-2"
              >
                <p style={{ color: 'var(--accent)' }} className="font-mono tabular-nums text-lg font-bold">
                  {bucketBreakdown.active}
                </p>
                <p style={{ color: 'var(--text-secondary)' }} className="text-[11px]">
                  Active Unit
                </p>
              </div>
              <div className="dr-hindi-box rounded-xl border py-2.5 px-2">
                <p style={{ color: 'var(--hindi-text)' }} className="font-mono tabular-nums text-lg font-bold">
                  {bucketBreakdown.memoryUnlock}
                </p>
                <p style={{ color: 'var(--hindi-body)' }} className="text-[11px]">
                  Memory Unlock
                </p>
              </div>
              <div className="dr-success-box rounded-xl border py-2.5 px-2">
                <p style={{ color: 'var(--success-text)' }} className="font-mono tabular-nums text-lg font-bold">
                  {bucketBreakdown.srsReview}
                </p>
                <p style={{ color: 'var(--success-text)' }} className="text-[11px]">
                  SM-2 Due
                </p>
              </div>
            </div>
          </div>

          {/* Postgres Memory Engine */}
          <div className="dr-surface rounded-2xl border p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 style={{ color: 'var(--text-primary)' }} className="font-display text-base font-bold">
                Postgres Memory Engine
              </h3>
              <span
                style={{ color: 'var(--success-text)' }}
                className="inline-flex items-center gap-1 text-xs font-bold"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                {statsData?.stats.streakShields ?? 2} Shields
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="dr-surface-2 rounded-xl border py-3 px-2">
                <p style={{ color: 'var(--text-primary)' }} className="font-mono tabular-nums text-xl font-bold">
                  {(statsData?.memorySummary.masteredCount ?? 0) +
                    (statsData?.memorySummary.fastTrackedCount ?? 0)}
                </p>
                <p style={{ color: 'var(--text-muted)' }} className="text-[11px] mt-0.5">
                  Mastered
                </p>
              </div>
              <div className="dr-surface-2 rounded-xl border py-3 px-2">
                <p style={{ color: 'var(--accent)' }} className="font-mono tabular-nums text-xl font-bold">
                  {statsData?.memorySummary.totalItems.toLocaleString() ?? '0'}
                </p>
                <p style={{ color: 'var(--text-muted)' }} className="text-[11px] mt-0.5">
                  In Database
                </p>
              </div>
              <div className="dr-surface-2 rounded-xl border py-3 px-2">
                <p style={{ color: 'var(--hindi-text)' }} className="font-mono tabular-nums text-xl font-bold">
                  {statsData?.stats.xp ?? 0}
                </p>
                <p style={{ color: 'var(--text-muted)' }} className="text-[11px] mt-0.5">
                  Total XP
                </p>
              </div>
            </div>
          </div>

          {/* Mid-A2 Memory Revival Shortcut */}
          {nextCheckTopic && (
            <div className="dr-surface rounded-2xl border p-5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: 'var(--accent)' }} className="font-mono font-bold">
                  Mid-A2 Restart Helper
                </span>
                <span style={{ color: 'var(--text-muted)' }}>Zero boredom</span>
              </div>
              <h3 style={{ color: 'var(--text-primary)' }} className="font-display text-base font-bold">
                Remember old A1–A2 words fast
              </h3>
              <p style={{ color: 'var(--text-secondary)' }} className="text-xs leading-relaxed">
                Don&rsquo;t waste time re-studying what&rsquo;s still in your head. Run a rapid Revival Sprint or 3-tap Memory Check to fast-track old topics!
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onJumpToTab('arcade')}
                  style={{
                    backgroundColor: 'var(--btn-dark-bg)',
                    color: 'var(--btn-dark-text)',
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-xl text-xs font-bold cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Revival Sprint</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMemoryCheck(nextCheckTopic)}
                  style={{
                    backgroundColor: 'var(--bg-surface-2)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 min-h-[42px] rounded-xl border text-xs font-semibold cursor-pointer"
                >
                  <span>3-Tap Unit Check</span>
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
