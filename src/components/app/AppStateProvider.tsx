'use client';

/*
 * Shared app state for every page (Today, Path, Practice, Me).
 *
 * This is the logic that used to live inside the single big
 * DeutschReelApp component. It now sits in the root layout, which
 * Next.js keeps mounted while you move between pages, so stats, combo
 * and the loaded feed survive navigation and the phone back button.
 * The handlers are unchanged; only "switch tab" became "go to a route".
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type {
  CefrLevel,
  GradedStory,
  JournalEntry,
  NavTab,
  PersistentStatsPayload,
  ReelCard,
  TopicNode,
} from '@/types';
import { getSoundMuted, setSoundMuted } from '@/utils/sounds';
import { MemoryCheckModal } from '@/components/MemoryCheckModal';
import { SyllabusImportModal } from '@/components/SyllabusImportModal';

export type LevelFilter = CefrLevel | 'ALL' | 'PDF';
type ReviewAction = 'mastered' | 'fast_tracked' | 'again';
type GameEvent = { xpGained?: number; comboHit?: boolean; gameCompleted?: boolean };

/** Where each old tab lives now. */
export const ROUTE_FOR_TAB: Record<NavTab, string> = {
  feed: '/practice/reels',
  arcade: '/practice/games',
  grammar: '/practice/grammar',
  vault: '/practice/vault',
  speak: '/practice/speak',
  read: '/practice/read',
  write: '/practice/write',
  map: '/path',
};

interface AppState {
  statsData: PersistentStatsPayload | null;
  refreshStats: () => Promise<void>;

  // Reels feed (loaded on first visit to /practice/reels)
  activateFeed: () => void;
  feedCards: ReelCard[];
  isLoadingFeed: boolean;
  bucketBreakdown: { active: number; memoryUnlock: number; srsReview: number };
  levelFilter: LevelFilter;
  unitFilter: number | null;
  changeLevelFilter: (lvl: LevelFilter) => void;
  clearUnitFilter: () => void;
  refreshFeed: () => void;
  practiceUnit: (unitId: number) => void;
  practiceLevel: (lvl: CefrLevel) => void;

  // Session progress
  comboCount: number;
  sessionReelsDone: number;
  sessionGamesDone: number;
  masteredIds: Set<string>;
  fastTrackedIds: Set<string>;
  savedIds: Set<string>;

  // Actions
  reviewCard: (card: ReelCard, action: ReviewAction) => void;
  toggleSave: (card: ReelCard) => void;
  gameEvent: (opts: GameEvent) => void;
  earnXp: (delta: number, label: string) => void;
  addCustomStory: (story: GradedStory) => void;
  saveJournal: (entry: JournalEntry) => void;
  goToTab: (tab: NavTab) => void;

  // Settings
  soundMuted: boolean;
  toggleSound: () => void;
  /** Kept for later; hidden from the UI in step 2. */
  toggleLowBattery: () => Promise<void>;

  // Modals + toast
  openMemoryCheck: (topic: TopicNode, dbUnitId?: number) => void;
  openSyllabusImport: () => void;
  showNotice: (msg: string) => void;
}

const AppStateContext = createContext<AppState | null>(null);

