'use client';

import { useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, X } from 'lucide-react';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { PressButton } from '@/components/ui/PressButton';
import { AudioButton } from '@/components/ui/AudioButton';
import { Key } from '@/components/ui/Shortcuts';
import { useShortcuts } from '@/lib/ui/useShortcuts';
import { DRILL_TYPE_LABEL, type ClientDrill, type DrillFeedback, type DrillResponse } from '@/lib/grammar/types';

/*
 * One grammar drill, all six kinds. The phone doesn't know the answer: it sends what
 * Dev did and shows the server's feedback. Used in the mission and in practice.
 * Give it key={drill.id} (or the step number) so every drill starts empty.
 */

const SPECIAL = ['ä', 'ö', 'ü', 'ß'];

const card =
  'flex flex-col gap-3 rounded-[28px] border border-[color:var(--line)] bg-surface px-[22px] py-6 shadow-[0_6px_0_var(--shadow-deep)] desk:px-8 desk:py-8';
const optionBase =
  'flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-[18px] border px-4 py-3 text-left text-[16px] font-bold transition-transform active:translate-y-[3px] disabled:cursor-default desk:min-h-[64px] desk:text-[19px]';
const plain = 'border-[color:var(--line)] bg-surface text-ink shadow-[0_4px_0_var(--shadow-deep)]';
const rightStyle = 'border-[color:var(--success-border)] bg-[color:var(--success-bg)] text-das';
const wrongStyle = 'border-[rgba(255,155,155,0.4)] bg-[rgba(255,155,155,0.12)] text-danger';
const tile =
  'min-h-[44px] cursor-pointer rounded-[14px] border border-[color:var(--line-strong)] px-3.5 py-2 text-[16px] font-bold text-ink disabled:cursor-default desk:min-h-[52px] desk:text-[19px]';

export interface DrillCardProps {
  drill: ClientDrill;
  /** Set once the server has checked the answer. */
  feedback: DrillFeedback | null;
  /** What was sent (to show the chosen option again after a reload). */
  given: DrillResponse | null;
  busy: boolean;
  onSubmit: (response: DrillResponse) => void;
  onContinue: () => void;
  /** Where "Why?" goes (Friday's explanation of this answer). */
  whyHref: string | null;
  continueLabel?: string;
  rightLabel?: string;
  /** false while something else is in front (keyboard shortcuts off). */
  keys?: boolean;
}

