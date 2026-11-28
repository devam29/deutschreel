import type { ReactNode } from 'react';

type Tone = 'streak' | 'cyan' | 'primary' | 'neutral' | 'ch';

/* Tinted background + full-strength text. All pairs pass 4.5:1 (most are 7:1+; CH red is 5:1). */
const TONE: Record<Tone, string> = {
  streak: 'bg-[rgba(255,138,76,0.16)] text-streak',
  cyan: 'bg-[rgba(127,227,255,0.14)] text-cyan',
  primary: 'bg-[rgba(237,200,94,0.16)] text-primary',
  neutral: 'bg-surface text-ink-2 border border-[color:var(--line)]',
  ch: 'bg-ch text-white',
};

interface PillProps {
  tone?: Tone;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
  /** Screen-reader text when the visible label is terse (e.g. "6 days"). */
  label?: string;
}

export function Pill({ tone = 'neutral', icon, className = '', children, label }: PillProps) {
  return (
    <span
      aria-label={label}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-[7px] text-[13px] font-extrabold leading-none whitespace-nowrap ${TONE[tone]} ${className}`}
    >
      {icon}
      {children}
    </span>
  );
}
