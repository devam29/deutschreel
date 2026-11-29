import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { DbClient } from './client';
import { localClient } from './local-client';
import { insertRows, rowColumns, snapshot, TABLES, tableNames } from './copy-database';

/*
 * Backups as plain files: one JSON line per row, one file per table, plus the
 * table definitions of that day. Readable with any text editor, and proven by
 * loading them into a throw-away database before the backup counts.
 */

export const BACKUP_NAME = /^neon-\d{4}-\d{2}-\d{2}$/;
export const KEEP_BACKUPS = 8;

export interface Manifest {
  createdAt: string;
  tables: Record<string, number>;
}

const schemaFile = () => path.resolve(process.cwd(), 'src', 'db', 'schema.sql');

/** All tables read at one single moment (nothing is written to the database). */
async function readAll(db: DbClient): Promise<Record<string, string[]>> {
  const unknown = (await tableNames(db)).filter((t) => !(TABLES as readonly string[]).includes(t));
  if (unknown.length) throw new Error(`These tables are not in the backup list: ${unknown.join(', ')}`);
  return db.transaction(async (tx) => {
    await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await tx.query(`SET LOCAL TIME ZONE 'UTC'`);
    const present = new Set(await tableNames(tx));
    const out: Record<string, string[]> = {};
    for (const table of TABLES) if (present.has(table)) out[table] = await snapshot(tx, table);
    return out;
  });
}

/** Opens a backup folder as an in-memory database (used to check and to restore). */
export async function openBackup(dir: string): Promise<DbClient> {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')) as Manifest;
  const pg = new PGlite();
  await pg.waitReady;
  const db = localClient(pg);
  await db.exec(fs.readFileSync(path.join(dir, 'schema.sql'), 'utf8'));
  await db.transaction(async (tx) => {
    await tx.query(`SET LOCAL TIME ZONE 'UTC'`);
    // (a backup from before a table existed doesn't define it)
    const present = new Set(await tableNames(tx));
    for (const table of [...TABLES].reverse()) if (present.has(table)) await tx.query(`DELETE FROM ${table}`);
    for (const table of TABLES) {
      if (!(table in manifest.tables)) continue;
      const rows = fs.readFileSync(path.join(dir, `${table}.jsonl`), 'utf8').split('\n').filter(Boolean);
      if (rows.length !== manifest.tables[table]) {
        throw new Error(`${table}: the file has ${rows.length} rows, the list says ${manifest.tables[table]}`);
      }
      await insertRows(tx, table, rows);
    }
  });
  // Bring it up to today's shape (new tables and columns), so it can be restored.
  await db.exec(fs.readFileSync(schemaFile(), 'utf8'));
  return db;
}

/** Writes and verifies a backup named neon-<day> inside `root`. */
export async function makeBackup(db: DbClient, root: string, day: string): Promise<{ dir: string; manifest: Manifest }> {
  const data = await readAll(db);
  const dir = path.join(root, `neon-${day}`);
  const partial = `${dir}.partial`;
  fs.rmSync(partial, { recursive: true, force: true }); // only ever this script's own unfinished work
  fs.mkdirSync(partial, { recursive: true });
  const manifest: Manifest = { createdAt: new Date().toISOString(), tables: {} };
  for (const [table, rows] of Object.entries(data)) {
    fs.writeFileSync(path.join(partial, `${table}.jsonl`), rows.length ? `${rows.join('\n')}\n` : '');
    manifest.tables[table] = rows.length;
  }
  fs.copyFileSync(schemaFile(), path.join(partial, 'schema.sql'));
  fs.writeFileSync(path.join(partial, 'manifest.json'), `${JSON.stringify(manifest, null, 1)}\n`);

  // Proof: load it again and compare every row.
  const check = await openBackup(partial);
  await check.transaction(async (tx) => {
    await tx.query(`SET LOCAL TIME ZONE 'UTC'`);
    for (const [table, rows] of Object.entries(data)) {
      const back = await snapshot(tx, table, rowColumns(rows[0]));
      if (back.length !== rows.length || back.some((r, i) => r !== rows[i])) {
        throw new Error(`Backup check failed: ${table} does not read back identically.`);
      }
    }
  });
  await check.close();

  // A second run on the same day replaces that day's backup, only after the new one is proven.
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
  fs.renameSync(partial, dir);
  return { dir, manifest };
}

/** Removes the oldest backups beyond `keep`. Touches nothing this script didn't create. */
export function pruneBackups(root: string, keep = KEEP_BACKUPS): string[] {
  const mine = fs
    .readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && BACKUP_NAME.test(e.name) && fs.existsSync(path.join(root, e.name, 'manifest.json')))
    .map((e) => e.name)
    .sort();
  const old = mine.slice(0, Math.max(0, mine.length - keep));
  for (const name of old) fs.rmSync(path.join(root, name), { recursive: true, force: true });
  return old;
}
