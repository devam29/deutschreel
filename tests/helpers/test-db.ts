import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { DbClient } from '../../src/db/client';

/** A fresh in-memory Postgres (PGlite) with the real schema. Nothing touches disk. */
export async function createTestDb(): Promise<DbClient & { pg: PGlite }> {
  const pg = new PGlite();
  await pg.waitReady;
  const client = {
    pg,
    mode: 'pglite' as const,
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      const res = await pg.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    },
    async exec(sql: string) {
      await pg.exec(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      return (await pg.transaction((t) => {
        const tx: DbClient = {
          mode: 'pglite',
          query: async <R,>(sql: string, params: unknown[] = []) => {
            const res = await t.query<R>(sql, params);
            return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
          },
          exec: async (sql: string) => {
            await t.exec(sql);
          },
          transaction: (inner) => inner(tx),
          close: async () => {},
        };
        return fn(tx);
      })) as T;
    },
    async close() {
      await pg.close();
    },
  };
  await client.exec(fs.readFileSync(path.resolve(__dirname, '../../src/db/schema.sql'), 'utf-8'));
  await client.query(`INSERT INTO user_stats (id, xp, streak_days, streak_shields) VALUES (1, 0, 3, 2)`);
  return client;
}

let unitCounter = 0;
export async function addUnit(db: DbClient, level: string, order = 1): Promise<number> {
  const r = await db.query<{ id: number }>(
    `INSERT INTO curriculum_units (cefr_level, unit_order, title) VALUES ($1, $2, $3) RETURNING id`,
    [level, order, `Unit ${level} ${++unitCounter}`]
  );
  return r.rows[0].id;
}

let itemCounter = 0;
export async function addItem(
  db: DbClient,
  unitId: number,
  over: Partial<{
    german_text: string; english_meaning: string; hindi_devanagari: string; plural_form: string;
    example_sentence_de: string; example_sentence_en: string; source_pdf: string | null;
    item_type: string; frequency_rank: number;
    /** Step 4: new items come from content/vocab (content_id set). null = an OLD imported item. */
    content_id: string | null;
  }> = {}
): Promise<number> {
  const n = ++itemCounter;
  const v = {
    german_text: `das Testwort${n}`,
    english_meaning: `test word ${n}`,
    hindi_devanagari: 'शब्द',
    plural_form: '',
    example_sentence_de: `Das Testwort${n} ist hier.`,
    example_sentence_en: `The test word ${n} is here.`,
    source_pdf: 'goethe-a1',
    item_type: 'word',
    frequency_rank: n,
    content_id: `test-${n}` as string | null,
    ...over,
  };
  const r = await db.query<{ id: number }>(
    `INSERT INTO lexicon_items (unit_id, item_type, german_text, english_meaning, hindi_bridge_note,
       hindi_devanagari, plural_form, example_sentence_de, example_sentence_en, source_pdf,
       frequency_rank, normalized_key, content_id)
     VALUES ($1,$2,$3,$4,'',$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [unitId, v.item_type, v.german_text, v.english_meaning, v.hindi_devanagari, v.plural_form,
     v.example_sentence_de, v.example_sentence_en, v.source_pdf, v.frequency_rank, `k${n}`, v.content_id]
  );
  return r.rows[0].id;
}

/** Marks an item as learned and due `hoursAgo` hours ago. */
export async function makeDue(db: DbClient, itemId: number, hoursAgo: number) {
  await db.query(
    `INSERT INTO user_memory_state (item_id, status, interval_days, repetitions, next_review_at)
     VALUES ($1, 'learning', 1, 1, NOW() - ($2 || ' hours')::interval)`,
    [itemId, String(hoursAgo)]
  );
}
