/*
 * Turns a headword exactly as printed in the Goethe lists into clean fields.
 *
 *   "der Arzt, -ä, e"        → german "Arzt", article "der", plural "Ärzte"
 *   "das Buch, ¨-er"         → "Buch", "das", "Bücher"
 *   "die Adresse,-en"        → "Adresse", "die", "Adressen"
 *   "das Brötchen, –"        → "Brötchen", "das", "Brötchen"   (same in plural)
 *   "das Praktikum, -a"      → "Praktikum", "das", "Praktika"
 *   "die Eltern (Pl.)"       → plural-only noun
 *   "das Fieber (Sg.)"       → "no plural"
 *   "(sich) anmelden"        → verb "sich anmelden" (reflexive)
 *   "all-", "jed-"           → "alle", "jeder" (the list prints stems)
 * Regional markers from the B1 list: (D), (A), (CH), "(D, A) → CH: Tram".
 */

export type Article = 'der' | 'die' | 'das';

export interface ParsedHead {
  /** The raw regional note from the list, e.g. "(D, A) → CH: Perron" (input for ch_note). */
  regionalNote: string | null;
  german: string; // lemma without article, e.g. "Arzt", "sich anmelden", "zum Beispiel"
  article: Article | null;
  /** Second article for nouns like "der/das Blog" (rare). */
  altArticle: Article | null;
  plural: string | null; // decoded plural, "no plural", "plural only", or null (= not in list)
  /** Where the word is used: null = everywhere; else e.g. ['D','A'] (not Swiss!) or ['CH']. */
  regions: string[] | null;
  /** "→ CH: Tram" in the list = the Swiss word for this. */
  swissEquivalent: string | null;
  /** "(CH) → D: Imbiss" = the Standard German word for a Swiss entry. */
  standardEquivalent: string | null;
  reflexive: boolean;
}

export const NO_PLURAL = 'no plural';
export const PLURAL_ONLY = 'plural only';

const ARTICLE_RE = /^(der|die|das)(?:\/(der|die|das))?\s+/;

/** Stems printed with a hyphen in the lists → the form learners actually meet. */
export const STEM_WORDS: Record<string, string> = {
  'all-': 'alle',
  'ander-': 'andere',
  'best-': 'beste',
  'dein-': 'dein',
  'dies-': 'dieser',
  'ein-': 'ein',
  'eigen-': 'eigene',
  'einzel-': 'einzeln',
  'euer-': 'euer',
  'geehrt-': 'geehrte',
  'ihr-': 'ihr',
  'jed-': 'jeder',
  'jen-': 'jener',
  'kein-': 'kein',
  'letzt-': 'letzte',
  'lieb-': 'lieb',
  'manch-': 'manche',
  'mein-': 'mein',
  'meist-': 'meiste',
  'nächst-': 'nächste',
  'sein-': 'sein',
  'solch-': 'solche',
  'unser-': 'unser',
  'welch-': 'welcher',
};

/** Fold for matching: lowercase, umlauts → base vowels, ß → ss, no punctuation. */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const withoutSich = (german: string) => german.replace(/^\(?sich\)?\s+/i, '').replace(/\s*\(sich\)$/i, '');

/**
 * "Is this the same word?": article + lemma (no "sich"). Umlauts COUNT:
 * drucken/drücken and schon/schön are different words. Only ß = ss (Swiss spelling).
 */
export function matchKey(german: string, article: string | null): string {
  const g = withoutSich(german)
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9äöü ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return `${article ?? ''}|${g}`;
}

/** Umlaut-blind key, for old imported cards that lost their umlauts. Use only when unambiguous. */
export function looseKey(german: string, article: string | null): string {
  return `${article ?? ''}|${fold(withoutSich(german))}`;
}

/** URL-safe id: "Arzt" → "arzt", "zum Beispiel" → "zum-beispiel", "Fußgängerzone" → "fussgaengerzone". */
export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Umlaut on the LAST a/o/u/au of the stem: Arzt → Ärzt, Haus → Häus, Flughafen → Flughäfen. */
export function umlaut(word: string): string {
  let i = -1;
  for (let k = word.length - 1; k >= 0; k--) {
    if ('aouAOU'.includes(word[k])) {
      i = k;
      break;
    }
  }
  if (i < 0) return word;
  const map: Record<string, string> = { a: 'ä', o: 'ö', u: 'ü', A: 'Ä', O: 'Ö', U: 'Ü' };
  // "au" is one sound: Haus → Häuser, Baum → Bäume (the a gets the umlaut, not the u)
  if ((word[i] === 'u' || word[i] === 'U') && i > 0 && (word[i - 1] === 'a' || word[i - 1] === 'A')) i -= 1;
  return word.slice(0, i) + map[word[i]] + word.slice(i + 1);
}

/**
 * Decodes the list's plural shorthand into the real plural.
 * Returns null if the code is not a plural code we understand.
 */
