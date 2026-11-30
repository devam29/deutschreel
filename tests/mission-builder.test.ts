import test from 'node:test';
import assert from 'node:assert/strict';
import { exampleContainsWord, formatPlural, reviewSkipReason, skipReason, toWordCard, type LexiconRow } from '../src/lib/mission/quality';
import { buildMission, estimateMinutes, rotateBySeed, selectItems, starterListenSteps } from '../src/lib/mission/builder';
import { missionSize } from '../src/lib/mission/size';
import { fakeGemini, reply } from './helpers/fake-gemini';
import { acceptedFor, answerStep, getOrCreateTodayMission, toClientMission } from '../src/lib/mission/store';
import { learningDate } from '../src/lib/zurich-date';
import { addItem, addUnit, createTestDb, makeDue } from './helpers/test-db';

const row = (over: Partial<LexiconRow>): LexiconRow => ({
  id: 1,
  cefr_level: 'A1.1',
  item_type: 'word',
  german_text: 'die Ecke',
  article_or_pos: 'die (noun)',
  plural_form: '-n',
  english_meaning: 'corner',
  hindi_devanagari: 'कोना',
  example_sentence_de: 'An der nächsten Ecke links.',
  example_sentence_en: 'Left at the next corner.',
  source_pdf: 'A1.1_Goethe_A1_Wortliste.pdf',
  ...over,
});

/* ---------- Quality filter ---------- */

test('filter: good item passes', () => {
  assert.equal(skipReason(row({})), null);
});

test('filter: Hindi with Latin placeholder text is skipped', () => {
  assert.equal(skipReason(row({ hindi_devanagari: 'April — संदर्भ में सीखें' })), 'hindiPlaceholder');
  assert.equal(skipReason(row({ hindi_devanagari: 'Sg. (पाठ्यक्रम शब्द)' })), 'hindiPlaceholder');
});

test('filter: expand-to-b1 template items are skipped', () => {
  assert.equal(skipReason(row({ source_pdf: 'expand-to-b1' })), 'templateScript');
});

test('filter: example must contain the word', () => {
  // Real broken item from Dev's DB: der Mund with a rubbish-bin example.
  assert.equal(
    skipReason(row({ german_text: 'der Mund', example_sentence_de: 'Bring/Wirf sie bitte in den Müll!' })),
    'exampleMissingWord'
  );
  assert.equal(skipReason(row({ example_sentence_de: '' })), 'exampleMissingWord');
  assert.ok(exampleContainsWord('fahren', 'Er fährt jeden Tag nach Zürich.'), 'stem + umlaut match');
  assert.ok(exampleContainsWord('der Bruder', 'Mein Bruder wohnt in München.'));
  assert.ok(exampleContainsWord('wiederholen', 'Können Sie das bitte wiederholen?'));
});

test('filter: broken meanings ("Sg.", "Course vocabulary: …") are skipped', () => {
  assert.equal(skipReason(row({ german_text: 'der Reis', english_meaning: 'Sg.', hindi_devanagari: '' , example_sentence_de: 'Ich brauche den Reis heute.' })), 'brokenMeaning');
  assert.equal(skipReason(row({ english_meaning: 'Course vocabulary: April' })), 'brokenMeaning');
});

test('filter: filler examples from old import scripts are skipped for new words', () => {
  assert.equal(skipReason(row({ example_sentence_en: 'corner — official Goethe example' })), 'placeholderExample');
  assert.equal(skipReason(row({ example_sentence_en: 'From A1.1_German 1 FS 25 Script .pdf' })), 'placeholderExample');
  assert.equal(
    skipReason(row({ german_text: 'der Reis', english_meaning: 'rice', example_sentence_de: 'Ich brauche den Reis heute.', example_sentence_en: 'I need the rice today.' })),
    'placeholderExample'
  );
});

