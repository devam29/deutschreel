/*
 * Builds content/vocab/{a1,a2,b1,ch}.json from the official Goethe lists.
 *
 *   1. raw/goethe-*.json (from scripts/extract-goethe.py) → parse headwords
 *   2. dedupe across levels (A1 wins), share plurals/verb forms between lists
 *   3. pick the official example sentence that really contains the word
 *   4. take english, hindi, hindi_bridge, example_en, topics, a "how basic" score
 *      (and example_de where the list has none) from the answer cache
 *   5. split A1 → A1.1/A1.2 and A2 → A2.1/A2.2, give stable ids
 *   6. validate everything
 *   7. write the JSON files + content/vocab/build-report.json
 *
 * The cache (content/vocab/cache/gemini-items.jsonl) is filled by
 * scripts/claude-enrich.ts, or by Gemini when run with --gemini.
 * B1 is deferred: it is not enriched and b1.json stays empty.
 *
 * Usage:
 *   npx tsx scripts/build-content.ts                 # build from the cache, no API calls
 *   npx tsx scripts/build-content.ts --gemini        # ask Gemini for words missing in the cache
 *   npx tsx scripts/build-content.ts --gemini --max-batches 1 --concurrency 2 --delay 4000
 */
import fs from 'node:fs';
import path from 'node:path';
import { config as loadEnv } from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { assignIds } from '../src/lib/content/ids';
import { validateAll, validateEntry } from '../src/lib/content/validate';
import { POS_VALUES, TOPICS, type VocabEntry } from '../src/lib/content/types';
import {
  buildCandidates, cache, CACHE_DIR, DEFERRED_LISTS, hashOf, itemInput, loadCache, saveToCache, toEntry, VOCAB,
  type Candidate, type GeminiItem, type ListName,
} from './vocab-pipeline';

loadEnv({ path: '.env.local', quiet: true });
loadEnv({ quiet: true });

/* ------------------------------------------------------------------ setup */

const CALL_LOG = path.join(CACHE_DIR, 'gemini-calls.jsonl');

const MODEL = process.env.GEMINI_FLASH_MODEL || 'gemini-3.8-flash';
const BATCH_SIZE = 40;

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const opt = (name: string, def: number) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : def;
};
const DRY = flag('dry');
/** Without this flag no API call is ever made. */
const USE_GEMINI = flag('gemini');
const MAX_BATCHES = opt('max-batches', Infinity);
const TARGET_CONCURRENCY = opt('concurrency', 2);
const BASE_DELAY = opt('delay', 3000);
let concurrency = TARGET_CONCURRENCY;
let delayMs = BASE_DELAY;
/** Answers in a row without "busy"; after 5 we may go back to the target concurrency. */
let calmStreak = 0;


/* ------------------------------------------------------------ gemini (only with --gemini) */

