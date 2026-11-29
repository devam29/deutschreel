import type { DbClient } from '@/db/client';
import type { Transport } from '@/lib/ai/gateway';
import { recordMistake, recordRight } from '@/lib/mistakes';
import { learningDate } from '@/lib/zurich-date';
import { checkAnswer } from './check';
import { grammar } from './content';
import { judgeTranslation } from './judge';
import { addDays, applyAnswer, DONE_MASTERY, emptyState, START_ASSUMED, START_RUSTY, type DrillHistory, type TopicState } from './srs';
import { GRAMMAR_LEVELS, type Drill, type DrillFeedback, type DrillResponse, type GrammarLevel, type Topic } from './types';

/* The database side of the grammar track. Rules live in srs.ts, content in content.ts. */

interface StateRow {
  topic_id: string;
  mastery: number;
  taught_on: string | null;
  assumed: boolean;
  rusty: boolean;
  due_on: string | null;
  answers: number;
  correct: number;
}

const fromRow = (r: StateRow): TopicState => ({
  topicId: r.topic_id,
  mastery: Number(r.mastery),
  taughtOn: r.taught_on,
  assumed: r.assumed,
  rusty: r.rusty,
  dueOn: r.due_on,
  answers: Number(r.answers),
  correct: Number(r.correct),
});

export async function loadStates(db: DbClient): Promise<Map<string, TopicState>> {
  const r = await db.query<StateRow>(`SELECT * FROM grammar_topics_state`);
  return new Map(r.rows.map((x) => [x.topic_id, fromRow(x)]));
}

export async function saveState(db: DbClient, s: TopicState): Promise<void> {
  await db.query(
    `INSERT INTO grammar_topics_state (topic_id, mastery, taught_on, assumed, rusty, due_on, answers, correct)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (topic_id) DO UPDATE SET mastery = EXCLUDED.mastery, taught_on = EXCLUDED.taught_on,
       assumed = EXCLUDED.assumed, rusty = EXCLUDED.rusty, due_on = EXCLUDED.due_on,
       answers = EXCLUDED.answers, correct = EXCLUDED.correct, updated_at = NOW()`,
    [s.topicId, s.mastery, s.taughtOn, s.assumed, s.rusty, s.dueOn, s.answers, s.correct]
  );
}

export async function userLevel(db: DbClient): Promise<GrammarLevel> {
  const r = await db.query<{ current_active_level: string }>(`SELECT current_active_level FROM user_stats WHERE id = 1`);
  const level = r.rows[0]?.current_active_level as GrammarLevel;
  return GRAMMAR_LEVELS.includes(level) ? level : 'A1.1';
}

/** Which drills Dev has answered, and which in the last 3 days. */
export async function drillHistory(db: DbClient, now: Date = new Date()): Promise<DrillHistory> {
  const since = new Date(now.getTime() - 3 * 86_400_000).toISOString();
  const r = await db.query<{ drill_id: string; n: number; recent: boolean }>(
    `SELECT drill_id, COUNT(*)::int AS n, BOOL_OR(at >= $1::timestamptz) AS recent FROM grammar_answers GROUP BY drill_id`,
    [since]
  );
  return {
    seen: new Map(r.rows.map((x) => [x.drill_id, Number(x.n)])),
    recent: new Set(r.rows.filter((x) => x.recent).map((x) => x.drill_id)),
  };
}

/** Content ids of the words Dev is learning or has learned (drills with them are preferred). */
export async function studiedWords(db: DbClient): Promise<Set<string>> {
  const r = await db.query<{ content_id: string }>(
    `SELECT l.content_id FROM user_memory_state m JOIN lexicon_items l ON l.id = m.item_id
     WHERE m.status <> 'unseen' AND l.content_id IS NOT NULL`
  );
  return new Set(r.rows.map((x) => x.content_id));
}

/** Today's lesson card has been read. */
export async function markTaught(db: DbClient, topicId: string, now: Date = new Date()): Promise<void> {
  const today = learningDate(now);
  const s = (await loadStates(db)).get(topicId) ?? emptyState(topicId);
  await saveState(db, { ...s, taughtOn: s.taughtOn ?? today, dueOn: s.dueOn ?? addDays(today, 1) });
}

export interface NewAnswer {
  topicId: string;
  drillId: string;
  difficulty: number;
  /** null = could not be judged: kept in the history, changes nothing. */
  correct: boolean | null;
  typed: string;
  source: 'mission' | 'practice' | 'history';
}

