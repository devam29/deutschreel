import { words } from './check';
import type { Drill } from './types';
import type { VocabEntry } from '@/lib/content/types';

/*
 * Which words from content/vocab appear in a drill. Used to prefer drills with
 * words Dev is learning. Matches the common forms (plural, verb endings,
 * adjective endings); small function words are ignored.
 */

const CONTENT_POS = new Set(['noun', 'verb', 'adjective', 'adverb']);
const SKIP = new Set(['sein', 'haben', 'werden', 'nicht', 'auch', 'sehr', 'da', 'so', 'dann', 'noch', 'schon', 'mal', 'hier']);
const ADJ_ENDINGS = ['', 'e', 'en', 'er', 'es', 'em', 'ere', 'eren', 'erer', 'ste', 'sten'];

function verbShapes(infinitive: string, forms: string[]): string[] {
  const out = [infinitive];
  const stem = infinitive.replace(/(en|n)$/, '');
  const linking = /[td]$/.test(stem) ? 'e' : '';
  for (const s of [stem, ...forms.flatMap((f) => words(f).map((w) => w.replace(/(t|te|et)$/, '')))]) {
    if (s.length < 2) continue;
    out.push(s, `${s}e`, `${s}${linking}st`, `${s}${linking}t`, `${s}en`, `${s}te`, `${s}ten`);
  }
  // The listed forms themselves: "kommt an", "ist angekommen", "fährt", "gegangen"
  for (const f of forms) {
    const w = words(f).filter((x) => !['hat', 'ist', 'sich'].includes(x));
    if (w.length === 1) out.push(w[0]);
    if (w.length === 2) out.push(w[0], w[1] + w[0]);
  }
  return out;
}

export function vocabIndex(entries: VocabEntry[]): Map<string, string> {
  const index = new Map<string, string>();
  // A1 before A2, so a shared form points to the earlier word.
  const sorted = [...entries].sort((a, b) => a.level.localeCompare(b.level) || a.rank - b.rank);
  const add = (form: string, id: string) => {
    if (form && !index.has(form)) index.set(form, id);
  };
  const usable = sorted.filter((e) => CONTENT_POS.has(e.pos) && !SKIP.has(e.german.replace(/^sich /, '')));
  // Dictionary forms first: they win over derived forms of other words.
  for (const e of usable) add(e.pos === 'noun' ? e.german : e.german.replace(/^sich /, ''), e.id);
  for (const e of usable) {
    const base = e.german.replace(/^sich /, '');
    if (base.includes(' ')) continue;
    if (e.pos === 'noun') {
      add(`${base}s`, e.id);
      if (e.plural && !e.plural.includes(' ')) {
        add(e.plural, e.id);
        add(`${e.plural}n`, e.id);
      }
    } else if (e.pos === 'verb') {
      for (const f of verbShapes(base, e.forms ?? [])) add(f, e.id);
    } else if (e.pos === 'adjective') {
      for (const end of ADJ_ENDINGS) add(base + end, e.id);
    }
  }
  return index;
}

export function drillVocab(drill: Drill, index: Map<string, string>): string[] {
  const german = [
    drill.type === 'translate' ? '' : drill.prompt.replace(/\([^)]*\)/g, ' '),
    ...(drill.options ?? []),
    ...drill.answers,
  ].join(' . ');
  const found = new Set<string>();
  for (const sentence of german.split(' . ')) {
    words(sentence).forEach((w, i) => {
      // Nouns match with their capital; other words also at the start of a sentence.
      const id = index.get(w) ?? (i === 0 ? index.get(w.charAt(0).toLowerCase() + w.slice(1)) : undefined);
      if (id) found.add(id);
    });
  }
  return [...found].sort();
}
