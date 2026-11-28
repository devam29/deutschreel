'use client';

import { CURRICULUM_TOPICS } from '@/data/curriculum';
import { SyllabusMapView } from '@/components/SyllabusMapView';
import { useAppState } from './AppStateProvider';
import { PageHeader } from './AppShell';

/* Step 2: the existing syllabus map in the new theme. Step 6 builds the real Path map. */
export function PathScreen() {
  const { statsData, openMemoryCheck, practiceUnit, practiceLevel, openSyllabusImport } = useAppState();
  return (
    <>
      <PageHeader title="Path" subtitle="A1 → A2 → B1, one unit at a time" />
      <SyllabusMapView
        statsData={statsData}
        topics={CURRICULUM_TOPICS}
        onStartMemoryCheck={(topic, dbUnitId) => openMemoryCheck(topic, dbUnitId)}
        onPracticeUnit={practiceUnit}
        onPracticeLevel={practiceLevel}
        onOpenSyllabusModal={openSyllabusImport}
      />
    </>
  );
}
