'use client';

import { useEffect, useState } from 'react';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { AudioButton } from '@/components/ui/AudioButton';
import type { WordHook } from '@/lib/mission/types';

/*
 * What sits on the back of a word card besides the word itself:
 * Friday's memory hook for a hard word, and Dev's own sentence.
 * Show it only once the card is turned over.
 */

export function WordExtras({ itemId, leech, hook, mySentence }: { itemId: number; leech?: boolean; hook?: WordHook; mySentence?: string }) {
  const [made, setMade] = useState<WordHook | null>(null);
  const [asking, setAsking] = useState(false);
  const shown = hook ?? made;

  // A hard word without a hook yet: Friday makes one now (once; it is saved).
  useEffect(() => {
    if (!leech || hook) return;
    let alive = true;
    setAsking(true);
    fetch('/api/words/hook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ itemId }) })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { hook: WordHook | null } | null) => alive && setMade(d?.hook ?? null))
      .catch(() => {})
      .finally(() => alive && setAsking(false));
    return () => {
      alive = false;
    };
  }, [itemId, leech, hook]);

  return (
    <>
      {(shown || asking) && (
        <div aria-live="polite" className="flex items-start gap-2.5 rounded-[16px] border border-[color:var(--hindi-border)] bg-[color:var(--hindi-bg)] p-3.5">
          <FridayOrb size="sm" animated={asking} />
          <div className="min-w-0">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-streak">Memory hook</p>
            {shown ? (
              <>
                <p className="text-[15px] font-bold leading-snug text-ink">{shown.text}</p>
                {shown.hindi && (
                  <p lang="hi" className="mt-1 text-[14px] leading-relaxed text-[color:var(--hindi-body)]">
                    {shown.hindi}
                  </p>
                )}
              </>
            ) : (
              <p className="text-[14px] font-semibold text-ink-3">Friday is thinking of a trick…</p>
            )}
          </div>
        </div>
      )}
      {mySentence && (
        <div className="flex items-start justify-between gap-2 rounded-[16px] bg-inner p-3.5">
          <div className="min-w-0">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-cyan">Your sentence</p>
            <p lang="de" className="text-[15px] text-ink">{mySentence}</p>
          </div>
          <AudioButton text={mySentence} label="Play your sentence" size={44} />
        </div>
      )}
    </>
  );
}
