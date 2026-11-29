import test from 'node:test';
import assert from 'node:assert/strict';
import { decodePlural, matchKey, parseHead, slugify, umlaut } from '../src/lib/content/normalize';
import { exampleHasWord, validateAll, validateEntry } from '../src/lib/content/validate';
import type { VocabEntry } from '../src/lib/content/types';
import { moreAdvanced, syncContent } from '../src/db/content-sync';
import { buildMission } from '../src/lib/mission/builder';
import { buildPlacementCheck } from '../src/lib/placement';
import { addItem, addUnit, createTestDb } from './helpers/test-db';
import type { DbClient } from '../src/db/client';

const entry = (over: Partial<VocabEntry> = {}): VocabEntry => ({
  id: 'arzt',
  german: 'Arzt',
  article: 'der',
  plural: 'Ärzte',
  pos: 'noun',
  level: 'A1.1',
  rank: 1,
  topics: ['gesundheit'],
  english: 'doctor',
  hindi: 'डॉक्टर',
  hindi_bridge: '',
  example_de: 'Morgen habe ich einen Termin beim Arzt.',
  example_en: 'Tomorrow I have an appointment at the doctor.',
  ch_note: '',
  source: 'goethe-a1',
  ...over,
});

/* ---------------- Parsing the official lists ---------------- */

test('parse: articles + the lists\' plural shorthand', () => {
  const cases: [string, string, string | null, string | null][] = [
    ['der Arzt, -Ä, e', 'Arzt', 'der', 'Ärzte'],
    ['das Haus, -ä, er', 'Haus', 'das', 'Häuser'],
    ['das Buch, ¨-er', 'Buch', 'das', 'Bücher'],
    ['die Adresse,-en', 'Adresse', 'die', 'Adressen'],
    ['das Brötchen, –', 'Brötchen', 'das', 'Brötchen'],
    ['der Apfel, -Ä', 'Apfel', 'der', 'Äpfel'],
    ['das Praktikum, -a', 'Praktikum', 'das', 'Praktika'],
    ['der Saal, Säle', 'Saal', 'der', 'Säle'],
    ['die Angst, “-e', 'Angst', 'die', 'Ängste'],
    ['das Fieber (Sg.)', 'Fieber', 'das', 'no plural'],
    ['die Eltern (pl.)', 'Eltern', 'die', 'plural only'],
  ];
  for (const [head, german, article, plural] of cases) {
    const p = parseHead(head)!;
    assert.deepEqual([p.german, p.article, p.plural], [german, article, plural], head);
  }
  assert.equal(umlaut('Baum'), 'Bäum', '"au" gets the umlaut on the a');
  assert.equal(decodePlural('Thema', '-en'), 'Themen');
});

test('parse: reflexive verbs, stems, notes and regional markers', () => {
  assert.equal(parseHead('(sich) anmelden')!.german, 'sich anmelden');
  assert.equal(parseHead('anmelden (sich)')!.german, 'sich anmelden');
  assert.equal(parseHead('jed-')!.german, 'jeder');
  assert.equal(parseHead('Lieblings-'), null, 'word-formation note, not a word');
  assert.equal(parseHead('(z. B. Feierabend'), null);
  const velo = parseHead('das Velo, -s (CH) → Fahrrad')!;
  assert.deepEqual(velo.regions, ['CH']);
  assert.equal(velo.standardEquivalent, 'Fahrrad');
  const steig = parseHead('der Bahnsteig, -e (D, A) → CH: Perron')!;
  assert.equal(steig.swissEquivalent, 'Perron');
  assert.equal(parseHead('der Kollege, -n / die Kollegin, -nen')!.german, 'Kollege');
  assert.equal(slugify('Fußgängerzone'), 'fussgaengerzone');
  assert.equal(matchKey('sich anmelden', null), matchKey('anmelden', null));
});

/* ---------------- Validation ---------------- */

test('validation: a good entry passes', () => {
  assert.deepEqual(validateEntry(entry()), []);
});

