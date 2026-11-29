'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { BottomNav } from '@/components/ui/BottomNav';
import { FridayBubble } from './FridayBubble';

/** Full-screen pages (mission session, level check, Friday's chat, login) hide the tab bar and Friday's bubble. */
const FULL_SCREEN = ['/mission', '/placement', '/friday', '/login'];

export function ShellChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/';
  const fullScreen = FULL_SCREEN.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  return (
    <>
      <div aria-hidden="true" className="dr-status-bar" />
      <div className="relative mx-auto min-h-dvh w-full max-w-[480px] overflow-x-clip pt-[var(--safe-top)]">
        <main className={fullScreen ? '' : 'pb-[calc(env(safe-area-inset-bottom,0px)+176px)]'}>{children}</main>
      </div>
      {!fullScreen && <FridayBubble />}
      {!fullScreen && <BottomNav />}
    </>
  );
}
