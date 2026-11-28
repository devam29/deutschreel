import type { ReelCard, WordGloss } from '@/types';
import { cleanDisplayMeaning, formatFriendlySource } from '@/utils/formatting';

export interface DbLexiconJoinedRow {
  id: number;
  unit_id: number;
  cefr_level: string;
  unit_order: number;
  unit_title: string;
  item_type: 'word' | 'phrase' | 'sentence' | 'dialogue';
  german_text: string;
  article_or_pos: string;
  plural_form: string;
  english_meaning: string;
  hindi_bridge_note: string;
  hindi_devanagari: string;
  hinglish_anchor: string;
  example_sentence_de: string;
  example_sentence_en: string;
  example_sentence_hi: string;
  workplace_variant_de: string;
  casual_variant_de: string;
  audio_ssml: string;
  frequency_rank: number;
  source_pdf: string | null;
  status: 'unseen' | 'learning' | 'fast_tracked' | 'mastered' | null;
  ease_factor: number | null;
  interval_days: number | null;
  next_review_at: string | null;
  mistake_count: number | null;
  is_saved: boolean | null;
}

export type FeedBucket = 'active' | 'memory-unlock' | 'srs-review';

function deterministicShuffle(words: string[], seed: number): string[] {
  const arr = [...words];
  let s = seed + 17;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = s % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  // Ensure scrambled order differs from target if possible
  if (arr.length > 1 && arr.every((w, i) => w === words[i])) {
    [arr[0], arr[arr.length - 1]] = [arr[arr.length - 1], arr[0]];
  }
  return arr;
}

