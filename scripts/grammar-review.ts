/*
 *   npm run grammar:review                 review every topic that has no review yet
 *   npm run grammar:review -- 09 16        only these topics (number or id)
 *   npm run grammar:review -- --recheck    also re-review topics that changed since their review
 *   npm run grammar:review -- --print 09   show what would be sent, call nothing
 *
 * The second teacher: Gemini reads every explanation and every drill and flags what
 * it disagrees with. One call per topic, saved to content/grammar/reviews/<id>.json
 * as soon as it arrives, so a stopped run carries on where it left off.
 * Calls go through the app's gateway: they are logged in the cost log of the real
 * database and count toward the daily and monthly limits.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config as loadEnv } from 'dotenv';
loadEnv({ path: '.env.local', quiet: true });

import type { Topic } from '../src/lib/grammar/types';

const MAX_OUTPUT = 28000;
const TIMEOUT_MS = 300_000;
const PARALLEL = 4;

interface DrillVerdict { n: number; verdict: 'ok' | 'error' | 'minor'; problem?: string; suggestion?: string }
interface OtherFlag { where: string; severity: 'error' | 'minor'; problem: string; suggestion?: string }
interface Answer { drills: DrillVerdict[]; other: OtherFlag[] }
interface Round {
  hash: string;
  at: string;
  model: string;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  drillsChecked: number;
  /** `where` is "drill <drill id>" or the section Gemini named. */
  flags: { key: string; where: string; severity: 'error' | 'minor'; problem: string; suggestion: string; text: string }[];
}
interface ReviewFile { topicId: string; rounds: Round[] }

const SYSTEM = `You are an experienced, strict teacher of German (Goethe examiner). Independently check learning
material that someone else wrote for an adult English speaker learning German from A1 to B1 in Switzerland.
Swiss Standard German words (Velo, Billett, Tram, Coop) are correct. German is written with ß.

Check: German correctness and naturalness; every grammar claim in the explanation, tables, rule, examples,
typical mistakes and notes; that English translations match; that any Hindi is correct and the comparison
really holds; facts.

How the app marks a typed answer: it ignores punctuation, extra spaces and the capital letter at the start
of a sentence, and accepts ae/oe/ue/ss for ä/ö/ü/ß. Noun capitals, endings and word order must be exact.
In "order" tasks capitalisation is ignored. In a task that quotes a sentence with "…", typing only the
missing part is also accepted. A translation that matches none of the listed answers is passed
to an AI judge, so only a very common missing translation matters.

For every drill check: every accepted answer is correct and fits the prompt; no answer a good learner could
reasonably give is missing (it would be marked wrong); multiple choice has exactly one right option; a
"find the mistake" sentence really has a mistake; word-order tasks list the natural valid orders; the
one-line explanation is true.

Verdicts: "error" = the learner would be taught something false, or a correct answer would be marked wrong,
or a wrong one right. "minor" = unnatural wording or a less common missing variant. "ok" = nothing to change.
Do not flag matters of taste or the difficulty number. Return one entry for EVERY drill number.
Put problems outside the drills in "other". Keep problem and suggestion to one or two sentences each.`;

function drillText(t: Topic, i: number): string {
  const d = t.drills[i];
  const answers = d.type === 'mc'
    ? `options: ${d.options!.map((o, k) => (k === d.correct ? `[right] ${o}` : o)).join(' / ')}`
    : `accepted: ${d.answers.join(' | ')}`;
  // a translation drill's task IS the English sentence
  const prompt = d.type === 'translate' ? `translate into German: ${d.prompt}` : `task: ${d.prompt}  (meaning: ${d.english})`;
  return `${i + 1}. [${d.type}] ${prompt}\n   ${answers}\n   explanation: ${d.explanation}`;
}

function topicText(t: Topic): string {
  return [
    `TOPIC: ${t.title} (level ${t.level})`,
    `EXPLANATION:\n${t.explanation}`,
    ...t.tables.map((x) => `TABLE ${x.title}:\n${[x.head, ...x.rows].map((r) => r.join(' | ')).join('\n')}`),
    `RULE: ${t.rule}`,
    `EXAMPLES:\n${t.examples.map((x) => `${x.de} = ${x.en}`).join('\n')}`,
    `TYPICAL MISTAKES (wrong => right :: why):\n${t.mistakes.map((m) => `${m.wrong} => ${m.right} :: ${m.why}`).join('\n')}`,
    t.hindi ? `HINDI NOTE:\n${t.hindi}` : '',
    t.ch ? `SWISS NOTE:\n${t.ch}` : '',
    `DRILLS:\n${t.drills.map((_, i) => drillText(t, i)).join('\n')}`,
  ].filter(Boolean).join('\n\n');
}

const hashOf = (t: Topic) => crypto.createHash('sha1').update(topicText(t)).digest('hex').slice(0, 12);

