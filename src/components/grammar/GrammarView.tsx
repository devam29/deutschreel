'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PressButton } from '@/components/ui/PressButton';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { useAppState } from '@/components/app/AppStateProvider';
import { GRAMMAR_LEVELS } from '@/lib/grammar/types';
import type { GrammarOverview, TopicPage } from '@/lib/grammar/view-types';
import { LessonView } from './LessonView';
import { MasteryRing } from './MasteryRing';
import { Practice } from './Practice';
import { TopicList, topicHref } from './TopicList';

/*
 * Practice → Grammar.
 *   /practice/grammar                       all topics by level
 *   /practice/grammar?topic=dativ           explanation
 *   /practice/grammar?topic=dativ&practice=1  endless drills
 */

function Header({ title, back, label }: { title: string; back: string; label: string }) {
  return (
    <header className="sticky top-[var(--safe-top)] z-30 flex items-center gap-3 bg-[rgba(13,15,30,0.9)] px-4 py-3 backdrop-blur-md desk:px-8 desk:pt-6">
      <Link
        href={back}
        aria-label={label}
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-surface text-ink-2 hover:text-ink"
      >
        <ChevronLeft className="h-6 w-6" aria-hidden="true" />
      </Link>
      <h1 className="min-w-0 text-[20px] font-bold leading-tight text-ink">{title}</h1>
    </header>
  );
}

function useJson<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(url, { cache: 'no-store' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Could not load');
      setData(d as T);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load');
    }
  }, [url]);
  useEffect(() => {
    setData(null);
    void load();
  }, [load]);
  return { data, setData, error, load };
}

function Waiting({ error, retry }: { error: string | null; retry: () => void }) {
  return error ? (
    <div className="flex flex-col gap-3 px-5 py-8">
      <p role="alert" className="rounded-[14px] bg-[rgba(255,155,155,0.12)] p-3 text-[14px] font-bold text-danger">
        {error}
      </p>
      <PressButton onClick={retry}>Try again</PressButton>
    </div>
  ) : (
    <div className="flex justify-center py-16" role="status">
      <FridayOrb size="md" animated label="Loading grammar" />
    </div>
  );
}

function Overview() {
  const { data, error, load } = useJson<GrammarOverview>('/api/grammar');
  const here = data?.topics.find((t) => t.id === data.hereId);
  return (
    <>
      <Header title="Grammar" back="/practice" label="Back to Practice" />
      {!data ? (
        <Waiting error={error} retry={() => void load()} />
      ) : (
        <div className="flex flex-col gap-4 px-5 pb-8 desk:px-8 desk:pt-2">
          {here && (
            <PressButton href={topicHref(here.id)} size="lg" fullWidth className="desk:max-w-[520px]">
              Continue: {here.title.split(/[(:,]/)[0].trim()}
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </PressButton>
          )}
          {GRAMMAR_LEVELS.map((level) => {
            const topics = data.topics.filter((t) => t.level === level);
            const started = topics.filter((t) => t.status !== 'new').length;
            // The level Dev is on is open; the others fold away.
            return (
              <details key={level} open={level === (here?.level ?? data.level)} className="group">
                <summary className="flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3">
                  <span className="flex items-center gap-2 text-[20px] font-bold text-ink">
                    <ChevronRight className="h-5 w-5 text-ink-3 transition-transform group-open:rotate-90" aria-hidden="true" />
                    {level}
                  </span>
                  <span className="text-[13px] font-bold text-ink-3">
                    {started} of {topics.length} started
                  </span>
                </summary>
                <div className="pt-2 desk:[&>ul]:grid desk:[&>ul]:grid-cols-2 desk:[&>ul]:gap-3.5">
                  <TopicList topics={topics} hereId={data.hereId} />
                </div>
              </details>
            );
          })}
        </div>
      )}
    </>
  );
}

function Topic({ id, practising }: { id: string; practising: boolean }) {
  const { data, setData, error, load } = useJson<TopicPage>(`/api/grammar/${id}`);
  const { refreshStats } = useAppState();
  const topic = data?.topic;

  // XP earned here shows on the other tabs.
  useEffect(() => () => void refreshStats(), [refreshStats]);

  const onProgress = useCallback(
    (mastery: number) =>
      setData((d) =>
        d
          ? {
              topic: {
                ...d.topic,
                mastery,
                answers: d.topic.answers + 1,
                status: mastery >= 80 && d.topic.answers + 1 >= 8 ? 'known' : 'learning',
              },
            }
          : d
      ),
    [setData]
  );

  const open = topic?.requires.filter((r) => !r.done) ?? [];

  return (
    <>
      <Header
        title={topic?.title ?? 'Grammar'}
        back={practising ? topicHref(id) : '/practice/grammar'}
        label={practising ? 'Back to the explanation' : 'Back to all grammar topics'}
      />
      {!topic ? (
        <Waiting error={error} retry={() => void load()} />
      ) : practising ? (
        <div className="px-5 pb-8 desk:mx-auto desk:max-w-[720px] desk:px-8">
          <Practice topic={topic} onProgress={onProgress} />
        </div>
      ) : (
        <div className="flex flex-col gap-4 px-5 pb-8 desk:px-8 desk:pt-2">
          <div className="flex items-center gap-3">
            <MasteryRing topic={topic} size={64} />
            <p className="text-[14px] font-bold text-ink-2">
              {topic.level} · {topic.answers === 0 ? 'No answers yet' : `${topic.answers} ${topic.answers === 1 ? 'answer' : 'answers'} so far`}
            </p>
          </div>
          {open.length > 0 && !topic.introduced && (
            <p className="rounded-[16px] bg-inner p-3.5 text-[14px] font-semibold text-ink-2 desk:max-w-[640px]">
              Easier after:{' '}
              {open.map((r, i) => (
                <span key={r.id}>
                  {i > 0 && ', '}
                  <Link href={topicHref(r.id)} className="font-extrabold text-cyan underline">
                    {r.title}
                  </Link>
                </span>
              ))}
              . You can still practise it now.
            </p>
          )}
          <PressButton href={`${topicHref(id)}&practice=1`} size="lg" fullWidth className="desk:max-w-[420px]">
            Practise
          </PressButton>
          <div className="rounded-[28px] border border-[color:var(--line)] bg-surface px-[18px] py-5 shadow-[0_6px_0_var(--shadow-deep)]">
            <LessonView lesson={topic.lesson} />
          </div>
          <PressButton href={`${topicHref(id)}&practice=1`} size="lg" fullWidth className="desk:max-w-[420px]">
            Practise
          </PressButton>
        </div>
      )}
    </>
  );
}

export function GrammarView() {
  const params = useSearchParams();
  const id = params.get('topic');
  return id ? <Topic key={id} id={id} practising={params.get('practice') === '1'} /> : <Overview />;
}
