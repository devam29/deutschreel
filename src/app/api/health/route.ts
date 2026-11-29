import { NextResponse } from 'next/server';
import { ensureDbReady, getDbMode } from '@/db/client';
import { hasGeminiKey } from '@/lib/gemini';
import { requireLogin } from '@/lib/auth/guard';

export async function GET(req: Request) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const db = await ensureDbReady();
    const [unitsRes, itemsRes, grammarRes] = await Promise.all([
      db.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM curriculum_units'),
      db.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM lexicon_items'),
      db.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM grammar_patterns'),
    ]);

    return NextResponse.json({
      ok: true,
      dbMode: getDbMode(),
      hasGeminiKey: hasGeminiKey(),
      counts: {
        units: Number(unitsRes.rows[0]?.cnt ?? 0),
        lexiconItems: Number(itemsRes.rows[0]?.cnt ?? 0),
        grammarPatterns: Number(grammarRes.rows[0]?.cnt ?? 0),
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Database health check failed',
      },
      { status: 500 }
    );
  }
}
