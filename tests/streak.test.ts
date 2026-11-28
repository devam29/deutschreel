import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMissionCompletion, effectiveStreak, type StreakState } from '../src/lib/streak';
import { daysBetween, zurichDate } from '../src/lib/zurich-date';

const s = (streakDays: number, shields: number, lastStreakDate: string | null): StreakState => ({
  streakDays,
  shields,
  lastStreakDate,
});

test('first ever completion starts at 1 (old fake default ignored)', () => {
  const r = applyMissionCompletion(s(3, 2, null), '2026-11-28');
  assert.equal(r.streakDays, 1);
  assert.equal(r.change, 'first');
  assert.equal(r.lastStreakDate, '2026-11-28');
  assert.equal(effectiveStreak(s(3, 2, null), '2026-11-28'), 0);
});

test('same day: completing twice counts once', () => {
  const r = applyMissionCompletion(s(5, 1, '2026-11-28'), '2026-11-28');
  assert.equal(r.streakDays, 5);
  assert.equal(r.change, 'same-day');
});

test('next day: +1', () => {
  const r = applyMissionCompletion(s(5, 0, '2026-11-27'), '2026-11-28');
  assert.equal(r.streakDays, 6);
  assert.equal(r.change, 'continued');
  assert.equal(effectiveStreak(s(5, 0, '2026-11-27'), '2026-11-28'), 5, 'still alive before today is done');
});

test('missed a whole day, no shield: resets', () => {
  const r = applyMissionCompletion(s(5, 0, '2026-11-26'), '2026-11-28');
  assert.equal(r.streakDays, 1);
  assert.equal(r.change, 'reset');
  assert.equal(effectiveStreak(s(5, 0, '2026-11-26'), '2026-11-28'), 0, 'shows 0 once broken');
});

test('missed a whole day, with shield: shield is used, streak survives', () => {
  const r = applyMissionCompletion(s(5, 1, '2026-11-26'), '2026-11-28');
  assert.equal(r.streakDays, 6);
  assert.equal(r.shields, 0);
  assert.equal(r.shieldsUsed, 1);
  assert.equal(r.change, 'shield-saved');
  assert.equal(effectiveStreak(s(5, 1, '2026-11-26'), '2026-11-28'), 5);
});

test('missed 3 days with only 2 shields: resets, shields kept', () => {
  const r = applyMissionCompletion(s(9, 2, '2026-11-24'), '2026-11-28');
  assert.equal(r.streakDays, 1);
  assert.equal(r.shields, 2);
  assert.equal(r.change, 'reset');
});

test('every 7 days earns a shield, max 2', () => {
  assert.equal(applyMissionCompletion(s(6, 0, '2026-11-27'), '2026-11-28').shields, 1);
  assert.equal(applyMissionCompletion(s(6, 0, '2026-11-27'), '2026-11-28').shieldEarned, true);
  assert.equal(applyMissionCompletion(s(13, 2, '2026-11-27'), '2026-11-28').shields, 2, 'capped at 2');
  assert.equal(applyMissionCompletion(s(4, 1, '2026-11-27'), '2026-11-28').shields, 1, 'no shield on day 5');
});

test('Zurich dates: late evening UTC is already the next day in Zurich', () => {
  // 23:30 UTC on 28 Nov = 00:30 on 29 Nov in Zurich (UTC+1 in winter)
  assert.equal(zurichDate(new Date('2026-11-28T23:30:00Z')), '2026-11-29');
  assert.equal(zurichDate(new Date('2026-11-28T10:00:00Z')), '2026-11-28');
  assert.equal(daysBetween('2026-11-28', '2026-12-01'), 3);
  assert.equal(daysBetween('2027-03-27', '2027-03-29'), 2, 'DST change does not break day counting');
});
