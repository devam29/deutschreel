'use client';

import { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { playGermanAudio } from '@/utils/audio';

/* The round yellow play button for German audio. */

export function AudioButton({ text, label, size = 52 }: { text: string; label: string; size?: number }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={async () => {
        setBusy(true);
        try {
          await playGermanAudio(text, 1.0);
        } finally {
          setBusy(false);
        }
      }}
      className="flex shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-on-primary shadow-[0_4px_0_var(--primary-shadow)] transition-transform active:translate-y-[4px] active:shadow-none"
      style={{ width: size, height: size, opacity: busy ? 0.75 : 1 }}
    >
      <Volume2 className="h-[22px] w-[22px]" aria-hidden="true" />
    </button>
  );
}