const SYSTEM = `You are a meticulous German teacher (native-level German, fluent Hindi and English) writing flashcards for Dev:
Indian, mother tongue Hindi, studies in English at ETH, lives in Zürich (Switzerland), learning German A2 → B1.
Return ONLY the JSON object described by the schema, one result for EVERY input key.

Field rules:
- pos: one of ${POS_VALUES.join(', ')}. A word with an article is a noun. Fixed expressions ("zum Beispiel", "Auf Wiedersehen") are phrase.
- english: short learner gloss. Verbs as "to …". Max 2 senses separated by "; ". No explanations, no brackets unless needed.
- hindi: the natural everyday Hindi meaning, Devanagari script ONLY (no Latin letters, no transliteration, no English in brackets, no digits). "" if there is no natural Hindi word.
- hindi_bridge: Devanagari ONLY. Fill it ONLY when there is a GENUINE link a Hindi speaker can feel:
  (a) a real Indo-European cognate that sounds similar (Name ↔ नाम, neu ↔ नया, Nase ↔ नासिका, Tür ↔ द्वार, drei ↔ तीन, Mutter ↔ माता), or
  (b) the same international word used in everyday Hindi (Bus ↔ बस, Hotel ↔ होटल, Computer ↔ कंप्यूटर).
  Write only the Hindi hook word(s), max 4 words. Otherwise "" — most words (about 90%) MUST have "". Never invent sound-alikes, never explain.
- plural: nouns only. If plural_official is given, return it unchanged unless it is clearly wrong. Otherwise the correct plural without article, or "no plural" if the noun is normally used only in the singular, or "plural only". Non-nouns: "".
- forms: verbs only and only if forms_official is empty: [3rd person singular present, 3rd person Präteritum, Perfekt with hat/ist], e.g. ["ruft an","rief an","hat angerufen"]. Otherwise [].
- topics: 1–2 from: ${TOPICS.join(', ')}. Function words (pronouns, articles, prepositions, conjunctions, particles) → "grammatik".
- core: 1–5, how basic/frequent this word is for an adult learner at this level. 1 = survival word of week one (ich, sein, Wasser, heute, danke), 3 = normal, 5 = rare or specialised for the level.
- example_de: if example_de is given in the input, return "" (we keep the official sentence). If it is null, write ONE natural, simple sentence at the input level that contains the word; a Zürich/Swiss setting is welcome (Tram, SBB, Migros, ETH, Wohnung) but use Standard German spelling. For Swiss words (level "CH") write a natural Swiss sentence with Swiss spelling (ss instead of ß).
- example_en: natural English translation of the example sentence (the given one, or yours).
- example_form: the word exactly as it appears in that example sentence; for split verbs both parts with " … " (e.g. "ruft … an").
- ch_note: only if usage in Switzerland really differs FOR THIS EXACT WORD (Swiss people commonly use another word for this same thing, another gender, or another meaning). Short English, e.g. "In Switzerland: das Velo." Never mention other words' Swiss forms. Use regional_note when given. Swiss spelling ss for ß is NOT a reason. Otherwise "".
- level (only for input level "CH"): the CEFR level a learner in Zürich would meet this word: A1.1, A1.2, A2.1, A2.2 or B1.`;

const ITEM_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    key: { type: Type.STRING },
    pos: { type: Type.STRING, enum: POS_VALUES as string[] },
    english: { type: Type.STRING },
    hindi: { type: Type.STRING },
    hindi_bridge: { type: Type.STRING },
    plural: { type: Type.STRING },
    forms: { type: Type.ARRAY, items: { type: Type.STRING } },
    topics: { type: Type.ARRAY, items: { type: Type.STRING, enum: [...TOPICS] } },
    core: { type: Type.INTEGER },
    example_de: { type: Type.STRING },
    example_en: { type: Type.STRING },
    example_form: { type: Type.STRING },
    ch_note: { type: Type.STRING },
    level: { type: Type.STRING },
  },
  required: ['key', 'pos', 'english', 'hindi', 'hindi_bridge', 'plural', 'forms', 'topics', 'core', 'example_de', 'example_en', 'example_form', 'ch_note'],
};
const RESPONSE_SCHEMA = { type: Type.OBJECT, properties: { items: { type: Type.ARRAY, items: ITEM_SCHEMA } }, required: ['items'] };

