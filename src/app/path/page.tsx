import type { Metadata } from 'next';
import { PathScreen } from '@/components/app/PathScreen';

export const metadata: Metadata = { title: 'Path · DeutschReel' };

export default function PathPage() {
  return <PathScreen />;
}