test('validation: nouns need der/die/das and a plural (or "no plural")', () => {
  assert.ok(validateEntry(entry({ article: null })).includes('noun without der/die/das'));
  assert.ok(validateEntry(entry({ plural: null })).some((e) => e.includes('plural')));
  assert.deepEqual(validateEntry(entry({ plural: 'no plural' })), []);
  assert.ok(validateEntry(entry({ id: 'gut', german: 'gut', pos: 'adjective', article: 'der', plural: null, example_de: 'Das ist gut.' })).includes('article on a non-noun'));
});

test('validation: Hindi must be Devanagari only, no placeholders', () => {
  assert.ok(validateEntry(entry({ hindi: 'doctor' })).includes('hindi has non-Devanagari text'));
  assert.ok(validateEntry(entry({ hindi: 'April — संदर्भ में सीखें' })).some((e) => e.startsWith('hindi')));
  assert.ok(validateEntry(entry({ hindi_bridge: 'डॉक्टर (doctor)' })).includes('hindi_bridge has non-Devanagari text'));
  assert.ok(validateEntry(entry({ hindi: 'पाठ्यक्रम शब्द' })).includes('hindi is placeholder text'));
  assert.deepEqual(validateEntry(entry({ hindi: '' })), [], 'Hindi is optional');
});

test('validation: example must contain the word, inflected or split forms are fine', () => {
  assert.ok(validateEntry(entry({ example_de: 'Ich trinke gern Tee.' })).includes('example_de does not contain the word'));
  const verb = (german: string, example_de: string, forms?: string[]) =>
    validateEntry(entry({ id: 'v', german, article: null, plural: null, pos: 'verb', example_de, forms }));
  assert.deepEqual(verb('sein', 'Er ist sehr müde.'), []);
  assert.deepEqual(verb('anrufen', 'Peter ruft kurz seine Freundin an.'), []);
  assert.deepEqual(verb('anrufen', 'Ich habe dich gestern angerufen.'), []);
  assert.deepEqual(verb('nehmen', 'Er nimmt den Bus.', ['nimmt', 'nahm', 'hat genommen']), []);
  assert.deepEqual(verb('sich anmelden', 'Wo kann ich mich anmelden?'), []);
  assert.ok(exampleHasWord({ german: 'Bruder', pos: 'noun', plural: 'Brüder' }, 'Meine Brüder wohnen in Bern.'));
  assert.ok(exampleHasWord({ german: 'weh tun', pos: 'phrase', plural: null }, 'Mein Arm tut weh.'));
});

test('validation: placeholder text and duplicates are caught', () => {
  assert.ok(validateEntry(entry({ example_en: 'doctor — official Goethe example' })).includes('placeholder text in example_en'));
  const problems = validateAll([entry(), entry(), entry({ id: 'arzt-2' })]);
  assert.ok(problems.some((p) => p.errors.includes('duplicate id')));
  assert.ok(problems.some((p) => p.errors.some((e) => e.startsWith('duplicate of'))), 'same word twice');
  // Homographs with different plurals are two words
  const bank = entry({ id: 'bank', german: 'Bank', article: 'die', plural: 'Bänke', example_de: 'Wir sitzen auf der Bank.', topics: ['natur'] });
  const bank2 = { ...bank, id: 'bank-2', plural: 'Banken', example_de: 'Ich gehe zur Bank.' };
  assert.deepEqual(validateAll([bank, bank2]), []);
});

/* ---------------- Seeding + migrating Dev's progress ---------------- */

