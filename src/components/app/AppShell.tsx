import type { ReactNode } from 'react';
import { BottomNav } from '@/components/ui/BottomNav';
import { AppStateProvider } from './AppStateProvider';
import { FridayBubble } from './FridayBubble';

/*
 * The frame around every page: a phone-width column (centred on a laptop),
 * the floating 4-tab nav, and Friday's bubble.
 * `overflow-x-clip` stops any too-wide content from making the whole page
 * scroll sideways on a phone (unlike overflow-hidden, sticky headers still work).
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AppStateProvider>
      <div className="relative mx-auto min-h-dvh w-full max-w-[480px] overflow-x-clip">
        <main className="pb-[calc(env(safe-area-inset-bottom,0px)+176px)]">{children}</main>
      </div>
      <FridayBubble />
      <BottomNav />
    </AppStateProvider>
  );
}

/* Shared page heading: big Fredoka title + optional line under it. */
export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-3 px-5 pt-7 pb-4">
      <div>
        <h1 className="text-[28px] font-bold leading-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] font-semibold text-ink-3">{subtitle}</p>}
      </div>
      {right}
    </header>
  );
}
