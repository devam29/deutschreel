/*
 * Makes sure no key, password or database address ended up in anything the
 * browser can download. Runs after every `npm run build` (also on Vercel,
 * where a hit stops the deployment). Never prints a secret.
 *
 *   node scripts/check-secrets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const NAMES = ['GEMINI_API_KEY', 'APP_PASSWORD', 'DATABASE_URL', 'TEST_DATABASE_URL'];
const PATTERNS = [
  ['a Google API key', /AIza[0-9A-Za-z_-]{30,}/],
  ['a database address with a password', /postgres(?:ql)?:\/\/[^\s"'/]+:[^\s"'/]+@/],
];
const FOLDERS = ['.next/static', 'public'];

const env = { ...process.env };
if (fs.existsSync('.env.local')) {
  for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) env[m[1]] ??= m[2].replace(/^["']|["']$/g, '');
  }
}
const secrets = NAMES.flatMap((n) => {
  const v = env[n]?.trim();
  if (!v) return [];
  if (v.length < 8) {
    console.warn(`[secrets] ${n} is too short to search for. Use at least 8 characters.`);
    return [];
  }
  // For a database address, the password inside it is a secret on its own.
  const inner = /^postgres(?:ql)?:\/\/[^:]+:([^@]+)@/.exec(v)?.[1];
  return [[n, v], ...(inner && inner.length >= 8 ? [[`${n} (password)`, inner]] : [])];
});

function* files(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* files(p);
    else yield p;
  }
}

const found = [];
let count = 0;
for (const folder of FOLDERS) {
  for (const file of files(folder)) {
    count += 1;
    const text = fs.readFileSync(file, 'latin1');
    for (const [name, value] of secrets) if (text.includes(Buffer.from(value, 'utf8').toString('latin1'))) found.push(`${file}: contains ${name}`);
    for (const [what, re] of PATTERNS) if (re.test(text)) found.push(`${file}: looks like ${what}`);
  }
}
if (!fs.existsSync('.next/static')) {
  console.error('[secrets] .next/static not found: build first.');
  process.exit(1);
}
if (found.length) {
  console.error(`[secrets] SECRET IN BROWSER FILES:\n${found.join('\n')}`);
  process.exit(1);
}
console.log(`[secrets] ok: ${count} browser files checked for ${secrets.length} secret values and key patterns.`);
