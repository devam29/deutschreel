import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readTopics } from '../src/lib/grammar/content';
import {
  addDays, applyAnswer, DONE_MASTERY, emptyState, introduced, newMastery, nextLessonTopic, noHistory, pickDrill,
  pickLesson, reviewPlan, statusOf, type TopicState,
} from '../src/lib/grammar/srs';
import type { Drill } from '../src/lib/grammar/types';
import { grammarSteps, weaveGrammar } from '../src/lib/mission/grammar-steps';
import { estimateMinutes } from '../src/lib/mission/builder';
import { planNewWordRepeats } from '../src/lib/mission/learning';
import { DAILY_OPTIONS, missionSize, SECONDS } from '../src/lib/mission/size';
import type { MissionStep, WordCardData } from '../src/lib/mission/types';

const topics = readTopics();
const TODAY = '2026-11-30';
const state = (topicId: string, over: Partial<TopicState>): TopicState => ({ ...emptyState(topicId), ...over });
const states = (...list: TopicState[]) => new Map(list.map((s) => [s.topicId, s]));

/** Dev's starting point: A1.2, below-level topics known, four rusty ones. */
function devStates(): Map<string, TopicState> {
  const rusty = ['articles-gender', 'akkusativ', 'dativ', 'adjectives-definite'];
  return states(
    ...topics
      .filter((t) => t.level === 'A1.1' && !rusty.includes(t.id))
      .map((t, i) => state(t.id, { mastery: 60, assumed: true, dueOn: addDays(TODAY, i) })),
    ...rusty.map((id) => state(id, { mastery: 25, rusty: true, dueOn: TODAY }))
  );
}

/* ---------- Mastery and due dates ---------- */

test('right answers raise mastery (harder ones more), wrong answers lower it', () => {
  assert.ok(newMastery(25, true, 3) > newMastery(25, true, 1));
  assert.ok(newMastery(25, true, 1) > 25);
  assert.ok(newMastery(60, false, 1) < newMastery(60, false, 3), 'missing an easy one costs more');
  assert.ok(newMastery(60, false, 3) < 60);
  let m = 0;
  for (let i = 0; i < 40; i++) m = newMastery(m, true, 3);
  assert.ok(m <= 100 && m > 99);
  for (let i = 0; i < 40; i++) m = newMastery(m, false, 1);
  assert.ok(m >= 0 && m < 1);
});

test('wrong comes back tomorrow; a strong topic waits longer; "known" needs enough answers', () => {
  const weak = applyAnswer(state('dativ', { mastery: 80 }), false, 2, TODAY);
  assert.equal(weak.dueOn, addDays(TODAY, 1));
  const missedEarlier = applyAnswer(weak, true, 2, TODAY, true);
  assert.equal(missedEarlier.dueOn, addDays(TODAY, 1), 'one right answer does not undo a miss the same day');
  const gaps = [10, 45, 65, 78, 95].map((mastery) => {
    const s = applyAnswer(state('x', { mastery }), true, 1, TODAY);
    return Math.round((Date.parse(s.dueOn!) - Date.parse(TODAY)) / 86_400_000);
  });
  assert.deepEqual(gaps, [...gaps].sort((a, b) => a - b), `${gaps}`);
  assert.equal(gaps[0], 1);
  assert.equal(gaps.at(-1), 14);
  assert.equal(statusOf(state('x', { mastery: 90, answers: 3 })), 'learning');
  assert.equal(statusOf(state('x', { mastery: 90, answers: 8 })), 'known');
  assert.equal(statusOf(emptyState('x')), 'new');
  assert.equal(statusOf(state('x', { rusty: true, mastery: 25 })), 'learning', 'a rusty topic shows its score');
});

/* ---------- Which lesson ---------- */

test('lessons start with the rusty topics, in prerequisite order', () => {
  const s = devStates();
  assert.equal(nextLessonTopic(topics, s, 'A1.2')?.id, 'articles-gender');
  // taught and solid → the next rusty one whose foundation is done
  const learn = (id: string, mastery = 50) => s.set(id, { ...s.get(id)!, taughtOn: '2026-11-20', mastery });
  learn('articles-gender');
  assert.equal(nextLessonTopic(topics, s, 'A1.2')?.id, 'akkusativ');
  learn('akkusativ');
  assert.equal(nextLessonTopic(topics, s, 'A1.2')?.id, 'dativ');
  learn('dativ');
  assert.equal(nextLessonTopic(topics, s, 'A1.2')?.id, 'adjectives-definite', 'rusty beats the level');
});

