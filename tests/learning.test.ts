import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appearancesUpTo,
  decideLearning,
  LATER_GAP,
  MAX_APPEARANCES,
  planNewWordRepeats,
  previewForStep,
  reschedule,
  soonGap,
} from '../src/lib/mission/learning';
import { acceptedFor, answerStep, getOrCreateTodayMission, toClientMission } from '../src/lib/mission/store';
import type { MissionStep, StepAnswer, WordCardData } from '../src/lib/mission/types';
import { addItem, addUnit, createTestDb } from './helpers/test-db';
import { dueIn } from '../src/db/sm2';
import type { DbClient } from '../src/db/client';

const card = (itemId: number): WordCardData => ({
  itemId, german: `Wort${itemId}`, article: 'das', plural: '', english: `word ${itemId}`,
  hindi: null, exampleDe: '', exampleEn: '', chNote: null, level: 'A1.1',
});
const review = (id: number): MissionStep => ({ kind: 'review', word: card(id) });
const fresh = (id: number): MissionStep => ({ kind: 'new', word: card(id), canFastTrack: true });

/** A mature word: learned long ago, 30-day interval, due now. */
async function addMatureDue(db: DbClient, itemId: number) {
  await db.query(
    `INSERT INTO user_memory_state (item_id, status, ease_factor, interval_days, repetitions, next_review_at, last_reviewed_at)
     VALUES ($1, 'mastered', 2.5, 30, 5, NOW() - INTERVAL '2 hours', NOW() - INTERVAL '30 days')`,
    [itemId]
  );
}
const memory = async (db: DbClient, itemId: number) =>
  (await db.query<{ status: string; ease_factor: number; interval_days: number; repetitions: number; next_review_at: string }>(
    `SELECT status, ease_factor, interval_days, repetitions, next_review_at FROM user_memory_state WHERE item_id = $1`,
    [itemId]
  )).rows[0];

/** Answers the current step: words with `rate(step)`, everything else correctly. */
function answerFor(step: MissionStep, rating: 'again' | 'hard' | 'good' | 'easy' | 'know'): StepAnswer {
  if (step.kind === 'review' || step.kind === 'new') {
    const typed = step.kind === 'review' && step.mode === 'produce' ? { typed: acceptedFor(step.word)[0] } : {};
    return { kind: 'word', rating, ...typed };
  }
  if (step.kind === 'grammar-intro') return { kind: 'grammar-intro' };
  if (step.kind === 'grammar-drill') return { kind: 'choice', choiceIndex: step.drill.correctIndex };
  if (step.kind === 'lesson') return { kind: 'lesson' };
  if (step.kind === 'exercise') {
    return step.drill.type === 'mc'
      ? { kind: 'exercise', choice: step.drill.correct }
      : { kind: 'exercise', text: step.drill.answers[0] };
  }
  if (step.kind === 'sentence') return { kind: 'sentence', skip: true };
  return { kind: 'choice', choiceIndex: step.options.findIndex((o) => o.isCorrect) };
}

/* ---------- Pure rules ---------- */

test('rules: new word enters learning; "I know this" and Easy skip it', () => {
  assert.deepEqual(decideLearning(fresh(1) as never, 'good', 1).needs, [1, 2]);
  assert.equal(decideLearning(fresh(1) as never, 'again', 1).mistake, false, 'not knowing a NEW word is no mistake');
  assert.equal(decideLearning(fresh(1) as never, 'know', 1).graduate, true);
  assert.equal(decideLearning(fresh(1) as never, 'easy', 1).graduate, true);
});

test('rules: Hard repeats the same step once more; Again restarts at step 1', () => {
  const s1: MissionStep = { kind: 'review', word: card(1), learn: { stage: 1, origin: 'new' } };
  const s2: MissionStep = { kind: 'review', word: card(1), learn: { stage: 2, origin: 'new' } };
  assert.deepEqual(decideLearning(s1 as never, 'hard', 2).needs, [1, 2]);
  assert.deepEqual(decideLearning(s2 as never, 'hard', 3).needs, [2]);
  assert.deepEqual(decideLearning(s2 as never, 'again', 3).needs, [1, 2]);
  assert.equal(decideLearning(s2 as never, 'good', 3).graduate, true, 'graduates after passing step 2');
  const capped = decideLearning(s2 as never, 'again', MAX_APPEARANCES);
  assert.equal(capped.gaveUp, true, 'stops after too many repeats');
  assert.deepEqual(capped.needs, []);
});

