import test from 'node:test';
import assert from 'node:assert/strict';
import { previewIntervals } from '../src/lib/sm2-preview';
import { computeSm2Update } from '../src/db/sm2';

test('new word: tomorrow for Good, 4 days for Easy', () => {
  assert.deepEqual(previewIntervals(null), { again: 'tomorrow', hard: 'tomorrow', good: 'tomorrow', easy: '4 days' });
});

test('first review (a day after learning): the next step is 3 days', () => {
  const p = previewIntervals({ status: 'learning', ease_factor: 2.5, interval_days: 1, repetitions: 1, mistake_count: 0 });
  assert.deepEqual(p, { again: 'tomorrow', hard: '2 days', good: '3 days', easy: '7 days' });
});

test('mature word: Good grows with the ease factor', () => {
  const state = { status: 'mastered' as const, ease_factor: 2.5, interval_days: 20, repetitions: 5, mistake_count: 0 };
  const p = previewIntervals(state);
  const expected = computeSm2Update(state, 4).interval_days;
  assert.equal(p.good, `${expected} days`);
  assert.equal(expected, 50);
});

test('preview matches what actually gets scheduled', () => {
  const now = new Date();
  const p = previewIntervals({ status: 'learning', ease_factor: 2.5, interval_days: 3, repetitions: 2, mistake_count: 0 }, now);
  const real = computeSm2Update({ ease_factor: 2.5, interval_days: 3, repetitions: 2 }, 4, undefined, now);
  assert.equal(p.good, `${real.interval_days} days`);
  assert.equal(real.interval_days, 7);
});
