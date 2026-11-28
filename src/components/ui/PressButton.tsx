import Link from 'next/link';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';

type Variant = 'primary' | 'secondary';
type Size = 'md' | 'lg';

/*
 * "Pressable" button from the mockup: a solid bottom shadow that
 * disappears while pressed, so the button looks pushed down.
 * Renders a <Link> when `href` is given, otherwise a <button>.
 */
const VARIANT: Record<Variant, string> = {
  primary:
    'bg-primary text-on-primary shadow-[0_5px_0_var(--primary-shadow)] hover:bg-primary-hover',
  secondary:
    'bg-surface text-ink border border-[color:var(--line)] shadow-[0_5px_0_var(--shadow-deep)] hover:bg-[#242845]',
};

const SIZE: Record<Size, string> = {
  md: 'min-h-[48px] px-5 text-[15px] rounded-[18px]',
  lg: 'min-h-[56px] px-6 text-[17px] rounded-[20px]',
};

const BASE =
  'inline-flex items-center justify-center gap-2 font-extrabold select-none cursor-pointer ' +
  'transition-[transform,box-shadow,background-color] duration-100 ' +
  'active:translate-y-[5px] active:shadow-none ' +
  'disabled:opacity-50 disabled:cursor-not-allowed disabled:active:translate-y-0';

interface CommonProps {
  variant?: Variant;
  size?: Size;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}

type ButtonProps = CommonProps &
  Omit<ComponentPropsWithoutRef<'button'>, keyof CommonProps> & { href?: undefined };
type LinkProps = CommonProps &
  Omit<ComponentPropsWithoutRef<typeof Link>, keyof CommonProps> & { href: string };

export function PressButton(props: ButtonProps | LinkProps) {
  const { variant = 'primary', size = 'md', fullWidth, className = '', children, ...rest } = props;
  const cls = `${BASE} ${VARIANT[variant]} ${SIZE[size]} ${fullWidth ? 'w-full' : ''} ${className}`;

  if (typeof rest.href === 'string') {
    return (
      <Link {...(rest as Omit<LinkProps, keyof CommonProps>)} className={cls}>
        {children}
      </Link>
    );
  }
  const buttonRest = rest as Omit<ButtonProps, keyof CommonProps>;
  return (
    <button type="button" {...buttonRest} className={cls}>
      {children}
    </button>
  );
}
