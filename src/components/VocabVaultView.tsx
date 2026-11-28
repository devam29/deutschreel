'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  Loader2,
  Search,
  Volume2,
} from 'lucide-react';
import { playGermanAudio } from '@/utils/audio';
import { genderBadgeClass, type GermanGender } from '@/utils/formatting';
import { playSuccessChime, playTapClick } from '@/utils/sounds';

interface VaultItem {
  id: number;
  cefrLevel: string;
  unitTitle: string;
  itemType: string;
  germanText: string;
  articleOrPos: string;
  pluralForm: string;
  gender: GermanGender;
  englishMeaning: string;
  hindiDevanagari: string;
  hinglishAnchor: string;
  hindiBridgeNote: string;
  exampleDe: string;
  exampleEn: string;
  exampleHi: string;
  sourceLabel: string;
  status: string;
  isSaved: boolean;
}

interface VocabVaultViewProps {
  onRefreshStats: () => void;
}

export function VocabVaultView({ onRefreshStats }: VocabVaultViewProps) {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [level, setLevel] = useState('ALL');
  const [gender, setGender] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [items, setItems] = useState<VaultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [offset, setOffset] = useState(0);
  const pageSize = 36;

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(query);
      setOffset(0);
    }, 220);
    return () => clearTimeout(t);
  }, [query]);

  const fetchVault = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        level,
        gender,
        status,
        limit: String(pageSize),
        offset: String(offset),
      });
      if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());

      const res = await fetch(`/api/vocab?${params.toString()}`, {
        cache: 'no-store',
      });
      const data = await res.json();
      setItems(data.items || []);
      setTotal(Number(data.total ?? 0));
    } finally {
      setIsLoading(false);
    }
  }, [debouncedQuery, level, gender, status, offset]);

  useEffect(() => {
    void fetchVault();
  }, [fetchVault]);

  const handleToggleMastered = async (item: VaultItem) => {
    const nextAction = item.status === 'mastered' ? 'learning' : 'mastered';
    if (nextAction === 'mastered') playSuccessChime(1);
    else playTapClick();

    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, status: nextAction } : i))
    );
    await fetch('/api/memory/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId: item.id, action: nextAction }),
    });
    onRefreshStats();
  };

  const handleToggleSave = async (item: VaultItem) => {
    playTapClick();
    setItems((prev) =>
      prev.map((i) => (i.id === item.id ? { ...i, isSaved: !i.isSaved } : i))
    );
    await fetch('/api/memory/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId: item.id, action: 'toggle_save' }),
    });
  };

  return (
    <section
      aria-label="Searchable German Vocabulary Vault"
      className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-24 md:py-7 space-y-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p style={{ color: 'var(--accent)' }} className="text-xs font-bold uppercase tracking-wider">
            Personal Goethe + ETH + B1 Dictionary
          </p>
          <h1
            style={{ color: 'var(--text-primary)' }}
            className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight"
          >
            Vocab Vault ({total.toLocaleString()} matches)
          </h1>
        </div>
      </div>

      {/* Search + Multi-Filter Studio Bar */}
      <div className="dr-surface rounded-2xl border p-4 space-y-3">
        <div className="relative">
          <Search
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
            aria-hidden="true"
          />
          <input
            type="search"
            data-testid="vault-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any German word, English meaning, or Hindi (e.g. Zug, Termin, weil, कॉफ़ी)..."
            style={{
              backgroundColor: 'var(--bg-surface-2)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            className="w-full pl-10 pr-4 py-3 rounded-xl border text-sm focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Level chips */}
          <div
            style={{ backgroundColor: 'var(--bg-subtle)' }}
            className="flex items-center gap-1 p-1 rounded-xl overflow-x-auto no-scrollbar"
          >
            {['ALL', 'A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1'].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  setLevel(lvl);
                  setOffset(0);
                }}
                style={
                  level === lvl
                    ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                    : { color: 'var(--text-secondary)' }
                }
                className="px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              >
                {lvl}
              </button>
            ))}
          </div>

          {/* Gender Color Filter */}
          <div className="flex items-center gap-1.5">
            {(['ALL', 'der', 'die', 'das'] as const).map((g) => (
              <button
                key={g}
                type="button"
                data-testid={`vault-gender-${g}`}
                onClick={() => {
                  setGender(g);
                  setOffset(0);
                }}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-mono font-bold cursor-pointer transition-all ${
                  g === 'ALL'
                    ? ''
                    : genderBadgeClass(g)
                }`}
                style={
                  g === 'ALL'
                    ? gender === 'ALL'
                      ? { backgroundColor: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)' }
                      : { backgroundColor: 'var(--bg-surface-2)', color: 'var(--text-secondary)', borderColor: 'var(--border-subtle)' }
                    : gender === g
                      ? { boxShadow: '0 0 0 2px currentColor' }
                      : { opacity: 0.72 }
                }
              >
                {g === 'ALL' ? 'All Genders' : g}
              </button>
            ))}
          </div>

          {/* Status Filter */}
          <select
            aria-label="Filter by memory status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setOffset(0);
            }}
            style={{
              backgroundColor: 'var(--bg-surface-2)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            className="px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer"
          >
            <option value="ALL">All Statuses</option>
            <option value="mastered">Mastered</option>
            <option value="fast_tracked">Fast-Tracked</option>
            <option value="learning">Learning</option>
            <option value="saved">Saved Bookmarks</option>
            <option value="unseen">Unseen</option>
          </select>
        </div>
      </div>

      {/* Results Grid */}
      {isLoading ? (
        <div className="dr-surface rounded-3xl border p-12 text-center">
          <Loader2 className="w-6 h-6 animate-spin mx-auto" style={{ color: 'var(--accent)' }} />
          <p style={{ color: 'var(--text-secondary)' }} className="mt-2 text-sm">
            Searching Postgres vault...
          </p>
        </div>
      ) : items.length === 0 ? (
        <div className="dr-surface rounded-3xl border p-10 text-center space-y-2">
          <p style={{ color: 'var(--text-primary)' }} className="font-display text-lg font-bold">
            No matching German items
          </p>
          <p style={{ color: 'var(--text-muted)' }} className="text-sm">
            Try clearing your search or switching level/gender filters.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {items.map((item) => (
            <div
              key={item.id}
              className="dr-surface rounded-2xl border p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      className="px-2 py-0.5 rounded-md font-mono font-bold"
                    >
                      {item.cefrLevel}
                    </span>
                    {item.gender && (
                      <span
                        className={`px-2 py-0.5 rounded-md border font-mono font-bold ${genderBadgeClass(item.gender)}`}
                      >
                        {item.gender}
                      </span>
                    )}
                  </div>
                  <span style={{ color: 'var(--text-muted)' }} className="truncate max-w-[125px]">
                    {item.sourceLabel}
                  </span>
                </div>

                <h3
                  style={{ color: 'var(--text-primary)' }}
                  className="font-display text-base font-extrabold leading-snug"
                >
                  {item.germanText}
                  {item.pluralForm ? (
                    <span style={{ color: 'var(--text-muted)' }} className="font-mono text-xs font-normal ml-1.5">
                      ({item.pluralForm})
                    </span>
                  ) : null}
                </h3>

                <p style={{ color: 'var(--hindi-text)' }} className="text-xs font-semibold">
                  {item.hindiDevanagari || item.hinglishAnchor}
                </p>
                <p style={{ color: 'var(--text-secondary)' }} className="text-xs">
                  {item.englishMeaning}
                </p>

                {item.exampleDe && (
                  <p
                    style={{
                      color: 'var(--text-muted)',
                      borderColor: 'var(--border-subtle)',
                    }}
                    className="text-[11px] pt-2 border-t leading-relaxed"
                  >
                    &ldquo;{item.exampleDe}&rdquo;
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void playGermanAudio(item.exampleDe || item.germanText, 0.75)}
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>0.75x</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleToggleSave(item)}
                    aria-label="Save word"
                    style={
                      item.isSaved
                        ? { color: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }
                        : { color: 'var(--text-muted)' }
                    }
                    className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                  >
                    <Bookmark className={`w-4 h-4 ${item.isSaved ? 'fill-current' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleMastered(item)}
                    style={
                      item.status === 'mastered' || item.status === 'fast_tracked'
                        ? {
                            backgroundColor: 'var(--success-bg)',
                            color: 'var(--success-text)',
                            borderColor: 'var(--success-border)',
                          }
                        : {
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--text-secondary)',
                            borderColor: 'transparent',
                          }
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {item.status === 'mastered'
                        ? 'Mastered'
                        : item.status === 'fast_tracked'
                          ? 'Fast-Tracked'
                          : 'Mark Known'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination */}
      {total > pageSize && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={offset === 0}
            onClick={() => setOffset((o) => Math.max(0, o - pageSize))}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            className="px-4 py-2 rounded-xl border text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            ← Previous
          </button>
          <span style={{ color: 'var(--text-muted)' }} className="font-mono text-xs">
            Showing {offset + 1}–{Math.min(offset + pageSize, total)} of {total.toLocaleString()}
          </span>
          <button
            type="button"
            disabled={offset + pageSize >= total}
            onClick={() => setOffset((o) => o + pageSize)}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            className="px-4 py-2 rounded-xl border text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            Next →
          </button>
        </div>
      )}
    </section>
  );
}
