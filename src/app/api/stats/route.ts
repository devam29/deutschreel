import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady, getDbMode } from '@/db/client';
import { hasGeminiKey } from '@/lib/gemini';
import { effectiveStreak } from '@/lib/streak';
import { learningDate } from '@/lib/zurich-date';
import { resetTodayMissionIfUntouched } from '@/lib/mission/store';

/** Streak to show today: 0 if the run is broken (or never started since step 3). */
function shownStreak(row: { streak_days: number; streak_shields: number; last_streak_date?: string | null }) {
  return effectiveStreak(
    { streakDays: row.streak_days, shields: row.streak_shields, lastStreakDate: row.last_streak_date ?? null },
    learningDate()
  );
}

/**
 * Goal progress against the REAL Goethe lists (step 4): A2 goal = all A1 + A2
 * words, B1 goal = A1 + A2 + B1 words. Learned = mastered or fast-tracked.
 */
async function goalCounts(db: Awaited<ReturnType<typeof ensureDbReady>>) {
  const r = await db.query<{ a2_total: string; a2_learned: string; b1_total: string; b1_learned: string }>(`
    SELECT
      COUNT(*) FILTER (WHERE l.source_pdf IN ('goethe-a1', 'goethe-a2'))::text AS a2_total,
      COUNT(*) FILTER (WHERE l.source_pdf IN ('goethe-a1', 'goethe-a2') AND m.status IN ('mastered', 'fast_tracked'))::text AS a2_learned,
      CASE WHEN COUNT(*) FILTER (WHERE l.source_pdf = 'goethe-b1') = 0 THEN '0'
        ELSE COUNT(*) FILTER (WHERE l.source_pdf LIKE 'goethe-%')::text END AS b1_total,
      CASE WHEN COUNT(*) FILTER (WHERE l.source_pdf = 'goethe-b1') = 0 THEN '0'
        ELSE COUNT(*) FILTER (WHERE l.source_pdf LIKE 'goethe-%' AND m.status IN ('mastered', 'fast_tracked'))::text END AS b1_learned
    FROM lexicon_items l LEFT JOIN user_memory_state m ON m.item_id = l.id
    WHERE l.is_active AND l.content_id IS NOT NULL
  `);
  const x = r.rows[0];
  return {
    a2: { total: Number(x?.a2_total ?? 0), learned: Number(x?.a2_learned ?? 0) },
    b1: { total: Number(x?.b1_total ?? 0), learned: Number(x?.b1_learned ?? 0) },
  };
}

