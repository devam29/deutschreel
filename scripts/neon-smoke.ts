/*
 * Exercises the app's database work against the Neon TEST branch, with a fake
 * Gemini (no cost). Run after `npm run db:to-neon -- --test`.
 *
 *   npm run db:smoke
 *
 * It refuses to run against the real database.
 */
import assert from 'node:assert/strict';
import { config as loadEnv } from 'dotenv';
loadEnv({ path: '.env.local', quiet: true });

async function main() {
  const test = process.env.TEST_DATABASE_URL?.trim();
  if (!test) throw new Error('TEST_DATABASE_URL is not set');
  if (test === process.env.DATABASE_URL?.trim()) throw new Error('TEST_DATABASE_URL must differ from DATABASE_URL');
  process.env.DATABASE_URL = test; // everything below talks to the test branch
  process.env.FRIDAY_DAILY_CALL_CAP = '100000';

  const { ensureDbReady, getDb, runMigrations } = await import('../src/db/client');
  const { buildContext } = await import('../src/lib/friday/context');
  const { roleplay, writeCheck } = await import('../src/lib/friday/brain');
  const { listFacts } = await import('../src/lib/friday/memory');
  const { getOrCreateTodayMission, answerStep, toClientMission } = await import('../src/lib/mission/store');
  const { goalCounts } = await import('../src/lib/goal');
  const { usageSummary, reserveCall } = await import('../src/lib/ai/meter');
  const { reserveAttempt } = await import('../src/lib/auth/rate-limit');
  const { syncContent, loadContentFiles } = await import('../src/db/content-sync');
  const { fakeGemini, reply } = await import('../tests/helpers/fake-gemini');

  const step = async (name: string, fn: () => Promise<unknown>) => {
    const t0 = Date.now();
    await fn();
    console.log(`ok  ${name} (${Date.now() - t0} ms)`);
  };
  await getDb();
  await step('tables can be upgraded twice', async () => {
    await runMigrations();
    await runMigrations();
  });
  const db = await ensureDbReady();
  await step('goal and Friday context', async () => {
    const g = await goalCounts(db);
    assert.ok(g.a2.total > 1000 && g.a2.learned > 0);
    await buildContext(db);
    assert.ok((await listFacts(db)).length > 0);
  });
  await step('mission: create, answer wrong and right, read back', async () => {
    const tomorrow = new Date(Date.now() + 40 * 86_400_000); // a day of its own
    let row = await getOrCreateTodayMission(db, tomorrow);
    for (let i = 0; i < 3; i++) {
      const s = row.steps_json[row.current_index];
      const answer =
        s.kind === 'review' || s.kind === 'new'
          ? ({ kind: 'word', rating: i === 0 ? 'again' : 'good' } as const)
          : s.kind === 'grammar-intro'
            ? ({ kind: 'grammar-intro' } as const)
            : ({ kind: 'choice', choiceIndex: 0 } as const);
      row = await answerStep(db, { missionId: row.id, stepIndex: row.current_index, answer }, tomorrow);
    }
    const m = await toClientMission(db, row, tomorrow);
    assert.equal(m.currentIndex, 3);
    assert.equal(typeof m.steps[0].mistakeCount, 'number');
  });
  await step('Friday: writing check and roleplay save cards and mistakes', async () => {
    const g = fakeGemini(() =>
      reply({
        corrected: 'Ich fahre mit dem Zug.', note: '', de: 'Gut.', en: 'Good.', right: ['verb'],
        fixes: [{ wrong: 'mit der Zug', right: 'mit dem Zug', sentence: 'Ich fahre mit dem Zug.', english: 'I take the train.', reason: 'dative', type: 'case', word: '' }],
      })
    );
    const w = await writeCheck(db, { message: 'Ich fahre mit der Zug.' }, { transport: g.transport });
    assert.equal(w.fixes![0].saved, 'card');
    await roleplay(db, { mode: 'roleplay', sceneId: 'sbb', message: 'Ich fahre mit der Zug.' }, { transport: g.transport });
    assert.ok((await usageSummary(db)).callsToday >= 2);
  });
  await step('daily cap holds with requests side by side', async () => {
    const day = new Date(Date.now() + 80 * 86_400_000);
    process.env.FRIDAY_DAILY_CALL_CAP = '3';
    const all = await Promise.all(Array.from({ length: 8 }, () => reserveCall(db, { mode: 'chat', model: 'test', estimateUsd: 0 }, day)));
    process.env.FRIDAY_DAILY_CALL_CAP = '100000';
    assert.equal(all.filter((a) => 'id' in a).length, 3);
  });
  await step('login brake holds with requests side by side', async () => {
    const ip = `smoke-${Date.now()}`;
    const all = await Promise.all(Array.from({ length: 12 }, () => reserveAttempt(db, ip)));
    assert.equal(all.filter((a) => a.allowed).length, 5);
    await db.query('DELETE FROM login_attempts');
  });
  await step('word list sync (all or nothing)', async () => {
    const r = await syncContent(db, loadContentFiles());
    assert.equal(r.inserted, 0);
  });
  console.log('\nNeon test branch: all checks passed.');
}

main().catch((e) => {
  console.error('FAILED:', e instanceof Error ? (e.stack ?? e.message) : e);
  process.exit(1);
});
