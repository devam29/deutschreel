import { plainLetters, words } from '@/lib/grammar/check';

/*
 * "Say it in German": checking a typed word (pure, tested).
 * Same rules as the grammar drills:
 *   - ae / oe / ue / ss count for ä / ö / ü / ß, with a gentle note
 *   - nouns need their article, and a capital letter
 *   - other words: the first letter may be a capital (phone keyboards add one)
 *   - reflexive verbs: without "sich" counts, with a note
 * `accepted` = the card's word first, then other German words with the same meaning.
 */

export interface TypedCheck {
  correct: boolean;
  note: string;
}

const ARTICLES = ['der', 'die', 'das'];
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
const plain = (w: string[]) => w.map(plainLetters);
const low = (w: string[]) => w.map((x) => x.toLowerCase());

/** Whether this card can be typed: a single word or short phrase, no brackets or alternatives. */
export function typeable(german: string, pos?: string): boolean {
  const g = german.trim();
  return Boolean(g) && pos !== 'article' && !/[()/,;…]|\.\.|\s-|-\s|-$/.test(g) && g.split(/\s+/).length <= 3;
}

/** Kinds of word whose English usually points to one German word: typed cards prefer them. */
export const CLEAR_TO_TYPE = ['noun', 'verb', 'adjective'];

function one(form: string, given: string[]): { ok: boolean; note: string; rank: number } {
  const want = words(form);
  const miss = (note: string, rank: number) => ({ ok: false, note, rank });
  const umlautNote = `Right. With the German letters: ${form}`;

  if (ARTICLES.includes(want[0]) && want.length > 1) {
    const noun = want.slice(1);
    const article = given[0]?.toLowerCase();
    if (ARTICLES.includes(article) && given.length === want.length) {
      const typed = given.slice(1);
      if (article === want[0]) {
        if (same(typed, noun)) return { ok: true, note: '', rank: 3 };
        if (same(plain(typed), plain(noun))) return { ok: true, note: umlautNote, rank: 3 };
        if (same(low(plain(typed)), low(plain(noun)))) return miss(`Nouns start with a capital letter: ${noun.join(' ')}.`, 2);
        return miss('', 1);
      }
      if (same(low(plain(typed)), low(plain(noun)))) return miss(`Check the article: ${want[0]}, not ${article}.`, 2);
      return miss('', 0);
    }
    if (same(low(plain(given)), low(plain(noun)))) return miss(`Add the article: ${form}.`, 2);
    return miss('', 0);
  }

  // A capitalised word without article (a name, "Zürich"): the capital counts.
  const needsCapital = /^[A-ZÄÖÜ]/.test(want[0] ?? '') && !/[!?]$/.test(form);
  const norm = (w: string[]) => (needsCapital ? w : low(w));
  if (same(norm(given), norm(want))) return { ok: true, note: '', rank: 3 };
  if (same(norm(plain(given)), norm(plain(want)))) return { ok: true, note: umlautNote, rank: 3 };
  if (want[0]?.toLowerCase() === 'sich' && same(low(plain(given)), low(plain(want.slice(1))))) {
    return { ok: true, note: `It is reflexive: ${form}.`, rank: 3 };
  }
  if (needsCapital && same(low(plain(given)), low(plain(want)))) return miss(`It needs a capital letter: ${form}.`, 2);
  return miss('', 0);
}

export function checkTypedWord(accepted: string[], typed: string): TypedCheck {
  const given = words(typed);
  if (given.length === 0) return { correct: false, note: 'No answer.' };
  let hint = '';
  let rank = -1;
  for (const [i, form] of accepted.entries()) {
    const r = one(form, given);
    if (r.ok) {
      if (i === 0) return { correct: true, note: r.note };
      return { correct: true, note: `Also right. This card’s word: ${accepted[0]}.` };
    }
    // Keep the most helpful hint; the card's own word wins a tie.
    if (r.rank > rank) {
      rank = r.rank;
      hint = r.note;
    }
  }
  return { correct: false, note: hint };
}
