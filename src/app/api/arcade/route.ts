import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { cleanDisplayMeaning, formatFriendlySource } from '@/utils/formatting';
import { requireLogin } from '@/lib/auth/guard';

export async function GET(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const db = await ensureDbReady();
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get('mode') || 'articles';
    const level = searchParams.get('level') || 'A1_A2';
    const limit = Math.min(40, Math.max(10, Number(searchParams.get('limit') || 25)));

    const levelClause =
      level === 'ALL'
        ? `u.cefr_level IN ('A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1')`
        : level === 'A1_A2'
          ? `u.cefr_level IN ('A1.1', 'A1.2', 'A2.1')`
          : `u.cefr_level = '${level.replace(/[^A-Z0-9.]/g, '')}'`;

    if (mode === 'articles') {
      // Pull clean nouns with der/die/das for the 60-second Article Blitz arcade!
      const res = await db.query<{
        id: number;
        cefr_level: string;
        german_text: string;
        plural_form: string;
        english_meaning: string;
        hindi_devanagari: string;
        hindi_bridge_note: string;
        example_sentence_de: string;
        source_pdf: string | null;
      }>(`
        SELECT l.id, u.cefr_level, l.german_text, l.plural_form,
               l.english_meaning, l.hindi_devanagari, l.hindi_bridge_note,
               l.example_sentence_de, l.source_pdf
        FROM (SELECT * FROM lexicon_items WHERE is_active AND source_pdf IS DISTINCT FROM 'friday') l
        JOIN curriculum_units u ON u.id = l.unit_id
        WHERE ${levelClause}
          AND l.item_type = 'word'
          AND l.german_text ~ '^(der|die|das) [A-ZÄÖÜ][a-zäöüß-]{2,24}$'
          AND l.german_text !~* '(plural|singular|nominativ|akkusativ|dativ|artikel)'
          AND l.english_meaning NOT LIKE 'Course vocabulary:%'
        ORDER BY RANDOM()
        LIMIT $1
      `, [limit]);

      const cards = res.rows.map((r) => {
        const [article, ...rest] = r.german_text.split(' ');
        const noun = rest.join(' ');
        return {
          itemId: r.id,
          cefrLevel: r.cefr_level,
          article: article.toLowerCase() as 'der' | 'die' | 'das',
          noun,
          pluralForm: r.plural_form,
          englishMeaning: cleanDisplayMeaning(r.english_meaning, r.source_pdf),
          hindiDevanagari: r.hindi_devanagari,
          hindiBridgeNote: r.hindi_bridge_note,
          exampleDe: r.example_sentence_de,
          sourceLabel: formatFriendlySource(r.source_pdf),
        };
      });

      return NextResponse.json({ mode: 'articles', cards });
    }

    // Mode: Mid-A2 Memory Revival Sprint (rapid triage of forgotten A1.1 -> A2.1 words!)
    const res = await db.query<{
      id: number;
      cefr_level: string;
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
    }>(`
      SELECT l.id, u.cefr_level, l.german_text, l.article_or_pos, l.plural_form,
             l.english_meaning, l.hindi_devanagari, l.hinglish_anchor, l.hindi_bridge_note,
             l.example_sentence_de, l.example_sentence_en, l.example_sentence_hi,
             l.source_pdf, COALESCE(m.status, 'unseen') AS status
      FROM (SELECT * FROM lexicon_items WHERE is_active AND source_pdf IS DISTINCT FROM 'friday') l
      JOIN curriculum_units u ON u.id = l.unit_id
      LEFT JOIN user_memory_state m ON m.item_id = l.id
      WHERE u.cefr_level IN ('A1.1', 'A1.2', 'A2.1')
        AND l.item_type IN ('word', 'phrase')
        AND COALESCE(m.status, 'unseen') IN ('unseen', 'learning')
        AND l.english_meaning NOT LIKE 'Course vocabulary:%'
      ORDER BY
        CASE WHEN l.source_pdf LIKE 'starter-%' THEN 0 ELSE 1 END,
        RANDOM()
      LIMIT $1
    `, [limit]);

    const cards = res.rows.map((r) => ({
      itemId: r.id,
      cefrLevel: r.cefr_level,
      germanText: r.german_text,
      articleOrPos: r.article_or_pos,
      pluralForm: r.plural_form,
      englishMeaning: cleanDisplayMeaning(r.english_meaning, r.source_pdf),
      hindiDevanagari: r.hindi_devanagari,
      hinglishAnchor: r.hinglish_anchor,
      hindiBridgeNote: r.hindi_bridge_note,
      exampleDe: r.example_sentence_de,
      exampleEn: cleanDisplayMeaning(r.example_sentence_en, r.source_pdf),
      exampleHi: r.example_sentence_hi,
      sourceLabel: formatFriendlySource(r.source_pdf),
      status: r.status || 'unseen',
    }));

    return NextResponse.json({ mode: 'revival', cards });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load arcade cards' },
      { status: 500 }
    );
  }
}
