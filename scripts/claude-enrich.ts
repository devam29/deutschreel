/*
 * Lets Claude (instead of Gemini) fill the enrichment cache, in batches.
 *
 *   npx tsx scripts/claude-enrich.ts status
 *   npx tsx scripts/claude-enrich.ts next 50          # words that have no answer yet
 *   npx tsx scripts/claude-enrich.ts save batch.txt   # validate + append answers
 *   npx tsx scripts/claude-enrich.ts fix fixes.txt    # change fields of saved answers
 *   npx tsx scripts/claude-enrich.ts show 12 13       # saved answers, by word number
 *
 * Answer lines (one word per line, "#" starts a comment line):
 *   NR|pos|english|hindi|topics|core|example_en|key=value|…
 *   NR|drop=reason                       (not a real word: leave it out)
 * Fix lines:  NR|key=value|…   (an empty value clears the field)
 *
 * keys: pos, e(english), h(hindi), t(topics), n(core), x(example_en),
 *       b(hindi_bridge), d(example_de), f(word as used in the example),
 *       c(ch_note), p(plural when the list has none), v(verb forms a;b;c),
 *       lv(level, Swiss words), rd=1(replace the official example with d),
 *       po(plural correction), g(spelling correction), art(article correction),
 *       vf(verb forms correction a;b;c)
 *
 * Only answers that pass validation are saved; the rest stay "pending".
 * Every saved line is on disk immediately, so an interrupted run resumes here.
 */
import fs from 'node:fs';
import { validateEntry } from '../src/lib/content/validate';
import { POS_VALUES, type Pos } from '../src/lib/content/types';
import {
  buildCandidates, cache, DEFERRED_LISTS, hashOf, itemInput, loadCache, saveToCache, toEntry,
  type Candidate, type GeminiItem,
} from './vocab-pipeline';

const BY = { model: 'claude-sonnet-5-5', source: 'claude' as const };

const POS_SHORT: Record<string, Pos> = {
  n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb', prep: 'preposition', conj: 'conjunction',
  pron: 'pronoun', art: 'article', num: 'numeral', part: 'particle', int: 'interjection', phr: 'phrase',
};

loadCache();
const LIST_ORDER = ['a1', 'a2', 'ch'];
const candidates = buildCandidates()
  .candidates.filter((c) => !DEFERRED_LISTS.includes(c.list))
  .sort((a, b) => LIST_ORDER.indexOf(a.list) - LIST_ORDER.indexOf(b.list) || a.order - b.order);
const byOrder = new Map(candidates.map((c) => [c.order, c]));
const saved = (c: Candidate) => cache.get(hashOf(itemInput(c)));
const pending = () => candidates.filter((c) => !saved(c));

function status() {
  for (const list of LIST_ORDER) {
    const all = candidates.filter((c) => c.list === list);
    const done = all.filter(saved);
    const claude = done.filter((c) => saved(c)!.author === 'claude').length;
    console.log(`${list.toUpperCase()}: ${done.length}/${all.length} done (${done.length - claude} Gemini, ${claude} Claude)`);
  }
  console.log(`pending: ${pending().length}`);
}

function describe(c: Candidate): string {
  const parts = [`${c.order} ${c.list} ${c.article ? `${c.article} ` : ''}${c.german}`];
  if (c.article) parts.push(`pl:${c.plural ?? '?'}`);
  if (!c.article && c.forms.length === 0 && c.posHint === 'verb') parts.push('v:?');
  if (c.list === 'ch') parts.push(`std:${c.standardGerman ?? '-'}${c.dialect ? ' (dialect)' : ''}`);
  if (c.regionalNote) parts.push(`region:${c.regionalNote}`);
  if (c.swissEquivalent) parts.push(`CH:${c.swissEquivalent}`);
  if (c.chosenExample) parts.push(`ex:${c.chosenExample}`);
  else if (c.examples.length) parts.push(`ex?:${c.examples.slice(0, 2).join(' / ')}`);
  else parts.push('ex:NONE');
  return parts.join(' ~ ');
}

