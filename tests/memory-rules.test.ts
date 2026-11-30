import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeSm2Update, dueIn, type Sm2State } from '../src/db/sm2';
import { chooseProduction, SEEN_TWICE } from '../src/lib/mission/production';
import { addHardSentence, planSentences, SENTENCE_MAX } from '../src/lib/mission/sentences';
import { sleepCandidates, sleepLine, type PastMission } from '../src/lib/mission/sleep';
import { retention } from '../src/lib/mission/retention';
import { decideLearning, previewForStep } from '../src/lib/mission/learning';
import { missionSize } from '../src/lib/mission/size';
import { checkTypedWord, typeable } from '../src/lib/words/typing';
import { learningDate, learningDayStart } from '../src/lib/zurich-date';
import type { MissionStep, StepResult, WordCardData } from '../src/lib/mission/types';

/* ---------- 1. Scheduling ---------- */

const NOW = new Date('2026-11-30T20:00:00Z'); // 21:00 in Zürich
const days = (d: Date, from = NOW) => Math.round((d.getTime() - learningDayStart(learningDate(from)).getTime()) / 86_400_000);

test('a learning day starts at 03:00 in Zürich, summer and winter', () => {
  assert.equal(learningDayStart('2026-12-01').toISOString(), '2026-12-01T02:00:00.000Z');
  assert.equal(learningDayStart('2027-06-01').toISOString(), '2027-06-01T01:00:00.000Z');
  for (const day of ['2027-03-28', '2027-10-31']) {
    const start = learningDayStart(day);
    assert.equal(learningDate(start), day);
    assert.notEqual(learningDate(new Date(start.getTime() - 60_000)), day, day);
  }
});

test('"tomorrow" means first thing tomorrow, even after studying late in the evening', () => {
  assert.equal(dueIn(1, NOW).toISOString(), '2026-12-01T02:00:00.000Z');
  const lateNight = new Date('2026-12-01T00:30:00Z'); // 01:30: still the same learning day
  assert.equal(dueIn(1, lateNight).toISOString(), '2026-12-01T02:00:00.000Z');
});

test('a new word: 1 day, then 3, 7, 16, then SM-2 growth', () => {
  let s: Partial<Sm2State> = {};
  const seen: number[] = [];
  let at = NOW;
  for (let i = 0; i < 6; i++) {
    const next = computeSm2Update(s, 4, i === 0 ? 'graduate' : undefined, at);
    seen.push(next.interval_days);
    assert.equal(days(next.next_review_at, at), next.interval_days);
    s = next;
    at = next.next_review_at;
  }
  assert.deepEqual(seen.slice(0, 4), [1, 3, 7, 16]);
  assert.equal(seen[4], 40, '16 × ease 2.5');
  assert.ok(seen[5] > seen[4]);
});

test('Easy on a new word: 4 days. "I know this": 7 days. The level check stays at 21', () => {
  assert.equal(computeSm2Update(null, 5, 'new_easy', NOW).interval_days, 4);
  const known = computeSm2Update(null, 5, 'fast_tracked', NOW);
  assert.deepEqual([known.interval_days, known.status], [7, 'fast_tracked']);
  assert.equal(computeSm2Update(known, 4, undefined, NOW).interval_days, 16, 'passing the 7-day check moves on');
  assert.equal(computeSm2Update(null, 5, 'level_check', NOW).interval_days, 21);
});

test('forgotten: tomorrow, ease drops, and the steps start again from the bottom', () => {
  const mature = { status: 'mastered' as const, ease_factor: 2.5, interval_days: 40, repetitions: 5, mistake_count: 0 };
  const lapsed = computeSm2Update(mature, 1, 'again', NOW);
  assert.deepEqual([lapsed.interval_days, lapsed.ease_factor, lapsed.mistake_count], [1, 2.3, 1]);
  assert.equal(days(lapsed.next_review_at), 1);
  const relearned = computeSm2Update(lapsed, 4, 'graduate', NOW);
  assert.equal(relearned.interval_days, 1);
  assert.equal(computeSm2Update(relearned, 4, undefined, NOW).interval_days, 3);
});

