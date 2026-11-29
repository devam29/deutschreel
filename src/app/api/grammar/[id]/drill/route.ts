import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { requireLogin } from '@/lib/auth/guard';
import { practiceDrill } from '@/lib/grammar/view';

// The next practice drill of a topic, without its answer. ?seen=id,id = already shown in this run.
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const seen = (req.nextUrl.searchParams.get('seen') ?? '').split(',').filter(Boolean).slice(-100);
    const drill = await practiceDrill(await ensureDbReady(), (await ctx.params).id, seen);
    return drill ? NextResponse.json({ drill }) : NextResponse.json({ error: 'No such topic' }, { status: 404 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not load a drill' }, { status: 500 });
  }
}