test('no topic is taught before its prerequisites are solid', () => {
  const s = devStates();
  s.set('articles-gender', { ...s.get('articles-gender')!, taughtOn: '2026-11-20', mastery: DONE_MASTERY - 1 });
  const next = nextLessonTopic(topics, s, 'A1.2')!;
  assert.notEqual(next.id, 'akkusativ');
  for (const r of next.requires) assert.ok(introduced(s.get(r)) && s.get(r)!.mastery >= DONE_MASTERY, r);
});

test('one lesson a day, and a weak one holds the next back for a few days', () => {
  const s = devStates();
  const taught = (mastery: number) => s.set('articles-gender', { ...s.get('articles-gender')!, taughtOn: TODAY, mastery });
  taught(70);
  assert.equal(pickLesson(topics, s, 'A1.2', TODAY), null, 'already had today');
  assert.equal(pickLesson(topics, s, 'A1.2', addDays(TODAY, 1))?.id, 'akkusativ');
  taught(20);
  assert.equal(pickLesson(topics, s, 'A1.2', addDays(TODAY, 1)), null, 'practise first');
  assert.equal(pickLesson(topics, s, 'A1.2', addDays(TODAY, 2)), null);
  assert.ok(pickLesson(topics, s, 'A1.2', addDays(TODAY, 3)), 'but never stuck');
});

/* ---------- Review drills ---------- */

test('reviews: due and weakest first, at most four topics, never today’s lesson', () => {
  const plan = reviewPlan(topics, devStates(), 8, TODAY, ['articles-gender']);
  const ids = [...new Set(plan.map((t) => t.id))];
  assert.equal(plan.length, 8);
  assert.equal(ids.length, 4);
  for (const id of ['akkusativ', 'dativ', 'adjectives-definite']) assert.ok(ids.includes(id), `rusty ${id} from day one`);
  assert.ok(!ids.includes('articles-gender'));
  assert.deepEqual(reviewPlan(topics, new Map(), 8, TODAY), [], 'nothing learned yet, nothing to review');
});

test('drill choice: easy ones for a weak topic, hard ones for a strong one, no repeats', () => {
  const dativ = topics.find((t) => t.id === 'dativ')!;
  const opts = { history: noHistory(), words: new Set<string>(), taken: [] as Drill[], seed: 's' };
  assert.equal(pickDrill(dativ, { ...opts, mastery: 10 })!.difficulty, 1);
  assert.equal(pickDrill(dativ, { ...opts, mastery: 90 })!.difficulty, 3);
  const taken: Drill[] = [];
  for (let i = 0; i < dativ.drills.length; i++) taken.push(pickDrill(dativ, { ...opts, mastery: 30, taken })!);
  assert.equal(new Set(taken.map((d) => d.id)).size, dativ.drills.length);
  assert.ok(new Set(taken.slice(0, 4).map((d) => d.type)).size >= 3, 'mixed types');
  const first = pickDrill(dativ, { ...opts, mastery: 10 })!;
  const history = { seen: new Map([[first.id, 1]]), recent: new Set([first.id]) };
  assert.notEqual(pickDrill(dativ, { ...opts, mastery: 10, history })!.id, first.id, 'not the one just seen');
});

test('drill choice prefers words Dev is learning', () => {
  const t = topics.find((x) => x.id === 'dativ')!;
  const easy = t.drills.filter((d) => d.difficulty === 1);
  const target = easy[easy.length - 1];
  const copy = { ...t, drills: t.drills.map((d) => ({ ...d, type: 'gap' as const, vocab: d.id === target.id ? ['w-1', 'w-2'] : [] })) };
  const picked = pickDrill(copy, { mastery: 10, history: noHistory(), words: new Set(['w-1', 'w-2']), taken: [], seed: 'a' });
  assert.equal(picked!.id, target.id);
});

/* ---------- Size and mix of the mission ---------- */

test('daily time scales the mission', () => {
  const sizes = DAILY_OPTIONS.map((m) => missionSize(m, true));
  for (let i = 1; i < sizes.length; i++) {
    assert.ok(sizes[i].reviewDrills >= sizes[i - 1].reviewDrills);
    assert.ok(sizes[i].maxReviews > sizes[i - 1].maxReviews);
    assert.ok(sizes[i].newWords(10) >= sizes[i - 1].newWords(10));
  }
  assert.equal(missionSize(7, true).minutes, 20, 'anything odd falls back to 20');
  for (const s of sizes) assert.ok(s.reviewDrills >= 4 && s.newWords(999) === 0, 'a pile of reviews leaves no time for new words');
});

