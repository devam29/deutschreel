import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { NextRequest } from 'next/server';
import { getDb } from '../src/db/client';
import { requireLogin } from '../src/lib/auth/guard';
import { safeNext } from '../src/lib/auth/next-path';
import { attemptSucceeded, reserveAttempt, samePassword } from '../src/lib/auth/rate-limit';
import { createSession, readSession, SESSION_COOKIE, SESSION_DAYS } from '../src/lib/auth/session';
import { middleware } from '../src/middleware';
import { createTestDb } from './helpers/test-db';

const PASSWORD = 'correct horse battery';
const DAY = 86_400_000;
const NOW = Date.parse('2026-11-29T12:00:00Z');

before(() => {
  process.env.APP_PASSWORD = PASSWORD;
});

test('tests can never open the real database', async () => {
  await assert.rejects(getDb(), /test/i);
});

test('session cookie: valid for 90 days, not forgeable, dies with the password', async () => {
  const token = await createSession(PASSWORD, NOW);
  assert.ok(await readSession(token, PASSWORD, NOW + 89 * DAY));
  assert.equal(await readSession(token, PASSWORD, NOW + SESSION_DAYS * DAY + 1), null, 'expired');
  assert.equal(await readSession(token, 'another password', NOW), null, 'password changed');
  const [v, exp, sig] = token.split('.');
  assert.equal(await readSession(`${v}.${Number(exp) + DAY}.${sig}`, PASSWORD, NOW), null, 'later expiry, old signature');
  assert.equal(await readSession(`${v}.${exp}.${'0'.repeat(64)}`, PASSWORD, NOW), null);
  for (const junk of ['', 'v1..', 'hello', undefined]) assert.equal(await readSession(junk, PASSWORD, NOW), null);
  assert.equal((await readSession(token, PASSWORD, NOW + DAY))!.renew, false);
  assert.equal((await readSession(token, PASSWORD, NOW + 8 * DAY))!.renew, true);
});

const request = (url: string, cookie?: string, method = 'GET') =>
  new NextRequest(`http://localhost${url}`, { method, headers: cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : {} });

test('middleware: pages go to the login, API routes answer 401, a session passes', async () => {
  const page = await middleware(request('/mission'));
  assert.equal(page.status, 307);
  assert.equal(page.headers.get('location'), 'http://localhost/login?next=%2Fmission');
  for (const url of ['/', '/me', '/friday?mode=explain', '/practice/speak', '/images/story_berlin_cafe_1795797375593.jpg', '/loginx', '/icons/../api/stats']) {
    assert.notEqual((await middleware(request(url))).status, 200, url);
  }
  for (const url of ['/api/stats', '/api/friday', '/api/tts', '/api/health', '/api/login/x', '/api/logout']) {
    assert.equal((await middleware(request(url))).status, 401, url);
  }
  for (const url of ['/login', '/api/login', '/manifest.webmanifest', '/sw.js', '/offline.html', '/icons/icon-192.png']) {
    assert.equal((await middleware(request(url))).headers.get('x-middleware-next'), '1', `${url} is public`);
  }
  const good = await createSession(PASSWORD);
  for (const url of ['/mission', '/api/friday']) {
    assert.equal((await middleware(request(url, good))).headers.get('x-middleware-next'), '1', url);
  }
  assert.equal((await middleware(request('/api/friday', `${good}0`))).status, 401);
});

test('without APP_PASSWORD everything stays locked', async () => {
  const keep = process.env.APP_PASSWORD;
  delete process.env.APP_PASSWORD;
  try {
    assert.equal((await middleware(request('/'))).status, 503);
    assert.equal((await middleware(request('/api/friday'))).status, 503);
    assert.equal((await requireLogin(request('/api/friday')))!.status, 503);
  } finally {
    process.env.APP_PASSWORD = keep;
  }
});

function routeFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? routeFiles(p) : e.name === 'route.ts' ? [p] : [];
  });
}

