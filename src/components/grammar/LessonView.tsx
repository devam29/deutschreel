'use client';

import { Fragment } from 'react';
import { AudioButton } from '@/components/ui/AudioButton';
import type { Lesson } from '@/lib/grammar/types';

/* A grammar topic's explanation: used on the mission lesson card and the topic page. */

/** Plain text with **bold**. */
export function Bold({ text }: { text: string }) {
  return (
    <>
      {text.split(/\*\*(.+?)\*\*/g).map((part, i) =>
        i % 2 ? (
          <b key={i} className="font-extrabold text-primary">
            {part}
          </b>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        )
      )}
    </>
  );
}

/** Paragraphs and "- " / "1. " lists. */
function Prose({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/);
  return (
    <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-ink">
      {blocks.map((block, i) => (
        <p key={i} className="flex flex-col gap-1">
          {block.split('\n').map((line, k) => (
            <span key={k} className={/^(-|\d+\.)\s/.test(line.trim()) ? 'pl-3' : undefined}>
              <Bold text={line.trim().replace(/^-\s/, '• ')} />
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}

const Label = ({ children }: { children: React.ReactNode }) => (
  <h3 className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-ink-3">{children}</h3>
);

export function LessonView({ lesson }: { lesson: Lesson }) {
  return (
    // Laptop: explanation and rule on the left, tables and examples on the right.
    // Phone: one column, in the order given by order-*.
    <div className="flex flex-col gap-5 desk:grid desk:grid-cols-2 desk:items-start desk:gap-8">
      <div className="contents desk:flex desk:min-w-0 desk:flex-col desk:gap-5">
      <div className="order-1">
        <Prose text={lesson.explanation} />
      </div>
      <p className="order-3 rounded-[16px] border border-[color:var(--success-border)] bg-[color:var(--success-bg)] p-3.5 text-[15px] font-bold leading-snug text-ink">
        <span className="block text-[12px] font-extrabold uppercase tracking-[0.08em] text-das">Rule</span>
        <Bold text={lesson.rule} />
      </p>

      <div className="order-5 flex flex-col gap-2">
        <Label>Typical mistakes</Label>
        {lesson.mistakes.map((m) => (
          <div key={m.wrong} className="rounded-[16px] bg-inner p-3.5 text-[14px]">
            <p lang="de" className="text-danger">
              <span className="sr-only">Wrong: </span>
              <s>{m.wrong}</s>
            </p>
            <p lang="de" className="font-extrabold text-das">
              <span className="sr-only">Right: </span>
              {m.right}
            </p>
            <p className="text-ink-3">{m.why}</p>
          </div>
        ))}
      </div>

      {lesson.hindi && (
        <p lang="hi" className="order-6 rounded-[16px] border border-[color:var(--hindi-border)] bg-[color:var(--hindi-bg)] p-3.5 text-[14px] leading-relaxed text-[color:var(--hindi-body)]">
          <Bold text={lesson.hindi} />
        </p>
      )}
      {lesson.ch && (
        <div className="order-7 flex items-start gap-2 text-[14px] text-ink-2">
          <span className="shrink-0 rounded-[6px] bg-ch px-[7px] py-[2px] text-[11px] font-extrabold text-white">CH</span>
          <span>
            <Bold text={lesson.ch} />
          </span>
        </div>
      )}
      </div>

      <div className="contents desk:flex desk:min-w-0 desk:flex-col desk:gap-5">
      {lesson.tables.map((t) => (
        <div key={t.title} className="order-2 flex flex-col gap-2">
          <Label>{t.title}</Label>
          <div className="overflow-x-auto rounded-[16px] bg-inner">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr>
                  {t.head.map((h, i) => (
                    <th key={i} scope="col" className="px-2.5 py-2 font-extrabold text-ink-2">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {t.rows.map((row, i) => (
                  <tr key={i} className="border-t border-[color:var(--line)]">
                    {row.map((cell, k) =>
                      k === 0 ? (
                        <th key={k} scope="row" className="px-2.5 py-2 font-bold text-ink-3">
                          {cell}
                        </th>
                      ) : (
                        <td key={k} lang="de" className="px-2.5 py-2 font-semibold text-ink">
                          {cell}
                        </td>
                      )
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <div className="order-4 flex flex-col gap-2">
        <Label>Examples</Label>
        {lesson.examples.map((e) => (
          <div key={e.de} className="flex items-start justify-between gap-2 rounded-[16px] bg-inner p-3.5">
            <div>
              <p lang="de" className="text-[15px] text-ink">{e.de}</p>
              <p className="text-[13px] text-ink-3">{e.en}</p>
            </div>
            <AudioButton text={e.de} label={`Play: ${e.de}`} size={44} />
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}
