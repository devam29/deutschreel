'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Flame } from 'lucide-react';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { MAIN_TABS } from '@/components/ui/BottomNav';
import { useAppState } from './AppStateProvider';

/* Laptop navigation (from 1024px): the same 4 tabs as the phone, Friday and the streak at the bottom. */

export function SideNav() {
  const pathname = usePathname() || '/';
  const { statsData } = useAppState();
  const streak = statsData?.stats.streakDays ?? null;
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[240px] flex-col justify-between border-r border-[color:var(--line)] bg-inner px-4 py-6 desk:flex">
      <div className="flex flex-col gap-6">
        <p className="px-3 font-display text-[22px] font-bold text-ink">DeutschReel</p>
        <nav aria-label="Main">
          <ul className="flex flex-col gap-1.5">
            {MAIN_TABS.map(({ href, label, Icon }) => {
              const active = href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={`flex min-h-[52px] items-center gap-3 rounded-[18px] px-3.5 text-[17px] font-extrabold transition-colors ${
                      active ? 'bg-surface text-primary shadow-[0_4px_0_var(--shadow-deep)]' : 'text-ink-3 hover:bg-surface hover:text-ink'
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
      </div>

      <div className="flex flex-col gap-3">
        <Link
          href="/friday"
          className="flex min-h-[72px] items-center gap-3 rounded-[22px] border border-[color:var(--line)] bg-surface px-3.5 py-3 hover:border-[color:var(--line-strong)]"
        >
          <FridayOrb size="md" animated />
          <span className="flex min-w-0 flex-col">
            <span className="text-[16px] font-extrabold text-ink">Friday</span>
            <span className="text-[13px] font-semibold text-ink-3">Ask your teacher</span>
          </span>
        </Link>
        <p className="flex items-center gap-2 px-3 text-[15px] font-extrabold text-streak">
          <Flame className="h-4 w-4" aria-hidden="true" />
          {streak === null ? 'Streak –' : `${streak}-day streak`}
        </p>
      </div>
    </aside>
  );
}