export async function GET() {
  try {
    const db = await ensureDbReady();

    const [
      statsRes,
      unitsRes,
      grammarRes,
      unlockedWordsRes,
      memorySummaryRes,
      pdfLogsRes,
      journalsRes,
      storiesRes,
      mistakesRes,
      savedRes,
    ] = await Promise.all([
      db.query<{
        xp: number;
        streak_days: number;
        streak_shields: number;
        current_active_level: string;
        current_unit_id: number | null;
        low_battery_mode: boolean;
        daily_xp_seconds: number;
        last_streak_date: string | null;
        placement_state: string | null;
      }>('SELECT * FROM user_stats WHERE id = 1'),

      db.query<{
        id: number;
        cefr_level: string;
        unit_order: number;
        title: string;
        hindi_subtitle: string;
        summary: string;
        source_pdf: string | null;
        unlocked: boolean;
        total_items: string;
        mastered_items: string;
        fast_tracked_items: string;
        learning_items: string;
      }>(`
        SELECT
          u.id, u.cefr_level, u.unit_order, u.title, u.hindi_subtitle, u.summary,
          u.source_pdf, u.unlocked,
          COUNT(l.id)::text AS total_items,
          COUNT(l.id) FILTER (WHERE m.status = 'mastered')::text AS mastered_items,
          COUNT(l.id) FILTER (WHERE m.status = 'fast_tracked')::text AS fast_tracked_items,
          COUNT(l.id) FILTER (WHERE m.status = 'learning')::text AS learning_items
        FROM curriculum_units u
        LEFT JOIN lexicon_items l ON l.unit_id = u.id AND l.is_active
        LEFT JOIN user_memory_state m ON m.item_id = l.id
        GROUP BY u.id
        HAVING COUNT(l.id) > 0
        ORDER BY
          CASE u.cefr_level WHEN 'A1.1' THEN 1 WHEN 'A1.2' THEN 2 WHEN 'A2.1' THEN 3 WHEN 'A2.2' THEN 4 ELSE 5 END,
          u.unit_order ASC
      `),

      db.query<{
        id: number;
        unit_id: number;
        pattern_name: string;
        simple_hindi_rule: string;
        pattern_examples_json: unknown;
      }>('SELECT id, unit_id, pattern_name, simple_hindi_rule, pattern_examples_json FROM grammar_patterns ORDER BY id ASC'),

      db.query<{ german_text: string; english_meaning: string; hindi_devanagari: string }>(`
        SELECT l.german_text, l.english_meaning, l.hindi_devanagari
        FROM lexicon_items l
        JOIN user_memory_state m ON m.item_id = l.id
        WHERE m.status IN ('learning', 'fast_tracked', 'mastered') AND l.is_active
        ORDER BY m.updated_at DESC
        LIMIT 250
      `),

      db.query<{
        total_items: string;
        unseen_count: string;
        learning_count: string;
        fast_tracked_count: string;
        mastered_count: string;
        due_reviews_count: string;
      }>(`
        SELECT
          COUNT(l.id)::text AS total_items,
          COUNT(l.id) FILTER (WHERE COALESCE(m.status, 'unseen') = 'unseen')::text AS unseen_count,
          COUNT(l.id) FILTER (WHERE m.status = 'learning')::text AS learning_count,
          COUNT(l.id) FILTER (WHERE m.status = 'fast_tracked')::text AS fast_tracked_count,
          COUNT(l.id) FILTER (WHERE m.status = 'mastered')::text AS mastered_count,
          COUNT(l.id) FILTER (
            WHERE m.status IN ('learning', 'mastered')
              AND (m.next_review_at IS NULL OR m.next_review_at <= NOW() + INTERVAL '1 day')
          )::text AS due_reviews_count
        FROM lexicon_items l
        LEFT JOIN user_memory_state m ON m.item_id = l.id
        WHERE l.is_active
      `),

      db.query<{
        id: number;
        file_name: string;
        cefr_level: string;
        page_count: number;
        words_inserted: number;
        grammar_inserted: number;
        summary: string;
        created_at: string;
      }>('SELECT * FROM pdf_ingestion_logs ORDER BY created_at DESC LIMIT 25'),

      db.query<{
        id: number;
        prompt_title: string;
        cefr_level: string;
        my_german: string;
        natural_german: string;
        workplace_b1_german: string;
        hindi_explanation: string;
        upgraded_phrases_json: unknown;
        created_at: string;
      }>('SELECT * FROM journal_entries ORDER BY created_at DESC LIMIT 20'),

      db.query<{
        id: number;
        cefr_level: string;
        title: string;
        german_title: string;
        hindi_intro: string;
        read_time_label: string;
        cover_image: string | null;
        sentences_json: unknown;
        glossary_json: unknown;
        required_words_json: unknown;
        is_custom_ai: boolean;
      }>('SELECT * FROM graded_stories ORDER BY created_at DESC LIMIT 20'),

      db.query<{
        id: number;
        scenario_title: string;
        cefr_level: string;
        user_utterance: string;
        natural_german: string;
        grammar_note_hindi: string;
        created_at: string;
      }>('SELECT * FROM speaking_mistakes ORDER BY created_at DESC LIMIT 15'),

      db.query<{ item_id: number }>('SELECT item_id FROM user_memory_state WHERE is_saved = TRUE'),
    ]);

    const rawStats = statsRes.rows[0] || {
      xp: 120,
      streak_days: 3,
      streak_shields: 2,
      current_active_level: 'A1.1',
      current_unit_id: unitsRes.rows[0]?.id ?? null,
      low_battery_mode: false,
      daily_xp_seconds: 45,
    };

    const summary = memorySummaryRes.rows[0];
    const goal = await goalCounts(db);
    const unlockedTokens = unlockedWordsRes.rows.map((r) =>
      r.german_text.replace(/^(der|die|das)\s+/i, '').trim()
    );

    return NextResponse.json({
      dbMode: getDbMode(),
      hasGeminiKey: hasGeminiKey(),
      goal,
      stats: {
        xp: rawStats.xp,
        streakDays: shownStreak(rawStats),
        streakShields: rawStats.streak_shields,
        currentActiveLevel: rawStats.current_active_level,
        currentUnitId: rawStats.current_unit_id,
        lowBatteryMode: rawStats.low_battery_mode,
        dailyXpSeconds: rawStats.daily_xp_seconds,
        placementState: rawStats.placement_state ?? null,
      },
      memorySummary: {
        totalItems: Number(summary?.total_items ?? 0),
        unseenCount: Number(summary?.unseen_count ?? 0),
        learningCount: Number(summary?.learning_count ?? 0),
        fastTrackedCount: Number(summary?.fast_tracked_count ?? 0),
        masteredCount: Number(summary?.mastered_count ?? 0),
        dueReviewsCount: Number(summary?.due_reviews_count ?? 0),
      },
      units: unitsRes.rows.map((u) => ({
        id: u.id,
        cefrLevel: u.cefr_level,
        unitOrder: u.unit_order,
        title: u.title,
        hindiSubtitle: u.hindi_subtitle,
        summary: u.summary,
        sourcePdf: u.source_pdf,
        unlocked: u.unlocked,
        totalItems: Number(u.total_items),
        masteredItems: Number(u.mastered_items),
        fastTrackedItems: Number(u.fast_tracked_items),
        learningItems: Number(u.learning_items),
      })),
      grammarPatterns: grammarRes.rows.map((g) => ({
        id: g.id,
        unitId: g.unit_id,
        patternName: g.pattern_name,
        simpleHindiRule: g.simple_hindi_rule,
        examples: Array.isArray(g.pattern_examples_json) ? g.pattern_examples_json : [],
      })),
      unlockedWords: Array.from(new Set(unlockedTokens)),
      savedItemIds: savedRes.rows.map((r) => `item-${r.item_id}`),
      importedPacks: pdfLogsRes.rows.map((p) => ({
        id: `pdf-log-${p.id}`,
        fileName: p.file_name,
        level: p.cefr_level,
        importedAt: new Date(p.created_at).toLocaleDateString(),
        cardCount: p.words_inserted,
        grammarCount: p.grammar_inserted,
        pageCount: p.page_count,
        summary: p.summary,
      })),
      journalEntries: journalsRes.rows.map((j) => ({
        id: `journal-${j.id}`,
        createdAt: new Date(j.created_at).toLocaleDateString(),
        promptTitle: j.prompt_title,
        level: j.cefr_level,
        myGerman: j.my_german,
        naturalGerman: j.natural_german,
        workplaceB1German: j.workplace_b1_german,
        hindiExplanation: j.hindi_explanation,
        upgradedPhrases: Array.isArray(j.upgraded_phrases_json) ? j.upgraded_phrases_json : [],
      })),
      customStories: storiesRes.rows.map((s) => ({
        id: `db-story-${s.id}`,
        level: s.cefr_level,
        title: s.title,
        germanTitle: s.german_title,
        hindiIntro: s.hindi_intro,
        readTimeLabel: s.read_time_label,
        coverImage: s.cover_image || '/images/story_berlin_cafe_1795797375593.jpg',
        sentences: Array.isArray(s.sentences_json) ? s.sentences_json : [],
        glossary: Array.isArray(s.glossary_json) ? s.glossary_json : [],
        requiredWords: Array.isArray(s.required_words_json) ? s.required_words_json : [],
        isCustomAi: s.is_custom_ai,
      })),
      speakingMistakes: mistakesRes.rows,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load user stats' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const db = await ensureDbReady();
    const body = (await req.json()) as {
      lowBatteryMode?: boolean;
      currentActiveLevel?: string;
      currentUnitId?: number;
      useStreakShield?: boolean;
      xpDelta?: number;
    };

    if (typeof body.xpDelta === 'number' && body.xpDelta > 0 && body.xpDelta <= 200) {
      await db.query(
        `UPDATE user_stats SET xp = xp + $1, updated_at = NOW() WHERE id = 1`,
        [Math.round(body.xpDelta)]
      );
    }

    if (typeof body.lowBatteryMode === 'boolean') {
      await db.query(
        `UPDATE user_stats SET low_battery_mode = $1, updated_at = NOW() WHERE id = 1`,
        [body.lowBatteryMode]
      );
    }

    if (
      body.currentActiveLevel &&
      ['A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1'].includes(body.currentActiveLevel)
    ) {
      await db.query(
        `UPDATE user_stats SET current_active_level = $1, updated_at = NOW() WHERE id = 1`,
        [body.currentActiveLevel]
      );
      // Today's mission follows the level: rebuild it if it hasn't been started.
      await resetTodayMissionIfUntouched(db);
    }

    if (typeof body.currentUnitId === 'number') {
      await db.query(
        `UPDATE user_stats SET current_unit_id = $1, updated_at = NOW() WHERE id = 1`,
        [body.currentUnitId]
      );
      await db.query(
        `UPDATE curriculum_units SET unlocked = TRUE WHERE id = $1`,
        [body.currentUnitId]
      );
    }

    if (body.useStreakShield) {
      await db.query(
        `UPDATE user_stats
         SET streak_shields = GREATEST(0, streak_shields - 1),
             updated_at = NOW()
         WHERE id = 1`
      );
    }

    const updated = await db.query<{
      xp: number;
      streak_days: number;
      streak_shields: number;
      current_active_level: string;
      current_unit_id: number | null;
      low_battery_mode: boolean;
      daily_xp_seconds: number;
      last_streak_date: string | null;
      placement_state: string | null;
    }>('SELECT * FROM user_stats WHERE id = 1');

    const row = updated.rows[0];
    return NextResponse.json({
      ok: true,
      stats: {
        xp: row.xp,
        streakDays: shownStreak(row),
        streakShields: row.streak_shields,
        currentActiveLevel: row.current_active_level,
        currentUnitId: row.current_unit_id,
        lowBatteryMode: row.low_battery_mode,
        dailyXpSeconds: row.daily_xp_seconds,
        placementState: row.placement_state ?? null,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update stats' },
      { status: 500 }
    );
  }
}
