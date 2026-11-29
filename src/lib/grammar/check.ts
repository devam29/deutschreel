import type { Drill, DrillResponse } from './types';

/*
 * Answer checking (server side).
 *   Forgiven: extra spaces, punctuation, a missing capital at the start of a
 *             sentence, and ae/oe/ue/ss typed for ä/ö/ü/ß (with a note).
 *   Not forgiven: noun capitals, endings, word order, missing or extra words.
 *   A task with a sentence to complete ("Es gibt … Studenten.") also accepts
 *   just the part that goes into the "…".
 */

export interface CheckResult {
  correct: boolean;
  note: string;
  expected: string;
  /** A translation that matches nothing exactly: Friday may judge it. */
  needsJudge?: boolean;
}

/** Words of a sentence without punctuation. Hyphens and apostrophes inside words stay. */
export function words(s: string): string[] {
  return s
    .normalize('NFC')
    .replace(/[.,!?;:"„“”‚‘«»()[\]…]/g, ' ')
    .replace(/(^|\s)['’–—-]+(?=\s|$)/g, ' ')
    .replace(/(^|\s)['’]+|['’]+(?=\s|$)/g, '$1')
    .replace(/’/g, "'")
    .split(/\s+/)
    .filter(Boolean);
}

/** ä → ae, ß → ss: how a keyboard without German letters writes them. */
export function plainLetters(s: string): string {
  return s
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue')
    .replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue')
    .replace(/ß/g, 'ss');
}

const lowerFirst = (w: string[]) => w.map((x, i) => (i === 0 ? x.charAt(0).toLowerCase() + x.slice(1) : x));
/** The words, with the first letter of EVERY sentence in small: "… müde. Deshalb …" = "… müde, deshalb …". */
const sentenceStartsLowered = (text: string) =>
  text.split(/(?<=[.!?])\s+/).flatMap((sentence) => lowerFirst(words(sentence)));
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

interface Match {
  note: string;
}

/** Does `given` equal the accepted answer under the rules above? */
function matches(given: string[], expected: string[], sentenceStart: boolean): Match | null {
  if (same(given, expected)) return { note: '' };
  const g = sentenceStart ? lowerFirst(given) : given;
  const e = sentenceStart ? lowerFirst(expected) : expected;
  if (same(g, e)) {
    const forgot = given[0] !== expected[0] && /^[A-ZÄÖÜ]/.test(expected[0] ?? '');
    return { note: forgot ? 'Start sentences with a capital letter.' : '' };
  }
  const plain = (w: string[]) => w.map(plainLetters);
  if (same(plain(g), plain(e))) {
    const special = expected.filter((w, i) => /[äöüÄÖÜß]/.test(w) && w !== given[i]);
    return { note: special.length ? `Right. With the German letters: ${[...new Set(special)].join(', ')}` : '' };
  }
  return null;
}

/** What went wrong, compared with the closest accepted answer. */
function explainMiss(given: string[], accepted: string[][]): { note: string; closest: number } {
  const score = (e: string[]) => {
    const pool = given.map((w) => plainLetters(w).toLowerCase());
    let hit = 0;
    for (const w of e) {
      const i = pool.indexOf(plainLetters(w).toLowerCase());
      if (i >= 0) {
        pool.splice(i, 1);
        hit += 1;
      }
    }
    return hit - Math.abs(e.length - given.length) * 0.5;
  };
  let closest = 0;
  accepted.forEach((e, i) => {
    if (score(e) > score(accepted[closest])) closest = i;
  });
  const e = accepted[closest];
  const low = (w: string[]) => w.map((x) => plainLetters(x).toLowerCase());
  if (same(low(given), low(e))) {
    const wrong = e.filter((w, i) => plainLetters(w) !== plainLetters(given[i]) && !(i === 0));
    return { note: `Check the capital letters: ${wrong.join(', ') || e[0]}`, closest };
  }
  if (given.length === e.length) {
    const diff = e.map((w, i) => [w, given[i]]).filter(([a, b]) => plainLetters(a).toLowerCase() !== plainLetters(b).toLowerCase());
    if (diff.length === 1) return { note: `Look at “${diff[0][1]}”: it should be “${diff[0][0]}”.`, closest };
    if (same([...low(given)].sort(), [...low(e)].sort())) return { note: 'The words are right, the order is not.', closest };
  }
  if (given.length < e.length) return { note: 'Something is missing.', closest };
  if (given.length > e.length) return { note: 'There is a word too many.', closest };
  return { note: '', closest };
}

/** A gap prompt with the answer filled in (the "(der)" style hint removed). */
export function filledSentence(prompt: string, answer: string): string {
  return prompt.replace('___', answer).replace(/\s*\([^()]*\)\s*$/, '').trim();
}

/**
 * For a task such as `→ "Ich plane, …"`: the words of `answer` that go where the "…" is.
 * null = the task has no sentence to complete, or this answer doesn't use it.
 */
export function completionOf(prompt: string, answer: string): string[] | null {
  const frame = /["“„]([^"“”„]*?)…([^"“”„]*)["“”]/.exec(prompt);
  if (!frame) return null;
  const before = words(frame[1]);
  const after = words(frame[2]);
  const all = words(answer);
  if (before.length === 0 || all.length <= before.length + after.length) return null;
  const low = (w: string[]) => w.map((x) => x.toLowerCase());
  const starts = same(low(all.slice(0, before.length)), low(before));
  const ends = same(low(all.slice(all.length - after.length)), low(after));
  return starts && ends ? all.slice(before.length, all.length - after.length) : null;
}

export function expectedText(drill: Drill, answer: string = drill.answers[0]): string {
  return drill.type === 'gap' ? filledSentence(drill.prompt, answer) : answer;
}

export function checkAnswer(drill: Drill, response: DrillResponse): CheckResult {
  if (drill.type === 'mc') {
    const ok = response.choice === drill.correct;
    return { correct: ok, note: '', expected: drill.options![drill.correct!] };
  }
  const given = words(response.text ?? '');
  if (given.length === 0) return { correct: false, note: 'No answer.', expected: expectedText(drill) };

  if (drill.type === 'order') {
    // The tiles are fixed, so only the order counts.
    const low = (w: string[]) => w.map((x) => plainLetters(x).toLowerCase());
    const hit = drill.answers.find((a) => same(low(given), low(words(a))));
    return hit
      ? { correct: true, note: '', expected: hit }
      : { correct: false, note: 'The order is not right yet.', expected: drill.answers[0] };
  }

  // A gap answer may be just the missing word(s), or the whole sentence.
  const sentenceStart = drill.type !== 'gap' || drill.prompt.trimStart().startsWith('___');
  const candidates = drill.answers.flatMap((a) =>
    drill.type === 'gap'
      ? [
          { answer: a, w: words(a), start: sentenceStart },
          { answer: a, w: words(filledSentence(drill.prompt, a)), start: true },
        ]
      : [{ answer: a, w: words(a), start: true }]
  );
  // An exact match wins over a forgiven one (so no note is shown needlessly).
  // Phone keyboards capitalise the first letter even in the middle of a sentence.
  const unCapitalised = (w: string[], expected: string) =>
    expected && expected[0] === expected[0].toLowerCase() ? lowerFirst(w) : w;
  const completions =
    drill.type === 'transform'
      ? drill.answers.flatMap((a) => {
          const w = completionOf(drill.prompt, a);
          return w ? [{ answer: a, w }] : [];
        })
      : [];
  const found = [
    ...candidates,
    ...completions.map((c) => ({ answer: c.answer, w: c.w, start: false })),
  ]
    .map((c) => ({ c, m: matches(c.start ? given : unCapitalised(given, c.w[0]), c.w, c.start) }))
    .filter((x) => x.m)
    .sort((a, b) => a.m!.note.length - b.m!.note.length)[0];
  if (found) return { correct: true, note: found.m!.note, expected: expectedText(drill, found.c.answer) };

  // Two sentences or one with a comma: both are fine, with the capital that goes with each.
  if (sentenceStart) {
    const typedWords = sentenceStartsLowered(response.text ?? '').map(plainLetters);
    const hit = drill.answers.find((a) => same(typedWords, sentenceStartsLowered(a).map(plainLetters)));
    if (hit) return { correct: true, note: '', expected: expectedText(drill, hit) };
  }

  // Compare like with like: single words with single words, sentences with sentences.
  const comparable = candidates.filter((c) => drill.type !== 'gap' || (given.length > words(c.answer).length) === (c.w.length > words(c.answer).length));
  const list = comparable.length ? comparable : candidates;
  const miss = explainMiss(given, list.map((c) => c.w));
  const capitalsOnly = miss.note.startsWith('Check the capital');
  return {
    correct: false,
    note: miss.note,
    expected: expectedText(drill, list[miss.closest].answer),
    ...(drill.type === 'translate' && !capitalsOnly ? { needsJudge: true } : {}),
  };
}
