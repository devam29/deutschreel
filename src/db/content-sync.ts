import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { DbClient } from './client';
import { looseKey, matchKey } from '@/lib/content/normalize';
import type { VocabEntry } from '@/lib/content/types';

/*
 * Seeds the DB from content/vocab/*.json and carries Dev's progress over from
 * the old imported items. Safe to run again (same result).
 *
 *   new items   → upserted by content_id (the stable id in the JSON files)
 *   old items   → is_active = FALSE (never deleted)
 *   progress    → old item Dev studied ──match (article + normalised german)──▶ new item:
 *                   review state copied (the more advanced state wins),
 *                   mistakes moved, mission steps re-pointed
 *   no match    → the old item stays ACTIVE as a "legacy" review, so nothing is lost
 */

export const CONTENT_FILES = ['a1.json', 'a2.json', 'b1.json', 'ch.json'];

const TOPIC_TITLES: Record<string, string> = {
  alltag: 'Everyday life', person: 'About me', familie: 'Family', wohnen: 'Home & housing', essen: 'Food & drink',
  einkaufen: 'Shopping', verkehr: 'Getting around', reisen: 'Travel', arbeit: 'Work', uni: 'University',
  schule: 'School & learning', gesundheit: 'Health', behörden: 'Offices & paperwork', geld: 'Money',
  freizeit: 'Free time', kommunikation: 'Talking & writing', medien: 'Phone & media', zeit: 'Time',
  wetter: 'Weather', natur: 'Nature', kleidung: 'Clothes', körper: 'Body', gefühle: 'Feelings',
  gesellschaft: 'Society', grammatik: 'Small words (grammar)',
};
const TOPIC_ORDER = Object.keys(TOPIC_TITLES);
/** New units get unit_order 1000+ so they never clash with the old ones. */
const UNIT_ORDER_BASE = 1000;

export function loadContentFiles(dir = path.join(process.cwd(), 'content', 'vocab')): VocabEntry[] {
  const out: VocabEntry[] = [];
  for (const f of CONTENT_FILES) {
    const p = path.join(dir, f);
    if (fs.existsSync(p)) out.push(...(JSON.parse(fs.readFileSync(p, 'utf8')) as VocabEntry[]));
  }
  return out;
}

/** Hand-written moves for broken old cards: "der Tasche" → "die Tasche" (content/vocab/legacy-fixes.json). */
export function loadLegacyFixes(dir = path.join(process.cwd(), 'content', 'vocab')): Record<string, string> {
  const p = path.join(dir, 'legacy-fixes.json');
  if (!fs.existsSync(p)) return {};
  return (JSON.parse(fs.readFileSync(p, 'utf8')) as { moves?: Record<string, string> }).moves ?? {};
}

export function contentVersion(entries: VocabEntry[], fixes: Record<string, string> = loadLegacyFixes()): string {
  const extra = Object.keys(fixes).length ? JSON.stringify(fixes) : '';
  return crypto.createHash('sha1').update(JSON.stringify(entries) + extra).digest('hex').slice(0, 16);
}

export interface SyncReport {
  version: string;
  contentItems: number;
  inserted: number;
  updated: number;
  oldItems: number;
  oldStudied: number;
  matched: number;
  /** Which old card moved to which new word in this run. */
  moved: { from: string; to: string }[];
  statesCopied: number;
  mistakesMoved: number;
  missionsUpdated: number;
  unmatchedKeptActive: { id: number; german: string; status: string }[];
  deactivated: number;
}

const STATUS_RANK: Record<string, number> = { unseen: 0, learning: 1, fast_tracked: 2, mastered: 3 };

interface MemRow {
  item_id: number;
  status: string;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  next_review_at: string | null;
  mistake_count: number;
  is_saved: boolean;
  last_reviewed_at: string | null;
}

/** Which of two review states is further along? (status, then interval, then repetitions) */
export function moreAdvanced(a: MemRow, b: MemRow): MemRow {
  const ra = STATUS_RANK[a.status] ?? 0;
  const rb = STATUS_RANK[b.status] ?? 0;
  if (ra !== rb) return ra > rb ? a : b;
  if (Number(a.interval_days) !== Number(b.interval_days)) return Number(a.interval_days) > Number(b.interval_days) ? a : b;
  return Number(a.repetitions) >= Number(b.repetitions) ? a : b;
}

