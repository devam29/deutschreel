'use client';

import { useEffect, useRef, useState } from 'react';
import { SendHorizontal } from 'lucide-react';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { DevBubble, FridayLines, Typing } from '@/components/friday/ChatBits';
import type { FridayReply } from '@/lib/friday/types';

/*
 * Laptop only: Friday sits beside the mission card. Her comments appear here (no popups),
 * and Dev can ask about the card without leaving the mission.
 */

type Entry =
  | { id: string; who: 'dev'; text: string }
  | { id: string; who: 'friday'; lines: FridayReply['lines'] };

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export function FridayPanel({
  missionId,
  stepIndex,
  says,
  cardNote,
}: {
  missionId: number;
  stepIndex: number;
  /** Her latest comment (or notice); added to the conversation. */
  says: string | null;
  /** The short line for the card on screen ('' when Dev switched her comments off). */
  cardNote: string;
}) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (says) setEntries((e) => [...e, { id: uid(), who: 'friday' as const, lines: [{ lang: 'en' as const, text: says }] }].slice(-30));
  }, [says]);
  // Braces matter: scrollIntoView can return a promise, which React would take for a clean-up function.
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [entries.length, busy]);

  const ask = async (message?: string) => {
    if (busy) return;
    const history = entries.slice(-8).map((e) =>
      e.who === 'dev' ? { role: 'dev', text: e.text } : { role: 'friday', text: e.lines.map((l) => l.text).join(' ') }
    );
    setEntries((e) => [...e, { id: uid(), who: 'dev', text: message ?? 'Explain this card' }]);
    setBusy(true);
    try {
      const res = await fetch('/api/friday', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'explain', message, history, missionId, stepIndex }),
      });
      const reply = (await res.json()) as FridayReply;
      setEntries((e) => [...e, { id: uid(), who: 'friday', lines: reply.lines }]);
    } catch {
      setEntries((e) => [...e, { id: uid(), who: 'friday', lines: [{ lang: 'en', text: 'I could not answer just now. Try again.' }] }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside
      aria-label="Friday"
      className="sticky top-0 hidden h-dvh w-[360px] shrink-0 flex-col border-l border-[color:var(--line)] bg-inner desk:flex wide:w-[420px]"
    >
      <div className="flex items-center gap-3 border-b border-[color:var(--line)] px-5 py-4">
        <FridayOrb size="md" animated />
        <div>
          <h2 className="text-[18px] font-bold leading-tight text-ink">Friday</h2>
          <p className="text-[13px] font-semibold text-ink-3">Beside you for this mission</p>
        </div>
      </div>

      {cardNote && (
        <div className="border-b border-[color:var(--line)] px-5 py-4">
          <p className="rounded-[16px] border border-[color:var(--hindi-border)] bg-surface px-4 py-3 text-[14px] font-semibold leading-snug text-ink">
            <span className="sr-only">Friday says: </span>
            {cardNote}
          </p>
        </div>
      )}

      <div aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
        {entries.map((e) => (e.who === 'dev' ? <DevBubble key={e.id} text={e.text} /> : <FridayLines key={e.id} lines={e.lines} />))}
        {busy && <Typing />}
        <div ref={end} />
      </div>

      <div className="flex flex-col gap-2.5 border-t border-[color:var(--line)] px-5 py-4">
        <button
          type="button"
          disabled={busy}
          onClick={() => void ask()}
          className="min-h-[44px] cursor-pointer rounded-full border border-[color:var(--line-strong)] bg-surface px-4 text-[14px] font-bold text-ink disabled:opacity-50"
        >
          Explain this card
        </button>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const text = draft.trim();
            if (!text) return;
            setDraft('');
            void ask(text);
          }}
        >
          <label htmlFor="panel-input" className="sr-only">Message to Friday</label>
          <input
            id="panel-input"
            value={draft}
            maxLength={600}
            autoComplete="off"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // Esc leaves the chat box, not the mission.
              if (e.key === 'Escape') {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            placeholder="Ask about this card…"
            className="h-12 min-w-0 flex-1 rounded-[14px] border border-[color:var(--line-strong)] bg-surface px-3.5 text-[15px] text-ink"
          />
          <button
            type="submit"
            disabled={busy || !draft.trim()}
            aria-label="Send"
            className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-[14px] bg-primary text-on-primary shadow-[0_4px_0_var(--primary-shadow)] disabled:opacity-60"
          >
            <SendHorizontal className="h-5 w-5" aria-hidden="true" />
          </button>
        </form>
      </div>
    </aside>
  );
}