export function DrillCard({
  drill,
  feedback,
  given,
  busy,
  onSubmit,
  onContinue,
  whyHref,
  continueLabel = 'Continue',
  rightLabel = 'Richtig!',
  keys = true,
}: DrillCardProps) {
  const answered = feedback !== null;
  // "find the mistake": start from the faulty sentence, so only the mistake needs fixing
  const [text, setText] = useState(given?.text ?? (drill.type === 'fix' ? drill.prompt : ''));
  const [picked, setPicked] = useState<number[]>([]); // order drills: tile numbers in order
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const tiles = drill.tiles ?? [];
  const midSentence = drill.type === 'gap' && !drill.prompt.trimStart().startsWith('___');

  const insert = (letter: string) => {
    const el = field.current;
    const at = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? at;
    setText(text.slice(0, at) + letter + text.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + 1, at + 1);
    });
  };

  const sentence = picked.map((i) => tiles[i]).join(' ').replace(/ ([,.!?;:])/g, '$1');
  const ordered = drill.type === 'order' && tiles.length > 0 && picked.length === tiles.length;
  // Enter: check a built sentence, then continue. (In a text field the form handles Enter.)
  useShortcuts(
    answered
      ? { enter: () => !busy && onContinue() }
      : ordered
        ? { enter: () => !busy && onSubmit({ text: sentence }) }
        : {},
    keys
  );

  return (
    <div className="flex flex-col gap-4">
      <div className={card}>
        <p className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-streak">{DRILL_TYPE_LABEL[drill.type]}</p>
        {drill.type === 'translate' ? (
          <p className="font-display text-[24px] font-semibold leading-snug text-ink desk:text-[32px]">{drill.prompt}</p>
        ) : drill.type === 'order' ? (
          <p className="text-[17px] font-bold leading-snug text-ink desk:text-[24px]">{drill.english}</p>
        ) : (
          <>
            <p lang={drill.prompt.startsWith('Which') ? 'en' : 'de'} className="font-display text-[23px] font-semibold leading-snug text-ink desk:text-[32px]">
              {drill.prompt}
            </p>
            {drill.english && <p className="text-[14px] text-ink-3 desk:text-[17px]">{drill.english}</p>}
          </>
        )}
      </div>

      {drill.type === 'mc' && (
        <div role="group" aria-label="Answers" className="flex flex-col gap-2.5">
          {drill.options!.map((opt, i) => {
            const isRight = answered && opt === feedback.expected;
            const isWrongPick = answered && given?.choice === i && !isRight;
            return (
              <button
                key={opt}
                type="button"
                lang="de"
                disabled={answered || busy}
                onClick={() => onSubmit({ choice: i })}
                className={`${optionBase} ${isRight ? rightStyle : isWrongPick ? wrongStyle : plain}`}
              >
                <span>{opt}</span>
                {isRight && <Check className="h-5 w-5 shrink-0" aria-label="Correct answer" />}
                {isWrongPick && <X className="h-5 w-5 shrink-0" aria-label="Your answer, wrong" />}
              </button>
            );
          })}
        </div>
      )}

      {drill.type === 'order' && (
        <div className="flex flex-col gap-3">
          <div
            role="group"
            aria-label="Your sentence"
            className="flex min-h-[68px] flex-wrap content-start gap-2 rounded-[18px] border border-dashed border-[color:var(--line-strong)] bg-inner p-3"
          >
            {answered && picked.length === 0 && <p lang="de" className="text-[16px] font-bold text-ink">{given?.text}</p>}
            {picked.map((i) => (
              <button
                key={i}
                type="button"
                lang="de"
                disabled={answered || busy}
                aria-label={`Remove ${tiles[i]}`}
                onClick={() => setPicked(picked.filter((x) => x !== i))}
                className={`${tile} bg-surface`}
              >
                {tiles[i]}
              </button>
            ))}
          </div>
          {!answered && (
            <>
              <div role="group" aria-label="Words to use" className="flex flex-wrap gap-2">
                {tiles.map((t, i) =>
                  picked.includes(i) ? null : (
                    <button
                      key={i}
                      type="button"
                      lang="de"
                      disabled={busy}
                      onClick={() => setPicked([...picked, i])}
                      className={`${tile} bg-surface shadow-[0_4px_0_var(--shadow-deep)]`}
                    >
                      {t}
                    </button>
                  )
                )}
              </div>
              <PressButton size="lg" fullWidth disabled={busy || picked.length !== tiles.length} onClick={() => onSubmit({ text: sentence })}>
                Check
              </PressButton>
            </>
          )}
        </div>
      )}

      {drill.type !== 'mc' && drill.type !== 'order' && (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!answered && !busy && text.trim()) onSubmit({ text: text.trim() });
          }}
        >
          <label htmlFor={id} className="sr-only">
            Your answer in German
          </label>
          <input
            id={id}
            ref={field}
            lang="de"
            value={text}
            readOnly={answered}
            maxLength={400}
            onChange={(e) => setText(e.target.value)}
            placeholder={drill.type === 'gap' ? 'The missing word' : 'Auf Deutsch…'}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize={midSentence ? 'none' : 'sentences'}
            spellCheck={false}
            enterKeyHint="done"
            className={`h-14 w-full rounded-[16px] border bg-inner px-4 text-[18px] font-bold text-ink desk:h-16 desk:text-[22px] ${
              !answered ? 'border-[color:var(--line-strong)]' : feedback.correct ? 'border-[color:var(--success-border)]' : 'border-[rgba(255,155,155,0.5)]'
            }`}
          />
          {!answered && (
            <>
              <div role="group" aria-label="German letters" className="flex gap-2">
                {SPECIAL.map((l) => (
                  <button key={l} type="button" lang="de" onClick={() => insert(l)} className={`${tile} min-w-[48px] bg-surface`}>
                    {l}
                  </button>
                ))}
              </div>
              <PressButton size="lg" fullWidth type="submit" disabled={busy || !text.trim()}>
                {busy && drill.type === 'translate' ? 'Checking…' : 'Check'}
              </PressButton>
            </>
          )}
        </form>
      )}

      {answered && (
        <div aria-live="polite" className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 rounded-[20px] bg-inner p-4">
            <p
              className={`text-[16px] font-extrabold ${
                feedback.judgedBy === 'unjudged' ? 'text-streak' : feedback.correct ? 'text-das' : 'text-danger'
              }`}
            >
              {feedback.judgedBy === 'unjudged'
                ? 'Not checked.'
                : feedback.correct
                  ? feedback.judgedBy === 'friday'
                    ? `${rightLabel} Friday accepts it.`
                    : rightLabel
                  : 'Not quite.'}
            </p>
            {feedback.note && <p className="text-[14px] font-bold text-ink">{feedback.note}</p>}
            {!feedback.correct && (
              <div className="flex items-start justify-between gap-2">
                <p className="text-[15px] text-ink-2">
                  Correct:{' '}
                  <b lang="de" className="font-extrabold text-das">
                    {feedback.expected}
                  </b>
                </p>
                <AudioButton text={feedback.expected} label="Play the correct answer" size={44} />
              </div>
            )}
            <p className="text-[14px] text-ink-2">{feedback.explanation}</p>
          </div>
          {!feedback.correct && whyHref && (
            <Link
              href={whyHref}
              className="flex min-h-[52px] items-center justify-center gap-2.5 rounded-[18px] border border-[color:var(--hindi-border)] bg-surface text-[16px] font-extrabold text-ink shadow-[0_4px_0_var(--shadow-deep)] active:translate-y-[3px]"
            >
              <FridayOrb size="sm" />
              Why? Ask Friday
            </Link>
          )}
          <PressButton size="lg" fullWidth disabled={busy} onClick={onContinue}>
            {continueLabel}
            <Key>Enter</Key>
          </PressButton>
        </div>
      )}
    </div>
  );
}
