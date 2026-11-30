import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPlacement,
  buildPlacementCheck,
  needsQuiz,
  PLACEMENT_LEVELS,
  scorePlacement,
  WORDS_PER_LEVEL,
  type GrammarAnswer,
  type PlacementLevel,
  type WordAnswer,
} from '../src/lib/placement';
import { PLACEMENT_GRAMMAR } from '../src/data/placement-grammar';
import { buildMission, MAX_GAPS_PER_MISSION, mixNewWords, splitLevels } from '../src/lib/mission/builder';
import { missionSize } from '../src/lib/mission/size';
import { getOrCreateTodayMission } from '../src/lib/mission/store';
import { addItem, addUnit, createTestDb } from './helpers/test-db';

/** n answers at a level, the first `yes` of them "known". */
const words = (level: PlacementLevel, yes: number, n = 6): WordAnswer[] =>
  Array.from({ length: n }, (_, i) => ({ level, known: i < yes }));
const grammarAll = (wrong: string[] = []): GrammarAnswer[] =>
  PLACEMENT_GRAMMAR.map((q) => ({ level: q.level, label: q.label, correct: !wrong.includes(q.label) }));

test('score: a rusty A2 learner lands at A2.1 with a friendly line', () => {
  const r = scorePlacement(
    [...words('A1.1', 5), ...words('A1.2', 5), ...words('A2.1', 3), ...words('A2.2', 1), ...words('B1', 0)],
    grammarAll(['Dativ'])
  );
  assert.equal(r.level, 'A2.1');
  assert.deepEqual(r.weakTopics, ['Dativ']);
  assert.equal(r.fridayLine, "You're around A2.1. A1 vocab mostly fine, Dativ is rusty.");
});

test('score: wrong answers ABOVE his level are not "rusty", several topics read as their own sentence', () => {
  const r = scorePlacement(
    [...words('A1.1', 6), ...words('A1.2', 5), ...words('A2.1', 2), ...words('A2.2', 0), ...words('B1', 0)],
    grammarAll(['Dativ', 'Perfekt', 'relative clauses'])
  );
  assert.equal(r.level, 'A2.1');
  assert.deepEqual(r.weakTopics, ['Dativ', 'Perfekt'], 'B1 relative clauses = not learned yet');
  assert.equal(r.fridayLine, "You're around A2.1. A1 vocab is solid. Dativ and Perfekt are rusty.");
});

test('score: singular and plural topic names read right', () => {
  const one = (label: string) =>
    scorePlacement([...words('A1.1', 6), ...words('A1.2', 6), ...words('A2.1', 0)], grammarAll([label])).grammarLine;
  assert.equal(one('articles'), 'articles are rusty');
  assert.equal(one('Dativ'), 'Dativ is rusty');
  assert.equal(one('weil/dass word order'), 'weil/dass word order is rusty');
});

test('score: total beginner → A1.1; everything known → B1', () => {
  const none = scorePlacement(PLACEMENT_LEVELS.flatMap((L) => words(L, 0)), grammarAll(PLACEMENT_GRAMMAR.map((q) => q.label)));
  assert.equal(none.level, 'A1.1');
  const all = scorePlacement(PLACEMENT_LEVELS.flatMap((L) => words(L, 6)), grammarAll());
  assert.equal(all.level, 'B1');
  assert.equal(all.grammarLine, 'grammar looks solid');
});

