'use client';

import { useId, useState } from 'react';
import { ArticleTag } from '@/components/ui/ArticleTag';
import { AudioButton } from '@/components/ui/AudioButton';
import { PressButton } from '@/components/ui/PressButton';
import { CorrectedText } from '@/components/friday/ChatBits';
import { useShortcuts } from '@/lib/ui/useShortcuts';
import type { ClientMission, StepResult } from '@/lib/mission/types';

/* "Write your own sentence with <word>": Friday checks it, and it stays on the card. */

type Step = Extract<ClientMission['steps'][number], { kind: 'sentence' }>;

export function SentenceStep({
  step,
  result,
  busy,
  onSend,
  onContinue,
  keys = true,
}: {
  /** false while something else is in front (keyboard shortcuts off). */
  keys?: boolean;
  step: Step;
  result: StepResult | null;
  busy: boolean;
  onSend: (answer: { text?: string; skip?: boolean }) => void;
  onContinue: () => void;
}) {
  const [text, setText] = useState(result?.answer.kind === 'sentence' ? (result.answer.text ?? '') : '');
  const id = useId();
  const w = step.word;
  const full = `${w.article ? `${w.article} ` : ''}${w.german}`;
  const feedback = result?.sentence ?? null;
  const answered = Boolean(result);
  const send = () => {
    if (!busy && !answered && text.trim()) onSend({ text: text.trim() });
  };
  useShortcuts(answered ? { enter: onContinue } : {}, keys);

  return (
    <div className="flex flex-col gap-4">
      <div className="relative flex flex-col gap-3 rounded-[28px] border border-[color:var(--line)] bg-surface px-[22px] py-6 shadow-[0_6px_0_var(--shadow-deep)]">
        <p className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-streak">
          Write your own sentence with
        </p>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-2">
            {w.article && <ArticleTag article={w.article} className="self-start" />}
            <h2 lang="de" className="break-words font-display text-[32px] font-bold leading-tight text-ink">{w.german}</h2>
            <p className="text-[16px] font-bold text-ink-2">{w.english}</p>
          </div>
          <AudioButton text={full} label={`Play pronunciation of ${full}`} />
        </div>
        <p className="text-[14px] font-semibold text-ink-3">
          {step.why === 'hard' ? 'This one keeps slipping. A sentence about your own life will hold it.' : 'One short sentence about your own day.'}
        </p>
      </div>

      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <label htmlFor={id} className="sr-only">Your German sentence</label>
        <textarea
          id={id}
          lang="de"
          rows={3}
          maxLength={300}
          value={text}
          readOnly={answered}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends; Shift+Enter makes a new line.
            if (e.key === 'Enter' && !e.shiftKey && !answered) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Ich …"
          autoComplete="off"
          spellCheck={false}
          className="w-full resize-none rounded-[16px] border border-[color:var(--line-strong)] bg-inner p-4 text-[18px] font-semibold leading-snug text-ink"
        />
        {!answered && (
          <div className="grid grid-cols-[1fr_auto] gap-2.5">
            <PressButton size="lg" fullWidth type="submit" disabled={busy || !text.trim()}>
              {busy ? 'Friday is reading…' : 'Check'}
            </PressButton>
            <PressButton size="lg" variant="secondary" disabled={busy} onClick={() => onSend({ skip: true })}>
              Not now
            </PressButton>
          </div>
        )}
      </form>

      {answered && (
        <div aria-live="polite" className="flex flex-col gap-3">
          {feedback && (
            <div className="flex flex-col gap-2 rounded-[22px] bg-surface p-4">
              <p className={`text-[16px] font-extrabold ${feedback.good ? 'text-das' : feedback.good === false ? 'text-streak' : 'text-ink-2'}`}>
                {feedback.good ? 'That sentence works.' : feedback.good === false ? 'Almost.' : 'Saved.'}
                {result?.xp ? ` +${result.xp} XP` : ''}
              </p>
              {feedback.corrected && text && feedback.corrected !== text.trim() && <CorrectedText before={text.trim()} after={feedback.corrected} />}
              <p className="text-[15px] font-bold leading-snug text-ink">{feedback.note}</p>
            </div>
          )}
          <PressButton size="lg" fullWidth onClick={onContinue}>
            Continue
          </PressButton>
        </div>
      )}
    </div>
  );
}
