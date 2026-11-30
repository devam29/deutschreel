'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PressButton } from '@/components/ui/PressButton';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { playSoftNudge, playSuccessChime } from '@/utils/sounds';
import { MasteryRing } from './MasteryRing';
import { DrillCard } from './DrillCard';
import { ShortcutHelp } from '@/components/ui/Shortcuts';
import type { ClientDrill, DrillFeedback, DrillResponse } from '@/lib/grammar/types';
import type { PracticeResult, TopicRow } from '@/lib/grammar/view-types';

/*
 * Endless practice of one topic. The run (current drill, score, drills already seen)
 * is kept for this browser tab, so a trip to Friday ("Why?") comes back to the same spot.
 */

interface Run {
  seen: string[];
  right: number;
  total: number;
  drill: ClientDrill | null;
  feedback: DrillFeedback | null;
  given: DrillResponse | null;
}

const empty: Run = { seen: [], right: 0, total: 0, drill: null, feedback: null, given: null };
const key = (topicId: string) => `grammar-practice:${topicId}`;

function saved(topicId: string): Run {
  try {
    return { ...empty, ...(JSON.parse(sessionStorage.getItem(key(topicId)) || '{}') as Partial<Run>) };
  } catch {
    return empty;
  }
}

export function Practice({ topic, onProgress }: { topic: TopicRow; onProgress: (mastery: number) => void }) {
  const router = useRouter();
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loading = useRef(false);

  useEffect(() => setRun(saved(topic.id)), [topic.id]);
  useEffect(() => {
    if (run) sessionStorage.setItem(key(topic.id), JSON.stringify(run));
  }, [run, topic.id]);

  const next = useCallback(
    async (seen: string[]) => {
      if (loading.current) return;
      loading.current = true;
      setError(null);
      try {
        const res = await fetch(`/api/grammar/${topic.id}/drill?seen=${seen.slice(-40).join(',')}`, { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not load a drill');
        setRun((r) => ({ ...(r ?? empty), drill: data.drill as ClientDrill, feedback: null, given: null }));
        window.scrollTo({ top: 0 });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load a drill');
      } finally {
        loading.current = false;
      }
    },
    [topic.id]
  );

  useEffect(() => {
    if (run && !run.drill) void next(run.seen);
  }, [run, next]);

  const answer = async (given: DrillResponse) => {
    if (!run?.drill || busy) return;
    const drill = run.drill;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/grammar/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ drillId: drill.id, ...given }),
      });
      const data = (await res.json()) as PracticeResult & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not check the answer');
      const judged = data.feedback.judgedBy !== 'unjudged';
      if (judged) (data.feedback.correct ? playSuccessChime : playSoftNudge)();
      setRun({
        drill,
        given,
        feedback: data.feedback,
        seen: [...run.seen, drill.id],
        right: run.right + (data.feedback.correct ? 1 : 0),
        total: run.total + (judged ? 1 : 0),
      });
      onProgress(data.mastery);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not check the answer');
    } finally {
      setBusy(false);
    }
  };

  if (!run) return null;
  const back = encodeURIComponent(`/practice/grammar?topic=${topic.id}&practice=1`);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 rounded-[20px] bg-inner px-4 py-3">
        <p className="text-[15px] font-extrabold text-ink" aria-live="polite">
          {run.total === 0 ? 'Go as long as you like.' : `${run.right} of ${run.total} right`}
        </p>
        <div className="flex items-center gap-3">
          <ShortcutHelp onEscape={() => router.push(`/practice/grammar?topic=${topic.id}`)} />
          <MasteryRing topic={topic} size={48} />
        </div>
      </div>

      {run.drill ? (
        <DrillCard
          key={`${run.drill.id}:${run.seen.length - (run.feedback ? 1 : 0)}`}
          drill={run.drill}
          feedback={run.feedback}
          given={run.given}
          busy={busy}
          continueLabel="Next one"
          whyHref={run.feedback?.answerId ? `/friday?mode=explain&answer=${run.feedback.answerId}&back=${back}` : null}
          onSubmit={(r) => void answer(r)}
          onContinue={() => void next(run.seen)}
        />
      ) : (
        !error && (
          <div className="flex justify-center py-10" role="status">
            <FridayOrb size="md" animated label="Loading a drill" />
          </div>
        )
      )}

      {error && (
        <div className="flex flex-col gap-2">
          <p role="alert" className="rounded-[14px] bg-[rgba(255,155,155,0.12)] p-3 text-[14px] font-bold text-danger">
            {error}
          </p>
          {!run.drill && <PressButton onClick={() => void next(run.seen)}>Try again</PressButton>}
        </div>
      )}
    </div>
  );
}
