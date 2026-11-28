type Size = 'sm' | 'md' | 'lg';

const PX: Record<Size, number> = { sm: 40, md: 56, lg: 76 };

interface FridayOrbProps {
  size?: Size;
  /** Gentle floating + glow pulse. Turned off automatically for reduced motion. */
  animated?: boolean;
  /** Set when the orb stands alone (no visible "Friday" text next to it). */
  label?: string;
  className?: string;
}

/*
 * Friday, the AI teacher: a glowing orange orb with a simple face.
 * The face SVG is taken from the approved mockup ("A+B · Today").
 */
export function FridayOrb({ size = 'md', animated = false, label, className = '' }: FridayOrbProps) {
  const px = PX[size];
  const face = Math.round(px * 0.6);
  return (
    <span
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${
        animated ? 'dr-friday-float' : ''
      } ${className}`}
      style={{
        width: px,
        height: px,
        background: 'var(--friday-gradient)',
        boxShadow:
          size === 'sm'
            ? '0 0 0 2px rgba(255,179,127,0.25), 0 0 18px rgba(255,107,61,0.5)'
            : 'var(--friday-glow)',
      }}
    >
      <svg width={face} height={face} viewBox="0 0 44 44" aria-hidden="true">
        <ellipse cx="15" cy="19" rx="3.6" ry="4.4" fill="#1A1030" />
        <ellipse cx="29" cy="19" rx="3.6" ry="4.4" fill="#1A1030" />
        <circle cx="16.3" cy="17.4" r="1.3" fill="#FFFFFF" />
        <circle cx="30.3" cy="17.4" r="1.3" fill="#FFFFFF" />
        <path
          d="M15 28c4 3.5 10 3.5 14 0"
          stroke="#1A1030"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