/** "key=value" pairs → changes to a cached answer. */
function applyFields(item: GeminiItem, fields: string[]): string | null {
  for (const field of fields) {
    const eq = field.indexOf('=');
    if (eq < 0) return `bad field "${field}"`;
    const k = field.slice(0, eq).trim();
    const v = field.slice(eq + 1).trim();
    if (k === 'pos') item.pos = POS_SHORT[v] ?? v;
    else if (k === 'e') item.english = v;
    else if (k === 'h') item.hindi = v;
    else if (k === 't') item.topics = v.split(',').map((t) => t.trim()).filter(Boolean);
    else if (k === 'n') item.core = Number(v);
    else if (k === 'x') item.example_en = v;
    else if (k === 'b') item.hindi_bridge = v;
    else if (k === 'd') item.example_de = v;
    else if (k === 'f') item.example_form = v;
    else if (k === 'c') item.ch_note = v;
    else if (k === 'p') item.plural = v;
    else if (k === 'v') item.forms = v.split(';').map((t) => t.trim()).filter(Boolean);
    else if (k === 'lv') item.level = v;
    else if (k === 'rd') item.replace_example = v === '1';
    else if (k === 'po') item.plural_fix = v;
    else if (k === 'g') item.german_fix = v;
    else if (k === 'art') item.article_fix = v as GeminiItem['article_fix'];
    else if (k === 'vf') item.forms_fix = v.split(';').map((t) => t.trim()).filter(Boolean);
    else if (k === 'drop') item.drop = v;
    else return `unknown key "${k}"`;
  }
  return null;
}

function problemsOf(c: Candidate, item: GeminiItem): string[] {
  if (item.drop) return [];
  const errs: string[] = [];
  if (!POS_VALUES.includes(item.pos as Pos)) errs.push(`bad pos "${item.pos}"`);
  if (!(item.core >= 1 && item.core <= 5)) errs.push('core must be 1-5');
  const entry = toEntry(c, { ...item, author: 'claude' });
  errs.push(...validateEntry({ ...entry, id: 'x' }));
  if (entry.pos === 'verb' && !entry.forms?.length && !c.german.includes(' ')) errs.push('verb without forms (v=)');
  // A new sentence must really be used: when the list has its own, "rd=1" is required.
  const own = item.example_de?.trim();
  if (item.author === undefined && own && c.chosenExample && !item.replace_example && own !== c.chosenExample)
    errs.push('d= is ignored without rd=1 (the official sentence would be used)');
  return errs;
}

function write(file: string, mode: 'save' | 'fix') {
  let ok = 0;
  const bad: string[] = [];
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const cells = line.split('|');
    const c = byOrder.get(Number(cells[0]));
    if (!c) {
      bad.push(`${cells[0]}: unknown word number`);
      continue;
    }
    const old = saved(c);
    let item: GeminiItem = {
      key: c.key, pos: c.posHint ?? '', english: '', hindi: '', hindi_bridge: '', plural: '', forms: [], topics: [],
      core: 3, example_de: '', example_en: '', example_form: '', ch_note: '',
    };
    let fields = cells.slice(1);
    if (mode === 'fix') {
      if (!old) {
        bad.push(`${c.order} ${c.german}: nothing saved yet (use save)`);
        continue;
      }
      const { author: _author, ...rest } = old;
      item = { ...rest };
    } else if (!cells[1]?.startsWith('drop=')) {
      const [pos, english, hindi, topics, core, exampleEn, ...extra] = fields;
      if (exampleEn === undefined) {
        bad.push(`${c.order} ${c.german}: line has too few columns`);
        continue;
      }
      fields = [`pos=${pos}`, `e=${english}`, `h=${hindi}`, `t=${topics}`, `n=${core}`, `x=${exampleEn}`, ...extra];
    }
    const err = applyFields(item, fields);
    const errs = err ? [err] : problemsOf(c, item);
    if (errs.length) {
      bad.push(`${c.order} ${c.german}: ${errs.join('; ')}`);
      continue;
    }
    // A correction of a Gemini answer is a Claude row too (the later row wins).
    saveToCache(hashOf(itemInput(c)), itemInput(c), item, BY);
    ok += 1;
  }
  console.log(`saved ${ok}, rejected ${bad.length}`);
  for (const b of bad) console.log(`  ✗ ${b}`);
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'next') {
  const n = Number(rest[0] ?? 50);
  const todo = pending();
  console.log(`# pending ${todo.length}; showing ${Math.min(n, todo.length)}`);
  for (const c of todo.slice(0, n)) console.log(describe(c));
} else if (cmd === 'save' || cmd === 'fix') {
  write(rest[0], cmd);
  console.log(`pending: ${pending().length}`);
} else if (cmd === 'show') {
  for (const a of rest) {
    const c = byOrder.get(Number(a));
    if (c) console.log(describe(c), '\n  ', JSON.stringify(saved(c)));
  }
} else {
  status();
}
