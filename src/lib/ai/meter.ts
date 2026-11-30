import type { DbClient } from '@/db/client';
import { learningDate } from '@/lib/zurich-date';

/*
 * The AI budget. Every Gemini call is one row in `ai_calls`:
 *   1. reserveCall  inserts a 'pending' row, but only if no cap is reached
 *   2. finishCall   fills in the real tokens and cost
 * "Day" and "month" follow the app's learning day (Zurich, a day ends at 03:00).
 */

export type AiMode =
  | 'comment'
  | 'chat'
  | 'explain'
  | 'roleplay'
  | 'write-check'
  | 'memory'
  // older Practice features
  | 'speak'
  | 'journal'
  | 'story'
  | 'pdf-import'
  // grammar: the content review script, and judging a typed translation
  | 'grammar-review'
  | 'grammar-judge'
  // words: checking Dev's own sentence, and a memory hook for a hard word
  | 'sentence'
  | 'hook'
  | 'voice';

export type CapReason = 'monthly-cap' | 'daily-cap' | 'voice-cap';

function numberFromEnv(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export const monthlyBudgetUsd = () => numberFromEnv('FRIDAY_MONTHLY_BUDGET_USD', 8);
export const dailyCallCap = () => numberFromEnv('FRIDAY_DAILY_CALL_CAP', 150);
/** The studio voice (Gemini speech) gets its own smaller limit so it can't use up Friday's calls. */
export const voiceDailyCap = () => numberFromEnv('FRIDAY_VOICE_DAILY_CAP', 40);

export async function reserveCall(
  db: DbClient,
  call: { mode: AiMode; model: string; estimateUsd: number },
  now: Date = new Date()
): Promise<{ id: number } | { capped: CapReason }> {
  const day = learningDate(now);
  const month = `${day.slice(0, 7)}-%`;
  // Check and insert behind one lock, so parallel requests can't all slip past a cap
  // (online, requests really do run side by side).
  const r = await db.transaction(async (tx) => {
    await tx.query(`SELECT pg_advisory_xact_lock(7002)`);
    return tx.query<{ id: number }>(
    `INSERT INTO ai_calls (day, mode, model, status, cost_usd)
     SELECT $1::text, $2::text, $3::text, 'pending', $4::float8
     WHERE (SELECT COUNT(*) FROM ai_calls WHERE day = $1::text) < $5::int
       AND (SELECT COALESCE(SUM(cost_usd), 0) FROM ai_calls WHERE day LIKE $6::text) + $4::float8 <= $7::float8
       AND ($2::text <> 'voice' OR (SELECT COUNT(*) FROM ai_calls WHERE day = $1::text AND mode = 'voice') < $8::int)
     RETURNING id`,
    [day, call.mode, call.model, call.estimateUsd, dailyCallCap(), month, monthlyBudgetUsd(), voiceDailyCap()]
    );
  });
  if (r.rows[0]) return { id: Number(r.rows[0].id) };
  const u = await usageSummary(db, now);
  if (u.monthUsd + call.estimateUsd > u.budgetUsd) return { capped: 'monthly-cap' };
  if (u.callsToday >= u.dailyCap) return { capped: 'daily-cap' };
  return { capped: 'voice-cap' };
}

export type CallStatus = 'ok' | 'error' | 'timeout' | 'bad-output';

export async function finishCall(
  db: DbClient,
  id: number,
  r: {
    status: CallStatus;
    inputTokens?: number;
    /** Includes thinking tokens. */
    outputTokens?: number;
    thinkingTokens?: number;
    /** Leave out to keep the reserved estimate (a timed-out call may still be billed). */
    costUsd?: number;
    durationMs: number;
    error?: string;
  }
): Promise<void> {
  await db.query(
    `UPDATE ai_calls SET status = $2, input_tokens = $3, output_tokens = $4, thinking_tokens = $5,
       cost_usd = COALESCE($6::float8, cost_usd), duration_ms = $7, error = $8
     WHERE id = $1`,
    [
      id,
      r.status,
      r.inputTokens ?? 0,
      r.outputTokens ?? 0,
      r.thinkingTokens ?? 0,
      r.costUsd ?? null,
      Math.round(r.durationMs),
      (r.error ?? '').slice(0, 300),
    ]
  );
}

export interface UsageSummary {
  todayUsd: number;
  monthUsd: number;
  budgetUsd: number;
  leftUsd: number;
  callsToday: number;
  dailyCap: number;
  /** Set when no more AI calls are allowed right now. */
  capped: Exclude<CapReason, 'voice-cap'> | null;
}

export async function usageSummary(db: DbClient, now: Date = new Date()): Promise<UsageSummary> {
  const day = learningDate(now);
  const r = await db.query<{ today_usd: number; month_usd: number; calls_today: number }>(
    `SELECT COALESCE(SUM(cost_usd) FILTER (WHERE day = $1::text), 0)::float8 AS today_usd,
            COALESCE(SUM(cost_usd), 0)::float8 AS month_usd,
            (COUNT(*) FILTER (WHERE day = $1::text))::int AS calls_today
     FROM ai_calls WHERE day LIKE $2::text`,
    [day, `${day.slice(0, 7)}-%`]
  );
  const todayUsd = Number(r.rows[0]?.today_usd ?? 0);
  const monthUsd = Number(r.rows[0]?.month_usd ?? 0);
  const callsToday = Number(r.rows[0]?.calls_today ?? 0);
  const budgetUsd = monthlyBudgetUsd();
  const dailyCap = dailyCallCap();
  return {
    todayUsd,
    monthUsd,
    budgetUsd,
    leftUsd: Math.max(0, budgetUsd - monthUsd),
    callsToday,
    dailyCap,
    capped: monthUsd >= budgetUsd ? 'monthly-cap' : callsToday >= dailyCap ? 'daily-cap' : null,
  };
}
