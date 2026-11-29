import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeBackup, openBackup, pruneBackups } from '../src/db/backup';
import { addFacts } from '../src/lib/friday/memory';
import { addItem, addUnit, createTestDb, makeDue } from './helpers/test-db';

const folder = () => fs.mkdtempSync(path.join(os.tmpdir(), 'dr-backup-test-'));

test('backup: every row written, read back identically, same-day run replaces it', async () => {
  const db = await createTestDb();
  const item = await addItem(db, await addUnit(db, 'A1.1'), { german_text: 'die "Küche"', example_sentence_de: "a\nb 'c' \\ कोना" });
  await makeDue(db, item, 3);
  await addFacts(db, ['Plays badminton on Tuesdays.']);
  const root = folder();
  const { dir, manifest } = await makeBackup(db, root, '2026-12-06');
  assert.equal(path.basename(dir), 'neon-2026-12-06');
  assert.equal(manifest.tables.lexicon_items, 1);
  assert.ok(manifest.tables.friday_memory >= 1);
  const copy = await openBackup(dir);
  assert.equal((await copy.query<{ german_text: string }>(`SELECT german_text FROM lexicon_items`)).rows[0].german_text, 'die "Küche"');
  await copy.close();
  await makeBackup(db, root, '2026-12-06');
  assert.deepEqual(fs.readdirSync(root), ['neon-2026-12-06']);

  // A damaged backup is noticed.
  fs.appendFileSync(path.join(root, 'neon-2026-12-06', 'friday_memory.jsonl'), '');
  fs.writeFileSync(path.join(root, 'neon-2026-12-06', 'lexicon_items.jsonl'), '');
  await assert.rejects(openBackup(path.join(root, 'neon-2026-12-06')), /lexicon_items/);
  fs.rmSync(root, { recursive: true, force: true });
  await db.close();
});

test('only the newest 8 backups are kept, and nothing else is touched', () => {
  const root = folder();
  const make = (name: string, manifest = true) => {
    fs.mkdirSync(path.join(root, name));
    if (manifest) fs.writeFileSync(path.join(root, name, 'manifest.json'), '{}');
  };
  for (let d = 1; d <= 11; d++) make(`neon-2026-12-${String(d).padStart(2, '0')}`);
  make('data-before-step4');
  make('neon-2025-01-01', false); // not made by the script
  make('neon-notes');
  fs.writeFileSync(path.join(root, 'backup.log'), 'x');
  assert.deepEqual(pruneBackups(root), ['neon-2026-12-01', 'neon-2026-12-02', 'neon-2026-12-03']);
  const left = fs.readdirSync(root).sort();
  assert.equal(left.filter((n) => /^neon-2026-12/.test(n)).length, 8);
  for (const keep of ['data-before-step4', 'neon-2025-01-01', 'neon-notes', 'backup.log']) assert.ok(left.includes(keep), keep);
  fs.rmSync(root, { recursive: true, force: true });
});

test('a database older than the code still backs up and can be restored (the backup before a deploy)', async () => {
  const db = await createTestDb();
  await db.query(`INSERT INTO user_stats (id, xp) VALUES (1, 77) ON CONFLICT (id) DO UPDATE SET xp = 77`);
  await db.exec('ALTER TABLE user_stats DROP COLUMN daily_minutes; DROP TABLE grammar_topics_state; DROP TABLE grammar_answers;');
  const root = folder();
  const { dir, manifest } = await makeBackup(db, root, '2026-12-06');
  assert.equal('grammar_answers' in manifest.tables, false);
  const copy = await openBackup(dir);
  const stats = (await copy.query<{ xp: number; daily_minutes: number }>('SELECT xp, daily_minutes FROM user_stats')).rows[0];
  assert.deepEqual([Number(stats.xp), Number(stats.daily_minutes)], [77, 20], 'old data, new column with its default');
  assert.equal((await copy.query('SELECT * FROM grammar_answers')).rows.length, 0);
  await copy.close();
  fs.rmSync(root, { recursive: true, force: true });
  await db.close();
});