test('reviews are lenient: only truly broken items skipped, bad parts hidden', () => {
  const placeholderHindi = row({ hindi_devanagari: 'Course word (शब्द)', example_sentence_en: 'x — official Goethe example' });
  assert.equal(reviewSkipReason(placeholderHindi), null, 'still reviewed');
  const card = toWordCard(placeholderHindi);
  assert.equal(card.hindi, null, 'placeholder Hindi hidden');
  assert.equal(card.exampleDe, '', 'filler example hidden');
  assert.equal(reviewSkipReason(row({ source_pdf: 'expand-to-b1' })), 'templateScript');
  assert.equal(reviewSkipReason(row({ english_meaning: 'Sg.' })), 'brokenMeaning');
});

test('selectItems: takes first N good items, counts every skip reason, no duplicates', () => {
  const rows = [
    row({ id: 1, hindi_devanagari: 'x placeholder' }),
    row({ id: 2, source_pdf: 'expand-to-b1' }),
    row({ id: 3 }),
    row({ id: 4 }), // duplicate headword "die Ecke"
    row({ id: 5, german_text: 'der Tisch', example_sentence_de: 'Der Tisch ist neu.' }),
    row({ id: 6, german_text: 'die Lampe', example_sentence_de: 'Die Lampe ist hell.' }),
  ];
  const r = selectItems(rows, 2);
  assert.deepEqual(r.picked.map((x) => x.id), [3, 5]);
  assert.equal(r.skipped.hindiPlaceholder, 1);
  assert.equal(r.skipped.templateScript, 1);
  assert.equal(r.skipped.duplicate, 1);
  assert.equal(r.scanned, 5, 'stops scanning once N are found');
});

test('word card: plural shorthand expanded, Hindi only if real', () => {
  const c = toWordCard(row({ german_text: 'die Toilette', plural_form: '-n' }));
  assert.equal(c.article, 'die');
  assert.equal(c.german, 'Toilette');
  assert.equal(c.plural, 'die Toiletten');
  assert.equal(formatPlural('Bruder', '¨-'), 'Plural: ¨-', 'umlaut plurals are shown as stored, never guessed');
  assert.equal(toWordCard(row({ hindi_devanagari: '' })).hindi, null);
});

test('listening: the right answer does not always sit in the same place', () => {
  const starters = starterListenSteps();
  assert.ok(starters.every((s) => s.options[0].isCorrect), 'hand-written cards list the answer first');
  const positions = new Set<number>();
  for (const s of starters) {
    for (const day of ['2026-11-28', '2026-11-29', '2026-11-30']) {
      positions.add(rotateBySeed(s.options, `${s.sourceId}:${day}`).findIndex((o) => o.isCorrect));
    }
  }
  assert.ok(positions.size >= 2, `answer positions seen: ${[...positions]}`);
  assert.deepEqual(rotateBySeed([1, 2, 3], 'same'), rotateBySeed([1, 2, 3], 'same'), 'stable for the same seed');
});

/* ---------- Full mission on an in-memory database ---------- */

