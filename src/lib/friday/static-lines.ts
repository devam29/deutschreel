import type { AiFailure } from '@/lib/ai/gateway';
import type { ChatMode } from './types';

/* What Friday says without the AI: no key, budget used up, or Gemini unavailable. */

/** Said once, the first time a cap is hit. */
export const CAP_NOTICE: Partial<Record<AiFailure, string>> = {
  'daily-cap':
    "That's all my AI calls for today. I'll stick to my short notes until tomorrow, your mission works as always. Bis morgen!",
  'monthly-cap':
    "We've used up this month's AI budget. I'm back to my short notes until the 1st. Reviews, words and grammar all still work.",
};

export function offlineLine(mode: ChatMode, reason: AiFailure): string {
  if (reason === 'no-key') {
    return "I'm in offline mode: there is no Gemini key, so I can only give you my short notes.";
  }
  if (reason === 'daily-cap') return 'Still resting until tomorrow. Practise something from your mission and come back.';
  if (reason === 'monthly-cap') return 'Still resting until the 1st. The missions don\'t need me, off you go.';
  switch (mode) {
    case 'roleplay':
      return "I lost my line for a second. Send that again?";
    case 'write-check':
      return "I couldn't check that just now. Your text is still here, try again in a moment.";
    default:
      return "I can't think straight just now. Try again in a moment.";
  }
}
