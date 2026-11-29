import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncContent } from '../src/db/content-sync';
import { toPlayableAudio } from '../src/lib/ai/wav';
import { givesAway, roleplay, tidyComment, writeCheck } from '../src/lib/friday/brain';
import { diffWords, typedCorrectly } from '../src/lib/friday/diff';
import { buildMission } from '../src/lib/mission/builder';
import { fakeGemini, reply } from './helpers/fake-gemini';
import { addItem, addUnit, createTestDb } from './helpers/test-db';

const NOW = new Date('2026-11-29T12:00:00Z');
const TEXT = 'Ich fahre mit der Bus. Der Tasche ist neu.';

const answer = {
  corrected: 'Ich fahre mit dem Bus. Die Tasche ist neu.',
  note: 'Watch the dative after mit.',
  fixes: [
    { wrong: 'mit der Bus', right: 'mit dem Bus', sentence: 'Ich fahre mit dem Bus.', english: 'I take the bus.', reason: '"mit" takes the dative.', type: 'case', word: '' },
    { wrong: 'Der Tasche', right: 'Die Tasche', sentence: 'Die Tasche ist neu.', english: 'The bag is new.', reason: 'Tasche is die.', type: 'article', word: 'die Tasche' },
    { wrong: 'Ich habe gegangen', right: 'Ich bin gegangen', reason: 'invented: Dev never wrote this', type: 'verb' },
  ],
};

async function setup() {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1');
  const tasche = await addItem(db, unit, { german_text: 'die Tasche', content_id: 'tasche' });
  await db.query(`INSERT INTO user_memory_state (item_id, status, interval_days, repetitions) VALUES ($1, 'fast_tracked', 21, 3)`, [tasche]);
  return { db, tasche };
}

type Db = Awaited<ReturnType<typeof createTestDb>>;
const state = async (db: Db, id: number) =>
  (await db.query<{ status: string; next_review_at: string }>(`SELECT status, next_review_at FROM user_memory_state WHERE item_id = $1`, [id])).rows[0];
const cards = async (db: Db) =>
  (await db.query<{ id: number; german_text: string; english_meaning: string; fix_wrong: string; is_active: boolean }>(
    `SELECT id, german_text, english_meaning, fix_wrong, is_active FROM lexicon_items WHERE source_pdf = 'friday'`
  )).rows;

test('write-check: mistakes are counted and become SRS reviews', async () => {
  const { db, tasche } = await setup();
  const g = fakeGemini(() => reply(answer));
  const r = await writeCheck(db, { message: TEXT }, { now: NOW, transport: g.transport });

  assert.equal(r.corrected, answer.corrected);
  assert.deepEqual(r.fixes!.map((f) => [f.wrong, f.saved]), [['mit der Bus', 'card'], ['Der Tasche', 'word']], 'the invented fix is dropped');

  const mistakes = (await db.query<{ mistake_key: string; mistake_type: string; count: number }>(
    `SELECT mistake_key, mistake_type, count FROM mistakes ORDER BY mistake_type`
  )).rows;
  assert.deepEqual(mistakes.map((m) => [m.mistake_key, m.count]), [[`item:${tasche}:article`, 1], ['topic:friday:case', 1]]);

  // the known word goes back into learning, due in 12 hours
  const word = await state(db, tasche);
  assert.equal(word.status, 'learning');
  assert.equal(new Date(word.next_review_at).toISOString(), '2026-11-30T00:00:00.000Z');

  // the sentence became a new card with its own review
  const [card] = await cards(db);
  assert.equal(card.german_text, 'Ich fahre mit dem Bus.');
  assert.equal(card.english_meaning, 'I take the bus.');
  assert.equal(card.fix_wrong, 'mit der Bus');
  assert.equal((await state(db, card.id)).status, 'learning');
  await db.close();
});

test('the same mistake again: card updated (not doubled), count rises, third time is firm', async () => {
  const { db } = await setup();
  const g = fakeGemini(() => reply(answer));
  const run = () => writeCheck(db, { message: TEXT }, { now: NOW, transport: g.transport });
  const first = await run();
  const second = await run();
  const third = await run();
  assert.deepEqual([first, second, third].map((r) => r.fixes![0].strictness), ['gentle', 'reminder', 'firm']);
  assert.equal(third.fixes![0].count, 3);
  assert.equal(third.fixes![0].typeThis, 'mit dem Bus');
  assert.equal(first.fixes![0].typeThis, undefined);
  assert.equal((await cards(db)).length, 1);
  await db.close();
});

