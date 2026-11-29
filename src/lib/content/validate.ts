import { CEFR_LEVELS, POS_VALUES, TOPICS, type VocabEntry } from './types';
import { fold, matchKey, NO_PLURAL, PLURAL_ONLY } from './normalize';

/*
 * Automatic checks that every entry must pass before the DB is seeded.
 * Each check returns a short reason; an entry is valid when there are none.
 */

/** Devanagari letters + spaces + basic punctuation. No Latin, no digits. */
const DEVANAGARI_ONLY = /^[ऀ-ॿ\s.,;:!?()'"“”‘’\-–—/]*$/;
/** Filler that old import scripts wrote into Hindi fields. */
const HINDI_PLACEHOLDERS = ['पाठ्यक्रम', 'संदर्भ में सीखें'];
/** Filler / meta text that must never appear as content. */
const PLACEHOLDER_TEXT = /official Goethe example|course vocabulary|\btodo\b|lorem ipsum|placeholder|^\s*[-–—]\s*$|\bN\/A\b|\?\?\?/i;

/** Separable verb prefixes: "an|rufen" → "Ich rufe dich an." */
const SEPARABLE_PREFIXES = [
  'zurück', 'zusammen', 'weiter', 'statt', 'teil', 'fest', 'fern', 'heraus', 'herein', 'herunter', 'hinaus',
  'hinein', 'vorbei', 'weg', 'los', 'mit', 'nach', 'vor', 'zu', 'ab', 'an', 'auf', 'aus', 'bei', 'ein', 'her',
  'hin', 'um', 'dabei', 'kennen', 'spazieren', 'sauber', 'frei', 'kaputt', 'leid', 'fertig', 'radfahren',
];

/** Very irregular forms that no stem rule can find. */
const IRREGULAR: Record<string, string[]> = {
  sein: ['bin', 'bist', 'ist', 'sind', 'seid', 'war', 'warst', 'waren', 'wart', 'gewesen', 'wäre', 'wären', 'sei'],
  haben: ['habe', 'hast', 'hat', 'haben', 'habt', 'hatte', 'hattest', 'hatten', 'hätte', 'hätten', 'gehabt'],
  werden: ['werde', 'wirst', 'wird', 'werden', 'wurde', 'wurden', 'würde', 'würden', 'geworden'],
  wissen: ['weiß', 'weißt', 'wusste', 'gewusst'],
  tun: ['tue', 'tust', 'tut', 'tat', 'getan'],
  gehen: ['ging', 'gingen', 'gegangen'],
  stehen: ['stand', 'gestanden'],
  mögen: ['mag', 'magst', 'mochte', 'möchte', 'möchtest', 'möchten', 'gemocht'],
  können: ['kann', 'kannst', 'konnte', 'könnte'],
  müssen: ['muss', 'musst', 'musste'],
  dürfen: ['darf', 'darfst', 'durfte'],
  wollen: ['will', 'willst', 'wollte'],
  sollen: ['soll', 'sollst', 'sollte'],
  ein: ['ein', 'eine', 'einen', 'einem', 'einer', 'eines'],
  gern: ['gern', 'gerne', 'lieber', 'am liebsten'],
  viel: ['viel', 'viele', 'mehr', 'meisten'],
  gut: ['gut', 'besser', 'am besten'],
  ich: ['ich', 'mich', 'mir', 'meine'],
  du: ['du', 'dich', 'dir'],
  er: ['er', 'ihn', 'ihm'],
  sie: ['sie', 'ihr', 'ihnen'],
  wir: ['wir', 'uns'],
  ihr: ['ihr', 'euch'],
  man: ['man'],
};

function words(s: string): string[] {
  return fold(s).split(' ').filter(Boolean);
}

/** Verb root for stem matching: "anrufen" → "anruf", "sammeln" → "samm", "sich freuen" → "freu". */
function verbRoot(lemma: string): string {
  const w = fold(lemma.replace(/^sich\s+/, ''));
  return w.replace(/(eln|ern)$/, (m) => m.slice(0, 1)).replace(/(en|n)$/, '');
}

/** e → i / ie stem change (sehen → sieht, nehmen → nimmt, geben → gibt, essen → isst). */
function stemVariants(root: string): string[] {
  const out = new Set([root]);
  const i = root.lastIndexOf('e');
  if (i >= 0) {
    out.add(root.slice(0, i) + 'i' + root.slice(i + 1));
    out.add(root.slice(0, i) + 'ie' + root.slice(i + 1));
    out.add(root.slice(0, i) + 'i' + root.slice(i + 1).replace(/^(.)/, '$1$1'));
  }
  return [...out].filter((r) => r.length >= 3);
}

function tokenMatchesRoot(token: string, roots: string[]): boolean {
  return roots.some((r) => token.includes(r) || (r.length >= 5 && token.includes(r.slice(0, -1))));
}

/**
 * Does the sentence contain the word (or a correct inflected / split form)?
 *   sein → ist, anrufen → "ruft … an", Bruder → Brüder, fahren → gefahren, gut → besser
 */
export function exampleHasWord(entry: Pick<VocabEntry, 'german' | 'pos' | 'forms' | 'plural'>, sentence: string, hint?: string): boolean {
  const toks = words(sentence);
  if (toks.length === 0) return false;
  const lemma = entry.german.replace(/^sich\s+/, '').replace(/\s*\(.*?\)/g, '').trim();
  const lemmaWords = words(lemma);
  const joined = ` ${toks.join(' ')} `;

  // 1. Whole lemma (or multi-word phrase) appears
  if (lemmaWords.length > 0 && joined.includes(` ${lemmaWords.join(' ')}`)) return true;
  if (lemmaWords.length > 1) {
    // Phrases: every content word (≥3 letters) appears somewhere, inflected or not
    const content = lemmaWords.filter((w) => w.length >= 3);
    const wordIn = (w: string) =>
      toks.some((t) => t.includes(w.slice(0, Math.max(3, w.length - 2)))) ||
      (IRREGULAR[w] ?? []).some((f) => toks.includes(fold(f))); // "weh tun" → "tut weh"
    if (content.length && content.every(wordIn)) return true;
  }

  // 2. Listed forms (official verb forms, plural), each form's words must appear
  const forms = [...(entry.forms ?? []), ...(entry.plural && entry.plural !== NO_PLURAL && entry.plural !== PLURAL_ONLY ? [entry.plural] : [])];
  for (const f of forms) {
    const fw = words(f.replace(/^(hat|ist|hat\/ist|ist\/hat)\s+/, '').replace(/\bsich\b/, ''));
    if (fw.length && fw.every((w) => toks.includes(w))) return true;
  }

  // 3. Irregular table
  const irr = IRREGULAR[fold(lemma)];
  if (irr && irr.some((f) => joined.includes(` ${fold(f)} `))) return true;

  // 4. Stem match (adjective endings, noun cases, regular verb forms, ge-participles)
  const single = lemmaWords.length === 1 ? lemmaWords[0] : null;
  if (single) {
    if (entry.pos === 'verb') {
      const prefix = SEPARABLE_PREFIXES.find((p) => single.startsWith(fold(p)) && single.length > fold(p).length + 2);
      if (prefix) {
        const rest = verbRoot(single.slice(fold(prefix).length));
        const roots = stemVariants(rest);
        // split: "Ich rufe dich an."  or together: "anrufen", "angerufen", "anzurufen"
        if (toks.includes(fold(prefix)) && toks.some((t) => tokenMatchesRoot(t, roots))) return true;
        if (toks.some((t) => t.startsWith(fold(prefix)) && tokenMatchesRoot(t.slice(fold(prefix).length), roots))) return true;
      }
      if (toks.some((t) => tokenMatchesRoot(t, stemVariants(verbRoot(single))))) return true;
      // Very short verbs ("üben"): the root is too short to search for, so match whole forms.
      const short = verbRoot(single);
      if (short.length < 3 && toks.some((t) => ['e', 'st', 't', 'en', 'te', 'ten'].some((end) => t === short + end || t === `ge${short}${end}`))) return true;
    } else {
      const root = single.length > 4 ? single.slice(0, single.length - (single.length > 6 ? 2 : 1)) : single;
      if (toks.some((t) => t.startsWith(root) || (single.length >= 5 && t.includes(single.slice(0, -1))))) return true;
      // Compounds: "Anschluss" in "Telefonanschluss"
      if (single.length >= 5 && toks.some((t) => t.includes(single))) return true;
    }
  }

  // 5. Gemini's hint: the exact form it used, which must really be in the sentence
  //    and must be related to the lemma (shares a 3+ letter root, or a listed form).
  if (hint) {
    const hw = words(hint).filter((w) => w !== 'sich');
    const allIn = hw.length > 0 && hw.every((w) => toks.includes(w));
    const root = verbRoot(single ?? lemma);
    const related = hw.some((w) => stemVariants(root).some((r) => w.includes(r.slice(0, Math.max(3, r.length - 2)))));
    if (allIn && related) return true;
  }
  return false;
}

export function isDevanagariOnly(s: string): boolean {
  return DEVANAGARI_ONLY.test(s);
}

/** All problems with one entry (empty array = valid). */
export function validateEntry(e: VocabEntry): string[] {
  const errs: string[] = [];
  if (!e.id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.id)) errs.push('bad id');
  if (!e.german?.trim()) errs.push('missing german');
  if (!POS_VALUES.includes(e.pos)) errs.push(`bad pos "${e.pos}"`);
  if (!CEFR_LEVELS.includes(e.level)) errs.push(`bad level "${e.level}"`);
  if (!Number.isInteger(e.rank) || e.rank < 0) errs.push('bad rank');

  if (e.pos === 'noun') {
    if (!e.article || !['der', 'die', 'das'].includes(e.article)) errs.push('noun without der/die/das');
    if (!e.plural?.trim()) errs.push('noun without plural (or "no plural")');
  } else if (e.article) {
    errs.push('article on a non-noun');
  }

  if (!e.english?.trim()) errs.push('missing english');
  for (const [k, v] of [['english', e.english], ['example_de', e.example_de], ['example_en', e.example_en], ['ch_note', e.ch_note]] as const) {
    if (v && PLACEHOLDER_TEXT.test(v)) errs.push(`placeholder text in ${k}`);
  }

  for (const [k, v] of [['hindi', e.hindi], ['hindi_bridge', e.hindi_bridge]] as const) {
    if (!v) continue;
    if (!isDevanagariOnly(v)) errs.push(`${k} has non-Devanagari text`);
    if (HINDI_PLACEHOLDERS.some((p) => v.includes(p)) || v.trim() === 'शब्द') errs.push(`${k} is placeholder text`);
  }

  if (!e.example_de?.trim()) errs.push('missing example_de');
  if (!e.example_en?.trim()) errs.push('missing example_en');
  if (e.example_de && !exampleHasWord(e, e.example_de, e.example_form)) errs.push('example_de does not contain the word');

  if (!Array.isArray(e.topics) || e.topics.length === 0) errs.push('no topic');
  else if (e.topics.some((t) => !(TOPICS as readonly string[]).includes(t))) errs.push('unknown topic');
  return errs;
}

/** Checks a whole set: per-entry problems + duplicate ids + duplicate words. */
export function validateAll(entries: VocabEntry[]): { id: string; errors: string[] }[] {
  const out: { id: string; errors: string[] }[] = [];
  const ids = new Map<string, number>();
  const words = new Map<string, string>();
  for (const e of entries) ids.set(e.id, (ids.get(e.id) ?? 0) + 1);
  for (const e of entries) {
    const errors = validateEntry(e);
    if ((ids.get(e.id) ?? 0) > 1) errors.push('duplicate id');
    // Plural in the key: "die Bank" (Bänke, bench) and "die Bank" (Banken, bank) are two words.
    const key = `${matchKey(e.german, e.article)}|${e.pos}|${e.plural ?? ''}|${e.source === 'ch-layer' ? 'ch' : 'std'}`;
    const prev = words.get(key);
    if (prev && prev !== e.id) errors.push(`duplicate of ${prev}`);
    else words.set(key, e.id);
    if (errors.length) out.push({ id: e.id, errors });
  }
  return out;
}
