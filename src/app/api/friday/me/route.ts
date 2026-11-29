import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { usageSummary } from '@/lib/ai/meter';
import { listFacts } from '@/lib/friday/memory';
import { QUIET_MODES, type QuietMode } from '@/lib/friday/types';
import { hasGeminiKey } from '@/lib/gemini';
import { requireLogin } from '@/lib/auth/guard';

// Everything the Me tab shows about Friday: budget, quiet mode, memory.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const db = await ensureDbReady();
    const quiet = await db.query<{ friday_quiet: string }>(`SELECT friday_quiet FROM user_stats WHERE id = 1`);
    return NextResponse.json({
      budget: await usageSummary(db),
      quiet: quiet.rows[0]?.friday_quiet ?? 'normal',
      facts: await listFacts(db),
      hasKey: hasGeminiKey(),
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not load Friday' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => null)) as { quiet?: QuietMode } | null;
    if (!body?.quiet || !QUIET_MODES.includes(body.quiet)) {
      return NextResponse.json({ error: 'quiet must be normal, fewer or off' }, { status: 400 });
    }
    const db = await ensureDbReady();
    await db.query(`UPDATE user_stats SET friday_quiet = $1, updated_at = NOW() WHERE id = 1`, [body.quiet]);
    return NextResponse.json({ quiet: body.quiet });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not save' }, { status: 500 });
  }
}
