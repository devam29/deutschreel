import type { PGlite } from '@electric-sql/pglite';
import { inTransaction, type DbClient } from './client';

/** A DbClient around an already opened local (PGlite) database. */
export function localClient(pg: PGlite): DbClient {
  return {
    mode: 'pglite',
    async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
      const res = await pg.query<T>(sql, params);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    },
    async exec(sql: string) {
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
    async close() {
      await pg.close();
    },
  };
}