test('EVERY API route refuses a visitor without a cookie (second lock)', async () => {
  const api = path.resolve(__dirname, '../src/app/api');
  let checked = 0;
  for (const file of routeFiles(api)) {
    const name = path.relative(api, path.dirname(file)).replace(/\\/g, '/');
    if (name === 'login') continue; // the only open door
    const mod = (await import(pathToFileURL(file).href)) as Record<string, (req: NextRequest) => Promise<Response>>;
    for (const method of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      if (typeof mod[method] !== 'function') continue;
      const res = await mod[method](request(`/api/${name}`, undefined, method));
      assert.equal(res.status, 401, `${method} /api/${name}`);
      checked += 1;
    }
  }
  assert.ok(checked >= 20, `only ${checked} handlers found`);
});

test('login brake: 5 wrong tries per address, then wait', async () => {
  const db = await createTestDb();
  const at = (min: number) => new Date(NOW + min * 60_000);
  for (let i = 0; i < 5; i++) assert.equal((await reserveAttempt(db, '1.1.1.1', at(i))).allowed, true);
  const blocked = await reserveAttempt(db, '1.1.1.1', at(5));
  assert.deepEqual(blocked, { allowed: false, retryAfterSeconds: 10 * 60 });
  assert.equal((await reserveAttempt(db, '2.2.2.2', at(5))).allowed, true, 'others are not affected');
  assert.equal((await reserveAttempt(db, '1.1.1.1', at(16))).allowed, true, 'free again after 15 minutes');
  const stored = (await db.query<{ address: string }>(`SELECT address FROM login_attempts LIMIT 1`)).rows[0].address;
  assert.ok(!stored.includes('1.1.1.1'), 'only a fingerprint is stored');
  await db.close();
});

test('login brake: parallel guesses cannot slip past; a right password clears the count', async () => {
  const db = await createTestDb();
  const now = new Date(NOW);
  const all = await Promise.all(Array.from({ length: 20 }, () => reserveAttempt(db, '3.3.3.3', now)));
  assert.equal(all.filter((a) => a.allowed).length, 5);
  await attemptSucceeded(db, '3.3.3.3');
  assert.equal((await reserveAttempt(db, '3.3.3.3', now)).allowed, true);
  await db.close();
});

test('login brake: 30 wrong tries from many addresses stop everybody for an hour', async () => {
  const db = await createTestDb();
  const now = new Date(NOW);
  for (let i = 0; i < 30; i++) assert.equal((await reserveAttempt(db, `10.0.0.${i}`, now)).allowed, true);
  assert.equal((await reserveAttempt(db, '10.0.1.1', now)).allowed, false);
  assert.equal((await reserveAttempt(db, '10.0.1.1', new Date(NOW + 61 * 60_000))).allowed, true);
  await db.close();
});

test('password comparison and the address to return to', () => {
  assert.ok(samePassword('abc', 'abc'));
  assert.ok(!samePassword('abc', 'abd'));
  assert.ok(!samePassword('', 'abc'));
  assert.equal(safeNext('/mission'), '/mission');
  assert.equal(safeNext('/friday?mode=explain&step=2'), '/friday?mode=explain&step=2');
  for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)', '/login', '/api/logout', null]) {
    assert.equal(safeNext(bad), '/', String(bad));
  }
});

test('browser code never imports server-only modules', () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.tsx?$/.test(e.name)) {
        const t = fs.readFileSync(p, 'utf8');
        if (!/^'use client'/.test(t)) continue;
        // "import type" is erased when the code is built, so it is harmless.
        if (/^import (?!type )[^;]*?from '[^']*(lib\/gemini|ai\/gateway|ai\/meter|db\/client|auth\/guard|auth\/rate-limit|auth\/session|friday\/brain)'/m.test(t)) offenders.push(p);
        if (/process\.env\.(?!NEXT_PUBLIC_|NODE_ENV)/.test(t)) offenders.push(`${p} (reads a server setting)`);
      }
    }
  };
  walk(path.resolve(__dirname, '../src'));
  assert.deepEqual(offenders, []);
});
