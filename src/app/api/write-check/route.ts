import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { ensureDbReady } from '@/db/client';
import {
  extractJsonObject,
  GEMINI_FLASH_MODEL,
  getGeminiClient,
} from '@/lib/gemini';

function buildLocalWriteFeedback(myGerman: string) {
  const upgrades: { before: string; after: string; whyHindi: string }[] = [];
  let natural = myGerman.trim();

  if (/\bich bin gut\b/i.test(natural)) {
    natural = natural.replace(/\bich bin gut\b/gi, 'mir geht es gut');
    upgrades.push({
      before: 'Ich bin gut',
      after: 'Mir geht es gut',
      whyHindi: 'जर्मन में "I am fine" के लिए "Mir geht es gut" बोलते हैं — "Ich bin gut" का मतलब "मैं अच्छा इंसान हूँ" लगता है!',
    });
  }
  if (/\bein Kaffee\b/i.test(natural)) {
    natural = natural.replace(/\bein Kaffee\b/gi, 'einen Kaffee');
    upgrades.push({
      before: 'ein Kaffee',
      after: 'einen Kaffee',
      whyHindi: 'der Kaffee पुल्लिंग (masculine) है, इसलिए जब वह ऑब्जेक्ट बनता है (पीना/चाहना), तो "ein" बदलकर "einen" हो जाता है।',
    });
  }
  if (/\bweil ich habe\b/i.test(natural)) {
    natural = natural.replace(/\bweil ich habe\s+([^.!?]+)/gi, 'weil ich $1 habe');
    upgrades.push({
      before: 'weil ich habe ...',
      after: 'weil ich ... habe',
      whyHindi: 'हिंदी सुपरपावर! "weil" (क्योंकि) के बाद क्रिया बिल्कुल हिंदी की तरह वाक्य के सबसे आख़िर में जाती है।',
    });
  }

  if (upgrades.length === 0) {
    upgrades.push({
      before: natural.slice(0, 48),
      after: `Heute ${natural.charAt(0).toLowerCase()}${natural.slice(1)}`,
      whyHindi: 'वाक्य की शुरुआत समय ("Heute" / "Aktuell") से करने पर जर्मन ज़्यादा स्वाभाविक लगती है — बस क्रिया को सीट #2 पर रखें!',
    });
  }

  const workplaceB1German = `Kurzes Update zu heute: ${natural} Sobald es Neuigkeiten gibt, halte ich das Team auf dem Laufenden.`;

  return {
    naturalGerman: natural,
    workplaceB1German,
    hindiExplanation:
      'बहुत बढ़िया कोशिश! आपका संदेश बिल्कुल साफ़ है। ऊपर दिए गए "Natural German" और "B1 Workplace" रूप को 0.75x पर सुनें — लाइव Gemini AI फ़ीडबैक के लिए .env.local में GEMINI_API_KEY जोड़ें।',
    upgradedPhrases: upgrades,
    mode: 'local-coach' as const,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      myGerman?: string;
      promptTitle?: string;
      level?: string;
    };

    const myGerman = body.myGerman?.trim();
    if (!myGerman) {
      return NextResponse.json(
        { error: 'Write 1 to 2 short German sentences first.' },
        { status: 400 }
      );
    }

    const promptTitle = body.promptTitle || 'My day in 2 sentences';
    const level = body.level || 'A1.1';
    const db = await ensureDbReady();
    const ai = getGeminiClient();

    let result: {
      naturalGerman: string;
      workplaceB1German: string;
      hindiExplanation: string;
      upgradedPhrases: { before: string; after: string; whyHindi: string }[];
      mode: 'gemini' | 'local-coach';
    };

    if (ai) {
      const prompt = `You are a warm German writing coach for a native Hindi speaker rebuilding German (${level} → B1 workplace).
Daily micro-journal prompt: "${promptTitle}"
Learner's German ("My German"): "${myGerman}"

Evaluate their 2 sentences and return valid JSON:
- naturalGerman: natural everyday German version of what they wrote (warm, accurate, close to their level)
- workplaceB1German: how a polished B1/B2 coworker in a German office would express this same idea naturally
- hindiExplanation: encouraging 2-sentence explanation in Hindi/Hinglish using clear Hindi grammar parallels (e.g. V2 verb seat, weil verb-final like हिंदी क्योंकि, Akkusativ einen, Sie/आप vs du/तुम)
- upgradedPhrases: 1 to 3 crisp before → after phrase upgrades with a "whyHindi" explanation.`;

      const response = await ai.models.generateContent({
        model: GEMINI_FLASH_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              naturalGerman: { type: Type.STRING },
              workplaceB1German: { type: Type.STRING },
              hindiExplanation: { type: Type.STRING },
              upgradedPhrases: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    before: { type: Type.STRING },
                    after: { type: Type.STRING },
                    whyHindi: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = extractJsonObject<Partial<typeof result>>(response.text, {});
      result = {
        naturalGerman: parsed.naturalGerman || myGerman,
        workplaceB1German: parsed.workplaceB1German || parsed.naturalGerman || myGerman,
        hindiExplanation:
          parsed.hindiExplanation || 'शाबाश! आपका वाक्य स्पष्ट और स्वाभाविक है।',
        upgradedPhrases: Array.isArray(parsed.upgradedPhrases) ? parsed.upgradedPhrases : [],
        mode: 'gemini',
      };
    } else {
      result = buildLocalWriteFeedback(myGerman);
    }

    const saved = await db.query<{ id: number; created_at: string }>(
      `INSERT INTO journal_entries (
         prompt_title, cefr_level, my_german, natural_german,
         workplace_b1_german, hindi_explanation, upgraded_phrases_json
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)
       RETURNING id, created_at::text`,
      [
        promptTitle,
        level,
        myGerman,
        result.naturalGerman,
        result.workplaceB1German,
        result.hindiExplanation,
        JSON.stringify(result.upgradedPhrases),
      ]
    );

    await db.query(`UPDATE user_stats SET xp = xp + 30, updated_at = NOW() WHERE id = 1`);

    return NextResponse.json({
      id: `journal-${saved.rows[0].id}`,
      createdAt: new Date(saved.rows[0].created_at).toLocaleDateString(),
      promptTitle,
      level,
      myGerman,
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not analyze your journal entry.' },
      { status: 500 }
    );
  }
}
