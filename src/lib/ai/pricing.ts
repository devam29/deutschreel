import fs from 'node:fs';
import path from 'node:path';

/*
 * Estimated cost of a Gemini call in US dollars. All prices live in
 * content/friday/pricing.json so they can be updated without touching code.
 */

interface Price {
  input: number; // USD per 1M tokens
  output: number; // USD per 1M tokens, thinking tokens included
}

interface PriceFile {
  models: Record<string, (Price & { from: string })[]>;
  unknownModel: Price;
}

export const PRICING_FILE = path.join(process.cwd(), 'content', 'friday', 'pricing.json');

/** Used only if the file is missing or broken: deliberately high, so the budget errs on the safe side. */
const FALLBACK: Price = { input: 3, output: 15 };

function readPrices(): PriceFile | null {
  try {
    return JSON.parse(fs.readFileSync(PRICING_FILE, 'utf8')) as PriceFile;
  } catch (e) {
    console.error('[ai] cannot read content/friday/pricing.json:', e instanceof Error ? e.message : e);
    return null;
  }
}

/** Price of `model` on `day` ('YYYY-MM-DD'): the newest entry that has started. */
export function priceFor(model: string, day: string, file: PriceFile | null = readPrices()): Price {
  if (!file) return FALLBACK;
  const started = (file.models[model] ?? [])
    .filter((p) => p.from <= day)
    .sort((a, b) => b.from.localeCompare(a.from));
  return started[0] ?? file.unknownModel ?? FALLBACK;
}

export function costUsd(model: string, day: string, inputTokens: number, outputTokens: number): number {
  const p = priceFor(model, day);
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
}
