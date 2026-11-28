import type { Metadata } from 'next';
import { PlacementCheck } from '@/components/placement/PlacementCheck';

export const metadata: Metadata = { title: 'Level check · DeutschReel' };

export default function PlacementPage() {
  return <PlacementCheck />;
}
