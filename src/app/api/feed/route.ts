import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import {
  mapLexiconRowToReelCard,
  type DbLexiconJoinedRow,
  type FeedBucket,
} from '@/lib/feed-mapper';
import type { ReelCard } from '@/types';
import { requireLogin } from '@/lib/auth/guard';

const BASE_SELECT = `
  SELECT
    l.id, l.unit_id, u.cefr_level, u.unit_order, u.title AS unit_title,
    l.item_type, l.german_text, l.article_or_pos, l.plural_form,
    l.english_meaning, l.hindi_bridge_note, l.hindi_devanagari, l.hinglish_anchor,
    l.example_sentence_de, l.example_sentence_en, l.example_sentence_hi,
    l.workplace_variant_de, l.casual_variant_de, l.audio_ssml,
    l.frequency_rank, l.source_pdf,
    COALESCE(m.status, 'unseen') AS status,
    COALESCE(m.ease_factor, 2.5) AS ease_factor,
    COALESCE(m.interval_days, 0) AS interval_days,
    m.next_review_at::text AS next_review_at,
    COALESCE(m.mistake_count, 0) AS mistake_count,
    COALESCE(m.is_saved, FALSE) AS is_saved
  FROM (SELECT * FROM lexicon_items WHERE is_active AND source_pdf IS DISTINCT FROM 'friday') l
  JOIN curriculum_units u ON u.id = l.unit_id
  LEFT JOIN user_memory_state m ON m.item_id = l.id
`;

