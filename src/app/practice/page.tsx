import type { Metadata } from 'next';
import { PracticeGrid } from '@/components/app/PracticeGrid';

export const metadata: Metadata = { title: 'Practice · DeutschReel' };

export default function PracticePage() {
  return <PracticeGrid />;
}