test('reschedule: repeat comes back after 3-5 other cards, step 2 later', () => {
  const steps = [review(7), ...Array.from({ length: 15 }, (_, i) => review(100 + i))];
  const out = reschedule(steps, steps.map(() => null), 0, [1, 2], 'again');
  const at = out.steps.map((s, i) => (s.kind === 'review' && s.learn ? i : -1)).filter((i) => i >= 0);
  assert.equal(at.length, 2);
  const gap1 = at[0] - 1;
  assert.ok(gap1 >= 3 && gap1 <= 5, `step 1 after ${gap1} other cards`);
  assert.equal(gap1, soonGap(7));
  assert.equal(at[1] - at[0] - 1, LATER_GAP, 'step 2 comes later');
  assert.equal(out.results.length, out.steps.length, 'results stay aligned');
});

test('reschedule: near the end of a mission, repeats are added at the end', () => {
  const steps = [review(1), review(2)];
  const out = reschedule(steps, [null, null], 0, [1, 2], 'again');
  assert.equal(out.steps.length, 4);
  assert.deepEqual(out.steps.slice(2).map((s) => s.kind === 'review' && s.learn?.stage), [1, 2]);
});

test('planned repeats: 12 new words → 24 repeat steps, never right after their word', () => {
  const steps = Array.from({ length: 12 }, (_, i) => fresh(i + 1));
  const out = planNewWordRepeats(steps);
  assert.equal(out.length, 36);
  out.forEach((s, i) => {
    if (s.kind === 'review' && s.learn?.stage === 1) {
      const first = out.findIndex((x) => x.kind === 'new' && x.word.itemId === s.word.itemId);
      assert.ok(i - first - 1 >= 3, 'at least 3 other cards in between');
    }
  });
});

test('button labels: "this session" while learning, real days on graduation', () => {
  const s2: MissionStep = { kind: 'review', word: card(1), learn: { stage: 2, origin: 'new' } };
  const learningState = { status: 'learning' as const, ease_factor: 2.5, interval_days: 0, repetitions: 0, mistake_count: 0 };
  const pNew = previewForStep(fresh(1) as never, null, 1);
  assert.equal(pNew.again, 'this session');
  assert.equal(pNew.good, 'this session');
  assert.equal(pNew.easy, '4 days');
  const p2 = previewForStep(s2 as never, learningState, 3);
  assert.equal(p2.good, 'tomorrow', 'a new word graduates to the next day');
  assert.equal(p2.hard, 'this session');
  const mature = { status: 'mastered' as const, ease_factor: 2.5, interval_days: 30, repetitions: 5, mistake_count: 0 };
  const pOld = previewForStep(review(1) as never, mature, 1);
  assert.equal(pOld.again, 'this session', 'forgotten old word is relearned today');
  assert.equal(pOld.good, '75 days');
});

/* ---------- Through the real mission store (in-memory Postgres) ---------- */

test('forgotten card repeats in the same mission, then graduates after 2 passes', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1', 1);
  const oldId = await addItem(db, unit);
  await addMatureDue(db, oldId);
  for (let i = 0; i < 14; i++) await addItem(db, unit);

  let row = await getOrCreateTodayMission(db);
  assert.equal(row.steps_json[0].kind, 'review');
  const before = row.steps_json.length;

  // Lapse: forget the mature word
  row = await answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'word', rating: 'again' } });
  assert.equal(row.steps_json.length, before + 2, '2 extra steps (shown as 23 → 25 style growth)');
  const lapsed = await memory(db, oldId);
  assert.equal(lapsed.ease_factor, 2.3, 'ease drops by 0.2 as sm2.ts does');
  assert.equal(lapsed.repetitions, 0);
  const client = await toClientMission(db, row);
  assert.equal(client.total, before + 2, 'progress bar uses the new total');

  // Play on with Good everywhere until the mission is done
  const seenAt: number[] = [];
  while (!row.completed_at) {
    const i = row.current_index;
    const step = row.steps_json[i];
    if (step.kind === 'review' && step.word.itemId === oldId) seenAt.push(i);
    row = await answerStep(db, { missionId: row.id, stepIndex: i, answer: answerFor(step, 'good') });
  }
  assert.equal(seenAt.length, 2, 'came back twice in the same mission');
  assert.ok(seenAt[0] >= 4 && seenAt[0] <= 6, `first repeat after 3-5 cards (at ${seenAt[0]})`);
  const graduated = await memory(db, oldId);
  assert.equal(graduated.interval_days, 1, 'relearned: back tomorrow, then up the steps again');
  assert.ok(row.results_json[seenAt[1]]?.graduated);
  assert.equal(row.summary_json?.relearned, 1);

  // New words went through their 2 learning steps and graduated ONCE (reps 1, not 3)
  const newIds = row.steps_json.filter((s) => s.kind === 'new').map((s) => (s.kind === 'new' ? s.word.itemId : 0));
  for (const id of newIds) {
    const m = await memory(db, id);
    assert.equal(m.repetitions, 1, 'scheduled once at graduation');
    assert.equal(m.interval_days, 1);
  }
  assert.equal(row.summary_json?.wordsLearned, newIds.length);
  await db.close();
});

