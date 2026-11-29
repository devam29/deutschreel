import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadContentFiles } from '@/db/content-sync';
import { exampleHasWord, validateAll } from '@/lib/content/validate';
import { scorePlacement } from '@/lib/placement';
import { goalProgress } from '@/components/app/progress';
import type { PersistentStatsPayload } from '@/types';
import { cleanForms, reflexiveForm } from '../scripts/vocab-pipeline';

/* The REAL files in content/vocab: what the app seeds from. */

const entries = loadContentFiles();

test('content files pass validation and contain A1, A2 and the Swiss list', () => {
  assert.deepEqual(validateAll(entries), []);
  const by = (s: string) => entries.filter((e) => e.source === s).length;
  assert.ok(by('goethe-a1') > 600, 'A1 list');
  assert.ok(by('goethe-a2') > 500, 'A2 list');
  assert.ok(by('ch-layer') >= 80, 'Swiss list');
});

test('B1 is not enriched yet: nothing B1 is seeded, the raw list is kept', () => {
  assert.equal(entries.filter((e) => e.level === 'B1' || e.source === 'goethe-b1').length, 0);
  const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content/vocab/raw/goethe-b1.json'), 'utf8')) as unknown[];
  assert.ok(raw.length > 2000);
});

test('reflexive verbs show "sich" in their forms', () => {
  const reflexive = entries.filter((e) => e.german.startsWith('sich '));
  assert.ok(reflexive.length > 10);
  for (const e of reflexive) for (const f of e.forms ?? []) assert.match(f, /\bsich\b/, `${e.german}: ${f}`);
});

test('reflexiveForm puts "sich" in the right place', () => {
  assert.equal(reflexiveForm('zieht an'), 'zieht sich an');
  assert.equal(reflexiveForm('fühlt'), 'fühlt sich');
  assert.equal(reflexiveForm('hat/ist ausgezogen'), 'hat sich ausgezogen');
  assert.equal(reflexiveForm('hat sich gefreut'), 'hat sich gefreut');
});

test('official verb forms are rejected when text from the next PDF column leaked in', () => {
  assert.equal(cleanForms(['steht auf', 'aus']), undefined);
  assert.equal(cleanForms(['probiert', 'das Projekt, -e']), undefined);
  assert.equal(cleanForms(['ruft', 'rund']), undefined);
  assert.deepEqual(cleanForms(['bietet an', 'bot an, hat angeboten']), ['bietet an', 'bot an', 'hat angeboten']);
  assert.deepEqual(cleanForms(['hängt', 'hat gehangen/', 'gehängt']), ['hängt', 'hat gehangen/gehängt']);
});

test('very short verbs are still found in their example', () => {
  assert.ok(exampleHasWord({ german: 'üben', pos: 'verb', forms: [], plural: null }, 'Ich übe jeden Tag.'));
  assert.ok(!exampleHasWord({ german: 'üben', pos: 'verb', forms: [], plural: null }, 'Ich gehe über die Brücke.'));
});

test('placement: a level without words is marked and cannot be "solid"', () => {
  const words = (['A1.1', 'A1.2', 'A2.1', 'A2.2'] as const).flatMap((level) => Array.from({ length: 6 }, () => ({ level, known: true })));
  const r = scorePlacement(words, [{ level: 'B1', label: 'Passive', correct: true }]);
  assert.equal(r.perLevel.B1.asked, false);
  assert.equal(r.perLevel.B1.solid, false);
  assert.equal(r.level, 'B1');
});

test('goal stays A2 while the B1 word list is not added', () => {
  const stats = (b1Total: number) =>
    ({
      stats: { currentActiveLevel: 'B1' },
      goal: { a2: { total: 1205, learned: 12 }, b1: { total: b1Total, learned: b1Total ? 12 : 0 } },
      units: [],
    }) as unknown as PersistentStatsPayload;
  assert.equal(goalProgress(stats(0))?.goal, 'A2');
  assert.equal(goalProgress(stats(3000))?.goal, 'B1');
});