const word = (itemId: number): WordCardData => ({
  itemId, german: `Wort${itemId}`, article: 'das', plural: '', english: 'word', hindi: null,
  exampleDe: '', exampleEn: '', chNote: null, level: 'A1.1',
});

function mission(minutes: number, due: number, hasLesson: boolean) {
  const s = devStates();
  const lesson = hasLesson ? nextLessonTopic(topics, s, 'A1.2') : null;
  const size = missionSize(minutes, hasLesson);
  const reviews = Math.min(due, size.maxReviews);
  const cards: MissionStep[] = [
    ...Array.from({ length: reviews }, (_, i): MissionStep => ({ kind: 'review', word: word(i + 1), ...(i % 2 ? { mode: 'produce' as const } : {}) })),
    ...Array.from({ length: size.newWords(reviews) }, (_, i): MissionStep => ({ kind: 'new', word: word(1000 + i), canFastTrack: false })),
  ];
  const bite = grammarSteps({ topics, states: s, lesson, size, today: TODAY, history: noHistory(), words: new Set() });
  const listen: MissionStep = { kind: 'listen', sourceId: 'x', itemId: null, audioText: 'x', options: [] };
  const own: MissionStep[] = [1, 2].map((i) => ({ kind: 'sentence', word: word(i), why: 'hard' }));
  return { steps: [...weaveGrammar(planNewWordRepeats(cards), bite.lesson, bite.review), ...own, listen], size, bite };
}

test('grammar is 30-40 % of a mission, at every daily time', () => {
  for (const minutes of DAILY_OPTIONS) {
    for (const hasLesson of [true, false]) {
      for (const due of [0, 12, 200]) {
        const { steps } = mission(minutes, due, hasLesson);
        const grammarSec = steps.reduce((n, x) => n + (x.kind === 'lesson' ? SECONDS.lesson : x.kind === 'exercise' ? SECONDS.exercise : 0), 0);
        const total = estimateMinutes(steps) * 60;
        const share = grammarSec / total;
        const where = `${minutes} min, ${due} due, lesson ${hasLesson}: ${Math.round(share * 100)}% of ${total / 60} min`;
        // With few reviews due and the new-word limit reached, a long mission can come up short.
        assert.ok(share >= 0.29 && share <= (due === 0 ? 0.45 : 0.4), where);
        assert.ok(total <= minutes * 60 + 90, where);
      }
    }
  }
});

test('a 20-minute mission: one lesson early, 4-8 review drills spread between the words', () => {
  const { steps, bite } = mission(20, 12, true);
  assert.equal(steps.filter((s) => s.kind === 'lesson').length, 1);
  assert.ok(bite.review.length >= 4 && bite.review.length <= 8, `${bite.review.length}`);
  const at = steps.flatMap((s, i) => (s.kind === 'exercise' && s.purpose === 'review' ? [i] : []));
  const wordsBetween = at.slice(1).map((x, i) => x - at[i] - 1);
  assert.ok(wordsBetween.filter((n) => n > 0).length >= at.length - 3, `drills are not one block: ${wordsBetween}`);
  const lessonAt = steps.findIndex((s) => s.kind === 'lesson');
  assert.ok(lessonAt > 0 && lessonAt < steps.length / 2, 'lesson in the first half');
  assert.equal(steps[lessonAt + 1].kind, 'exercise', 'its drills follow at once');
  assert.ok(bite.lesson.every((s) => s.kind !== 'exercise' || s.drill.type !== 'translate'));
  assert.ok(steps.filter((s) => s.kind === 'exercise' && s.drill.type === 'translate').length <= 1);
  const ids = steps.flatMap((s) => (s.kind === 'exercise' ? [s.drill.id] : []));
  assert.equal(new Set(ids).size, ids.length);
});

test('weaving works with no word cards at all', () => {
  const { bite } = mission(20, 0, true);
  const out = weaveGrammar([], bite.lesson, bite.review);
  assert.equal(out.length, bite.lesson.length + bite.review.length);
  assert.equal(out[0].kind, 'lesson');
});
