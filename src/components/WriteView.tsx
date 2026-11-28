'use client';

import { useEffect, useState } from 'react';
import { ArrowRight, Briefcase, Loader2, PenLine, Volume2 } from 'lucide-react';
import type { JournalEntry, JournalPrompt } from '@/types';
import { JOURNAL_PROMPTS } from '@/data/curriculum';
import { countJournalSentences } from '@/utils/engine';
import { playGermanAudio } from '@/utils/audio';

interface WriteViewProps {
  entries: JournalEntry[];
  onSaveEntry: (entry: JournalEntry) => void;
}

export function WriteView({ entries, onSaveEntry }: WriteViewProps) {
  const [selectedPrompt, setSelectedPrompt] = useState<JournalPrompt>(
    JOURNAL_PROMPTS[0]
  );
  const [myGerman, setMyGerman] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestEntry, setLatestEntry] = useState<JournalEntry | null>(
    entries[0] ?? null
  );

  useEffect(() => {
    if (!latestEntry && entries[0]) {
      setLatestEntry(entries[0]);
    }
  }, [entries, latestEntry]);

  const sentenceCount = countJournalSentences(myGerman);

  const handleSubmit = async () => {
    if (!myGerman.trim()) {
      setErrorMsg('Write 1 or 2 short German sentences before checking.');
      return;
    }

    setErrorMsg(null);
    setIsAnalyzing(true);
    try {
      const res = await fetch('/api/write-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          myGerman: myGerman.trim(),
          promptTitle: selectedPrompt.title,
          level: selectedPrompt.level,
        }),
      });
      const data = (await res.json()) as JournalEntry & { error?: string };

      if (!res.ok || !data.naturalGerman) {
        throw new Error(data.error || 'Could not evaluate your journal right now.');
      }

      setLatestEntry(data);
      onSaveEntry(data);
      setMyGerman('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to fetch writing feedback.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <section
      aria-label="Write Daily 2-Sentence Micro-Journal"
      className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-24 md:py-7 space-y-6"
    >
      <div>
        <p className="text-xs text-[#71717A]">
          Daily Micro-Journal · Persisted in Postgres · Compare against Natural &amp; B1 Workplace German
        </p>
        <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#18181B]">
          Write 2 Sentences, Sound Natural
        </h1>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {JOURNAL_PROMPTS.map((p) => {
          const isSelected = p.id === selectedPrompt.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedPrompt(p)}
              className={`px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                isSelected
                  ? 'bg-[#18181B] text-white border-[#18181B]'
                  : 'bg-white text-[#3F3F46] border-[#E4E2DC] hover:border-[#A1A1AA]'
              }`}
            >
              {p.level} · {p.title}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 rounded-3xl bg-white border border-[#E5E3DC] p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <p className="font-mono text-xs font-semibold text-[#1D4ED8]">
              {selectedPrompt.level} Prompt
            </p>
            <h2 className="font-display text-lg font-bold text-[#18181B]">
              {selectedPrompt.promptEnglish}
            </h2>
            <p className="text-sm font-medium text-[#C2410C]">
              {selectedPrompt.promptHindi}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {selectedPrompt.starterChips.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() =>
                  setMyGerman((prev) => (prev ? `${prev} ${chip}` : chip))
                }
                className="px-3 py-1.5 min-h-[36px] rounded-lg bg-[#FAF9F6] border border-[#E4E2DC] text-xs font-medium text-[#27272A] hover:border-[#1D4ED8] cursor-pointer"
              >
                + {chip}
              </button>
            ))}
          </div>

          <div>
            <label
              htmlFor="micro-journal-textarea"
              className="block text-xs font-semibold text-[#52525B] mb-1.5"
            >
              Your 2 sentences (rough German is totally fine)
            </label>
            <textarea
              id="micro-journal-textarea"
              rows={4}
              value={myGerman}
              onChange={(e) => {
                setMyGerman(e.target.value);
                setErrorMsg(null);
              }}
              placeholder="Beispiel: Heute trinke ich ein Kaffee. Ich bin gut und arbeite im Büro."
              className="w-full rounded-2xl bg-[#FAF9F6] border border-[#E4E2DC] p-4 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="text-xs text-[#B91C1C]">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-between gap-3">
            <span className="font-mono tabular-nums text-xs text-[#71717A]">
              {sentenceCount} / 2 sentences
            </span>
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => void handleSubmit()}
              data-testid="write-check-btn"
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-60 cursor-pointer"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Polishing...</span>
                </>
              ) : (
                <>
                  <PenLine className="w-4 h-4" aria-hidden="true" />
                  <span>Check &amp; Compare With B1</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 space-y-4">
          {latestEntry ? (
            <div className="rounded-3xl bg-white border border-[#E5E3DC] p-5 sm:p-6 space-y-5">
              <div className="flex items-center justify-between text-xs text-[#71717A]">
                <span>
                  {latestEntry.level} · {latestEntry.promptTitle}
                </span>
                <span className="font-mono">{latestEntry.createdAt}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-2xl bg-[#FAF9F6] border border-[#E4E2DC] p-4 space-y-2">
                  <p className="text-xs font-semibold text-[#71717A]">My German</p>
                  <p className="text-sm sm:text-[15px] text-[#3F3F46] leading-relaxed">
                    {latestEntry.myGerman}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F0FDF4] border border-[#86EFAC] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#15803D]">
                      Natural German
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        void playGermanAudio(latestEntry.naturalGerman, 0.75)
                      }
                      aria-label="Listen to Natural German version"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#15803D] hover:bg-[#15803D]/10 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="text-sm sm:text-[15px] font-semibold text-[#14532D] leading-relaxed">
                    {latestEntry.naturalGerman}
                  </p>
                </div>
              </div>

              {latestEntry.workplaceB1German && (
                <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
                      <Briefcase className="w-3.5 h-3.5" aria-hidden="true" />
                      Natural B1 Workplace Phrasing
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        void playGermanAudio(latestEntry.workplaceB1German!, 0.75)
                      }
                      aria-label="Listen to B1 Workplace version"
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-[#1D4ED8] hover:bg-[#1D4ED8]/10 cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="text-sm font-semibold text-[#1E3A8A] leading-relaxed">
                    {latestEntry.workplaceB1German}
                  </p>
                </div>
              )}

              {latestEntry.hindiExplanation && (
                <div className="rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] p-4 space-y-1">
                  <p className="text-xs font-semibold text-[#9A3412]">
                    Hindi Grammar Parallel
                  </p>
                  <p className="text-sm text-[#7C2D12] leading-relaxed">
                    {latestEntry.hindiExplanation}
                  </p>
                </div>
              )}

              {latestEntry.upgradedPhrases.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#71717A]">
                    Key Upgrades
                  </p>
                  {latestEntry.upgradedPhrases.map((u, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-[#FAF9F6] border border-[#ECEAE4] px-3.5 py-2.5 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center gap-2 font-semibold">
                        <span className="text-[#71717A] line-through">
                          {u.before}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#1D4ED8]" aria-hidden="true" />
                        <span className="text-[#15803D]">{u.after}</span>
                      </div>
                      <p className="text-[#52525B]">{u.whyHindi}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-3xl bg-white border border-[#E5E3DC] p-7 space-y-3">
              <p className="text-xs font-semibold text-[#1D4ED8]">
                Side-by-Side Comparison Preview
              </p>
              <h3 className="font-display text-lg font-bold text-[#18181B]">
                Your &ldquo;My German&rdquo; vs &ldquo;B1 Workplace&rdquo; card appears here
              </h3>
              <p className="text-sm text-[#52525B] leading-relaxed">
                Write 2 honest German sentences on the left. We&rsquo;ll compare them against natural everyday German &amp; B1 office phrasing, explain fixes using Hindi grammar parallels, and save your progress in Postgres.
              </p>
            </div>
          )}

          {entries.length > 1 && (
            <div className="rounded-2xl bg-white border border-[#E5E3DC] p-4 space-y-2">
              <p className="text-xs font-semibold text-[#71717A]">
                Saved Micro-Journals ({entries.length})
              </p>
              <div className="divide-y divide-[#F1EFE9]">
                {entries.slice(0, 6).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLatestEntry(item)}
                    className="w-full py-2.5 text-left flex items-center justify-between gap-3 hover:text-[#1D4ED8] cursor-pointer"
                  >
                    <span className="text-sm font-medium text-[#18181B] truncate">
                      {item.naturalGerman}
                    </span>
                    <span className="font-mono text-xs text-[#71717A] shrink-0">
                      {item.level}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
