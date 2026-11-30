'use client';

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { ArticleTag } from '@/components/ui/ArticleTag';
import { LessonView } from '@/components/grammar/LessonView';
import { PressButton } from '@/components/ui/PressButton';
import { AudioButton } from '@/components/ui/AudioButton';
import { Key } from '@/components/ui/Shortcuts';
import { WordExtras } from '@/components/words/WordExtras';
import { useShortcuts } from '@/lib/ui/useShortcuts';
import type { ClientMission, StepResult } from '@/lib/mission/types';
import type { Rating } from '@/lib/sm2-preview';

type ClientStep = ClientMission['steps'][number];

export { AudioButton };

/* ---------- Small shared bits ---------- */

function StepCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex flex-col gap-4 rounded-[28px] border border-[color:var(--line)] bg-surface px-[22px] py-6 shadow-[0_6px_0_var(--shadow-deep)]">
      {children}
    </div>
  );
}

function Divider() {
  return <div className="h-px bg-[color:var(--line)]" aria-hidden="true" />;
}

/** Highlights the word inside its example sentence (accent-insensitive prefix match). */
function HighlightedExample({ sentence, word }: { sentence: string; word: string }) {
  const stem = word.toLowerCase().slice(0, Math.max(3, word.length - 2));
  const parts = sentence.split(/(\s+)/);
  return (
    <>
      {parts.map((p, i) =>
        p.toLowerCase().replace(/[^a-zäöüß]/g, '').includes(stem) ? (
          <b key={i} className="text-primary">
            {p}
          </b>
        ) : (
          <span key={i}>{p}</span>
        )
      )}
    </>
  );
}

/* ---------- Word card (reviews + new words) ---------- */

const RATING_STYLE: Record<Exclude<Rating, 'know'>, { label: string; cls: string; sub: string }> = {
  again: { label: 'Again', cls: 'bg-[#3A1E2E] text-die shadow-[0_4px_0_#22101A]', sub: 'text-[#C9A0B4]' },
  hard: { label: 'Hard', cls: 'bg-surface text-ink shadow-[0_4px_0_var(--shadow-deep)]', sub: 'text-ink-3' },
  good: { label: 'Good', cls: 'bg-primary text-on-primary shadow-[0_4px_0_var(--primary-shadow)]', sub: 'text-on-primary-muted' },
  easy: { label: 'Easy', cls: 'bg-surface text-cyan shadow-[0_4px_0_var(--shadow-deep)]', sub: 'text-ink-3' },
};

