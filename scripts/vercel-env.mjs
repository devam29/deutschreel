/*
 * Puts the five settings Vercel needs on the clipboard, read from .env.local.
 * Paste them into the first "Key" field of Vercel's Environment Variables.
 * Prints only the names, never a value.
 *
 *   npm run vercel:env              copy
 *   npm run vercel:env -- --check   only say what would be copied
 */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parse } from 'dotenv';

const env = parse(fs.readFileSync('.env.local'));
env.FRIDAY_MONTHLY_BUDGET_USD ||= '8';
const NAMES = ['GEMINI_API_KEY', 'GEMINI_FLASH_MODEL', 'DATABASE_URL', 'APP_PASSWORD', 'FRIDAY_MONTHLY_BUDGET_USD'];

const missing = NAMES.filter((n) => !env[n]?.trim());
if (missing.length) {
  console.error(`Missing in .env.local: ${missing.join(', ')}`);
  process.exit(1);
}
const text = NAMES.map((n) => `${n}=${env[n].trim()}`).join('\n');

if (process.argv.includes('--check')) {
  console.log(`Ready to copy: ${NAMES.join(', ')}`);
} else {
  const tool = process.platform === 'win32' ? ['clip', []] : process.platform === 'darwin' ? ['pbcopy', []] : ['xclip', ['-selection', 'clipboard']];
  const r = spawnSync(tool[0], tool[1], { input: text });
  if (r.status !== 0) {
    console.error('Could not reach the clipboard.');
    process.exit(1);
  }
  console.log(`Copied to the clipboard: ${NAMES.join(', ')}`);
  console.log('Click the first "Key" field in Vercel and press Ctrl+V. Afterwards, copy any other text to clear it.');
}
