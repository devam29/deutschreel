import fs from 'node:fs';
import path from 'node:path';
import { Type, type GenerateContentResponse, type Schema } from '@google/genai';
import type { DbClient } from '@/db/client';
import { aiCall, thinkingFor, type AiFailure, type ThinkingNeed, type Transport } from '@/lib/ai/gateway';
import type { AiMode } from '@/lib/ai/meter';
import { extractJsonObject, GEMINI_FLASH_MODEL } from '@/lib/gemini';
import { expectedText } from '@/lib/grammar/check';
import { grammar } from '@/lib/grammar/content';
import { DRILL_TYPE_LABEL, type Drill } from '@/lib/grammar/types';
import type { MissionStep, StepResult } from '@/lib/mission/types';
import { learningDate } from '@/lib/zurich-date';
import { buildContext, contextText, type FridayContext } from './context';
import { FIX_TYPES, saveFixes } from './fixes';
import { activeMistakes, mistakeTypeForCategory, type MistakeType } from '@/lib/mistakes';
import { addFacts, listFacts, MAX_NEW_PER_CHAT } from './memory';
import { CAP_NOTICE, offlineLine } from './static-lines';
import {
  strictnessFor, type CardSummary, type ChatMode, type ChatTurn, type FridayReply, type Line, type QuickChip, type Scene, type Trigger,
} from './types';

/*
 * Friday's brain (server only). The triggers decide when she speaks; everything
 * here decides what she says, always through the metered gateway.
 */

/* ---------- Settings per mode ---------- */

interface ModeSettings {
  maxOutputTokens: number;
  thinking: ThinkingNeed;
  timeoutMs: number;
}

export const MODES: Record<'comment' | ChatMode | 'memory' | 'sentence' | 'hook', ModeSettings> = {
  // The cap leaves room because the model sometimes thinks a little even when told not to.
  comment: { maxOutputTokens: 400, thinking: 'off', timeoutMs: 12_000 },
  chat: { maxOutputTokens: 600, thinking: 'off', timeoutMs: 20_000 },
  explain: { maxOutputTokens: 700, thinking: 'off', timeoutMs: 20_000 },
  roleplay: { maxOutputTokens: 1400, thinking: 'small', timeoutMs: 30_000 },
  'write-check': { maxOutputTokens: 2400, thinking: 'small', timeoutMs: 40_000 },
  memory: { maxOutputTokens: 300, thinking: 'off', timeoutMs: 15_000 },
  sentence: { maxOutputTokens: 900, thinking: 'small', timeoutMs: 20_000 },
  hook: { maxOutputTokens: 400, thinking: 'off', timeoutMs: 15_000 },
};

export const MAX_INPUT = { message: 600, writing: 1500, history: 8, historyTurn: 400 };

export const primaryModel = () => process.env.GEMINI_FRIDAY_MODEL?.trim() || GEMINI_FLASH_MODEL;
export const fallbackModel = () => process.env.GEMINI_FRIDAY_FALLBACK_MODEL?.trim() || 'gemini-3.5-flash-lite';

/* ---------- Files Dev can edit ---------- */

const dir = () => path.join(process.cwd(), 'content', 'friday');

export function persona(): string {
  try {
    return fs.readFileSync(path.join(dir(), 'persona.md'), 'utf8');
  } catch {
    return 'You are Friday, a warm, funny, honest German teacher. Keep answers short. No fake enthusiasm.';
  }
}

export function scenes(): Scene[] {
  try {
    return (JSON.parse(fs.readFileSync(path.join(dir(), 'roleplays.json'), 'utf8')) as { scenes: Scene[] }).scenes;
  } catch {
    return [];
  }
}

/* ---------- The current mission card ---------- */

const plainTopic = (s: string) => s.replace(/\*\*/g, '');