export function useAppState(): AppState {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside <AppStateProvider>');
  return ctx;
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const router = useRouter();

  const [statsData, setStatsData] = useState<PersistentStatsPayload | null>(null);
  const [feedActive, setFeedActive] = useState(false);
  const [feedCards, setFeedCards] = useState<ReelCard[]>([]);
  const [bucketBreakdown, setBucketBreakdown] = useState({ active: 0, memoryUnlock: 0, srsReview: 0 });
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);

  const [soundMuted, setSoundMutedState] = useState(false);
  const [comboCount, setComboCount] = useState(0);
  const [sessionReelsDone, setSessionReelsDone] = useState(0);
  const [sessionGamesDone, setSessionGamesDone] = useState(0);

  const [levelFilter, setLevelFilter] = useState<LevelFilter>('ALL');
  const [unitFilter, setUnitFilter] = useState<number | null>(null);
  const [memoryCheckState, setMemoryCheckState] = useState<{ topic: TopicNode; dbUnitId: number } | null>(null);
  const [isSyllabusOpen, setIsSyllabusOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [masteredIds, setMasteredIds] = useState<Set<string>>(new Set());
  const [fastTrackedIds, setFastTrackedIds] = useState<Set<string>>(new Set());
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    setSoundMutedState(getSoundMuted());
  }, []);

  const toggleSound = useCallback(() => {
    setSoundMutedState((prev) => {
      setSoundMuted(!prev);
      return !prev;
    });
  }, []);

  const refreshStats = useCallback(async () => {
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
    async (opts?: { level?: LevelFilter; unitId?: number | null }) => {
      setIsLoadingFeed(true);
      try {
        const lvl = opts?.level ?? levelFilter;
        const uid = opts && 'unitId' in opts ? opts.unitId : unitFilter;
        const params = new URLSearchParams({ batchSize: '15' });
        if (uid) params.set('unitId', String(uid));
        else if (lvl !== 'ALL') params.set('level', lvl);

        const res = await fetch(`/api/feed?${params.toString()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          cards: ReelCard[];
          bucketBreakdown: { active: number; memoryUnlock: number; srsReview: number };
        };
        setFeedCards(data.cards || []);
        if (data.bucketBreakdown) setBucketBreakdown(data.bucketBreakdown);
      } finally {
        setIsLoadingFeed(false);
      }
    },
    [levelFilter, unitFilter]
  );

  // Nothing to load on the login page (and the answer would be "please log in").
  const onLogin = usePathname() === '/login';
  useEffect(() => {
    if (!onLogin) void refreshStats();
  }, [refreshStats, onLogin]);

  // Load (and reload on filter change) only once the Reels page has been opened.
  useEffect(() => {
    if (feedActive) void fetchFeed();
  }, [feedActive, fetchFeed]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const goToFeed = useCallback(() => router.push(ROUTE_FOR_TAB.feed), [router]);
  const goToTab = useCallback((tab: NavTab) => router.push(ROUTE_FOR_TAB[tab]), [router]);

  const toggleLowBattery = useCallback(async () => {
    const nextMode = !(statsData?.stats.lowBatteryMode ?? false);
    const res = await fetch('/api/stats', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lowBatteryMode: nextMode }),
    });
    if (res.ok) {
      await refreshStats();
      if (feedActive) await fetchFeed();
      setNotice(
        nextMode
          ? 'Low Energy Mode active — serving only Audio Recognition & 1-Tap Tile cards with Streak Shield on.'
          : 'Back to full interactive mode.'
      );
    }
  }, [statsData, refreshStats, feedActive, fetchFeed]);

  const reviewCard = useCallback(
    async (card: ReelCard, action: ReviewAction) => {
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
        body: JSON.stringify({ itemId: card.itemId, action, durationSec: card.durationSec }),
      });

      if (res.ok) {
        const data = (await res.json()) as { xpDelta?: number; unlockedUnitTitle?: string | null };
        if (data.unlockedUnitTitle) {
          setNotice(`Unlocked next unit: ${data.unlockedUnitTitle}! (+${data.xpDelta ?? 20} XP)`);
        } else if (action === 'fast_tracked') {
          setNotice(`Fast-tracked "${card.title}"! (+25 XP)`);
        }
        await refreshStats();
      }
    },
    [refreshStats]
  );

  const toggleSave = useCallback(async (card: ReelCard) => {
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
      body: JSON.stringify({ itemId: card.itemId, action: 'toggle_save' }),
    });
  }, []);

  const completeMemoryCheck = async (topic: TopicNode, action: 'fast-track' | 'teach-from-scratch') => {
    const dbUnitId = memoryCheckState?.dbUnitId ?? topic.dbUnitId ?? statsData?.units[0]?.id ?? 1;
    setMemoryCheckState(null);

    const res = await fetch('/api/units/memory-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unitId: dbUnitId, action }),
    });

    if (res.ok) {
      await refreshStats();
      if (action === 'teach-from-scratch') {
        setUnitFilter(dbUnitId);
        setFeedActive(true);
        goToFeed();
        setNotice(`Loaded "${topic.title}" into your Reels for rebuilding from scratch.`);
      } else {
        setUnitFilter(null);
        if (feedActive) await fetchFeed({ unitId: null });
        setNotice(`Fast-tracked "${topic.title}"! (+100 XP)`);
      }
    }
  };

  const handlePdfImportComplete = async (summary: string, unitId: number) => {
    await refreshStats();
    setUnitFilter(unitId);
    setFeedActive(true);
    goToFeed();
    setNotice(summary);
  };

  const addCustomStory = useCallback(
    (story: GradedStory) => {
      setStatsData((prev) => (prev ? { ...prev, customStories: [story, ...prev.customStories] } : prev));
      void refreshStats();
      setNotice(`Saved "${story.germanTitle}"!`);
    },
    [refreshStats]
  );

  const saveJournal = useCallback(
    (entry: JournalEntry) => {
      setStatsData((prev) => (prev ? { ...prev, journalEntries: [entry, ...prev.journalEntries] } : prev));
      void refreshStats();
      setNotice('Micro-journal saved (+30 XP)!');
    },
    [refreshStats]
  );

  const gameEvent = useCallback((opts: GameEvent) => {
    if (opts.comboHit === true) setComboCount((c) => c + 1);
    else if (opts.comboHit === false) setComboCount(0);
    if (opts.gameCompleted) setSessionGamesDone((g) => g + 1);
  }, []);

  const earnXp = useCallback(
    (delta: number, label: string) => {
      setNotice(label);
      void fetch('/api/stats', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ xpDelta: delta }),
      }).then(() => refreshStats());
    },
    [refreshStats]
  );

  const value = useMemo<AppState>(
    () => ({
      statsData,
      refreshStats,
      activateFeed: () => setFeedActive(true),
      feedCards,
      isLoadingFeed,
      bucketBreakdown,
      levelFilter,
      unitFilter,
      changeLevelFilter: (lvl) => {
        setLevelFilter(lvl);
        setUnitFilter(null);
      },
      clearUnitFilter: () => setUnitFilter(null),
      refreshFeed: () => void fetchFeed(),
      practiceUnit: (uid) => {
        setUnitFilter(uid);
        setFeedActive(true);
        goToFeed();
      },
      practiceLevel: (lvl) => {
        setUnitFilter(null);
        setLevelFilter(lvl);
        setFeedActive(true);
        goToFeed();
      },
      comboCount,
      sessionReelsDone,
      sessionGamesDone,
      masteredIds,
      fastTrackedIds,
      savedIds,
      reviewCard: (card, action) => void reviewCard(card, action),
      toggleSave: (card) => void toggleSave(card),
      gameEvent,
      earnXp,
      addCustomStory,
      saveJournal,
      goToTab,
      soundMuted,
      toggleSound,
      toggleLowBattery,
      openMemoryCheck: (topic, dbUnitId) =>
        setMemoryCheckState({
          topic,
          dbUnitId: dbUnitId ?? statsData?.stats.currentUnitId ?? statsData?.units[0]?.id ?? 1,
        }),
      openSyllabusImport: () => setIsSyllabusOpen(true),
      showNotice: setNotice,
    }),
    [
      statsData, refreshStats, feedCards, isLoadingFeed, bucketBreakdown, levelFilter, unitFilter,
      fetchFeed, goToFeed, comboCount, sessionReelsDone, sessionGamesDone, masteredIds,
      fastTrackedIds, savedIds, reviewCard, toggleSave, gameEvent, earnXp, addCustomStory,
      saveJournal, goToTab, soundMuted, toggleSound, toggleLowBattery,
    ]
  );

  return (
    <AppStateContext.Provider value={value}>
      {children}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-0 bottom-[104px] z-50 mx-auto w-full max-w-[480px] px-4"
        >
          <div className="flex items-center justify-between gap-3 rounded-[18px] border border-[color:var(--line-strong)] bg-surface px-4 py-3 text-sm font-bold text-ink shadow-[0_6px_0_var(--shadow-deep)]">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="min-h-[44px] shrink-0 cursor-pointer px-2 text-xs font-extrabold text-primary"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <MemoryCheckModal
        topic={memoryCheckState?.topic ?? null}
        onClose={() => setMemoryCheckState(null)}
        onComplete={(topic, action) => void completeMemoryCheck(topic, action)}
      />

      <SyllabusImportModal
        isOpen={isSyllabusOpen}
        onClose={() => setIsSyllabusOpen(false)}
        importedPacks={statsData?.importedPacks ?? []}
        onImportComplete={(summary, uid) => void handlePdfImportComplete(summary, uid)}
      />
    </AppStateContext.Provider>
  );
}
