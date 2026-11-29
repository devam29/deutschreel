/*
 * Puts a backup back into a database.
 *
 *   npm run restore -- neon-2026-12-06 --test                   → the test branch (safe, to look at it)
 *   npm run restore -- neon-2026-12-06 --overwrite-live-data    → the LIVE database (replaces everything)
 */
import path from 'node:path';
import fs from 'node:fs';
import { config as loadEnv } from 'dotenv';
loadEnv({ path: '.env.local', quiet: true });

async function main() {
  const name = process.argv[2];
  const test = process.argv.includes('--test');
  const live = process.argv.includes('--overwrite-live-data');
  if (!name || test === live) throw new Error('Use: npm run restore -- <backup name> --test   (or --overwrite-live-data)');
  const url = (test ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL)?.trim();
  if (!url?.startsWith('postgres')) throw new Error(`${test ? 'TEST_DATABASE_URL' : 'DATABASE_URL'} is not set`);

  const root = path.resolve(process.env.BACKUP_DIR || path.join('..', 'deutschreel-backups'));
  const dir = path.isAbsolute(name) ? name : path.join(root, name);
  if (!fs.existsSync(path.join(dir, 'manifest.json'))) throw new Error(`No backup found at ${dir}`);

  const { createNeonClient } = await import('../src/db/client');
  const { openBackup, makeBackup } = await import('../src/db/backup');
  const { copyDatabase } = await import('../src/db/copy-database');
  const target = createNeonClient(url);
  await target.exec(fs.readFileSync(path.resolve('src/db/schema.sql'), 'utf8'));
  if (live) {
    // Keep what is there now, in case the wrong backup was chosen.
    const safety = await makeBackup(target, path.join(root, 'before-restore'), new Date().toISOString().slice(0, 10));
    console.log(`Current live data saved first: ${safety.dir}`);
  }
  const source = await openBackup(dir);
  const report = await copyDatabase(source, target, { replace: true });
  console.log(`Restored ${report.reduce((n, r) => n + r.target, 0)} rows from ${dir} into the ${test ? 'test branch' : 'LIVE database'}.`);
}

main().catch((e) => {
  console.error('RESTORE FAILED:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