const usage = { calls: 0, failedCalls: 0, prompt: 0, output: 0, thoughts: 0, retries: 0 };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function callGemini(ai: GoogleGenAI, inputs: ReturnType<typeof itemInput>[], label: string): Promise<GeminiItem[]> {
  const prompt = `Input items (${inputs.length}):\n${JSON.stringify(inputs)}`;
  for (let attempt = 1; ; attempt++) {
    const t0 = Date.now();
    try {
      const res = await ai.models.generateContent({
        model: MODEL,
        contents: prompt,
        config: {
          systemInstruction: SYSTEM,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.2,
          thinkingConfig: { thinkingBudget: 2048 },
        },
      });
      usage.calls += 1;
      calmStreak += 1;
      if (calmStreak >= 5 && concurrency < TARGET_CONCURRENCY) {
        concurrency = TARGET_CONCURRENCY;
        delayMs = BASE_DELAY;
        console.log(`  ↑ Google answered ${calmStreak} times in a row: back to ${concurrency} parallel request(s)`);
      }
      const u = res.usageMetadata;
      usage.prompt += u?.promptTokenCount ?? 0;
      usage.output += u?.candidatesTokenCount ?? 0;
      usage.thoughts += u?.thoughtsTokenCount ?? 0;
      fs.appendFileSync(CALL_LOG, `${JSON.stringify({ at: new Date().toISOString(), label, n: inputs.length, sec: (Date.now() - t0) / 1000, usage: u })}\n`);
      const parsed = JSON.parse(res.text ?? '{}') as { items?: GeminiItem[] };
      return parsed.items ?? [];
    } catch (e) {
      const status = (e as { status?: number }).status ?? 0;
      const msg = e instanceof Error ? e.message : String(e);
      const retryable = status === 429 || status >= 500 || /fetch failed|ECONNRESET|ETIMEDOUT|socket|JSON|network|timeout/i.test(msg);
      // "Busy" and network errors never give up (unattended overnight run): they just wait.
      // Real errors (bad request, bad key) give up so the run can't loop forever.
      // A used-up quota does not come back in minutes: stop instead of looping all night.
      const quotaGone = /exceeded your current quota/i.test(msg);
      if (quotaGone) concurrency = 0;
      if (!retryable || quotaGone || attempt >= 300) {
        usage.failedCalls += 1;
        console.error(`  ✗ ${label}: giving up after ${attempt} tries (${status} ${msg.slice(0, 120)})`);
        return [];
      }
      usage.retries += 1;
      // Slow down instead of switching models: 1 request at a time, longer gaps.
      if (status === 429 || status === 503) {
        calmStreak = 0;
        concurrency = 1;
        delayMs = Math.min(30_000, Math.max(delayMs, 8000));
      }
      const hinted = /retry in ([\d.]+)s/i.exec(msg)?.[1];
      const wait = hinted ? Number(hinted) * 1000 + 2000 : Math.min(300_000, 15_000 * 2 ** (attempt - 1));
      console.warn(`  … ${label}: ${status || 'error'} (${msg.slice(0, 80)}), waiting ${Math.round(wait / 1000)}s (try ${attempt})`);
      await sleep(wait);
    }
  }
}

/** Sends every candidate that has no cached answer yet, in batches of 40. */
async function enrich(cands: Candidate[], repairs = new Map<string, { previous: GeminiItem; errors: string[] }>(), label = 'enrich') {
  const todo = cands.filter((c) => !cache.has(hashOf(itemInput(c, repairs.get(c.key)))));
  const batches: Candidate[][] = [];
  for (let i = 0; i < todo.length; i += BATCH_SIZE) batches.push(todo.slice(i, i + BATCH_SIZE));
  const limited = batches.slice(0, MAX_BATCHES === Infinity ? undefined : MAX_BATCHES);
  console.log(`${label}: ${cands.length} words, ${cands.length - todo.length} cached, ${todo.length} to ask → ${limited.length} batch(es)${limited.length < batches.length ? ` (limited from ${batches.length})` : ''}`);
  if (!USE_GEMINI || DRY || limited.length === 0) return;
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY!.trim() });

  let next = 0;
  let done = 0;
  const worker = async (w: number) => {
    while (next < limited.length && concurrency > 0) {
      if (w >= concurrency) {
        await sleep(2000); // concurrency was lowered after a 429/503: this worker pauses
        if (next >= limited.length) return;
        continue;
      }
      const b = limited[next++];
      const inputs = b.map((c) => itemInput(c, repairs.get(c.key)));
      const out = await callGemini(ai, inputs, `${label} ${next}/${limited.length}`);
      const byKey = new Map(out.map((o) => [o.key, o]));
      let got = 0;
      for (let i = 0; i < b.length; i++) {
        const o = byKey.get(b[i].key);
        if (o) {
          saveToCache(hashOf(inputs[i]), inputs[i], o, { model: MODEL });
          got += 1;
        }
      }
      done += 1;
      console.log(`  ✓ ${label} batch ${done}/${limited.length}: ${got}/${b.length} words`);
      await sleep(delayMs);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, concurrency) }, (_, i) => worker(i)));
}

