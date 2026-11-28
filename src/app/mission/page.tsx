import type { Metadata } from 'next';
import { MissionSession } from '@/components/mission/MissionSession';

export const metadata: Metadata = { title: "Today's Mission · DeutschReel" };

export default function MissionPage() {
  return <MissionSession />;
}
