import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIGRATION_KEY, migrateGrammar } from '../src/lib/grammar/migrate';
import { loadStates } from '../src/lib/grammar/store';
import { grammar } from '../src/lib/grammar/content';
import { grammarOverview, practiceAnswer, practiceDrill } from '../src/lib/grammar/view';
import { answerCard } from '../src/lib/friday/brain';
import { answerStep, getOrCreateTodayMission, resetTodayMissionIfUntouched, toClientMission } from '../src/lib/mission/store';
import type { MissionStep } from '../src/lib/mission/types';
import type { DbClient } from '../src/db/client';
import { fakeGemini, reply } from './helpers/fake-gemini';
import { addItem, addUnit, createTestDb } from './helpers/test-db';

const NOW = new Date('2026-11-30T10:00:00Z');

/** Dev's database as it was before step 7. */
async function oldDatabase(): Promise<DbClient> {
  const db = await createTestDb();
  await db.query(
    `UPDATE user_stats SET current_active_level = 'A1.2', placement_state = 'done', placement_result_json = $1::jsonb, xp = 1060 WHERE id = 1`,
    [JSON.stringify({ weakTopics: ['articles', 'Akkusativ', 'Dativ'] })]
  );
  const mistake = (key: string, topic: string | null, type: string, count: number) =>
    db.query(`INSERT INTO mistakes (mistake_key, topic_id, mistake_type, label, count) VALUES ($1, $2, $3, 'old', $4)`, [key, topic, type, count]);
  await mistake('topic:g-a11-articles-gender:case', 'g-a11-articles-gender', 'case', 3);
  await mistake('topic:g-a12-akkusativ:case', 'g-a12-akkusativ', 'case', 1);
  await mistake('topic:g-a12-dativ:case', 'g-a12-dativ', 'case', 1);
  await mistake('topic:friday:case', 'friday', 'case', 1);
  const drill = (topicId: string, id: string) => ({
    kind: 'grammar-drill', topicId, category: 'Cases & Articles', topicTitle: 'Old',
    drill: { id, promptDe: 'x', promptEn: 'x', options: ['a', 'b'], correctIndex: 0, explanationEn: 'x' },
  });
  await db.query(`INSERT INTO missions (mission_date, steps_json, results_json) VALUES ('2026-11-28', $1::jsonb, $2::jsonb)`, [
    JSON.stringify([drill('g-a11-articles-gender', 'd-gen-1'), drill('g-a11-articles-gender', 'd-gen-2'), drill('g-a12-akkusativ', 'd-akk-1')]),
    JSON.stringify([{ correct: false }, { correct: false }, null]),
  ]);
  return db;
}

test('old Grammar Lab progress and mistakes move onto the new topics, once', async () => {
  const db = await oldDatabase();
  const report = (await migrateGrammar(db, NOW))!;
  assert.equal(report.mistakesMoved, 3);
  assert.deepEqual([...report.rusty].sort(), ['adjectives-definite', 'akkusativ', 'articles-gender', 'dativ']);
  assert.equal(report.answersReplayed, 2, 'answered drills only');

  const mistakes = await db.query<{ topic_id: string; mistake_key: string; count: number }>(
    `SELECT topic_id, mistake_key, count FROM mistakes ORDER BY topic_id`
  );
  assert.deepEqual(
    mistakes.rows.map((r) => [r.topic_id, r.mistake_key, Number(r.count)]),
    [
      ['akkusativ', 'topic:akkusativ:case', 1],
      ['articles-gender', 'topic:articles-gender:case', 3],
      ['dativ', 'topic:dativ:case', 1],
      ['friday', 'topic:friday:case', 1],
    ]
  );

  const states = await loadStates(db);
  const articles = states.get('articles-gender')!;
  assert.equal(articles.answers, 2);
  assert.ok(articles.mastery < states.get('dativ')!.mastery, 'two old misses show');
  assert.ok(states.get('dativ')!.rusty && states.get('dativ')!.taughtOn === null);
  assert.ok(states.get('sein-haben')!.assumed, 'below his level counts as known');
  assert.equal(states.get('separable-verbs'), undefined, 'his own level is still to learn');

  assert.equal(await migrateGrammar(db, NOW), null, 'only once');
  assert.equal((await db.query(`SELECT 1 FROM grammar_answers`)).rows.length, 2);
  assert.equal((await db.query(`SELECT 1 FROM friday_state WHERE key = $1`, [MIGRATION_KEY])).rows.length, 1);
  assert.equal(Number((await db.query<{ xp: number }>(`SELECT xp FROM user_stats`)).rows[0].xp), 1060);
  await db.close();
});

