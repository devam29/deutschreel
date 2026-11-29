import type { TopicRow } from '@/lib/grammar/view-types';

/* A topic's mastery as a ring. The number is always written too, never colour only. */

export function MasteryRing({ topic, size = 52 }: { topic: Pick<TopicRow, 'mastery' | 'status'>; size?: number }) {
  const fresh = topic.status === 'new';
  const value = fresh ? 0 : topic.mastery;
  const color = topic.status === 'known' ? 'var(--das)' : value < 40 ? 'var(--streak)' : 'var(--primary)';
  const stroke = Math.max(4, Math.round(size / 10));
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  return (
    <span
      role="img"
      aria-label={fresh ? 'Not started' : `Mastery ${value} out of 100`}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line-strong)" strokeWidth={stroke} />
        {value > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${(value / 100) * length} ${length}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </svg>
      <span aria-hidden="true" className="absolute font-extrabold tabular-nums text-ink" style={{ fontSize: Math.max(11, size / 4) }}>
        {fresh ? '–' : value}
      </span>
    </span>
  );
}