/** A drill without its answer (for nudges, and before Dev has answered). */
function drillQuestion(topicTitle: string, d: Drill): string {
  const task = d.type === 'translate' ? `Translate into German: "${d.prompt}"` : `Task: "${d.prompt}" (${d.english})`;
  return `Grammar drill on "${topicTitle}", type "${DRILL_TYPE_LABEL[d.type]}". ${task}${d.options ? ` Options: ${d.options.join(', ')}.` : ''}`;
}

/** `answered` = false keeps the right answer out. */
function describeStep(step: MissionStep, answered = true): { title: string; detail: string } {
  switch (step.kind) {
    case 'lesson':
      return {
        title: step.title,
        detail: `Grammar lesson "${step.title}". ${plainTopic(step.lesson.explanation)} Rule: ${step.lesson.rule} Examples: ${step.lesson.examples.map((e) => `${e.de} (${e.en})`).join(' | ')}`,
      };
    case 'exercise':
      return {
        title: step.topicTitle,
        detail: `${drillQuestion(step.topicTitle, step.drill)}${
          answered
            ? ` Correct: "${step.drill.answers[0]}". Why: ${step.drill.explanation}`
            : ' He has not answered yet: help him think it through, but do not say the answer.'
        }`,
      };
    case 'sentence': {
      const w = step.word;
      const full = `${w.article ? `${w.article} ` : ''}${w.german}`;
      return { title: full, detail: `Dev is writing his own sentence with "${full}" (${w.english}).` };
    }
    case 'review':
    case 'new': {
      const w = step.word;
      const full = `${w.article ? `${w.article} ` : ''}${w.german}`;
      if (!answered && step.kind === 'review' && step.mode === 'produce') {
        return {
          title: w.english,
          detail: `Typed card: Dev has to type the German for "${w.english}". He has not answered. Help him remember, but never say the German word, any part of it, or its article.`,
        };
      }
      if (w.fix) {
        return {
          title: full,
          detail: `Correction card. Correct German: "${full}" (${w.english}). Dev had written: "${w.fix.wrong}". Note: ${w.fix.note}`,
        };
      }
      return {
        title: full,
        detail: [
          `${step.kind === 'new' ? 'New word' : 'Review word'}: "${full}" = ${w.english}.`,
          w.plural ? `Plural: ${w.plural}.` : '',
          w.exampleDe ? `Example: "${w.exampleDe}" (${w.exampleEn})` : '',
          w.chNote ? `Swiss note: ${w.chNote}` : '',
        ].filter(Boolean).join(' '),
      };
    }
    case 'grammar-intro':
      return { title: step.title, detail: `Grammar topic "${step.title}": ${step.rule} Examples: ${step.examples.map((e) => `${e.de} (${e.en})`).join(' | ')}` };
    case 'grammar-drill':
      return {
        title: step.topicTitle,
        detail: `Grammar drill on "${step.topicTitle}". Sentence: "${step.drill.promptDe}" (${step.drill.promptEn}). Options: ${step.drill.options.join(', ')}. Correct: ${step.drill.options[step.drill.correctIndex]}. Why: ${step.drill.explanationEn}`,
      };
    case 'listen':
      return {
        title: 'Listening',
        detail: `Listening card. Sentence: "${step.audioText}". Meaning: ${step.options.find((o) => o.isCorrect)?.en ?? ''}`,
      };
  }
}

interface MissionRowLite {
  id: number;
  steps_json: MissionStep[];
  results_json: (StepResult | null)[];
  current_index: number;
  completed_at: string | null;
}

async function missionRow(db: DbClient, missionId?: number, now: Date = new Date()): Promise<MissionRowLite | null> {
  const r = missionId
    ? await db.query<MissionRowLite>(`SELECT * FROM missions WHERE id = $1`, [missionId])
    : await db.query<MissionRowLite>(`SELECT * FROM missions WHERE mission_date = $1`, [learningDate(now)]);
  return r.rows[0] ?? null;
}

