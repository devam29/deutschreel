import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  allowed, decide, enterCard, MAX_REQUESTS_PER_MISSION, mustType, newEngineState, onAnswer, onNewCard, onRequest, onSpoke, planCard, type CardInfo,
} from '../src/lib/friday/triggers';
import { strictnessFor, type QuietMode, type Trigger } from '../src/lib/friday/types';

const always = () => 0; // every dice roll succeeds
const never = () => 0.999;

const card = (over: Partial<CardInfo> = {}): CardInfo => ({
  isFirstInSession: false,
  isLastCard: false,
  isRepeatCard: false,
  lifeWord: false,
  mistakeCount: 0,
  daysSinceLastSession: 0,
  zurichHour: 15,
  ...over,
});

/** Plays a mission where everything would trigger a comment; returns the card numbers where she spoke. */
function play(quiet: QuietMode, cards: number): number[] {
  let s = newEngineState();
  const spoke: number[] = [];
  let carried: Trigger | null = null;
  for (let i = 0; i < cards; i++) {
    if (carried) spoke.push(i);
    s = enterCard(s, carried);
    carried = null;
    const plan = planCard(
      s,
      quiet,
      card({ isFirstInSession: i === 0, isLastCard: i === cards - 1, lifeWord: true, mistakeCount: 3, zurichHour: 23, daysSinceLastSession: 5 }),
      always
    );
    if (plan.now) {
      s = onSpoke(onRequest(s), plan.now);
      spoke.push(i);
    }
    s = onAnswer(s, false);
    if (plan.pending) {
      s = onRequest(s);
      if (plan.pending.when === 'finish') {
        s = onSpoke(s, plan.pending.trigger);
        spoke.push(cards);
      } else carried = plan.pending.trigger;
    }
  }
  return spoke;
}

test('quiet mode "off": never', () => {
  assert.deepEqual(play('off', 40), []);
  assert.equal(decide(newEngineState(), 'off', ['mission-complete'], always), null);
});

test('normal: at least 4 silent cards between comments, at most 6 per mission', () => {
  const spoke = play('normal', 60);
  assert.equal(spoke.length, 6, '5 during the mission + the closing line');
  assert.equal(spoke.at(-1), 60, 'closing line at the end');
  for (let i = 1; i < spoke.length - 1; i++) {
    assert.ok(spoke[i] - spoke[i - 1] - 1 >= 4, `cards between ${spoke[i - 1]} and ${spoke[i]}`);
  }
});

test('fewer: at least 8 cards between, at most 3 per mission', () => {
  const spoke = play('fewer', 60);
  assert.equal(spoke.length, 3);
  assert.ok(spoke[1] - spoke[0] - 1 >= 8);
});

test('cooldown counts exactly: silent for 4 cards, allowed on the 5th', () => {
  let s = onSpoke(newEngineState(), 'life-word');
  for (let i = 1; i <= 4; i++) {
    s = onNewCard(s);
    assert.equal(allowed(s, 'normal', 'same-mistake'), false, `card ${i}`);
  }
  assert.equal(allowed(onNewCard(s), 'normal', 'same-mistake'), true);
});

test('sometimes she stays quiet', () => {
  assert.equal(decide(newEngineState(), 'normal', ['life-word', 'same-mistake', 'five-streak', 'hesitation', 'late-night'], never), null);
  // The same situation, a lucky roll: she speaks.
  assert.equal(decide(newEngineState(), 'normal', ['life-word'], () => 0.2), 'life-word');
  // "fewer" lowers the chance
  assert.equal(decide(newEngineState(), 'fewer', ['life-word'], () => 0.4), null);
});

test('requests per mission are limited (prepared comments cost money too)', () => {
  let s = newEngineState();
  for (let i = 0; i < MAX_REQUESTS_PER_MISSION; i++) s = onRequest(s);
  assert.equal(allowed(s, 'normal', 'same-mistake'), false);
  assert.equal(allowed(s, 'normal', 'mission-complete'), true);
});

test('triggers: each one fires in its own situation', () => {
  const s = newEngineState();
  assert.equal(planCard(s, 'normal', card({ isFirstInSession: true, daysSinceLastSession: 3 }), always).now, 'after-break');
  assert.equal(planCard(s, 'normal', card({ isFirstInSession: true, daysSinceLastSession: 1 }), always).now, null, 'yesterday is no break');
  assert.equal(planCard(s, 'normal', card({ zurichHour: 23 }), always).now, 'late-night');
  assert.equal(planCard(s, 'normal', card({ zurichHour: 22 }), always).now, null);
  assert.equal(planCard(s, 'normal', card({ lifeWord: true }), always).now, 'life-word');
  assert.deepEqual(planCard(s, 'normal', card({ mistakeCount: 1 }), always).pending, { trigger: 'same-mistake', when: 'wrong' });
  assert.equal(planCard(s, 'normal', card({ mistakeCount: 0 }), always).pending, null, 'a first mistake is not "again"');
  const four = { ...s, correctRun: 4 };
  assert.deepEqual(planCard(four, 'normal', card(), always).pending, { trigger: 'five-streak', when: 'right' });
  assert.equal(planCard({ ...s, correctRun: 3 }, 'normal', card(), always).pending, null);
  assert.deepEqual(planCard(s, 'normal', card({ isLastCard: true }), always).pending, { trigger: 'mission-complete', when: 'finish' });
  assert.equal(decide(s, 'normal', ['hesitation'], always), 'hesitation');
});

test('a wrong answer resets the correct run; grammar explanations do not', () => {
  let s = newEngineState();
  for (let i = 0; i < 4; i++) s = onAnswer(s, true);
  s = onAnswer(s, null);
  assert.equal(s.correctRun, 4);
  assert.equal(onAnswer(s, false).correctRun, 0);
});

test('third time wrong: always type it, whatever the silent-card rule says', () => {
  assert.equal(mustType('normal', 'review', 2, false), true);
  assert.equal(mustType('fewer', 'grammar-drill', 5, false), true);
  assert.equal(mustType('normal', 'review', 1, false), false, 'second time is a reminder');
  assert.equal(mustType('normal', 'review', 2, true), false, 'right answer');
  assert.equal(mustType('normal', 'new', 2, false), false);
  assert.equal(mustType('off', 'review', 9, false), false);
});

test('strictness: gentle, reminder, then firm', () => {
  assert.deepEqual([1, 2, 3, 7].map(strictnessFor), ['gentle', 'reminder', 'firm', 'firm']);
});