async function oldWorld(db: DbClient) {
  const unit = await addUnit(db, 'A1.1', 1);
  const old = {
    arzt: await addItem(db, unit, { german_text: 'der Arzt', example_sentence_de: 'Der Arzt ist da.' , content_id: null }),
    anrufen: await addItem(db, unit, { german_text: 'anrufen', example_sentence_de: 'Ruf mich an.' , content_id: null }),
    anmelden: await addItem(db, unit, { german_text: 'sich anmelden', example_sentence_de: 'Ich melde mich an.' , content_id: null }),
    arztDup: await addItem(db, unit, { german_text: 'der Arzt', example_sentence_de: 'Ein Arzt hilft.', source_pdf: 'other.pdf' , content_id: null }),
    oddOld: await addItem(db, unit, { german_text: 'das Kursbuchwort', example_sentence_de: 'Das Kursbuchwort ist alt.' , content_id: null }),
    unseenOld: await addItem(db, unit, { german_text: 'die Ecke', example_sentence_de: 'An der Ecke.' , content_id: null }),
  };
  const state = (id: number, status: string, interval: number, reps: number, ease = 2.5) =>
    db.query(
      `INSERT INTO user_memory_state (item_id, status, ease_factor, interval_days, repetitions, next_review_at, mistake_count)
       VALUES ($1, $2, $3, $4, $5, NOW() + make_interval(days => $4), 1)`,
      [id, status, ease, interval, reps]
    );
  await state(old.arzt, 'learning', 1, 1);
  await state(old.arztDup, 'mastered', 30, 5, 2.7); // the more advanced one must win
  await state(old.anrufen, 'fast_tracked', 21, 3);
  await state(old.oddOld, 'learning', 3, 1); // studied, but not in the new lists
  await db.query(`INSERT INTO mistakes (mistake_key, item_id, mistake_type, label, count) VALUES ($1, $2, 'vocab', 'anmelden', 2)`, [
    `item:${old.anmelden}:vocab`,
    old.anmelden,
  ]);
  await db.query(
    // A STARTED mission (an untouched one would simply be rebuilt) with a learning step for "anrufen"
    `INSERT INTO missions (mission_date, steps_json, results_json, current_index) VALUES ('2026-11-28', $1::jsonb, '[null]'::jsonb, 1)`,
    [JSON.stringify([{ kind: 'review', word: { itemId: old.anrufen, german: 'anrufen' }, learn: { stage: 1, origin: 'lapse' } }])]
  );
  return old;
}

const NEW: VocabEntry[] = [
  entry(),
  entry({ id: 'anrufen', german: 'anrufen', article: null, plural: null, pos: 'verb', english: 'to call', hindi: 'फ़ोन करना', example_de: 'Peter ruft seine Freundin an.', example_en: 'Peter calls his girlfriend.', topics: ['kommunikation'], rank: 2 }),
  entry({ id: 'sich-anmelden', german: 'sich anmelden', article: null, plural: null, pos: 'verb', english: 'to register', hindi: '', example_de: 'Wo kann ich mich anmelden?', example_en: 'Where can I register?', topics: ['behörden'], rank: 3 }),
  ...Array.from({ length: 14 }, (_, i) =>
    entry({ id: `wort${i}`, german: `Neuwort${i}`, plural: `Neuwörter${i}`, english: `new word ${i}`, example_de: `Das Neuwort${i} ist schön.`, example_en: 'x', rank: 10 + i, article: 'das' })
  ),
  entry({ id: 'zug', german: 'Zug', plural: 'Züge', level: 'A2.1', source: 'goethe-a2', example_de: 'Der Zug kommt.', topics: ['verkehr'] }),
];

