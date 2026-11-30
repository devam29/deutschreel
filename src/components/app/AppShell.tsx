import type { ReactNode } from 'react';
import { AppStateProvider } from './AppStateProvider';
import { ShellChrome } from './ShellChrome';
import { AuthWatch } from '@/components/auth/AuthWatch';
import { PwaRegister } from './PwaRegister';

/*
 * The frame around every page: a phone-width column (centred on a laptop),
 * the floating 4-tab nav, and Friday's bubble (see ShellChrome).
 * `overflow-x-clip` stops any too-wide content from making the whole page
 * scroll sideways on a phone (unlike overflow-hidden, sticky headers still work).
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <AppStateProvider>
      <AuthWatch />
      <PwaRegister />
      <ShellChrome>{children}</ShellChrome>
    </AppStateProvider>
  );
}

/* Shared page heading: big Fredoka title + optional line under it. */
export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-3 px-5 pt-7 pb-4 desk:px-8 desk:pt-10">
      <div>
        <h1 className="text-[28px] font-bold leading-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-[15px] font-semibold text-ink-3">{subtitle}</p>}
      </div>
      {right}
    </header>
  );
}
