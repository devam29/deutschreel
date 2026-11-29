import Link from 'next/link';
import { FridayOrb } from '@/components/ui/FridayOrb';

/* Friday's floating bubble, on every page just above the nav bar. Opens the chat screen. */
export function FridayBubble() {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(100px+var(--safe-bottom))] z-40 mx-auto flex w-full max-w-[480px] justify-end px-5">
      <Link href="/friday" aria-label="Talk to Friday, your German teacher" className="pointer-events-auto rounded-full transition-transform active:scale-95">
        <FridayOrb size="md" animated />
      </Link>
    </div>
  );
}