/* --------------------------------------------------------------- stable ids */

/** The files as they are now: their ids are already in the database. */
function publishedEntries(): VocabEntry[] {
  return ['a1.json', 'a2.json', 'b1.json', 'ch.json'].flatMap((f) => {
    const p = path.join(VOCAB, f);
    return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, 'utf8')) as VocabEntry[]) : [];
  });
}

/* ------------------------------------------------------------------ main */

async function main() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  loadCache();
  const all = buildCandidates();
  const { dropped, merged } = all;
  const candidates = all.candidates.filter((c) => !DEFERRED_LISTS.includes(c.list));
  const deferred = all.candidates.length - candidates.length;
  const byList = (l: ListName) => all.candidates.filter((c) => c.list === l).length;
  console.log(`candidates: A1 ${byList('a1')}, A2 ${byList('a2')}, B1 ${byList('b1')}, CH ${byList('ch')} (merged duplicates: ${merged}, dropped: ${dropped.length})`);
  console.log(`official example found for ${candidates.filter((c) => c.chosenExample).length}/${candidates.length}`);
  console.log(`B1 deferred (not enriched yet): ${deferred} words. Building ${candidates.length}.`);
  if (USE_GEMINI) console.log(`model: ${MODEL}`);

  await enrich(candidates);

  // Merge what we have; repair rounds for entries that fail validation
  const repairs = new Map<string, { previous: GeminiItem; errors: string[] }>();
  let entries: (VocabEntry & { _score: number; _order: number; _key: string })[] = [];
  const missing: string[] = [];
  for (let round = 0; round <= 2; round++) {
    entries = [];
    missing.length = 0;
    for (const c of candidates) {
      const g = cache.get(hashOf(itemInput(c, repairs.get(c.key)))) ?? cache.get(hashOf(itemInput(c)));
      if (!g) {
        missing.push(c.key);
        continue;
      }
      if (!g.drop) entries.push({ ...toEntry(c, g), _key: c.key });
    }
    if (round === 2 || DRY || !USE_GEMINI) break;
    const bad = entries
      .map((e) => ({ e, errs: validateEntry({ ...e, id: 'x' }).filter((x) => x !== 'bad id') }))
      .filter((x) => x.errs.length > 0);
    if (bad.length === 0) break;
    for (const { e, errs } of bad) {
      const c = candidates.find((k) => k.key === e._key)!;
      const prev = cache.get(hashOf(itemInput(c, repairs.get(c.key)))) ?? cache.get(hashOf(itemInput(c)))!;
      // An official example that our checker can't match: let Gemini write a new one.
      if (errs.includes('example_de does not contain the word') && c.chosenExample) c.chosenExample = null;
      repairs.set(c.key, { previous: prev, errors: errs });
    }
    await enrich(candidates.filter((c) => repairs.has(c.key)), repairs, `repair ${round + 1}`);
  }

  // Level split inside A1 and A2: lower half of the score → .1, upper half → .2
  for (const [list, lo, hi] of [['goethe-a1', 'A1.1', 'A1.2'], ['goethe-a2', 'A2.1', 'A2.2']] as const) {
    const group = entries.filter((e) => e.source === list).sort((a, b) => a._score - b._score || a._order - b._order);
    group.forEach((e, i) => (e.level = i < Math.ceil(group.length / 2) ? lo : hi));
  }

  // Rank inside each level: most basic first (same score → list order)
  for (const lv of ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1']) {
    for (const src of ['goethe-a1', 'goethe-a2', 'goethe-b1', 'ch-layer']) {
      entries
        .filter((e) => e.level === lv && e.source === src)
        .sort((a, b) => a._score - b._score || a._order - b._order)
        .forEach((e, i) => (e.rank = i + 1));
    }
  }

  assignIds(entries, publishedEntries());

  // Final validation: only valid entries are written
  const problems = validateAll(entries);
  const badIds = new Set(problems.map((p) => p.id));
  const good = entries.filter((e) => !badIds.has(e.id));
  const strip = ({ _score, _order, _key, ...rest }: (typeof entries)[number]) => rest; // eslint-disable-line @typescript-eslint/no-unused-vars
  const files: Record<string, VocabEntry[]> = {
    'a1.json': good.filter((e) => e.source === 'goethe-a1').map(strip),
    'a2.json': good.filter((e) => e.source === 'goethe-a2').map(strip),
    'b1.json': good.filter((e) => e.source === 'goethe-b1').map(strip),
    'ch.json': good.filter((e) => e.source === 'ch-layer').map(strip),
  };
  const levelOrder = ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1'];
  // Never write the final files while words are still waiting for Gemini: the app seeds
  // whatever is in content/vocab/*.json, and a half list must never reach Dev's DB.
  const complete = missing.length === 0;
  if (!complete && !DRY) console.log(`NOT writing content files: ${missing.length} words are not enriched yet (see scripts/claude-enrich.ts).`);
  if (!DRY && complete) {
    for (const [name, list] of Object.entries(files)) {
      list.sort((a, b) => levelOrder.indexOf(a.level) - levelOrder.indexOf(b.level) || a.id.localeCompare(b.id, 'de'));
      fs.writeFileSync(path.join(VOCAB, name), `${JSON.stringify(list, null, 1)}\n`);
    }
    fs.writeFileSync(path.join(VOCAB, 'rejected.json'), `${JSON.stringify(problems.map((p) => ({ ...p, entry: entries.find((e) => e.id === p.id) && strip(entries.find((e) => e.id === p.id)!) })), null, 1)}\n`);
  }

  const count = (l: VocabEntry[], lv: string) => l.filter((e) => e.level === lv).length;
  const droppedInReview = candidates
    .map((c) => ({ c, g: cache.get(hashOf(itemInput(c))) }))
    .filter((x) => x.g?.drop)
    .map((x) => ({ list: x.c.list, word: x.c.german, why: x.g!.drop }));
  const report = {
    builtAt: new Date().toISOString(),
    b1: { status: 'not enriched yet', wordsWaiting: deferred, raw: 'content/vocab/raw/goethe-b1.json' },
    candidates: candidates.length,
    droppedInReview,
    droppedAtParse: dropped,
    mergedDuplicates: merged,
    notEnrichedYet: missing.length,
    rejectedByValidation: problems.length,
    written: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, v.length])),
    perLevel: Object.fromEntries(levelOrder.map((lv) => [lv, good.filter((e) => e.level === lv && e.source !== 'ch-layer').length])),
    chPerLevel: Object.fromEntries(levelOrder.map((lv) => [lv, count(files['ch.json'], lv)])),
    examples: Object.fromEntries(['goethe', 'gemini', 'claude'].map((k) => [k, good.filter((e) => e.example_source === k).length])),
    hindiBridges: good.filter((e) => e.hindi_bridge).length,
    chNotes: good.filter((e) => e.ch_note && e.source !== 'ch-layer').length,
    thisRun: usage,
  };
  if (!DRY && complete) fs.writeFileSync(path.join(VOCAB, 'build-report.json'), `${JSON.stringify(report, null, 1)}\n`);
  const { droppedAtParse, ...short } = report;
  console.log(JSON.stringify({ ...short, droppedAtParse: droppedAtParse.length }, null, 1));
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
