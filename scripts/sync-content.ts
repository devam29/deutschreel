/*
 * Seeds content/vocab/*.json into a database and migrates Dev's progress.
 * Validation must pass first. Prints a before/after report.
 *
 *   PGLITE_DATA_DIR=<path to a COPY> npx tsx scripts/sync-content.ts --out report.json
 *   npx tsx scripts/sync-content.ts            # the real DB (.data/deutschreel-pg)
 */
import fs from 'node:fs';
import { config as loadEnv } from 'dotenv';
loadEnv({ path: '.env.local', quiet: true });

async function snapshot(db: import('../src/db/client').DbClient) {
  const q = async <T>(sql: string) => (await db.query<T>(sql)).rows;
  const hasCol = (await q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM information_schema.columns WHERE table_name = 'lexicon_items' AND column_name = 'is_active'`))[0].n > 0;
  const active = hasCol ? 'WHERE l.is_active' : '';
  return {
    perLevel: await q<{ cefr_level: string; items: number; studied: number }>(
      `SELECT u.cefr_level, COUNT(*)::int AS items, COUNT(*) FILTER (WHERE m.status IS NOT NULL AND m.status <> 'unseen')::int AS studied
       FROM lexicon_items l JOIN curriculum_units u ON u.id = l.unit_id LEFT JOIN user_memory_state m ON m.item_id = l.id
       ${active} GROUP BY 1 ORDER BY 1`
    ),
    memory: await q<{ status: string; n: number }>(
      `SELECT m.status, COUNT(*)::int AS n FROM user_memory_state m JOIN lexicon_items l ON l.id = m.item_id ${active} GROUP BY 1 ORDER BY 1`
    ),
    mistakes: (await q<{ n: number }>(`SELECT COUNT(*)::int AS n FROM mistakes`))[0].n,
    stats: (await q<Record<string, unknown>>(`SELECT xp, streak_days, last_streak_date, current_active_level, placement_state FROM user_stats WHERE id = 1`))[0],
  };
}

async function main() {
  const { getDb, runMigrations } = await import('../src/db/client');
  const { loadContentFiles, syncContent } = await import('../src/db/content-sync');
  const { validateAll } = await import('../src/lib/content/validate');
  const out = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null;

  const entries = loadContentFiles();
  const problems = validateAll(entries);
  console.log(`content files: ${entries.length} entries, ${problems.length} invalid`);
  if (problems.length) {
    console.error('Refusing to seed. First problems:', problems.slice(0, 10));
    process.exitCode = 1;
    return;
  }

  const db = await getDb();
  console.log(`database: ${db.mode} ${process.env.DATABASE_URL ? '(DATABASE_URL)' : process.env.PGLITE_DATA_DIR || '.data/deutschreel-pg'}`);
  const before = await snapshot(db);
  await runMigrations();
  const t0 = Date.now();
  const report = await syncContent(db, entries);
  const after = await snapshot(db);
  const goal = (
    await db.query<{ a2_total: number; a2_learned: number; b1_total: number; b1_learned: number }>(`
      SELECT COUNT(*) FILTER (WHERE l.source_pdf IN ('goethe-a1','goethe-a2'))::int AS a2_total,
             COUNT(*) FILTER (WHERE l.source_pdf IN ('goethe-a1','goethe-a2') AND m.status IN ('mastered','fast_tracked'))::int AS a2_learned,
             COUNT(*) FILTER (WHERE l.source_pdf LIKE 'goethe-%')::int AS b1_total,
             COUNT(*) FILTER (WHERE l.source_pdf LIKE 'goethe-%' AND m.status IN ('mastered','fast_tracked'))::int AS b1_learned
      FROM lexicon_items l LEFT JOIN user_memory_state m ON m.item_id = l.id WHERE l.is_active AND l.content_id IS NOT NULL`)
  ).rows[0];
  const result = { seconds: (Date.now() - t0) / 1000, report, before, after, goal };
  console.log(JSON.stringify(result, null, 1));
  if (out) fs.writeFileSync(out, JSON.stringify(result, null, 1));
  await db.close();
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
