import 'dotenv/config';
import { closeDb, getDbMode, runMigrations } from './client';

async function main() {
  const mode = getDbMode();
  console.log(`[DeutschReel] Running Postgres migrations (mode: ${mode})...`);
  await runMigrations();
  console.log('[DeutschReel] Schema & indexes verified successfully.');
  await closeDb();
}

main().catch(async (err) => {
  console.error('[DeutschReel] Migration failed:', err);
  await closeDb();
  process.exit(1);
});
