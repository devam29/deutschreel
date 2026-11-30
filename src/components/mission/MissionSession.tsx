'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { X } from 'lucide-react';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { PressButton } from '@/components/ui/PressButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { useAppState } from '@/components/app/AppStateProvider';
import { playSoftNudge, playSuccessChime, playTapClick } from '@/utils/sounds';
import type { ClientMission, StepAnswer } from '@/lib/mission/types';
import type { Rating } from '@/lib/sm2-preview';
import { ChoiceStep, GrammarIntroStep, LessonStep, WordStep } from './steps';
import { ProduceStep } from './ProduceStep';
import { SentenceStep } from './SentenceStep';
import { FridayPanel } from './FridayPanel';
import { ShortcutHelp } from '@/components/ui/Shortcuts';
import { sleepLine } from '@/lib/mission/sleep';
import { MissionComplete } from './MissionComplete';
import { TypeIt } from '@/components/friday/TypeIt';
import { useFridayComments } from '@/components/friday/useFridayComments';
import { DrillCard } from '@/components/grammar/DrillCard';
import type { DrillResponse } from '@/lib/grammar/types';

const KICKER: Record<string, string> = {
  review: 'REVIEW',
  new: 'NEW WORD',
  lesson: 'NEW GRAMMAR',
  exercise: 'GRAMMAR',
  sentence: 'YOUR SENTENCE',
  'grammar-intro': 'GRAMMAR BITE',
  'grammar-drill': 'GRAMMAR DRILL',
  listen: 'LISTENING',
};

/*
 * The mission session (mockup board "A+B · Session"): one card at a time.
 * Every answer is saved on the server right away, so closing the app
 * mid-mission loses nothing.
 */
