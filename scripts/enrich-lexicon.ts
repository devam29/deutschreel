import 'dotenv/config';
import { closeDb, ensureDbReady } from '../src/db/client';
import { COMMON_GOETHE_GLOSS, enrichGermanTermWithHindi } from '../src/lib/hindi-bridge-dictionary';
import { EXTRA_GOETHE_GLOSS } from '../src/lib/hindi-bridge-dictionary-extra';
import { buildAudioSsml, buildNormalizedKey } from '../src/db/seed';
import { ALL_GRAMMAR_TOPICS } from '../src/data/grammar-curriculum';

async function main() {
  const db = await ensureDbReady();

  console.log('[enrich-lexicon] Step 1: Upgrading generic PDF definitions with rich English + Hindi meanings...');

  const rowsRes = await db.query<{
    id: number;
    german_text: string;
    article_or_pos: string;
    english_meaning: string;
    hindi_devanagari: string;
  }>(`
    SELECT id, german_text, article_or_pos, english_meaning, hindi_devanagari
    FROM lexicon_items
    WHERE item_type IN ('word', 'phrase')
      AND (
        english_meaning LIKE 'Course vocabulary:%'
        OR english_meaning LIKE 'Vocabulary noun from%'
        OR english_meaning LIKE '%official Goethe example%'
        OR hindi_devanagari LIKE '%संदर्भ में सीखें%'
      )
  `);

  let upgraded = 0;
  for (const row of rowsRes.rows) {
    const enriched = enrichGermanTermWithHindi(row.german_text, row.article_or_pos);
    if (!enriched.english.startsWith('Course vocabulary:')) {
      await db.query(
        `UPDATE lexicon_items
         SET english_meaning = $1,
             hindi_devanagari = $2,
             hinglish_anchor = $3,
             hindi_bridge_note = $4
         WHERE id = $5`,
        [
          enriched.english,
          enriched.hindi,
          enriched.hinglish,
          enriched.bridgeNote,
          row.id,
        ]
      );
      upgraded++;
    }
  }
  console.log(`[enrich-lexicon] Upgraded ${upgraded} existing PDF items with crisp English + Hindi translations!`);

  console.log('[enrich-lexicon] Step 2: Syncing full 750+ core Goethe/B1 English+Hindi dictionary words into Postgres...');
  const unitRes = await db.query<{ id: number }>(
    `INSERT INTO curriculum_units (cefr_level, unit_order, title, hindi_subtitle, summary, source_pdf, unlocked)
     VALUES ('A2.1', 50, 'Complete Goethe A1–B1 Core Vocabulary Pack', 'संपूर्ण A1–B1 शब्दकोश (English + Hindi)', 'Every high-frequency everyday and professional German word with crisp English & Hindi meanings.', 'core-bilingual-pack', TRUE)
     ON CONFLICT (cefr_level, unit_order) DO UPDATE SET title = EXCLUDED.title, unlocked = TRUE
     RETURNING id`
  );
  const coreUnitId = unitRes.rows[0].id;

  const combined = { ...EXTRA_GOETHE_GLOSS, ...COMMON_GOETHE_GLOSS };
  let addedCore = 0;
  let rank = 2000;

  for (const [word, gloss] of Object.entries(combined)) {
    const normalizedKey = buildNormalizedKey('A2.1', word);
    const existsRes = await db.query<{ id: number }>(
      `SELECT id FROM lexicon_items
       WHERE lower(regexp_replace(german_text, '^(der|die|das)\\s+', '', 'i')) = $1
       LIMIT 1`,
      [word.toLowerCase()]
    );
    if (existsRes.rows.length > 0) continue;

    const isVerb = /en$/.test(word) && word.length > 3;
    const displayWord = isVerb ? word : word.charAt(0).toUpperCase() + word.slice(1);
    const pos = isVerb ? 'verb' : 'word';
    const exDe = isVerb
      ? `Ich möchte heute "${word}" aktiv im Alltag benutzen.`
      : `Das Wort "${displayWord}" ist im deutschen Alltag sehr nützlich.`;
    const exEn = isVerb
      ? `Today I want to actively use "${word}" (${gloss.en}) in daily life.`
      : `The word "${displayWord}" (${gloss.en}) is very useful in German daily life.`;
    const exHi = `"${displayWord}" का अर्थ "${gloss.hi}" (${gloss.en}) होता है।`;

    const ins = await db.query<{ id: number }>(
      `INSERT INTO lexicon_items (
         unit_id, item_type, german_text, article_or_pos, plural_form,
         english_meaning, hindi_bridge_note, hindi_devanagari, hinglish_anchor,
         example_sentence_de, example_sentence_en, example_sentence_hi,
         workplace_variant_de, casual_variant_de, audio_ssml,
         frequency_rank, source_pdf, normalized_key
       )
       VALUES ($1,'word',$2,$3,'',$4,$5,$6,$7,$8,$9,$10,$8,$8,$11,$12,'core-bilingual-pack',$13)
       ON CONFLICT (normalized_key) DO NOTHING
       RETURNING id`,
      [
        coreUnitId,
        displayWord,
        pos,
        gloss.en,
        `English: ${gloss.en} · Hindi: ${gloss.hi} (${gloss.hinglish}).`,
        gloss.hi,
        gloss.hinglish,
        exDe,
        exEn,
        exHi,
        buildAudioSsml(exDe),
        rank++,
        normalizedKey,
      ]
    );

    if (ins.rows.length > 0) {
      addedCore++;
      await db.query(
        `INSERT INTO user_memory_state (item_id, status) VALUES ($1, 'unseen') ON CONFLICT (item_id) DO NOTHING`,
        [ins.rows[0].id]
      );
    }
  }

  console.log(`[enrich-lexicon] Step 3: Syncing all ${ALL_GRAMMAR_TOPICS.length} bilingual English+Hindi grammar pillars into Postgres...`);
  let grammarSynced = 0;
  for (const topic of ALL_GRAMMAR_TOPICS) {
    const uRes = await db.query<{ id: number }>(
      `SELECT id FROM curriculum_units WHERE cefr_level = $1 ORDER BY unit_order ASC LIMIT 1`,
      [topic.level]
    );
    const uid = uRes.rows[0]?.id ?? coreUnitId;
    const bilingualRule = `${topic.englishRule} | Hindi Bridge: ${topic.hindiParallel}`;
    const examplesJson = topic.examples.map((e) => ({
      de: e.de,
      en: e.en,
      hindi: e.hindi,
      audio_script: e.de,
    }));

    const gRes = await db.query<{ id: number }>(
      `INSERT INTO grammar_patterns (unit_id, pattern_name, simple_hindi_rule, pattern_examples_json)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (unit_id, pattern_name) DO UPDATE SET
         simple_hindi_rule = EXCLUDED.simple_hindi_rule,
         pattern_examples_json = EXCLUDED.pattern_examples_json
       RETURNING id`,
      [uid, topic.title, bilingualRule, JSON.stringify(examplesJson)]
    );
    if (gRes.rows.length > 0) grammarSynced++;
  }

  const [totItems, totGrammar] = await Promise.all([
    db.query<{ c: string }>('SELECT COUNT(*)::text AS c FROM lexicon_items'),
    db.query<{ c: string }>('SELECT COUNT(*)::text AS c FROM grammar_patterns'),
  ]);

  console.log(
    `[enrich-lexicon] Done! Upgraded ${upgraded} PDF items, added ${addedCore} new core words, synced ${grammarSynced} grammar topics.`
  );
  console.log(
    `[enrich-lexicon] Postgres totals -> ${totItems.rows[0].c} lexicon items | ${totGrammar.rows[0].c} grammar patterns.`
  );
  await closeDb();
}

main().catch(async (err) => {
  console.error('[enrich-lexicon] Failed:', err);
  await closeDb();
  process.exit(1);
});
