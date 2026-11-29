import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { words } from './check';
import { DRILL_TYPES, GRAMMAR_LEVELS, type Drill, type DrillType, type GrammarLevel, type Topic } from './types';
import type { MistakeType } from '@/lib/mistakes';

/*
 * Reads content/grammar/topics/NN-id.md (the source of truth, in git).
 *
 *   ---                      header: id, level, type, title, requires, old
 *   ## Explanation           plain text, at most 200 words
 *   ## Table: Title          | head | … |  then one line per row
 *   ## Rule                  one to three short lines
 *   ## Examples              - German. = English.
 *   ## Mistakes              - wrong => right :: why
 *   ## Hindi / ## CH         only where useful
 *   ## Drills                type | difficulty | prompt | english | answers | explanation
 *       answers: "a; b" (all accepted) · mc: "*right; wrong; wrong" · order: prompt is "tile / tile / …"
 */

export const GRAMMAR_DIR = () => path.join(process.cwd(), 'content', 'grammar');
export const DRILLS_PER_TOPIC = 20;
export const MAX_EXPLANATION_WORDS = 200;
/** At least this many drills of each type, so every topic is mixed. */
export const MIN_PER_TYPE: Record<DrillType, number> = { gap: 5, mc: 3, order: 2, transform: 2, fix: 2, translate: 2 };
const MISTAKE_TYPES: MistakeType[] = ['vocab', 'article', 'case', 'word order', 'verb', 'preposition', 'adjective', 'plural', 'spelling'];

export const drillId = (topicId: string, type: string, prompt: string, english = '') =>
  `${topicId}.${crypto.createHash('sha1').update(`${type}|${prompt}|${english}`).digest('hex').slice(0, 8)}`;

const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
const cells = (row: string) => row.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
const listItems = (s: string) => lines(s).map((l) => l.replace(/^-\s*/, ''));

export function parseDrill(topicId: string, line: string): Drill {
  const parts = line.split(' | ').map((p) => p.trim());
  if (parts.length !== 6) throw new Error(`${topicId}: a drill needs 6 columns separated by " | ": ${line}`);
  const [type, difficulty, prompt, english, answerText, explanation] = parts;
  if (!DRILL_TYPES.includes(type as DrillType)) throw new Error(`${topicId}: unknown drill type "${type}"`);
  const raw = answerText.split(';').map((a) => a.trim()).filter(Boolean);
  const drill: Drill = {
    id: drillId(topicId, type, prompt, english),
    topicId,
    type: type as DrillType,
    difficulty: Number(difficulty) as 1 | 2 | 3,
    prompt,
    english: english === '-' ? '' : english,
    answers: raw,
    explanation,
    vocab: [],
  };
  if (type === 'mc') {
    drill.options = raw.map((a) => a.replace(/^\*/, ''));
    drill.correct = raw.findIndex((a) => a.startsWith('*'));
    drill.answers = drill.correct >= 0 ? [drill.options[drill.correct]] : [];
    if (raw.filter((a) => a.startsWith('*')).length !== 1) throw new Error(`${topicId}: mark exactly one right option with * : ${line}`);
  }
  if (type === 'order') drill.tiles = prompt.split(' / ').map((t) => t.trim()).filter(Boolean);
  return drill;
}

