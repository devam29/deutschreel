'use client';

import { CURRICULUM_TOPICS } from '@/data/curriculum';
import { SyllabusMapView } from '@/components/SyllabusMapView';
import { GrammarPath } from '@/components/grammar/GrammarPath';
import { useAppState } from './AppStateProvider';
import { PageHeader } from './AppShell';

/* Step 2: the existing syllabus map in the new theme. Step 6 builds the real Path map. */
export function PathScreen() {
  const { statsData, openMemoryCheck, practiceUnit, practiceLevel, openSyllabusImport } = useAppState();
  return (
    <>
      <PageHeader title="Path" subtitle="A1 → A2 → B1: grammar and words" />
      {/* Laptop: grammar and words side by side. */}
      <div className="desk:grid desk:grid-cols-[minmax(0,440px)_minmax(0,1fr)] desk:items-start desk:gap-4 desk:px-3">
        <GrammarPath />
        <div className="min-w-0">
          <h2 className="px-5 text-[20px] font-bold text-ink desk:px-3">Words</h2>
          <SyllabusMapView
            statsData={statsData}
            topics={CURRICULUM_TOPICS}
            onStartMemoryCheck={(topic, dbUnitId) => openMemoryCheck(topic, dbUnitId)}
            onPracticeUnit={practiceUnit}
            onPracticeLevel={practiceLevel}
            onOpenSyllabusModal={openSyllabusImport}
          />
        </div>
      </div>
    </>
  );
}
