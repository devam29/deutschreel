import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { aiCall, thinkingFor, type AiCall } from '../src/lib/ai/gateway';
import { usageSummary } from '../src/lib/ai/meter';
import { priceFor } from '../src/lib/ai/pricing';
import { chat, comment } from '../src/lib/friday/brain';
import { fakeGemini, reply } from './helpers/fake-gemini';
import { createTestDb } from './helpers/test-db';

const NOW = new Date('2026-11-29T12:00:00Z');

beforeEach(() => {
  delete process.env.FRIDAY_MONTHLY_BUDGET_USD;
  delete process.env.FRIDAY_DAILY_CALL_CAP;
  delete process.env.FRIDAY_VOICE_DAILY_CAP;
  delete process.env.GEMINI_FRIDAY_MODEL;
  delete process.env.GEMINI_FRIDAY_FALLBACK_MODEL;
});

const call = (transport: AiCall<string>['transport'], over: Partial<AiCall<string>> = {}): AiCall<string> => ({
  mode: 'chat',
  models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'],
  request: () => ({ contents: 'Hallo' }),
  parse: (res) => res.text || null,
  maxOutputTokens: 100,
  timeoutMs: 2000,
  now: NOW,
  transport,
  ...over,
});

const rows = async (db: Awaited<ReturnType<typeof createTestDb>>) =>
  (await db.query<Record<string, string & number>>(`SELECT * FROM ai_calls ORDER BY id`)).rows;

test('every call is logged with model, tokens (thinking included) and cost', async () => {
  const db = await createTestDb();
  const g = fakeGemini(() => reply('ok', { input: 1000, output: 100, thinking: 50 }));
  const r = await aiCall(db, call(g.transport));
  assert.ok(r.ok);
  const [row] = await rows(db);
  assert.equal(row.mode, 'chat');
  assert.equal(row.model, 'gemini-3.8-flash');
  assert.equal(row.status, 'ok');
  assert.equal(row.day, '2026-11-29');
  assert.equal(row.input_tokens, 1000);
  assert.equal(row.output_tokens, 150, 'thinking tokens are output tokens');
  assert.equal(row.thinking_tokens, 50);
  const expected = (1000 * 0.75 + 150 * 3.75) / 1_000_000;
  assert.ok(Math.abs(Number(row.cost_usd) - expected) < 1e-12);
  assert.ok(row.created_at);
  const u = await usageSummary(db, NOW);
  assert.equal(u.callsToday, 1);
  assert.ok(Math.abs(u.todayUsd - expected) < 1e-12);
  assert.ok(Math.abs(u.leftUsd - (8 - expected)) < 1e-9);
  await db.close();
});

test('prices come from pricing.json and change on their start date', () => {
  assert.deepEqual([priceFor('gemini-3.8-flash', '2026-12-31').input, priceFor('gemini-3.8-flash', '2026-12-31').output], [0.75, 3.75]);
  assert.deepEqual([priceFor('gemini-3.8-flash', '2027-01-01').input, priceFor('gemini-3.8-flash', '2027-01-01').output], [1.5, 7.5]);
  assert.ok(priceFor('some-new-model', '2026-11-29').output >= 7.5, 'unknown models are priced high');
});

test('daily cap: no more calls today, fine again tomorrow', async () => {
  process.env.FRIDAY_DAILY_CALL_CAP = '3';
  const db = await createTestDb();
  const g = fakeGemini(() => reply('ok'));
  for (let i = 0; i < 3; i++) assert.ok((await aiCall(db, call(g.transport))).ok);
  const blocked = await aiCall(db, call(g.transport));
  assert.deepEqual(blocked, { ok: false, reason: 'daily-cap' });
  assert.equal(g.calls.length, 3, 'Gemini was not contacted');
  assert.equal((await rows(db)).length, 3);
  assert.equal((await usageSummary(db, NOW)).capped, 'daily-cap');
  assert.ok((await aiCall(db, call(g.transport, { now: new Date('2026-11-30T12:00:00Z') }))).ok);
  await db.close();
});

