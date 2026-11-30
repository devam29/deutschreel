'use client';

import { useId, useRef, useState } from 'react';
import { ArticleTag } from '@/components/ui/ArticleTag';
import { AudioButton } from '@/components/ui/AudioButton';
import { PressButton } from '@/components/ui/PressButton';
import { WordExtras } from '@/components/words/WordExtras';
import { useShortcuts } from '@/lib/ui/useShortcuts';
import type { Rating } from '@/lib/sm2-preview';
import type { ClientMission, WordCardData } from '@/lib/mission/types';

/*
 * A typed card: English → type the German (nouns with article, verbs in the infinitive).
 * The server checks it; then Dev sees the word and rates it.
 */

type Step = Extract<ClientMission['steps'][number], { kind: 'review' }>;
interface Check {
  correct: boolean;
  note: string;
  word: WordCardData;
}

const SPECIAL = ['ä', 'ö', 'ü', 'ß'];
const WHAT: Record<string, string> = { noun: 'Noun: type it with der, die or das', verb: 'Verb: type the infinitive' };

const rate = 'flex h-[62px] cursor-pointer flex-col items-center justify-center rounded-[18px] text-[14px] font-extrabold transition-transform active:translate-y-[4px] active:shadow-none disabled:opacity-60';

export function ProduceStep({
  step,
  missionId,
  stepIndex,
  busy,
  onReveal,
  onRate,
  keys = true,
}: {
  /** false while something else is in front (keyboard shortcuts off). */
  keys?: boolean;
  step: Step;
  missionId: number;
  stepIndex: number;
  busy: boolean;
  onReveal?: () => void;
  onRate: (r: Rating, answer: { typed: string; override?: boolean; expected: string }) => void;
}) {
  const [typed, setTyped] = useState('');
  const [check, setCheck] = useState<Check | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();
  const w = check?.word ?? step.word;
  const full = check ? `${w.article ? `${w.article} ` : ''}${w.german}` : '';

  const submit = async (text: string) => {
    if (checking || check) return;
    setChecking(true);
    setError(null);
    try {
      const res = await fetch('/api/mission/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ missionId, stepIndex, typed: text }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not check that');
      setCheck(d as Check);
      field.current?.blur();
      onReveal?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not check that');
    } finally {
      setChecking(false);
    }
  };

  const give = (r: Rating, override?: boolean) => {
    if (busy || !check) return;
    onRate(r, { typed: typed.trim(), expected: full, ...(override ? { override: true } : {}) });
  };

  const insert = (letter: string) => {
    const el = field.current;
    const at = el?.selectionStart ?? typed.length;
    setTyped(typed.slice(0, at) + letter + typed.slice(el?.selectionEnd ?? at));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + 1, at + 1);
    });
  };

  useShortcuts(
    check
      ? check.correct
        ? { enter: () => give('good'), '1': () => give('again'), '2': () => give('hard'), '3': () => give('good'), '4': () => give('easy') }
        : { enter: () => give('again'), '1': () => give('again') }
      : {},
    keys
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="relative flex flex-col gap-3 rounded-[28px] border border-[color:var(--line)] bg-surface px-[22px] py-6 shadow-[0_6px_0_var(--shadow-deep)]">
        <p className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-streak">Say it in German</p>
        <h2 className="font-display text-[28px] font-semibold leading-snug text-ink">{step.word.english}</h2>
        <p className="text-[14px] font-semibold text-ink-3">{WHAT[step.word.pos ?? ''] ?? 'Type the German word'}</p>
        {step.word.hindi && (
          <p lang="hi" className="text-[15px] text-ink-2">{step.word.hindi}</p>
        )}
        {step.word.exampleEn && <p className="rounded-[14px] bg-inner px-3.5 py-2.5 text-[14px] text-ink-2">“{step.word.exampleEn}”</p>}
      </div>

      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (typed.trim()) void submit(typed.trim());
        }}
      >
        <label htmlFor={id} className="sr-only">Your German answer</label>
        <input
          id={id}
          ref={field}
          lang="de"
          autoFocus
          value={typed}
          readOnly={Boolean(check)}
          maxLength={120}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Auf Deutsch…"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          className={`h-14 w-full rounded-[16px] border bg-inner px-4 text-[20px] font-bold text-ink ${
            !check ? 'border-[color:var(--line-strong)]' : check.correct ? 'border-[color:var(--success-border)]' : 'border-[rgba(255,155,155,0.5)]'
          }`}
        />
        {!check && (
          <>
            <div role="group" aria-label="German letters" className="flex gap-2">
              {SPECIAL.map((l) => (
                <button key={l} type="button" lang="de" onClick={() => insert(l)} className="min-h-[44px] min-w-[48px] cursor-pointer rounded-[14px] border border-[color:var(--line-strong)] bg-surface text-[16px] font-bold text-ink">
                  {l}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-2.5">
              <PressButton size="lg" fullWidth type="submit" disabled={checking || !typed.trim()}>
                Check
              </PressButton>
              <PressButton size="lg" variant="secondary" disabled={checking} onClick={() => void submit('')}>
                Show me
              </PressButton>
            </div>
          </>
        )}
      </form>
      {error && (
        <p role="alert" className="rounded-[14px] bg-[rgba(255,155,155,0.12)] p-3 text-[14px] font-bold text-danger">{error}</p>
      )}

      {check && (
        <div aria-live="polite" className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 rounded-[22px] bg-surface p-4">
            <p className={`text-[16px] font-extrabold ${check.correct ? 'text-das' : 'text-danger'}`}>{check.correct ? 'Richtig!' : 'Not quite.'}</p>
            {check.note && <p className="text-[14px] font-bold text-ink">{check.note}</p>}
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                {w.article && <ArticleTag article={w.article} className="self-start" />}
                <p lang="de" className="break-words font-display text-[30px] font-bold leading-tight text-ink">{w.german}</p>
                {w.plural && <span className="text-[14px] text-ink-3">{w.plural}</span>}
              </div>
              <AudioButton text={full} label={`Play pronunciation of ${full}`} />
            </div>
            {w.exampleDe && <p lang="de" className="rounded-[14px] bg-inner p-3 text-[15px] text-ink">{w.exampleDe}</p>}
            {w.chNote && (
              <div className="flex items-start gap-2 text-[13px] text-ink-2">
                <span className="shrink-0 rounded-[6px] bg-ch px-[7px] py-[2px] text-[11px] font-extrabold text-white">CH</span>
                <span>{w.chNote}</span>
              </div>
            )}
            <WordExtras itemId={w.itemId} leech={step.word.leech} hook={step.hook} mySentence={step.mySentence} />
          </div>

          {check.correct ? (
            <div role="group" aria-label="How hard was it?" className="grid grid-cols-3 gap-2">
              {(['hard', 'good', 'easy'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={busy}
                  onClick={() => give(r)}
                  className={`${rate} ${r === 'good' ? 'bg-primary text-on-primary shadow-[0_4px_0_var(--primary-shadow)]' : 'bg-surface text-ink shadow-[0_4px_0_var(--shadow-deep)]'}`}
                >
                  {r === 'hard' ? 'Hard' : r === 'good' ? 'Good' : 'Easy'}
                  <span className={`text-[11px] font-semibold ${r === 'good' ? 'text-on-primary-muted' : 'text-ink-3'}`}>{step.intervals?.[r]}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <PressButton size="lg" fullWidth disabled={busy} onClick={() => give('again')}>
                Continue, I&apos;ll see it again
              </PressButton>
              {typed.trim() && (
                <PressButton variant="secondary" fullWidth disabled={busy} onClick={() => give('hard', true)}>
                  My answer was right too
                </PressButton>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
