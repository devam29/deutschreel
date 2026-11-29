import { NextRequest, NextResponse } from 'next/server';
import { ensureDbReady } from '@/db/client';
import { aiCall } from '@/lib/ai/gateway';
import { toPlayableAudio } from '@/lib/ai/wav';
import { hasGeminiKey } from '@/lib/gemini';
import { requireLogin } from '@/lib/auth/guard';

const TTS_MODEL = 'gemini-2.5-flash-preview-tts';

/** Studio voice: up to 15 seconds. */
export const maxDuration = 30;

/*
 * Studio voice for words and sentences. It costs money per play, so it goes
 * through the AI meter (own daily limit). Any failure → { audioBase64: null }
 * and the browser's free German voice takes over (see src/utils/audio.ts).
 */
export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  const browserVoice = () => NextResponse.json({ audioBase64: null, mode: 'browser' });
  try {
    const body = (await req.json()) as { text?: string };
    const text = body.text?.trim().slice(0, 400);
    if (!text) {
      return NextResponse.json({ error: 'Text is required for speech synthesis.' }, { status: 400 });
    }
    if (!hasGeminiKey()) return browserVoice();

    const db = await ensureDbReady();
    const answer = await aiCall<{ data: string; mimeType: string }>(db, {
      mode: 'voice',
      models: [TTS_MODEL],
      // 25 audio tokens per second, roughly 12 characters per second.
      maxOutputTokens: text.length * 3 + 100,
      timeoutMs: 15_000,
      parse: (res) => {
        const inline = res.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        return inline?.data ? { data: inline.data, mimeType: inline.mimeType || 'audio/wav' } : null;
      },
      request: () => ({
        contents: [{ role: 'user', parts: [{ text }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } },
        },
      }),
    });
    if (!answer.ok) return browserVoice();

    const audio = toPlayableAudio(answer.value.data, answer.value.mimeType);
    return NextResponse.json({
      audioBase64: audio.data,
      mimeType: audio.mimeType,
      mode: 'studio',
    });
  } catch {
    // Gracefully fall back to native de-DE Web Speech API
    return browserVoice();
  }
}
