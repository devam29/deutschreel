/*
 * Brings the online database up to date: new tables/columns, then new words from
 * content/vocab. Vercel runs this on every production deployment
 * ("vercel-build" in package.json). Safe to run any number of times.
 *
 *   npm run db:deploy
 */
import { config as loadEnv } from 'dotenv';
loadEnv({ path: '.env.local', quiet: true });

async function main() {
  // Preview deployments must never change the real database.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') {
    console.log(`[db] ${process.env.VERCEL_ENV} deployment: database left alone.`);
    return;
  }
  if (!process.env.DATABASE_URL?.trim()) {
    if (process.env.VERCEL) throw new Error('DATABASE_URL is missing in the Vercel settings.');
    console.log('[db] no DATABASE_URL: nothing to do (the local database updates itself).');
    return;
  }
  const { getDb, runMigrations, assertOnlineDbReady } = await import('../src/db/client');
  const { syncContentIfChanged } = await import('../src/db/content-sync');
  const db = await getDb();
  await runMigrations();
  await assertOnlineDbReady(db);
  const report = await syncContentIfChanged(db);
  const { migrateGrammar } = await import('../src/lib/grammar/migrate');
  const moved = await migrateGrammar(db);
  if (moved) {
    console.log(`[db] grammar progress moved: ${moved.mistakesMoved} mistakes, ${moved.rusty.length} rusty topics, ${moved.assumed} known, ${moved.answersReplayed} old answers`);
  }
  const { pullRecentWords } = await import('../src/lib/mission/migrate-recent');
  const pulled = await pullRecentWords(db);
  if (pulled) console.log(`[db] ${pulled.length} recently learned words pulled to tomorrow`);
  console.log(
    report
      ? `[db] tables up to date; words updated (${report.contentItems} items, ${report.matched} cards moved)`
      : '[db] tables up to date; words unchanged'
  );
}

main().catch((e) => {
  console.error('[db] failed:', e instanceof Error ? e.message : e);
  process.exit(1);
});