test('an old mission with two mistakes on one topic merges into the new key', async () => {
  const db = await oldDatabase();
  await db.query(`INSERT INTO mistakes (mistake_key, topic_id, mistake_type, label, count) VALUES ('topic:dativ:case', 'dativ', 'case', 'new', 4)`);
  await migrateGrammar(db, NOW);
  const r = await db.query<{ count: number }>(`SELECT count FROM mistakes WHERE mistake_key = 'topic:dativ:case'`);
  assert.equal(Number(r.rows[0].count), 5);
  await db.close();
});

test('first mission after the move: rusty lesson and drills, answers hidden, graded on the server', async () => {
  const db = await oldDatabase();
  await migrateGrammar(db, NOW);
  const unit = await addUnit(db, 'A1.2', 1);
  for (let i = 0; i < 15; i++) await addItem(db, unit);
  let row = await getOrCreateTodayMission(db, NOW);

  const lessons = row.steps_json.filter((s) => s.kind === 'lesson');
  assert.equal(lessons.length, 1);
  assert.equal(lessons[0].kind === 'lesson' && lessons[0].topicId, 'articles-gender');
  const reviewed = new Set(row.steps_json.flatMap((s) => (s.kind === 'exercise' && s.purpose === 'review' ? [s.topicId] : [])));
  for (const id of ['akkusativ', 'dativ', 'adjectives-definite']) assert.ok(reviewed.has(id), id);

  const client = await toClientMission(db, row, NOW);
  for (const s of client.steps) {
    if (s.kind !== 'exercise') continue;
    assert.ok(!('answers' in s.drill) && !('correct' in s.drill) && !('explanation' in s.drill), 'no answers in the browser');
  }
  assert.equal(client.counts.lessons, 1);

  // Walk to the lesson, then a wrong drill.
  const friday = fakeGemini(() => reply({ correct: false, note: 'No.' }));
  const answer = (step: MissionStep) =>
    step.kind === 'review' || step.kind === 'new'
      ? ({ kind: 'word', rating: step.kind === 'review' && step.mode === 'produce' ? 'again' : 'good' } as const)
      : step.kind === 'sentence'
        ? ({ kind: 'sentence', skip: true } as const)
      : step.kind === 'lesson'
        ? ({ kind: 'lesson' } as const)
        : step.kind === 'exercise'
          ? step.drill.type === 'mc'
            ? ({ kind: 'exercise', choice: (step.drill.correct! + 1) % step.drill.options!.length } as const)
            : ({ kind: 'exercise', text: 'falsch' } as const)
          : assert.fail(step.kind);
  let checked = false;
  while (!checked) {
    const i = row.current_index;
    const step = row.steps_json[i];
    row = await answerStep(db, { missionId: row.id, stepIndex: i, answer: answer(step) }, NOW, friday.transport);
    if (step.kind === 'lesson') assert.equal((await loadStates(db)).get('articles-gender')!.taughtOn, '2026-11-30');
    if (step.kind === 'exercise') {
      const result = row.results_json[i]!;
      assert.equal(result.correct, false);
      assert.ok(result.feedback!.expected && result.feedback!.explanation, 'right answer and a one-line reason');
      assert.equal((await loadStates(db)).get(step.topicId)!.dueOn, '2026-12-01', 'back tomorrow');
      const card = await answerCard(db, result.feedback!.answerId!);
      assert.equal(card!.title, grammar().byId.get(step.topicId)!.title);
      assert.match(card!.detail, /marked wrong/);
      const m = await db.query(`SELECT 1 FROM mistakes WHERE topic_id = $1`, [step.topicId]);
      assert.equal(m.rows.length, 1);
      checked = true;
    }
  }
  assert.equal(await resetTodayMissionIfUntouched(db, NOW), false, 'a started mission is never thrown away');
  await db.close();
});

