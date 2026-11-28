import { NextRequest, NextResponse } from 'next/server';
import { getGeminiClient } from '@/lib/gemini';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { text?: string };
    const text = body.text?.trim();
    if (!text) {
      return NextResponse.json({ error: 'Text is required for speech synthesis.' }, { status: 400 });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return NextResponse.json({ audioBase64: null, mode: 'browser' });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-preview-tts',
      contents: [
        {
          role: 'user',
          parts: [{ text: text.slice(0, 400) }],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });

    const inline = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
    if (!inline?.data) {
      return NextResponse.json({ audioBase64: null, mode: 'browser' });
    }

    return NextResponse.json({
      audioBase64: inline.data,
      mimeType: inline.mimeType || 'audio/wav',
      mode: 'studio',
    });
  } catch {
    // Gracefully fall back to native de-DE Web Speech API
    return NextResponse.json({ audioBase64: null, mode: 'browser' });
  }
}
