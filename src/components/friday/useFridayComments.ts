'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  allowed, decide, enterCard, HESITATION_PREFETCH_SECONDS, HESITATION_SECONDS, mustType, newEngineState, onAnswer, onNewCard, onRequest, onSpoke,
  planCard, type CardPlan, type EngineState,
} from '@/lib/friday/triggers';
import type { FridayReply, Trigger } from '@/lib/friday/types';
import type { ClientMission } from '@/lib/mission/types';

/*
 * Runs the trigger engine during a mission. Comments are requested while Dev is
 * still looking at a card, so they are ready the moment they are needed.
 */

export interface MissionComment {
  text: string;
  /** Third time wrong: he has to type this. */
  typeThis?: string;
  /** The card position it belongs to. */
  index: number;
}

interface Prepared {
  trigger: Trigger;
  text: Promise<string | null>;
}

const storageKey = (missionId: number) => `friday-engine:${missionId}`;

function zurichHour(): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
}

function typeTarget(step: ClientMission['steps'][number]): string | undefined {
  if (step.kind === 'review' || step.kind === 'new') return `${step.word.article ? `${step.word.article} ` : ''}${step.word.german}`;
  if (step.kind === 'grammar-drill') return step.drill.options[step.drill.correctIndex];
  return undefined;
}

