import type { SkipCounts, WordCardData } from './types';

/*
 * Quality filter for words in a mission (step 4 will rebuild the word list;
 * until then we simply skip broken items). Each item gets ONE skip reason,
 * checked in this order.
 */

export interface LexiconRow {
  id: number;
  cefr_level: string;
  item_type: string;
  german_text: string;
  article_or_pos: string;
  plural_form: string;
  english_meaning: string;
  hindi_devanagari: string;
  example_sentence_de: string;
  example_sentence_en: string;
  source_pdf: string | null;
  /** Step 4 content: Swiss usage note from content/vocab (empty for old items). */
  ch_note?: string;
  /** Main topic of a content word ("essen", "verkehr" …), used to mix new words. */
  topic?: string | null;
  /** Friday's correction cards (source_pdf 'friday'). */
  fix_wrong?: string;
  fix_note?: string;
  fix_type?: string;
  /** Stable id from content/vocab. */
  content_id?: string | null;
  /** Kind of word ("noun", "verb" …). */
  pos?: string;
  /** From the memory state, for review cards. */
  repetitions?: number;
}

export type SkipReason = keyof SkipCounts;

export function emptySkipCounts(): SkipCounts {
  return {
    hindiPlaceholder: 0,
    templateScript: 0,
    exampleMissingWord: 0,
    brokenMeaning: 0,
    placeholderExample: 0,
    duplicate: 0,
  };
}

const ARTICLE_RE = /^(der|die|das)\s+/i;

/** Fold umlauts/ß and lowercase, so "Brüder" matches "bruder". */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss');
}

/**
 * Does the example sentence actually contain the word? Uses a simple stem
 * (drop -en / -n / -e) so "fahren" matches "fährt" and "Ecke" matches "Ecken".
 * Strict on purpose: irregular forms (sein → ist) and split verbs
 * (anrufen → rufe … an) do not match and are skipped.
 */
