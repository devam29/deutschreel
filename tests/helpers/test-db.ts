import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { after } from 'node:test';
import { Pool, type PoolClient } from '@neondatabase/serverless';
import { PGlite } from '@electric-sql/pglite';
import { parse } from 'dotenv';
import { inTransaction, type DbClient } from '../../src/db/client';
import { localClient } from '../../src/db/local-client';

/*
 * A fresh, empty database for one test.
 *
 * Default: its own schema on the Neon TEST branch (TEST_DATABASE_URL), dropped
 * afterwards. The same database engine as the live app, and never the real data.
 * TEST_DB=local uses an in-memory database instead (quick, offline).
 */

const SCHEMA_FILE = path.resolve(__dirname, '../../src/db/schema.sql');
const ENV_FILE = path.resolve(__dirname, '../../.env.local');

/** "ep-abc-123-pooler.region…" → "ep-abc-123": the same for pooled and direct addresses. */
const endpoint = (url: string) => new URL(url).hostname.split('.')[0].replace(/-pooler$/, '');

export function testBranchUrl(): string {
  const file = fs.existsSync(ENV_FILE) ? parse(fs.readFileSync(ENV_FILE)) : {};
  const test = (process.env.TEST_DATABASE_URL || file.TEST_DATABASE_URL || '').trim();
  const main = (file.DATABASE_URL || process.env.DATABASE_URL || '').trim();
  if (!test) throw new Error('TEST_DATABASE_URL is not set in .env.local (or run with TEST_DB=local).');
  if (main && endpoint(main) === endpoint(test)) {
    throw new Error('TEST_DATABASE_URL points to the same Neon branch as DATABASE_URL. Tests never run on the real data.');
  }
  // The direct address: a pooled connection would not keep its schema setting.
  const url = new URL(test);
  url.hostname = url.hostname.replace(/^([^.]+)-pooler\./, '$1.');
  return url.toString();
}

let swept = false;

async function neonTestDb(): Promise<DbClient> {
  const pool = new Pool({ connectionString: testBranchUrl(), max: 4 });
  const schema = `t_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const prepared = new WeakSet<PoolClient>();
  const connect = async () => {
    const c = await pool.connect();
    if (!prepared.has(c)) {
      await c.query(`SET search_path TO ${schema}`);
      prepared.add(c);
    }
    return c;
  };
  const main = await pool.connect();
  if (!swept) {
    swept = true;
    // Schemas left over from interrupted runs (older than 2 hours).
    const old = await main.query(`SELECT schema_name AS s FROM information_schema.schemata WHERE schema_name ~ '^t_[0-9]+_'`);
    for (const row of old.rows as { s: string }[]) {
      if (Date.now() - Number(row.s.split('_')[1]) > 2 * 3600_000) await main.query(`DROP SCHEMA IF EXISTS ${row.s} CASCADE`);
    }
  }
  await main.query(`CREATE SCHEMA ${schema}`);
  await main.query(`SET search_path TO ${schema}`);
  prepared.add(main);

  const run = async (c: PoolClient, sql: string, params: unknown[]) => {
    const r = await c.query(sql, params);
    return { rows: r.rows, rowCount: r.rowCount ?? r.rows.length };
  };
  return {
    mode: 'neon',
    query: async <T,>(sql: string, params: unknown[] = []) => (await run(main, sql, params)) as { rows: T[]; rowCount: number },
    exec: async (sql: string) => {
      await main.query(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      const c = await connect();
      try {
        await c.query('BEGIN');
        const out = await fn(inTransaction('neon', (sql, params) => run(c, sql, params)));
        await c.query('COMMIT');
        return out;
      } catch (e) {
        await c.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },
    async close() {
      await main.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`).catch(() => {});
      main.release();
      await pool.end();
    },
  };
}

async function localTestDb(): Promise<DbClient> {
  const pg = new PGlite();
  await pg.waitReady;
  return localClient(pg);
}

/** Databases a test forgot to close: closed when its file is done, or the run would hang. */
const open = new Set<DbClient>();
after(async () => {
  for (const db of open) await db.close();
});

export async function createTestDb(): Promise<DbClient> {
  const client = process.env.TEST_DB === 'local' ? await localTestDb() : await neonTestDb();
  const close = client.close.bind(client);
  let closed = false;
  client.close = async () => {
    if (closed) return;
    closed = true;
    open.delete(client);
    await close();
  };
  open.add(client);
  await client.exec(fs.readFileSync(SCHEMA_FILE, 'utf-8'));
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