export async function GET(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const db = await ensureDbReady();
    const { searchParams } = new URL(req.url);
    const levelFilter = searchParams.get('level') || 'ALL';
    const unitIdParam = searchParams.get('unitId');
    const batchSize = Math.min(30, Math.max(5, Number(searchParams.get('batchSize') || 15)));

    // 1. Load user_stats
    const statsRes = await db.query<{
      xp: number;
      streak_days: number;
      streak_shields: number;
      current_active_level: string;
      current_unit_id: number | null;
      low_battery_mode: boolean;
      daily_xp_seconds: number;
    }>('SELECT * FROM user_stats WHERE id = 1');

    const stats = statsRes.rows[0] || {
      xp: 0,
      streak_days: 3,
      streak_shields: 2,
      current_active_level: 'A1.1',
      current_unit_id: null,
      low_battery_mode: false,
      daily_xp_seconds: 45,
    };

    // Determine active unit ("Start From Zero" -> A1.1 Unit 1 by default)
    let activeUnitId = stats.current_unit_id;
    if (!activeUnitId) {
      const firstUnit = await db.query<{ id: number }>(
        `SELECT id FROM curriculum_units ORDER BY
           CASE cefr_level WHEN 'A1.1' THEN 1 WHEN 'A1.2' THEN 2 WHEN 'A2.1' THEN 3 WHEN 'A2.2' THEN 4 ELSE 5 END,
           unit_order ASC
         LIMIT 1`
      );
      activeUnitId = firstUnit.rows[0]?.id ?? 1;
    }

    const lowBatteryMode = Boolean(stats.low_battery_mode);
    const selected: Array<{ row: DbLexiconJoinedRow; bucket: FeedBucket }> = [];
    const usedIds = new Set<number>();

    const pushUnique = (rows: DbLexiconJoinedRow[], bucket: FeedBucket, limit: number) => {
      let added = 0;
      for (const r of rows) {
        if (added >= limit) break;
        if (usedIds.has(r.id)) continue;
        usedIds.add(r.id);
        selected.push({ row: r, bucket });
        added++;
      }
      return added;
    };

    if (unitIdParam) {
      const uid = Number(unitIdParam);
      const unitRows = await db.query<DbLexiconJoinedRow>(
        `${BASE_SELECT}
         WHERE l.unit_id = $1
         ORDER BY
           CASE COALESCE(m.status, 'unseen') WHEN 'learning' THEN 0 WHEN 'unseen' THEN 1 ELSE 2 END,
           l.frequency_rank ASC
         LIMIT $2`,
        [uid, batchSize]
      );
      pushUnique(unitRows.rows, 'active', batchSize);
    } else if (levelFilter === 'PDF') {
      const pdfRows = await db.query<DbLexiconJoinedRow>(
        `${BASE_SELECT}
         WHERE l.source_pdf IS NOT NULL
           AND l.source_pdf NOT LIKE 'starter-%'
           AND l.source_pdf <> 'expand-to-b1'
           AND l.german_text !~* '^(Wie kann ich sagen|Ergänzen|Übung|Aufgabe)'
         ORDER BY
           CASE WHEN l.item_type = 'word' AND l.source_pdf ILIKE '%goethe%' THEN 0
                WHEN l.item_type = 'word' THEN 1
                ELSE 2 END,
           RANDOM()
         LIMIT $1`,
        [batchSize]
      );
      pushUnique(pdfRows.rows, 'active', batchSize);
    } else if (levelFilter !== 'ALL') {
      const targetLevels =
        levelFilter === 'A2.2/B1' ? ['A2.2', 'B1'] : [levelFilter];
      const placeholders = targetLevels.map((_, i) => `$${i + 1}`).join(',');
      const lvlRows = await db.query<DbLexiconJoinedRow>(
        `${BASE_SELECT}
         WHERE u.cefr_level IN (${placeholders})
         ORDER BY
           CASE COALESCE(m.status, 'unseen') WHEN 'learning' THEN 0 WHEN 'unseen' THEN 1 ELSE 2 END,
           l.frequency_rank ASC
         LIMIT $${targetLevels.length + 1}`,
        [...targetLevels, batchSize]
      );
      pushUnique(lvlRows.rows, 'active', batchSize);
    } else {
      // ADAPTIVE "START FROM ZERO" 15-CARD MIX:
      // 40% current active unit | 30% Memory Unlock (A1.2/A2.1) | 30% due SM-2 reviews
      const activeQuota = Math.round(batchSize * 0.4); // 6
      const memoryUnlockQuota = Math.round(batchSize * 0.3); // 5
      const srsQuota = batchSize - activeQuota - memoryUnlockQuota; // 4

      // Bucket 1: 40% Current Active Unit items (new / learning)
      const activeRows = await db.query<DbLexiconJoinedRow>(
        `${BASE_SELECT}
         WHERE l.unit_id = $1
         ORDER BY
           CASE COALESCE(m.status, 'unseen') WHEN 'unseen' THEN 0 WHEN 'learning' THEN 1 ELSE 2 END,
           l.frequency_rank ASC
         LIMIT $2`,
        [activeUnitId, activeQuota + 4]
      );
      pushUnique(activeRows.rows, 'active', activeQuota);

      // Bucket 2: 30% "Memory Unlock" rapid checks from upcoming A1.2 / A2.1 units
      const memoryUnlockRows = await db.query<DbLexiconJoinedRow>(
        `${BASE_SELECT}
         WHERE u.cefr_level IN ('A1.2', 'A2.1')
           AND COALESCE(m.status, 'unseen') = 'unseen'
         ORDER BY l.frequency_rank ASC
         LIMIT $1`,
        [memoryUnlockQuota + 4]
      );
      pushUnique(memoryUnlockRows.rows, 'memory-unlock', memoryUnlockQuota);

      // Bucket 3: 30% Due SM-2 spaced-repetition reviews
      const srsRows = await db.query<DbLexiconJoinedRow>(
        `${BASE_SELECT}
         WHERE COALESCE(m.status, 'unseen') IN ('learning', 'mastered')
           AND (m.next_review_at IS NULL OR m.next_review_at <= NOW() + INTERVAL '1 day')
         ORDER BY m.mistake_count DESC, m.next_review_at ASC NULLS FIRST
         LIMIT $1`,
        [srsQuota + 4]
      );
      pushUnique(srsRows.rows, 'srs-review', srsQuota);

      // Top up to batchSize if any bucket had fewer items than quota
      if (selected.length < batchSize) {
        const remaining = batchSize - selected.length;
        const fillRows = await db.query<DbLexiconJoinedRow>(
          `${BASE_SELECT}
           ORDER BY
             CASE WHEN l.unit_id = $1 THEN 0 ELSE 1 END,
             CASE COALESCE(m.status, 'unseen') WHEN 'unseen' THEN 0 WHEN 'learning' THEN 1 ELSE 2 END,
             l.frequency_rank ASC
           LIMIT $2`,
          [activeUnitId, remaining + usedIds.size + 5]
        );
        pushUnique(fillRows.rows, 'active', remaining);
      }

      // Interleave the 3 buckets smoothly (Active -> Memory Unlock -> SRS Review)
      const byBucket: Record<FeedBucket, typeof selected> = {
        active: selected.filter((s) => s.bucket === 'active'),
        'memory-unlock': selected.filter((s) => s.bucket === 'memory-unlock'),
        'srs-review': selected.filter((s) => s.bucket === 'srs-review'),
      };
      const interleaved: typeof selected = [];
      const order: FeedBucket[] = ['active', 'active', 'memory-unlock', 'srs-review', 'memory-unlock'];
      let safety = 0;
      while (interleaved.length < selected.length && safety < 100) {
        for (const b of order) {
          const next = byBucket[b].shift();
          if (next) interleaved.push(next);
        }
        safety++;
      }
      selected.splice(0, selected.length, ...interleaved);
    }

    // Distractor pool for Ear Check options
    const distractorRes = await db.query<DbLexiconJoinedRow>(
      `${BASE_SELECT} ORDER BY l.frequency_rank ASC LIMIT 40`
    );

    const cards: ReelCard[] = selected.map((entry, idx) =>
      mapLexiconRowToReelCard(
        entry.row,
        entry.bucket,
        distractorRes.rows,
        lowBatteryMode,
        idx
      )
    );

    const bucketBreakdown = {
      active: selected.filter((s) => s.bucket === 'active').length,
      memoryUnlock: selected.filter((s) => s.bucket === 'memory-unlock').length,
      srsReview: selected.filter((s) => s.bucket === 'srs-review').length,
    };

    const totalRes = await db.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM lexicon_items');

    return NextResponse.json({
      cards,
      lowBatteryMode,
      activeUnitId,
      bucketBreakdown,
      totalCatalogItems: Number(totalRes.rows[0]?.cnt ?? 0),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to build adaptive feed' },
      { status: 500 }
    );
  }
}
