'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, X } from 'lucide-react';
import { ArticleTag } from '@/components/ui/ArticleTag';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { PressButton } from '@/components/ui/PressButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useAppState } from '@/components/app/AppStateProvider';
import { playSoftNudge, playSuccessChime, playTapClick } from '@/utils/sounds';
import {
  needsQuiz,
  PLACEMENT_LEVELS,
  type PlacementCheck as CheckData,
  type PlacementOutcome,
} from '@/lib/placement-shared';

/*
 * The level check (about 5 min). Part 1: "Do you know this word?" Yes/No,
 * with a quick "pick the meaning" check on about 1 in 5 Yes taps.
 * Part 2: 8 short grammar questions. Then a result screen with Friday.
 * Nothing is saved until the end, so leaving halfway changes nothing.
 */

type Phase = 'loading' | 'intro' | 'words' | 'quiz' | 'grammar' | 'saving' | 'result' | 'error';

interface WordAns {
  itemId: number;
  known: boolean;
  quizChoice?: string;
}

function OptionButton({
  label,
  state,
  disabled,
  onClick,
}: {
  label: string;
  state: 'idle' | 'right' | 'wrong';
  disabled: boolean;
  onClick: () => void;
}) {
  const cls =
    state === 'right'
      ? 'border-[color:var(--success-border)] bg-[color:var(--success-bg)] text-das'
      : state === 'wrong'
        ? 'border-[rgba(255,155,155,0.4)] bg-[rgba(255,155,155,0.12)] text-danger'
        : 'border-[color:var(--line)] bg-surface text-ink shadow-[0_4px_0_var(--shadow-deep)]';
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-[18px] border px-4 py-3 text-left text-[16px] font-bold transition-transform active:translate-y-[3px] disabled:cursor-default ${cls}`}
    >
      <span>{label}</span>
      {state === 'right' && <Check className="h-5 w-5 shrink-0" aria-label="Correct answer" />}
      {state === 'wrong' && <X className="h-5 w-5 shrink-0" aria-label="Your answer, wrong" />}
    </button>
  );
}

export function PlacementCheck() {
  const router = useRouter();
  const { refreshStats } = useAppState();
  const [phase, setPhase] = useState<Phase>('loading');
  const [check, setCheck] = useState<CheckData | null>(null);
  const [isRedo, setIsRedo] = useState(false);
  const [wi, setWi] = useState(0); // word index
  const [gi, setGi] = useState(0); // grammar index
  const [yesCount, setYesCount] = useState(0);
  const [words, setWords] = useState<WordAns[]>([]);
  const [grammar, setGrammar] = useState<{ id: string; choiceIndex: number }[]>([]);
  const [picked, setPicked] = useState<number | null>(null); // chosen option on quiz / grammar
  const [result, setResult] = useState<PlacementOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setPhase('loading');
    try {
      const res = await fetch('/api/placement', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load the level check');
      setCheck(data.check as CheckData);
      setIsRedo(data.state === 'done');
      setPhase('intro');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the level check');
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const skip = async () => {
    await fetch('/api/placement', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'skip' }) });
    await refreshStats();
    router.push('/');
  };

  const submit = async (finalGrammar: { id: string; choiceIndex: number }[]) => {
    setPhase('saving');
    try {
      const res = await fetch('/api/placement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit', words, grammar: finalGrammar }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save the level check');
      setResult(data.result as PlacementOutcome);
      setPhase('result');
      void refreshStats();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the level check');
      setPhase('error');
    }
  };

  const nextWord = (ans: WordAns) => {
    setWords((w) => [...w, ans]);
    setPicked(null);
    if (!check) return;
    if (wi + 1 < check.words.length) {
      setWi(wi + 1);
      setPhase('words');
    } else {
      setPhase('grammar');
    }
  };

  const onKnow = (known: boolean) => {
    playTapClick();
    if (!check) return;
    if (known) {
      const n = yesCount + 1;
      setYesCount(n);
      if (needsQuiz(n)) {
        setPhase('quiz');
        return;
      }
    }
    nextWord({ itemId: check.words[wi].itemId, known });
  };

  const onQuiz = (i: number) => {
    if (!check || picked !== null) return;
    setPicked(i);
    const w = check.words[wi];
    if (i === w.correctIndex) playSuccessChime();
    else playSoftNudge();
    // Short pause to show right/wrong, then on to the next word. The server re-checks the answer.
    window.setTimeout(() => nextWord({ itemId: w.itemId, known: true, quizChoice: w.options[i] }), 1100);
  };

  const onGrammar = (i: number) => {
    if (!check || picked !== null) return;
    setPicked(i);
    const q = check.grammar[gi];
    if (i === q.correctIndex) playSuccessChime();
    else playSoftNudge();
  };

  const nextGrammar = () => {
    if (!check || picked === null) return;
    const q = check.grammar[gi];
    const all = [...grammar, { id: q.id, choiceIndex: picked }];
    setGrammar(all);
    setPicked(null);
    if (gi + 1 < check.grammar.length) setGi(gi + 1);
    else void submit(all);
  };

  /* ---------- Screens ---------- */

  if (phase === 'loading' || phase === 'saving') {
    return (
      <div className="flex dr-screen flex-col items-center justify-center gap-4" role="status">
        <FridayOrb size="lg" animated label={phase === 'saving' ? 'Working out your level' : 'Loading the level check'} />
        {phase === 'saving' && <p className="text-[15px] font-bold text-ink-2">Working out your level…</p>}
      </div>
    );
  }

  if (phase === 'error' || !check) {
    return (
      <div className="flex dr-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <FridayOrb size="lg" />
        <p className="text-[16px] font-semibold text-ink">{error ?? 'Something went wrong.'}</p>
        <PressButton onClick={() => void load()}>Try again</PressButton>
        <PressButton href="/" variant="secondary">
          Back to Today
        </PressButton>
      </div>
    );
  }

  if (phase === 'intro') {
    return (
      <div className="flex dr-screen flex-col gap-6 px-5 pt-14 pb-[calc(2.5rem+var(--safe-bottom))]">
        <div className="flex items-end gap-3.5">
          <FridayOrb size="lg" />
          <p className="rounded-[20px_20px_20px_6px] border border-[color:var(--line)] bg-surface px-3.5 py-3 text-[15px] font-semibold leading-snug text-ink">
            <span className="sr-only">Friday says: </span>
            {isRedo
              ? 'Round two! Let\'s see how much you have grown.'
              : 'You did A2.1 before, so let\'s not waste your time on "Hallo". Five minutes, then I know where to start.'}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-[12px] font-extrabold tracking-[0.08em] text-ink-3">QUICK LEVEL CHECK · ABOUT 5 MIN</p>
          <h1 className="text-[30px] font-bold leading-tight text-ink">Find your level</h1>
        </div>
        <ul className="flex flex-col gap-2.5 text-[15px] text-ink-2">
          <li className="rounded-[16px] bg-inner p-3.5">
            <b className="text-ink">{check.words.length} words:</b> tap Yes if you know what it means, No if not. Be honest.
            Now and then I&apos;ll ask you to prove it.
          </li>
          <li className="rounded-[16px] bg-inner p-3.5">
            <b className="text-ink">{check.grammar.length} grammar questions</b> from A1 to B1. Guessing is fine.
          </li>
          <li className="rounded-[16px] bg-inner p-3.5">
            Words you clearly know become <b className="text-ink">reviews</b> instead of new words. You can change your level any
            time in <b className="text-ink">Me</b>.
          </li>
        </ul>
        <div className="mt-auto flex flex-col gap-3">
          <PressButton size="lg" fullWidth onClick={() => setPhase('words')}>
            Start the check
          </PressButton>
          {isRedo ? (
            <PressButton href="/me" variant="secondary" fullWidth>
              Back
            </PressButton>
          ) : (
            <PressButton variant="secondary" fullWidth onClick={() => void skip()}>
              Skip for now
            </PressButton>
          )}
        </div>
      </div>
    );
  }

  if (phase === 'result' && result) {
    const moved = result.fastTracked.sampled + result.fastTracked.bulk;
    return (
      <div className="flex dr-screen flex-col gap-6 px-5 pt-12 pb-[calc(2.5rem+var(--safe-bottom))]">
        <div className="flex flex-col items-center gap-3 text-center">
          <FridayOrb size="lg" animated className="scale-110" />
          <p className="text-[12px] font-extrabold tracking-[0.08em] text-ink-3">YOUR LEVEL</p>
          <p className="font-display text-[56px] font-bold leading-none text-primary">{result.level}</p>
          <p className="max-w-[340px] text-[16px] font-semibold leading-snug text-ink">
            <span className="sr-only">Friday says: </span>
            {result.fridayLine}
          </p>
        </div>

        <div className="flex flex-col gap-3 rounded-[28px] border border-[color:var(--line)] bg-surface p-5 shadow-[0_6px_0_var(--shadow-deep)]">
          <h2 className="text-[16px] font-semibold text-ink">Words you know, by level</h2>
          {PLACEMENT_LEVELS.filter((L) => result.perLevel[L].asked !== false).map((L) => {
            const v = Math.round(result.perLevel[L].vocab * 100);
            return (
              <div key={L} className="flex items-center gap-3">
                <span className="w-11 shrink-0 text-[14px] font-extrabold text-ink-2">{L}</span>
                <ProgressBar value={v} label={`${L}: ${v}% of words known`} tone={result.perLevel[L].solid ? 'success' : 'primary'} size="sm" />
                <span className="w-10 shrink-0 text-right text-[13px] font-bold tabular-nums text-ink-3">{v}%</span>
              </div>
            );
          })}
          {result.weakTopics.length > 0 && (
            <p className="text-[14px] text-ink-2">
              <b className="text-ink">To practise:</b> {result.weakTopics.join(', ')}. Grammar bites will start there.
            </p>
          )}
          {moved > 0 && (
            <p className="text-[14px] text-ink-2">
              <b className="text-ink">{moved} words</b> you know moved to reviews. They come back a few at a time over the next weeks.
            </p>
          )}
          {result.quiz.asked > 0 && (
            <p className="text-[13px] text-ink-3">
              Meaning checks: {result.quiz.correct} of {result.quiz.asked} right.
            </p>
          )}
        </div>

        <div className="mt-auto flex flex-col gap-3">
          <PressButton href="/mission" size="lg" fullWidth>
            Start today&apos;s mission
          </PressButton>
          <PressButton href="/" variant="secondary" fullWidth>
            Back to Today
          </PressButton>
        </div>
      </div>
    );
  }

  /* ---------- Question screens ---------- */
  const total = check.words.length + check.grammar.length;
  const done = phase === 'grammar' ? check.words.length + gi : wi;
  const word = check.words[wi];
  const q = check.grammar[gi];

  return (
    <div className="relative flex dr-screen flex-col gap-4 px-5 pt-6 pb-[calc(2rem+var(--safe-bottom))]">
      <div className="relative flex items-center gap-3">
        <Link
          href="/"
          aria-label="Leave the level check (nothing is saved)"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-surface text-ink-3 hover:text-ink"
        >
          <X className="h-5 w-5" strokeWidth={2.6} aria-hidden="true" />
        </Link>
        <ProgressBar value={(done / total) * 100} label={`Level check, ${done} of ${total}`} tone="cyan" />
        <span className="w-[56px] shrink-0 text-right text-[14px] font-extrabold text-cyan">
          {done}/{total}
        </span>
      </div>

      <p className="text-[12px] font-extrabold tracking-[0.08em] text-ink-3">
        {phase === 'grammar' ? 'PART 2 · GRAMMAR' : phase === 'quiz' ? 'QUICK CHECK' : 'PART 1 · WORDS'}
      </p>

      {(phase === 'words' || phase === 'quiz') && word && (
        <div className="flex flex-col gap-4" key={`w-${wi}-${phase}`}>
          <div className="flex flex-col items-center gap-3 rounded-[28px] border border-[color:var(--line)] bg-surface px-[22px] py-8 text-center shadow-[0_6px_0_var(--shadow-deep)]">
            {word.article && <ArticleTag article={word.article} />}
            <h2 lang="de" className="break-words font-display text-[38px] font-bold leading-[1.05] text-ink">
              {word.german}
            </h2>
            <p className="text-[14px] font-semibold text-ink-3">
              {phase === 'quiz' ? 'Prove it: what does it mean?' : 'Do you know what this means?'}
            </p>
          </div>

          {phase === 'words' ? (
            <div className="grid grid-cols-2 gap-3">
              <PressButton variant="secondary" size="lg" fullWidth onClick={() => onKnow(false)}>
                No
              </PressButton>
              <PressButton size="lg" fullWidth onClick={() => onKnow(true)}>
                Yes, I know it
              </PressButton>
            </div>
          ) : (
            <div role="group" aria-label="Pick the meaning" className="flex flex-col gap-2.5">
              {word.options.map((opt, i) => (
                <OptionButton
                  key={`${i}-${opt}`}
                  label={opt}
                  state={picked === null ? 'idle' : i === word.correctIndex ? 'right' : i === picked ? 'wrong' : 'idle'}
                  disabled={picked !== null}
                  onClick={() => onQuiz(i)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {phase === 'grammar' && q && (
        <div className="flex flex-col gap-4" key={`g-${gi}`}>
          <div className="flex flex-col gap-2 rounded-[28px] border border-[color:var(--line)] bg-surface px-[22px] py-6 shadow-[0_6px_0_var(--shadow-deep)]">
            <p lang="de" className="font-display text-[24px] font-semibold leading-snug text-ink">
              {q.promptDe}
            </p>
            <p className="text-[14px] text-ink-3">{q.promptEn}</p>
          </div>
          <div role="group" aria-label="Answers" className="flex flex-col gap-2.5">
            {q.options.map((opt, i) => (
              <OptionButton
                key={`${gi}-${i}`}
                label={opt}
                state={picked === null ? 'idle' : i === q.correctIndex ? 'right' : i === picked ? 'wrong' : 'idle'}
                disabled={picked !== null}
                onClick={() => onGrammar(i)}
              />
            ))}
          </div>
          {picked !== null && (
            <div aria-live="polite" className="flex flex-col gap-3">
              <p className={`text-[15px] font-extrabold ${picked === q.correctIndex ? 'text-das' : 'text-danger'}`}>
                {picked === q.correctIndex ? 'Richtig!' : 'Not quite.'}
                <span className="mt-1 block text-[14px] font-semibold text-ink-2">{q.explanationEn}</span>
              </p>
              <PressButton size="lg" fullWidth onClick={nextGrammar}>
                {gi + 1 < check.grammar.length ? 'Next' : 'See my level'}
              </PressButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
