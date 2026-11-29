import Link from 'next/link';
import { MapPin } from 'lucide-react';
import { MasteryRing } from './MasteryRing';
import type { TopicRow } from '@/lib/grammar/view-types';

/* Grammar topics as tappable rows, with mastery and "you are here". */

export const topicHref = (id: string) => `/practice/grammar?topic=${id}`;

function note(t: TopicRow): { text: string; cls: string } {
  if (t.rusty) return { text: 'Needs work', cls: 'text-streak' };
  if (t.status === 'known') return { text: 'Solid', cls: 'text-das' };
  if (t.due) return { text: 'Review due', cls: 'text-cyan' };
  if (t.status === 'learning') return { text: t.answers || !t.introduced ? 'Learning' : 'From your level', cls: 'text-ink-3' };
  return { text: 'Not started', cls: 'text-ink-3' };
}

export function TopicList({ topics, hereId }: { topics: TopicRow[]; hereId: string | null }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {topics.map((t) => {
        const here = t.id === hereId;
        const n = note(t);
        return (
          <li key={t.id}>
            <Link
              href={topicHref(t.id)}
              aria-current={here ? 'step' : undefined}
              className={`flex min-h-[72px] items-center gap-3 rounded-[20px] border bg-surface px-3.5 py-3 shadow-[0_4px_0_var(--shadow-deep)] active:translate-y-[3px] ${
                here ? 'border-primary' : 'border-[color:var(--line)]'
              }`}
            >
              <MasteryRing topic={t} />
              <span className="flex min-w-0 flex-col gap-0.5">
                {here && (
                  <span className="flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-[0.08em] text-primary">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    You are here
                  </span>
                )}
                <span className="text-[16px] font-extrabold leading-snug text-ink">{t.title}</span>
                <span className={`text-[12px] font-bold ${n.cls}`}>
                  {t.level} · {n.text}
                </span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
