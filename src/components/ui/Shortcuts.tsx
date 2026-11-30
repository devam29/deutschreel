'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { useShortcuts } from '@/lib/ui/useShortcuts';

/* Laptop: the small "?" button and the list of keyboard shortcuts. */

export const SHORTCUTS: [string, string][] = [
  ['Space', 'Show the answer'],
  ['1  2  3  4', 'Again · Hard · Good · Easy'],
  ['K', 'I know this (new words)'],
  ['Enter', 'Check, then continue'],
  ['Esc', 'Close'],
  ['?', 'Show or hide this list'],
];

/** The key shown on a button, laptop only. */
export function Key({ children }: { children: React.ReactNode }) {
  return (
    <kbd aria-hidden="true" className="hidden rounded-[6px] border border-current px-1.5 font-sans text-[11px] font-bold leading-[1.4] opacity-70 desk:inline">
      {children}
    </kbd>
  );
}

/** `onEscape` runs when Esc is pressed and the list is closed. */
export function ShortcutHelp({ onEscape, className = '' }: { onEscape?: () => void; className?: string }) {
  const [open, setOpen] = useState(false);
  useShortcuts({
    '?': () => setOpen((o) => !o),
    ...(open || onEscape ? { escape: () => (open ? setOpen(false) : onEscape?.()) } : {}),
  });
  return (
    <div className={`hidden desk:block ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        aria-label="Keyboard shortcuts"
        onClick={() => setOpen((o) => !o)}
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[14px] bg-surface text-[18px] font-extrabold text-ink-3 hover:text-ink"
      >
        ?
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Keyboard shortcuts"
          className="fixed right-6 bottom-6 z-50 w-[320px] rounded-[22px] border border-[color:var(--line-strong)] bg-surface p-4 shadow-[0_8px_0_var(--shadow-deep)]"
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-ink">Keyboard shortcuts</h2>
            <button type="button" aria-label="Close the list" onClick={() => setOpen(false)} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[14px] text-ink-3 hover:text-ink">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <dl className="flex flex-col gap-2">
            {SHORTCUTS.map(([key, what]) => (
              <div key={key} className="flex items-center justify-between gap-3">
                <dt>
                  <kbd className="whitespace-pre rounded-[8px] bg-inner px-2 py-1 font-sans text-[13px] font-extrabold text-primary">{key}</kbd>
                </dt>
                <dd className="text-right text-[14px] font-semibold text-ink-2">{what}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
