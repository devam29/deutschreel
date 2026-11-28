import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PracticeSection } from '@/components/app/PracticeSection';
import { PRACTICE_SECTIONS, findSection } from '@/components/app/practice-sections';

type Params = Promise<{ section: string }>;

export function generateStaticParams() {
  return PRACTICE_SECTIONS.map((s) => ({ section: s.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const section = findSection((await params).section);
  return { title: section ? `${section.title} · Practice · DeutschReel` : 'Practice · DeutschReel' };
}

export default async function PracticeSectionPage({ params }: { params: Params }) {
  const section = findSection((await params).section);
  // Only the 7 known sections exist; any other /practice/xyz shows "not found".
  if (!section) notFound();
  return <PracticeSection slug={section.slug} title={section.title} />;
}
