/*
 * Validates content/grammar and rebuilds content/grammar/drill-vocab.json
 * (which words of content/vocab each drill uses).
 *
 *   npm run grammar:check            all topics
 *   npm run grammar:check -- 09      only files starting with 09
 */
import fs from 'node:fs';
import path from 'node:path';
import { GRAMMAR_DIR, parseTopic, validateTopic } from '../src/lib/grammar/content';
import { checkAnswer } from '../src/lib/grammar/check';
import { drillVocab, vocabIndex } from '../src/lib/grammar/vocab-match';
import { loadContentFiles } from '../src/db/content-sync';
import type { Topic } from '../src/lib/grammar/types';

const only = process.argv[2];
const dir = path.join(GRAMMAR_DIR(), 'topics');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
const earlier = new Set<string>();
const topics: Topic[] = [];
let problems = 0;

for (const f of files) {
  try {
    const t = parseTopic(fs.readFileSync(path.join(dir, f), 'utf8'), f);
    if (!only || f.startsWith(only)) {
      const errors = validateTopic(t, earlier);
      // Every accepted answer must pass the app's own checker.
      for (const d of t.drills) {
        for (const a of d.answers) {
          const r = checkAnswer(d, d.type === 'mc' ? { choice: d.correct } : { text: a });
          if (!r.correct) errors.push(`the checker rejects its own answer "${a}" (${d.type} "${d.prompt}")`);
        }
        if (d.type === 'fix' && checkAnswer(d, { text: d.prompt }).correct) errors.push(`the faulty sentence is accepted: "${d.prompt}"`);
      }
      if (errors.length) {
        problems += errors.length;
        console.log(`${f}:\n  ${errors.join('\n  ')}`);
      }
    }
    earlier.add(t.id);
    topics.push(t);
  } catch (e) {
    problems += 1;
    console.log(`${f}: ${e instanceof Error ? e.message : e}`);
  }
}

const index = vocabIndex(loadContentFiles());
const map: Record<string, string[]> = {};
for (const t of topics) for (const d of t.drills) map[d.id] = drillVocab(d, index);
if (!only) fs.writeFileSync(path.join(GRAMMAR_DIR(), 'drill-vocab.json'), `${JSON.stringify(map, null, 1)}\n`);

const drills = topics.flatMap((t) => t.drills);
const withVocab = drills.filter((d) => map[d.id].length > 0).length;
console.log(
  `${topics.length} topics, ${drills.length} drills, ${withVocab} use listed A1/A2 words (${drills.length ? Math.round((withVocab / drills.length) * 100) : 0}%), ${problems} problem(s)`
);
process.exitCode = problems ? 1 : 0;
