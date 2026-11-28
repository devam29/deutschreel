import type { CefrLevel, GradedStory, ReelCard } from '@/types';

export const CEFR_ORDER: ('A1.1' | 'A1.2' | 'A2.1' | 'A2.2' | 'B1')[] = [
  'A1.1',
  'A1.2',
  'A2.1',
  'A2.2',
  'B1',
];

export const CEFR_TARGETS: Record<
  CefrLevel,
  { words: number; sentences: number; label: string; subtitle: string }
> = {
  'A1.1': {
    words: 350,
    sentences: 120,
    label: 'A1.1 Foundations',
    subtitle: 'Zero-memory restart: greetings, Hindi cognates, cafés, articles & routine',
  },
  'A1.2': {
    words: 550,
    sentences: 200,
    label: 'A1.2 Everyday Flow',
    subtitle: 'Trains, delays, appointments, modal verbs & Perfekt past tense',
  },
  'A2.1': {
    words: 700,
    sentences: 280,
    label: 'A2.1 Connected Speech',
    subtitle: 'Because-clauses (weil), housing, doctors, office emails & Sie vs du',
  },
  'A2.2': {
    words: 500,
    sentences: 400,
    label: 'A2.2 Workplace Confidence',
    subtitle: 'Stand-ups, deadlines, Konjunktiv II requests, explaining blockers & fixes',
  },
  B1: {
    words: 600,
    sentences: 500,
    label: 'B1 Natural Fluency',
    subtitle: 'Opinions, meetings, negotiations, career interviews & idiomatic connectors',
  },
  'A2.2/B1': {
    words: 800,
    sentences: 500,
    label: 'A2.2 / B1 Workplace Bridge',
    subtitle: 'Stand-ups, project updates, opinions, negotiations & natural German',
  },
};

export interface MemoryCheckResult {
  score: number;
  total: number;
  passed: boolean;
  action: 'fast-track' | 'teach-from-scratch';
}

export function evaluateMemoryCheck(answers: boolean[]): MemoryCheckResult {
  const total = answers.length;
  const score = answers.filter(Boolean).length;
  const passed = total > 0 && score === total;
  return {
    score,
    total,
    passed,
    action: passed ? 'fast-track' : 'teach-from-scratch',
  };
}

export function normalizeGermanToken(token: string): string {
  return token
    .replace(/^[„“”"‚‘’'«»()[\]{}¡¿.,!?;:—–-]+|[„“”"‚‘’'«»()[\]{}.,!?;:—–-]+$/g, '')
    .trim();
}

export function checkSentenceLego(
  selectedTiles: string[],
  targetTiles: string[]
): boolean {
  if (selectedTiles.length !== targetTiles.length) {
    return false;
  }
  return selectedTiles.every(
    (tile, idx) =>
      normalizeGermanToken(tile).toLowerCase() ===
      normalizeGermanToken(targetTiles[idx]).toLowerCase()
  );
}

export function filterFeedCards(
  allCards: ReelCard[],
  options: {
    levelFilter: CefrLevel | 'ALL' | 'PDF';
    topicFilter?: string | null;
    lowBatteryMode: boolean;
  }
): ReelCard[] {
  let result = [...allCards];
  if (options.topicFilter) {
    result = result.filter((c) => c.topicId === options.topicFilter);
  } else if (options.levelFilter === 'PDF') {
    result = result.filter((c) => c.source === 'pdf');
  } else if (options.levelFilter !== 'ALL') {
    result = result.filter((c) => c.level === options.levelFilter);
  }
  if (options.lowBatteryMode) {
    result = result.filter((c) => c.kind === 'ear-check' || c.kind === 'sentence-lego');
  }
  return result;
}

export interface StoryCoverage {
  unlockedCount: number;
  totalRequired: number;
  coveragePct: number;
  isReady: boolean;
  missingWords: string[];
}

export function computeStoryCoverage(
  story: Pick<GradedStory, 'requiredWords'>,
  unlockedWords: string[]
): StoryCoverage {
  const unlockedSet = new Set(
    unlockedWords.map((w) => normalizeGermanToken(w).toLowerCase())
  );
  const required = story.requiredWords.map((w) => normalizeGermanToken(w));
  const missingWords: string[] = [];
  let unlockedCount = 0;

  for (const word of required) {
    if (unlockedSet.has(word.toLowerCase())) {
      unlockedCount += 1;
    } else {
      missingWords.push(word);
    }
  }

  const totalRequired = required.length;
  const coveragePct =
    totalRequired === 0 ? 100 : Math.round((unlockedCount / totalRequired) * 100);

  return {
    unlockedCount,
    totalRequired,
    coveragePct,
    isReady: missingWords.length === 0,
    missingWords,
  };
}

export function countJournalSentences(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  const segments = cleaned
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  return segments.length;
}
