/*
 * Prints a reproducible random sample of content entries for a teacher review.
 *   node scripts/review-sample.mjs [count] [seed]
 */
import fs from 'node:fs';

const count = Number(process.argv[2] ?? 100);
let x = Number(process.argv[3] ?? 20261129) >>> 0 || 1;
const rand = () => {
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  return (x >>> 0) / 4294967296;
};

const all = ['a1', 'a2', 'ch'].flatMap((f) => JSON.parse(fs.readFileSync(`content/vocab/${f}.json`, 'utf8')));
for (let i = all.length - 1; i > 0; i--) {
  const j = Math.floor(rand() * (i + 1));
  [all[i], all[j]] = [all[j], all[i]];
}

console.log(`${count} of ${all.length} entries`);
all.slice(0, count).forEach((e, i) => {
  const head = `${e.article ? `${e.article} ` : ''}${e.german}${e.plural ? ` (${e.plural})` : ''}`;
  const forms = e.forms?.length ? ` {${e.forms.join(', ')}}` : '';
  console.log(`${i + 1}. [${e.id}] ${e.level} ${e.pos} | ${head}${forms} | ${e.english} | ${e.hindi}${e.hindi_bridge ? ` | B:${e.hindi_bridge}` : ''}${e.ch_note ? ` | CH:${e.ch_note}` : ''}`);
  console.log(`    ${e.example_de}  =>  ${e.example_en}   <${e.example_source}> ${e.topics.join(',')}`);
});