export function useFridayComments(mission: ClientMission | null, viewIndex: number) {
  const [comment, setComment] = useState<MissionComment | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [finishLine, setFinishLine] = useState<string | null>(null);

  const engine = useRef<EngineState>(newEngineState());
  const loadedFor = useRef<number | null>(null);
  const entered = useRef('');
  const firstCard = useRef(true);
  const index = useRef(0);
  const plan = useRef<CardPlan>({ now: null, pending: null });
  const now = useRef<Prepared | null>(null);
  const pending = useRef<Prepared | null>(null);
  const carried = useRef<Prepared | null>(null);
  const typeNext = useRef<string | null>(null); // to be typed before the next card
  const done = useRef(false); // the card on screen has been revealed or answered
  const reading = useRef(false); // a lesson card: reading is not hesitating

  const quiet = mission?.fridayInfo?.quiet ?? 'normal';
  const missionId = mission?.id ?? null;

  const save = useCallback(() => {
    if (loadedFor.current !== null) localStorage.setItem(storageKey(loadedFor.current), JSON.stringify(engine.current));
  }, []);

  const request = useCallback(
    (trigger: Trigger, id: number, stepIndex: number): Prepared => {
      engine.current = onRequest(engine.current);
      save();
      const text = fetch('/api/friday', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'comment', trigger, missionId: id, stepIndex }),
      })
        .then((r) => r.json() as Promise<FridayReply>)
        .then((r) => {
          if (r.notice) setNotice(r.notice);
          return r.lines?.[0]?.text ?? null;
        })
        .catch(() => null);
      return { trigger, text };
    },
    [save]
  );

  /** Puts a prepared comment on screen, if Dev is still on that card. */
  const show = useCallback((p: Prepared, at: number, typeThis?: string) => {
    void p.text.then((text) => {
      if (index.current !== at) return;
      if (text) setComment({ text, typeThis, index: at });
    });
  }, []);

  const speakNow = useCallback(
    (p: Prepared, at: number) => {
      engine.current = onSpoke(engine.current, p.trigger);
      save();
      show(p, at);
    },
    [save, show]
  );

  // A new card is on screen.
  useEffect(() => {
    if (!mission || viewIndex >= mission.steps.length) return;
    const key = `${mission.id}:${viewIndex}`;
    if (entered.current === key) return;
    entered.current = key;
    if (loadedFor.current !== mission.id) {
      loadedFor.current = mission.id;
      try {
        engine.current = { ...newEngineState(), ...JSON.parse(localStorage.getItem(storageKey(mission.id)) || '{}') };
      } catch {
        engine.current = newEngineState();
      }
    }
    index.current = viewIndex;
    done.current = false;
    now.current = null;
    pending.current = null;
    plan.current = { now: null, pending: null };
    setComment(null);
    setNotice(null);
    setFinishLine(null);
    if (quiet === 'off') return;

    const fromBefore = carried.current;
    carried.current = null;
    const typeThis = typeNext.current ?? undefined;
    typeNext.current = null;
    engine.current = enterCard(engine.current, fromBefore?.trigger ?? null);
    // The box appears at once; her own words replace this line when they arrive.
    if (typeThis) setComment({ text: 'Third time or more with this one. Type it, then we move on.', typeThis, index: viewIndex });
    if (fromBefore) show(fromBefore, viewIndex, typeThis);

    const step = mission.steps[viewIndex];
    reading.current = step.kind === 'lesson';
    plan.current = planCard(engine.current, quiet, {
      isFirstInSession: firstCard.current,
      isLastCard: viewIndex === mission.steps.length - 1,
      isRepeatCard: step.kind === 'review' && Boolean(step.learn),
      lifeWord: Boolean(step.lifeWord),
      // An explanation card has no answer, so it can't be "wrong again".
      mistakeCount:
        step.kind === 'grammar-intro' || step.kind === 'lesson' || step.kind === 'new' ? 0 : (step.mistakeCount ?? 0),
      daysSinceLastSession: mission.fridayInfo?.daysSinceLast ?? null,
      zurichHour: zurichHour(),
    });
    firstCard.current = false;

    if (plan.current.now) {
      now.current = request(plan.current.now, mission.id, viewIndex);
      // Greetings appear at once; a remark about a word waits until the word is revealed.
      const waitsForReveal = plan.current.now === 'life-word' && (step.kind === 'review' || step.kind === 'new');
      if (!waitsForReveal) speakNow(now.current, viewIndex);
    }
    if (plan.current.pending) pending.current = request(plan.current.pending.trigger, mission.id, viewIndex);
    save();
  }, [mission, viewIndex, quiet, request, show, speakNow, save]);

  // Long hesitation: nothing tapped for 15 seconds (fetched at 10, shown at 15).
  useEffect(() => {
    if (missionId === null || quiet === 'off') return;
    let prepared: Prepared | null = null;
    const early = setTimeout(() => {
      if (done.current || reading.current || plan.current.now || document.hidden || index.current !== viewIndex) return;
      if (decide(engine.current, quiet, ['hesitation'])) prepared = request('hesitation', missionId, viewIndex);
    }, HESITATION_PREFETCH_SECONDS * 1000);
    const late = setTimeout(() => {
      if (prepared && !done.current && allowed(engine.current, quiet, 'hesitation')) speakNow(prepared, viewIndex);
    }, HESITATION_SECONDS * 1000);
    return () => {
      clearTimeout(early);
      clearTimeout(late);
    };
  }, [missionId, viewIndex, quiet, request, speakNow]);

  /** Dev tapped "Show". */
  const onReveal = useCallback(() => {
    done.current = true;
    const p = now.current;
    if (p && p.trigger === 'life-word') speakNow(p, index.current);
  }, [speakNow]);

  /** Call BEFORE the answer is sent, so the next card already knows about it. */
  const onAnswered = useCallback(
    (correct: boolean | null, expected?: string) => {
      done.current = true;
      if (quiet === 'off' || !mission) return;
      engine.current = onAnswer(engine.current, correct);
      const step = mission.steps[index.current];
      if (mustType(quiet, step.kind, step.mistakeCount ?? 0, correct)) typeNext.current = expected ?? typeTarget(step) ?? null;
      const want = plan.current.pending;
      const p = pending.current;
      if (want && p && ((want.when === 'wrong' && correct === false) || (want.when === 'right' && correct === true))) {
        if (allowed(onNewCard(engine.current), quiet, p.trigger)) carried.current = p;
      }
      if (want?.when === 'finish' && p) {
        void p.text.then(setFinishLine);
      }
      save();
    },
    [mission, quiet, save]
  );

  /** The closing screen is showing Friday's own line. */
  const onFinishShown = useCallback(() => {
    if ((engine.current.used['mission-complete'] ?? 0) > 0) return;
    engine.current = onSpoke(engine.current, 'mission-complete');
    save();
  }, [save]);

  const clearTypeIt = useCallback(() => setComment((c) => (c ? { ...c, typeThis: undefined } : c)), []);

  return {
    quiet,
    comment: comment && comment.index === viewIndex ? comment : null,
    notice,
    finishLine,
    onReveal,
    onAnswered,
    onFinishShown,
    clearTypeIt,
  };
}
