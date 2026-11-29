import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { cleanDisplayMeaning, detectGermanGender, formatFriendlySource } from '@/utils/formatting';
import { requireLogin } from '@/lib/auth/guard';

export async function GET(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const db = await ensureDbReady();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    const level = searchParams.get('level') || 'ALL';
    const gender = searchParams.get('gender') || 'ALL';
    const status = searchParams.get('status') || 'ALL';
    const limit = Math.min(80, Math.max(10, Number(searchParams.get('limit') || 40)));
    const offset = Math.max(0, Number(searchParams.get('offset') || 0));

    const whereClauses: string[] = [];
    const params: unknown[] = [];
    let idx = 1;

    if (q) {
      whereClauses.push(
        `(l.german_text ILIKE $${idx} OR l.english_meaning ILIKE $${idx} OR l.hindi_devanagari ILIKE $${idx} OR l.hinglish_anchor ILIKE $${idx} OR l.example_sentence_de ILIKE $${idx})`
      );
      params.push(`%${q}%`);
      idx++;
    }

    if (level !== 'ALL') {
      whereClauses.push(`u.cefr_level = $${idx}`);
      params.push(level);
      idx++;
    }

    if (gender === 'der' || gender === 'die' || gender === 'das') {
      whereClauses.push(`(l.german_text ILIKE $${idx} OR l.article_or_pos ILIKE $${idx})`);
      params.push(`${gender} %`);
      idx++;
    }

    if (status === 'saved') {
      whereClauses.push(`COALESCE(m.is_saved, FALSE) = TRUE`);
    } else if (['unseen', 'learning', 'fast_tracked', 'mastered'].includes(status)) {
      whereClauses.push(`COALESCE(m.status, 'unseen') = $${idx}`);
      params.push(status);
      idx++;
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countRes = await db.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt
       FROM (SELECT * FROM lexicon_items WHERE is_active) l
       JOIN curriculum_units u ON u.id = l.unit_id
       LEFT JOIN user_memory_state m ON m.item_id = l.id
       ${whereSql}`,
      params
    );

    const rowsRes = await db.query<{
      id: number;
      cefr_level: string;
      unit_title: string;
      item_type: string;
      german_text: string;
      article_or_pos: string;
      plural_form: string;
      english_meaning: string;
      hindi_devanagari: string;
      hinglish_anchor: string;
      hindi_bridge_note: string;
      example_sentence_de: string;
      example_sentence_en: string;
      example_sentence_hi: string;
      source_pdf: string | null;
      status: string | null;
      is_saved: boolean | null;
    }>(
      `SELECT
         l.id, u.cefr_level, u.title AS unit_title, l.item_type,
         l.german_text, l.article_or_pos, l.plural_form,
         l.english_meaning, l.hindi_devanagari, l.hinglish_anchor, l.hindi_bridge_note,
         l.example_sentence_de, l.example_sentence_en, l.example_sentence_hi,
         l.source_pdf, COALESCE(m.status, 'unseen') AS status, COALESCE(m.is_saved, FALSE) AS is_saved
       FROM (SELECT * FROM lexicon_items WHERE is_active) l
       JOIN curriculum_units u ON u.id = l.unit_id
       LEFT JOIN user_memory_state m ON m.item_id = l.id
       ${whereSql}
       ORDER BY l.frequency_rank ASC, l.id ASC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, limit, offset]
    );

    const items = rowsRes.rows.map((r) => ({
      id: r.id,
      cefrLevel: r.cefr_level,
      unitTitle: r.unit_title,
      itemType: r.item_type,
      germanText: r.german_text,
      articleOrPos: r.article_or_pos,
      pluralForm: r.plural_form,
      gender: detectGermanGender(r.german_text, r.article_or_pos),
      englishMeaning: cleanDisplayMeaning(r.english_meaning, r.source_pdf),
      hindiDevanagari: r.hindi_devanagari,
      hinglishAnchor: r.hinglish_anchor,
      hindiBridgeNote: r.hindi_bridge_note,
      exampleDe: r.example_sentence_de,
      exampleEn: cleanDisplayMeaning(r.example_sentence_en, r.source_pdf),
      exampleHi: r.example_sentence_hi,
      sourceLabel: formatFriendlySource(r.source_pdf),
      status: r.status || 'unseen',
      isSaved: Boolean(r.is_saved),
    }));

    return NextResponse.json({
      total: Number(countRes.rows[0]?.cnt ?? 0),
      items,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to query vocab vault' },
      { status: 500 }
    );
  }
}