export function decodePlural(lemma: string, rawCode: string): string | null {
  // "-s/-en" → first option; normalise dashes, spaces, umlaut marks
  let code = rawCode
    .replace(/\(.*?\)/g, '') // "(A: ¨-e)"
    .split(/[;/]/)[0] // "-s/-en", "-; die Hörerin"
    .trim()
    .replace(/[–—]/g, '-')
    .replace(/[“”"]/g, '¨') // bad typesetting of the umlaut mark
    .replace(/\s+/g, '');
  if (!code) return null;
  // Full plural printed as a word: "Bauten", "Firmen", "Säle", "-Lexika"
  const full = code.replace(/^-/, '').split(',')[0];
  if (/^[A-ZÄÖÜ][a-zäöüß]+$/.test(full)) return full;
  if (code === '-') return lemma; // "das Brötchen, –": same as singular
  // Umlaut marks in all the shapes the three lists use: "-ä,e", "-Ä", "¨-e", "-¨e", "ä,er", "¨", "¨-"
  const um = /^(?:-?[äöüÄÖÜ]|¨-?|-¨)(?:,)?(.*)$/;
  const mu = code.match(um);
  if (mu) {
    const ending = mu[1].replace(/^-/, '');
    if (!/^(e|er|en|n|)$/.test(ending)) return null;
    return umlaut(lemma) + ending;
  }
  const m = code.match(/^-?([a-zäöüß]+)$/);
  if (!m) return null;
  const ending = m[1];
  // Latin/Greek endings: Praktikum, -a → Praktika; Museum, -een → Museen; Datum, -en → Daten; Thema, -en → Themen
  if (/um$/.test(lemma) && (ending === 'a' || ending === 'en' || ending === 'een')) {
    return lemma.replace(/um$/, ending === 'a' ? 'a' : 'en');
  }
  if (/a$/.test(lemma) && ending === 'en') return lemma.replace(/a$/, 'en'); // Thema → Themen, Firma → Firmen
  if (ending === 'een') return lemma.replace(/um$/, '') + 'een';
  // "die Adresse, -en": the e is already there → Adressen (not "Adresseen")
  if (/e$/.test(lemma) && ending.startsWith('e')) return lemma + ending.slice(1);
  return lemma + ending;
}

/** Parses one printed headword. Returns null for things that are not words (e.g. "z. B. Feierabend"). */
export function parseHead(rawHead: string): ParsedHead | null {
  let h = rawHead.replace(/\s+/g, ' ').trim();
  if (!h || /^\(?z\.\s?B\./.test(h) || /^\(?Bsp\./.test(h)) return null;

  // Regional markers and arrows: "der Bahnsteig, -e (D, A) → CH: Perron"
  let regions: string[] | null = null;
  let swissEquivalent: string | null = null;
  let standardEquivalent: string | null = null;
  const arrow = h.indexOf('→');
  let arrowPart = '';
  if (arrow >= 0) {
    arrowPart = h.slice(arrow + 1).trim();
    h = h.slice(0, arrow).trim();
  }
  const regionMatch = h.match(/\(((?:D|A|CH)(?:,\s*(?:D|A|CH))*)\)/);
  if (regionMatch) {
    regions = regionMatch[1].split(',').map((x) => x.trim());
    h = h.replace(regionMatch[0], '').trim();
  }
  if (arrowPart) {
    const ch = arrowPart.match(/CH:\s*([^;]+)/);
    if (ch) swissEquivalent = ch[1].trim();
    if (regions?.includes('CH') && !regions.includes('D')) {
      // Swiss entry: "(CH) → D, A: Hausmeister" / "(CH) → Briefumschlag; A: Kuvert"
      const first = arrowPart.split(';')[0].replace(/^(D|A)(,\s*(D|A))*:?\s*/, '').trim();
      standardEquivalent = first && first !== 'D' ? first : null;
    }
  }

  // Male/female or spelling pairs: "der Kollege, -n / die Kollegin, -nen", "die Disco, -s / die Disko"
  h = h.split(/\s\/\s|\/\s(?=(der|die|das)\s)/)[0].replace(/\/$/, '').trim();

  let reflexive = false;
  if (/^\(sich\)\s+/.test(h) || /\s\(sich\)$/.test(h)) {
    reflexive = true;
    h = h.replace(/^\(sich\)\s+/, '').replace(/\s\(sich\)$/, '').trim();
  } else if (/^sich\s+/.test(h)) {
    reflexive = true;
    h = h.replace(/^sich\s+/, '').trim();
  }

  let plural: string | null = null;
  let pluralFlag: string | null = null;
  if (/\((Sg|Sing)\.?\)/i.test(h)) {
    pluralFlag = NO_PLURAL;
    h = h.replace(/\((Sg|Sing)\.?\)/i, '').trim();
  }
  if (/\((Pl|pl|Plural)\.?\)/.test(h)) {
    pluralFlag = PLURAL_ONLY;
    h = h.replace(/\((Pl|pl|Plural)\.?\)/, '').trim();
  }

  const am = h.match(ARTICLE_RE);
  const article = (am ? am[1] : null) as Article | null;
  const altArticle = (am && am[2] ? am[2] : null) as Article | null;
  if (am) h = h.slice(am[0].length).trim();

  let german = h;
  if (article) {
    // "Arzt, -ä, e" → lemma "Arzt", code "-ä, e"
    const comma = h.indexOf(',');
    if (comma >= 0) {
      german = h.slice(0, comma).trim();
      const code = h.slice(comma + 1).trim().replace(/;$/, '');
      plural = decodePlural(german, code);
    }
    german = german.replace(/\s*\(.*?\)\s*$/, '').trim(); // "Grad (Celsius)"
  } else {
    if (STEM_WORDS[h]) german = STEM_WORDS[h];
    else if (/^[A-Za-zÄÖÜäöüß]+-$/.test(h)) return null; // word-formation notes: "Lieblings-", "Groß-", "zurück-"
    german = german.replace(/,$/, '').trim();
  }
  if (pluralFlag) plural = pluralFlag;
  if (!german || german.length > 40 || /^[-(]/.test(german)) return null;
  if (reflexive) german = `sich ${german}`;

  const regionalNote = regions || arrowPart ? `${regions ? `(${regions.join(', ')})` : ''}${arrowPart ? ` → ${arrowPart}` : ''}`.trim() : null;
  return { german, article, altArticle, plural, regions, swissEquivalent, standardEquivalent, reflexive, regionalNote };
}
