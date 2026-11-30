-- DeutschReel PostgreSQL Schema (Compatible with Neon Serverless Postgres & local PGlite)
-- Designed for thousands of vocabulary words, sentences, dialogues, and grammar patterns.

CREATE TABLE IF NOT EXISTS curriculum_units (
  id SERIAL PRIMARY KEY,
  cefr_level TEXT NOT NULL CHECK (cefr_level IN ('A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1')),
  unit_order INTEGER NOT NULL,
  title TEXT NOT NULL,
  hindi_subtitle TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  source_pdf TEXT,
  unlocked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (cefr_level, unit_order)
);

CREATE INDEX IF NOT EXISTS idx_curriculum_units_level_order
  ON curriculum_units (cefr_level, unit_order);
CREATE INDEX IF NOT EXISTS idx_curriculum_units_unlocked
  ON curriculum_units (unlocked);

CREATE TABLE IF NOT EXISTS lexicon_items (
  id SERIAL PRIMARY KEY,
  unit_id INTEGER NOT NULL REFERENCES curriculum_units(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('word', 'phrase', 'sentence', 'dialogue')),
  german_text TEXT NOT NULL,
  article_or_pos TEXT NOT NULL DEFAULT '',
  plural_form TEXT NOT NULL DEFAULT '',
  english_meaning TEXT NOT NULL,
  hindi_bridge_note TEXT NOT NULL,
  hindi_devanagari TEXT NOT NULL DEFAULT '',
  hinglish_anchor TEXT NOT NULL DEFAULT '',
  example_sentence_de TEXT NOT NULL DEFAULT '',
  example_sentence_en TEXT NOT NULL DEFAULT '',
  example_sentence_hi TEXT NOT NULL DEFAULT '',
  workplace_variant_de TEXT NOT NULL DEFAULT '',
  casual_variant_de TEXT NOT NULL DEFAULT '',
  audio_ssml TEXT NOT NULL DEFAULT '',
  frequency_rank INTEGER NOT NULL DEFAULT 1000,
  source_pdf TEXT,
  normalized_key TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lexicon_items_unit_freq
  ON lexicon_items (unit_id, frequency_rank);
CREATE INDEX IF NOT EXISTS idx_lexicon_items_type
  ON lexicon_items (item_type);
CREATE INDEX IF NOT EXISTS idx_lexicon_items_freq
  ON lexicon_items (frequency_rank);
CREATE INDEX IF NOT EXISTS idx_lexicon_items_source_pdf
  ON lexicon_items (source_pdf);

CREATE TABLE IF NOT EXISTS grammar_patterns (
  id SERIAL PRIMARY KEY,
  unit_id INTEGER NOT NULL REFERENCES curriculum_units(id) ON DELETE CASCADE,
  pattern_name TEXT NOT NULL,
  simple_hindi_rule TEXT NOT NULL,
  pattern_examples_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (unit_id, pattern_name)
);

CREATE INDEX IF NOT EXISTS idx_grammar_patterns_unit
  ON grammar_patterns (unit_id);

CREATE TABLE IF NOT EXISTS user_memory_state (
  item_id INTEGER PRIMARY KEY REFERENCES lexicon_items(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'unseen' CHECK (status IN ('unseen', 'learning', 'fast_tracked', 'mastered')),
  ease_factor DOUBLE PRECISION NOT NULL DEFAULT 2.5,
  interval_days INTEGER NOT NULL DEFAULT 0,
  repetitions INTEGER NOT NULL DEFAULT 0,
  next_review_at TIMESTAMPTZ,
  mistake_count INTEGER NOT NULL DEFAULT 0,
  is_saved BOOLEAN NOT NULL DEFAULT FALSE,
  last_reviewed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_memory_status
  ON user_memory_state (status);
CREATE INDEX IF NOT EXISTS idx_user_memory_due
  ON user_memory_state (next_review_at)
  WHERE next_review_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_user_memory_status_due
  ON user_memory_state (status, next_review_at);
CREATE INDEX IF NOT EXISTS idx_user_memory_saved
  ON user_memory_state (is_saved)
  WHERE is_saved = TRUE;

CREATE TABLE IF NOT EXISTS user_stats (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  xp INTEGER NOT NULL DEFAULT 0,
  streak_days INTEGER NOT NULL DEFAULT 3,
  streak_shields INTEGER NOT NULL DEFAULT 2,
  current_active_level TEXT NOT NULL DEFAULT 'A1.1' CHECK (current_active_level IN ('A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1')),
  current_unit_id INTEGER REFERENCES curriculum_units(id) ON DELETE SET NULL,
  low_battery_mode BOOLEAN NOT NULL DEFAULT FALSE,
  daily_xp_seconds INTEGER NOT NULL DEFAULT 45,
  last_active_date DATE NOT NULL DEFAULT CURRENT_DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS speaking_mistakes (
  id SERIAL PRIMARY KEY,
  scenario_title TEXT NOT NULL,
  cefr_level TEXT NOT NULL DEFAULT 'A1.1',
  user_utterance TEXT NOT NULL,
  natural_german TEXT NOT NULL,
  grammar_note_hindi TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS journal_entries (
  id SERIAL PRIMARY KEY,
  prompt_title TEXT NOT NULL,
  cefr_level TEXT NOT NULL DEFAULT 'A1.1',
  my_german TEXT NOT NULL,
  natural_german TEXT NOT NULL,
  workplace_b1_german TEXT NOT NULL DEFAULT '',
  hindi_explanation TEXT NOT NULL DEFAULT '',
  upgraded_phrases_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS graded_stories (
  id SERIAL PRIMARY KEY,
  cefr_level TEXT NOT NULL DEFAULT 'A1.1',
  title TEXT NOT NULL,
  german_title TEXT NOT NULL,
  hindi_intro TEXT NOT NULL DEFAULT '',
  read_time_label TEXT NOT NULL DEFAULT '2 min read',
  cover_image TEXT,
  sentences_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  glossary_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_words_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_custom_ai BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pdf_ingestion_logs (
  id SERIAL PRIMARY KEY,
  file_name TEXT NOT NULL,
  cefr_level TEXT NOT NULL DEFAULT 'A1.1',
  page_count INTEGER NOT NULL DEFAULT 1,
  words_inserted INTEGER NOT NULL DEFAULT 0,
  grammar_inserted INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==================== Step 3: Today's Mission, streak, mistakes ====================

-- One mission per calendar day in Europe/Zurich ('YYYY-MM-DD' text, no timezone surprises).
CREATE TABLE IF NOT EXISTS missions (
  id SERIAL PRIMARY KEY,
  mission_date TEXT NOT NULL UNIQUE,
  steps_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  results_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  current_index INTEGER NOT NULL DEFAULT 0,
  estimated_minutes INTEGER NOT NULL DEFAULT 10,
  build_stats_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  xp_earned INTEGER NOT NULL DEFAULT 0,
  summary_json JSONB,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Every "Again" and every wrong drill / listening answer. Foundation for Friday (step 5).
-- mistake_key is unique per (item or topic) + type, e.g. 'item:42:vocab' or 'topic:g-a12-dativ:case'.
CREATE TABLE IF NOT EXISTS mistakes (
  id SERIAL PRIMARY KEY,
  mistake_key TEXT NOT NULL UNIQUE,
  item_id INTEGER REFERENCES lexicon_items(id) ON DELETE CASCADE,
  topic_id TEXT,
  mistake_type TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  count INTEGER NOT NULL DEFAULT 1,
  first_seen TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mistakes_topic ON mistakes (topic_id);
CREATE INDEX IF NOT EXISTS idx_mistakes_item ON mistakes (item_id);

-- Zurich date ('YYYY-MM-DD') of the last day a mission was completed. NULL = never.
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS last_streak_date TEXT;

-- ==================== Step 3b: placement check ====================
-- NULL = not offered yet, 'skipped' = Dev tapped Skip, 'done' = check finished.
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS placement_state TEXT;
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS placement_result_json JSONB;

-- ==================== Step 4: content from content/vocab/*.json ====================
-- content_id = the stable id from the JSON files (NULL for old imported items).
-- is_active = FALSE for old imported items that were replaced (never deleted).
ALTER TABLE lexicon_items ADD COLUMN IF NOT EXISTS content_id TEXT;
ALTER TABLE lexicon_items ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE lexicon_items ADD COLUMN IF NOT EXISTS pos TEXT NOT NULL DEFAULT '';
ALTER TABLE lexicon_items ADD COLUMN IF NOT EXISTS topics JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE lexicon_items ADD COLUMN IF NOT EXISTS ch_note TEXT NOT NULL DEFAULT '';
ALTER TABLE lexicon_items ADD COLUMN IF NOT EXISTS verb_forms JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE lexicon_items ADD COLUMN IF NOT EXISTS example_form TEXT NOT NULL DEFAULT '';
-- Old item that Dev studied but that has no match in the new lists: kept active as a review.
ALTER TABLE lexicon_items ADD COLUMN IF NOT EXISTS is_legacy BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS ux_lexicon_content_id ON lexicon_items (content_id);
CREATE INDEX IF NOT EXISTS idx_lexicon_active ON lexicon_items (is_active);

-- Which content version is in the DB + the log of each migration run.
CREATE TABLE IF NOT EXISTS content_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==================== Step 5: Friday ====================
-- One row per Gemini call (written BEFORE the call, completed after it). day = learning day in Zurich.
-- output_tokens already includes thinking_tokens. cost_usd is an estimate from content/friday/pricing.json.
CREATE TABLE IF NOT EXISTS ai_calls (
  id SERIAL PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  day TEXT NOT NULL,
  mode TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  thinking_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  error TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_ai_calls_day ON ai_calls (day);

-- Durable facts Friday remembers. source: 'brief' (project description) or 'chat'.
CREATE TABLE IF NOT EXISTS friday_memory (
  id SERIAL PRIMARY KEY,
  fact TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'chat',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Small one-off flags ("cap notice already said", "memory seeded").
CREATE TABLE IF NOT EXISTS friday_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- How often Friday comments on her own: 'normal' | 'fewer' | 'off'.
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS friday_quiet TEXT NOT NULL DEFAULT 'normal';

-- Review cards made from Friday's corrections (source_pdf = 'friday').
ALTER TABLE lexicon_items ADD COLUMN IF NOT EXISTS fix_wrong TEXT NOT NULL DEFAULT '';
ALTER TABLE lexicon_items ADD COLUMN IF NOT EXISTS fix_note TEXT NOT NULL DEFAULT '';

-- ==================== Step 6: mistakes that fade ====================
-- Every wrong and right answer with its time. Strictness = wrong answers of the last 30 days,
-- wiped for a word/type after 3 right answers in a row (src/lib/mistakes.ts).
CREATE TABLE IF NOT EXISTS mistake_events (
  id SERIAL PRIMARY KEY,
  mistake_type TEXT NOT NULL,
  item_id INTEGER REFERENCES lexicon_items(id) ON DELETE CASCADE,
  correct BOOLEAN NOT NULL,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mistake_events_at ON mistake_events (at);

ALTER TABLE lexicon_items ADD COLUMN IF NOT EXISTS fix_type TEXT NOT NULL DEFAULT '';

-- One time only: older mistakes become events, dated when they happened.
WITH claim AS (
  INSERT INTO friday_state (key, value) VALUES ('mistake_events_backfilled', '1')
  ON CONFLICT (key) DO NOTHING RETURNING key
)
INSERT INTO mistake_events (mistake_type, item_id, correct, at)
SELECT m.mistake_type, m.item_id, FALSE, CASE WHEN n = 1 THEN m.first_seen ELSE m.last_seen END
FROM mistakes m CROSS JOIN LATERAL generate_series(1, m.count) AS n
WHERE EXISTS (SELECT 1 FROM claim);

-- Brakes on password guessing (src/lib/auth/rate-limit.ts). address = fingerprint, not the real one.
CREATE TABLE IF NOT EXISTS login_attempts (
  id SERIAL PRIMARY KEY,
  address TEXT NOT NULL,
  ok BOOLEAN NOT NULL DEFAULT FALSE,
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_at ON login_attempts (at);

-- ==================== Step 7: grammar track ====================
-- How long the daily mission should be (15, 20, 30, 45 or 60 minutes).
ALTER TABLE user_stats ADD COLUMN IF NOT EXISTS daily_minutes INTEGER NOT NULL DEFAULT 20;

-- One row per grammar topic Dev has met (topics live in content/grammar/topics).
-- taught_on / due_on are learning days ('YYYY-MM-DD'). assumed = below his level, taken as known.
CREATE TABLE IF NOT EXISTS grammar_topics_state (
  topic_id TEXT PRIMARY KEY,
  mastery DOUBLE PRECISION NOT NULL DEFAULT 0,
  taught_on TEXT,
  assumed BOOLEAN NOT NULL DEFAULT FALSE,
  rusty BOOLEAN NOT NULL DEFAULT FALSE,
  due_on TEXT,
  answers INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Every grammar answer. correct = NULL: a free translation that could not be judged.
CREATE TABLE IF NOT EXISTS grammar_answers (
  id SERIAL PRIMARY KEY,
  topic_id TEXT NOT NULL,
  drill_id TEXT NOT NULL,
  correct BOOLEAN,
  typed TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'practice',
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_grammar_answers_topic ON grammar_answers (topic_id, at);

-- ==================== Step 8: memory ====================
-- Dev's own sentences. ok = NULL: Friday could not check it.
CREATE TABLE IF NOT EXISTS word_sentences (
  id SERIAL PRIMARY KEY,
  item_id INTEGER NOT NULL REFERENCES lexicon_items(id) ON DELETE CASCADE,
  sentence TEXT NOT NULL,
  corrected TEXT NOT NULL DEFAULT '',
  ok BOOLEAN,
  note TEXT NOT NULL DEFAULT '',
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_word_sentences_item ON word_sentences (item_id);

-- Friday's memory hook for a hard word (forgotten 3 times or more).
CREATE TABLE IF NOT EXISTS word_hooks (
  item_id INTEGER PRIMARY KEY REFERENCES lexicon_items(id) ON DELETE CASCADE,
  hook TEXT NOT NULL,
  hindi TEXT NOT NULL DEFAULT '',
  at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
