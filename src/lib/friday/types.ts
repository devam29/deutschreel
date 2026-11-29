/* Shapes shared by Friday's server code and screens. Safe to import in the browser. */

export type QuietMode = 'normal' | 'fewer' | 'off';
export const QUIET_MODES: QuietMode[] = ['normal', 'fewer', 'off'];

export type Trigger =
  | 'same-mistake'
  | 'five-streak'
  | 'hesitation'
  | 'life-word'
  | 'after-break'
  | 'late-night'
  | 'mission-complete';

export type Strictness = 'gentle' | 'reminder' | 'firm';

/** 1st mistake gentle, 2nd a reminder, 3rd and later firm. */
export function strictnessFor(count: number): Strictness {
  if (count >= 3) return 'firm';
  if (count === 2) return 'reminder';
  return 'gentle';
}

export type ChatMode = 'chat' | 'explain' | 'roleplay' | 'write-check';

export type QuickChip = 'slower' | 'hindi' | 'english' | 'example';

export const QUICK_CHIPS: { id: QuickChip; label: string }[] = [
  { id: 'slower', label: 'Say it slower' },
  { id: 'hindi', label: 'Explain in Hindi' },
  { id: 'english', label: 'English please' },
  { id: 'example', label: 'Give me an example' },
];

/** One piece of a reply. German pieces get a speaker button. */
export interface Line {
  lang: 'de' | 'en' | 'hi';
  text: string;
}

export interface ChatTurn {
  role: 'dev' | 'friday';
  text: string;
}

export interface Fix {
  wrong: string;
  right: string;
  reason: string;
  type: string;
  /** Set after saving: how this mistake entered the reviews. */
  saved?: 'word' | 'card' | null;
  /** How often this kind of mistake has happened, including now. */
  count?: number;
  strictness?: Strictness;
  /** Short text to type when strictness is firm. */
  typeThis?: string;
}

export interface Scene {
  id: string;
  title: string;
  place: string;
  setting: string;
  role: string;
  register: string;
  opening: { de: string; en: string };
}

export interface CardSummary {
  missionId: number;
  stepIndex: number;
  /** Set when the card is one grammar answer ("Why?"). */
  answerId?: number;
  /** Short label, e.g. "die Miete" or "Dative after mit". */
  title: string;
  /** Everything Friday needs to explain it. */
  detail: string;
}

export interface FridayReply {
  /** false = a static fallback line (no AI answer). */
  ai: boolean;
  lines: Line[];
  fixes?: Fix[];
  /** write-check only: the whole corrected text. */
  corrected?: string;
  /** Said once when a budget cap is reached. */
  notice?: string;
  model?: string;
}

export interface MemoryFact {
  id: number;
  fact: string;
  source: string;
  createdAt: string;
}
