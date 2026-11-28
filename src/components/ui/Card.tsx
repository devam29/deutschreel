import type { ComponentPropsWithoutRef, ElementType, ReactNode } from 'react';

type Tone = 'surface' | 'inner';

interface CardProps extends ComponentPropsWithoutRef<'div'> {
  as?: ElementType;
  tone?: Tone;
  /** Adds the solid dark bottom shadow from the mockup. */
  raised?: boolean;
  padded?: boolean;
  children: ReactNode;
}

const TONE: Record<Tone, string> = {
  surface: 'bg-surface border border-[color:var(--line)] rounded-[28px]',
  inner: 'bg-inner rounded-[16px]',
};

export function Card({
  as: Tag = 'div',
  tone = 'surface',
  raised = tone === 'surface',
  padded = true,
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <Tag
      {...rest}
      className={`${TONE[tone]} ${raised ? 'shadow-[0_6px_0_var(--shadow-deep)]' : ''} ${
        padded ? (tone === 'surface' ? 'p-5' : 'p-3.5') : ''
      } ${className}`}
    >
      {children}
    </Tag>
  );
}
