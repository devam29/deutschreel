import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMissionCompletion, effectiveStreak, type StreakState } from '../src/lib/streak';
import { daysBetween, learningDate, zurichDate } from '../src/lib/zurich-date';
import { answerStep, getOrCreateTodayMission } from '../src/lib/mission/store';
import { addItem, addUnit, createTestDb } from './helpers/test-db';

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

/* ---------- Midnight grace: the learning day ends at 03:00 Zurich ---------- */

test('learning day: before 03:00 Zurich it is still the previous day', () => {
  // Winter (UTC+1): 00:30 UTC on 29 Nov = 01:30 in Zurich
  assert.equal(learningDate(new Date('2026-11-29T00:30:00Z')), '2026-11-28');
  assert.equal(learningDate(new Date('2026-11-29T01:59:00Z')), '2026-11-28', '02:59 Zurich');
  assert.equal(learningDate(new Date('2026-11-29T02:00:00Z')), '2026-11-29', '03:00 Zurich starts the new day');
  assert.equal(learningDate(new Date('2026-11-28T22:40:00Z')), '2026-11-28', '23:40 Zurich');
  // Summer (UTC+2): 00:30 UTC on 1 Jul = 02:30 in Zurich, 01:30 UTC = 03:30
  assert.equal(learningDate(new Date('2027-07-01T00:30:00Z')), '2027-06-30');
  assert.equal(learningDate(new Date('2027-07-01T01:30:00Z')), '2027-07-01');
  // Month and year edges
  assert.equal(learningDate(new Date('2027-01-01T01:00:00Z')), '2026-12-31', '02:00 on New Year = still 31 Dec');
});

test('streak: a mission finished at 01:30 counts for the evening before', () => {
  // Completed 27 Nov; next completion at 01:30 Zurich on 29 Nov = learning day 28 Nov → continued, no shield used
  const day = learningDate(new Date('2026-11-29T00:30:00Z'));
  const r = applyMissionCompletion(s(5, 1, '2026-11-27'), day);
  assert.equal(r.change, 'continued');
  assert.equal(r.streakDays, 6);
  assert.equal(r.shields, 1);
  // And the streak shown at 01:30 is still alive
  assert.equal(effectiveStreak(s(5, 0, '2026-11-27'), day), 5);
});

test('mission started at 23:40 can be finished at 00:30 (no "another day" error)', async () => {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1', 1);
  for (let i = 0; i < 3; i++) await addItem(db, unit);
  const evening = new Date('2026-11-28T22:40:00Z'); // 23:40 Zurich
  const afterMidnight = new Date('2026-11-28T23:30:00Z'); // 00:30 Zurich, 29 Nov
  const at3am = new Date('2026-11-29T02:05:00Z'); // 03:05 Zurich
  const row = await getOrCreateTodayMission(db, evening);
  assert.equal(row.mission_date, '2026-11-28');
  const next = await answerStep(db, { missionId: row.id, stepIndex: 0, answer: { kind: 'word', rating: 'good' } }, afterMidnight);
  assert.equal(next.current_index, 1, 'answer accepted after midnight');
  assert.equal((await getOrCreateTodayMission(db, afterMidnight)).id, row.id, 'same mission at 00:30');
  await assert.rejects(
    answerStep(db, { missionId: row.id, stepIndex: 1, answer: { kind: 'word', rating: 'good' } }, at3am),
    /another day/,
    'after 03:00 the new day has started'
  );
  await db.close();
});
