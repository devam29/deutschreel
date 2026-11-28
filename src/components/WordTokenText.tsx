'use client';

import { useState } from 'react';
import { Volume2, X } from 'lucide-react';
import type { WordGloss } from '@/types';
import { GLOBAL_GLOSSARY } from '@/data/curriculum';
import { normalizeGermanToken } from '@/utils/engine';
import { playGermanAudio } from '@/utils/audio';

interface WordTokenTextProps {
  text: string;
  localGlossary?: WordGloss[];
  className?: string;
}

export function WordTokenText({
  text,
  localGlossary = [],
  className = '',
}: WordTokenTextProps) {
  const [selectedWord, setSelectedWord] = useState<WordGloss | null>(null);

  const tokens = text.split(/\s+/).filter(Boolean);

  const lookupWord = (rawToken: string): WordGloss => {
    const clean = normalizeGermanToken(rawToken);
    const lower = clean.toLowerCase();

    const localMatch = localGlossary.find(
      (g) => normalizeGermanToken(g.de).toLowerCase() === lower
    );
    if (localMatch) return localMatch;

    const globalMatch = GLOBAL_GLOSSARY[lower];
    if (globalMatch) return globalMatch;

    const stemMatch = Object.values(GLOBAL_GLOSSARY).find(
      (g) =>
        lower.length > 3 &&
        (g.de.toLowerCase().startsWith(lower.slice(0, -1)) ||
          lower.startsWith(g.de.toLowerCase()))
    );
    if (stemMatch) {
      return { ...stemMatch, de: clean };
    }

    return {
      de: clean || rawToken,
      hindi: 'संदर्भ में अर्थ देखें',
      hinglish: 'Tap audio to hear pronunciation',
      en: 'Context word in this line',
    };
  };

  return (
    <div className="space-y-2">
      <p
        style={{ color: 'var(--text-primary)' }}
        className={`flex flex-wrap gap-x-1.5 gap-y-1 leading-relaxed ${className}`}
      >
        {tokens.map((tok, index) => {
          const clean = normalizeGermanToken(tok);
          const isSelected =
            selectedWord &&
            normalizeGermanToken(selectedWord.de).toLowerCase() ===
              clean.toLowerCase();

          return (
            <button
              key={`${tok}-${index}`}
              type="button"
              onClick={() => {
                if (isSelected) {
                  setSelectedWord(null);
                } else {
                  setSelectedWord(lookupWord(tok));
                }
              }}
              aria-label={`Translate German word ${clean}`}
              style={
                isSelected
                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }
                  : undefined
              }
              className={`rounded-md px-1 -mx-0.5 py-0.5 transition-colors cursor-pointer text-left underline decoration-dotted underline-offset-4 ${
                isSelected
                  ? 'decoration-transparent'
                  : 'decoration-current/40 hover:opacity-80'
              }`}
            >
              {tok}
            </button>
          );
        })}
      </p>

      {selectedWord && (
        <div
          role="region"
          aria-label={`Translation for ${selectedWord.de}`}
          className="dr-hindi-box flex items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm"
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-baseline gap-2 flex-wrap">
              {selectedWord.article && (
                <span style={{ color: 'var(--hindi-text)' }} className="font-mono text-xs font-bold">
                  {selectedWord.article}
                </span>
              )}
              <span style={{ color: 'var(--text-primary)' }} className="font-display font-bold">
                {selectedWord.de}
              </span>
              <span style={{ color: 'var(--text-muted)' }} aria-hidden="true">
                ·
              </span>
              <span style={{ color: 'var(--hindi-text)' }} className="font-semibold">
                {selectedWord.hindi}
              </span>
            </div>
            <p style={{ color: 'var(--hindi-body)' }} className="text-xs">
              {selectedWord.en} ({selectedWord.hinglish})
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void playGermanAudio(selectedWord.de, 0.75)}
              aria-label={`Pronounce ${selectedWord.de} slowly`}
              style={{ color: 'var(--accent)' }}
              className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setSelectedWord(null)}
              aria-label="Close word translation"
              style={{ color: 'var(--text-muted)' }}
              className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
