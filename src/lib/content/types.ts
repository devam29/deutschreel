/*
 * One vocabulary entry in content/vocab/*.json (the source of truth; the DB is
 * seeded from these files). Field names follow the step 4 brief.
 */

export type CefrLevel = 'A1.1' | 'A1.2' | 'A2.1' | 'A2.2' | 'B1';
export const CEFR_LEVELS: CefrLevel[] = ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1'];

export type Pos =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'preposition'
  | 'conjunction'
  | 'pronoun'
  | 'article'
  | 'numeral'
  | 'particle'
  | 'interjection'
  | 'phrase';

export const POS_VALUES: Pos[] = [
  'noun', 'verb', 'adjective', 'adverb', 'preposition', 'conjunction', 'pronoun',
  'article', 'numeral', 'particle', 'interjection', 'phrase',
];

/** Topic tags (a fixed set, so Path/Practice can group by them later). */
export const TOPICS = [
  'alltag', 'person', 'familie', 'wohnen', 'essen', 'einkaufen', 'verkehr', 'reisen',
  'arbeit', 'uni', 'schule', 'gesundheit', 'behörden', 'geld', 'freizeit', 'kommunikation',
  'medien', 'zeit', 'wetter', 'natur', 'kleidung', 'körper', 'gefühle', 'gesellschaft',
  'grammatik',
] as const;
export type Topic = (typeof TOPICS)[number];

export interface VocabEntry {
  /** Stable slug, e.g. "arzt", "anrufen", "bank-2". Never changes once published. */
  id: string;
  /** Lemma without the article: "Arzt", "anrufen", "sich anmelden", "zum Beispiel". */
  german: string;
  article: 'der' | 'die' | 'das' | null;
  /** Nouns: the plural form, or "no plural" / "plural only". Other words: null. */
  plural: string | null;
  pos: Pos;
  level: CefrLevel;
  topics: Topic[];
  english: string;
  /** Devanagari meaning (optional, may be ""). */
  hindi: string;
  /** Devanagari memory bridge — ONLY a real cognate or strong hook, else "". */
  hindi_bridge: string;
  example_de: string;
  example_en: string;
  /** 1 = the most basic word of its level (missions teach in this order). */
  rank: number;
  /** Where Swiss usage differs (optional, may be ""). */
  ch_note: string;
  /** "goethe-a1" | "goethe-a2" | "goethe-b1" | "ch-layer". */
  source: string;
  /** Verb forms from the official list (or the enrichment for A1): "ruft an", "rief an", "hat angerufen". */
  forms?: string[];
  /** The word exactly as used in example_de, e.g. "rufe … an" (for checks + highlighting). */
  example_form?: string;
  /** Where the example sentence came from. */
  example_source?: 'goethe' | 'gemini' | 'claude';
  /** For Swiss words: the Standard German equivalent ("Fahrrad" for "Velo"). */
  standard_german?: string;
}
