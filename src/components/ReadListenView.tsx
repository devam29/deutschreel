'use client';

import { useMemo, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Sparkles,
  Volume2,
} from 'lucide-react';
import type { CefrLevel, GradedStory } from '@/types';
import { STARTER_STORIES } from '@/data/curriculum';
import { computeStoryCoverage } from '@/utils/engine';
import { playGermanAudio } from '@/utils/audio';
import { WordTokenText } from './WordTokenText';

interface ReadListenViewProps {
  unlockedWords: string[];
  customStories: GradedStory[];
  highestUnlockedLevel: CefrLevel;
  onAddCustomStory: (story: GradedStory) => void;
  onJumpToFeed: () => void;
}

export function ReadListenView({
  unlockedWords,
  customStories,
  highestUnlockedLevel,
  onAddCustomStory,
  onJumpToFeed,
}: ReadListenViewProps) {
  const allStories = useMemo(
    () => [...customStories, ...STARTER_STORIES],
    [customStories]
  );

  const [selectedId, setSelectedId] = useState<string>(allStories[0].id);
  const [showTranslations, setShowTranslations] = useState(true);
  const [playingRate, setPlayingRate] = useState<0.75 | 1.0 | null>(null);
  const [isCrafting, setIsCrafting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeStory =
    allStories.find((s) => s.id === selectedId) ?? allStories[0];
  const activeCoverage = computeStoryCoverage(activeStory, unlockedWords);

  const handleListenStory = async (rate: 0.75 | 1.0) => {
    setPlayingRate(rate);
    const fullGerman = activeStory.sentences.map((s) => s.de).join(' ');
    await playGermanAudio(fullGerman, rate);
    setPlayingRate(null);
  };

  const handleCraftCustomStory = async () => {
    setErrorMsg(null);
    setIsCrafting(true);
    try {
      const res = await fetch('/api/graded-story', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          level: highestUnlockedLevel,
        }),
      });
      const data = (await res.json()) as GradedStory & { error?: string };
      if (!res.ok || !Array.isArray(data.sentences)) {
        throw new Error(data.error || 'Could not craft a story right now.');
      }
      onAddCustomStory(data);
      setSelectedId(data.id);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Story generation failed.'
      );
    } finally {
      setIsCrafting(false);
    }
  };

  return (
    <section
      aria-label="Read and Listen Graded Stories"
      className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-24 md:py-7"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#71717A]">
            90% Unlocked Postgres Words + 10% New Context ·{' '}
            <span className="font-mono font-semibold text-[#1D4ED8]">
              {unlockedWords.length}
            </span>{' '}
            unlocked words ready
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#18181B]">
            Graded Stories You Can Actually Read
          </h1>
        </div>

        <button
          type="button"
          disabled={isCrafting}
          onClick={() => void handleCraftCustomStory()}
          data-testid="craft-story-btn"
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {isCrafting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Crafting 2-min 90/10 Story...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>Generate 90/10 Graded Story</span>
            </>
          )}
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm text-[#B91C1C]"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-3">
          {allStories.map((story) => {
            const cov = computeStoryCoverage(story, unlockedWords);
            const isSelected = story.id === activeStory.id;
            return (
              <button
                key={story.id}
                type="button"
                onClick={() => setSelectedId(story.id)}
                className={`w-full text-left rounded-2xl p-4 border transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-white border-[#1D4ED8] shadow-xs'
                    : 'bg-white/75 border-[#E5E3DC] hover:border-[#A1A1AA]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#71717A]">
                  <span className="font-mono font-semibold text-[#1D4ED8]">
                    {story.level}
                  </span>
                  {cov.isReady || story.isCustomAi ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      {story.isCustomAi ? '90/10 Custom' : '100% Unlocked'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-mono text-[#71717A]">
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      {cov.coveragePct}% words ready
                    </span>
                  )}
                </div>
                <h2 className="mt-1.5 font-display text-base font-bold text-[#18181B]">
                  {story.germanTitle}
                </h2>
                <p className="text-xs text-[#52525B] mt-0.5">
                  {story.title} · {story.readTimeLabel}
                </p>
              </button>
            );
          })}
        </div>

        <article className="lg:col-span-8 rounded-3xl bg-white border border-[#E5E3DC] overflow-hidden">
          {activeStory.coverImage && (
            <div className="aspect-[16/7] bg-[#ECEAE4] overflow-hidden">
              <img
                src={activeStory.coverImage}
                alt={activeStory.title}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div className="p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#71717A]">
                  <span className="font-mono font-semibold text-[#1D4ED8]">
                    {activeStory.level}
                  </span>{' '}
                  · {activeStory.readTimeLabel}
                  {activeStory.isCustomAi ? ' · Saved in Postgres' : ''}
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold text-[#18181B]">
                  {activeStory.germanTitle}
                </h2>
                <p className="text-sm text-[#52525B]">{activeStory.title}</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleListenStory(0.75)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold cursor-pointer ${
                    playingRate === 0.75
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE]'
                  }`}
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                  <span className="font-mono">0.75x</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleListenStory(1.0)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold border cursor-pointer ${
                    playingRate === 1.0
                      ? 'bg-[#18181B] text-white border-[#18181B]'
                      : 'bg-white border-[#E4E2DC] text-[#18181B] hover:bg-[#F7F6F2]'
                  }`}
                >
                  <span className="font-mono">1.0x</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowTranslations((v) => !v)}
                  aria-label="Toggle story translations"
                  className="w-10 h-10 rounded-xl border border-[#E4E2DC] flex items-center justify-center text-[#52525B] hover:bg-[#F7F6F2] cursor-pointer"
                >
                  {showTranslations ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <p className="text-sm text-[#C2410C] font-medium">
              {activeStory.hindiIntro}
            </p>

            {!activeCoverage.isReady && !activeStory.isCustomAi ? (
              <div className="rounded-2xl bg-[#FAF9F6] border border-[#E5E3DC] p-6 space-y-4">
                <div className="flex items-center gap-2 text-sm font-bold text-[#18181B]">
                  <Lock className="w-4 h-4 text-[#1D4ED8]" aria-hidden="true" />
                  <span>
                    Unlock {activeCoverage.missingWords.length} more words in the Feed to read this starter story — or click &ldquo;Generate 90/10 Graded Story&rdquo; above!
                  </span>
                </div>
                <p className="text-xs text-[#52525B]">
                  Waiting words:{' '}
                  <span className="font-semibold text-[#18181B]">
                    {activeCoverage.missingWords.join(' · ')}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={onJumpToFeed}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl bg-[#18181B] text-white text-sm font-semibold hover:bg-[#27272A] cursor-pointer"
                >
                  Unlock in Feed →
                </button>
              </div>
            ) : (
              <div className="space-y-3.5">
                <p className="text-xs text-[#71717A]">
                  Tap any German word for instant Hindi &amp; English meaning
                </p>
                {activeStory.sentences.map((sent, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-[#FAF9F6] border border-[#ECEAE4] p-4 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <WordTokenText
                        text={sent.de}
                        localGlossary={activeStory.glossary}
                        className="text-base sm:text-lg font-semibold text-[#18181B]"
                      />
                      <button
                        type="button"
                        onClick={() => void playGermanAudio(sent.de, 0.75)}
                        aria-label={`Play sentence ${idx + 1} slowly`}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-[#1D4ED8] hover:bg-[#1D4ED8]/10 shrink-0 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                    {showTranslations && (
                      <div className="text-xs space-y-0.5 pt-1">
                        <p className="text-[#C2410C] font-medium">{sent.hindi}</p>
                        <p className="text-[#71717A]">{sent.en}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}
