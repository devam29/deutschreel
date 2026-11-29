import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyDatabase, TABLES, tableNames } from '../src/db/copy-database';
import { recordMistake } from '../src/lib/mistakes';
import { getOrCreateTodayMission } from '../src/lib/mission/store';
import { addFacts } from '../src/lib/friday/memory';
import { addItem, addUnit, createTestDb, makeDue } from './helpers/test-db';

async function emptyTarget() {
  const db = await createTestDb();
  await db.query(`DELETE FROM user_stats`);
  return db;
}

async function filledSource() {
  const db = await createTestDb();
  const unit = await addUnit(db, 'A1.1');
  const item = await addItem(db, unit, { german_text: 'die Küche "mit" Anführung', example_sentence_de: "Zeile 1\nZeile 2 'x' \\ ü ß कोना" });
  await makeDue(db, item, 5);
  await db.query(`UPDATE user_memory_state SET ease_factor = 2.3600000000000003 WHERE item_id = $1`, [item]);
  for (let i = 0; i < 14; i++) await addItem(db, unit);
  await db.query(`UPDATE user_stats SET xp = 1055, current_unit_id = $1, last_streak_date = '2026-11-28'`, [unit]);
  await recordMistake(db, { itemId: item, type: 'vocab', label: 'x' });
  await getOrCreateTodayMission(db);
  await addFacts(db, ['Studies satellite communication at ETH.']);
  return db;
}

test('every table of the app is in the copy list', async () => {
  const db = await createTestDb();
  assert.deepEqual((await tableNames(db)).sort(), [...TABLES].sort());
  await db.close();
});

test('copy to the online database: every row identical, new ids continue', async () => {
  const source = await filledSource();
  const target = await emptyTarget();
  const report = await copyDatabase(source, target);
  assert.ok(report.every((r) => r.identical && r.source === r.target));
  const rows = Object.fromEntries(report.map((r) => [r.table, r.target]));
  assert.equal(rows.lexicon_items, 15);
  assert.equal(rows.user_memory_state, 1);
  assert.equal(rows.missions, 1);
  assert.equal(rows.mistake_events, 1);
  assert.ok(rows.friday_memory >= 8);
  assert.equal((await target.query<{ xp: number }>(`SELECT xp FROM user_stats`)).rows[0].xp, 1055);
  // ids carry on after the copied ones
  const next = await addItem(target, (await target.query<{ id: number }>(`SELECT id FROM curriculum_units LIMIT 1`)).rows[0].id, { content_id: 'new-one' });
  assert.equal(next, 16);
  await source.close();
  await target.close();
});

test('a database that already has data is never overwritten', async () => {
  const source = await filledSource();
  const target = await createTestDb(); // has a user_stats row
  await assert.rejects(copyDatabase(source, target), /already contains data/);
  assert.equal((await target.query<{ xp: number }>(`SELECT xp FROM user_stats`)).rows[0].xp, 0);
  await source.close();
  await target.close();
});

test('if anything differs, nothing is saved', async () => {
  const source = await filledSource();
  const target = await emptyTarget();
  // A target that silently changes data (here: a trigger) must be caught.
  await target.exec(`
    CREATE FUNCTION spoil() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.fact := NEW.fact || '!'; RETURN NEW; END $$;
    CREATE TRIGGER spoil_facts BEFORE INSERT ON friday_memory FOR EACH ROW EXECUTE FUNCTION spoil();
  `);
  await assert.rejects(copyDatabase(source, target), /does not match/);
  assert.equal((await target.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM lexicon_items`)).rows[0].n, 0);
  await source.close();
  await target.close();
});
