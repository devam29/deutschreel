import 'dotenv/config';
import { closeDb, getDb, runMigrations } from './client';
import { SEED_GRAMMAR_PATTERNS, SEED_UNITS } from './seed-units';
import { SEED_LEXICON_A1 } from './seed-lexicon-a1';
import { SEED_LEXICON_A2B1 } from './seed-lexicon-a2b1';

export function buildNormalizedKey(cefrLevel: string, germanText: string): string {
  return `${cefrLevel.toLowerCase()}::${germanText
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()}`;
}

export function buildAudioSsml(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<speak><lang xml:lang="de-DE"><prosody rate="92%">${escaped}</prosody></lang></speak>`;
}

export async function seedDatabase(options: { silent?: boolean } = {}) {
  const log = options.silent ? () => {} : console.log;
  await runMigrations();
  const db = await getDb();

  // 1. Upsert curriculum_units
  const unitIdMap = new Map<string, number>();
  for (const unit of SEED_UNITS) {
    const res = await db.query<{ id: number }>(
      `INSERT INTO curriculum_units (cefr_level, unit_order, title, hindi_subtitle, summary, source_pdf, unlocked)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (cefr_level, unit_order)
       DO UPDATE SET title = EXCLUDED.title, hindi_subtitle = EXCLUDED.hindi_subtitle, summary = EXCLUDED.summary
       RETURNING id`,
      [
        unit.cefr_level,
        unit.unit_order,
        unit.title,
        unit.hindi_subtitle,
        unit.summary,
        unit.source_pdf,
        unit.unlocked,
      ]
    );
    unitIdMap.set(`${unit.cefr_level}:${unit.unit_order}`, res.rows[0].id);
  }

  const firstUnitId = unitIdMap.get('A1.1:1') ?? null;

  // 2. Ensure user_stats singleton row exists (Start From Zero at A1.1 Unit 1)
  await db.query(
    `INSERT INTO user_stats (id, xp, streak_days, streak_shields, current_active_level, current_unit_id, low_battery_mode, daily_xp_seconds)
     VALUES (1, 120, 3, 2, 'A1.1', $1, FALSE, 45)
     ON CONFLICT (id) DO NOTHING`,
    [firstUnitId]
  );

  // 3. Upsert grammar_patterns (each with 5 real German examples)
  let grammarCount = 0;
  for (const gp of SEED_GRAMMAR_PATTERNS) {
    const unitId = unitIdMap.get(`${gp.cefr_level}:${gp.unit_order}`);
    if (!unitId) continue;
    await db.query(
      `INSERT INTO grammar_patterns (unit_id, pattern_name, simple_hindi_rule, pattern_examples_json)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (unit_id, pattern_name)
       DO UPDATE SET simple_hindi_rule = EXCLUDED.simple_hindi_rule,
                     pattern_examples_json = EXCLUDED.pattern_examples_json`,
      [
        unitId,
        gp.pattern_name,
        gp.simple_hindi_rule,
        JSON.stringify(gp.pattern_examples_json),
      ]
    );
    grammarCount++;
  }

  // 4. Bulk insert 216 rich A1.1 -> B1 lexicon_items
  const allLexicon = [...SEED_LEXICON_A1, ...SEED_LEXICON_A2B1];
  let insertedItems = 0;
  const seededUnit1Ids: number[] = [];

  for (const item of allLexicon) {
    const unitId = unitIdMap.get(`${item.cefr_level}:${item.unit_order}`);
    if (!unitId) continue;

    const normalizedKey = buildNormalizedKey(item.cefr_level, item.german_text);
    const audioSsml = buildAudioSsml(item.example_sentence_de || item.german_text);

    const res = await db.query<{ id: number }>(
      `INSERT INTO lexicon_items (
         unit_id, item_type, german_text, article_or_pos, plural_form,
         english_meaning, hindi_bridge_note, hindi_devanagari, hinglish_anchor,
         example_sentence_de, example_sentence_en, example_sentence_hi,
         workplace_variant_de, casual_variant_de, audio_ssml,
         frequency_rank, source_pdf, normalized_key
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       ON CONFLICT (normalized_key) DO UPDATE SET
         hindi_bridge_note = EXCLUDED.hindi_bridge_note,
         workplace_variant_de = EXCLUDED.workplace_variant_de
       RETURNING id`,
      [
        unitId,
        item.item_type,
        item.german_text,
        item.article_or_pos,
        item.plural_form ?? '',
        item.english_meaning,
        item.hindi_bridge_note,
        item.hindi_devanagari,
        item.hinglish_anchor,
        item.example_sentence_de,
        item.example_sentence_en,
        item.example_sentence_hi,
        item.workplace_variant_de ?? item.example_sentence_de,
        item.casual_variant_de ?? item.example_sentence_de,
        audioSsml,
        item.frequency_rank,
        `starter-${item.cefr_level.toLowerCase()}`,
        normalizedKey,
      ]
    );

    const itemId = res.rows[0].id;
    insertedItems++;
    if (item.cefr_level === 'A1.1' && item.unit_order === 1 && seededUnit1Ids.length < 8) {
      seededUnit1Ids.push(itemId);
    }

    // Ensure user_memory_state row exists as 'unseen'
    await db.query(
      `INSERT INTO user_memory_state (item_id, status)
       VALUES ($1, 'unseen')
       ON CONFLICT (item_id) DO NOTHING`,
      [itemId]
    );
  }

  // Seed 4 starter items as 'learning' with due reviews so SM-2 review bucket works immediately on Day 0
  for (let i = 0; i < Math.min(4, seededUnit1Ids.length); i++) {
    await db.query(
      `UPDATE user_memory_state
       SET status = CASE WHEN status = 'unseen' THEN 'learning' ELSE status END,
           interval_days = CASE WHEN interval_days = 0 THEN 1 ELSE interval_days END,
           next_review_at = COALESCE(next_review_at, NOW() - INTERVAL '1 hour')
       WHERE item_id = $1`,
      [seededUnit1Ids[i]]
    );
  }

  log(
    `[DeutschReel] Seeded ${SEED_UNITS.length} units, ${grammarCount} grammar patterns, and ${insertedItems} A1.1->B1 lexicon items.`
  );
  return { units: SEED_UNITS.length, grammarCount, insertedItems };
}

// Allow running directly via `tsx src/db/seed.ts`
const isDirectRun =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].replace(/\\/g, '/').endsWith('src/db/seed.ts');

if (isDirectRun) {
  seedDatabase()
    .then(() => closeDb())
    .catch(async (err) => {
      console.error('[DeutschReel] Seed failed:', err);
      await closeDb();
      process.exit(1);
    });
}
