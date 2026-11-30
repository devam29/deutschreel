import { neon, Pool } from '@neondatabase/serverless';
import path from 'path';
import fs from 'fs';

export type DbMode = 'neon' | 'pglite';

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  mode: DbMode;
  query<T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
  /** All queries made through `tx` happen together or not at all. */
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

/** The client handed to code inside a transaction. */
export function inTransaction(
  mode: DbMode,
  run: (sql: string, params: unknown[]) => Promise<QueryResult<unknown>>
): DbClient {
  const tx: DbClient = {
    mode,
    query: <T,>(sql: string, params: unknown[] = []) => run(sql, params) as Promise<QueryResult<T>>,
    exec: async (sql: string) => {
      await run(sql, []);
    },
    transaction: (fn) => fn(tx), // already inside one
    close: async () => {},
  };
  return tx;
}

const globalForDb = globalThis as unknown as {
  __deutschreelDbPromise?: Promise<DbClient>;
  __deutschreelSchemaReady?: Promise<void>;
};

export function createNeonClient(databaseUrl: string): DbClient {
  const sqlClient = neon(databaseUrl, { fullResults: true });

  return {
    mode: 'neon',
    async query<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<QueryResult<T>> {
      const res = (await sqlClient.query(sql, params)) as unknown as {
        rows: T[];
        rowCount?: number;
      };
      const rows = Array.isArray(res?.rows) ? res.rows : [];
      return {
        rows,
        rowCount: typeof res?.rowCount === 'number' ? res.rowCount : rows.length,
      };
    },
    async exec(sql: string): Promise<void> {
      // Split DDL statements cleanly for HTTP serverless execution
      // Comment lines go first: a statement with a comment above it must not be dropped.
      const statements = sql
        .replace(/^\s*--.*$/gm, '')
        .split(/;\s*(?:\r?\n|$)/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      for (const stmt of statements) {
        await sqlClient.query(stmt, []);
      }
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      // Single queries go over HTTP; a transaction needs one open connection (WebSocket).
      const pool = new Pool({ connectionString: databaseUrl });
      const connection = await pool.connect();
      try {
        await connection.query('BEGIN');
        const out = await fn(
          inTransaction('neon', async (sql, params) => {
            const r = await connection.query(sql, params as unknown[]);
            return { rows: r.rows, rowCount: r.rowCount ?? r.rows.length };
          })
        );
        await connection.query('COMMIT');
        return out;
      } catch (e) {
        await connection.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        connection.release();
        await pool.end();
      }
    },
    async close(): Promise<void> {
      // HTTP neon driver is stateless
    },
  };
}

async function createPgliteClient(): Promise<DbClient> {
  const dataDir = path.resolve(
    process.cwd(),
    process.env.PGLITE_DATA_DIR || '.data/deutschreel-pg'
  );
  fs.mkdirSync(path.dirname(dataDir), { recursive: true });

  // Loaded only when used: the online app never needs the local database engine.
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = new PGlite(dataDir);
  await pg.waitReady;

  return {
    mode: 'pglite',
    async query<T = Record<string, unknown>>(
      sql: string,
      params: unknown[] = []
    ): Promise<QueryResult<T>> {
      const res = await pg.query<T>(sql, params);
      return {
        rows: res.rows,
        rowCount: res.affectedRows ?? res.rows.length,
      };
    },
    async exec(sql: string): Promise<void> {
      await pg.exec(sql);
    },
    async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
      return (await pg.transaction((t) =>
        fn(
          inTransaction('pglite', async (sql, params) => {
            const res = await t.query(sql, params);
            return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
          })
        )
      )) as T;
    },
    async close(): Promise<void> {
      await pg.close();
      globalForDb.__deutschreelDbPromise = undefined;
      globalForDb.__deutschreelSchemaReady = undefined;
    },
  };
}

export function getDbMode(): DbMode {
  const url = process.env.DATABASE_URL?.trim();
  return url && url.startsWith('postgres') ? 'neon' : 'pglite';
}

export async function getDb(): Promise<DbClient> {
  // Safety net: tests use their own throw-away databases (tests/helpers/test-db.ts).
  // They must never reach Dev's real data, local or online.
  if (process.env.NODE_TEST_CONTEXT) {
    throw new Error('Refusing to open the app database from a test run. Use createTestDb().');
  }
  // Vercel "preview" copies (from other branches) must not touch the real data.
  if (process.env.VERCEL_ENV === 'preview') {
    throw new Error('Preview deployments do not use the database. Use the main (production) address.');
  }
  if (!globalForDb.__deutschreelDbPromise) {
    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (databaseUrl && databaseUrl.startsWith('postgres')) {
      globalForDb.__deutschreelDbPromise = Promise.resolve(
        createNeonClient(databaseUrl)
      );
    } else {
      globalForDb.__deutschreelDbPromise = createPgliteClient();
    }
  }
  return globalForDb.__deutschreelDbPromise;
}

export async function runMigrations(): Promise<void> {
  const db = await getDb();
  const schemaPath = path.resolve(process.cwd(), 'src/db/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf-8');
  await db.exec(schemaSql);
}

/**
 * The online database is prepared by scripts (npm run db:to-neon once, then
 * npm run db:deploy on every deployment). The app only checks that it is there:
 * it never creates demo data in it, and cold starts stay fast.
 */
export async function assertOnlineDbReady(db: DbClient): Promise<void> {
  const ready = await db
    .query<{ n: number }>('SELECT COUNT(*)::int AS n FROM user_stats')
    .then((r) => Number(r.rows[0]?.n ?? 0) > 0)
    .catch((e: unknown) => {
      if (/does not exist/i.test(e instanceof Error ? e.message : String(e))) return false;
      throw e;
    });
  if (!ready) throw new Error('The online database is empty. Run "npm run db:to-neon" once on the laptop.');
}

export async function ensureDbReady(): Promise<DbClient> {
  const db = await getDb();
  if (!globalForDb.__deutschreelSchemaReady) {
    globalForDb.__deutschreelSchemaReady = (async () => {
      if (db.mode === 'neon') return assertOnlineDbReady(db);
      await runMigrations();
      const countRes = await db.query<{ cnt: string }>(
        'SELECT COUNT(*)::text AS cnt FROM curriculum_units'
      );
      if (Number(countRes.rows[0]?.cnt ?? 0) === 0) {
        const { seedDatabase } = await import('./seed');
        await seedDatabase({ silent: true });
      }
      // Step 4: vocabulary comes from content/vocab/*.json. Runs only when those files changed.
      const { syncContentIfChanged } = await import('./content-sync');
      const report = await syncContentIfChanged(db);
      // Step 7, one time: old Grammar Lab progress and mistakes move to the new topics.
      const { migrateGrammar } = await import('@/lib/grammar/migrate');
      await migrateGrammar(db);
      // Step 8, one time: words learned in the last days come back tomorrow, not in weeks.
      const { pullRecentWords } = await import('@/lib/mission/migrate-recent');
      await pullRecentWords(db);
      if (report) console.log(`[content] synced ${report.contentItems} items (version ${report.version}), progress matched ${report.matched}/${report.oldStudied}`);
    })();
  }
  try {
    await globalForDb.__deutschreelSchemaReady;
  } catch (e) {
    globalForDb.__deutschreelSchemaReady = undefined; // try again on the next request
    throw e;
  }
  return db;
}

export async function closeDb(): Promise<void> {
  if (globalForDb.__deutschreelDbPromise) {
    const db = await globalForDb.__deutschreelDbPromise;
    await db.close();
  }
}
