/*
 * Shared by scripts/build-content.ts (builds the JSON files) and
 * scripts/claude-enrich.ts (writes enrichment batches into the same cache).
 * Both must compute exactly the same word list and cache keys.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { matchKey, NO_PLURAL, parseHead, PLURAL_ONLY, type ParsedHead } from '../src/lib/content/normalize';
import { exampleHasWord } from '../src/lib/content/validate';
import { POS_VALUES, TOPICS, type CefrLevel, type Pos, type Topic, type VocabEntry } from '../src/lib/content/types';

export const VOCAB = path.join(process.cwd(), 'content', 'vocab');
const RAW = path.join(VOCAB, 'raw');
export const CACHE_DIR = path.join(VOCAB, 'cache');
/** The name is historical: it holds every enrichment answer (Gemini and Claude). */
export const CACHE_FILE = path.join(CACHE_DIR, 'gemini-items.jsonl');

/**
 * Fixed part of every cache key. It is NOT "which model is in use": changing
 * GEMINI_FLASH_MODEL must never make the saved answers invisible.
 */
const CACHE_KEY_MODEL = 'gemini-3.8-flash';
export const PROMPT_VERSION = 'v1';

/** Word lists that are extracted but not enriched yet (never seeded). */
export const DEFERRED_LISTS: ListName[] = ['b1'];

export type ListName = 'a1' | 'a2' | 'b1' | 'ch';
const LIST_LEVEL: Record<ListName, string> = { a1: 'A1', a2: 'A2', b1: 'B1', ch: 'CH' };

/* --------------------------------------------------------- 1. candidates */

interface RawEntry {
  head: string;
  forms: string[];
  examples: string[];
  page: number;
}

export interface Candidate {
  key: string; // stable per word: "a1|der|arzt|Ärzte"
  list: ListName;
  order: number;
  german: string;
  article: 'der' | 'die' | 'das' | null;
  plural: string | null;
  posHint: Pos | null;
  forms: string[];
  examples: string[];
  chosenExample: string | null;
  regionalNote: string | null;
  swissEquivalent: string | null;
  standardGerman: string | null;
  dialect: boolean;
  topicHint: Topic | null;
}

function cleanExample(s: string): string {
  return s
    .replace(/^\d+\.\s*/, '') // "1. Ich …"
    .replace(/\s+/g, ' ')
    .replace(/WiIlst/g, 'Willst') // typo in the A1 PDF
    .trim();
}

function guessPos(p: ParsedHead, forms: string[]): Pos | null {
  if (p.article) return 'noun';
  if (forms.length) return 'verb';
  const w = p.german.replace(/^sich\s+/, '');
  if (p.reflexive) return 'verb';
  if (/^[a-zäöüß]+(en|ern|eln)$/.test(w) && w.length > 4) return 'verb';
  if (/\s/.test(w)) return 'phrase';
  return null; // Gemini decides
}

function loadRaw(list: 'a1' | 'a2' | 'b1'): RawEntry[] {
  return JSON.parse(fs.readFileSync(path.join(RAW, `goethe-${list}.json`), 'utf8'));
}

