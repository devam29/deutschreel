import { ThinkingLevel, type GenerateContentParameters, type GenerateContentResponse, type ThinkingConfig } from '@google/genai';
import type { DbClient } from '@/db/client';
import { getGeminiClient } from '@/lib/gemini';
import { learningDate } from '@/lib/zurich-date';
import { costUsd } from './pricing';
import { finishCall, reserveCall, type AiMode, type CapReason } from './meter';

/*
 * The ONLY place in the app that talks to Gemini (tests/ai-cost.test.ts checks this).
 * Every attempt is capped, logged with its tokens and cost, and timed out.
 * It never throws: callers get { ok: false } and show their own static fallback.
 */

export type Transport = (params: GenerateContentParameters) => Promise<GenerateContentResponse>;

export type AiFailure = 'no-key' | CapReason | 'failed';

export type AiResult<T> =
  | { ok: true; value: T; model: string; inputTokens: number; outputTokens: number; thinkingTokens: number; costUsd: number }
  | { ok: false; reason: AiFailure };

export interface AiCall<T> {
  mode: AiMode;
  /** Tried in order: if one fails (quota, error, timeout, unusable answer), the next. */
  models: string[];
  /** The request without the model; may differ per model (thinking settings). */
  request: (model: string) => Omit<GenerateContentParameters, 'model'>;
  /** Turns the response into the value; null = unusable answer. */
  parse: (res: GenerateContentResponse) => T | null;
  /** Upper bound on output tokens, used to reserve budget before the call. */
  maxOutputTokens: number;
  timeoutMs: number;
  now?: Date;
  /** Tests inject a fake here. */
  transport?: Transport;
}

/** 'off' = lowest the model allows; 'small' = a little room to reason about corrections. */
export type ThinkingNeed = 'off' | 'small';
export const SMALL_THINKING_BUDGET = 512;

export function thinkingFor(model: string, need: ThinkingNeed): ThinkingConfig | undefined {
  // Flash-Lite takes levels; budget 0 is rejected there.
  if (/flash-lite/.test(model)) return { thinkingLevel: need === 'off' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW };
  // Flash takes a token budget (gemini-3.8-flash rejects the level "minimal").
  if (/flash/.test(model) && !/tts/.test(model)) return { thinkingBudget: need === 'off' ? 0 : SMALL_THINKING_BUDGET };
  return undefined;
}

/** Rough input size for the reservation. Attached files count a flat amount, not their base64 length. */
export function estimateInputTokens(params: Omit<GenerateContentParameters, 'model'>): number {
  let attachments = 0;
  const text = JSON.stringify([params.contents, params.config?.systemInstruction, params.config?.responseSchema], (key, value) => {
    if (key === 'inlineData') {
      attachments += 1;
      return undefined;
    }
    return value as unknown;
  });
  return Math.ceil(text.length / 3) + attachments * 6000;
}

function defaultTransport(): Transport | null {
  const ai = getGeminiClient();
  return ai ? (p) => ai.models.generateContent(p) : null;
}

/** Error text for the log, with anything that looks like a key removed. */
function safeError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  const key = process.env.GEMINI_API_KEY?.trim();
  return (key ? msg.split(key).join('<key>') : msg).replace(/AIza[0-9A-Za-z_-]{10,}/g, '<key>').replace(/\s+/g, ' ');
}

class Timeout extends Error {}

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      run(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Timeout(`no answer after ${ms} ms`));
        }, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function aiCall<T>(db: DbClient, call: AiCall<T>): Promise<AiResult<T>> {
  const transport = call.transport ?? defaultTransport();
  if (!transport) return { ok: false, reason: 'no-key' };
  const now = call.now ?? new Date();
  const day = learningDate(now);

  for (const model of [...new Set(call.models)]) {
    const request = call.request(model);
    const slot = await reserveCall(
      db,
      { mode: call.mode, model, estimateUsd: costUsd(model, day, estimateInputTokens(request), call.maxOutputTokens) },
      now
    );
    if ('capped' in slot) return { ok: false, reason: slot.capped };

    const started = Date.now();
    let res: GenerateContentResponse;
    try {
      res = await withTimeout(call.timeoutMs, (signal) =>
        transport({ ...request, model, config: { ...request.config, abortSignal: signal } })
      );
    } catch (e) {
      const timedOut = e instanceof Timeout;
      await finishCall(db, slot.id, {
        status: timedOut ? 'timeout' : 'error',
        // An error answer is not billed; a timed-out call might be, so its estimate stays.
        ...(timedOut ? {} : { costUsd: 0 }),
        durationMs: Date.now() - started,
        error: safeError(e),
      });
      console.error(`[ai] ${call.mode} with ${model} failed: ${safeError(e).slice(0, 200)}`);
      continue;
    }

    const u = res.usageMetadata ?? {};
    const inputTokens = Number(u.promptTokenCount ?? 0);
    const thinkingTokens = Number(u.thoughtsTokenCount ?? 0);
    const outputTokens = Number(u.candidatesTokenCount ?? 0) + thinkingTokens;
    const cost = costUsd(model, day, inputTokens, outputTokens);
    let value: T | null = null;
    try {
      value = call.parse(res);
    } catch {
      value = null;
    }
    await finishCall(db, slot.id, {
      status: value === null ? 'bad-output' : 'ok',
      inputTokens,
      outputTokens,
      thinkingTokens,
      costUsd: cost,
      durationMs: Date.now() - started,
      error: value === null ? `unusable answer (${res.candidates?.[0]?.finishReason ?? 'no candidate'})` : '',
    });
    if (value !== null) return { ok: true, value, model, inputTokens, outputTokens, thinkingTokens, costUsd: cost };
  }
  return { ok: false, reason: 'failed' };
}
