type Tone = 'primary' | 'cyan' | 'success';

const FILL: Record<Tone, string> = {
  primary: 'bg-primary',
  cyan: 'bg-cyan',
  success: 'bg-das',
};

interface ProgressBarProps {
  /** 0–100 */
  value: number;
  /** What is being measured, read out by screen readers. */
  label: string;
  tone?: Tone;
  size?: 'sm' | 'md';
  className?: string;
}

export function ProgressBar({ value, label, tone = 'primary', size = 'md', className = '' }: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={`w-full overflow-hidden rounded-full bg-inner ${size === 'md' ? 'h-3' : 'h-2'} ${className}`}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${FILL[tone]}`}
        // Show a sliver at 0% so the bar reads as a bar, not an empty box.
        style={{ width: `${pct === 0 ? 2 : pct}%` }}
      />
    </div>
  );
}
