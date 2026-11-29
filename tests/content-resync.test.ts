import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncContent } from '../src/db/content-sync';
import { matchKey } from '../src/lib/content/normalize';
import { assignIds } from '../src/lib/content/ids';
import type { VocabEntry } from '../src/lib/content/types';
import { addItem, addUnit, createTestDb } from './helpers/test-db';

/* What happens when the content files change AFTER Dev's DB was already migrated. */

const entry = (id: string, german: string, over: Partial<VocabEntry> = {}): VocabEntry => ({
  id, german, article: 'der', plural: `${german}e`, pos: 'noun', level: 'A1.1', topics: ['alltag'], english: 'x', hindi: '',
  hindi_bridge: '', example_de: `Der ${german} ist da.`, example_en: 'x', rank: 1, ch_note: '', source: 'goethe-a1', ...over,
});

test('a second sync does not bring an old card\'s stale progress back', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1');
  const old = await addItem(db, unit, { german_text: 'der Arzt', content_id: null });
  await db.query(`INSERT INTO user_memory_state (item_id, status, interval_days, repetitions) VALUES ($1, 'fast_tracked', 14, 3)`, [old]);

  await syncContent(db, [entry('arzt', 'Arzt')]);
  const state = async () =>
    (await db.query<{ status: string }>(
      `SELECT m.status FROM user_memory_state m JOIN lexicon_items l ON l.id = m.item_id WHERE l.content_id = 'arzt'`
    )).rows[0].status;
  assert.equal(await state(), 'fast_tracked');

  // Dev forgets the word afterwards; then the word list gets new words.
  await db.query(
    `UPDATE user_memory_state SET status = 'learning', interval_days = 1 WHERE item_id = (SELECT id FROM lexicon_items WHERE content_id = 'arzt')`
  );
  const report = await syncContent(db, [entry('arzt', 'Arzt'), entry('baum', 'Baum')]);
  assert.equal(await state(), 'learning');
  assert.equal(report.matched, 0);
});

test('a kept "legacy" card moves over when its word is added later', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1');
  const old = await addItem(db, unit, { german_text: 'das Wohnzimmer', content_id: null });
  await db.query(`INSERT INTO user_memory_state (item_id, status, interval_days, repetitions) VALUES ($1, 'mastered', 21, 4)`, [old]);

  const first = await syncContent(db, [entry('arzt', 'Arzt')]);
  assert.equal(first.unmatchedKeptActive.length, 1);
  const second = await syncContent(db, [entry('arzt', 'Arzt'), entry('wohnzimmer', 'Wohnzimmer', { article: 'das' })]);
  assert.equal(second.matched, 1);
  const rows = (await db.query<{ content_id: string | null; is_active: boolean; status: string | null }>(
    `SELECT l.content_id, l.is_active, m.status FROM lexicon_items l LEFT JOIN user_memory_state m ON m.item_id = l.id ORDER BY l.id`
  )).rows;
  assert.equal(rows.find((r) => r.content_id === null)?.is_active, false);
  assert.equal(rows.find((r) => r.content_id === 'wohnzimmer')?.status, 'mastered');
});

test('published ids never move to another word', () => {
  const named = (german: string, article: VocabEntry['article'], plural: string | null, order: number) => ({
    id: '', german, article, plural, source: 'goethe-a2', _order: order,
  });
  const published = [{ ...named('Bank', 'die', 'Banken', 5), id: 'bank' }];
  // A homograph now appears EARLIER in the list: it must not steal "bank".
  const entries = [named('Bank', 'die', 'Bänke', 1), named('Bank', 'die', 'Banken', 5)];
  assignIds(entries, published);
  assert.deepEqual(entries.map((e) => e.id), ['bank-2', 'bank']);
  // A corrected plural keeps the id.
  const fixed = [named('Bank', 'die', 'Banks', 5)];
  assignIds(fixed, published);
  assert.equal(fixed[0].id, 'bank');
  // The word is now found in an earlier list: same id.
  const movedList = [{ ...named('Bank', 'die', 'Banken', 5), source: 'goethe-a1' }];
  assignIds(movedList, published);
  assert.equal(movedList[0].id, 'bank');
});

test('words that differ only by an umlaut are different words', () => {
  assert.notEqual(matchKey('drucken', null), matchKey('drücken', null));
  assert.notEqual(matchKey('schon', null), matchKey('schön', null));
  assert.equal(matchKey('sich freuen', null), matchKey('freuen', null));
  assert.equal(matchKey('Fußball', 'der'), matchKey('Fussball', 'der'));
});

test('broken old cards move to the right word and the stronger state wins', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1');
  const state = (item: number, status: string, days: number) =>
    db.query(`INSERT INTO user_memory_state (item_id, status, interval_days, repetitions) VALUES ($1, $2, $3, 2)`, [item, status, days]);
  await state(await addItem(db, unit, { german_text: 'der Tasche', content_id: null }), 'fast_tracked', 21);
  await state(await addItem(db, unit, { german_text: 'die Fragen', content_id: null }), 'learning', 1);
  await state(await addItem(db, unit, { german_text: 'die Fragen', content_id: null }), 'mastered', 30);
  const entries = [
    entry('tasche', 'Tasche', { article: 'die' }),
    entry('frage', 'Frage', { article: 'die' }),
  ];

  // First run without the fix list: both cards stay as old-style reviews.
  const before = await syncContent(db, entries, { legacyFixes: {} });
  assert.equal(before.unmatchedKeptActive.length, 3);

  const report = await syncContent(db, entries, { legacyFixes: { 'der Tasche': 'die Tasche', 'die Fragen': 'die Frage' } });
  assert.equal(report.matched, 3);
  assert.deepEqual(report.moved.map((m) => `${m.from}>${m.to}`).sort(), [
    'der Tasche>die Tasche', 'die Fragen>die Frage', 'die Fragen>die Frage',
  ]);
  const rows = (await db.query<{ content_id: string | null; is_active: boolean; status: string; interval_days: number }>(
    `SELECT l.content_id, l.is_active, m.status, m.interval_days FROM lexicon_items l JOIN user_memory_state m ON m.item_id = l.id`
  )).rows;
  const by = (id: string) => rows.find((r) => r.content_id === id)!;
  assert.equal(by('tasche').status, 'fast_tracked');
  assert.equal(by('frage').status, 'mastered');
  assert.equal(by('frage').interval_days, 30);
  assert.ok(rows.filter((r) => r.content_id === null).every((r) => !r.is_active), 'old cards switched off, not deleted');
  assert.equal(rows.filter((r) => r.content_id === null).length, 3);
});