export function exampleContainsWord(german: string, example: string): boolean {
  if (!example.trim()) return false;
  const head = german
    .replace(ARTICLE_RE, '')
    .replace(/^sich\s+/i, '')
    .replace(/[()!?.,;:"'„“]/g, ' ')
    .trim();
  const tokens = head.split(/[\s/]+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) return false;
  const longest = tokens.reduce((a, b) => (b.length > a.length ? b : a));
  let stem = fold(longest);
  for (const suffix of ['en', 'n', 'e']) {
    if (stem.endsWith(suffix) && stem.length - suffix.length >= 3) {
      stem = stem.slice(0, -suffix.length);
      break;
    }
  }
  return fold(example).includes(stem);
}

/** Abbreviations or stubs that are not real meanings ("Sg.", "Course vocabulary: April"). */
export function isBrokenMeaning(english: string): boolean {
  const e = english.trim();
  if (e.length < 2) return true;
  if (/^(sg|pl|m|f|n|nom|akk|dat|gen)\.?$/i.test(e)) return true;
  if (/^course vocabulary/i.test(e)) return true;
  return false;
}

/**
 * Filler text the old import scripts wrote instead of a real example:
 * "to open — official Goethe example", "From <file>.pdf", "I need the Sg. today.",
 * and the matching fake German "Ich brauche den … heute." / "Ich lerne der … aus meinem Kurs."
 */
export function isPlaceholderExample(de: string, en: string): boolean {
  if (/official goethe example|^course vocabulary|^from .+\.pdf$|^i need the (sg|pl|pi)\.? today/i.test(en.trim())) return true;
  if (/^ich (brauche|lerne) (den|die|das|der) .+ (heute|aus meinem kurs)\.?$/i.test(de.trim())) return true;
  return false;
}

/** Strict check for NEW words: any problem → skip (step 4 will fix the list). */
export function skipReason(row: LexiconRow): SkipReason | null {
  if (/[A-Za-z]/.test(row.hindi_devanagari)) return 'hindiPlaceholder';
  if (row.source_pdf === 'expand-to-b1') return 'templateScript';
  if (isBrokenMeaning(row.english_meaning)) return 'brokenMeaning';
  if (isPlaceholderExample(row.example_sentence_de, row.example_sentence_en)) return 'placeholderExample';
  if (!exampleContainsWord(row.german_text, row.example_sentence_de)) return 'exampleMissingWord';
  return null;
}

/**
 * Lenient check for REVIEWS: Dev is already learning these, and a skipped
 * review would stay "due" forever. Only truly broken items are skipped;
 * smaller problems are hidden on the card instead (see toWordCard).
 */
export function reviewSkipReason(row: LexiconRow): SkipReason | null {
  if (row.source_pdf === 'expand-to-b1') return 'templateScript';
  if (isBrokenMeaning(row.english_meaning)) return 'brokenMeaning';
  return null;
}

/* ---------- CH (Swiss) notes ---------- */

const CH_WORDS: Record<string, string> = {
  fahrrad: 'In Switzerland people say das Velo.',
  fahrkarte: 'In Switzerland: das Billett (SBB uses it everywhere).',
  'straßenbahn': 'In Zürich it is simply das Tram (neuter in CH!).',
  krankenhaus: 'In Switzerland: das Spital.',
  'bürgersteig': 'In Switzerland: das Trottoir.',
  parken: 'In Switzerland: parkieren.',
  'brötchen': 'In Zürich bakeries: das Brötli or das Weggli.',
  handy: 'Older Swiss people may still say das Natel.',
  'frühstück': 'Swiss German dialect: Zmorge.',
  grillen: 'In Switzerland: grillieren.',
};

export function chNoteFor(german: string): string | null {
  const head = german.replace(ARTICLE_RE, '').trim().toLowerCase();
  if (CH_WORDS[head]) return CH_WORDS[head];
  if (/ß/.test(german)) return 'Swiss spelling never uses ß: write "ss" instead.';
  return null;
}

/* ---------- Row → card ---------- */

/**
 * Plural for display. Simple suffix shorthand is expanded ("-en" on
 * "Toilette" → "die Toiletten"); anything with an umlaut mark or unusual
 * form is shown as stored, because guessing would teach a wrong word.
 */
export function formatPlural(word: string, plural: string): string {
  const p = plural.trim();
  if (!p || p === '-' || /^(–|—)$/.test(p)) return '';
  if (p === 'plural only') return '';
  if (p === 'no plural') return 'no plural';
  const m = p.match(/^-(e|en|n|er|s|nen)$/);
  if (m) return `die ${word}${m[1]}`;
  // Step 4 content stores the full plural: "Ärzte" → "die Ärzte"
  if (/^[A-ZÄÖÜ][^\s]*$/.test(p)) return `die ${p}`;
  if (/^die\s+/i.test(p)) return p;
  return `Plural: ${p}`;
}

export function toWordCard(row: LexiconRow): WordCardData {
  if (row.source_pdf === 'friday') {
    // A whole corrected sentence: no article split, no example, no Hindi.
    return {
      itemId: row.id,
      german: row.german_text.trim(),
      article: null,
      plural: '',
      english: row.english_meaning.trim(),
      hindi: null,
      exampleDe: '',
      exampleEn: '',
      chNote: null,
      level: row.cefr_level,
      fix: { wrong: row.fix_wrong ?? '', note: row.fix_note ?? '', type: row.fix_type || undefined },
    };
  }
  const m = row.german_text.trim().match(ARTICLE_RE);
  const article = (m ? m[1].toLowerCase() : null) as WordCardData['article'];
  const hindi = row.hindi_devanagari.trim();
  const german = row.german_text.replace(ARTICLE_RE, '').trim();
  const exampleOk =
    !isPlaceholderExample(row.example_sentence_de, row.example_sentence_en) &&
    exampleContainsWord(row.german_text, row.example_sentence_de);
  return {
    itemId: row.id,
    german,
    article,
    plural: article ? formatPlural(german, row.plural_form) : '',
    english: row.english_meaning.trim(),
    hindi: hindi && !/[A-Za-z]/.test(hindi) ? hindi : null,
    // Hide examples that are filler or don't contain the word (reviews are not skipped for this).
    exampleDe: exampleOk ? row.example_sentence_de.trim() : '',
    exampleEn: exampleOk ? row.example_sentence_en.trim() : '',
    chNote: row.ch_note?.trim() || chNoteFor(row.german_text),
    level: row.cefr_level,
    ...(row.pos ? { pos: row.pos } : {}),
  };
}
