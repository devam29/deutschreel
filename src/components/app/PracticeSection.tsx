'use client';

import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { CURRICULUM_TOPICS } from '@/data/curriculum';
import type { CefrLevel } from '@/types';
import { FeedView } from '@/components/FeedView';
import { ArcadeView } from '@/components/ArcadeView';
import { GrammarView } from '@/components/grammar/GrammarView';
import { VocabVaultView } from '@/components/VocabVaultView';
import { SpeakView } from '@/components/SpeakView';
import { ReadListenView } from '@/components/ReadListenView';
import { WriteView } from '@/components/WriteView';
import { useAppState } from './AppStateProvider';
import type { PracticeSlug } from './practice-sections';

function BackHeader({ title }: { title: string }) {
  return (
    <header className="sticky top-[var(--safe-top)] z-30 flex items-center gap-3 bg-[rgba(13,15,30,0.9)] px-4 py-3 backdrop-blur-md desk:pt-6">
      <Link
        href="/practice"
        aria-label="Back to Practice"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-surface text-ink-2 hover:text-ink"
      >
        <ChevronLeft className="h-6 w-6" aria-hidden="true" />
      </Link>
      <h1 className="text-[22px] font-bold text-ink">{title}</h1>
    </header>
  );
}

function ReelsSection() {
  const s = useAppState();
  const { activateFeed } = s;
  useEffect(() => activateFeed(), [activateFeed]);
  return (
    <FeedView
      cards={s.feedCards}
      isLoadingFeed={s.isLoadingFeed}
      bucketBreakdown={s.bucketBreakdown}
      statsData={s.statsData}
      topics={CURRICULUM_TOPICS}
      levelFilter={s.levelFilter}
      unitFilter={s.unitFilter}
      masteredIds={s.masteredIds}
      fastTrackedIds={s.fastTrackedIds}
      savedIds={s.savedIds}
      sessionReelsDone={s.sessionReelsDone}
      sessionGamesDone={s.sessionGamesDone}
      comboCount={s.comboCount}
      onChangeLevelFilter={s.changeLevelFilter}
      onClearUnitFilter={s.clearUnitFilter}
      onRefreshBatch={s.refreshFeed}
      onReviewCard={s.reviewCard}
      onToggleSave={s.toggleSave}
      onOpenMemoryCheck={(t) => s.openMemoryCheck(t)}
      onOpenSyllabusModal={s.openSyllabusImport}
      onJumpToTab={s.goToTab}
    />
  );
}

export function PracticeSection({ slug, title }: { slug: PracticeSlug; title: string }) {
  const s = useAppState();
  const refresh = () => void s.refreshStats();

  let view: React.ReactNode;
  switch (slug) {
    case 'reels':
      view = <ReelsSection />;
      break;
    case 'games':
      view = <ArcadeView onGameEvent={s.gameEvent} onRefreshStats={refresh} />;
      break;
    case 'grammar':
      // Reads ?topic= from the address, and brings its own header for topic pages.
      return (
        <Suspense fallback={null}>
          <GrammarView />
        </Suspense>
      );
    case 'vault':
      view = <VocabVaultView onRefreshStats={refresh} />;
      break;
    case 'speak':
      view = (
        <SpeakView
          unlockedWordCount={s.statsData?.unlockedWords.length ?? 0}
          speakingMistakes={s.statsData?.speakingMistakes ?? []}
          onRefreshStats={refresh}
        />
      );
      break;
    case 'read':
      view = (
        <ReadListenView
          unlockedWords={s.statsData?.unlockedWords ?? []}
          customStories={s.statsData?.customStories ?? []}
          highestUnlockedLevel={(s.statsData?.stats.currentActiveLevel || 'A1.1') as CefrLevel}
          onAddCustomStory={s.addCustomStory}
          onJumpToFeed={() => s.goToTab('feed')}
        />
      );
      break;
    case 'write':
      view = <WriteView entries={s.statsData?.journalEntries ?? []} onSaveEntry={s.saveJournal} />;
      break;
  }

  return (
    <>
      <BackHeader title={title} />
      {view}
    </>
  );
}
