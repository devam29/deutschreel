import { useEffect, useMemo, useState } from 'react';
import type {
  CefrLevel,
  GradedStory,
  ImportedPdfPack,
  JournalEntry,
  NavTab,
  ReelCard,
  TopicNode,
  UserProgress,
} from './types';
import { CURRICULUM_TOPICS, STARTER_CARDS } from './data/curriculum';
import { computeSyllabusStats, normalizeGermanToken } from './utils/engine';
import { loadProgress, saveProgress } from './utils/storage';
import { TopBar } from './components/TopBar';
import { BottomNav } from './components/BottomNav';
import { FeedView } from './components/FeedView';
import { SpeakView } from './components/SpeakView';
import { ReadListenView } from './components/ReadListenView';
import { WriteView } from './components/WriteView';
import { SyllabusMapView } from './components/SyllabusMapView';
import { MemoryCheckModal } from './components/MemoryCheckModal';
import { SyllabusImportModal } from './components/SyllabusImportModal';

export default function App() {
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [activeTab, setActiveTab] = useState<NavTab>('feed');
  const [levelFilter, setLevelFilter] = useState<CefrLevel | 'ALL' | 'PDF'>('ALL');
  const [topicFilter, setTopicFilter] = useState<string | null>(null);
  const [memoryCheckTopic, setMemoryCheckTopic] = useState<TopicNode | null>(null);
  const [isSyllabusOpen, setIsSyllabusOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const allCards = useMemo(
    () => [...progress.customCards, ...STARTER_CARDS],
    [progress.customCards]
  );

  const stats = useMemo(
    () => computeSyllabusStats(allCards, CURRICULUM_TOPICS, progress),
    [allCards, progress]
  );

  const highestUnlockedLevel: CefrLevel =
    stats.unlockedLevels[stats.unlockedLevels.length - 1] ?? 'A1.1';

  const handleMarkMastered = (card: ReelCard) => {
    setProgress((prev) => {
      const already = prev.masteredCardIds.includes(card.id);
      const nextMastered = already
        ? prev.masteredCardIds
        : [...prev.masteredCardIds, card.id];

      const existingLower = new Set(
        prev.unlockedWords.map((w) => normalizeGermanToken(w).toLowerCase())
      );
      const addedWords: string[] = [];
      for (const vocab of card.vocabulary) {
        const clean = normalizeGermanToken(vocab.de);
        if (clean && !existingLower.has(clean.toLowerCase())) {
          existingLower.add(clean.toLowerCase());
          addedWords.push(clean);
        }
      }

      return {
        ...prev,
        masteredCardIds: nextMastered,
        unlockedWords:
          addedWords.length > 0
            ? [...prev.unlockedWords, ...addedWords]
            : prev.unlockedWords,
        dailyXpSeconds: prev.dailyXpSeconds + card.durationSec,
      };
    });
  };

  const handleToggleSave = (cardId: string) => {
    setProgress((prev) => {
      const exists = prev.savedCardIds.includes(cardId);
      return {
        ...prev,
        savedCardIds: exists
          ? prev.savedCardIds.filter((id) => id !== cardId)
          : [...prev.savedCardIds, cardId],
      };
    });
  };

  const handleToggleLowBattery = () => {
    setProgress((prev) => {
      const nextMode = !prev.lowBatteryMode;
      setNotice(
        nextMode
          ? 'Low Energy (90-sec mode) active — passive audio & 1-tap reactions only, Streak Shield on.'
          : 'Back to full interactive mode.'
      );
      return { ...prev, lowBatteryMode: nextMode };
    });
  };

  const handleCompleteMemoryCheck = (
    topic: TopicNode,
    action: 'fast-track' | 'teach-from-scratch'
  ) => {
    const topicCards = allCards.filter((c) => c.topicId === topic.id);

    setProgress((prev) => {
      const existingLower = new Set(
        prev.unlockedWords.map((w) => normalizeGermanToken(w).toLowerCase())
      );
      const bonusWords: string[] = [];
      if (action === 'fast-track') {
        for (const c of topicCards) {
          for (const v of c.vocabulary) {
            const clean = normalizeGermanToken(v.de);
            if (clean && !existingLower.has(clean.toLowerCase())) {
              existingLower.add(clean.toLowerCase());
              bonusWords.push(clean);
            }
          }
        }
      }

      const nextFastTracked =
        action === 'fast-track' && !prev.fastTrackedTopicIds.includes(topic.id)
          ? [...prev.fastTrackedTopicIds, topic.id]
          : prev.fastTrackedTopicIds;

      const nextScratch =
        action === 'teach-from-scratch' &&
        !prev.scratchTopicIds.includes(topic.id)
          ? [...prev.scratchTopicIds, topic.id]
          : prev.scratchTopicIds;

      return {
        ...prev,
        fastTrackedTopicIds: nextFastTracked,
        scratchTopicIds: nextScratch,
        unlockedWords:
          bonusWords.length > 0
            ? [...prev.unlockedWords, ...bonusWords]
            : prev.unlockedWords,
      };
    });

    setMemoryCheckTopic(null);

    if (action === 'teach-from-scratch') {
      setTopicFilter(topic.id);
      setActiveTab('feed');
      setNotice(`Loaded "${topic.title}" examples & reels in your Feed.`);
    } else {
      setNotice(`Fast-tracked "${topic.title}"! Your unlocked words updated.`);
    }
  };

  const handlePdfImportSuccess = (pack: ImportedPdfPack, cards: ReelCard[]) => {
    setProgress((prev) => ({
      ...prev,
      customCards: [...cards, ...prev.customCards],
      importedPacks: [pack, ...prev.importedPacks],
    }));
    setTopicFilter(null);
    setLevelFilter('PDF');
    setActiveTab('feed');
    setNotice(
      `Imported ${cards.length} playable reels from ${pack.fileName} with Hindi bridges!`
    );
  };

  const handleAddCustomStory = (story: GradedStory) => {
    setProgress((prev) => ({
      ...prev,
      customStories: [story, ...prev.customStories],
    }));
    setNotice(`Crafted "${story.germanTitle}" from your unlocked words.`);
  };

  const handleSaveJournal = (entry: JournalEntry) => {
    setProgress((prev) => ({
      ...prev,
      journalEntries: [entry, ...prev.journalEntries],
    }));
  };

  return (
    <div
      className={`min-h-screen transition-colors duration-200 ${
        progress.lowBatteryMode ? 'bg-[#EEF2F6]' : 'bg-[#F7F6F2]'
      }`}
    >
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenSyllabusModal={() => setIsSyllabusOpen(true)}
        lowBatteryMode={progress.lowBatteryMode}
        onToggleLowBattery={handleToggleLowBattery}
        streakDays={progress.streakDays}
        streakShields={progress.streakShields}
      />

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 right-3 sm:right-6 left-3 sm:left-auto z-40 sm:max-w-md"
        >
          <div className="rounded-xl bg-[#18181B] text-white px-4 py-3 text-xs sm:text-sm font-medium shadow-lg flex items-center justify-between gap-3">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-white/75 hover:text-white text-xs font-semibold shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main>
        {activeTab === 'feed' && (
          <FeedView
            allCards={allCards}
            topics={CURRICULUM_TOPICS}
            progress={progress}
            levelFilter={levelFilter}
            topicFilter={topicFilter}
            onChangeLevelFilter={setLevelFilter}
            onClearTopicFilter={() => setTopicFilter(null)}
            onMarkMastered={handleMarkMastered}
            onToggleSave={handleToggleSave}
            onOpenMemoryCheck={(t) => setMemoryCheckTopic(t)}
            onOpenSyllabusModal={() => setIsSyllabusOpen(true)}
          />
        )}

        {activeTab === 'speak' && <SpeakView />}

        {activeTab === 'read' && (
          <ReadListenView
            unlockedWords={progress.unlockedWords}
            customStories={progress.customStories}
            highestUnlockedLevel={highestUnlockedLevel}
            onAddCustomStory={handleAddCustomStory}
            onJumpToFeed={() => setActiveTab('feed')}
          />
        )}

        {activeTab === 'write' && (
          <WriteView
            entries={progress.journalEntries}
            onSaveEntry={handleSaveJournal}
          />
        )}

        {activeTab === 'map' && (
          <SyllabusMapView
            allCards={allCards}
            topics={CURRICULUM_TOPICS}
            progress={progress}
            onStartMemoryCheck={(t) => setMemoryCheckTopic(t)}
            onPracticeTopic={(topicId) => {
              setTopicFilter(topicId);
              setActiveTab('feed');
            }}
            onPracticeLevel={(lvl) => {
              setTopicFilter(null);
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
        lowBatteryMode={progress.lowBatteryMode}
      />

      <MemoryCheckModal
        topic={memoryCheckTopic}
        onClose={() => setMemoryCheckTopic(null)}
        onComplete={handleCompleteMemoryCheck}
      />

      <SyllabusImportModal
        isOpen={isSyllabusOpen}
        onClose={() => setIsSyllabusOpen(false)}
        importedPacks={progress.importedPacks}
        onImportSuccess={handlePdfImportSuccess}
      />
    </div>
  );
}
