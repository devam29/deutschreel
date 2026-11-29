/*
 * One-time move of the local database to Neon.
 *
 *   npm run db:to-neon              → DATABASE_URL       (the real online database; must be empty)
 *   npm run db:to-neon -- --test    → TEST_DATABASE_URL  (a rehearsal branch; is overwritten)
 *
 * The local folder (.data/deutschreel-pg) is only read: a temporary copy of it
 * is upgraded and used as the source. It stays where it is, as a backup.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config as loadEnv } from 'dotenv';
loadEnv({ path: '.env.local', quiet: true });

const host = (url: string) => /@([^/?]+)/.exec(url)?.[1] ?? 'unknown host';

async function main() {
  const test = process.argv.includes('--test');
  const url = (test ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL)?.trim();
  const name = test ? 'TEST_DATABASE_URL' : 'DATABASE_URL';
  if (!url?.startsWith('postgres')) throw new Error(`${name} is not set in .env.local`);
  if (test && url === process.env.DATABASE_URL?.trim()) {
    throw new Error('TEST_DATABASE_URL is the same as DATABASE_URL. A test must use its own Neon branch.');
  }
  const localDir = path.resolve(process.env.PGLITE_DATA_DIR || '.data/deutschreel-pg');
  if (!fs.existsSync(localDir)) throw new Error(`Local database not found: ${localDir}`);

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'deutschreel-copy-'));
  fs.cpSync(localDir, work, { recursive: true });

  const { PGlite } = await import('@electric-sql/pglite');
  const { createNeonClient } = await import('../src/db/client');
  const { localClient } = await import('../src/db/local-client');
  const { copyDatabase } = await import('../src/db/copy-database');
  const schema = fs.readFileSync(path.resolve('src/db/schema.sql'), 'utf8');

  const pg = new PGlite(work);
  await pg.waitReady;
  const source = localClient(pg);
  await source.exec(schema); // upgrade the COPY to the newest tables
  const target = createNeonClient(url);
  console.log(`from: a copy of ${localDir}\nto:   ${name} on ${host(url)}`);
  await target.exec(schema);

  const report = await copyDatabase(source, target, { replace: test });
  console.table(report);
  console.log(`Done: ${report.reduce((n, r) => n + r.target, 0)} rows in ${report.length} tables, every row identical.`);
  await pg.close();
  fs.rmSync(work, { recursive: true, force: true }); // the temporary copy only
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
