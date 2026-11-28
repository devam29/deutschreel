'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Dumbbell, Map, Sun, UserRound } from 'lucide-react';

export const MAIN_TABS = [
  { href: '/', label: 'Today', Icon: Sun },
  { href: '/path', label: 'Path', Icon: Map },
  { href: '/practice', label: 'Practice', Icon: Dumbbell },
  { href: '/me', label: 'Me', Icon: UserRound },
] as const;

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

/* Floating rounded bar with exactly 4 tabs (see CLAUDE.md, Product vision). */
export function BottomNav() {
  const pathname = usePathname() || '/';
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[480px] px-4 pb-[calc(env(safe-area-inset-bottom,0px)+14px)] pointer-events-none"
    >
      <ul className="pointer-events-auto grid h-16 grid-cols-4 rounded-[22px] border border-[color:var(--line)] bg-surface/95 shadow-[0_6px_0_var(--shadow-deep)] backdrop-blur-md">
        {MAIN_TABS.map(({ href, label, Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href} className="flex">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[12px] font-extrabold transition-colors ${
                  active ? 'text-primary' : 'text-ink-3 hover:text-ink-2'
                }`}
              >
                <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.6 : 2.2} aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
