import { NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { requireLogin } from '@/lib/auth/guard';
import { grammarOverview } from '@/lib/grammar/view';

// All grammar topics with Dev's mastery (Practice → Grammar, and Path).
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    return NextResponse.json(await grammarOverview(await ensureDbReady()));
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Could not load grammar' }, { status: 500 });
  }
}