export function MissionSession() {
  const { refreshStats } = useAppState();
  const router = useRouter();
  const [mission, setMission] = useState<ClientMission | null>(null);
  const [viewIndex, setViewIndex] = useState(0); // step on screen (may lag behind while showing feedback)
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [combo, setCombo] = useState(0);
  const friday = useFridayComments(mission, viewIndex);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/mission', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load the mission');
      setMission(data as ClientMission);
      setViewIndex((data as ClientMission).currentIndex);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the mission');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async (answer: StepAnswer, advance: boolean) => {
    if (!mission || busy) return null;
    setBusy(true);
    try {
      const res = await fetch('/api/mission/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ missionId: mission.id, stepIndex: viewIndex, answer }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) await load(); // a new day started: load today's mission
        throw new Error(data.error || 'Could not save your answer');
      }
      const next = data as ClientMission;
      setMission(next);
      if (advance) setViewIndex(next.currentIndex);
      if (next.completed) void refreshStats();
      return next;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your answer');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const onRate = async (r: Rating, typed?: { typed: string; override?: boolean; expected: string }) => {
    if (busy) return;
    friday.onAnswered(r !== 'again', typed?.expected);
    const ok = await submit(
      { kind: 'word', rating: r, ...(typed ? { typed: typed.typed, ...(typed.override ? { override: true } : {}) } : {}) },
      true
    );
    if (!ok) return;
    if (r === 'again') {
      setCombo(0);
      playSoftNudge();
    } else {
      setCombo((c) => c + 1);
      playTapClick();
    }
  };

  const react = (correct: boolean | null | undefined) => {
    if (correct === true) {
      setCombo((c) => c + 1);
      playSuccessChime();
    } else if (correct === false) {
      setCombo(0);
      playSoftNudge();
    }
  };

  const onAnswerDrill = async (response: DrillResponse) => {
    const next = await submit({ kind: 'exercise', ...response }, false);
    const result = next?.results[viewIndex];
    if (!result) return;
    // Only the server knows whether it was right, so Friday hears about it now.
    friday.onAnswered(result.correct, result.feedback?.expected);
    react(result.correct);
  };

  const onSentence = async (answer: { text?: string; skip?: boolean }) => {
    const next = await submit({ kind: 'sentence', ...answer }, Boolean(answer.skip));
    if (answer.skip) return;
    const result = next?.results[viewIndex];
    if (result) react(result.correct);
  };

  const onChoose = async (i: number) => {
    if (busy) return;
    const card = mission?.steps[viewIndex];
    if (card?.kind === 'grammar-drill') friday.onAnswered(i === card.drill.correctIndex);
    else if (card?.kind === 'listen') friday.onAnswered(card.options[i].isCorrect);
    const next = await submit({ kind: 'choice', choiceIndex: i }, false);
    react(next?.results[viewIndex]?.correct);
  };

  if (error && !mission) {
    return (
      <div className="flex dr-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <FridayOrb size="lg" />
        <p className="text-[16px] font-semibold text-ink">{error}</p>
        <PressButton onClick={() => void load()}>Try again</PressButton>
      </div>
    );
  }
  if (!mission) {
    return (
      <div className="flex dr-screen items-center justify-center" role="status">
        <FridayOrb size="lg" animated label="Loading your mission" />
      </div>
    );
  }

  if (mission.completed && viewIndex >= mission.total && mission.summary) {
    return <MissionComplete summary={mission.summary} fridayLine={friday.finishLine} onFridayShown={friday.onFinishShown} />;
  }

  if (mission.total === 0) {
    return (
      <div className="flex dr-screen flex-col items-center justify-center gap-4 px-6 text-center">
        <FridayOrb size="lg" />
        <p className="text-[16px] font-semibold text-ink">Nothing to do today. Enjoy Zürich!</p>
        <PressButton href="/">Back to Today</PressButton>
      </div>
    );
  }

  const step = mission.steps[Math.min(viewIndex, mission.total - 1)];
  const result = mission.results[viewIndex] ?? null;
  const done = Math.min(mission.currentIndex, mission.total);
  const word = step.kind === 'review' || step.kind === 'new' ? step.word : null;
  const keys = !friday.comment?.typeThis;
  // The morning check: yesterday's words come first, then Friday's verdict.
  const morning = mission.steps.flatMap((s, i) => (s.kind === 'review' && s.sleep && !s.learn ? [i] : []));
  const morningAt = morning.indexOf(viewIndex);
  const verdict =
    morning.length && viewIndex === morning[morning.length - 1] + 1
      ? sleepLine(morning.filter((i) => mission.results[i]?.correct).length, morning.length)
      : '';
  const typedCard = step.kind === 'review' && step.mode === 'produce';
  const kicker =
    morningAt >= 0
      ? `${mission.sleepYesterday ? 'YESTERDAY’S WORD' : 'FROM LAST TIME'} · ${morningAt + 1} OF ${morning.length}`
      : step.kind === 'review' && step.learn
        ? step.learn.origin === 'extra'
          ? 'HARD WORD · ONE MORE CHECK'
          : `${step.learn.origin === 'lapse' ? 'RELEARN' : 'AGAIN'} · CHECK ${step.learn.stage} OF 2`
        : KICKER[step.kind];
  const says = friday.notice ?? friday.comment?.text ?? (verdict || null);

  return (
    <div className="desk:flex desk:items-start">
    <div className="desk:flex desk:min-w-0 desk:flex-1 desk:justify-center">
    <div
      className={`relative flex dr-screen flex-col gap-4 px-5 pt-6 pb-[calc(2rem+var(--safe-bottom))] desk:w-full desk:pb-10 ${
        step.kind === 'lesson' ? 'desk:max-w-[960px]' : 'desk:max-w-[640px]'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-[120px] left-[50px] h-[300px] w-[300px] rounded-full"
        style={{ background: 'radial-gradient(circle, rgba(255,107,140,0.18), transparent 70%)' }}
      />

      {/* Top bar: close, progress, combo */}
      <div className="relative flex items-center gap-3">
        <Link
          href="/"
          aria-label="Close mission (progress is saved)"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-surface text-ink-3 hover:text-ink"
        >
          <X className="h-5 w-5" strokeWidth={2.6} aria-hidden="true" />
        </Link>
        <ProgressBar value={(done / mission.total) * 100} label={`Mission progress, ${done} of ${mission.total}`} />
        <span className="w-[72px] shrink-0 text-right text-[14px] font-extrabold text-streak" aria-live="polite">
          {combo >= 2 ? `x${combo} combo` : `${done}/${mission.total}`}
        </span>
        <ShortcutHelp onEscape={() => router.push('/')} />
      </div>

      <p className="relative text-[12px] font-extrabold tracking-[0.08em] text-ink-3">
        {kicker}
        {typedCard ? ' · TYPE IT' : ''}
        {word && morningAt < 0 ? ` · ${word.level}` : ''}
        {step.kind === 'grammar-drill' || step.kind === 'exercise' ? ` · ${step.topicTitle.split(/[(:]/)[0].trim().toUpperCase()}` : ''}
        {step.kind === 'lesson' ? ` · ${step.level}` : ''}
      </p>

      {/* Third time wrong: Friday wants it typed before the next card. */}
      {friday.comment?.typeThis && (
        <div className="relative flex flex-col gap-3 rounded-[22px] border border-[color:var(--hindi-border)] bg-surface p-4">
          <div className="flex items-start gap-2.5">
            <FridayOrb size="sm" />
            <p className="text-[15px] font-bold leading-snug text-ink">
              <span className="sr-only">Friday says: </span>
              {friday.comment.text}
            </p>
          </div>
          <TypeIt
            expected={friday.comment.typeThis}
            onDone={(typed) => setTimeout(friday.clearTypeIt, typed ? 1200 : 0)}
          />
        </div>
      )}

      <div className={`relative ${friday.comment?.typeThis ? 'hidden' : ''}`} key={viewIndex}>
        {step.kind === 'review' && step.mode === 'produce' ? (
          <ProduceStep
            step={step}
            missionId={mission.id}
            stepIndex={viewIndex}
            busy={busy}
            keys={keys}
            onReveal={friday.onReveal}
            onRate={(r, typed) => void onRate(r, typed)}
          />
        ) : (
          (step.kind === 'review' || step.kind === 'new') && (
            <WordStep step={step} busy={busy} keys={keys} onReveal={friday.onReveal} onRate={(r) => void onRate(r)} />
          )
        )}
        {step.kind === 'sentence' && (
          <SentenceStep
            step={step}
            result={result}
            busy={busy}
            keys={keys}
            onSend={(a) => void onSentence(a)}
            onContinue={() => setViewIndex(mission.currentIndex)}
          />
        )}
        {step.kind === 'lesson' && (
          <LessonStep step={step} busy={busy} keys={keys} onDone={() => void submit({ kind: 'lesson' }, true)} />
        )}
        {step.kind === 'exercise' && (
          <DrillCard
            drill={step.drill}
            feedback={result?.feedback ?? null}
            given={result?.answer.kind === 'exercise' ? result.answer : null}
            busy={busy}
            keys={keys}
            rightLabel={result?.xp ? `Richtig! +${result.xp} XP` : 'Richtig!'}
            whyHref={result?.feedback?.answerId ? `/friday?mode=explain&answer=${result.feedback.answerId}&back=/mission` : null}
            onSubmit={(r) => void onAnswerDrill(r)}
            onContinue={() => setViewIndex(mission.currentIndex)}
          />
        )}
        {step.kind === 'grammar-intro' && (
          <GrammarIntroStep step={step} busy={busy} onDone={() => void submit({ kind: 'grammar-intro' }, true)} />
        )}
        {(step.kind === 'grammar-drill' || step.kind === 'listen') && (
          <ChoiceStep
            step={step}
            result={result}
            busy={busy}
            onChoose={(i) => void onChoose(i)}
            onContinue={() => setViewIndex(mission.currentIndex)}
          />
        )}
      </div>

      {/* Friday: her own comment, otherwise the short note for this card. The orb opens the chat.
          On a laptop all of this is in the panel on the right. */}
      {!friday.comment?.typeThis && (
        <div className="relative flex items-center gap-2.5 desk:hidden">
          <Link
            href={`/friday?mode=explain&mission=${mission.id}&step=${Math.min(viewIndex, mission.total - 1)}`}
            aria-label="Ask Friday about this card"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full"
          >
            <FridayOrb size="sm" animated={Boolean(friday.comment)} />
          </Link>
          <div aria-live="polite" className="min-w-0">
            {says ? (
              <p className="rounded-[6px_18px_18px_18px] border border-[color:var(--hindi-border)] bg-surface px-3.5 py-2.5 text-[15px] font-bold leading-snug text-ink">
                <span className="sr-only">Friday says: </span>
                {says}
              </p>
            ) : friday.quiet !== 'off' ? (
              <p className="text-[13px] leading-snug text-[#E6E3F8]">
                <span className="sr-only">Friday says: </span>
                {step.friday}
              </p>
            ) : (
              <p className="text-[13px] font-semibold text-ink-3">Tap Friday to ask about this card.</p>
            )}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="relative rounded-[14px] bg-[rgba(255,155,155,0.12)] p-3 text-[14px] font-bold text-danger">
          {error}
        </p>
      )}
    </div>
    </div>
    <FridayPanel
      missionId={mission.id}
      stepIndex={Math.min(viewIndex, mission.total - 1)}
      says={friday.comment?.typeThis ? null : says}
      cardNote={friday.quiet !== 'off' ? step.friday : ''}
    />
    </div>
  );
}
