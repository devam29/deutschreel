'use client';

import { Check, Volume2 } from 'lucide-react';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { diffWords } from '@/lib/friday/diff';
import type { Fix, Line } from '@/lib/friday/types';
import { speakBrowser } from '@/utils/speech';
import { TypeIt } from './TypeIt';

/* The building blocks of the chat screen (mockup board "3 · AI teacher", in the dark A+B style). */

export function FridayLines({ lines }: { lines: Line[] }) {
  return (
    <div className="flex max-w-[88%] flex-col gap-2 self-start rounded-[6px_20px_20px_20px] border border-[color:var(--line)] bg-surface px-4 py-3">
      <span className="sr-only">Friday says: </span>
      {lines.map((l, i) =>
        l.lang === 'de' ? (
          <div key={i} className="flex items-start justify-between gap-2">
            <p lang="de" className="pt-2.5 text-[16px] font-bold leading-snug text-ink">
              {l.text}
            </p>
            <button
              type="button"
              onClick={() => speakBrowser(l.text)}
              aria-label={`Play: ${l.text}`}
              className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-inner text-primary"
            >
              <Volume2 className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <p key={i} lang={l.lang} className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink-2">
            {l.text}
          </p>
        )
      )}
    </div>
  );
}

export function DevBubble({ text }: { text: string }) {
  return (
    <p className="max-w-[85%] self-end whitespace-pre-wrap rounded-[20px_6px_20px_20px] bg-primary px-4 py-3 text-[15px] font-semibold leading-snug text-on-primary">
      <span className="sr-only">You: </span>
      {text}
    </p>
  );
}

function savedText(f: Fix): string | null {
  if (f.saved === 'word') return 'Word is back in your reviews';
  if (f.saved === 'card') return 'Added to your reviews';
  return null;
}

export function FixCard({ fixes, onTyped }: { fixes: Fix[]; onTyped?: () => void }) {
  if (fixes.length === 0) {
    return <p className="self-start text-[13px] font-bold text-das">No fixes. That one was clean.</p>;
  }
  const firm = fixes.find((f) => f.typeThis);
  return (
    <section
      aria-label="Small fixes"
      className="flex flex-col gap-3 self-stretch rounded-[18px] border border-[color:var(--hindi-border)] bg-surface px-4 py-3.5"
    >
      <h3 className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-streak">
        {fixes.length === 1 ? 'Small fix' : 'Small fixes'}
      </h3>
      <ul className="flex flex-col gap-3">
        {fixes.map((f) => (
          <li key={`${f.wrong}>${f.right}`} className="flex flex-col gap-1">
            <p lang="de" className="text-[15px] text-ink">
              <s className="text-ink-3">{f.wrong}</s> <span className="sr-only">should be </span>
              <b className="text-das">{f.right}</b>
            </p>
            <p className="text-[13px] leading-snug text-ink-2">{f.reason}</p>
            {savedText(f) && (
              <p className="flex items-center gap-1.5 text-[12px] font-bold text-das">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {savedText(f)}
                {f.count && f.count > 1 ? ` · ${f.type} mistake no. ${f.count}` : ''}
              </p>
            )}
          </li>
        ))}
      </ul>
      {firm?.typeThis && <TypeIt expected={firm.typeThis} onDone={() => onTyped?.()} />}
    </section>
  );
}

/** Write mode: Dev's text with the changes highlighted. */
export function CorrectedText({ before, after }: { before: string; after: string }) {
  const parts = diffWords(before, after);
  const changed = parts.some((p) => p.kind !== 'same');
  return (
    <section aria-label="Corrected version" className="flex flex-col gap-2 self-stretch rounded-[18px] border border-[color:var(--line)] bg-surface px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-ink-3">
          {changed ? 'Corrected' : 'Nothing to change'}
        </h3>
        <button
          type="button"
          onClick={() => speakBrowser(after)}
          aria-label="Play the corrected text"
          className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-inner text-primary"
        >
          <Volume2 className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
      <p lang="de" className="text-[16px] leading-[1.8] text-ink">
        {parts.map((p, i) =>
          p.kind === 'same' ? (
            <span key={i}>{p.text} </span>
          ) : p.kind === 'added' ? (
            <ins key={i} className="mr-1 rounded-[6px] bg-[color:var(--success-bg)] px-1 font-extrabold text-das no-underline">
              {p.text}
            </ins>
          ) : (
            <del key={i} className="mr-1 text-ink-3">
              {p.text}
            </del>
          )
        )}
      </p>
    </section>
  );
}

export function Typing() {
  return (
    <div role="status" className="flex items-center gap-2.5 self-start">
      <FridayOrb size="sm" animated />
      <span className="text-[14px] font-bold text-ink-3">Friday is thinking…</span>
    </div>
  );
}