async function writeAnswer(tx: DbClient, a: NewAnswer, now: Date): Promise<{ answerId: number; mastery: number }> {
  const today = learningDate(now);
  const earlier = await tx.query<{ at: string | Date }>(
    `SELECT at FROM grammar_answers WHERE topic_id = $1 AND correct = FALSE AND at >= $2`,
    [a.topicId, new Date(now.getTime() - 2 * 86_400_000).toISOString()]
  );
  const wrongToday = earlier.rows.some((r) => learningDate(new Date(r.at)) === today);
  const inserted = await tx.query<{ id: number }>(
    `INSERT INTO grammar_answers (topic_id, drill_id, correct, typed, source, at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [a.topicId, a.drillId, a.correct, a.typed.slice(0, 400), a.source, now.toISOString()]
  );
  const state = (await loadStates(tx)).get(a.topicId) ?? emptyState(a.topicId);
  const next = a.correct === null ? state : applyAnswer(state, a.correct, a.difficulty, today, wrongToday);
  if (a.correct !== null) await saveState(tx, next);
  return { answerId: Number(inserted.rows[0].id), mastery: next.mastery };
}

export const recordAnswer = (db: DbClient, a: NewAnswer, now: Date = new Date()) =>
  db.transaction((tx) => writeAnswer(tx, a, now));

/** What Dev typed or picked, as text. */
export const typedText = (drill: Drill, response: DrillResponse) =>
  drill.type === 'mc' ? (drill.options?.[response.choice ?? -1] ?? '') : (response.text ?? '').trim();

/** Checks one answer (asking Friday if needed), remembers it, and updates the topic. */
export async function gradeDrill(
  db: DbClient,
  drill: Drill,
  topic: Topic,
  response: DrillResponse,
  source: 'mission' | 'practice',
  now: Date = new Date(),
  transport?: Transport
): Promise<{ feedback: DrillFeedback; mastery: number }> {
  const check = checkAnswer(drill, response);
  const typed = typedText(drill, response);
  let correct: boolean | null = check.correct;
  let note = check.note;
  let judgedBy: DrillFeedback['judgedBy'];
  if (check.needsJudge) {
    const verdict = await judgeTranslation(db, drill, topic, typed, now, transport);
    if (verdict) {
      correct = verdict.correct;
      note = verdict.note || (verdict.correct ? '' : check.note);
      judgedBy = 'friday';
    } else {
      correct = null;
      judgedBy = 'unjudged';
      note = "Friday couldn't check this one. Compare it with the answer; it doesn't count either way.";
    }
  }
  const saved = await recordAnswer(
    db,
    { topicId: topic.id, drillId: drill.id, difficulty: drill.difficulty, correct, typed, source },
    now
  );
  if (correct === false) await recordMistake(db, { topicId: topic.id, type: topic.type, label: topic.title }, now);
  else if (correct === true) await recordRight(db, { type: topic.type }, now);
  return {
    feedback: {
      correct: correct === true,
      note,
      expected: check.expected,
      explanation: drill.explanation,
      answerId: saved.answerId,
      ...(judgedBy ? { judgedBy } : {}),
    },
    mastery: saved.mastery,
  };
}

/** The topic id of today for an id that may come from the old Grammar Lab. */
export function currentTopicId(id: string, topics: Topic[] = grammar().topics): string {
  return topics.find((t) => t.id === id)?.id ?? topics.find((t) => t.oldIds.includes(id))?.id ?? id;
}

/**
 * Puts a level and its weak spots onto the grammar path:
 *   topics below the level    taken as known (reviewed over the next ten days)
 *   rusty topics              weak, due today, taught first
 * Real progress is never overwritten upwards.
 */
export async function applyLevelToGrammar(db: DbClient, level: GrammarLevel, rustyIds: string[], now: Date = new Date()): Promise<{ rusty: number; assumed: number }> {
  const today = learningDate(now);
  const states = await loadStates(db);
  const rank = (l: GrammarLevel) => GRAMMAR_LEVELS.indexOf(l);
  let rusty = 0;
  let assumed = 0;
  for (const t of grammar().topics) {
    const s = states.get(t.id);
    if (rustyIds.includes(t.id)) {
      rusty += 1;
      if (!s || (s.assumed && s.answers === 0)) {
        // never really practised here: give it a proper lesson
        await saveState(db, { ...emptyState(t.id), mastery: START_RUSTY, rusty: true, dueOn: today });
      } else {
        await saveState(db, { ...s, mastery: Math.min(s.mastery, DONE_MASTERY + 10), rusty: true, dueOn: today });
      }
    } else if (!s && rank(t.level) < rank(level)) {
      await saveState(db, { ...emptyState(t.id), mastery: START_ASSUMED, assumed: true, dueOn: addDays(today, 1 + (assumed % 10)) });
      assumed += 1;
    }
  }
  return { rusty, assumed };
}
