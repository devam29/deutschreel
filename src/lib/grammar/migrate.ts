import type { DbClient } from '@/db/client';
import { PLACEMENT_GRAMMAR } from '@/data/placement-grammar';
import { grammar } from './content';
import { applyLevelToGrammar, recordAnswer, userLevel } from './store';

/*
 * ONE TIME ONLY (step 7): moves everything from the old Grammar Lab onto the new
 * topics. Nothing is thrown away:
 *   mistakes          renamed to the new topic id (merged if both exist)
 *   level check       topics below the level count as known, the weak ones are taught first
 *   mission drills    replayed as answers, so mastery starts from what really happened
 */

/** Asked for in step 7: start with these, whenever there is a level check to go on. */
const ALWAYS_RUSTY = ['dativ', 'adjectives-definite'];
export const MIGRATION_KEY = 'grammar_migrated_v1';

export interface MigrationReport {
  mistakesMoved: number;
  rusty: string[];
  assumed: number;
  answersReplayed: number;
}

interface OldMistake {
  id: number;
  topic_id: string;
  mistake_type: string;
}

interface OldStep {
  kind: string;
  topicId?: string;
  drill?: { id: string };
}

export async function migrateGrammar(db: DbClient, now: Date = new Date()): Promise<MigrationReport | null> {
  return db.transaction(async (tx) => {
    const claim = await tx.query(
      `INSERT INTO friday_state (key, value) VALUES ($1, '1') ON CONFLICT (key) DO NOTHING RETURNING key`,
      [MIGRATION_KEY]
    );
    if (claim.rows.length === 0) return null;

    const topics = grammar().topics;
    const newId = new Map(topics.flatMap((t) => t.oldIds.map((old) => [old, t.id] as const)));
    const title = new Map(topics.map((t) => [t.id, t.title]));

    // 1) Mistakes
    const old = await tx.query<OldMistake>(
      `SELECT id, topic_id, mistake_type FROM mistakes WHERE topic_id = ANY($1::text[])`,
      [[...newId.keys()]]
    );
    for (const m of old.rows) {
      const id = newId.get(m.topic_id)!;
      await tx.query(
        `INSERT INTO mistakes (mistake_key, item_id, topic_id, mistake_type, label, count, first_seen, last_seen)
         SELECT $1, item_id, $2, mistake_type, $3, count, first_seen, last_seen FROM mistakes WHERE id = $4
         ON CONFLICT (mistake_key) DO UPDATE SET count = mistakes.count + EXCLUDED.count,
           first_seen = LEAST(mistakes.first_seen, EXCLUDED.first_seen),
           last_seen = GREATEST(mistakes.last_seen, EXCLUDED.last_seen)`,
        [`topic:${id}:${m.mistake_type}`, id, title.get(id), m.id]
      );
      await tx.query(`DELETE FROM mistakes WHERE id = $1`, [m.id]);
    }

    // 2) Level check and earlier mistakes decide where to start
    const stats = await tx.query<{ placement_result_json: { weakTopics?: string[] } | null }>(
      `SELECT placement_result_json FROM user_stats WHERE id = 1`
    );
    const placement = stats.rows[0]?.placement_result_json;
    const weak = (placement?.weakTopics ?? []).flatMap((label) =>
      PLACEMENT_GRAMMAR.filter((q) => q.label === label).map((q) => newId.get(q.topicId) ?? q.topicId)
    );
    const rusty = [
      ...new Set([...weak, ...old.rows.map((m) => newId.get(m.topic_id)!), ...(placement ? ALWAYS_RUSTY : [])]),
    ];
    const seeded = await applyLevelToGrammar(tx, await userLevel(tx), rusty, now);

    // 3) Grammar answers from past missions
    const missions = await tx.query<{ mission_date: string; steps_json: OldStep[]; results_json: ({ correct: boolean | null } | null)[] }>(
      `SELECT mission_date, steps_json, results_json FROM missions ORDER BY mission_date`
    );
    let answersReplayed = 0;
    for (const m of missions.rows) {
      for (const [i, step] of (m.steps_json ?? []).entries()) {
        const correct = m.results_json?.[i]?.correct;
        if (step.kind !== 'grammar-drill' || typeof correct !== 'boolean') continue;
        const topicId = newId.get(step.topicId ?? '');
        if (!topicId) continue;
        await recordAnswer(
          tx,
          { topicId, drillId: step.drill?.id ?? 'old', difficulty: 1, correct, typed: '', source: 'history' },
          new Date(`${m.mission_date}T12:00:00Z`)
        );
        answersReplayed += 1;
      }
    }
    return { mistakesMoved: old.rows.length, rusty, assumed: seeded.assumed, answersReplayed };
  });
}
