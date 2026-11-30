import Link from 'next/link';
import { PRACTICE_SECTIONS } from './practice-sections';
import { PageHeader } from './AppShell';

export function PracticeGrid() {
  return (
    <>
      <PageHeader title="Practice" subtitle="Free play. Pick anything you like." />
      <ul className="grid grid-cols-2 gap-3 px-5 desk:grid-cols-3 desk:gap-4 desk:px-8">
        {PRACTICE_SECTIONS.map(({ slug, title, description, Icon, tint, shadow }) => (
          <li key={slug} className={slug === 'reels' ? 'col-span-2 desk:col-span-3' : undefined}>
            <Link
              href={`/practice/${slug}`}
              className="flex h-full min-h-[132px] flex-col justify-between gap-3 rounded-[22px] p-4 text-ink transition-transform active:translate-y-[4px]"
              style={{ background: tint, boxShadow: `0 4px 0 ${shadow}` }}
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-white/15">
                <Icon className="h-6 w-6" aria-hidden="true" />
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="font-display text-[19px] font-semibold leading-tight">{title}</span>
                <span className="text-[13px] font-semibold leading-snug text-white/85">{description}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