export function buildCandidates() {
  const dropped: { list: string; head: string; why: string }[] = [];
  const all: Candidate[] = [];
  let order = 0;
  for (const list of ['a1', 'a2', 'b1'] as const) {
    for (const r of loadRaw(list)) {
      const p = parseHead(r.head);
      if (!p) {
        dropped.push({ list, head: r.head, why: 'not a word (notes, prefixes, layout leftovers)' });
        continue;
      }
      const regions = p.regions ?? [];
      const swissOnly = regions.includes('CH') && !regions.includes('D');
      const austriaOnly = regions.length > 0 && regions.every((x) => x === 'A');
      if (austriaOnly) {
        dropped.push({ list, head: r.head, why: 'Austrian only' });
        continue;
      }
      const forms = r.forms.map((f) => f.trim()).filter(Boolean);
      all.push({
        key: '',
        list: swissOnly ? 'ch' : list,
        order: order++,
        german: p.german,
        article: p.article,
        plural: p.plural,
        posHint: guessPos(p, forms),
        forms,
        examples: r.examples.map(cleanExample).filter((e) => e.length > 3 && !e.includes('→')),
        chosenExample: null,
        regionalNote: p.regionalNote,
        swissEquivalent: p.swissEquivalent,
        standardGerman: p.standardEquivalent,
        dialect: false,
        topicHint: null,
      });
    }
  }

  // Swiss seed list
  const seed = JSON.parse(fs.readFileSync(path.join(RAW, 'ch-seed.json'), 'utf8')) as {
    words: { german: string; article: Candidate['article']; standard: string; topic: Topic; dialect?: boolean }[];
  };
  for (const w of seed.words) {
    all.push({
      key: '',
      list: 'ch',
      order: order++,
      german: w.german,
      article: w.article,
      plural: null,
      posHint: w.article ? 'noun' : null,
      forms: [],
      examples: [],
      chosenExample: null,
      regionalNote: null,
      swissEquivalent: null,
      standardGerman: w.standard,
      dialect: Boolean(w.dialect),
      topicHint: w.topic,
    });
  }

  // Dedupe: a word keeps its LOWEST level; higher lists donate missing plural/forms/examples.
  const byKey = new Map<string, Candidate>();
  const kept: Candidate[] = [];
  let merged = 0;
  for (const c of all) {
    const k = `${c.list === 'ch' ? 'ch' : 'std'}|${matchKey(c.german, c.article)}`;
    const prev = byKey.get(k);
    if (prev) {
      // Same list + different plural = a real homograph ("die Bank": Bänke / Banken)
      const homograph = prev.list === c.list && prev.plural && c.plural && prev.plural !== c.plural;
      if (!homograph) {
        if (!prev.plural && c.plural) prev.plural = c.plural;
        if (prev.forms.length === 0 && c.forms.length) prev.forms = c.forms;
        prev.examples.push(...c.examples.filter((e) => !prev.examples.includes(e)));
        prev.regionalNote ??= c.regionalNote;
        prev.swissEquivalent ??= c.swissEquivalent;
        prev.standardGerman ??= c.standardGerman;
        prev.topicHint ??= c.topicHint;
        merged += 1;
        continue;
      }
    }
    byKey.set(k, c);
    kept.push(c);
  }

  // Word groups (days, months, numbers, colours …). Appended AFTER the lists above, so
  // no existing word changes. A word already in A1/A2/CH is left alone.
  const groups = JSON.parse(fs.readFileSync(path.join(RAW, 'goethe-wortgruppen.json'), 'utf8')) as Record<
    'a1' | 'a2',
    [string, Candidate['article'], string | null, Topic][]
  >;
  for (const list of ['a1', 'a2'] as const) {
    for (const [german, article, plural, topic] of groups[list]) {
      const k = `std|${matchKey(german, article)}`;
      const prev = byKey.get(k);
      if (prev && prev.list !== 'b1') continue;
      const c: Candidate = {
        key: '', list, order: order++, german, article, plural,
        posHint: article ? 'noun' : null,
        forms: [], examples: prev?.examples ?? [], chosenExample: null,
        regionalNote: null, swissEquivalent: null, standardGerman: null, dialect: false, topicHint: topic,
      };
      // The word belongs to A1/A2, so the later B1 copy goes.
      if (prev) kept.splice(kept.indexOf(prev), 1);
      byKey.set(k, c);
      kept.push(c);
    }
  }

  // Words printed inside a bracketed headword ("(aus)tauschen"). Appended last, same rule.
  const bracketed = JSON.parse(fs.readFileSync(path.join(RAW, 'goethe-klammerwoerter.json'), 'utf8')) as {
    words: { list: 'a1' | 'a2'; german: string; article: Candidate['article']; plural: string | null; pos: Pos; topic: Topic; forms: string[]; examples: string[] }[];
  };
  for (const w of bracketed.words) {
    const k = `std|${matchKey(w.german, w.article)}`;
    const prev = byKey.get(k);
    if (prev && prev.list !== 'b1') continue;
    const c: Candidate = {
      key: '', list: w.list, order: order++, german: w.german, article: w.article, plural: w.plural, posHint: w.pos,
      forms: w.forms, examples: [...w.examples, ...(prev?.examples ?? [])], chosenExample: null,
      regionalNote: null, swissEquivalent: null, standardGerman: null, dialect: false, topicHint: w.topic,
    };
    if (prev) kept.splice(kept.indexOf(prev), 1);
    byKey.set(k, c);
    kept.push(c);
  }

  // Stable keys + the official example that really contains the word
  for (const c of kept) {
    c.key = `${c.list}|${c.article ?? ''}|${c.german}|${c.plural ?? ''}`;
    const tries: Pos[] = c.posHint ? [c.posHint] : ['verb', 'adjective'];
    c.chosenExample =
      c.examples.find((ex) => tries.some((pos) => exampleHasWord({ german: c.german, pos, forms: c.forms, plural: c.plural }, ex))) ?? null;
  }
  return { candidates: kept, dropped, merged };
}

