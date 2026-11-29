'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { GrammarOverview } from '@/lib/grammar/view-types';
import { TopicList } from './TopicList';

/* The grammar part of Path: a few topics around "you are here". */

const BEFORE = 2;
const AFTER = 2;

export function GrammarPath() {
  const [data, setData] = useState<GrammarOverview | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/api/grammar', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('grammar'))))
      .then((d: GrammarOverview) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const at = data ? Math.max(0, data.topics.findIndex((t) => t.id === data.hereId)) : 0;
  const around = data?.topics.slice(Math.max(0, at - BEFORE), at + AFTER + 1) ?? [];
  const started = data?.topics.filter((t) => t.status !== 'new').length ?? 0;

  return (
    <section aria-labelledby="grammar-path-title" className="flex flex-col gap-3 px-5 pb-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="grammar-path-title" className="text-[20px] font-bold text-ink">
          Grammar
        </h2>
        {data && (
          <span className="text-[13px] font-bold text-ink-3">
            {started} of {data.topics.length} topics started
          </span>
        )}
      </div>
      {failed && <p className="text-[14px] font-semibold text-ink-3">Grammar could not be loaded.</p>}
      {data && <TopicList topics={around} hereId={data.hereId} />}
      <Link
        href="/practice/grammar"
        className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-[18px] bg-inner text-[15px] font-extrabold text-ink-2 hover:text-ink"
      >
        All grammar topics
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </Link>
    </section>
  );
}