export function parseTopic(text: string, fileName: string): Topic {
  const order = Number(/^(\d+)-/.exec(fileName)?.[1] ?? 0);
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text.replace(/\r\n/g, '\n'));
  if (!m) throw new Error(`${fileName}: missing the --- header`);
  const head: Record<string, string> = {};
  for (const l of lines(m[1])) {
    const i = l.indexOf(':');
    head[l.slice(0, i).trim()] = l.slice(i + 1).trim();
  }
  const csv = (v?: string) => (v ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const topic: Topic = {
    id: head.id,
    order,
    level: head.level as GrammarLevel,
    type: head.type as MistakeType,
    title: head.title,
    requires: csv(head.requires),
    oldIds: csv(head.old),
    explanation: '',
    tables: [],
    rule: '',
    examples: [],
    mistakes: [],
    hindi: '',
    ch: '',
    drills: [],
  };
  for (const section of m[2].split(/^## /m).slice(1)) {
    const nl = section.indexOf('\n');
    const name = section.slice(0, nl).trim();
    const body = section.slice(nl + 1).trim();
    if (name === 'Explanation') topic.explanation = body;
    else if (name.startsWith('Table:')) {
      const rows = lines(body).filter((l) => !/^\|?[\s|:-]+$/.test(l)).map(cells);
      topic.tables.push({ title: name.slice(6).trim(), head: rows[0] ?? [], rows: rows.slice(1) });
    } else if (name === 'Rule') topic.rule = body;
    else if (name === 'Examples') {
      topic.examples = listItems(body).map((l) => {
        const [de, ...en] = l.split(' = ');
        return { de: de.trim(), en: en.join(' = ').trim() };
      });
    } else if (name === 'Mistakes') {
      topic.mistakes = listItems(body).map((l) => {
        const [pair, why = ''] = l.split(' :: ');
        const [wrong, right = ''] = pair.split(' => ');
        return { wrong: wrong.trim(), right: right.trim(), why: why.trim() };
      });
    } else if (name === 'Hindi') topic.hindi = body;
    else if (name === 'CH') topic.ch = body;
    else if (name === 'Drills') topic.drills = lines(body).filter((l) => !l.startsWith('#')).map((l) => parseDrill(topic.id, l));
    else throw new Error(`${fileName}: unknown section "${name}"`);
  }
  return topic;
}

/** Everything wrong with one topic (empty = fine). `earlier` = ids of the topics before it. */
export function validateTopic(t: Topic, earlier: Set<string>): string[] {
  const e: string[] = [];
  if (!/^[a-z0-9-]+$/.test(t.id ?? '')) e.push('bad id');
  if (!GRAMMAR_LEVELS.includes(t.level)) e.push(`bad level "${t.level}"`);
  if (!MISTAKE_TYPES.includes(t.type)) e.push(`bad mistake type "${t.type}"`);
  if (!t.title) e.push('no title');
  for (const r of t.requires) if (!earlier.has(r)) e.push(`requires "${r}", which is not an earlier topic`);
  const wordCount = t.explanation.split(/\s+/).filter(Boolean).length;
  if (wordCount < 30 || wordCount > MAX_EXPLANATION_WORDS) e.push(`explanation has ${wordCount} words (30-${MAX_EXPLANATION_WORDS})`);
  if (t.tables.length < 1 || t.tables.length > 2) e.push(`${t.tables.length} tables (1-2)`);
  for (const table of t.tables) {
    if (!table.rows.length || table.rows.some((r) => r.length !== table.head.length)) e.push(`table "${table.title}" has uneven rows`);
  }
  if (!t.rule) e.push('no rule');
  if (t.examples.length !== 5 || t.examples.some((x) => !x.de || !x.en)) e.push('needs 5 examples, each "German = English"');
  if (t.mistakes.length < 2 || t.mistakes.some((x) => !x.wrong || !x.right || !x.why)) e.push('needs 2+ mistakes "wrong => right :: why"');
  if (t.hindi && !/[ऀ-ॿ]/.test(t.hindi)) e.push('Hindi section without Devanagari');
  if (t.drills.length !== DRILLS_PER_TOPIC) e.push(`${t.drills.length} drills (needs ${DRILLS_PER_TOPIC})`);
  for (const type of DRILL_TYPES) {
    const n = t.drills.filter((d) => d.type === type).length;
    if (n < MIN_PER_TYPE[type]) e.push(`only ${n} "${type}" drills (needs ${MIN_PER_TYPE[type]})`);
  }
  for (const d of [1, 2, 3]) if (!t.drills.some((x) => x.difficulty === d)) e.push(`no difficulty ${d} drill`);
  const seen = new Set<string>();
  for (const d of t.drills) {
    const where = `${d.type} "${d.prompt}"`;
    if (seen.has(d.id)) e.push(`duplicate: ${where}`);
    seen.add(d.id);
    if (![1, 2, 3].includes(d.difficulty)) e.push(`difficulty: ${where}`);
    if (!d.prompt || !d.answers.length) e.push(`empty: ${where}`);
    if (!d.explanation || d.explanation.length > 170) e.push(`explanation (1 line, max 170 characters): ${where}`);
    if (d.type !== 'translate' && !d.english) e.push(`no English: ${where}`);
    if (new Set(d.answers).size !== d.answers.length) e.push(`same answer twice: ${where}`);
    if (d.type === 'gap' && d.prompt.split('___').length !== 2) e.push(`needs exactly one ___: ${where}`);
    if (d.type === 'mc') {
      if (!d.prompt.includes('___') && !d.prompt.includes('?') && !d.prompt.includes(':')) e.push(`mc without gap or question: ${where}`);
      if ((d.options?.length ?? 0) < 3 || (d.options?.length ?? 0) > 4) e.push(`3-4 options: ${where}`);
      if (new Set(d.options).size !== d.options?.length) e.push(`same option twice: ${where}`);
    }
    if (d.type === 'order') {
      const key = (w: string[]) => w.map((x) => x.toLowerCase()).sort().join(' ');
      const tiles = key(words((d.tiles ?? []).join(' ')));
      if ((d.tiles?.length ?? 0) < 3) e.push(`too few tiles: ${where}`);
      for (const a of d.answers) if (key(words(a)) !== tiles) e.push(`tiles don't build "${a}": ${where}`);
    }
    if (d.type === 'fix' && d.answers.some((a) => words(a).join(' ') === words(d.prompt).join(' '))) e.push(`nothing to fix: ${where}`);
  }
  return e;
}

export function readTopics(dir: string = path.join(GRAMMAR_DIR(), 'topics')): Topic[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d+-[a-z0-9-]+\.md$/.test(f))
    .sort()
    .map((f) => parseTopic(fs.readFileSync(path.join(dir, f), 'utf8'), f))
    .sort((a, b) => a.order - b.order);
}

let cached: { topics: Topic[]; byId: Map<string, Topic>; drills: Map<string, Drill> } | null = null;

/** All topics, with each drill's vocabulary ids attached. Read once per server start. */
export function grammar() {
  if (cached && process.env.NODE_ENV === 'production') return cached;
  const topics = readTopics();
  let vocab: Record<string, string[]> = {};
  try {
    vocab = JSON.parse(fs.readFileSync(path.join(GRAMMAR_DIR(), 'drill-vocab.json'), 'utf8'));
  } catch {
    // without it, drills simply don't prefer particular words
  }
  const drills = new Map<string, Drill>();
  for (const t of topics) {
    for (const d of t.drills) {
      d.vocab = vocab[d.id] ?? [];
      drills.set(d.id, d);
    }
  }
  cached = { topics, byId: new Map(topics.map((t) => [t.id, t])), drills };
  return cached;
}
