'use client';

import { useCallback, useEffect, useState } from 'react';
import type {
  AppTheme,
  CefrLevel,
  GradedStory,
  JournalEntry,
  NavTab,
  PersistentStatsPayload,
  ReelCard,
  TopicNode,
} from '@/types';
import { CURRICULUM_TOPICS } from '@/data/curriculum';
import { getSoundMuted, setSoundMuted } from '@/utils/sounds';
import { TopBar } from '@/components/TopBar';
import { BottomNav } from '@/components/BottomNav';
import { FeedView } from '@/components/FeedView';
import { ArcadeView } from '@/components/ArcadeView';
import { GrammarLabView } from '@/components/GrammarLabView';
import { VocabVaultView } from '@/components/VocabVaultView';
import { SpeakView } from '@/components/SpeakView';
import { ReadListenView } from '@/components/ReadListenView';
import { WriteView } from '@/components/WriteView';
import { SyllabusMapView } from '@/components/SyllabusMapView';
import { MemoryCheckModal } from '@/components/MemoryCheckModal';
import { SyllabusImportModal } from '@/components/SyllabusImportModal';

export function DeutschReelApp() {
  const [statsData, setStatsData] = useState<PersistentStatsPayload | null>(null);
  const [feedCards, setFeedCards] = useState<ReelCard[]>([]);
  const [bucketBreakdown, setBucketBreakdown] = useState({
    active: 0,
    memoryUnlock: 0,
    srsReview: 0,
  });
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);

  const [theme, setTheme] = useState<AppTheme>('editorial');
  const [soundMuted, setSoundMutedState] = useState(false);
  const [comboCount, setComboCount] = useState(0);
  const [sessionReelsDone, setSessionReelsDone] = useState(0);
  const [sessionGamesDone, setSessionGamesDone] = useState(0);

  const [activeTab, setActiveTab] = useState<NavTab>('feed');
  const [levelFilter, setLevelFilter] = useState<CefrLevel | 'ALL' | 'PDF'>('ALL');
  const [unitFilter, setUnitFilter] = useState<number | null>(null);
  const [memoryCheckState, setMemoryCheckState] = useState<{
    topic: TopicNode;
    dbUnitId: number;
  } | null>(null);
  const [isSyllabusOpen, setIsSyllabusOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [masteredIds, setMasteredIds] = useState<Set<string>>(new Set());
  const [fastTrackedIds, setFastTrackedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  // Initialize theme & sound preference from localStorage
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const savedTheme = window.localStorage.getItem('deutschreel_theme') as AppTheme | null;
    if (savedTheme && ['editorial', 'midnight', 'alpine'].includes(savedTheme)) {
      setTheme(savedTheme);
      document.documentElement.setAttribute('data-theme', savedTheme);
    } else {
      document.documentElement.setAttribute('data-theme', 'editorial');
    }
    setSoundMutedState(getSoundMuted());
  }, []);

  const handleChangeTheme = (next: AppTheme) => {
    setTheme(next);
    if (typeof window !== 'undefined') {
      document.documentElement.setAttribute('data-theme', next);
      window.localStorage.setItem('deutschreel_theme', next);
    }
  };

  const handleToggleSound = () => {
    const next = !soundMuted;
    setSoundMutedState(next);
    setSoundMuted(next);
  };

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch('/api/stats', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as PersistentStatsPayload;
      setStatsData(data);
      setSavedIds(new Set(data.savedItemIds));
    } catch {
      // ignore transient errors
    }
  }, []);

  const fetchFeed = useCallback(
    async (opts?: { level?: CefrLevel | 'ALL' | 'PDF'; unitId?: number | null }) => {
      setIsLoadingFeed(true);
      try {
        const lvl = opts?.level ?? levelFilter;
        const uid = opts && 'unitId' in opts ? opts.unitId : unitFilter;
        const params = new URLSearchParams({ batchSize: '15' });
        if (uid) {
          params.set('unitId', String(uid));
        } else if (lvl !== 'ALL') {
          params.set('level', lvl);
        }

        const res = await fetch(`/api/feed?${params.toString()}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          cards: ReelCard[];
          bucketBreakdown: { active: number; memoryUnlock: number; srsReview: number };
        };
        setFeedCards(data.cards || []);
        if (data.bucketBreakdown) {
          setBucketBreakdown(data.bucketBreakdown);
        }
      } finally {
        setIsLoadingFeed(false);
      }
    },
    [levelFilter, unitFilter]
  );

  useEffect(() => {
    void fetchStats();
  }, [fetchStats]);

  useEffect(() => {
    void fetchFeed();
  }, [fetchFeed]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const handleToggleLowBattery = async () => {
    const nextMode = !(statsData?.stats.lowBatteryMode ?? false);
    const res = await fetch('/api/stats', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lowBatteryMode: nextMode }),
    });
    if (res.ok) {
      await fetchStats();
      await fetchFeed();
      setNotice(
        nextMode
          ? 'Low Energy Mode active — serving only Audio Recognition & 1-Tap Tile cards with Streak Shield on.'
          : 'Back to full interactive mode.'
      );
    }
  };

  const handleReviewCard = async (
    card: ReelCard,
    action: 'mastered' | 'fast_tracked' | 'again'
  ) => {
    if (!card.itemId) return;

    if (action === 'mastered') {
      setMasteredIds((prev) => new Set(prev).add(card.id));
      setComboCount((c) => c + 1);
      setSessionReelsDone((n) => n + 1);
    } else if (action === 'fast_tracked') {
      setFastTrackedIds((prev) => new Set(prev).add(card.id));
      setComboCount((c) => c + 1);
      setSessionReelsDone((n) => n + 1);
    } else {
      setComboCount(0);
    }

    const res = await fetch('/api/memory/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itemId: card.itemId,
        action,
        durationSec: card.durationSec,
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        xpDelta?: number;
        unlockedUnitTitle?: string | null;
      };
      if (data.unlockedUnitTitle) {
        setNotice(`Unlocked next unit: ${data.unlockedUnitTitle}! (+${data.xpDelta ?? 20} XP)`);
      } else if (action === 'fast_tracked') {
        setNotice(`Fast-tracked "${card.title}" in Postgres! (+25 XP)`);
      }
      await fetchStats();
    }
  };

  const handleToggleSave = async (card: ReelCard) => {
    if (!card.itemId) return;
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (next.has(card.id)) next.delete(card.id);
      else next.add(card.id);
      return next;
    });

    await fetch('/api/memory/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        itemId: card.itemId,
        action: 'toggle_save',
      }),
    });
  };

  const handleCompleteMemoryCheck = async (
    topic: TopicNode,
    action: 'fast-track' | 'teach-from-scratch'
  ) => {
    const dbUnitId = memoryCheckState?.dbUnitId ?? topic.dbUnitId ?? statsData?.units[0]?.id ?? 1;
    setMemoryCheckState(null);

    const res = await fetch('/api/units/memory-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unitId: dbUnitId, action }),
    });

    if (res.ok) {
      await fetchStats();
      if (action === 'teach-from-scratch') {
        setUnitFilter(dbUnitId);
        setActiveTab('feed');
        await fetchFeed({ unitId: dbUnitId });
        setNotice(`Loaded "${topic.title}" into your Feed for rebuilding from scratch.`);
      } else {
        setUnitFilter(null);
        await fetchFeed({ unitId: null });
        setNotice(`Fast-tracked "${topic.title}" in Postgres! (+100 XP)`);
      }
    }
  };

  const handlePdfImportComplete = async (summary: string, unitId: number) => {
    await fetchStats();
    setUnitFilter(unitId);
    setActiveTab('feed');
    await fetchFeed({ unitId });
    setNotice(summary);
  };

  const handleAddCustomStory = (story: GradedStory) => {
    setStatsData((prev) =>
      prev
        ? {
            ...prev,
            customStories: [story, ...prev.customStories],
          }
        : prev
    );
    void fetchStats();
    setNotice(`Saved "${story.germanTitle}" to Postgres!`);
  };

  const handleSaveJournal = (entry: JournalEntry) => {
    setStatsData((prev) =>
      prev
        ? {
            ...prev,
            journalEntries: [entry, ...prev.journalEntries],
          }
        : prev
    );
    void fetchStats();
    setNotice('Micro-journal saved to Postgres (+30 XP)!');
  };

  const handleGameEvent = useCallback(
    (opts: { xpGained?: number; comboHit?: boolean; gameCompleted?: boolean }) => {
      if (opts.comboHit === true) setComboCount((c) => c + 1);
      else if (opts.comboHit === false) setComboCount(0);
      if (opts.gameCompleted) setSessionGamesDone((g) => g + 1);
    },
    []
  );

  const lowBatteryMode = Boolean(statsData?.stats.lowBatteryMode);
  const highestLevel = (statsData?.stats.currentActiveLevel || 'A1.1') as CefrLevel;

  return (
    <div className="min-h-screen transition-colors duration-200">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSyllabusModal={() => setIsSyllabusOpen(true)}
        lowBatteryMode={lowBatteryMode}
        onToggleLowBattery={() => void handleToggleLowBattery()}
        theme={theme}
        onChangeTheme={handleChangeTheme}
        soundMuted={soundMuted}
        onToggleSound={handleToggleSound}
        comboCount={comboCount}
        streakDays={statsData?.stats.streakDays ?? 3}
        streakShields={statsData?.stats.streakShields ?? 2}
        xp={statsData?.stats.xp ?? 120}
        totalCatalogItems={statsData?.memorySummary.totalItems ?? 0}
        dbMode={statsData?.dbMode ?? 'pglite'}
      />

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 right-3 sm:right-6 left-3 sm:left-auto z-40 sm:max-w-md"
        >
          <div
            style={{
              backgroundColor: 'var(--btn-dark-bg)',
              color: 'var(--btn-dark-text)',
            }}
            className="rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold shadow-xl flex items-center justify-between gap-3"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="opacity-75 hover:opacity-100 text-xs font-bold shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main>
        {activeTab === 'feed' && (
          <FeedView
            cards={feedCards}
            isLoadingFeed={isLoadingFeed}
            bucketBreakdown={bucketBreakdown}
            statsData={statsData}
            topics={CURRICULUM_TOPICS}
            levelFilter={levelFilter}
            unitFilter={unitFilter}
            masteredIds={masteredIds}
            fastTrackedIds={fastTrackedIds}
            savedIds={savedIds}
            sessionReelsDone={sessionReelsDone}
            sessionGamesDone={sessionGamesDone}
            comboCount={comboCount}
            onChangeLevelFilter={(lvl) => {
              setLevelFilter(lvl);
              setUnitFilter(null);
            }}
            onClearUnitFilter={() => setUnitFilter(null)}
            onRefreshBatch={() => void fetchFeed()}
            onReviewCard={(card, action) => void handleReviewCard(card, action)}
            onToggleSave={(card) => void handleToggleSave(card)}
            onOpenMemoryCheck={(t) =>
              setMemoryCheckState({
                topic: t,
                dbUnitId: statsData?.stats.currentUnitId ?? statsData?.units[0]?.id ?? 1,
              })
            }
            onOpenSyllabusModal={() => setIsSyllabusOpen(true)}
            onJumpToTab={setActiveTab}
          />
        )}

        {activeTab === 'arcade' && (
          <ArcadeView
            onGameEvent={handleGameEvent}
            onRefreshStats={() => void fetchStats()}
          />
        )}

        {activeTab === 'grammar' && (
          <GrammarLabView
            patterns={statsData?.grammarPatterns ?? []}
            units={statsData?.units ?? []}
            onEarnXp={(delta, label) => {
              setNotice(label);
              void fetch('/api/stats', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ xpDelta: delta }),
              }).then(() => fetchStats());
            }}
          />
        )}

        {activeTab === 'vault' && (
          <VocabVaultView onRefreshStats={() => void fetchStats()} />
        )}

        {activeTab === 'speak' && (
          <SpeakView
            unlockedWordCount={statsData?.unlockedWords.length ?? 0}
            speakingMistakes={statsData?.speakingMistakes ?? []}
            onRefreshStats={() => void fetchStats()}
          />
        )}

        {activeTab === 'read' && (
          <ReadListenView
            unlockedWords={statsData?.unlockedWords ?? []}
            customStories={statsData?.customStories ?? []}
            highestUnlockedLevel={highestLevel}
            onAddCustomStory={handleAddCustomStory}
            onJumpToFeed={() => setActiveTab('feed')}
          />
        )}

        {activeTab === 'write' && (
          <WriteView
            entries={statsData?.journalEntries ?? []}
            onSaveEntry={handleSaveJournal}
          />
        )}

        {activeTab === 'map' && (
          <SyllabusMapView
            statsData={statsData}
            topics={CURRICULUM_TOPICS}
            onStartMemoryCheck={(topic, dbUnitId) =>
              setMemoryCheckState({ topic, dbUnitId })
            }
            onPracticeUnit={(uid) => {
              setUnitFilter(uid);
              setActiveTab('feed');
            }}
            onPracticeLevel={(lvl) => {
              setUnitFilter(null);
              setLevelFilter(lvl);
              setActiveTab('feed');
            }}
            onOpenSyllabusModal={() => setIsSyllabusOpen(true)}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        lowBatteryMode={lowBatteryMode}
      />

      <MemoryCheckModal
        topic={memoryCheckState?.topic ?? null}
        onClose={() => setMemoryCheckState(null)}
        onComplete={(topic, action) => void handleCompleteMemoryCheck(topic, action)}
      />

      <SyllabusImportModal
        isOpen={isSyllabusOpen}
        onClose={() => setIsSyllabusOpen(false)}
        importedPacks={statsData?.importedPacks ?? []}
        onImportComplete={(summary, uid) => void handlePdfImportComplete(summary, uid)}
      />
    </div>
  );
}
