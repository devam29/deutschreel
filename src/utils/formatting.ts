/**
 * Human-friendly formatting for PDF source badges and German noun gender color-coding.
 */

export type GermanGender = 'der' | 'die' | 'das' | null;

export function detectGermanGender(
  germanText: string,
  articleOrPos?: string
): GermanGender {
  const combined = `${articleOrPos || ''} ${germanText || ''}`.trim().toLowerCase();
  const match = combined.match(/\b(der|die|das)\b/);
  if (match) return match[1] as GermanGender;
  return null;
}

export function genderBadgeClass(gender: GermanGender): string {
  if (gender === 'der') return 'gender-der';
  if (gender === 'die') return 'gender-die';
  if (gender === 'das') return 'gender-das';
  return '';
}

export function formatFriendlySource(sourcePdf: string | null | undefined): string {
  if (!sourcePdf) return 'DeutschReel Core';
  const lower = sourcePdf.toLowerCase();
  if (lower.startsWith('starter-')) return 'Core Syllabus';
  if (lower === 'expand-to-b1') return 'B1 Workplace Bridge';
  if (lower.includes('goethe_a1')) return 'Goethe A1 Official';
  if (lower.includes('goethe_a2')) return 'Goethe A2 Official';
  if (lower.includes('grammatik_aktiv')) return 'Grammatik aktiv A1–B1';
  if (lower.includes('wortschatz_a2')) return 'Wortschatz A2–C1';
  if (lower.includes('german_3_1807') || lower === 'a2.1_script.pdf') return 'ETH A2.1 Script';
  if (lower.includes('german 1 fs 25')) return 'ETH A1.1 Script';
  if (lower.includes('rep_fu') || lower.includes('test_hs24')) return 'ETH A1.1 Exam Prep';
  if (lower.includes('adjektiven')) return 'ETH A1 Adjectives';
  if (lower.includes('cat-1')) return 'ETH A1 Vocab Sheet';
  if (lower.includes('fruits_and_veg')) return 'ETH Food & Produce';
  if (lower.includes('bestimmter')) return 'ETH Articles Guide';
  if (lower.includes('modal_verb')) return 'ETH Modal Verbs';
  if (lower.includes('kasus')) return 'ETH Kasus Table';
  if (lower.includes('praepos')) return 'ETH Prepositions';
  if (lower.includes('imperativ')) return 'ETH Imperativ';
  if (lower.includes('negation')) return 'ETH Negation';
  if (lower.includes('w-fragen')) return 'ETH W-Fragen';
  if (lower.includes('unregelmaessige')) return 'ETH Irregular Verbs';
  if (lower.includes('regelmaess')) return 'ETH Regular Verbs';
  if (lower.includes('modified_gender')) return 'ETH Gender Rules';
  if (lower.includes('uebersetzung')) return 'ETH Translation Pack';
  if (lower.includes('monate')) return 'ETH Months & Places';
  if (lower.includes('alphabet')) return 'ETH Greetings & Basics';

  return sourcePdf
    .replace(/^(A1\.1|A1\.2|A2\.1|A2\.2|B1)[_-]+/i, '')
    .replace(/\.docx?\.pdf$|\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28);
}

/**
 * Cleans up raw PDF prompt strings like "From A2.1_german_3_1807_skript.pdf"
 * so users always see warm, human-friendly text.
 */
export function cleanDisplayMeaning(meaning: string, fallbackSource?: string | null): string {
  if (!meaning) return 'Tap audio to hear it in context';
  if (/^From\s+.+\.pdf$/i.test(meaning.trim()) || /^Course sentence \(/i.test(meaning.trim())) {
    const badge = formatFriendlySource(fallbackSource);
    return `Practice sentence from ${badge} — listen & build the German word order`;
  }
  return meaning
    .replace(/\s*\([A-Za-z0-9_.\s-]+\.pdf\)/gi, '')
    .replace(/—\s*official Goethe example/i, '· Official Goethe example')
    .trim();
}