/* ------------------------------------------------------------ 2. cache */

export interface GeminiItem {
  key: string;
  pos: string;
  english: string;
  hindi: string;
  hindi_bridge: string;
  plural: string;
  forms: string[];
  topics: string[];
  core: number;
  example_de: string;
  example_en: string;
  example_form: string;
  ch_note: string;
  level?: string;
  /* Manual corrections (used by Claude's review) */
  /** Use example_de even though the official list has a sentence. */
  replace_example?: boolean;
  plural_fix?: string;
  german_fix?: string;
  article_fix?: 'der' | 'die' | 'das';
  /** Replaces the verb forms, whatever the official list says. */
  forms_fix?: string[];
  /** Not a real vocabulary word (extraction leftover): leave it out, with the reason. */
  drop?: string;
  /** Who wrote the answer (taken from the cache row). */
  author?: 'gemini' | 'claude';
}

export function itemInput(c: Candidate, repair?: { previous: GeminiItem; errors: string[] }) {
  return {
    key: c.key,
    word: c.article ? `${c.article} ${c.german}` : c.german,
    level: LIST_LEVEL[c.list],
    pos_hint: c.posHint,
    plural_official: c.plural,
    forms_official: c.forms,
    example_de: c.chosenExample,
    regional_note: c.regionalNote,
    ...(c.list === 'ch' ? { standard_german: c.standardGerman, dialect: c.dialect } : {}),
    ...(repair ? { previous_answer: repair.previous, problems_to_fix: repair.errors } : {}),
  };
}

export function hashOf(x: unknown): string {
  return crypto.createHash('sha1').update(`${CACHE_KEY_MODEL}|${PROMPT_VERSION}|${JSON.stringify(x)}`).digest('hex');
}

// Per-word cache (append-only JSONL: a crash never loses finished words; a later line wins)
export const cache = new Map<string, GeminiItem>();
export function loadCache() {
  cache.clear();
  if (!fs.existsSync(CACHE_FILE)) return;
  for (const line of fs.readFileSync(CACHE_FILE, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line) as { hash: string; source?: 'claude'; output: GeminiItem };
      cache.set(row.hash, { ...row.output, author: row.source ?? 'gemini' });
    } catch {
      /* a half-written last line from a crash: ignore */
    }
  }
}
export function saveToCache(hash: string, input: unknown, output: GeminiItem, by: { model: string; source?: 'claude' }) {
  const row = { hash, model: by.model, ...(by.source ? { source: by.source } : {}), v: PROMPT_VERSION, input, output };
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.appendFileSync(CACHE_FILE, `${JSON.stringify(row)}\n`);
  cache.set(hash, { ...output, author: by.source ?? 'gemini' });
}

/* ------------------------------------------------- 3. merge + level split */

const FUNCTION_POS: Pos[] = ['pronoun', 'article', 'preposition', 'conjunction', 'numeral', 'particle', 'interjection'];
const BASIC_TOPICS: Topic[] = ['person', 'familie', 'essen', 'einkaufen', 'wohnen', 'zeit', 'alltag', 'kommunikation', 'grammatik'];

/**
 * How early a word should come inside its Goethe level (lower = earlier).
 * Gemini's "core" score (1 = survival word … 5 = rare), minus 1 for function
 * words, minus 0.5 for everyday basic topics. The lower half of A1 is A1.1,
 * the upper half A1.2 (same for A2).
 */
export function splitScore(core: number, pos: Pos, topics: Topic[]): number {
  let s = Math.min(5, Math.max(1, core || 3));
  if (FUNCTION_POS.includes(pos)) s -= 1;
  if (topics.some((t) => BASIC_TOPICS.includes(t))) s -= 0.5;
  return s;
}

function cleanTopics(ts: string[] | undefined, hint: Topic | null): Topic[] {
  const ok = (ts ?? []).filter((t): t is Topic => (TOPICS as readonly string[]).includes(t)).slice(0, 2);
  if (hint && !ok.includes(hint)) ok.unshift(hint);
  return ok.slice(0, 2);
}

/** Some B1 headwords leave list punctuation behind (", CH: Rente", "-"). */
function cleanStandard(s: string | null): string {
  return (s ?? '').replace(/^[,;\s-]*(CH:\s*)?/, '').trim();
}