function splitIntoTiles(sentence: string): string[] {
  const raw = sentence
    .replace(/[„“”"]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (raw.length <= 7) return raw;
  // Group long sentences into 5-6 ergonomic chunks so 1-tap tiles stay crisp on mobile
  const chunks: string[] = [];
  const step = Math.ceil(raw.length / 6);
  for (let i = 0; i < raw.length; i += step) {
    chunks.push(raw.slice(i, i + step).join(' '));
  }
  return chunks;
}

function buildVocabGloss(row: DbLexiconJoinedRow): WordGloss[] {
  const articleMatch = row.article_or_pos.match(/^(der|die|das)\b/i);
  const cleanWord = row.german_text.replace(/^(der|die|das)\s+/i, '').trim();
  return [
    {
      de: cleanWord || row.german_text,
      hindi: row.hindi_devanagari || row.hindi_bridge_note.slice(0, 32),
      hinglish: row.hinglish_anchor || row.english_meaning,
      en: row.english_meaning,
      article: articleMatch ? articleMatch[1].toLowerCase() : undefined,
    },
  ];
}

export function mapLexiconRowToReelCard(
  row: DbLexiconJoinedRow,
  bucket: FeedBucket,
  distractors: DbLexiconJoinedRow[],
  lowBatteryMode: boolean,
  indexInBatch: number
): ReelCard {
  const level = (row.cefr_level === 'A2.2' || row.cefr_level === 'B1'
    ? row.cefr_level
    : row.cefr_level) as ReelCard['level'];

  const isPdf = Boolean(
    row.source_pdf &&
      !row.source_pdf.startsWith('starter-') &&
      row.source_pdf !== 'expand-to-b1'
  );

  const base = {
    id: `item-${row.id}`,
    itemId: row.id,
    unitId: row.unit_id,
    feedBucket: bucket,
    memoryStatus: (row.status || 'unseen') as
      | 'unseen'
      | 'learning'
      | 'fast_tracked'
      | 'mastered',
    intervalDays: Number(row.interval_days ?? 0),
    mistakeCount: Number(row.mistake_count ?? 0),
    level,
    topicId: `unit-${row.unit_id}`,
    topicTitle: row.unit_title,
    source: (isPdf ? 'pdf' : 'starter') as 'starter' | 'pdf',
    pdfTitle: isPdf ? formatFriendlySource(row.source_pdf) : undefined,
    durationSec: lowBatteryMode ? 15 : 22,
    vocabulary: buildVocabGloss(row),
    audioText: row.example_sentence_de || row.german_text,
    lowBatteryTakeaway: `${row.german_text} = ${row.hindi_devanagari || cleanDisplayMeaning(row.english_meaning, row.source_pdf)}`,
  };

  // In Low-Battery Mode: ONLY audio recognition (ear-check) and 1-tap tile (sentence-lego) cards!
  let chosenKind: ReelCard['kind'];
  if (lowBatteryMode) {
    chosenKind = indexInBatch % 2 === 0 ? 'ear-check' : 'sentence-lego';
  } else if (bucket === 'memory-unlock') {
    // Rapid recognition checks from upcoming A1.2/A2.1 units
    chosenKind = indexInBatch % 2 === 0 ? 'ear-check' : 'hindi-bridge';
  } else if (row.item_type === 'dialogue') {
    chosenKind = 'listen-feel';
  } else if (row.item_type === 'sentence') {
    chosenKind =
      indexInBatch % 3 === 0
        ? 'sentence-lego'
        : indexInBatch % 3 === 1
          ? 'workplace-survival'
          : 'ear-check';
  } else {
    // Words & phrases rotate across Hindi Bridge, Workplace Survival, Sentence Lego & Ear Check
    const cycle: ReelCard['kind'][] = [
      'hindi-bridge',
      'workplace-survival',
      'sentence-lego',
      'ear-check',
    ];
    chosenKind = cycle[indexInBatch % cycle.length];
  }

  if (chosenKind === 'ear-check') {
    const wrongPool = distractors
      .filter((d) => d.id !== row.id && d.english_meaning !== row.english_meaning)
      .slice(0, 2);

    const fallbackWrongs = [
      { id: 'fb-1', en: 'I will call you tomorrow evening.', hindi: 'मैं तुम्हें कल शाम फ़ोन करूँगा।' },
      { id: 'fb-2', en: 'The train arrives at platform five.', hindi: 'ट्रेन प्लेटफ़ॉर्म पाँच पर पहुँचती है।' },
    ];

    const optionsRaw = [
      {
        id: `opt-correct-${row.id}`,
        en: row.example_sentence_en || row.english_meaning,
        hindi: row.example_sentence_hi || row.hindi_devanagari || row.hinglish_anchor,
        isCorrect: true,
      },
      ...(wrongPool.length >= 2
        ? wrongPool.map((w, i) => ({
            id: `opt-wrong-${row.id}-${i}`,
            en: w.example_sentence_en || w.english_meaning,
            hindi: w.example_sentence_hi || w.hindi_devanagari || w.hinglish_anchor,
            isCorrect: false,
          }))
        : fallbackWrongs.map((w) => ({ ...w, isCorrect: false }))),
    ];

    // Deterministic rotation of options
    const shift = row.id % optionsRaw.length;
    const options = [
      ...optionsRaw.slice(shift),
      ...optionsRaw.slice(0, shift),
    ];

    return {
      ...base,
      kind: 'ear-check',
      title:
        bucket === 'memory-unlock'
          ? `Memory Unlock: ${row.german_text}`
          : `Ear Check: ${row.german_text}`,
      spokenGerman: row.example_sentence_de || row.german_text,
      transcriptHint: `${row.cefr_level} · ${row.article_or_pos || 'German'} · ${row.hinglish_anchor}`,
      hindiEcho: `${row.hindi_devanagari} — ${row.hindi_bridge_note}`,
      options,
    };
  }

  if (chosenKind === 'sentence-lego') {
    const sentence = (row.example_sentence_de || row.german_text).trim();
    const targetTiles = splitIntoTiles(sentence);
    const scrambledTiles = deterministicShuffle(targetTiles, row.id);

    return {
      ...base,
      kind: 'sentence-lego',
      title: `Build It: ${row.german_text.length > 48 ? row.german_text.slice(0, 48) + '…' : row.german_text}`,
      promptEnglish: cleanDisplayMeaning(row.example_sentence_en || row.english_meaning, row.source_pdf),
      promptHindi: row.example_sentence_hi && !row.example_sentence_hi.includes('.pdf')
        ? row.example_sentence_hi
        : row.hindi_devanagari || 'सही क्रम में जर्मन वाक्य बनाएँ',
      targetTiles,
      scrambledTiles,
      grammarNudge: row.hindi_bridge_note.replace(/from\s+\S+\.pdf/gi, `from ${formatFriendlySource(row.source_pdf)}`),
    };
  }

  if (chosenKind === 'workplace-survival') {
    return {
      ...base,
      kind: 'workplace-survival',
      title: `Sie vs du: ${row.german_text}`,
      situation: `${row.unit_title} — ${row.english_meaning} (${row.hindi_devanagari})`,
      formalSie: {
        de: row.workplace_variant_de || row.example_sentence_de || row.german_text,
        hindi: row.example_sentence_hi || row.hindi_devanagari,
        hinglish: row.hinglish_anchor,
        en: row.example_sentence_en || row.english_meaning,
        contextNote: 'Use Sie (आप) with managers, clients, doctors, and German offices.',
      },
      casualDu: {
        de: row.casual_variant_de || row.example_sentence_de || row.german_text,
        hindi: row.example_sentence_hi || row.hindi_devanagari,
        hinglish: row.hinglish_anchor,
        en: row.example_sentence_en || row.english_meaning,
        contextNote: 'Use du (तुम) with teammates, friends, and casual Berlin cafés.',
      },
    };
  }

  if (chosenKind === 'listen-feel') {
    const parts = row.german_text.split(/\s+[—–-]\s+/).filter(Boolean);
    const lines =
      parts.length >= 2
        ? [
            {
              speaker: 'Partner',
              de: parts[0],
              en: row.english_meaning.split(/\s+[—–-]\s+/)[0] || row.english_meaning,
              hindi: row.hindi_devanagari.split(/\s+[—–-]\s+/)[0] || row.hindi_devanagari,
            },
            {
              speaker: 'You',
              de: parts[1],
              en: row.english_meaning.split(/\s+[—–-]\s+/)[1] || row.example_sentence_en,
              hindi: row.hindi_devanagari.split(/\s+[—–-]\s+/)[1] || row.example_sentence_hi,
            },
          ]
        : [
            {
              speaker: 'Berlin Local',
              de: row.german_text,
              en: row.english_meaning,
              hindi: row.hindi_devanagari,
            },
            {
              speaker: 'Follow-up',
              de: row.example_sentence_de || row.workplace_variant_de,
              en: row.example_sentence_en,
              hindi: row.example_sentence_hi,
            },
          ];

    return {
      ...base,
      kind: 'listen-feel',
      title: row.unit_title,
      sceneLabel: `${row.cefr_level} · Real-life Dialogue`,
      lines,
      culturalTip: row.hindi_bridge_note,
    };
  }

  // Default: hindi-bridge
  const termWithPlural = row.plural_form
    ? `${row.german_text} (Pl. ${row.plural_form})`
    : row.german_text;

  return {
    ...base,
    kind: 'hindi-bridge',
    title:
      bucket === 'memory-unlock'
        ? `Memory Unlock: ${row.german_text}`
        : `Hindi Bridge: ${row.german_text}`,
    germanTerm: termWithPlural,
    hindiAnchor: row.hindi_devanagari || row.hinglish_anchor,
    hinglishAnchor: row.hinglish_anchor || row.article_or_pos,
    englishMeaning: `${row.english_meaning}${row.article_or_pos ? ` · ${row.article_or_pos}` : ''}`,
    bridgeExplanation: row.hindi_bridge_note,
    exampleGerman: row.example_sentence_de || row.german_text,
    exampleHindi: row.example_sentence_hi || row.hindi_devanagari,
    exampleEnglish: row.example_sentence_en || row.english_meaning,
    bridgeType: 'cognate',
  };
}