/** The card Dev was looking at (or today's current card). null if there is none. */
export async function cardFor(db: DbClient, missionId?: number, stepIndex?: number): Promise<CardSummary | null> {
  const row = await missionRow(db, missionId);
  if (!row) return null;
  const i = stepIndex ?? (row.completed_at ? -1 : row.current_index);
  const step = row.steps_json[i];
  return step ? { missionId: Number(row.id), stepIndex: i, ...describeStep(step, Boolean(row.results_json[i])) } : null;
}

/** "Why?" after a grammar answer: the topic, the question, what Dev wrote and what is right. */
export async function answerCard(db: DbClient, answerId: number): Promise<CardSummary | null> {
  const r = await db.query<{ topic_id: string; drill_id: string; correct: boolean | null; typed: string }>(
    `SELECT topic_id, drill_id, correct, typed FROM grammar_answers WHERE id = $1`,
    [answerId]
  );
  const row = r.rows[0];
  const topic = row && grammar().byId.get(row.topic_id);
  const drill = topic?.drills.find((d) => d.id === row.drill_id);
  if (!row || !topic || !drill) return null;
  const outcome = row.correct === true ? 'marked right' : row.correct === false ? 'marked wrong' : 'not checked';
  return {
    missionId: 0,
    stepIndex: 0,
    answerId,
    title: topic.title,
    detail: [
      drillQuestion(topic.title, drill),
      `Dev answered: ${JSON.stringify(row.typed || '(nothing)')} (${outcome}).`,
      `A correct answer: "${expectedText(drill)}". Note on this drill: ${drill.explanation}`,
      `The topic as the app explains it: ${plainTopic(topic.explanation)} Rule: ${topic.rule}`,
    ].join(' '),
  };
}

/* ---------- Shared call helper ---------- */

const LINES_SCHEMA: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: { lang: { type: Type.STRING, enum: ['de', 'en', 'hi'] }, text: { type: Type.STRING } },
    required: ['lang', 'text'],
  },
};

function cleanLines(raw: unknown): Line[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((l: { lang?: string; text?: string }) => ({
      lang: (l?.lang === 'de' || l?.lang === 'hi' ? l.lang : 'en') as Line['lang'],
      text: typeof l?.text === 'string' ? plainText(l.text).trim() : '',
    }))
    .filter((l) => l.text)
    .slice(0, 10);
}

export const json = <T>(res: GenerateContentResponse) => extractJsonObject<Partial<T>>(res.text, {});

export interface BrainDeps {
  now?: Date;
  transport?: Transport;
}

export async function ask<T>(
  db: DbClient,
  mode: keyof typeof MODES,
  prompt: { system: string; user: string },
  schema: Schema,
  parse: (res: GenerateContentResponse) => T | null,
  deps: BrainDeps,
  models: string[] = [primaryModel(), fallbackModel()]
) {
  const s = MODES[mode];
  return aiCall<T>(db, {
    mode: mode as AiMode,
    models,
    maxOutputTokens: s.maxOutputTokens,
    timeoutMs: s.timeoutMs,
    now: deps.now,
    transport: deps.transport,
    parse,
    request: (model) => ({
      contents: prompt.user,
      config: {
        systemInstruction: prompt.system,
        maxOutputTokens: s.maxOutputTokens,
        thinkingConfig: thinkingFor(model, s.thinking),
        responseMimeType: 'application/json',
        responseSchema: schema,
      },
    }),
  });
}

/** "Says so once": true only the first time per cap period. */
async function claimNotice(db: DbClient, reason: AiFailure, now: Date): Promise<string | undefined> {
  const line = CAP_NOTICE[reason];
  if (!line) return undefined;
  const day = learningDate(now);
  const key = `notice:${reason}:${reason === 'monthly-cap' ? day.slice(0, 7) : day}`;
  const r = await db.query<{ key: string }>(
    `INSERT INTO friday_state (key, value) VALUES ($1, '1') ON CONFLICT (key) DO NOTHING RETURNING key`,
    [key]
  );
  return r.rows.length ? line : undefined;
}