test('score: failed meaning checks make unchecked "Yes" taps count less (honesty)', () => {
  const honest = scorePlacement(words('A1.1', 6), []);
  const quizzedWrong: WordAnswer[] = words('A1.1', 6).map((w, i) => (i < 2 ? { ...w, quizCorrect: false } : w));
  const r = scorePlacement(quizzedWrong, []);
  assert.equal(honest.perLevel['A1.1'].vocab, 1);
  // 2 of 2 checks failed → trust (0+3)/(2+3) = 0.6 for the 4 unchecked; the 2 failed words count 0
  assert.equal(r.perLevel['A1.1'].vocab, (4 * 0.6) / 6);
  assert.equal(r.quiz.asked, 2);
  assert.match(r.fridayLine, /optimistic/, 'Friday notices');
  // 1 right, 1 wrong → trust 4/5 = 0.8
  const half: WordAnswer[] = words('A1.1', 6).map((w, i) => (i < 2 ? { ...w, quizCorrect: i === 0 } : w));
  assert.equal(scorePlacement(half, []).perLevel['A1.1'].vocab, (1 + 4 * 0.8) / 6);
  // A single slip in 4 checks does not sink the level
  const oneSlip: WordAnswer[] = words('A1.1', 6).map((w, i) => (i < 4 ? { ...w, quizCorrect: i !== 0 } : w));
  assert.ok(scorePlacement(oneSlip, []).perLevel['A1.1'].vocab > 0.75);
});

test('follow-up checks: about 1 in 5 "Yes" taps', () => {
  const quizzed = Array.from({ length: 100 }, (_, i) => needsQuiz(i + 1)).filter(Boolean).length;
  assert.equal(quizzed, 20);
  assert.equal(needsQuiz(1), false, 'never on the very first tap');
});

test('new-word order helpers: level first, gaps spread in', () => {
  assert.deepEqual(splitLevels('A2.1'), { primaryLevels: ['A2.1', 'A2.2', 'B1'], gapLevels: ['A1.1', 'A1.2'] });
  assert.deepEqual(splitLevels('A1.1').gapLevels, []);
  assert.deepEqual(mixNewWords(['m1', 'm2', 'm3', 'm4'], ['g1', 'g2']), ['m1', 'm2', 'g1', 'm3', 'm4', 'g2']);
});