test('buttons say where a card goes', () => {
  const fresh: MissionStep = { kind: 'new', word: word(1), canFastTrack: true };
  assert.equal(previewForStep(fresh as never, null, 1, NOW).easy, '4 days');
  const repeat: MissionStep = { kind: 'review', word: word(1), learn: { stage: 2, origin: 'new' } };
  const state = { status: 'learning' as const, ease_factor: 2.5, interval_days: 0, repetitions: 0, mistake_count: 0 };
  assert.deepEqual(previewForStep(repeat as never, state, 3, NOW), { again: 'this session', hard: 'this session', good: 'tomorrow', easy: '4 days' });
  const relearn: MissionStep = { kind: 'review', word: word(1), learn: { stage: 2, origin: 'lapse' } };
  assert.equal(previewForStep(relearn as never, { ...state, interval_days: 1 }, 3, NOW).easy, 'tomorrow', 'a forgotten word returns tomorrow whatever the button');
});

test('a hard word’s extra check changes nothing when passed, and is a lapse when failed', () => {
  const extra: MissionStep = { kind: 'review', word: word(1), learn: { stage: 2, origin: 'extra' } };
  const pass = decideLearning(extra as never, 'good', 2);
  assert.deepEqual([pass.graduate, pass.lapse, pass.needs.length], [false, false, 0]);
  const fail = decideLearning(extra as never, 'again', 2);
  assert.deepEqual([fail.lapse, fail.mistake, fail.needs], [true, true, [1, 2]]);
});

/* ---------- 2. Sleep test ---------- */

function word(itemId: number): WordCardData {
  return { itemId, german: `Wort${itemId}`, article: 'das', plural: '', english: 'word', hindi: null, exampleDe: '', exampleEn: '', chNote: null, level: 'A1.1' };
}
const answered = (rating: 'good' | 'again', extra: Partial<StepResult> = {}): StepResult => ({ answer: { kind: 'word', rating }, correct: rating !== 'again', xp: 0, ...extra });
const mission = (date: string, list: [MissionStep, StepResult | null][]): PastMission => ({
  mission_date: date,
  steps_json: list.map((x) => x[0]),
  results_json: list.map((x) => x[1]),
});
const newStep = (id: number): MissionStep => ({ kind: 'new', word: word(id), canFastTrack: false });
const reviewStep = (id: number, sleep = false): MissionStep => ({ kind: 'review', word: word(id), ...(sleep ? { sleep: true } : {}) });

test('sleep test: yesterday’s new words first (in order), then recent lapses', () => {
  const past = [
    mission('2026-11-29', [[newStep(5), answered('good')], [newStep(6), answered('good')], [newStep(7), null], [reviewStep(2), answered('again', { lapse: true })]]),
    mission('2026-11-28', [[newStep(1), answered('good')], [reviewStep(3), answered('again', { lapse: true })]]),
    mission('2026-11-20', [[reviewStep(4), answered('again', { lapse: true })]]),
  ];
  assert.deepEqual(sleepCandidates(past, '2026-11-30'), [5, 6, 2, 3], 'unmet word 7 and old lapse 4 are left out');
});

test('sleep test after a day off uses the last mission, but not an old one', () => {
  const past = [mission('2026-11-27', [[newStep(9), answered('good')]])];
  assert.deepEqual(sleepCandidates(past, '2026-11-30'), [9]);
  assert.deepEqual(sleepCandidates(past, '2026-12-05'), []);
  assert.deepEqual(sleepCandidates(past, '2026-11-27'), [], 'today’s own words are not "yesterday"');
});