/**
 * Official verb forms, cleaned. The PDF columns sometimes leak neighbouring text
 * into them ("steht auf", "aus"), so a list is only trusted when it has 2-3
 * plain forms and ends with the perfect ("hat …" / "ist …"). Else: undefined.
 */
export function cleanForms(raw: string[]): string[] | undefined {
  const parts = raw.join('|').replace(/\/\|/g, '/').split(/\||,\s*/).map((f) => f.trim()).filter(Boolean);
  const plain = parts.every((f) => /^(?:(?:hat|ist|hat\/ist|ist\/hat) )?[a-zäöüß]+(?:[ /][a-zäöüß]+){0,3}$/.test(f));
  const endsInPerfect = /^(hat|ist|hat\/ist|ist\/hat) /.test(parts[parts.length - 1] ?? '');
  return parts.length >= 2 && parts.length <= 3 && plain && endsInPerfect ? parts : undefined;
}

/** The Goethe lists print "(sich) ärgern … hat geärgert": a learner needs "hat sich geärgert". */
export function reflexiveForm(form: string): string {
  if (/\bsich\b/.test(form)) return form;
  const perfect = /^(?:hat\/ist|ist\/hat|hat|ist) (.+)$/.exec(form);
  if (perfect) return `hat sich ${perfect[1]}`;
  const [verb, ...rest] = form.split(' ');
  return [verb, 'sich', ...rest].join(' ');
}

function verbForms(c: Candidate, g: GeminiItem, reflexive: boolean): string[] {
  const own = (g.forms ?? []).map((f) => f.trim()).filter(Boolean);
  const forms = g.forms_fix?.length ? g.forms_fix : (cleanForms(c.forms) ?? own);
  return reflexive ? forms.map(reflexiveForm) : forms;
}

export function toEntry(c: Candidate, g: GeminiItem): VocabEntry & { _score: number; _order: number } {
  const article = g.article_fix ?? c.article;
  const german = g.german_fix?.trim() || c.german;
  const pos: Pos = article ? 'noun' : POS_VALUES.includes(g.pos as Pos) ? (g.pos as Pos) : (c.posHint ?? 'phrase');
  const plural = pos === 'noun' ? g.plural_fix?.trim() || c.plural || g.plural?.trim() || null : null;
  const officialEx = g.replace_example ? null : c.chosenExample;
  const topics = cleanTopics(g.topics, c.topicHint);
  let level: CefrLevel = 'B1';
  // B1 is not enriched yet, so Swiss words stay within A1–A2 (they must be learnable).
  if (c.list === 'ch') level = (['A1.1', 'A1.2', 'A2.1', 'A2.2'].includes(g.level ?? '') ? g.level : 'A2.2') as CefrLevel;
  let chNote = (g.ch_note ?? '').trim();
  if (!chNote && c.swissEquivalent) chNote = `In Switzerland: ${c.swissEquivalent}.`;
  if (c.list === 'ch' && c.dialect && !/dialect|Swiss German/i.test(chNote)) {
    chNote = `${chNote ? `${chNote} ` : ''}Swiss German (dialect): spoken, not written.`.trim();
  }
  return {
    id: '',
    rank: 0,
    german,
    article: pos === 'noun' ? article : null,
    plural: plural === 'no plural' ? NO_PLURAL : plural === 'plural only' ? PLURAL_ONLY : plural,
    pos,
    level,
    topics,
    english: (g.english ?? '').trim(),
    hindi: (g.hindi ?? '').trim(),
    hindi_bridge: (g.hindi_bridge ?? '').trim(),
    example_de: officialEx ?? (g.example_de ?? '').trim(),
    example_en: (g.example_en ?? '').trim(),
    ch_note: chNote,
    source: c.list === 'ch' ? 'ch-layer' : `goethe-${c.list}`,
    ...(pos === 'verb' ? { forms: verbForms(c, g, german.startsWith('sich ')) } : {}),
    example_form: (g.example_form ?? '').trim(),
    example_source: officialEx || c.examples.includes((g.example_de ?? '').trim()) ? 'goethe' : (g.author ?? 'gemini'),
    ...(c.list === 'ch' && cleanStandard(c.standardGerman) ? { standard_german: cleanStandard(c.standardGerman) } : {}),
    _score: splitScore(Number(g.core), pos, topics),
    _order: c.order,
  };
}
