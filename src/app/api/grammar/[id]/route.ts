import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { requireLogin } from '@/lib/auth/guard';
import { topicPage } from '@/lib/grammar/view';

// One topic: explanation, tables, examples, mastery.
export const dynamic = 'force-dynamic';

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const page = await topicPage(await ensureDbReady(), (await ctx.params).id);
    return page ? NextResponse.json(page) : NextResponse.json({ error: 'No such topic' }, { status: 404 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not load the topic' }, { status: 500 });
  }
}
