import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { applyReview } from '@/lib/review';
import { recordMistake, recordRight } from '@/lib/mistakes';
import { requireLogin } from '@/lib/auth/guard';

export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json()) as {
      itemId?: number;
      quality?: number;
      action?: 'mastered' | 'fast_tracked' | 'again' | 'learning' | 'toggle_save';
      durationSec?: number;
    };

    const itemId = Number(body.itemId);
    if (!itemId || Number.isNaN(itemId)) {
      return NextResponse.json({ error: 'Valid itemId is required' }, { status: 400 });
    }

    const db = await ensureDbReady();

    if (body.action === 'toggle_save') {
      await db.query(
        `INSERT INTO user_memory_state (item_id, status) VALUES ($1, 'unseen') ON CONFLICT (item_id) DO NOTHING`,
        [itemId]
      );
      const cur = await db.query<{ is_saved: boolean }>(
        `SELECT is_saved FROM user_memory_state WHERE item_id = $1`,
        [itemId]
      );
      const nextSaved = !cur.rows[0]?.is_saved;
      await db.query(
        `UPDATE user_memory_state SET is_saved = $1, updated_at = NOW() WHERE item_id = $2`,
        [nextSaved, itemId]
      );
      return NextResponse.json({ ok: true, itemId, isSaved: nextSaved });
    }

    const result = await applyReview(db, itemId, {
      quality: body.quality,
      action: body.action,
      durationSec: body.durationSec,
    });

    if (body.action === 'again' || (typeof body.quality === 'number' && body.quality < 3)) {
      const word = await db.query<{ german_text: string }>(
        `SELECT german_text FROM lexicon_items WHERE id = $1`,
        [itemId]
      );
      await recordMistake(db, { itemId, type: 'vocab', label: word.rows[0]?.german_text ?? '' });
    } else if (body.action === 'mastered' || body.action === 'fast_tracked') {
      await recordRight(db, { type: 'vocab', itemId });
    }

    return NextResponse.json({ ok: true, itemId, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update memory state' },
      { status: 500 }
    );
  }
}