test('buildMission: right counts, order and filters on a real schema', async () => {
  const db = await createTestDb();
  const a11 = await addUnit(db, 'A1.1', 1);
  const a21 = await addUnit(db, 'A2.1', 1);
  const b1 = await addUnit(db, 'B1', 1);

  // 25 due reviews with different overdue times → max 20 (at 20 minutes), most overdue first
  const dueIds: number[] = [];
  for (let i = 0; i < 25; i++) {
    const id = await addItem(db, a11);
    await makeDue(db, id, i + 1); // item i is i+1 hours overdue
    dueIds.push(id);
  }
  // Bad new items placed FIRST (lowest frequency rank), so the filter must skip them
  await addItem(db, a11, { hindi_devanagari: 'Course word (शब्द)', frequency_rank: -5 });
  await addItem(db, a11, { source_pdf: 'expand-to-b1', frequency_rank: -4 });
  await addItem(db, a11, { german_text: 'der Mund', example_sentence_de: 'Wirf es in den Müll!', frequency_rank: -3 });
  // 3 good A1 + 10 good A2 + 5 good B1 new items
  const goodA1: number[] = [];
  for (let i = 0; i < 3; i++) goodA1.push(await addItem(db, a11));
  for (let i = 0; i < 10; i++) await addItem(db, a21);
  for (let i = 0; i < 5; i++) await addItem(db, b1);

  const m = await buildMission(db);
  const reviews = m.steps.filter((s) => s.kind === 'review' && !s.learn);
  const repeats = m.steps.filter((s) => s.kind === 'review' && s.learn);
  const news = m.steps.filter((s) => s.kind === 'new');

  assert.equal(reviews.length, missionSize(20, true).maxReviews, 'no more reviews than the time allows');
  assert.equal(m.stats.reviewsDueTotal, 25);
  assert.equal(reviews[0].kind === 'review' && reviews[0].word.itemId, dueIds[24], 'most overdue first');

  const newWords = missionSize(20, true).newWords(reviews.length);
  assert.equal(news.length, newWords);
  assert.equal(repeats.length, newWords * 2, 'every new word has 2 learning steps planned');
  assert.deepEqual(
    news.slice(0, 3).map((s) => s.kind === 'new' && s.word.itemId),
    goodA1,
    'all A1 items come before A2'
  );
  assert.ok(news.slice(0, 3).every((s) => s.kind === 'new' && s.canFastTrack), 'A1 can be fast-tracked');
  assert.ok(news.slice(3).every((s) => s.kind === 'new' && s.word.level === 'A2.1' && !s.canFastTrack), 'then A2, no B1');

  assert.equal(m.stats.newSkipped.hindiPlaceholder, 1);
  assert.equal(m.stats.newSkipped.templateScript, 1);
  assert.equal(m.stats.newSkipped.exampleMissingWord, 1);

  const kinds = m.steps.map((s) => s.kind);
  assert.equal(kinds.filter((k) => k === 'lesson').length, 1);
  // Nothing to review yet, so the new topic gets a few extra drills.
  assert.equal(kinds.filter((k) => k === 'exercise').length, 6);
  assert.equal(m.stats.grammar.lessonTopic, 'sein-haben', 'the first topic of the path');
  assert.equal(kinds[kinds.length - 1], 'listen', 'listening closes the mission');
  assert.equal(m.stats.listenSource, 'starter');
  assert.equal(m.estimatedMinutes, estimateMinutes(m.steps));

  await db.close();
});

