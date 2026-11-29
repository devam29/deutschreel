import { neon } from '@neondatabase/serverless';
import { PGlite } from '@electric-sql/pglite';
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
  close(): Promise<void>;
}

const globalForDb = globalThis as unknown as {
  __deutschreelDbPromise?: Promise<DbClient>;
  __deutschreelSchemaReady?: Promise<void>;
};

function createNeonClient(databaseUrl: string): DbClient {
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

export async function ensureDbReady(): Promise<DbClient> {
  const db = await getDb();
  if (!globalForDb.__deutschreelSchemaReady) {
    globalForDb.__deutschreelSchemaReady = (async () => {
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
      if (report) console.log(`[content] synced ${report.contentItems} items (version ${report.version}), progress matched ${report.matched}/${report.oldStudied}`);
    })();
  }
  await globalForDb.__deutschreelSchemaReady;
  return db;
}

export async function closeDb(): Promise<void> {
  if (globalForDb.__deutschreelDbPromise) {
    const db = await globalForDb.__deutschreelDbPromise;
    await db.close();
  }
}