/** "die Ecke" → { article: 'die', german: 'Ecke' }. */
export function splitGermanText(text: string): { article: string | null; german: string } {
  const m = text.trim().match(/^(der|die|das)\s+(.+)$/i);
  return m ? { article: m[1].toLowerCase(), german: m[2].trim() } : { article: null, german: text.trim() };
}

export async function syncContent(
  db: DbClient,
  entries: VocabEntry[],
  opts: { now?: Date; legacyFixes?: Record<string, string> } = {}
): Promise<SyncReport> {
  const fixes = opts.legacyFixes ?? loadLegacyFixes();
  const version = contentVersion(entries, fixes);
  const tx = db.mode === 'pglite';
  if (tx) await db.exec('BEGIN');
  try {
    const report = await runSync(db, entries, version, fixes);
    if (tx) await db.exec('COMMIT');
    // Today's mission was built from the old word list: rebuild it if it hasn't been started.
    const { resetTodayMissionIfUntouched } = await import('@/lib/mission/store');
    await resetTodayMissionIfUntouched(db, opts.now);
    return report;
  } catch (e) {
    if (tx) await db.exec('ROLLBACK');
    throw e;
  }
}

async function runSync(
  db: DbClient,
  entries: VocabEntry[],
  version: string,
  fixes: Record<string, string>
): Promise<SyncReport> {
  // ---- 1. Units: one per (level, first topic) ----
  const unitKey = (e: VocabEntry) => `${e.level}|${e.topics[0] ?? 'alltag'}`;
  const unitIds = new Map<string, number>();
  for (const key of [...new Set(entries.map(unitKey))]) {
    const [level, topic] = key.split('|');
    const order = UNIT_ORDER_BASE + Math.max(0, TOPIC_ORDER.indexOf(topic));
    const r = await db.query<{ id: number }>(
      `INSERT INTO curriculum_units (cefr_level, unit_order, title, hindi_subtitle, summary, source_pdf, unlocked)
       VALUES ($1, $2, $3, '', $4, 'content/vocab', TRUE)
       ON CONFLICT (cefr_level, unit_order) DO UPDATE SET title = EXCLUDED.title, summary = EXCLUDED.summary
       RETURNING id`,
      [level, order, TOPIC_TITLES[topic] ?? topic, `Goethe ${level} words: ${TOPIC_TITLES[topic] ?? topic}`]
    );
    unitIds.set(key, r.rows[0].id);
  }

  // ---- 2. Upsert all content items in one statement ----
  const before = await db.query<{ cnt: string }>(`SELECT COUNT(*)::text AS cnt FROM lexicon_items WHERE content_id IS NOT NULL`);
  const rows = entries.map((e) => ({
    content_id: e.id,
    unit_id: unitIds.get(unitKey(e)),
    item_type: e.pos === 'phrase' ? 'phrase' : 'word',
    german_text: e.article ? `${e.article} ${e.german}` : e.german,
    article_or_pos: e.article ? `${e.article} (noun)` : e.pos,
    plural_form: e.plural ?? '',
    english_meaning: e.english,
    hindi_bridge_note: e.hindi_bridge,
    hindi_devanagari: e.hindi,
    example_sentence_de: e.example_de,
    example_sentence_en: e.example_en,
    frequency_rank: e.rank,
    source_pdf: e.source,
    normalized_key: `content:${e.id}`,
    pos: e.pos,
    topics: e.topics,
    ch_note: e.ch_note,
    verb_forms: e.forms ?? [],
    example_form: e.example_form ?? '',
  }));
  await db.query(
    `INSERT INTO lexicon_items (content_id, unit_id, item_type, german_text, article_or_pos, plural_form, english_meaning,
       hindi_bridge_note, hindi_devanagari, example_sentence_de, example_sentence_en, frequency_rank, source_pdf,
       normalized_key, pos, topics, ch_note, verb_forms, example_form, is_active, is_legacy)
     SELECT x.content_id, x.unit_id, x.item_type, x.german_text, x.article_or_pos, x.plural_form, x.english_meaning,
       x.hindi_bridge_note, x.hindi_devanagari, x.example_sentence_de, x.example_sentence_en, x.frequency_rank, x.source_pdf,
       x.normalized_key, x.pos, x.topics, x.ch_note, x.verb_forms, x.example_form, TRUE, FALSE
     FROM jsonb_to_recordset($1::jsonb) AS x(content_id text, unit_id int, item_type text, german_text text,
       article_or_pos text, plural_form text, english_meaning text, hindi_bridge_note text, hindi_devanagari text,
       example_sentence_de text, example_sentence_en text, frequency_rank int, source_pdf text, normalized_key text,
       pos text, topics jsonb, ch_note text, verb_forms jsonb, example_form text)
     ON CONFLICT (content_id) DO UPDATE SET
       unit_id = EXCLUDED.unit_id, item_type = EXCLUDED.item_type, german_text = EXCLUDED.german_text,
       article_or_pos = EXCLUDED.article_or_pos, plural_form = EXCLUDED.plural_form,
       english_meaning = EXCLUDED.english_meaning, hindi_bridge_note = EXCLUDED.hindi_bridge_note,
       hindi_devanagari = EXCLUDED.hindi_devanagari, example_sentence_de = EXCLUDED.example_sentence_de,
       example_sentence_en = EXCLUDED.example_sentence_en, frequency_rank = EXCLUDED.frequency_rank,
       source_pdf = EXCLUDED.source_pdf, pos = EXCLUDED.pos, topics = EXCLUDED.topics, ch_note = EXCLUDED.ch_note,
       verb_forms = EXCLUDED.verb_forms, example_form = EXCLUDED.example_form, is_active = TRUE, is_legacy = FALSE`,
    [JSON.stringify(rows)]
  );
  const inserted = entries.length - Number(before.rows[0]?.cnt ?? 0);

  // Content ids that disappeared from the files (a later edit): inactive unless studied (then legacy)
  const ids = entries.map((e) => e.id);
  await db.query(
    `UPDATE lexicon_items l
     SET is_active = COALESCE(x.studied, FALSE), is_legacy = COALESCE(x.studied, FALSE)
     FROM (SELECT l2.id, (m.status IS NOT NULL AND m.status <> 'unseen') AS studied
           FROM lexicon_items l2 LEFT JOIN user_memory_state m ON m.item_id = l2.id
           WHERE l2.content_id IS NOT NULL AND NOT (l2.content_id = ANY($1::text[]))) x
     WHERE l.id = x.id`,
    [ids]
  );

  // ---- 3. New item lookup by match key ----
  const newItems = await db.query<{ id: number; content_id: string; german_text: string; source_pdf: string }>(
    `SELECT id, content_id, german_text, source_pdf FROM lexicon_items WHERE content_id IS NOT NULL AND is_active`
  );
  const byKey = new Map<string, number>();
  const byLemma = new Map<string, number[]>();
  const byLoose = new Map<string, number[]>();
  const SOURCE_PREF = ['goethe-a1', 'goethe-a2', 'goethe-b1', 'ch-layer'];
  const sorted = [...newItems.rows].sort((a, b) => SOURCE_PREF.indexOf(a.source_pdf) - SOURCE_PREF.indexOf(b.source_pdf));
  for (const n of sorted) {
    const { article, german } = splitGermanText(n.german_text);
    const k = matchKey(german, article);
    if (!byKey.has(k)) byKey.set(k, n.id);
    const u = looseKey(german, article);
    byLoose.set(u, [...(byLoose.get(u) ?? []), n.id]);
    const lk = matchKey(german, null);
    byLemma.set(lk, [...(byLemma.get(lk) ?? []), n.id]);
  }

  // ---- 4. Old items Dev studied ----
  const old = await db.query<{
    id: number; german_text: string; is_active: boolean; status: string | null; mistakes: string; ease_factor: number; interval_days: number;
    repetitions: number; next_review_at: string | null; mistake_count: number; is_saved: boolean | null; last_reviewed_at: string | null;
  }>(
    `SELECT l.id, l.german_text, l.is_active, m.status, m.ease_factor, m.interval_days, m.repetitions, m.next_review_at,
            m.mistake_count, m.is_saved, m.last_reviewed_at,
            (SELECT COUNT(*) FROM mistakes x WHERE x.item_id = l.id)::text AS mistakes
     FROM lexicon_items l LEFT JOIN user_memory_state m ON m.item_id = l.id
     WHERE l.content_id IS NULL AND COALESCE(l.source_pdf, '') <> 'friday'`
  );
  // Only old items that are still active: not migrated yet (first run) or kept as legacy.
  // A migrated item is inactive; copying it again would overwrite newer reviews.
  const studied = old.rows.filter(
    (o) => o.is_active && ((o.status && o.status !== 'unseen') || o.is_saved || Number(o.mistakes) > 0)
  );

  const mapping = new Map<number, number>(); // old id → new id
  const unmatched: SyncReport['unmatchedKeptActive'] = [];
  const moved: SyncReport['moved'] = [];
  const germanById = new Map(newItems.rows.map((n) => [n.id, n.german_text]));
  for (const o of studied) {
    const { article, german } = splitGermanText(o.german_text);
    const fix = fixes[o.german_text.trim()];
    const fixed = fix ? splitGermanText(fix) : null;
    // A hand-written fix wins; if its target word is missing, the normal matching decides.
    let target = (fixed ? byKey.get(matchKey(fixed.german, fixed.article)) : undefined) ?? byKey.get(matchKey(german, article));
    const loose = byLoose.get(looseKey(german, article)) ?? [];
    // An old card without umlauts ("die Kuche"): only if exactly one new word can be meant.
    if (!target && loose.length === 1 && !/[äöü]/i.test(german)) target = loose[0];
    if (!target && !article) {
      const cands = byLemma.get(matchKey(german, null)) ?? [];
      if (cands.length === 1) target = cands[0]; // old item stored without its article
    }
    if (target) {
      mapping.set(o.id, target);
      moved.push({ from: o.german_text, to: germanById.get(target)! });
    } else unmatched.push({ id: o.id, german: o.german_text, status: o.status ?? (o.is_saved ? 'saved' : 'mistakes only') });
  }

  // ---- 5. Copy review states (more advanced wins if several old items map to one new) ----
  let statesCopied = 0;
  const targetState = new Map<number, MemRow>();
  const existing = await db.query<MemRow>(
    `SELECT * FROM user_memory_state WHERE item_id = ANY($1::int[])`,
    [[...new Set(mapping.values())]]
  );
  for (const r of existing.rows) targetState.set(Number(r.item_id), r);
  for (const o of studied) {
    const target = mapping.get(o.id);
    if (!target || !o.status) continue;
    const incoming: MemRow = {
      item_id: target, status: o.status, ease_factor: o.ease_factor, interval_days: o.interval_days,
      repetitions: o.repetitions, next_review_at: o.next_review_at, mistake_count: o.mistake_count,
      is_saved: Boolean(o.is_saved), last_reviewed_at: o.last_reviewed_at,
    };
    const cur = targetState.get(target);
    const best = cur ? { ...moreAdvanced(cur, incoming) } : incoming;
    best.item_id = target;
    best.mistake_count = Math.max(Number(cur?.mistake_count ?? 0), Number(incoming.mistake_count ?? 0));
    best.is_saved = Boolean(cur?.is_saved) || incoming.is_saved;
    targetState.set(target, best);
  }
  for (const s of targetState.values()) {
    await db.query(
      `INSERT INTO user_memory_state (item_id, status, ease_factor, interval_days, repetitions, next_review_at, mistake_count, is_saved, last_reviewed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (item_id) DO UPDATE SET status = EXCLUDED.status, ease_factor = EXCLUDED.ease_factor,
         interval_days = EXCLUDED.interval_days, repetitions = EXCLUDED.repetitions, next_review_at = EXCLUDED.next_review_at,
         mistake_count = EXCLUDED.mistake_count, is_saved = EXCLUDED.is_saved, last_reviewed_at = EXCLUDED.last_reviewed_at,
         updated_at = NOW()`,
      [s.item_id, s.status, s.ease_factor, s.interval_days, s.repetitions, s.next_review_at, s.mistake_count, s.is_saved, s.last_reviewed_at]
    );
    statesCopied += 1;
  }

  // ---- 6. Move mistakes (merge counts if the new item already has that mistake type) ----
  let mistakesMoved = 0;
  for (const [oldId, newId] of mapping) {
    const ms = await db.query<{ id: number; mistake_type: string; count: number; last_seen: string; first_seen: string }>(
      `SELECT id, mistake_type, count, last_seen, first_seen FROM mistakes WHERE item_id = $1`,
      [oldId]
    );
    for (const m of ms.rows) {
      const key = `item:${newId}:${m.mistake_type}`;
      const clash = await db.query<{ id: number }>(`SELECT id FROM mistakes WHERE mistake_key = $1`, [key]);
      if (clash.rows[0]) {
        await db.query(
          `UPDATE mistakes SET count = count + $1, last_seen = GREATEST(last_seen, $2), first_seen = LEAST(first_seen, $3) WHERE id = $4`,
          [m.count, m.last_seen, m.first_seen, clash.rows[0].id]
        );
        await db.query(`DELETE FROM mistakes WHERE id = $1`, [m.id]); // merged into the row above, count kept
      } else {
        await db.query(`UPDATE mistakes SET item_id = $1, mistake_key = $2 WHERE id = $3`, [newId, key, m.id]);
      }
      mistakesMoved += 1;
    }
  }

  for (const [oldId, newId] of mapping) {
    await db.query(`UPDATE mistake_events SET item_id = $1 WHERE item_id = $2`, [newId, oldId]);
  }

  // ---- 7. Re-point saved missions (learning steps live there) ----
  let missionsUpdated = 0;
  if (mapping.size) {
    const missions = await db.query<{ id: number; steps_json: { word?: { itemId: number }; itemId?: number | null }[] }>(
      `SELECT id, steps_json FROM missions`
    );
    for (const m of missions.rows) {
      let changed = false;
      const steps = (m.steps_json ?? []).map((s) => {
        const out = { ...s };
        if (s.word && mapping.has(s.word.itemId)) {
          out.word = { ...s.word, itemId: mapping.get(s.word.itemId)! };
          changed = true;
        }
        if (typeof s.itemId === 'number' && mapping.has(s.itemId)) {
          out.itemId = mapping.get(s.itemId)!;
          changed = true;
        }
        return out;
      });
      if (changed) {
        await db.query(`UPDATE missions SET steps_json = $1::jsonb, updated_at = NOW() WHERE id = $2`, [JSON.stringify(steps), m.id]);
        missionsUpdated += 1;
      }
    }
  }

  // ---- 8. Old items: inactive, except studied ones without a match (kept as legacy reviews) ----
  const keep = unmatched.map((u) => u.id);
  const deact = await db.query<{ id: number }>(
    `UPDATE lexicon_items SET is_active = FALSE, is_legacy = FALSE
     WHERE content_id IS NULL AND COALESCE(source_pdf, '') <> 'friday' AND NOT (id = ANY($1::int[])) AND is_active RETURNING id`,
    [keep]
  );
  await db.query(`UPDATE lexicon_items SET is_active = TRUE, is_legacy = TRUE WHERE id = ANY($1::int[])`, [keep]);

  const report: SyncReport = {
    version,
    contentItems: entries.length,
    inserted: Math.max(0, inserted),
    updated: entries.length - Math.max(0, inserted),
    oldItems: old.rows.length,
    oldStudied: studied.length,
    matched: mapping.size,
    moved,
    statesCopied,
    mistakesMoved,
    missionsUpdated,
    unmatchedKeptActive: unmatched,
    deactivated: deact.rows.length,
  };
  await db.query(
    `INSERT INTO content_meta (key, value) VALUES ('content_version', $1), ('last_sync_report', $2)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [version, JSON.stringify(report)]
  );
  return report;
}

/** Runs the sync only when the JSON files changed since the last run. */
export async function syncContentIfChanged(db: DbClient): Promise<SyncReport | null> {
  const entries = loadContentFiles();
  if (entries.length === 0) return null;
  const v = contentVersion(entries);
  const cur = await db.query<{ value: string }>(`SELECT value FROM content_meta WHERE key = 'content_version'`);
  if (cur.rows[0]?.value === v) return null;
  // Validation must pass before anything is seeded.
  const { validateAll } = await import('@/lib/content/validate');
  const problems = validateAll(entries);
  if (problems.length) {
    console.error(`[content] NOT synced: ${problems.length} invalid entries in content/vocab (first: ${problems[0].id}: ${problems[0].errors.join(', ')})`);
    return null;
  }
  return syncContent(db, entries);
}