export function WordStep({
  step,
  busy,
  onRate,
  onReveal,
  keys = true,
}: {
  step: Extract<ClientStep, { kind: 'review' | 'new' }>;
  busy: boolean;
  onRate: (r: Rating) => void;
  onReveal?: () => void;
  /** false while something else is in front (keyboard shortcuts off). */
  keys?: boolean;
}) {
  const [revealed, setRevealed] = useState(false);
  const w = step.word;
  const fullGerman = `${w.article ? `${w.article} ` : ''}${w.german}`;

  const reveal = () => {
    setRevealed(true);
    onReveal?.();
  };
  const rate = (r: Rating) => !busy && onRate(r);
  useShortcuts(
    revealed
      ? { '1': () => rate('again'), '2': () => rate('hard'), '3': () => rate('good'), '4': () => rate('easy') }
      : { space: reveal, ...(step.kind === 'new' && step.canFastTrack ? { k: () => rate('know') } : {}) },
    keys
  );

  return (
    <div className="flex flex-col gap-4">
      {w.fix ? (
        <StepCard>
          <p className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-streak">Say it in German</p>
          <h2 className="font-display text-[24px] font-semibold leading-snug text-ink">{w.english}</h2>
          {revealed ? (
            <>
              <Divider />
              <div className="flex items-start justify-between gap-3">
                <p lang="de" className="text-[22px] font-extrabold leading-snug text-das">{w.german}</p>
                <AudioButton text={w.german} label="Play the correct sentence" />
              </div>
              {w.fix.wrong && (
                <p className="text-[14px] text-ink-3">
                  You wrote: <s lang="de">{w.fix.wrong}</s>
                </p>
              )}
              {w.fix.note && <p className="text-[14px] text-ink-2">{w.fix.note}</p>}
              <WordExtras itemId={w.itemId} leech={w.leech} hook={step.hook} mySentence={step.mySentence} />
            </>
          ) : (
            <p className="text-[14px] font-semibold text-ink-3">Friday corrected this one. Say it first, then show.</p>
          )}
        </StepCard>
      ) : (
      <StepCard>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-2">
            {w.article && <ArticleTag article={w.article} className="self-start" />}
            <h2 lang="de" className="break-words font-display text-[36px] font-bold leading-[1.05] text-ink">
              {w.german}
            </h2>
            {revealed && w.plural && <span className="text-[14px] text-ink-3">{w.plural}</span>}
          </div>
          <AudioButton text={fullGerman} label={`Play pronunciation of ${fullGerman}`} />
        </div>

        {revealed ? (
          <>
            <Divider />
            <div className="flex flex-col gap-1">
              <p className="text-[18px] font-extrabold text-ink">{w.english}</p>
              {w.hindi && (
                <p lang="hi" className="text-[15px] text-ink-2">
                  {w.hindi}
                </p>
              )}
            </div>
            {w.exampleDe && (
              <div className="flex flex-col gap-1 rounded-[16px] bg-inner p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <p lang="de" className="text-[15px] text-ink">
                    <HighlightedExample sentence={w.exampleDe} word={w.german} />
                  </p>
                  <AudioButton text={w.exampleDe} label="Play example sentence" size={36} />
                </div>
                {w.exampleEn && <p className="text-[13px] text-ink-3">{w.exampleEn}</p>}
              </div>
            )}
            {w.chNote && (
              <div className="flex items-start gap-2 text-[13px] text-ink-2">
                <span className="shrink-0 rounded-[6px] bg-ch px-[7px] py-[2px] text-[11px] font-extrabold text-white">CH</span>
                <span>{w.chNote}</span>
              </div>
            )}
            <WordExtras itemId={w.itemId} leech={w.leech} hook={step.hook} mySentence={step.mySentence} />
          </>
        ) : (
          <p className="text-[14px] font-semibold text-ink-3">
            {step.kind === 'new'
              ? 'New word. Guess first, then show.'
              : step.learn
                ? 'You saw this a few cards ago. Still there?'
                : 'Do you remember what it means?'}
          </p>
        )}
      </StepCard>
      )}

      {!revealed ? (
        <div className="flex flex-col gap-2.5">
          <PressButton size="lg" fullWidth onClick={reveal}>
            Show
            <Key>Space</Key>
          </PressButton>
          {step.kind === 'new' && step.canFastTrack && (
            <PressButton variant="secondary" fullWidth disabled={busy} onClick={() => onRate('know')}>
              <Check className="h-5 w-5 text-das" aria-hidden="true" />I know this
              <span className="text-[12px] font-semibold text-ink-3">· check in 7 days</span>
              <Key>K</Key>
            </PressButton>
          )}
        </div>
      ) : (
        <div role="group" aria-label="How well did you know it?" className="grid grid-cols-4 gap-2">
          {(Object.keys(RATING_STYLE) as (keyof typeof RATING_STYLE)[]).map((r, i) => (
            <button
              key={r}
              type="button"
              disabled={busy}
              onClick={() => onRate(r)}
              aria-label={`${RATING_STYLE[r].label}, ${
                step.intervals?.[r] === 'this session' || step.intervals?.[r] === 'tomorrow'
                  ? `comes back ${step.intervals?.[r]}`
                  : `next review in ${step.intervals?.[r] ?? ''}`
              }`}
              className={`flex h-[62px] cursor-pointer flex-col items-center justify-center rounded-[18px] text-[14px] font-extrabold transition-transform active:translate-y-[4px] active:shadow-none disabled:opacity-60 ${RATING_STYLE[r].cls}`}
            >
              <span className="flex items-center gap-1.5">
                {RATING_STYLE[r].label}
                <Key>{i + 1}</Key>
              </span>
              <span className={`text-[11px] font-semibold ${RATING_STYLE[r].sub}`}>{step.intervals?.[r]}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------- Today's grammar lesson ---------- */

export function LessonStep({
  step,
  busy,
  onDone,
  keys = true,
}: {
  step: Extract<ClientStep, { kind: 'lesson' }>;
  busy: boolean;
  onDone: () => void;
  keys?: boolean;
}) {
  useShortcuts({ enter: () => !busy && onDone() }, keys);
  return (
    <div className="flex flex-col gap-4">
      <StepCard>
        <h2 className="font-display text-[26px] font-bold leading-tight text-ink desk:text-[30px]">{step.title}</h2>
        <LessonView lesson={step.lesson} />
      </StepCard>
      <PressButton size="lg" fullWidth disabled={busy} onClick={onDone} className="desk:mx-auto desk:max-w-[640px]">
        Got it, test me
        <Key>Enter</Key>
      </PressButton>
    </div>
  );
}

/* ---------- Grammar explanation (missions from before step 7) ---------- */

export function GrammarIntroStep({
  step,
  busy,
  onDone,
}: {
  step: Extract<ClientStep, { kind: 'grammar-intro' }>;
  busy: boolean;
  onDone: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <StepCard>
        <h2 className="font-display text-[24px] font-bold leading-tight text-ink">{step.title}</h2>
        <p className="text-[15px] leading-relaxed text-ink">{step.rule}</p>
        {step.hindiBridge && (
          <p lang="hi" className="rounded-[16px] border border-[color:var(--hindi-border)] bg-[color:var(--hindi-bg)] p-3.5 text-[14px] leading-relaxed text-[color:var(--hindi-body)]">
            {step.hindiBridge}
          </p>
        )}
        <div className="flex flex-col gap-2">
          {step.examples.map((e) => (
            <div key={e.de} className="flex items-start justify-between gap-2 rounded-[16px] bg-inner p-3.5">
              <div>
                <p lang="de" className="text-[15px] text-ink">{e.de}</p>
                <p className="text-[13px] text-ink-3">{e.en}</p>
              </div>
              <AudioButton text={e.de} label="Play example" size={36} />
            </div>
          ))}
        </div>
      </StepCard>
      <PressButton size="lg" fullWidth disabled={busy} onClick={onDone}>
        Got it, test me
      </PressButton>
    </div>
  );
}

/* ---------- Multiple choice: grammar drill + listening ---------- */

export function ChoiceStep({
  step,
  result,
  busy,
  onChoose,
  onContinue,
}: {
  step: Extract<ClientStep, { kind: 'grammar-drill' | 'listen' }>;
  result: StepResult | null;
  busy: boolean;
  onChoose: (index: number) => void;
  onContinue: () => void;
}) {
  const options = step.kind === 'grammar-drill' ? step.drill.options : step.options.map((o) => o.en);
  const correctIndex =
    step.kind === 'grammar-drill' ? step.drill.correctIndex : step.options.findIndex((o) => o.isCorrect);
  const chosen = result?.answer.kind === 'choice' ? result.answer.choiceIndex : null;
  const answered = chosen !== null;
  useShortcuts(answered ? { enter: onContinue } : {});

  return (
    <div className="flex flex-col gap-4">
      <StepCard>
        {step.kind === 'grammar-drill' ? (
          <>
            <p lang="de" className="font-display text-[24px] font-semibold leading-snug text-ink">
              {step.drill.promptDe}
            </p>
            <p className="text-[14px] text-ink-3">{step.drill.promptEn}</p>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 py-2 text-center">
            <AudioButton text={step.audioText} label="Play the sentence" size={76} />
            <p className="text-[15px] font-bold text-ink-2">Listen, then pick what it means.</p>
            {answered && (
              <p lang="de" className="text-[16px] font-semibold text-ink">
                “{step.audioText}”
              </p>
            )}
          </div>
        )}
      </StepCard>

      <div role="group" aria-label="Answers" className="flex flex-col gap-2.5">
        {options.map((opt, i) => {
          const isRight = answered && i === correctIndex;
          const isWrongPick = answered && i === chosen && i !== correctIndex;
          return (
            <button
              key={`${i}-${opt}`}
              type="button"
              disabled={answered || busy}
              onClick={() => onChoose(i)}
              className={`flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-[18px] border px-4 py-3 text-left text-[16px] font-bold transition-transform active:translate-y-[3px] disabled:cursor-default ${
                isRight
                  ? 'border-[color:var(--success-border)] bg-[color:var(--success-bg)] text-das'
                  : isWrongPick
                    ? 'border-[rgba(255,155,155,0.4)] bg-[rgba(255,155,155,0.12)] text-danger'
                    : 'border-[color:var(--line)] bg-surface text-ink shadow-[0_4px_0_var(--shadow-deep)]'
              }`}
            >
              <span>{opt}</span>
              {isRight && <Check className="h-5 w-5 shrink-0" aria-label="Correct answer" />}
              {isWrongPick && <X className="h-5 w-5 shrink-0" aria-label="Your answer, wrong" />}
            </button>
          );
        })}
      </div>

      {answered && (
        <div aria-live="polite" className="flex flex-col gap-3">
          <p className={`text-[15px] font-extrabold ${result?.correct ? 'text-das' : 'text-danger'}`}>
            {result?.correct ? 'Richtig! +10 XP' : 'Not quite.'}
            {step.kind === 'grammar-drill' && (
              <span className="mt-1 block text-[14px] font-semibold text-ink-2">{step.drill.explanationEn}</span>
            )}
          </p>
          <PressButton size="lg" fullWidth onClick={onContinue}>
            Continue
          </PressButton>
        </div>
      )}
    </div>
  );
}