test('only capitals or commas differ: shown, but no review card', async () => {
  const { db } = await setup();
  const g = fakeGemini(() => reply({ corrected: 'Ich mag Reis.', note: '', fixes: [{ wrong: 'reis', right: 'Reis', reason: 'Nouns are capitalised.', type: 'spelling' }] }));
  const r = await writeCheck(db, { message: 'Ich mag reis.' }, { now: NOW, transport: g.transport });
  assert.equal(r.fixes!.length, 1);
  assert.equal(r.fixes![0].saved, null);
  assert.equal((await cards(db)).length, 0);
  await db.close();
});

test('roleplay: reply in role, small fixes saved the same way', async () => {
  const { db } = await setup();
  const g = fakeGemini(() => reply({ de: 'Gern! Wohin fahren Sie?', en: 'Sure! Where are you going?', fixes: [answer.fixes[0]] }));
  const r = await roleplay(db, { mode: 'roleplay', sceneId: 'sbb', message: 'Ich fahre mit der Bus.' }, { now: NOW, transport: g.transport });
  assert.deepEqual(r.lines[0], { lang: 'de', text: 'Gern! Wohin fahren Sie?' });
  assert.equal(r.fixes![0].saved, 'card');
  assert.equal((await cards(db)).length, 1);
  assert.match(String(g.calls[0].config?.systemInstruction), /SBB counter clerk/);
  await db.close();
});

test('fix cards show up in the next mission and survive a word-list update', async () => {
  const { db } = await setup();
  const g = fakeGemini(() => reply(answer));
  await writeCheck(db, { message: TEXT }, { now: NOW, transport: g.transport });

  await syncContent(
    db,
    [{ id: 'tasche', rank: 1, german: 'Tasche', article: 'die', plural: 'Taschen', pos: 'noun', level: 'A1.1', topics: ['alltag'], english: 'bag', hindi: '', hindi_bridge: '', example_de: 'Die Tasche ist neu.', example_en: 'The bag is new.', ch_note: '', source: 'goethe-a1' }],
    { legacyFixes: {} }
  );
  const [card] = await cards(db);
  assert.equal(card.is_active, true);

  const mission = await buildMission(db, new Date('2026-11-30T09:00:00Z'));
  const step = mission.steps.find((s) => s.kind === 'review' && s.word.itemId === card.id);
  assert.ok(step && step.kind === 'review', 'due the next morning');
  assert.equal(step.word.german, 'Ich fahre mit dem Bus.');
  assert.equal(step.word.fix?.wrong, 'mit der Bus');
  assert.equal(step.word.english, 'I take the bus.');
  await db.close();
});

test('comments are cut to two short sentences, at most one emoji', () => {
  assert.equal(tidyComment('"Nice try. Die Tasche, not der. And one more thing to say."'), 'Nice try. Die Tasche, not der.');
  assert.equal(tidyComment('Na gut 😄😄 z. B. morgen.'), 'Na gut 😄 z. B. morgen.');
  assert.equal(tidyComment('The book will *liegen* flat, **die** `Tasche`.'), 'The book will liegen flat, die Tasche.');
});

test('a hesitation nudge may not contain the meaning', () => {
  assert.equal(givesAway('Think about what you do with the rent each month.', 'rent'), true);
  assert.equal(givesAway('Denk an deine Wohnung. Was zahlst du?', 'rent'), false);
  assert.equal(givesAway('Think of the thing you carry.', 'to lay; to put'), false, '"the" and "to" are not meanings');
});

test('studio voice: raw samples get a WAV header the browser can play', () => {
  const pcm = Buffer.from([1, 0, 2, 0]).toString('base64');
  const out = toPlayableAudio(pcm, 'audio/L16;codec=pcm;rate=24000');
  const bytes = Buffer.from(out.data, 'base64');
  assert.equal(out.mimeType, 'audio/wav');
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
  assert.equal(bytes.readUInt32LE(24), 24000);
  assert.equal(bytes.length, 48);
  assert.deepEqual(toPlayableAudio('abc', 'audio/mpeg'), { data: 'abc', mimeType: 'audio/mpeg' });
});

test('diff marks only what changed; typing check cares about capitals', () => {
  assert.deepEqual(diffWords('Ich fahre mit der Bus.', 'Ich fahre mit dem Bus.'), [
    { text: 'Ich fahre mit', kind: 'same' },
    { text: 'der', kind: 'removed' },
    { text: 'dem', kind: 'added' },
    { text: 'Bus.', kind: 'same' },
  ]);
  assert.ok(typedCorrectly('die Tasche', 'die Tasche.'));
  assert.ok(typedCorrectly('die Strasse', 'die Straße'));
  assert.ok(!typedCorrectly('die tasche', 'die Tasche'));
  assert.ok(!typedCorrectly('der Tasche', 'die Tasche'));
});
