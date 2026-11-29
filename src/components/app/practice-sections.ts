import { BookOpen, Gamepad2, Library, Mic, PenLine, PlaySquare, Sparkles } from 'lucide-react';

/* The Practice tab's sub-sections. Each one opens an older screen. */
export const PRACTICE_SECTIONS = [
  {
    slug: 'reels',
    title: 'Reels',
    description: 'Swipe short word and sentence cards',
    Icon: PlaySquare,
    tint: 'linear-gradient(180deg, #3B2D8C, #1E1650)',
    shadow: '#120C33',
  },
  {
    slug: 'games',
    title: 'Games',
    description: 'der, die, das speed round and word revival',
    Icon: Gamepad2,
    tint: 'linear-gradient(180deg, #13685A, #0B3530)',
    shadow: '#062420',
  },
  {
    slug: 'grammar',
    title: 'Grammar',
    description: '43 topics from A1 to B1, endless drills',
    Icon: Sparkles,
    tint: 'linear-gradient(180deg, #6B4E12, #3A2A08)',
    shadow: '#221804',
  },
  {
    slug: 'vault',
    title: 'Vocab vault',
    description: 'Search and filter every word you have',
    Icon: Library,
    tint: 'linear-gradient(180deg, #1F4D7A, #10283F)',
    shadow: '#081626',
  },
  {
    slug: 'speak',
    title: 'Speak',
    description: 'Roleplay: bakery, trains, colleagues',
    Icon: Mic,
    tint: 'linear-gradient(180deg, #8C3A2A, #4A1D14)',
    shadow: '#2E110B',
  },
  {
    slug: 'read',
    title: 'Read & listen',
    description: 'Graded stories with tap-to-translate',
    Icon: BookOpen,
    tint: 'linear-gradient(180deg, #7A2754, #3F132B)',
    shadow: '#260B1A',
  },
  {
    slug: 'write',
    title: 'Write',
    description: 'Mini journal with corrections',
    Icon: PenLine,
    tint: 'linear-gradient(180deg, #2E5E2A, #173015)',
    shadow: '#0C1C0B',
  },
] as const;

export type PracticeSlug = (typeof PRACTICE_SECTIONS)[number]['slug'];

export function findSection(slug: string) {
  return PRACTICE_SECTIONS.find((s) => s.slug === slug) ?? null;
}
