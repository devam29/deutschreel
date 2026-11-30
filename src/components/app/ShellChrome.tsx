'use client';

import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { BottomNav } from '@/components/ui/BottomNav';
import { FridayBubble } from './FridayBubble';
import { SideNav } from './SideNav';

/** Full-screen pages (mission session, level check, Friday's chat, login) hide the tab bar and Friday's bubble. */
const FULL_SCREEN = ['/mission', '/placement', '/friday', '/login'];
/** On a laptop these stay focused: no sidebar. */
const NO_SIDEBAR = ['/mission', '/placement', '/login'];

const under = (pathname: string, list: string[]) => list.some((p) => pathname === p || pathname.startsWith(`${p}/`));

/** How wide a page may get on a laptop, so lines never stretch. */
function deskWidth(pathname: string): string {
  if (pathname === '/') return 'desk:max-w-[1040px]';
  if (pathname === '/path') return 'desk:max-w-[1160px]';
  if (pathname === '/me') return 'desk:max-w-[1000px] wide:max-w-[1400px]';
  if (pathname === '/practice') return 'desk:max-w-[960px]';
  if (pathname === '/practice/grammar') return 'desk:max-w-[1120px]';
  if (pathname === '/friday') return 'desk:max-w-[760px]';
  return 'desk:max-w-[640px]';
}

export function ShellChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() || '/';
  const fullScreen = under(pathname, FULL_SCREEN);
  const sidebar = !under(pathname, NO_SIDEBAR);
  const mission = pathname === '/mission';
  return (
    <>
      <div aria-hidden="true" className="dr-status-bar" />
      {sidebar && <SideNav />}
      <div
        className={`relative mx-auto min-h-dvh w-full max-w-[480px] overflow-x-clip pt-[var(--safe-top)] desk:max-w-none ${
          sidebar ? 'desk:pl-[240px]' : ''
        }`}
      >
        <main
          className={`${fullScreen ? '' : 'pb-[calc(env(safe-area-inset-bottom,0px)+176px)] desk:pb-12'} ${
            mission ? '' : `desk:mx-auto desk:w-full ${sidebar ? deskWidth(pathname) : 'desk:max-w-[560px]'}`
          }`}
        >
          {children}
        </main>
      </div>
      {!fullScreen && (
        <div className="desk:hidden">
          <FridayBubble />
          <BottomNav />
        </div>
      )}
    </>
  );
}
