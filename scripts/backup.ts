/*
 *   npm run backup
 *
 * Saves the live (Neon main) database to ..\deutschreel-backups\neon-YYYY-MM-DD,
 * checks that it reads back identically, and keeps the newest 8.
 * It only reads from the database.
 */
import path from 'node:path';
import fs from 'node:fs';
import { config as loadEnv } from 'dotenv';
loadEnv({ path: '.env.local', quiet: true });

async function main() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url?.startsWith('postgres')) throw new Error('DATABASE_URL (the online database) is not set in .env.local');
  const { createNeonClient } = await import('../src/db/client');
  const { makeBackup, pruneBackups, KEEP_BACKUPS } = await import('../src/db/backup');
  const { zurichDate } = await import('../src/lib/zurich-date');

  const root = path.resolve(process.env.BACKUP_DIR || path.join('..', 'deutschreel-backups'));
  fs.mkdirSync(root, { recursive: true });
  const { dir, manifest } = await makeBackup(createNeonClient(url), root, zurichDate());
  const rows = Object.values(manifest.tables).reduce((a, b) => a + b, 0);
  console.log(`Backup ok: ${rows} rows in ${Object.keys(manifest.tables).length} tables → ${dir}`);
  const removed = pruneBackups(root);
  if (removed.length) console.log(`Removed old backups (keeping ${KEEP_BACKUPS}): ${removed.join(', ')}`);
}

main().catch((e) => {
  console.error('BACKUP FAILED:', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