test('default caps are 150 calls a day and $8 a month', async () => {
  const db = await createTestDb();
  const u = await usageSummary(db, NOW);
  assert.equal(u.dailyCap, 150);
  assert.equal(u.budgetUsd, 8);
  await db.close();
});

test('parallel requests cannot slip past the cap', async () => {
  process.env.FRIDAY_DAILY_CALL_CAP = '3';
  const db = await createTestDb();
  const g = fakeGemini(() => reply('ok'));
  const results = await Promise.all(Array.from({ length: 10 }, () => aiCall(db, call(g.transport))));
  assert.equal(results.filter((r) => r.ok).length, 3);
  assert.equal(g.calls.length, 3);
  await db.close();
});

test('monthly cap: reserved BEFORE the call, resets next month', async () => {
  // Room for one reservation (100 output tokens ≈ $0.0004), not for two.
  process.env.FRIDAY_MONTHLY_BUDGET_USD = '0.0006';
  const db = await createTestDb();
  const g = fakeGemini(() => reply('ok', { input: 10, output: 100 }));
  assert.ok((await aiCall(db, call(g.transport))).ok);
  assert.deepEqual(await aiCall(db, call(g.transport)), { ok: false, reason: 'monthly-cap' });
  assert.equal(g.calls.length, 1);
  assert.ok((await usageSummary(db, NOW)).monthUsd <= 0.0006);
  assert.ok((await aiCall(db, call(g.transport, { now: new Date('2026-12-01T12:00:00Z') }))).ok);
  await db.close();
});

test('budget 0 switches the AI off completely', async () => {
  process.env.FRIDAY_MONTHLY_BUDGET_USD = '0';
  const db = await createTestDb();
  const g = fakeGemini(() => reply('ok'));
  assert.deepEqual(await aiCall(db, call(g.transport)), { ok: false, reason: 'monthly-cap' });
  assert.equal(g.calls.length, 0);
  await db.close();
});

test('the studio voice has its own smaller daily limit', async () => {
  process.env.FRIDAY_VOICE_DAILY_CAP = '1';
  const db = await createTestDb();
  const g = fakeGemini(() => reply('ok'));
  assert.ok((await aiCall(db, call(g.transport, { mode: 'voice', models: ['gemini-2.5-flash-preview-tts'] }))).ok);
  assert.deepEqual(await aiCall(db, call(g.transport, { mode: 'voice', models: ['gemini-2.5-flash-preview-tts'] })), {
    ok: false,
    reason: 'voice-cap',
  });
  assert.ok((await aiCall(db, call(g.transport))).ok, 'Friday still works');
  await db.close();
});

test('fallback: an error or quota answer moves to Flash-Lite', async () => {
  const db = await createTestDb();
  const g = fakeGemini((p) => {
    if (p.model === 'gemini-3.8-flash') throw new Error('429 RESOURCE_EXHAUSTED quota');
    return reply('from lite');
  });
  const r = await aiCall(db, call(g.transport));
  assert.ok(r.ok && r.model === 'gemini-3.5-flash-lite' && r.value === 'from lite');
  const log = await rows(db);
  assert.deepEqual(log.map((x) => [x.model, x.status]), [['gemini-3.8-flash', 'error'], ['gemini-3.5-flash-lite', 'ok']]);
  assert.equal(Number(log[0].cost_usd), 0, 'a refused call is not billed');
  assert.match(String(log[0].error), /429/);
  await db.close();
});

