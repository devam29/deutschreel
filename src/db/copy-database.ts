import type { DbClient } from './client';

/*
 * Copies every row of every table from one database into another (the local
 * database → the online one), in ONE transaction: either everything arrives and
 * is identical, or nothing changes.
 */

/** Parents before children. A table missing here stops the copy (nothing is silently left behind). */
export const TABLES = [
  'curriculum_units',
  'lexicon_items',
  'grammar_patterns',
  'user_memory_state',
  'user_stats',
  'speaking_mistakes',
  'journal_entries',
  'graded_stories',
  'pdf_ingestion_logs',
  'missions',
  'mistakes',
  'mistake_events',
  'content_meta',
  'ai_calls',
  'friday_memory',
  'friday_state',
  'login_attempts',
  'grammar_topics_state',
  'grammar_answers',
  'word_sentences',
  'word_hooks',
] as const;

const CHUNK = 400;

export async function tableNames(db: DbClient): Promise<string[]> {
  const r = await db.query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' ORDER BY 1`
  );
  return r.rows.map((x) => x.table_name);
}

/** The column names a row (one JSON line) has. */
export const rowColumns = (row: string | undefined): string[] => (row ? Object.keys(JSON.parse(row) as object) : []);

/**
 * Writes rows (JSON lines) into a table. Only the columns the rows have are named,
 * so a column added to the table since the rows were saved gets its default.
 */
export async function insertRows(db: DbClient, table: string, rows: string[]): Promise<void> {
  const columns = rowColumns(rows[0]).map((c) => `"${c.replace(/"/g, '""')}"`).join(', ');
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db.query(
      `INSERT INTO ${table} (${columns}) SELECT ${columns} FROM jsonb_populate_recordset(NULL::${table}, $1::jsonb)`,
      [`[${rows.slice(i, i + CHUNK).join(',')}]`]
    );
  }
}

/**
 * Every row as one canonical line of JSON, sorted: two tables are equal when these lists are equal.
 * With `columns`, only those columns are compared.
 */
export async function snapshot(db: DbClient, table: string, columns?: string[]): Promise<string[]> {
  const r = columns?.length
    ? await db.query<{ row: string }>(
        `SELECT (SELECT jsonb_object_agg(e.key, e.value) FROM jsonb_each(to_jsonb(t)) e WHERE e.key = ANY($1::text[]))::text AS row
         FROM ${table} t`,
        [columns]
      )
    : await db.query<{ row: string }>(`SELECT to_jsonb(t)::text AS row FROM ${table} t`);
  return r.rows.map((x) => x.row).sort();
}

export interface TableReport {
  table: string;
  source: number;
  target: number;
  identical: boolean;
}

export async function copyDatabase(
  source: DbClient,
  target: DbClient,
  opts: { replace?: boolean } = {}
): Promise<TableReport[]> {
  const known = new Set<string>(TABLES);
  const unknown = (await tableNames(source)).filter((t) => !known.has(t));
  if (unknown.length) throw new Error(`These tables are not in the copy list: ${unknown.join(', ')}`);

  if (!opts.replace) {
    // Refuse to write over a database that already holds data.
    const full = await target.query<{ n: number }>(
      `SELECT ((SELECT COUNT(*) FROM user_stats) + (SELECT COUNT(*) FROM lexicon_items)
              + (SELECT COUNT(*) FROM user_memory_state) + (SELECT COUNT(*) FROM missions))::int AS n`
    );
    if (Number(full.rows[0].n) > 0) throw new Error('The target database already contains data. Nothing was changed.');
  }

  return source.transaction((from) =>
    target.transaction(async (to) => {
      // Same time zone on both sides, so timestamps are written the same way.
      await from.query(`SET LOCAL TIME ZONE 'UTC'`);
      await to.query(`SET LOCAL TIME ZONE 'UTC'`);
      for (const table of [...TABLES].reverse()) await to.query(`DELETE FROM ${table}`);

      const report: TableReport[] = [];
      for (const table of TABLES) {
        const rows = await snapshot(from, table);
        await insertRows(to, table, rows);
        const arrived = await snapshot(to, table);
        report.push({
          table,
          source: rows.length,
          target: arrived.length,
          identical: arrived.length === rows.length && arrived.every((r, i) => r === rows[i]),
        });
      }

      // New rows must continue after the copied ids.
      const serial = await to.query<{ table_name: string; column_name: string }>(
        `SELECT table_name, column_name FROM information_schema.columns
         WHERE table_schema = current_schema() AND column_default LIKE 'nextval(%'`
      );
      for (const s of serial.rows) {
        await to.query(
          `SELECT setval(pg_get_serial_sequence('${s.table_name}', '${s.column_name}'),
                         COALESCE((SELECT MAX(${s.column_name}) FROM ${s.table_name}), 0) + 1, FALSE)`
        );
      }

      const wrong = report.filter((r) => !r.identical);
      if (wrong.length) {
        // Throwing rolls the whole copy back.
        throw new Error(`Copy does not match, nothing was saved: ${wrong.map((r) => `${r.table} ${r.source}≠${r.target}`).join(', ')}`);
      }
      return report;
    })
  );
}