async function offline(db: DbClient, mode: ChatMode, reason: AiFailure, deps: BrainDeps, extra: Line[] = []): Promise<FridayReply> {
  const notice = await claimNotice(db, reason, deps.now ?? new Date());
  // The cap notice already says everything: don't add a second "resting" line under it.
  return { ai: false, lines: notice ? extra : [...extra, { lang: 'en', text: offlineLine(mode, reason) }], notice };
}

/* ---------- 1. Proactive comments ---------- */

/** The screens show plain text: drop markdown marks the model sometimes adds. */
export const plainText = (s: string) => s.replace(/\*+|`+|(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, '');

/** At most two sentences, no more than about 220 characters, at most one emoji. */
export function tidyComment(raw: string): string {
  let line = plainText(raw).replace(/\s+/g, ' ').trim().replace(/^["“](.*)["”]$/, '$1');
  let emoji = 0;
  line = line.replace(/\p{Extended_Pictographic}️?/gu, (m) => (++emoji > 1 ? '' : m));
  // A sentence ends at . ! ? followed by a space and a capital (so "z. B." or "14.30" survive well enough).
  const sentences = line.split(/(?<=[.!?…]["“”')]?)\s+(?=["„“(]?[A-ZÄÖÜ])/);
  line = sentences.slice(0, 2).join(' ');
  if (line.length > 220) line = sentences[0].slice(0, 220);
  return line.trim();
}

const FILLER = new Set(['the', 'and', 'for', 'with', 'you', 'your', 'someone', 'something', 'one', 'not', 'get', 'have', 'make', 'about', 'what', 'here', 'there']);

/** Does a nudge give away the English meaning of a word card? */
export function givesAway(line: string, english: string): boolean {
  const said = new Set(line.toLowerCase().match(/[a-z]+/g) ?? []);
  return (english.toLowerCase().match(/[a-z]+/g) ?? []).some((w) => w.length >= 3 && !FILLER.has(w) && said.has(w));
}

export interface CommentRequest {
  trigger: Trigger;
  missionId: number;
  stepIndex: number;
}

async function eventText(db: DbClient, req: CommentRequest, row: MissionRowLite, c: FridayContext, now: Date): Promise<string | null> {
  const step = row.steps_json[req.stepIndex];
  if (!step) return null;
  // The closing line and same-mistake remarks come after the answer; the others before it.
  const card = describeStep(step, req.trigger === 'same-mistake' || Boolean(row.results_json[req.stepIndex]));
  const hidden = `The card on screen is about "${card.title}".`;
  switch (req.trigger) {
    case 'same-mistake': {
      const active = await activeMistakes(db, now);
      const before =
        step.kind === 'review' || step.kind === 'new'
          ? step.word.fix?.type
            ? active.byType.get(step.word.fix.type as MistakeType)
            : active.byItem.get(step.word.itemId)
          : step.kind === 'grammar-drill' || step.kind === 'grammar-intro'
            ? active.byType.get(mistakeTypeForCategory(step.category))
            : step.kind === 'exercise' || step.kind === 'lesson'
              ? active.byType.get(grammar().byId.get(step.topicId)?.type ?? 'case')
              : 0;
      const n = (before ?? 0) + 1; // this answer included
      const how = strictnessFor(n);
      return `Dev just got this wrong, for time number ${n}. ${card.detail}\nStrictness: ${how}.${
        how === 'firm' ? ' Call it out and tell him to type the correct German in the box under your comment.' : ''
      }`;
    }
    case 'five-streak':
      return `Dev just answered 5 cards in a row correctly, the last one about "${card.title}". React in your own way, without praise clichés.`;
    case 'hesitation': {
      // The English meaning and the right answer are left out, so she cannot blurt them out.
      const clue =
        step.kind === 'review' && step.mode === 'produce'
          ? `He has to type the German for "${step.word.english}". Never write the German word, any part of it, or its article.`
          : step.kind === 'sentence'
            ? `He is writing a sentence with "${card.title}". Suggest a situation to write about.`
            : step.kind === 'review' || step.kind === 'new'
              ? `German word on screen: "${card.title}".${step.word.exampleDe && !step.word.fix ? ` German example: "${step.word.exampleDe}"` : ''}`
          : step.kind === 'grammar-drill'
            ? `Grammar drill on "${step.topicTitle}": "${step.drill.promptDe}" Options: ${step.drill.options.join(', ')}.`
            : step.kind === 'exercise'
              ? drillQuestion(step.topicTitle, step.drill)
            : step.kind === 'listen'
              ? 'A listening card: he hears a German sentence and picks the meaning.'
              : `A grammar explanation: "${step.title}".`;
      return `Dev has been looking at this card for 15 seconds without answering. ${clue}
Encourage him to try, with a nudge about HOW to remember or work it out (a German word it belongs to, a situation, a rule to check).
Forbidden: the English meaning, any translation or synonym (in English OR German), an English look-alike word, or naming the correct option.`;
    }
    case 'life-word':
      return `${hidden} ${card.detail}\nThis word touches his life (see what you remember). Connect it in one line. Do not just translate it.`;
    case 'after-break':
      return `Dev is back after ${c.daysSinceLast ?? 'some'} days. Welcome him back without any guilt. ${hidden}`;
    case 'late-night':
      return `It is late at night and Dev is still studying. Say something about that. ${hidden}`;
    case 'mission-complete': {
      const graded = row.results_json.flatMap((r, i) => (r && r.correct !== null ? [{ r, step: row.steps_json[i] }] : []));
      const missed = [...new Set(graded.filter((x) => x.r.correct === false).map((x) => describeStep(x.step).title))];
      const newWords = row.steps_json.filter((s) => s.kind === 'new').map((s) => describeStep(s).title);
      return `Dev is on the last card of today's mission. The facts, and the only ones you may mention:
- answers so far: ${graded.length}, of which wrong: ${graded.length - graded.filter((x) => x.r.correct).length}
- he stumbled on: ${missed.slice(0, 5).join(', ') || 'nothing so far'}
- new words today (${newWords.length}): ${newWords.slice(0, 12).join(', ') || 'none'}
Close the mission with one or two sentences about ONE of these facts. Never invent results.`;
    }
  }
}

export async function comment(db: DbClient, req: CommentRequest, deps: BrainDeps = {}): Promise<FridayReply> {
  const now = deps.now ?? new Date();
  const row = await missionRow(db, req.missionId, now);
  if (!row) return { ai: false, lines: [] };
  const c = await buildContext(db, now);
  const event = await eventText(db, req, row, c, now);
  if (!event) return { ai: false, lines: [] };

  const answer = await ask<string>(
    db,
    'comment',
    {
      system: `${persona()}\n\nYou are commenting on your own during a mission. Maximum 2 short sentences, under 30 words in total. Check your German, commas included. Answer as JSON {"line": "..."}.`,
      user: `${contextText(c)}\n\nWhat just happened:\n${event}`,
    },
    { type: Type.OBJECT, properties: { line: { type: Type.STRING } }, required: ['line'] },
    (res) => {
      const line = json<{ line: string }>(res).line;
      return typeof line === 'string' && line.trim() ? tidyComment(line) : null;
    },
    deps
  );
  // No answer: the card keeps its normal static line. Only the cap notice is worth saying.
  if (!answer.ok) return { ai: false, lines: [], notice: await claimNotice(db, answer.reason, now) };
  const step = row.steps_json[req.stepIndex];
  // A hesitation nudge that blurts out the meaning is dropped: better silent than spoiled.
  if (req.trigger === 'hesitation' && (step.kind === 'review' || step.kind === 'new')) {
    const typedCard = step.kind === 'review' && step.mode === 'produce';
    const spoils = typedCard
      ? answer.value.toLowerCase().includes(step.word.german.toLowerCase())
      : givesAway(answer.value, step.word.english);
    if (spoils) return { ai: false, lines: [] };
  }
  return { ai: true, lines: [{ lang: 'en', text: answer.value }], model: answer.model };
}

/* ---------- 2. Chat: ask + explain ---------- */

const CHIP_TEXT: Record<Exclude<QuickChip, 'slower'>, string> = {
  hindi: 'Explain your last message in Hindi (Devanagari). Keep the German words themselves in German.',
  english: 'Say your last message again in plain, simple English.',
  example: 'Give one or two short German example sentences about what we are talking about, each followed by its English meaning.',
};

function transcript(history: ChatTurn[] = []): string {
  return history
    .slice(-MAX_INPUT.history)
    .map((t) => `${t.role === 'dev' ? 'Dev' : 'Friday'}: ${t.text.replace(/\s+/g, ' ').slice(0, MAX_INPUT.historyTurn)}`)
    .join('\n');
}

const LINES_RULE =
  'Answer as JSON {"lines": [{"lang": "de" | "en" | "hi", "text": "..."}]}. Plain text. Hindi is ONLY written in Devanagari script: never Hindi in Latin letters (no "Hinglish"). Every full German sentence or example gets its own "de" line, so it can be read aloud. A single German word inside an English or Hindi sentence stays inside that sentence: never split a sentence over several lines. Keep it to at most 6 short lines, no markdown.';

export interface ChatRequest {
  mode: ChatMode;
  history?: ChatTurn[];
  message?: string;
  chip?: QuickChip;
  missionId?: number;
  stepIndex?: number;
  /** Explain one grammar answer ("Why?"). */
  answerId?: number;
  sceneId?: string;
}

export async function chat(db: DbClient, req: ChatRequest, deps: BrainDeps = {}): Promise<FridayReply> {
  const now = deps.now ?? new Date();
  const mode = req.mode === 'explain' ? 'explain' : req.mode === 'roleplay' ? 'roleplay' : 'chat';
  const c = await buildContext(db, now);
  const card =
    mode !== 'explain' ? null : req.answerId ? await answerCard(db, req.answerId) : await cardFor(db, req.missionId, req.stepIndex);
  const scene = mode === 'roleplay' ? scenes().find((s) => s.id === req.sceneId) : undefined;
  const chip = req.chip && req.chip !== 'slower' ? CHIP_TEXT[req.chip] : null;
  const said = chip ?? req.message?.trim().slice(0, MAX_INPUT.message) ?? '';
  const task =
    mode === 'explain'
      ? card?.answerId
        ? `Dev tapped "Why?" on a grammar answer. ${card.detail}\nExplain in simple English why the correct answer is right, point at exactly what differs in his answer, and give one more short example. Use only the rule that matters here.`
        : `Dev wants this card explained. ${card ? card.detail : 'There is no card open: say so and ask which word or rule he means.'}\nExplain simply: meaning, how it is used, one thing to watch out for, one example.`
      : mode === 'roleplay'
        ? `You are pausing a roleplay (${scene?.title ?? 'a scene'}) to help him, as yourself.`
        : 'Dev is asking you something about German, or just chatting. Answer him.';
  const user = [
    contextText(c),
    task,
    req.history?.length ? `Conversation so far:\n${transcript(req.history)}` : '',
    said ? `Dev now says: ${said}` : '',
  ].filter(Boolean).join('\n\n');

  const answer = await ask<Line[]>(
    db,
    mode,
    { system: `${persona()}\n\n${LINES_RULE}`, user },
    { type: Type.OBJECT, properties: { lines: LINES_SCHEMA }, required: ['lines'] },
    (res) => {
      const lines = cleanLines(json<{ lines: Line[] }>(res).lines);
      return lines.length ? lines : null;
    },
    deps
  );
  if (!answer.ok) {
    // Offline explanations can still show the card itself.
    const extra: Line[] = mode === 'explain' && card ? [{ lang: 'en', text: card.detail }] : [];
    return offline(db, mode, answer.reason, deps, extra);
  }
  return { ai: true, lines: answer.value, model: answer.model };
}

/* ---------- 3. Roleplay ---------- */

export const RIGHT_SCHEMA: Schema = {
  type: Type.ARRAY,
  items: { type: Type.STRING, enum: FIX_TYPES.filter((t) => t !== 'word choice') },
};
export const RIGHT_RULE = `In "right", list the kinds of grammar (same names as "type") that this message clearly tested AND he got right, e.g. a correct dative after "mit" = "case". Be strict: only what is really in the message, never a kind you also corrected. Often the list is empty.`;

export const FIXES_SCHEMA: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      wrong: { type: Type.STRING },
      right: { type: Type.STRING },
      sentence: { type: Type.STRING },
      english: { type: Type.STRING },
      reason: { type: Type.STRING },
      type: { type: Type.STRING, enum: ['article', 'case', 'verb', 'word order', 'preposition', 'adjective', 'plural', 'spelling', 'word choice'] },
      word: { type: Type.STRING },
    },
    // All required: a skipped "english" would leave the review card without a question.
    required: ['wrong', 'right', 'sentence', 'english', 'reason', 'type', 'word'],
  },
};

export const FIX_RULES = `For each real mistake add one fix:
- wrong: the exact words Dev wrote (copy them letter for letter), as short as possible
- right: the corrected version of exactly those words
- sentence: his whole sentence, fully corrected
- english: the English meaning of that sentence
- reason: ONE short line in simple English
- type: article, case, verb, word order, preposition, adjective, plural, spelling or word choice
- word: only if the mistake is about one noun's article, plural or spelling: its dictionary form with article (e.g. "die Tasche"), else ""
Only real mistakes. Swiss spelling with "ss" instead of "ß" is correct. Do not correct style, names or English words he used on purpose, and never invent a mistake. No mistakes = empty list.`;

export async function roleplay(db: DbClient, req: ChatRequest, deps: BrainDeps = {}): Promise<FridayReply> {
  if (req.chip) return chat(db, { ...req, mode: 'roleplay' }, deps);
  const now = deps.now ?? new Date();
  const scene = scenes().find((s) => s.id === req.sceneId);
  const message = req.message?.trim().slice(0, MAX_INPUT.message) ?? '';
  if (!scene || !message) return { ai: false, lines: [{ lang: 'en', text: 'Pick a scene and say something in German.' }] };
  const c = await buildContext(db, now);

  const answer = await ask<{ de: string; en: string; fixes: unknown; right: unknown }>(
    db,
    'roleplay',
    {
      system: `${persona()}

You are now playing a role: ${scene.role} Address him with "${scene.register}".
Stay in the role. Reply in German only, 1 or 2 short sentences at level ${c.level}, and keep the scene moving with a question when it fits.
Then, separately, check Dev's last message for mistakes.
${FIX_RULES}
${RIGHT_RULE}
Answer as JSON {"de": "your reply in role", "en": "its English meaning", "fixes": [...], "right": [...]}.`,
      user: `${contextText(c)}\n\nScene: ${scene.setting}\nYou opened with: ${scene.opening.de}\n${transcript(req.history)}\nDev now says: ${message}`,
    },
    {
      type: Type.OBJECT,
      properties: { de: { type: Type.STRING }, en: { type: Type.STRING }, fixes: FIXES_SCHEMA, right: RIGHT_SCHEMA },
      required: ['de', 'en', 'fixes', 'right'],
    },
    (res) => {
      const r = json<{ de: string; en: string; fixes: unknown; right: unknown }>(res);
      return r.de?.trim() ? { de: r.de.trim(), en: r.en?.trim() ?? '', fixes: r.fixes, right: r.right } : null;
    },
    deps
  );
  if (!answer.ok) return offline(db, 'roleplay', answer.reason, deps);
  const fixes = await saveFixes(db, answer.value.fixes, message, now, answer.value.right);
  const lines: Line[] = [{ lang: 'de', text: answer.value.de }];
  if (answer.value.en) lines.push({ lang: 'en', text: answer.value.en });
  return { ai: true, lines, fixes, model: answer.model };
}

/* ---------- 4. Write check ---------- */

export async function writeCheck(db: DbClient, req: { message?: string }, deps: BrainDeps = {}): Promise<FridayReply> {
  const now = deps.now ?? new Date();
  const message = req.message?.trim().slice(0, MAX_INPUT.writing) ?? '';
  if (!message) return { ai: false, lines: [{ lang: 'en', text: 'Write one or two German sentences first.' }] };
  const c = await buildContext(db, now);

  const answer = await ask<{ corrected: string; note: string; fixes: unknown; right: unknown }>(
    db,
    'write-check',
    {
      system: `${persona()}

Dev wrote some German and wants it checked.
Give the corrected text: change only what is wrong, keep his meaning, words and level.
${FIX_RULES}
Then one short note in your voice (what is solid, or the one pattern to watch).
${RIGHT_RULE}
Answer as JSON {"corrected": "...", "fixes": [...], "note": "...", "right": [...]}.`,
      user: `${contextText(c)}\n\nDev's text:\n${message}`,
    },
    {
      type: Type.OBJECT,
      properties: { corrected: { type: Type.STRING }, fixes: FIXES_SCHEMA, note: { type: Type.STRING }, right: RIGHT_SCHEMA },
      required: ['corrected', 'fixes', 'note', 'right'],
    },
    (res) => {
      const r = json<{ corrected: string; note: string; fixes: unknown; right: unknown }>(res);
      return r.corrected?.trim()
        ? { corrected: r.corrected.trim(), note: r.note?.trim() ?? '', fixes: r.fixes, right: r.right }
        : null;
    },
    deps
  );
  if (!answer.ok) return offline(db, 'write-check', answer.reason, deps);
  const fixes = await saveFixes(db, answer.value.fixes, message, now, answer.value.right);
  return {
    ai: true,
    corrected: answer.value.corrected,
    lines: answer.value.note ? [{ lang: 'en', text: answer.value.note }] : [],
    fixes,
    model: answer.model,
  };
}