test('fallback: unusable answer and timeout also move on; both failing gives "failed"', async () => {
  const db = await createTestDb();
  const bad = fakeGemini((p) => reply(p.model === 'gemini-3.8-flash' ? '' : 'ok'));
  assert.ok((await aiCall(db, call(bad.transport))).ok);
  const slow = fakeGemini(() => new Promise(() => {}));
  const r = await aiCall(db, call(slow.transport, { timeoutMs: 30 }));
  assert.deepEqual(r, { ok: false, reason: 'failed' });
  const log = await rows(db);
  assert.deepEqual(log.map((x) => x.status), ['bad-output', 'ok', 'timeout', 'timeout']);
  assert.ok(Number(log[0].cost_usd) > 0, 'a bad answer was still billed');
  assert.ok(Number(log[2].cost_usd) > 0, 'a timed-out call keeps its estimate');
  await db.close();
});

test('an API key never ends up in the log', async () => {
  const db = await createTestDb();
  const g = fakeGemini(() => {
    throw new Error('bad request for key AIzaSyFAKEKEY1234567890abcdef');
  });
  await aiCall(db, call(g.transport));
  assert.ok((await rows(db)).every((r) => !String(r.error).includes('AIza')));
  await db.close();
});

test('Friday falls back to static lines, and announces a cap only once', async () => {
  const db = await createTestDb();
  const down = fakeGemini(() => {
    throw new Error('503');
  });
  const offline = await chat(db, { mode: 'chat', message: 'Hallo' }, { now: NOW, transport: down.transport });
  assert.equal(offline.ai, false);
  assert.ok(offline.lines[0].text.length > 10);
  assert.equal(offline.notice, undefined);

  process.env.FRIDAY_DAILY_CALL_CAP = '0';
  const g = fakeGemini(() => reply({ lines: [{ lang: 'en', text: 'never' }] }));
  const first = await chat(db, { mode: 'chat', message: 'Hallo' }, { now: NOW, transport: g.transport });
  const second = await chat(db, { mode: 'chat', message: 'Hallo' }, { now: NOW, transport: g.transport });
  assert.equal(first.ai, false);
  assert.match(first.notice!, /AI calls/);
  assert.equal(second.notice, undefined, 'said once');
  assert.ok(second.lines.length > 0);
  assert.equal(g.calls.length, 0);

  // A comment while capped stays silent apart from that one notice.
  await db.query(
    `INSERT INTO missions (mission_date, steps_json) VALUES ('2026-11-29', '[{"kind":"listen","sourceId":"x","itemId":null,"audioText":"Hallo","options":[]}]')`
  );
  const m = (await db.query<{ id: number }>(`SELECT id FROM missions`)).rows[0].id;
  const c = await comment(db, { trigger: 'late-night', missionId: m, stepIndex: 0 }, { now: NOW, transport: g.transport });
  assert.deepEqual([c.ai, c.lines.length, c.notice], [false, 0, undefined]);
  await db.close();
});

test('Friday uses GEMINI_FRIDAY_MODEL, thinking off for short replies, a small budget for corrections', async () => {
  const db = await createTestDb();
  process.env.GEMINI_FRIDAY_MODEL = 'gemini-3.8-flash';
  const g = fakeGemini(() => reply({ lines: [{ lang: 'en', text: 'Hi' }] }));
  await chat(db, { mode: 'chat', message: 'Hallo' }, { now: NOW, transport: g.transport });
  assert.equal(g.calls[0].model, 'gemini-3.8-flash');
  assert.deepEqual(g.calls[0].config?.thinkingConfig, { thinkingBudget: 0 });
  assert.equal(g.calls[0].config?.maxOutputTokens, 600);
  assert.deepEqual(thinkingFor('gemini-3.8-flash', 'small'), { thinkingBudget: 512 });
  assert.deepEqual(thinkingFor('gemini-3.5-flash-lite', 'off'), { thinkingLevel: 'MINIMAL' });
  await db.close();
});

test('only the metered gateway talks to Gemini', () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name) && fs.readFileSync(p, 'utf8').includes('.generateContent')) offenders.push(p.replace(/\\/g, '/'));
    }
  };
  walk(path.resolve(__dirname, '../src'));
  assert.deepEqual(offenders.map((p) => p.split('/src/')[1]), ['lib/ai/gateway.ts']);
});