test('mission flow: saved per day, resumable, idempotent, streak + mistakes', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1', 1);
  for (let i = 0; i < 2; i++) await makeDue(db, await addItem(db, unit), 5);
  for (let i = 0; i < 14; i++) await addItem(db, unit);

  const first = await getOrCreateTodayMission(db);
  const again = await getOrCreateTodayMission(db);
  assert.equal(first.id, again.id, 'one mission per day');

  const total = first.steps_json.length;
  let row = first;
  // Answer step 0 (an old review) with "again" → mistake row + 2 repeat steps (a lapse)
  row = await answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'word', rating: 'again' } });
  assert.equal(row.current_index, 1);
  assert.equal(row.steps_json.length, total + 2, 'forgotten card adds 2 steps');
  // Repeating the same answer is ignored (no double XP)
  const xpBefore = row.xp_earned;
  row = await answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'word', rating: 'good' } });
  assert.equal(row.current_index, 1);
  assert.equal(row.xp_earned, xpBefore);

  // Reopen mid-mission → continues at the same step
  const resumed = await toClientMission(db, await getOrCreateTodayMission(db));
  assert.equal(resumed.currentIndex, 1);
  assert.equal(resumed.total, total + 2);

  // Answer the rest: wrong drill answers on purpose
  const friday = fakeGemini(() => reply({ correct: false, note: 'No.' }));
  while (!row.completed_at) {
    const i = row.current_index;
    const step = row.steps_json[i];
    const answer =
      step.kind === 'review' || step.kind === 'new'
        ? ({
            kind: 'word',
            rating: step.kind === 'new' && step.canFastTrack && i % 2 ? 'know' : 'good',
            ...(step.kind === 'review' && step.mode === 'produce' ? { typed: acceptedFor(step.word)[0] } : {}),
          } as const)
        : step.kind === 'sentence'
          ? ({ kind: 'sentence', skip: true } as const)
          : step.kind === 'lesson'
          ? ({ kind: 'lesson' } as const)
          : step.kind === 'exercise'
            ? step.drill.type === 'mc'
              ? ({ kind: 'exercise', choice: (step.drill.correct! + 1) % step.drill.options!.length } as const)
              : ({ kind: 'exercise', text: 'falsch' } as const)
            : step.kind === 'listen'
              ? ({ kind: 'choice', choiceIndex: step.options.findIndex((o) => o.isCorrect) } as const)
              : assert.fail(`unexpected step ${step.kind}`);
    row = await answerStep(db, { missionId: row.id, stepIndex: i, answer }, new Date(), friday.transport);
  }

  assert.ok(row.completed_at, 'completed');
  assert.equal(row.summary_json?.streakAfter, 1, 'first real streak day');
  assert.equal(row.summary_json?.streakChange, 'first');
  assert.equal(row.summary_json?.wordsLearned, row.steps_json.filter((s) => s.kind === 'new').length);

  const stats = await db.query<{ streak_days: number; last_streak_date: string; xp: number }>(
    `SELECT streak_days, last_streak_date, xp FROM user_stats WHERE id = 1`
  );
  assert.equal(stats.rows[0].streak_days, 1);
  assert.equal(stats.rows[0].last_streak_date, learningDate(), 'learning day (ends 03:00)');
  assert.ok(stats.rows[0].xp >= row.xp_earned, 'XP written to user_stats');

  const mistakes = await db.query<{ mistake_type: string; count: number }>(`SELECT mistake_type, count FROM mistakes`);
  assert.ok(mistakes.rows.some((m) => m.mistake_type === 'vocab'), '"Again" recorded');
  assert.ok(mistakes.rows.some((m) => m.mistake_type !== 'vocab' && m.mistake_type !== 'listening'), 'wrong drill recorded');

  // Answering after completion changes nothing
  const done = await answerStep(db, { missionId: row.id, stepIndex: row.steps_json.length - 1, answer: { kind: 'choice', choiceIndex: 0 } });
  assert.equal(done.xp_earned, row.xp_earned);

  await db.close();
});

test('new words mix topics: at most 3 per topic, relaxed only when nothing else is left', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1', 1);
  const add = async (topic: string, n: number) => {
    for (let i = 0; i < n; i++) {
      const id = await addItem(db, unit);
      await db.query(`UPDATE lexicon_items SET topics = $1::jsonb WHERE id = $2`, [JSON.stringify([topic]), id]);
    }
  };
  // "essen" comes first in rank order and has plenty of words
  await add('essen', 20);
  for (const t of ['verkehr', 'wohnen', 'arbeit']) await add(t, 5);
  const topicsOf = async () => {
    const ids = (await buildMission(db)).steps.flatMap((s) => (s.kind === 'new' ? [s.word.itemId] : []));
    const r = await db.query<{ topic: string; n: number }>(
      `SELECT topics->>0 AS topic, COUNT(*)::int AS n FROM lexicon_items WHERE id = ANY($1::int[]) GROUP BY 1`, [ids]
    );
    return { total: ids.length, per: Object.fromEntries(r.rows.map((x) => [x.topic, x.n])) };
  };

  const mixed = await topicsOf();
  const n = missionSize(20, true).newWords(0);
  assert.equal(n, 9);
  assert.equal(mixed.total, n);
  assert.deepEqual(mixed.per, { essen: 3, verkehr: 3, wohnen: 3 });

  // Only one topic left: the mission stays full.
  await db.query(`UPDATE lexicon_items SET is_active = FALSE WHERE topics->>0 <> 'essen'`);
  const only = await topicsOf();
  assert.equal(only.total, n);
  assert.deepEqual(only.per, { essen: n });
  await db.close();
});
