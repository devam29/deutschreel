import type { Metadata } from 'next';
import { MeScreen } from '@/components/app/MeScreen';

export const metadata: Metadata = { title: 'Me · DeutschReel' };

export default function MePage() {
  return <MeScreen />;
}
