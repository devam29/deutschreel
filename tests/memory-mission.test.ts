import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueIn } from '../src/db/sm2';
import { memoryHook } from '../src/lib/friday/words';
import { pullRecentWords } from '../src/lib/mission/migrate-recent';
import { acceptedFor, answerStep, checkTypedStep, getOrCreateTodayMission, toClientMission } from '../src/lib/mission/store';
import { buildMission } from '../src/lib/mission/builder';
import type { MissionStep, StepAnswer } from '../src/lib/mission/types';
import { addDays, learningDate, learningDayStart } from '../src/lib/zurich-date';
import type { DbClient } from '../src/db/client';
import { fakeGemini, reply } from './helpers/fake-gemini';
import { addItem, addUnit, createTestDb } from './helpers/test-db';

const NOW = new Date('2026-11-30T08:00:00Z');
const TODAY = learningDate(NOW);

async function noun(db: DbClient, unit: number, name: string, english: string) {
  const id = await addItem(db, unit, { german_text: `die ${name}`, english_meaning: english, example_sentence_de: `Die ${name} ist hier.`, plural_form: `${name}n` });
  await db.query(`UPDATE lexicon_items SET pos = 'noun' WHERE id = $1`, [id]);
  return id;
}

async function remember(db: DbClient, itemId: number, over: { due: Date; interval?: number; reps?: number; mistakes?: number; status?: string }) {
  await db.query(
    `INSERT INTO user_memory_state (item_id, status, interval_days, repetitions, mistake_count, next_review_at)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [itemId, over.status ?? 'learning', over.interval ?? 1, over.reps ?? 1, over.mistakes ?? 0, over.due.toISOString()]
  );
}

const savedMission = (db: DbClient, date: string, steps: MissionStep[], results: unknown[]) =>
  db.query(`INSERT INTO missions (mission_date, steps_json, results_json, current_index, completed_at) VALUES ($1, $2::jsonb, $3::jsonb, $4, NOW())`, [
    date, JSON.stringify(steps), JSON.stringify(results), steps.length,
  ]);

const card = (itemId: number) => ({ itemId, german: 'x', article: null, plural: '', english: 'x', hindi: null, exampleDe: '', exampleEn: '', chNote: null, level: 'A1.1' });
const got = { answer: { kind: 'word', rating: 'good' }, correct: true, xp: 5 };

/** Dev this morning: 4 words new yesterday (one marked Easy), and older reviews due. */
async function morning() {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1', 1);
  const yesterday: number[] = [];
  for (const [i, n] of ['Ampel', 'Bank', 'Decke', 'Ecke'].entries()) yesterday.push(await noun(db, unit, n, `meaning ${i}`));
  for (const id of yesterday.slice(0, 3)) await remember(db, id, { due: dueIn(1, new Date('2026-11-29T20:00:00Z')) });
  await remember(db, yesterday[3], { due: learningDayStart('2026-12-03'), interval: 4, reps: 2 }); // Easy
  await savedMission(db, '2026-11-29', yesterday.map((id) => ({ kind: 'new', word: card(id), canFastTrack: true })), yesterday.map(() => got));
  const old: number[] = [];
  for (let i = 0; i < 8; i++) {
    const id = await noun(db, unit, `Karte${i}`, `card ${i}`);
    await remember(db, id, { due: new Date('2026-11-25T08:00:00Z'), interval: 7, reps: 3, mistakes: i === 0 ? 3 : 0 });
    old.push(id);
  }
  for (let i = 0; i < 20; i++) await noun(db, unit, `Neu${i}`, `new ${i}`);
  return { db, yesterday, old, unit };
}

test('the mission starts with yesterday’s words, before grammar and everything else', async () => {
  const { db, yesterday } = await morning();
  const m = await buildMission(db, NOW);
  const first = m.steps.slice(0, 3);
  assert.deepEqual(first.map((s) => s.kind === 'review' && s.sleep && s.word.itemId), yesterday.slice(0, 3));
  assert.ok(m.steps.slice(3).every((s) => !(s.kind === 'review' && s.sleep)));
  assert.ok(!m.steps.some((s) => s.kind === 'review' && s.word.itemId === yesterday[3]), 'the Easy word waits its 4 days');
  assert.equal(m.stats.memory!.sleep, 3);
  await db.close();
});

test('built mission: typed share, hard word with extra check, sentence cards, fewer new words', async () => {
  const { db, old, unit } = await morning();
  const m = await buildMission(db, NOW);
  const reviews = m.steps.flatMap((s) => (s.kind === 'review' && !s.learn ? [s] : []));
  const seenTwice = reviews.filter((s) => old.includes(s.word.itemId));
  assert.equal(seenTwice.length, 8);
  assert.ok(seenTwice.filter((s) => s.mode === 'produce').length >= 4, 'half of the known words are typed');
  assert.ok(reviews.some((s) => s.sleep && s.mode === 'produce'), 'and some of yesterday’s');
  assert.ok(reviews.filter((s) => s.mode === 'produce').every((s) => s.word.accept?.length));

  const hard = m.steps.filter((s) => s.kind === 'review' && s.word.itemId === old[0]);
  assert.equal(hard.length, 2, 'the hard word comes twice');
  assert.equal(hard[1].kind === 'review' && hard[1].learn?.origin, 'extra');
  assert.equal(m.steps.filter((s) => s.kind === 'sentence').length, 2);
  assert.ok(m.steps.some((s) => s.kind === 'sentence' && s.word.itemId === old[0] && s.why === 'hard'));

  // A pile of overdue words leaves no room for new ones.
  const before = m.steps.filter((s) => s.kind === 'new').length;
  for (let i = 0; i < 40; i++) await remember(db, await noun(db, unit, `Alt${i}`, `old ${i}`), { due: new Date('2026-11-20T08:00:00Z'), interval: 7, reps: 3 });
  const busy = await buildMission(db, NOW);
  assert.ok(busy.steps.filter((s) => s.kind === 'new').length < before, `${before} → fewer`);
  assert.ok(busy.estimatedMinutes <= 22, `${busy.estimatedMinutes} minutes at a 20-minute setting`);
  await db.close();
});

test('typed card: German hidden until answered; a pass needs a right answer or "mine was right too"', async () => {
  const { db } = await morning();
  let row = await getOrCreateTodayMission(db, NOW);
  // walk to the first typed card
  const skip = (s: MissionStep): StepAnswer =>
    s.kind === 'review' || s.kind === 'new' ? { kind: 'word', rating: 'good' } : s.kind === 'lesson' ? { kind: 'lesson' } : { kind: 'sentence', skip: true };
  while (!(row.steps_json[row.current_index].kind === 'review' && (row.steps_json[row.current_index] as { mode?: string }).mode === 'produce')) {
    const s = row.steps_json[row.current_index];
    assert.notEqual(s.kind, 'exercise', 'a typed card comes before the first drill in this setup');
    row = await answerStep(db, { missionId: row.id, stepIndex: row.current_index, answer: skip(s) }, NOW);
  }
  const i = row.current_index;
  const step = row.steps_json[i] as Extract<MissionStep, { kind: 'review' }>;
  const german = acceptedFor(step.word)[0];
  const shown = (await toClientMission(db, row, NOW)).steps[i];
  assert.ok(shown.kind === 'review' && shown.word.german === '' && shown.word.article === null && shown.word.exampleDe === '' && !shown.word.accept);
  assert.ok(!JSON.stringify(shown).includes(german.split(' ')[1]), 'nothing on the card gives it away');

  const check = await checkTypedStep(db, { missionId: row.id, stepIndex: i, typed: german.toLowerCase() });
  assert.equal(check.correct, false);
  assert.match(check.note, /capital/);
  assert.equal(check.word.german, step.word.german);
  await assert.rejects(answerStep(db, { missionId: row.id, stepIndex: i, answer: { kind: 'word', rating: 'good' } }, NOW), /Type the German/);
  await assert.rejects(
    answerStep(db, { missionId: row.id, stepIndex: i, answer: { kind: 'word', rating: 'good', typed: 'falsch' } }, NOW),
    /not right/
  );
  row = await answerStep(db, { missionId: row.id, stepIndex: i, answer: { kind: 'word', rating: 'good', typed: german } }, NOW);
  assert.equal(row.results_json[i]!.typedCorrect, true);
  const after = (await toClientMission(db, row, NOW)).steps[i];
  assert.ok(after.kind === 'review' && after.word.german === step.word.german, 'visible once answered');
  await db.close();
});

/** A mission whose first card is one "write a sentence" step. */
async function sentenceMission(db: DbClient, itemId: number) {
  const steps: MissionStep[] = [{ kind: 'sentence', word: { ...card(itemId), german: 'Miete', article: 'die', english: 'rent' }, why: 'hard' }, { kind: 'review', word: card(itemId) }];
  await db.query(`INSERT INTO missions (mission_date, steps_json, results_json) VALUES ($1, $2::jsonb, '[null,null]'::jsonb)`, [TODAY, JSON.stringify(steps)]);
  return getOrCreateTodayMission(db, NOW);
}
const ease = async (db: DbClient, id: number) =>
  Number((await db.query<{ ease_factor: number }>(`SELECT ease_factor FROM user_memory_state WHERE item_id = $1`, [id])).rows[0].ease_factor);

test('own sentence: a good one strengthens the card, is saved and shown on the card', async () => {
  const db = await createTestDb();
  const id = await noun(db, await addUnit(db, 'A1.1', 1), 'Miete', 'rent');
  await remember(db, id, { due: NOW });
  let row = await sentenceMission(db, id);
  const friday = fakeGemini(() => reply({ used: true, corrected: 'Die Miete ist hoch.', note: 'Clean.', fixes: [], right: ['article'] }));
  await assert.rejects(answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'sentence', text: '  ' } }, NOW), /Write one sentence/);
  row = await answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'sentence', text: 'Die Miete ist hoch.' } }, NOW, friday.transport);
  assert.deepEqual(row.results_json[0]!.sentence, { good: true, note: 'Clean.', corrected: 'Die Miete ist hoch.' });
  assert.equal(await ease(db, id), 2.65);
  assert.equal((await db.query(`SELECT 1 FROM ai_calls WHERE mode = 'sentence'`)).rows.length, 1, 'counted toward the limits');
  const next = (await toClientMission(db, row, NOW)).steps[1];
  assert.equal(next.mySentence, 'Die Miete ist hoch.');
  await db.close();
});

test('own sentence with a mistake: corrected, recorded in the mistakes table, no bonus', async () => {
  const db = await createTestDb();
  const id = await noun(db, await addUnit(db, 'A1.1', 1), 'Miete', 'rent');
  await remember(db, id, { due: NOW });
  let row = await sentenceMission(db, id);
  const friday = fakeGemini(() =>
    reply({
      used: true, corrected: 'Ich bezahle die Miete.', note: 'Watch the article.', right: [],
      fixes: [{ wrong: 'der Miete', right: 'die Miete', sentence: 'Ich bezahle die Miete.', english: 'I pay the rent.', reason: 'feminine', type: 'article', word: '' }],
    })
  );
  row = await answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'sentence', text: 'Ich bezahle der Miete.' } }, NOW, friday.transport);
  assert.equal(row.results_json[0]!.sentence!.good, false);
  assert.equal(await ease(db, id), 2.5);
  assert.equal((await db.query(`SELECT 1 FROM mistakes WHERE mistake_type = 'article'`)).rows.length, 1);
  assert.equal((await toClientMission(db, row, NOW)).steps[1].mySentence, 'Ich bezahle die Miete.', 'the corrected form is kept');
  await db.close();
});

test('own sentence without Friday: saved, nothing judged', async () => {
  const db = await createTestDb();
  const id = await noun(db, await addUnit(db, 'A1.1', 1), 'Miete', 'rent');
  await remember(db, id, { due: NOW });
  let row = await sentenceMission(db, id);
  const broken = fakeGemini(() => reply('no json'));
  row = await answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'sentence', text: 'Die Miete.' } }, NOW, broken.transport);
  assert.equal(row.results_json[0]!.sentence!.good, null);
  assert.equal((await db.query(`SELECT 1 FROM word_sentences`)).rows.length, 1);
  assert.equal((await db.query(`SELECT 1 FROM mistakes`)).rows.length, 0);
  await db.close();
});

test('memory hook: only for a word forgotten 3 times, made once, Hindi only in Devanagari', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1', 1);
  const hard = await noun(db, unit, 'Miete', 'rent');
  const easy = await noun(db, unit, 'Bank', 'bank');
  await remember(db, hard, { due: NOW, mistakes: 3 });
  await remember(db, easy, { due: NOW, mistakes: 2 });
  const friday = fakeGemini(() => reply({ hook: 'The landlord says: "Mine is the Miete."', hindi: 'kiraya' }));
  assert.equal(await memoryHook(db, easy, { transport: friday.transport }), null);
  assert.equal(friday.calls.length, 0);
  const hook = await memoryHook(db, hard, { transport: friday.transport });
  assert.deepEqual(hook, { text: 'The landlord says: "Mine is the Miete."', hindi: '' });
  assert.deepEqual(await memoryHook(db, hard, { transport: friday.transport }), hook);
  assert.equal(friday.calls.length, 1);
  await db.close();
});

test('one-time pull: recently learned words due later than tomorrow come back tomorrow', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1', 1);
  const [fresh, lapsed, soon, levelCheck, older] = await Promise.all(
    ['Neu', 'Lapse', 'Bald', 'Check', 'Alt'].map((n) => noun(db, unit, n, n))
  );
  const later = learningDayStart('2026-12-20');
  const tomorrow = learningDayStart(addDays(TODAY, 1));
  await remember(db, fresh, { due: later, interval: 21, reps: 3, status: 'fast_tracked' });
  await remember(db, lapsed, { due: new Date('2026-12-02T22:00:00Z'), interval: 3 });
  await remember(db, soon, { due: new Date('2026-11-30T05:00:00Z') });
  await remember(db, levelCheck, { due: later, interval: 21, reps: 3, status: 'fast_tracked' });
  await remember(db, older, { due: later, interval: 21, reps: 3 });
  await savedMission(db, '2026-11-24', [{ kind: 'new', word: card(older), canFastTrack: true }], [got]);
  await savedMission(db, '2026-11-29', [
    { kind: 'new', word: card(fresh), canFastTrack: true },
    { kind: 'new', word: card(soon), canFastTrack: true },
    { kind: 'review', word: card(lapsed) },
  ], [got, got, { ...got, lapse: true }]);

  assert.deepEqual(await pullRecentWords(db, NOW), ['die Lapse', 'die Neu']);
  const state = async (id: number) =>
    (await db.query<{ next_review_at: string; interval_days: number; status: string }>(`SELECT * FROM user_memory_state WHERE item_id = $1`, [id])).rows[0];
  assert.equal(new Date((await state(fresh)).next_review_at).getTime(), tomorrow.getTime());
  assert.deepEqual([Number((await state(fresh)).interval_days), (await state(fresh)).status], [1, 'fast_tracked']);
  assert.equal(new Date((await state(soon)).next_review_at).toISOString(), '2026-11-30T05:00:00.000Z', 'already due sooner: untouched');
  for (const id of [levelCheck, older]) assert.equal(new Date((await state(id)).next_review_at).getTime(), later.getTime());
  assert.equal(await pullRecentWords(db, NOW), null, 'only once');
  await db.close();
});

test('one-time pull: today’s mission is rebuilt only if nothing in it is answered', async () => {
  for (const [started, left] of [[false, 0], [true, 1]] as const) {
    const db = await createTestDb();
    const unit = await addUnit(db, 'A1.1', 1);
    const id = await noun(db, unit, 'Heute', 'today');
    await savedMission(db, TODAY, [{ kind: 'new', word: card(id), canFastTrack: true }], [started ? got : null]);
    await db.query(`UPDATE missions SET current_index = $1, completed_at = NULL WHERE mission_date = $2`, [started ? 1 : 0, TODAY]);
    await pullRecentWords(db, NOW);
    const rows = await db.query(`SELECT id FROM missions WHERE mission_date = $1`, [TODAY]);
    assert.equal(rows.rows.length, left, started ? 'a started mission stays' : 'an untouched one goes');
    await db.close();
  }
});
