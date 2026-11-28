'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { PressButton } from '@/components/ui/PressButton';

/*
 * Friday's floating bubble, on every page just above the nav bar.
 * Step 2: a friendly placeholder sheet only. No AI calls yet
 * (Friday's real chat arrives in roadmap step 5).
 */
export function FridayBubble() {
  const [open, setOpen] = useState(false);
  const orbRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const close = () => {
    setOpen(false);
    orbRef.current?.focus();
  };

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 bottom-[100px] z-40 mx-auto flex w-full max-w-[480px] justify-end px-5">
        <button
          ref={orbRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label="Talk to Friday, your German teacher"
          className="pointer-events-auto cursor-pointer rounded-full transition-transform active:scale-95"
        >
          <FridayOrb size="md" animated />
        </button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <button
            type="button"
            aria-label="Close"
            tabIndex={-1}
            onClick={close}
            className="absolute inset-0 cursor-default bg-[rgba(8,10,22,0.72)]"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="friday-sheet-title"
            className="dr-sheet-in relative w-full max-w-[480px] rounded-t-[28px] border border-b-0 border-[color:var(--line)] bg-surface px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+24px)]"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-[color:var(--line-strong)]" aria-hidden="true" />
            <div className="flex items-start gap-4">
              <FridayOrb size="lg" />
              <div className="flex-1 pt-1">
                <h2 id="friday-sheet-title" className="text-[22px] font-bold text-ink">
                  Friday
                </h2>
                <p className="text-sm font-semibold text-ink-3">Your German teacher</p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                aria-label="Close Friday"
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[14px] bg-inner text-ink-3 hover:text-ink"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 rounded-[20px_20px_20px_6px] border border-[color:var(--line)] bg-inner px-4 py-3.5 text-[16px] font-semibold leading-relaxed text-ink">
              Hi Dev, I&apos;m Friday. My full brain arrives in step 5.
            </div>

            <PressButton onClick={close} fullWidth className="mt-5">
              Okay, see you soon
            </PressButton>
          </div>
        </div>
      )}
    </>
  );
}
