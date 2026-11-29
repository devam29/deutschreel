import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { usageSummary } from '@/lib/ai/meter';
import { answerCard, cardFor, chat, comment, roleplay, scenes, writeCheck, type ChatRequest } from '@/lib/friday/brain';
import type { ChatTurn, QuickChip, Trigger } from '@/lib/friday/types';
import { hasGeminiKey } from '@/lib/gemini';
import { requireLogin } from '@/lib/auth/guard';

/*
 * Friday's single door (server only: the Gemini key never reaches the browser).
 *   GET  ?mission=&step=   what the chat screen needs to open (or ?answer= for a grammar "Why?")
 *   POST { mode: 'comment' | 'chat' | 'explain' | 'roleplay' | 'write-check', … }
 */

const TRIGGERS: Trigger[] = ['same-mistake', 'five-streak', 'hesitation', 'life-word', 'after-break', 'late-night', 'mission-complete'];
const CHIPS: QuickChip[] = ['slower', 'hindi', 'english', 'example'];

const wholeNumber = (v: unknown): number | undefined => {
  const n = typeof v === 'string' && v.trim() ? Number(v) : v;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : undefined;
};

/** A slow answer plus the fallback model can take well over a minute. */
export const maxDuration = 120;

export async function GET(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const db = await ensureDbReady();
    const q = req.nextUrl.searchParams;
    const stats = await db.query<{ current_active_level: string }>(`SELECT current_active_level FROM user_stats WHERE id = 1`);
    const answerId = wholeNumber(q.get('answer'));
    return NextResponse.json({
      level: stats.rows[0]?.current_active_level ?? 'A1.1',
      scenes: scenes(),
      card: answerId ? await answerCard(db, answerId) : await cardFor(db, wholeNumber(q.get('mission')), wholeNumber(q.get('step'))),
      hasKey: hasGeminiKey(),
      capped: (await usageSummary(db)).capped,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Friday is not available' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const mode = body?.mode;
    if (!body || typeof mode !== 'string') return NextResponse.json({ error: 'mode is required' }, { status: 400 });
    const db = await ensureDbReady();

    if (mode === 'comment') {
      const trigger = body.trigger as Trigger;
      const missionId = wholeNumber(body.missionId);
      const stepIndex = wholeNumber(body.stepIndex);
      if (!TRIGGERS.includes(trigger) || missionId === undefined || stepIndex === undefined) {
        return NextResponse.json({ error: 'trigger, missionId and stepIndex are required' }, { status: 400 });
      }
      const quiet = await db.query<{ friday_quiet: string }>(`SELECT friday_quiet FROM user_stats WHERE id = 1`);
      // Quiet mode "off" is also enforced here, so no call can be spent by mistake.
      if (quiet.rows[0]?.friday_quiet === 'off') return NextResponse.json({ ai: false, lines: [] });
      return NextResponse.json(await comment(db, { trigger, missionId, stepIndex }));
    }

    const history = (Array.isArray(body.history) ? body.history : [])
      .filter((t): t is ChatTurn => Boolean(t) && (t.role === 'dev' || t.role === 'friday') && typeof t.text === 'string');
    const request: ChatRequest = {
      mode: mode as ChatRequest['mode'],
      history,
      message: typeof body.message === 'string' ? body.message : undefined,
      chip: CHIPS.includes(body.chip as QuickChip) ? (body.chip as QuickChip) : undefined,
      missionId: wholeNumber(body.missionId),
      stepIndex: wholeNumber(body.stepIndex),
      answerId: wholeNumber(body.answerId),
      sceneId: typeof body.sceneId === 'string' ? body.sceneId : undefined,
    };
    if (mode === 'write-check') return NextResponse.json(await writeCheck(db, request));
    if (mode === 'roleplay') return NextResponse.json(await roleplay(db, request));
    if (mode === 'chat' || mode === 'explain') {
      if (mode === 'chat' && !request.chip && !request.message?.trim()) {
        return NextResponse.json({ error: 'message is required' }, { status: 400 });
      }
      return NextResponse.json(await chat(db, request));
    }
    return NextResponse.json({ error: 'unknown mode' }, { status: 400 });
  } catch (err) {
    // Friday must never break the app.
    console.error('[friday]', err);
    return NextResponse.json({ ai: false, lines: [{ lang: 'en', text: 'Something went wrong on my side. Try again in a moment.' }] });
  }
}
