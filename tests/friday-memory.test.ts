import { test } from 'node:test';
import assert from 'node:assert/strict';
import { remember } from '../src/lib/friday/brain';
import { isLifeWord, lifeWordSet } from '../src/lib/friday/life-words';
import { addFacts, forgetFact, listFacts, sensitiveReason } from '../src/lib/friday/memory';
import { fakeGemini, reply } from './helpers/fake-gemini';
import { createTestDb } from './helpers/test-db';

const NEVER_STORE = [
  'His password for the ETH portal is Sonne123.',
  'Mein Passwort ist geheim.',
  'Earns 2500 CHF a month as an assistant.',
  'Pays rent of 900 francs.',
  'Has debt with a bank.',
  'His IBAN is CH93 0076 2011 6238 5295 7.',
  'Is worried about money.',
  'Has been ill with a fever this week.',
  'Takes medication for anxiety.',
  'Has a doctor appointment on Friday.',
  'Has a girlfriend in Delhi.',
  'Is not religious.',
  'Voted for a political party.',
  'His visa expires next year.',
  'Lives at Universitätstrasse 12.',
  'Phone number is 079 123 45 67.',
  'Email is someone@example.com.',
];

const FINE = [
  'Studies satellite communication at ETH.',
  'Finds the dative case hard.',
  'Plays badminton on Tuesdays.',
  'Wants to understand SBB announcements.',
  'Likes cooking dal and rice.',
];

test('private facts are refused in code', () => {
  for (const f of NEVER_STORE) assert.ok(sensitiveReason(f), `should be refused: ${f}`);
  for (const f of FINE) assert.equal(sensitiveReason(f), null, `should be kept: ${f}`);
});

test('addFacts: filters, avoids duplicates, keeps at most 3 per chat', async () => {
  const db = await createTestDb();
  const saved = await addFacts(db, [NEVER_STORE[0], ...FINE, FINE[0], 42, '']);
  assert.deepEqual(saved, FINE.slice(0, 3));
  assert.deepEqual(await addFacts(db, ['studies satellite communication at ETH']), [], 'same fact, other spelling');
  const facts = await listFacts(db);
  assert.ok(facts.every((f) => !sensitiveReason(f.fact)));
  await db.close();
});

test('after a chat: even if the AI suggests private facts, they are not stored', async () => {
  const db = await createTestDb();
  const g = fakeGemini(() => reply({ facts: [NEVER_STORE[2], NEVER_STORE[7], 'Plays badminton on Tuesdays.'] }));
  const saved = await remember(db, ['I play badminton every Tuesday and I earn 2500 a month.'], { transport: g.transport });
  assert.deepEqual(saved, ['Plays badminton on Tuesdays.']);
  assert.equal(g.calls[0].model, 'gemini-3.5-flash-lite', 'memory uses the light model');
  const all = (await db.query<{ fact: string }>(`SELECT fact FROM friday_memory`)).rows.map((r) => r.fact);
  assert.ok(!all.some((f) => /2500|fever/.test(f)));
  await db.close();
});

test('a chat with nothing in it costs nothing', async () => {
  const db = await createTestDb();
  const g = fakeGemini(() => reply({ facts: [] }));
  await remember(db, ['ok', '  '], { transport: g.transport });
  assert.equal(g.calls.length, 0);
  await db.close();
});

test('forgotten facts stay forgotten (the starter facts are seeded only once)', async () => {
  const db = await createTestDb();
  const first = await listFacts(db);
  assert.ok(first.some((f) => /Zürich/.test(f.fact)));
  const cooking = first.find((f) => /cooking/i.test(f.fact))!;
  assert.equal(await forgetFact(db, cooking.id), true);
  const after = await listFacts(db);
  assert.equal(after.length, first.length - 1);
  assert.ok(!after.some((f) => /cooking/i.test(f.fact)));

  // life words follow the memory
  assert.ok(isLifeWord('die Pfanne', lifeWordSet(first.map((f) => f.fact))));
  assert.ok(!isLifeWord('die Pfanne', lifeWordSet(after.map((f) => f.fact))));
  assert.ok(isLifeWord('die Haltestelle', lifeWordSet(after.map((f) => f.fact))));
  await db.close();
});
