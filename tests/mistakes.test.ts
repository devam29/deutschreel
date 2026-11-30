import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { writeCheck } from '../src/lib/friday/brain';
import { activeCount, activeMistakes, recordMistake, recordRight } from '../src/lib/mistakes';
import { acceptedFor, answerStep, getOrCreateTodayMission, toClientMission } from '../src/lib/mission/store';
import { fakeGemini, reply } from './helpers/fake-gemini';
import { addItem, addUnit, createTestDb, makeDue } from './helpers/test-db';

const NOW = new Date('2026-11-29T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
const W = { correct: false };
const R = { correct: true };

test('cool-down: 3 right answers in a row wipe the count', () => {
  assert.equal(activeCount([W, W, W]), 3);
  assert.equal(activeCount([W, W, W, R, R]), 3, 'two right is not enough');
  assert.equal(activeCount([W, W, W, R, R, R]), 0);
  assert.equal(activeCount([W, R, R, W, R]), 2, 'a wrong answer breaks the run');
  assert.equal(activeCount([W, W, R, R, R, W]), 1, 'starts again from one');
});

test('only the last 30 days count', async () => {
  const db = await createTestDb();
  await recordMistake(db, { topicId: 't', type: 'case', label: 'Dativ' }, daysAgo(45));
  await recordMistake(db, { topicId: 't', type: 'case', label: 'Dativ' }, daysAgo(31));
  await recordMistake(db, { topicId: 't', type: 'case', label: 'Dativ' }, daysAgo(29));
  assert.equal((await activeMistakes(db, NOW)).byType.get('case'), 1);
  // the lifetime record keeps everything
  assert.equal((await db.query<{ count: number }>(`SELECT count FROM mistakes`)).rows[0].count, 3);
  await db.close();
});

test('cool-down is per type and per word', async () => {
  const db = await createTestDb();
  const item = await addItem(db, await addUnit(db, 'A1.1'));
  for (let i = 0; i < 3; i++) await recordMistake(db, { topicId: 't', type: 'case', label: 'Dativ' }, daysAgo(5));
  await recordMistake(db, { topicId: 't', type: 'verb', label: 'Perfekt' }, daysAgo(5));
  await recordMistake(db, { itemId: item, type: 'vocab', label: 'Wort' }, daysAgo(5));
  for (let i = 0; i < 3; i++) await recordRight(db, { type: 'case' }, daysAgo(1));
  const a = await activeMistakes(db, NOW);
  assert.equal(a.byType.get('case'), 0);
  assert.equal(a.byType.get('verb'), 1);
  assert.equal(a.byItem.get(item), 1);
  await db.close();
});

test('missions: spaced reviews rated right cool a word down; the card shows the active count', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1');
  const item = await addItem(db, unit);
  await makeDue(db, item, 5);
  // Due relative to the test's fixed date, not to the day the test happens to run.
  await db.query(`UPDATE user_memory_state SET next_review_at = $1`, [daysAgo(1).toISOString()]);
  for (let i = 0; i < 14; i++) await addItem(db, unit);
  for (let i = 0; i < 3; i++) await recordMistake(db, { itemId: item, type: 'vocab', label: 'x' }, daysAgo(2));
  await recordRight(db, { type: 'vocab', itemId: item }, daysAgo(1));
  await recordRight(db, { type: 'vocab', itemId: item }, daysAgo(1));

  const row = await getOrCreateTodayMission(db, NOW);
  const card = async () => (await toClientMission(db, row, NOW)).steps[0];
  assert.equal((await card()).mistakeCount, 3);
  // The word is hard (3 misses), so the card may ask Dev to type it.
  const first = row.steps_json[0];
  const typed = first.kind === 'review' ? { typed: acceptedFor(first.word)[0] } : {};
  await answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'word', rating: 'good', ...typed } }, NOW);
  assert.equal((await activeMistakes(db, NOW)).byItem.get(item), 0, 'third right answer in a row');
  await db.close();
});

test('writing: correct use reported by Friday cools a type down, but not in the same breath as a mistake', async () => {
  const db = await createTestDb();
  for (let i = 0; i < 3; i++) await recordMistake(db, { topicId: 't', type: 'case', label: 'Dativ' }, daysAgo(2));
  const good = fakeGemini(() => reply({ corrected: 'Ich fahre mit dem Bus.', note: '', fixes: [], right: ['case', 'case', 'word choice', 'nonsense'] }));
  const ask = () => writeCheck(db, { message: 'Ich fahre mit dem Bus.' }, { now: NOW, transport: good.transport });
  await ask();
  await ask();
  assert.equal((await activeMistakes(db, NOW)).byType.get('case'), 3);
  await ask();
  assert.equal((await activeMistakes(db, NOW)).byType.get('case'), 0, 'once per message, three messages');

  const mixed = fakeGemini(() =>
    reply({
      corrected: 'Ich fahre mit dem Bus.', note: '', right: ['case'],
      fixes: [{ wrong: 'mit der Bus', right: 'mit dem Bus', reason: 'dative', type: 'case' }],
    })
  );
  const r = await writeCheck(db, { message: 'Ich fahre mit der Bus.' }, { now: NOW, transport: mixed.transport });
  assert.equal(r.fixes![0].count, 1, 'after the cool-down this is a first mistake again');
  assert.equal(r.fixes![0].strictness, 'gentle');
  assert.equal((await db.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM mistake_events WHERE correct`)).rows[0].n, 3);
  await db.close();
});

test('older mistakes are turned into events exactly once', async () => {
  const db = await createTestDb();
  const schema = fs.readFileSync(path.resolve(__dirname, '../src/db/schema.sql'), 'utf8');
  await db.query(`DELETE FROM friday_state WHERE key = 'mistake_events_backfilled'`);
  await db.query(
    `INSERT INTO mistakes (mistake_key, topic_id, mistake_type, count, first_seen, last_seen) VALUES ('topic:a:case', 'a', 'case', 4, $1, $2)`,
    [daysAgo(40).toISOString(), daysAgo(3).toISOString()]
  );
  await db.exec(schema);
  await db.exec(schema);
  assert.equal((await db.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM mistake_events`)).rows[0].n, 4);
  assert.equal((await activeMistakes(db, NOW)).byType.get('case'), 3, 'the one from 40 days ago has faded');
  await db.close();
});