test('placement on a real schema: sample, apply, and the next mission follows the result', async () => {
  const db = await createTestDb();
  const ids: Record<string, number[]> = {};
  for (const L of PLACEMENT_LEVELS) {
    const u = await addUnit(db, L, 1);
    ids[L] = [];
    for (let i = 0; i < 20; i++) ids[L].push(await addItem(db, u));
  }
  const a11Unit = await addUnit(db, 'A1.1', 2);
  const dirty = await addItem(db, a11Unit, { hindi_devanagari: 'Course word (शब्द)' });

  // A mission was already built today (old level) but not started
  const before = await getOrCreateTodayMission(db);

  const check = await buildPlacementCheck(db, 42);
  assert.equal(check.words.length, WORDS_PER_LEVEL * PLACEMENT_LEVELS.length, '30 words');
  assert.equal(check.grammar.length, PLACEMENT_GRAMMAR.length);
  assert.ok(check.words.every((w) => w.options.length === 4), '4 meanings each');
  assert.ok(!check.words.some((w) => w.itemId === dirty), 'only clean items are sampled');
  assert.ok(!('topicId' in check.grammar[0]), 'browser gets no internal ids');

  // Dev: knows 5 of 6 A1.1 + A1.2, 3 of 6 A2.1, 1 of A2.2, none at B1. Gets Dativ wrong.
  const yesCount: Record<string, number> = { 'A1.1': 5, 'A1.2': 5, 'A2.1': 3, 'A2.2': 1, B1: 0 };
  const seenAt: Record<string, number> = {};
  const englishOf = async (id: number) =>
    (await db.query<{ english_meaning: string }>(`SELECT english_meaning FROM lexicon_items WHERE id = $1`, [id])).rows[0].english_meaning;
  const sub = { words: [] as { itemId: number; known: boolean; quizChoice?: string }[], grammar: [] as { id: string; choiceIndex: number }[] };
  let yes = 0;
  for (const w of check.words) {
    seenAt[w.level] = (seenAt[w.level] ?? 0) + 1;
    const known = seenAt[w.level] <= yesCount[w.level];
    const entry: { itemId: number; known: boolean; quizChoice?: string } = { itemId: w.itemId, known };
    if (known && needsQuiz(++yes)) entry.quizChoice = await englishOf(w.itemId); // honest
    sub.words.push(entry);
  }
  for (const q of PLACEMENT_GRAMMAR) {
    sub.grammar.push({ id: q.id, choiceIndex: q.label === 'Dativ' ? (q.correctIndex + 1) % q.options.length : q.correctIndex });
  }

  const out = await applyPlacement(db, sub);
  assert.equal(out.level, 'A2.1');
  assert.equal(out.fridayLine, "You're around A2.1. A1 vocab mostly fine, Dativ is rusty.");

  const level = await db.query<{ current_active_level: string; placement_state: string }>(
    `SELECT current_active_level, placement_state FROM user_stats WHERE id = 1`
  );
  assert.deepEqual(level.rows[0], { current_active_level: 'A2.1', placement_state: 'done' });

  // A1 words fast-tracked: all clean A1 except the 2 sampled "No" words; dirty one untouched
  const ft = await db.query<{ item_id: number; next_review_at: string }>(
    `SELECT item_id, next_review_at FROM user_memory_state WHERE status = 'fast_tracked'`
  );
  const ftIds = new Set(ft.rows.map((r) => Number(r.item_id)));
  const a1 = [...ids['A1.1'], ...ids['A1.2']];
  assert.equal(a1.filter((id) => ftIds.has(id)).length, a1.length - 2, 'A1 known words → reviews');
  assert.ok(!ftIds.has(dirty), 'dirty items are not touched');
  const dueDays = ft.rows.map((r) => Math.round((new Date(r.next_review_at).getTime() - Date.now()) / 86_400_000));
  assert.ok(Math.min(...dueDays) >= 3 && Math.max(...dueDays) <= 28, 'reviews spread over 3-28 days');
  assert.equal(new Set(dueDays).size > 10, true, 'not all on the same day');
  assert.equal(out.fastTracked.sampled + out.fastTracked.bulk, ft.rows.length);

  // Weak topic recorded
  const mistakes = await db.query<{ topic_id: string }>(`SELECT topic_id FROM mistakes`);
  assert.deepEqual(mistakes.rows.map((m) => m.topic_id), ['dativ']);

  // Untouched mission was rebuilt for the new level
  const after = await getOrCreateTodayMission(db);
  assert.notEqual(after.id, before.id, 'mission rebuilt');
  const news = after.steps_json.filter((s) => s.kind === 'new');
  const newWords = missionSize(20, true).newWords(0);
  assert.equal(news.length, newWords);
  const gaps = news.filter((s) => s.kind === 'new' && s.word.level.startsWith('A1'));
  assert.equal(gaps.length, 2, 'the 2 A1 words Dev missed are mixed in');
  assert.ok(gaps.length <= MAX_GAPS_PER_MISSION);
  assert.equal(news[0].kind === 'new' && news[0].word.level, 'A2.1', 'his level first');
  const lesson = after.steps_json.find((s) => s.kind === 'lesson');
  assert.equal(lesson?.kind === 'lesson' && lesson.topicId, 'dativ', 'the lesson is the rusty Dativ');
  await db.close();
});

test('gaps are capped at 4 per mission', async () => {
  const db = await createTestDb();
  const a1 = await addUnit(db, 'A1.1', 1);
  const a2 = await addUnit(db, 'A2.1', 1);
  for (let i = 0; i < 10; i++) await addItem(db, a1);
  for (let i = 0; i < 20; i++) await addItem(db, a2);
  await db.query(`UPDATE user_stats SET current_active_level = 'A2.1', daily_minutes = 30 WHERE id = 1`);
  const m = await buildMission(db);
  const news = m.steps.filter((s) => s.kind === 'new');
  assert.equal(news.filter((s) => s.kind === 'new' && s.word.level === 'A1.1').length, MAX_GAPS_PER_MISSION);
  assert.equal(news.length, missionSize(30, true).newWords(0));
  await db.close();
});