test('Friday’s verdict counts honestly', () => {
  assert.match(sleepLine(7, 8), /^You kept 7 of 8 .* That's how it's done\.$/);
  assert.match(sleepLine(2, 8), /^You kept 2 of 8 /);
  assert.doesNotMatch(sleepLine(2, 8), /how it's done/);
  assert.equal(sleepLine(0, 0), '');
});

/* ---------- 3. Typed cards ---------- */

test('at least half of the words seen twice are typed, and some first reviews too', () => {
  for (let known = 0; known <= 12; known++) {
    for (let fresh = 0; fresh <= 9; fresh++) {
      const cards = [
        ...Array.from({ length: known }, (_, i) => ({ itemId: i + 1, repetitions: SEEN_TWICE + (i % 3), typeable: true })),
        ...Array.from({ length: fresh }, (_, i) => ({ itemId: 100 + i, repetitions: 1, typeable: true })),
      ];
      const chosen = chooseProduction(cards, '2026-11-30');
      const knownTyped = [...chosen].filter((id) => id < 100).length;
      assert.ok(knownTyped * 2 >= known, `${knownTyped} of ${known}`);
      if (fresh) assert.ok([...chosen].some((id) => id >= 100) && chosen.size - knownTyped <= Math.max(1, fresh / 3), `fresh ${fresh}`);
    }
  }
  assert.equal(chooseProduction([{ itemId: 1, repetitions: 5, typeable: false }], 's').size, 0);
  const mixed = Array.from({ length: 10 }, (_, i) => ({ itemId: i + 1, repetitions: 3, typeable: true, preferred: i >= 5 }));
  assert.deepEqual([...chooseProduction(mixed, 's')].sort((a, b) => a - b), [6, 7, 8, 9, 10], 'nouns and verbs before "but" and "from"');
});

test('typed nouns: article and capital letter, umlaut spellings accepted with a note', () => {
  const ok = (typed: string, accepted = ['die Küche']) => checkTypedWord(accepted, typed);
  assert.deepEqual(ok('die Küche'), { correct: true, note: '' });
  assert.equal(ok('Die Küche').correct, true, 'the phone capitalised the article');
  assert.match(ok('die Kueche').note, /Küche/);
  assert.equal(ok('die Kueche').correct, true);
  assert.deepEqual([ok('die Kuche').correct, ok('die küche').correct, ok('Küche').correct, ok('der Küche').correct], [false, false, false, false]);
  assert.match(ok('die küche').note, /capital/);
  assert.match(ok('Küche').note, /article/);
  assert.match(ok('der Küche').note, /die, not der/);
  assert.equal(ok('').correct, false);
});

test('typed verbs and other words', () => {
  assert.equal(checkTypedWord(['anfangen'], 'Anfangen').correct, true);
  assert.equal(checkTypedWord(['anfangen'], 'anfange').correct, false);
  assert.equal(checkTypedWord(['sich anmelden'], 'sich anmelden').note, '');
  const bare = checkTypedWord(['sich anmelden'], 'anmelden');
  assert.deepEqual([bare.correct, /reflexive/.test(bare.note)], [true, true]);
  assert.equal(checkTypedWord(['schön'], 'schoen').correct, true);
  assert.equal(checkTypedWord(['schön'], 'schon').correct, false);
});

test('another word with the same meaning counts, and the card’s word is shown', () => {
  const r = checkTypedWord(['die Fahrkarte', 'das Billett'], 'das Billett');
  assert.equal(r.correct, true);
  assert.match(r.note, /die Fahrkarte/);
});

test('which words can be typed', () => {
  assert.ok(typeable('die Küche') && typeable('sich anmelden') && typeable('zum Beispiel'));
  assert.equal(typeable('der, die, das', 'article'), false);
  assert.equal(typeable('ab (und zu)'), false);
  assert.equal(typeable('Wie geht es dir heute?'), false);
});

/* ---------- 4. Sentence cards ---------- */

test('sentence cards: hard words first, today’s words fill in, listening stays last', () => {
  const cards: MissionStep[] = Array.from({ length: 20 }, (_, i) => reviewStep(i + 1));
  cards.push({ kind: 'listen', sourceId: 'x', itemId: null, audioText: 'x', options: [] });
  const out = planSentences(cards, [{ word: word(2), hardness: 1 }, { word: word(3), hardness: 4 }, { word: word(4), hardness: 0 }], [word(50)]);
  const own = out.flatMap((s) => (s.kind === 'sentence' ? [[s.word.itemId, s.why]] : []));
  assert.deepEqual(own.map((x) => x[0]).sort(), [2, 3]);
  assert.equal(out.at(-1)!.kind, 'listen');
  assert.ok(out.findIndex((s) => s.kind === 'sentence') >= 10, 'not at the start');
  const filled = planSentences(cards, [{ word: word(3), hardness: 4 }], [word(50), word(51)]);
  assert.deepEqual(filled.flatMap((s) => (s.kind === 'sentence' ? [s.why] : [])).sort(), ['hard', 'today']);
});

test('a word found hard today gets a sentence card: it replaces a filler, never more than three', () => {
  let steps = planSentences(Array.from({ length: 20 }, (_, i) => reviewStep(i + 1)), [], [word(50), word(51)]);
  let results: (StepResult | null)[] = steps.map(() => null);
  for (const id of [1, 2, 3, 4, 5]) ({ steps, results } = addHardSentence(steps, results, id - 1, word(id)));
  const own = steps.flatMap((s) => (s.kind === 'sentence' ? [s] : []));
  assert.equal(own.length, SENTENCE_MAX);
  assert.ok(own.every((s) => s.why === 'hard'), 'fillers gave way');
  assert.equal(results.length, steps.length);
  steps.forEach((s, i) => {
    if (s.kind !== 'sentence') return;
    const seen = steps.findIndex((x) => x.kind === 'review' && x.word.itemId === s.word.itemId);
    assert.ok(i - seen > 3, 'some cards in between');
  });
  assert.equal(addHardSentence(steps, results, 0, own[0].word).steps, steps, 'one card per word');
});

/* ---------- 6. How many new words ---------- */

test('more reviews, fewer new words; never beyond the time', () => {
  const s = missionSize(30, true);
  const counts = [0, 7, 14, 21, 28, 60].map((r) => s.newWords(r));
  assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
  assert.equal(counts.at(-1), 0);
  for (const reviews of [0, 7, 14, 21, 28]) {
    const used = s.grammarSeconds + 45 + 90 + reviews * 25 + s.newWords(reviews) * 69;
    assert.ok(used <= 30 * 60, `${reviews} reviews: ${used}s`);
  }
});

/* ---------- 7. Retention ---------- */

test('retention: yesterday’s words kept today, this week’s reviews, four weeks', () => {
  const past = [
    // a mission from before step 8: its review of word 1 (new the day before) counts as sleep test
    mission('2026-11-10', [[newStep(1), answered('good')]]),
    mission('2026-11-11', [[reviewStep(1), answered('again')], [reviewStep(8), answered('good')]]),
    mission('2026-11-29', [[newStep(2), answered('good')], [newStep(3), answered('good')]]),
    mission('2026-11-30', [
      [reviewStep(2, true), answered('good')],
      [reviewStep(3, true), answered('again')],
      [{ kind: 'review', word: word(3), learn: { stage: 1, origin: 'lapse' } }, answered('good')],
      [reviewStep(4), answered('good')],
      [reviewStep(5), null],
    ]),
  ];
  const r = retention(past, '2026-11-30');
  assert.deepEqual(r.last, { day: '2026-11-30', today: true, knew: 1, total: 2, percent: 50 });
  assert.deepEqual(r.week, { knew: 2, total: 3, percent: 67 }, 'repeats and unanswered cards do not count');
  assert.equal(r.trend.length, 4);
  assert.equal(r.trend.at(-1)!.to, '2026-11-30');
  const old = r.trend.find((w) => w.from <= '2026-11-11' && w.to >= '2026-11-11')!;
  assert.deepEqual([old.reviews.knew, old.reviews.total, old.sleep.total], [1, 2, 1]);
  const none = retention([], '2026-11-30');
  assert.deepEqual([none.last, none.week.percent], [null, null]);
});
