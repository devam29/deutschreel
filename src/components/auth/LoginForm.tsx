'use client';

import { useState } from 'react';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { PressButton } from '@/components/ui/PressButton';
import { safeNext } from '@/lib/auth/next-path';

export function LoginForm() {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !password) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        // A full page load, so everything starts fresh with the new cookie.
        window.location.replace(safeNext(new URLSearchParams(window.location.search).get('next')));
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? 'That did not work. Try again.');
    } catch {
      setError('No connection. Check your internet and try again.');
    }
    setBusy(false);
  };

  return (
    <div className="flex dr-screen flex-col items-center justify-center gap-6 px-6 py-10">
      <FridayOrb size="lg" animated />
      <div className="text-center">
        <h1 className="text-[30px] font-bold text-ink">DeutschReel</h1>
        <p className="mt-1 text-[15px] font-semibold text-ink-3">Log in once on this device.</p>
      </div>
      <form onSubmit={submit} className="flex w-full max-w-[340px] flex-col gap-3.5">
        {/* Helps password managers save and fill the password. */}
        <input type="text" name="username" autoComplete="username" defaultValue="DeutschReel" className="hidden" readOnly />
        <label htmlFor="password" className="text-[14px] font-bold text-ink-2">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="h-[52px] rounded-[16px] border border-[color:var(--line-strong)] bg-inner px-4 text-[17px] text-ink"
        />
        {error && (
          <p role="alert" className="rounded-[14px] bg-[rgba(255,155,155,0.12)] p-3 text-[14px] font-bold text-danger">
            {error}
          </p>
        )}
        <PressButton type="submit" size="lg" fullWidth disabled={busy || !password}>
          {busy ? 'Checking…' : 'Log in'}
        </PressButton>
      </form>
    </div>
  );
}
