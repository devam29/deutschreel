'use client';

import { useId, useState } from 'react';
import { Check } from 'lucide-react';
import { typedCorrectly } from '@/lib/friday/diff';

/*
 * Friday's firm move (3rd time and later): type the correct German yourself.
 * Capital letters count; punctuation doesn't. "Not now" is always possible.
 */
export function TypeIt({ expected, onDone }: { expected: string; onDone?: (typed: boolean) => void }) {
  const id = useId();
  const [value, setValue] = useState('');
  const [state, setState] = useState<'open' | 'wrong' | 'right'>('open');

  if (state === 'right') {
    return (
      <p role="status" className="flex items-center gap-2 text-[14px] font-extrabold text-das">
        <Check className="h-5 w-5" aria-hidden="true" /> Genau. <span lang="de">{expected}</span>
      </p>
    );
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (typedCorrectly(value, expected)) {
          setState('right');
          onDone?.(true);
        } else setState('wrong');
      }}
    >
      <label htmlFor={id} className="text-[14px] font-bold text-ink">
        Type it correctly: <span lang="de" className="text-primary">{expected}</span>
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          lang="de"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          className="h-12 min-w-0 flex-1 rounded-[14px] border border-[color:var(--line-strong)] bg-inner px-3.5 text-[16px] text-ink"
        />
        <button
          type="submit"
          disabled={!value.trim()}
          className="h-12 cursor-pointer rounded-[14px] bg-primary px-4 text-[15px] font-extrabold text-on-primary shadow-[0_4px_0_var(--primary-shadow)] disabled:opacity-60"
        >
          Check
        </button>
      </div>
      <div className="flex items-center justify-between gap-3">
        <p role="status" className="text-[13px] font-bold text-danger">
          {state === 'wrong' ? 'Not yet. Look at every letter, capitals too.' : ''}
        </p>
        {onDone && (
          <button type="button" onClick={() => onDone(false)} className="min-h-[44px] shrink-0 cursor-pointer whitespace-nowrap px-2 text-[13px] font-bold text-ink-3 underline">
            Not now
          </button>
        )}
      </div>
    </form>
  );
}
