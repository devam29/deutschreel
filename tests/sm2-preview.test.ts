import test from 'node:test';
import assert from 'node:assert/strict';
import { formatInterval, previewIntervals } from '../src/lib/sm2-preview';
import { computeSm2Update } from '../src/db/sm2';

test('new word: real intervals from sm2.ts', () => {
  const p = previewIntervals(null);
  assert.deepEqual(p, { again: '12 h', hard: '1 day', good: '3 days', easy: '21 days' });
});

test('second review: Hard 6 days, Good 7 days', () => {
  const p = previewIntervals({ status: 'learning', ease_factor: 2.5, interval_days: 1, repetitions: 1, mistake_count: 0 });
  assert.equal(p.again, '12 h');
  assert.equal(p.hard, '6 days');
  assert.equal(p.good, '7 days');
});

test('mature word: Good grows with the ease factor', () => {
  const state = { status: 'mastered' as const, ease_factor: 2.5, interval_days: 10, repetitions: 3, mistake_count: 0 };
  const p = previewIntervals(state);
  const expected = computeSm2Update(state, 4).interval_days;
  assert.equal(p.good, `${expected} days`);
  assert.ok(expected > 10);
});

test('preview matches what actually gets scheduled', () => {
  const now = new Date();
  const p = previewIntervals(null, now);
  const real = computeSm2Update(null, 3);
  const days = Math.round((real.next_review_at.getTime() - now.getTime()) / 86_400_000);
  assert.equal(p.hard, `${days} day${days === 1 ? '' : 's'}`);
});

test('formatInterval units', () => {
  assert.equal(formatInterval(10 * 60_000), '10 min');
  assert.equal(formatInterval(30_000), '1 min');
  assert.equal(formatInterval(12 * 3_600_000), '12 h');
  assert.equal(formatInterval(86_400_000), '1 day');
  assert.equal(formatInterval(4 * 86_400_000), '4 days');
});
