import { Suspense } from 'react';
import { FridayChat } from '@/components/friday/FridayChat';

export default function FridayPage() {
  return (
    <Suspense fallback={null}>
      <FridayChat />
    </Suspense>
  );
}
