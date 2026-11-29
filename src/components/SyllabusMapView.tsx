'use client';

import {
  BookMarked,
  Check,
  FileText,
  FileUp,
  Lock,
  Play,
  ShieldCheck,
  Volume2,
  Zap,
} from 'lucide-react';
import type {
  CefrLevel,
  DbUnitSummary,
  PersistentStatsPayload,
  TopicNode,
} from '@/types';
import { CEFR_ORDER, CEFR_TARGETS } from '@/utils/engine';
import { playGermanAudio } from '@/utils/audio';

interface SyllabusMapViewProps {
  statsData: PersistentStatsPayload | null;
  topics: TopicNode[];
  onStartMemoryCheck: (topic: TopicNode, dbUnitId: number) => void;
  onPracticeUnit: (unitId: number) => void;
  onPracticeLevel: (level: CefrLevel) => void;
  onOpenSyllabusModal: () => void;
}

export function SyllabusMapView({
  statsData,
  topics,
  onStartMemoryCheck,
  onPracticeUnit,
  onPracticeLevel,
  onOpenSyllabusModal,
}: SyllabusMapViewProps) {
  const units = statsData?.units ?? [];
  const grammarPatterns = statsData?.grammarPatterns ?? [];
  const mem = statsData?.memorySummary;
  const totalItems = mem?.totalItems ?? 0;
  const doneItems = (mem?.masteredCount ?? 0) + (mem?.fastTrackedCount ?? 0);
  const progressPct = totalItems > 0 ? Math.round((doneItems / totalItems) * 100) : 0;

  const buildTopicForUnit = (unit: DbUnitSummary): TopicNode => {
    const matched = topics.find((t) =>
      t.level === unit.cefrLevel ||
      (t.level === 'A2.2/B1' && (unit.cefrLevel === 'A2.2' || unit.cefrLevel === 'B1'))
    ) ?? topics[0];

    return {
      ...matched,
      id: `unit-${unit.id}`,
      dbUnitId: unit.id,
      level: unit.cefrLevel,
      title: unit.title,
      hindiSubtitle: unit.hindiSubtitle || matched.hindiSubtitle,
      summary: unit.summary || matched.summary,
    };
  };

  return (
    <section
      aria-label="Syllabus Map Curriculum Ladder"
      className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-24 md:py-7 space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#71717A]">
            Your course · A1.1 → A1.2 → A2.1 → A2.2 → B1
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#18181B]">
            Your German Rebuild Map
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenSyllabusModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] cursor-pointer"
        >
          <FileUp className="w-4 h-4" aria-hidden="true" />
          <span>Import Course PDF</span>
        </button>
      </div>

      {/* Macro Database KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-[#E5E3DC] p-5 space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-[#71717A]">
              Mastered + Fast-Tracked
            </span>
            <span className="font-mono text-xs text-[#1D4ED8] font-semibold tabular-nums">
              {progressPct}%
            </span>
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#18181B]">
            {doneItems.toLocaleString()}{' '}
            <span className="text-sm font-normal text-[#71717A]">
              / {totalItems.toLocaleString()} items
            </span>
          </p>
          <div className="h-1.5 rounded-full bg-[#ECEAE4] overflow-hidden">
            <div
              className="h-full bg-[#1D4ED8]"
              style={{ width: `${Math.max(2, progressPct)}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5E3DC] p-5 space-y-2.5">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-[#71717A]">
              Reviews &amp; grammar
            </span>
            <span className="font-mono text-xs text-[#15803D] font-semibold tabular-nums">
              {mem?.dueReviewsCount ?? 0} due now
            </span>
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#18181B]">
            {units.length} Units{' '}
            <span className="text-sm font-normal text-[#71717A]">
              · {grammarPatterns.length} patterns
            </span>
          </p>
          <p className="text-xs text-[#52525B]">
            {mem?.learningCount ?? 0} learning · {mem?.fastTrackedCount ?? 0} fast-tracked
          </p>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5E3DC] p-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#71717A]">
              Zero-Guilt Protection
            </span>
            <ShieldCheck className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
          </div>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#18181B]">
            {statsData?.stats.streakDays ?? 3} Days{' '}
            <span className="text-sm font-normal text-[#71717A]">
              · {statsData?.stats.streakShields ?? 2} Shields
            </span>
          </p>
          <p className="text-xs text-[#52525B]">
            {statsData?.stats.xp.toLocaleString() ?? 0} XP earned so far.
          </p>
        </div>
      </div>

      {/* CEFR Curriculum Ladder */}
      <div className="space-y-4">
        {CEFR_ORDER.map((level) => {
          const levelUnits = units.filter((u) => u.cefrLevel === level);
          if (levelUnits.length === 0) return null;
          const meta = CEFR_TARGETS[level];
          const anyUnlocked = levelUnits.some((u) => u.unlocked);
          const totalLvlItems = levelUnits.reduce((s, u) => s + u.totalItems, 0);
          const doneLvlItems = levelUnits.reduce(
            (s, u) => s + u.masteredItems + u.fastTrackedItems,
            0
          );

          return (
            <div
              key={level}
              className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${
                anyUnlocked
                  ? 'bg-white border-[#E5E3DC]'
                  : 'bg-[#FAF9F6] border-[#ECEAE4]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#1D4ED8]">
                      {level}
                    </span>
                    <span aria-hidden="true" className="text-[#A1A1AA]">
                      ·
                    </span>
                    {anyUnlocked ? (
                      <span className="font-semibold text-[#15803D]">
                        Unlocked
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-medium text-[#71717A]">
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        Pass Memory Check or progress in prior tier
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#18181B]">
                    {meta.label}
                  </h2>
                  <p className="text-sm text-[#52525B]">{meta.subtitle}</p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="font-mono tabular-nums text-sm font-bold text-[#18181B]">
                      {doneLvlItems.toLocaleString()} / {totalLvlItems.toLocaleString()} items
                    </p>
                    <p className="font-mono tabular-nums text-xs text-[#71717A]">
                      {levelUnits.length} units stored
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPracticeLevel(level)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl bg-[#F4F3EE] text-xs font-semibold text-[#18181B] hover:bg-[#E7E5DF] cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open {level} Reels</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {levelUnits.map((unit) => {
                  const unitGrammar = grammarPatterns.filter((g) => g.unitId === unit.id);
                  const isFastTracked =
                    unit.totalItems > 0 && unit.fastTrackedItems >= unit.totalItems;

                  return (
                    <div
                      key={unit.id}
                      className="rounded-2xl bg-[#FAF9F6] border border-[#ECEAE4] p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#C2410C]">
                            {unit.hindiSubtitle || `${unit.cefrLevel} Unit ${unit.unitOrder}`}
                          </span>
                          {isFastTracked ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              Fast-Tracked
                            </span>
                          ) : unit.unlocked ? (
                            <span className="font-mono text-[#1D4ED8] font-semibold">
                              {unit.masteredItems + unit.fastTrackedItems}/{unit.totalItems} done
                            </span>
                          ) : (
                            <span className="font-mono text-[#71717A]">
                              {unit.totalItems} items
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-base font-bold text-[#18181B]">
                          {unit.title}
                        </h3>
                        <p className="text-xs text-[#52525B] leading-relaxed">
                          {unit.summary}
                        </p>

                        {unitGrammar[0] && (
                          <div className="mt-2 rounded-xl bg-white border border-[#ECEAE4] p-3 space-y-2">
                            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#1D4ED8]">
                              <BookMarked className="w-3.5 h-3.5" aria-hidden="true" />
                              {unitGrammar[0].patternName}
                            </p>
                            <p className="text-xs text-[#7C2D12] leading-relaxed">
                              {unitGrammar[0].simpleHindiRule}
                            </p>
                            {unitGrammar[0].examples.slice(0, 2).map((ex, i) => (
                              <div
                                key={i}
                                className="flex items-center justify-between gap-2 text-[11px] bg-[#FAF9F6] rounded-lg px-2.5 py-1.5"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#18181B] truncate">{ex.de}</p>
                                  <p className="text-[#C2410C] truncate">{ex.hindi}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void playGermanAudio(ex.audio_script || ex.de, 0.75)}
                                  aria-label={`Play example ${ex.de}`}
                                  className="w-7 h-7 rounded-md flex items-center justify-center text-[#1D4ED8] hover:bg-[#1D4ED8]/10 shrink-0 cursor-pointer"
                                >
                                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onStartMemoryCheck(buildTopicForUnit(unit), unit.id)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-white border border-[#D6D3CD] text-xs font-semibold text-[#18181B] hover:border-[#1D4ED8] hover:text-[#1D4ED8] cursor-pointer"
                        >
                          <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Memory Check</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPracticeUnit(unit.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-[#18181B] text-white text-xs font-semibold hover:bg-[#27272A] cursor-pointer"
                        >
                          <span>Practice Unit</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {statsData?.goal && statsData.goal.a2.total > 0 && statsData.goal.b1.total === 0 && (
        <div className="rounded-3xl bg-[#FAF9F6] border border-[#ECEAE4] p-5 sm:p-6 space-y-1">
          <h2 className="font-display text-lg font-bold text-[#18181B]">B1 words: not added yet</h2>
          <p className="text-sm text-[#52525B]">
            The official Goethe B1 list is saved and waiting. A1 and A2 come first.
          </p>
        </div>
      )}

      {/* Imported PDF Packs Section */}
      {statsData && statsData.importedPacks.length > 0 && (
        <div className="rounded-3xl bg-white border border-[#E5E3DC] p-5 sm:p-6 space-y-3">
          <h2 className="font-display text-lg font-bold text-[#18181B]">
            Imported PDFs ({statsData.importedPacks.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {statsData.importedPacks.map((pack) => (
              <div
                key={pack.id}
                className="rounded-2xl bg-[#FAF9F6] border border-[#ECEAE4] p-4 flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <p className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-[#18181B]">
                    <FileText className="w-4 h-4 text-[#1D4ED8] shrink-0" aria-hidden="true" />
                    <span className="truncate">{pack.fileName}</span>
                  </p>
                  <p className="text-xs text-[#52525B]">{pack.summary}</p>
                  <p className="font-mono text-[11px] text-[#71717A]">
                    {pack.level} · {pack.cardCount} items · {pack.pageCount ?? 1} pages · {pack.importedAt}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