async function main() {
  const args = process.argv.slice(2);
  const recheck = args.includes('--recheck');
  const print = args.includes('--print');
  const wanted = args.filter((a) => !a.startsWith('--'));

  const { Type, ThinkingLevel } = await import('@google/genai');
  const { readTopics, GRAMMAR_DIR } = await import('../src/lib/grammar/content');
  const topics = readTopics().filter(
    (t) => !wanted.length || wanted.some((w) => w === t.id || Number(w) === t.order)
  );
  if (!topics.length) throw new Error(`no topic matches ${wanted.join(', ')}`);
  if (print) {
    console.log(SYSTEM, '\n\n', topicText(topics[0]));
    return;
  }

  const dir = path.join(GRAMMAR_DIR(), 'reviews');
  fs.mkdirSync(dir, { recursive: true });
  const fileOf = (t: Topic) => path.join(dir, `${t.id}.json`);
  const readReview = (t: Topic): ReviewFile =>
    fs.existsSync(fileOf(t)) ? (JSON.parse(fs.readFileSync(fileOf(t), 'utf8')) as ReviewFile) : { topicId: t.id, rounds: [] };

  const todo = topics.filter((t) => {
    const last = readReview(t).rounds.at(-1);
    return !last || (recheck && last.hash !== hashOf(t));
  });
  console.log(`${todo.length} topic(s) to review, ${topics.length - todo.length} already done.`);
  if (!todo.length) return;

  const url = process.env.DATABASE_URL?.trim();
  if (!url?.startsWith('postgres')) throw new Error('DATABASE_URL is not set: the review logs its cost in the real database');
  const { createNeonClient } = await import('../src/db/client');
  const { aiCall } = await import('../src/lib/ai/gateway');
  const { usageSummary } = await import('../src/lib/ai/meter');
  const { extractJsonObject, GEMINI_FLASH_MODEL, hasGeminiKey } = await import('../src/lib/gemini');
  if (!hasGeminiKey()) throw new Error('GEMINI_API_KEY is not set in .env.local');
  const db = createNeonClient(url);

  const before = await usageSummary(db);
  console.log(`Model ${GEMINI_FLASH_MODEL}. Spent this month so far: $${before.monthUsd.toFixed(3)} of $${before.budgetUsd}.`);

  const schema = {
    type: Type.OBJECT,
    properties: {
      drills: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            n: { type: Type.INTEGER },
            verdict: { type: Type.STRING, enum: ['ok', 'error', 'minor'] },
            problem: { type: Type.STRING },
            suggestion: { type: Type.STRING },
          },
          required: ['n', 'verdict'],
        },
      },
      other: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            where: { type: Type.STRING },
            severity: { type: Type.STRING, enum: ['error', 'minor'] },
            problem: { type: Type.STRING },
            suggestion: { type: Type.STRING },
          },
          required: ['where', 'severity', 'problem'],
        },
      },
    },
    required: ['drills', 'other'],
  };

  let stopped = '';
  const failed: string[] = [];
  const queue = [...todo];

  const reviewOne = async (t: Topic): Promise<void> => {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const r = await aiCall<Answer>(db, {
        mode: 'grammar-review',
        models: [GEMINI_FLASH_MODEL],
        maxOutputTokens: MAX_OUTPUT,
        timeoutMs: TIMEOUT_MS,
        parse: (res) => {
          const p = extractJsonObject<Partial<Answer>>(res.text, {});
          // Only a review that covers every drill counts.
          const seen = new Set((p.drills ?? []).map((d) => d.n));
          return Array.isArray(p.drills) && t.drills.every((_, i) => seen.has(i + 1))
            ? { drills: p.drills, other: p.other ?? [] }
            : null;
        },
        request: () => ({
          contents: topicText(t),
          config: {
            systemInstruction: SYSTEM,
            maxOutputTokens: MAX_OUTPUT,
            temperature: 0.2,
            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
            responseMimeType: 'application/json',
            responseSchema: schema,
          },
        }),
      });
      if (!r.ok) {
        if (r.reason === 'monthly-cap' || r.reason === 'daily-cap') {
          stopped = r.reason;
          return;
        }
        continue;
      }
      const flags: Round['flags'] = [];
      for (const v of r.value.drills) {
        const d = t.drills[v.n - 1];
        if (!d || v.verdict === 'ok') continue;
        flags.push({
          key: d.id,
          where: `drill ${v.n}`,
          severity: v.verdict,
          problem: v.problem ?? '',
          suggestion: v.suggestion ?? '',
          text: drillText(t, v.n - 1),
        });
      }
      r.value.other.forEach((o, i) =>
        flags.push({ key: `other-${i + 1}`, where: o.where, severity: o.severity, problem: o.problem, suggestion: o.suggestion ?? '', text: '' })
      );
      const review = readReview(t);
      review.rounds.push({
        hash: hashOf(t),
        at: new Date().toISOString(),
        model: r.model,
        costUsd: r.costUsd,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
        drillsChecked: t.drills.length,
        flags,
      });
      fs.writeFileSync(fileOf(t), JSON.stringify(review, null, 2) + '\n');
      const errors = flags.filter((f) => f.severity === 'error').length;
      console.log(`${String(t.order).padStart(2, '0')} ${t.id}: ${errors} error flag(s), ${flags.length - errors} minor, $${r.costUsd.toFixed(4)}`);
      return;
    }
    failed.push(t.id);
  };

  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let t = queue.shift(); t && !stopped; t = queue.shift()) {
        // A network hiccup loses one topic, not the run.
        await reviewOne(t).catch((e) => {
          failed.push(t!.id);
          console.log(`${t!.id}: ${e instanceof Error ? e.message : e}`);
        });
      }
    })
  );

  const after = await usageSummary(db);
  console.log(`This run cost $${(after.monthUsd - before.monthUsd).toFixed(3)}. Month: $${after.monthUsd.toFixed(3)}. Calls today: ${after.callsToday} of ${after.dailyCap}.`);
  const missing = todo.filter((t) => readReview(t).rounds.at(-1)?.hash !== hashOf(t)).map((t) => t.id);
  if (stopped) console.log(`STOPPED: ${stopped}. Not reviewed yet: ${missing.join(', ')}`);
  else if (failed.length) console.log(`No usable answer for: ${failed.join(', ')} (run again to retry)`);
  if (missing.length) process.exitCode = 1;
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (e) => {
    console.error('REVIEW FAILED:', e instanceof Error ? e.message : e);
    process.exit(1);
  }
);