/* ---------- 5. Memory ---------- */

/** After a chat: pick a few durable facts from what DEV said. Returns the ones saved. */
export async function remember(db: DbClient, devMessages: string[], deps: BrainDeps = {}): Promise<string[]> {
  const said = devMessages
    .filter((m) => typeof m === 'string' && m.trim())
    .slice(-12)
    .map((m) => `- ${m.replace(/\s+/g, ' ').trim().slice(0, MAX_INPUT.historyTurn)}`)
    .join('\n');
  if (said.length < 20) return [];
  const known = (await listFacts(db)).map((f) => f.fact);

  const answer = await ask<unknown[]>(
    db,
    'memory',
    {
      system: `You maintain a German teacher's notes about her student Dev.
From the messages Dev typed, list at most ${MAX_NEW_PER_CHAT} NEW durable facts that Dev said about HIMSELF: studies, work, interests, plans, daily life, or what he finds hard in German.
Only things he clearly stated. Not questions, not practice sentences about invented people, not passing moods.
NEVER include passwords, money or prices, health, religion, politics, relationships, documents, addresses or contact details.
Write each as a short English sentence under 100 characters, without his name. Nothing new = empty list.
Answer as JSON {"facts": ["..."]}.`,
      user: `Already known:\n${known.map((f) => `- ${f}`).join('\n') || '- nothing'}\n\nDev's messages:\n${said}`,
    },
    { type: Type.OBJECT, properties: { facts: { type: Type.ARRAY, items: { type: Type.STRING } } }, required: ['facts'] },
    (res) => {
      const f = json<{ facts: unknown[] }>(res).facts;
      return Array.isArray(f) ? f : null;
    },
    deps,
    // A small job: the light model is enough.
    [fallbackModel(), primaryModel()]
  );
  return answer.ok ? addFacts(db, answer.value) : [];
}