test('migration: progress moves to the new items, nothing is lost', async () => {
  const db = await createTestDb();
  const old = await oldWorld(db);
  const r = await syncContent(db, NEW);

  assert.equal(r.contentItems, NEW.length);
  assert.equal(r.oldStudied, 5, 'arzt, arztDup, anrufen, anmelden (mistake), oddOld');
  assert.equal(r.matched, 4);
  assert.deepEqual(r.unmatchedKeptActive.map((u) => u.german), ['das Kursbuchwort']);

  const newId = async (cid: string) =>
    Number((await db.query<{ id: number }>(`SELECT id FROM lexicon_items WHERE content_id = $1`, [cid])).rows[0].id);
  const mem = async (id: number) =>
    (await db.query<{ status: string; interval_days: number; ease_factor: number }>(`SELECT status, interval_days, ease_factor FROM user_memory_state WHERE item_id = $1`, [id])).rows[0];

  const arzt = await mem(await newId('arzt'));
  assert.deepEqual([arzt.status, arzt.interval_days, arzt.ease_factor], ['mastered', 30, 2.7], 'more advanced state wins');
  assert.equal((await mem(await newId('anrufen'))).status, 'fast_tracked', 'level-check fast-track kept');

  const m = await db.query<{ item_id: number; count: number; mistake_key: string }>(`SELECT item_id, count, mistake_key FROM mistakes`);
  assert.equal(Number(m.rows[0].item_id), await newId('sich-anmelden'), 'mistake moved');
  assert.equal(m.rows[0].count, 2);

  const mission = await db.query<{ steps_json: { word: { itemId: number }; learn: unknown }[] }>(`SELECT steps_json FROM missions`);
  assert.equal(mission.rows[0].steps_json[0].word.itemId, await newId('anrufen'), 'learning step re-pointed');
  assert.ok(mission.rows[0].steps_json[0].learn, 'learning step kept');

  const active = async (id: number) => (await db.query<{ is_active: boolean; is_legacy: boolean }>(`SELECT is_active, is_legacy FROM lexicon_items WHERE id = $1`, [id])).rows[0];
  assert.deepEqual(await active(old.arzt), { is_active: false, is_legacy: false }, 'replaced old item inactive');
  assert.deepEqual(await active(old.unseenOld), { is_active: false, is_legacy: false });
  assert.deepEqual(await active(old.oddOld), { is_active: true, is_legacy: true }, 'unmatched studied item kept as review');
  const kept = await db.query(`SELECT COUNT(*)::int AS n FROM lexicon_items WHERE content_id IS NULL`);
  assert.equal(kept.rows[0].n, 6, 'old items are never deleted');

  // Running again changes nothing
  const again = await syncContent(db, NEW);
  assert.equal(again.inserted, 0);
  assert.equal((await mem(await newId('arzt'))).interval_days, 30);
  assert.equal((await db.query(`SELECT COUNT(*)::int AS n FROM mistakes`)).rows[0].n, 1);
  await db.close();
});

test('after migration: missions and the level check use only new active items; legacy reviews still come', async () => {
  const db = await createTestDb();
  const old = await oldWorld(db);
  await db.query(`UPDATE user_memory_state SET next_review_at = NOW() - INTERVAL '1 hour' WHERE item_id = $1`, [old.oddOld]);
  await syncContent(db, NEW);

  const m = await buildMission(db);
  const news = m.steps.filter((s) => s.kind === 'new');
  const contentIds = new Set(
    (await db.query<{ id: number }>(`SELECT id FROM lexicon_items WHERE content_id IS NOT NULL`)).rows.map((r) => Number(r.id))
  );
  assert.ok(news.length > 0 && news.every((s) => s.kind === 'new' && contentIds.has(s.word.itemId)), 'new words only from the new lists');
  assert.ok(!news.some((s) => s.kind === 'new' && s.word.german === 'Ecke'), 'old unseen items are never taught');
  const reviews = m.steps.filter((s) => s.kind === 'review' && !s.learn);
  assert.ok(reviews.some((s) => s.kind === 'review' && s.word.itemId === old.oddOld), 'legacy item still comes as a review');

  const check = await buildPlacementCheck(db, 1);
  assert.ok(check.words.every((w) => contentIds.has(w.itemId)), 'level check samples only new items');
  await db.close();
});

test('moreAdvanced: status first, then interval', () => {
  const base = { item_id: 1, ease_factor: 2.5, repetitions: 1, next_review_at: null, mistake_count: 0, is_saved: false, last_reviewed_at: null };
  assert.equal(moreAdvanced({ ...base, status: 'learning', interval_days: 30 }, { ...base, status: 'mastered', interval_days: 7 }).status, 'mastered');
  assert.equal(moreAdvanced({ ...base, status: 'learning', interval_days: 6 }, { ...base, status: 'learning', interval_days: 1 }).interval_days, 6);
});
