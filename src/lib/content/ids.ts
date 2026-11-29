import { slugify } from './normalize';
import type { VocabEntry } from './types';

type Named = Pick<VocabEntry, 'id' | 'german' | 'article' | 'plural' | 'source'>;

/**
 * Gives every entry its id. A word that was already published KEEPS its id (the
 * database and Dev's progress hang on it), even if new words appear before it.
 * New words get the slug of the word; "-2", "-3" … if that is taken.
 * `entries` must have `_order` (position in the source lists).
 */
export function assignIds<T extends Named & { _order: number }>(entries: T[], published: Named[]): void {
  const exact = (e: Named) => `${e.source}|${e.article ?? ''}|${e.german}|${e.plural ?? ''}`;
  const loose = (e: Named) => `${e.source}|${e.article ?? ''}|${e.german}`;
  const byExact = new Map(published.map((p) => [exact(p), p.id]));
  const byLoose = new Map<string, string[]>();
  for (const p of published) byLoose.set(loose(p), [...(byLoose.get(loose(p)) ?? []), p.id]);

  const used = new Set<string>();
  const ordered = [...entries].sort((a, b) => a._order - b._order);
  const kept = new Set<T>();
  const keep = (e: T, id: string | undefined) => {
    if (!id || used.has(id) || kept.has(e)) return;
    e.id = id;
    used.add(id);
    kept.add(e);
  };
  for (const e of ordered) keep(e, byExact.get(exact(e)));
  for (const e of ordered) {
    const ids = byLoose.get(loose(e)); // the plural was corrected
    if (ids?.length === 1) keep(e, ids[0]);
  }
  // The word moved to another list (now found in A1, was only in A2): same word, same id.
  const anywhere = (e: Named) => `${e.source === 'ch-layer'}|${e.article ?? ''}|${e.german}`;
  const byWord = new Map<string, string[]>();
  for (const p of published) byWord.set(anywhere(p), [...(byWord.get(anywhere(p)) ?? []), p.id]);
  for (const e of ordered) {
    const ids = byWord.get(anywhere(e));
    if (ids?.length === 1) keep(e, ids[0]);
  }
  // Ids of words that disappeared stay reserved too: never reuse one for another word.
  const reserved = new Set(published.map((p) => p.id));
  for (const e of ordered) {
    if (kept.has(e)) continue;
    const base = slugify(`${e.source === 'ch-layer' ? 'ch-' : ''}${e.german}`) || 'word';
    let id = base;
    for (let n = 2; used.has(id) || reserved.has(id); n++) id = `${base}-${n}`;
    e.id = id;
    used.add(id);
  }
}
