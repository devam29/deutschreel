/*
 *   npm run grammar:sample -- 100 20261129
 *
 * A random but repeatable sample of drills for a read-through: how many, and a seed.
 * The same seed gives the same drills.
 */
import crypto from 'node:crypto';
import { readTopics } from '../src/lib/grammar/content';

const n = Number(process.argv[2] ?? 100);
const seed = process.argv[3] ?? '1';
const rank = (id: string) => crypto.createHash('sha1').update(`${seed}:${id}`).digest('hex');

const picked = readTopics()
  .flatMap((t) => t.drills.map((d) => ({ t, d })))
  .sort((a, b) => rank(a.d.id).localeCompare(rank(b.d.id)))
  .slice(0, n);

picked.forEach(({ t, d }, i) => {
  const answers = d.type === 'mc' ? d.options!.map((o, k) => (k === d.correct ? `[${o}]` : o)).join(' / ') : d.answers.join(' | ');
  console.log(`${i + 1}. ${String(t.order).padStart(2, '0')} ${d.type} L${d.difficulty} | ${d.prompt} | ${d.english} | ${answers} | ${d.explanation}`);
});