test('changing the daily time rebuilds an untouched mission in the new size', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1', 1);
  for (let i = 0; i < 60; i++) await addItem(db, unit);
  const short = await getOrCreateTodayMission(db, NOW);
  await db.query(`UPDATE user_stats SET daily_minutes = 60 WHERE id = 1`);
  assert.equal(await resetTodayMissionIfUntouched(db, NOW), true);
  const long = await getOrCreateTodayMission(db, NOW);
  const news = (m: typeof short) => m.steps_json.filter((s) => s.kind === 'new').length;
  assert.ok(news(long) > news(short) * 2, `${news(short)} → ${news(long)}`);
  assert.ok(long.estimated_minutes > short.estimated_minutes * 2);
  await db.close();
});

const translation = () => grammar().topics.find((t) => t.id === 'dativ')!.drills.find((d) => d.type === 'translate')!;

test('translate: Friday judges an unlisted answer, and the call is counted', async () => {
  const db = await createTestDb();
  const drill = translation();
  const yes = fakeGemini(() => reply({ correct: true, note: '' }));
  const r = (await practiceAnswer(db, drill.id, { text: 'Etwas ganz anderes' }, NOW, yes.transport))!;
  assert.equal(yes.calls.length, 1);
  assert.deepEqual([r.feedback.correct, r.feedback.judgedBy], [true, 'friday']);
  assert.ok(r.xp > 0 && r.mastery > 0);
  const log = await db.query<{ mode: string }>(`SELECT mode FROM ai_calls`);
  assert.deepEqual(log.rows.map((x) => x.mode), ['grammar-judge']);

  const listed = fakeGemini(() => reply({ correct: false, note: 'x' }));
  const exact = (await practiceAnswer(db, drill.id, { text: drill.answers[0] }, NOW, listed.transport))!;
  assert.equal(listed.calls.length, 0, 'a listed answer needs no AI');
  assert.equal(exact.feedback.correct, true);
  await db.close();
});

test('translate: if Friday cannot judge, nothing is counted for or against', async () => {
  const db = await createTestDb();
  const drill = translation();
  const broken = fakeGemini(() => reply('not json'));
  const r = (await practiceAnswer(db, drill.id, { text: 'Etwas ganz anderes' }, NOW, broken.transport))!;
  assert.deepEqual([r.feedback.correct, r.feedback.judgedBy, r.xp, r.mastery], [false, 'unjudged', 0, 0]);
  assert.equal((await db.query(`SELECT 1 FROM mistakes`)).rows.length, 0);
  assert.equal((await db.query(`SELECT 1 FROM grammar_topics_state`)).rows.length, 0);
  await db.close();
});

test('practice never repeats a drill before the topic is through, and the overview shows "you are here"', async () => {
  const db = await createTestDb();
  const seen: string[] = [];
  for (let i = 0; i < 20; i++) seen.push((await practiceDrill(db, 'dativ', seen, NOW))!.id);
  assert.equal(new Set(seen).size, 20);
  const again = (await practiceDrill(db, 'dativ', seen, NOW))!;
  assert.notEqual(again.id, seen[19]);
  assert.equal(await practiceDrill(db, 'nope', [], NOW), null);
  const o = await grammarOverview(db, NOW);
  assert.equal(o.topics.length, grammar().topics.length);
  assert.equal(o.hereId, 'sein-haben');
  await db.close();
});
