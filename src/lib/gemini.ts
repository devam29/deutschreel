import { GoogleGenAI } from '@google/genai';

/** Set in .env.local (step 4: newest stable Flash on Dev's key). Fallback only if unset. */
export const GEMINI_FLASH_MODEL =
  process.env.GEMINI_FLASH_MODEL || 'gemini-3.8-flash';
export const GEMINI_PRO_MODEL =
  process.env.GEMINI_PRO_MODEL || 'gemini-2.5-pro';

export function hasGeminiKey(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

export function getGeminiClient(): GoogleGenAI | null {
  if (!hasGeminiKey()) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
  });
}

export function extractJsonObject<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}