test('Hard on a learning card repeats it once more; Easy on a new word removes its repeats', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1', 1);
  for (let i = 0; i < 14; i++) await addItem(db, unit);
  let row = await getOrCreateTodayMission(db);
  const n0 = row.steps_json.length;

  // Step 0 is a new word: Easy → graduates now, its 2 planned repeats disappear
  assert.equal(row.steps_json[0].kind, 'new');
  row = await answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'word', rating: 'easy' } });
  assert.equal(row.steps_json.length, n0 - 2);

  // Find the first repeat card and press Hard → one extra repeat
  while (!(row.steps_json[row.current_index].kind === 'review')) {
    const i = row.current_index;
    row = await answerStep(db, { missionId: row.id, stepIndex: i, answer: answerFor(row.steps_json[i], 'good') });
  }
  const n1 = row.steps_json.length;
  const i = row.current_index;
  row = await answerStep(db, { missionId: row.id, stepIndex: i, answer: { kind: 'word', rating: 'hard' } });
  assert.equal(row.steps_json.length, n1 + 1, 'Hard adds exactly one repeat');
  await db.close();
});

test('a new word never reached graduation stays "learning" and comes back tomorrow', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1', 1);
  for (let i = 0; i < 14; i++) await addItem(db, unit);
  let row = await getOrCreateTodayMission(db);
  const id = row.steps_json[0].kind === 'new' ? row.steps_json[0].word.itemId : 0;
  row = await answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'word', rating: 'good' } });
  const m = await memory(db, id);
  assert.equal(m.status, 'learning');
  assert.equal(m.repetitions, 0, 'no SM-2 progress yet');
  assert.equal(new Date(m.next_review_at).getTime(), dueIn(1).getTime(), 'due from the start of tomorrow if Dev stops now');
  await db.close();
});

test('existing review data and old (step 3) missions still load and work', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1', 1);
  const a = await addItem(db, unit);
  const b = await addItem(db, unit);
  await addMatureDue(db, a);
  // A mission saved by step 3: no `learn` fields, no planned repeats
  const oldSteps: MissionStep[] = [review(a), { kind: 'new', word: card(b), canFastTrack: true }];
  oldSteps[0] = { kind: 'review', word: { ...card(a) } };
  const { learningDate } = await import('../src/lib/zurich-date');
  await db.query(
    `INSERT INTO missions (mission_date, steps_json, results_json, estimated_minutes, build_stats_json)
     VALUES ($1, $2::jsonb, '[null,null]'::jsonb, 2, '{}'::jsonb)`,
    [learningDate(), JSON.stringify(oldSteps)]
  );
  let row = await getOrCreateTodayMission(db);
  assert.equal(row.steps_json.length, 2, 'old mission is reused, not rebuilt');
  const client = await toClientMission(db, row);
  assert.equal(client.steps[0].intervals?.good, '75 days', 'old 30-day word: real SM-2 interval (30 × 2.5)');
  assert.equal(client.counts.repeats, 0);

  row = await answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'word', rating: 'good' } });
  assert.equal((await memory(db, a)).interval_days, 75);
  row = await answerStep(db, { missionId: row.id, stepIndex: 1, answer: { kind: 'word', rating: 'good' } });
  assert.equal(row.steps_json.length, 4, 'new word in an old mission still gets its 2 learning steps');
  while (!row.completed_at) {
    const i = row.current_index;
    row = await answerStep(db, { missionId: row.id, stepIndex: i, answer: { kind: 'word', rating: 'good' } });
  }
  assert.equal(row.summary_json?.wordsLearned, 1);
  assert.equal(appearancesUpTo(row.steps_json, 3), 3);
  await db.close();
});
