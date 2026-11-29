import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { ensureDbReady } from '@/db/client';
import { extractJsonObject, GEMINI_FLASH_MODEL } from '@/lib/gemini';
import { aiCall, thinkingFor } from '@/lib/ai/gateway';
import { requireLogin } from '@/lib/auth/guard';

interface SpeakRequestBody {
  scenario?: {
    level: string;
    title: string;
    partnerName: string;
    partnerRole: string;
    setting: string;
    register: string;
  };
  history?: { role: string; text: string }[];
  userMessage?: string;
  audioBase64?: string;
  audioMimeType?: string;
}

function buildLocalSpeakFallback(
  scenario: NonNullable<SpeakRequestBody['scenario']>,
  userMessage: string,
  unlockedWords: string[]
) {
  const lower = userMessage.toLowerCase();
  const usedHinglish =
    /\b(ek|kya|haan|nahi|please|need|want|reschedule|coffee|ticket|late|sorry|bhai|yaar)\b/i.test(
      lower
    );

  let germanReply =
    scenario.register === 'Sie'
      ? 'Sehr gern! Wie kann ich Ihnen heute weiterhelfen?'
      : 'Klar, kein Problem! Erzähl mal, wie läuft es heute bei dir?';
  let englishMeaning =
    scenario.register === 'Sie'
      ? 'Very gladly! How can I help you further today?'
      : 'Sure, no problem! Tell me, how is your day going?';
  let hindiMeaning =
    scenario.register === 'Sie'
      ? 'बिल्कुल! आज मैं आपकी और क्या मदद कर सकता हूँ?'
      : 'बिलकुल, कोई दिक्कत नहीं! बताओ, आज तुम्हारा दिन कैसा चल रहा है?';
  let gentleCorrection = '';
  let hinglishRescueTip =
    'Try replying with a short V2 sentence — e.g., "Heute habe ich Zeit" or "Ich möchte bitte..."';

  if (lower.includes('kaffee') || lower.includes('coffee') || lower.includes('tee') || lower.includes('wasser')) {
    germanReply = 'Gern! Einen Kaffee mit Milch? Möchten Sie hier trinken oder zum Mitnehmen?';
    englishMeaning = 'Gladly! A coffee with milk? Would you like to drink here or to go?';
    hindiMeaning = 'बिल्कुल! दूध वाली कॉफ़ी? आप यहाँ पिएँगे या पैक करवाएँगे?';
    if (usedHinglish) {
      gentleCorrection = 'Ich möchte bitte einen Kaffee zum Mitnehmen.';
      hinglishRescueTip = 'Great rescue! For "ek coffee", use masculine Akkusativ: "einen Kaffee, bitte".';
    }
  } else if (lower.includes('zug') || lower.includes('ticket') || lower.includes('gleis') || lower.includes('train') || lower.includes('late') || lower.includes('spät')) {
    germanReply = 'Kein Problem! Der nächste Zug fährt von Gleis vier ab. Haben Sie schon eine Fahrkarte?';
    englishMeaning = 'No problem! The next train departs from platform four. Do you already have a ticket?';
    hindiMeaning = 'कोई बात नहीं! अगली ट्रेन प्लेटफ़ॉर्म चार से छूटती है। क्या आपके पास टिकट है?';
    if (usedHinglish) {
      gentleCorrection = 'Entschuldigung, ich brauche eine Fahrkarte zum Hauptbahnhof.';
      hinglishRescueTip = 'Remember: "ticket" = die Fahrkarte / das Ticket, and "late" = Verspätung haben!';
    }
  } else if (lower.includes('meeting') || lower.includes('termin') || lower.includes('reschedule') || lower.includes('projekt') || lower.includes('stand')) {
    germanReply =
      scenario.register === 'Sie'
        ? 'Verstanden, vielen Dank für das Update! Passt Ihnen morgen um zehn Uhr?'
        : 'Super, danke fürs Update! Wollen wir morgen um zehn weitermachen?';
    englishMeaning = 'Understood, thanks for the update! Does tomorrow at 10 work for you?';
    hindiMeaning = 'समझ गया, अपडेट के लिए धन्यवाद! क्या कल दस बजे ठीक रहेगा?';
    if (usedHinglish) {
      gentleCorrection = 'Könnten wir das Meeting bitte auf morgen verschieben?';
      hinglishRescueTip = 'For "reschedule", use "verschieben" at the end: "Könnten wir den Termin verschieben?"';
    }
  } else if (usedHinglish) {
    gentleCorrection = `Ich möchte das auf Deutsch sagen: "${userMessage.replace(/ek/gi, 'ein')}"`;
    hinglishRescueTip =
      'Awesome job keeping the flow going with Hinglish!';
  }

  return {
    userTranscript: userMessage,
    germanReply,
    englishMeaning,
    hindiMeaning,
    hinglishRescueTip,
    gentleCorrection,
    grammarMistakeLogged: Boolean(gentleCorrection),
    unlockedVocabUsed: unlockedWords.slice(0, 8),
    mode: 'local-fallback' as const,
  };
}

/** AI reply: up to 30 seconds. */
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json()) as SpeakRequestBody;
    const { scenario, history, userMessage, audioBase64, audioMimeType } = body;

    if (!scenario) {
      return NextResponse.json({ error: 'Scenario details are required.' }, { status: 400 });
    }
    if (!userMessage?.trim() && !audioBase64) {
      return NextResponse.json(
        { error: 'Please speak into the microphone or type a message first.' },
        { status: 400 }
      );
    }

    const db = await ensureDbReady();

    // Fetch unlocked vocabulary from Postgres so Gemini constrains its German strictly to familiar words!
    const vocabRes = await db.query<{ german_text: string; english_meaning: string }>(`
      SELECT l.german_text, l.english_meaning
      FROM (SELECT * FROM lexicon_items WHERE is_active) l
      JOIN user_memory_state m ON m.item_id = l.id
      WHERE m.status IN ('learning', 'fast_tracked', 'mastered')
      ORDER BY m.updated_at DESC
      LIMIT 120
    `);

    const unlockedWords = vocabRes.rows.map((r) => r.german_text);

    /** Offline reply: no key, budget used up, or Gemini unavailable. */
    const offlineReply = async () => {
      const fallback = buildLocalSpeakFallback(
        scenario,
        userMessage?.trim() || 'Hallo, ich möchte kurz sprechen.',
        unlockedWords
      );
      if (fallback.gentleCorrection) {
        await db.query(
          `INSERT INTO speaking_mistakes (scenario_title, cefr_level, user_utterance, natural_german, grammar_note_hindi)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            scenario.title,
            scenario.level,
            fallback.userTranscript,
            fallback.gentleCorrection,
            fallback.hinglishRescueTip,
          ]
        );
      }
      await db.query(`UPDATE user_stats SET xp = xp + 15, updated_at = NOW() WHERE id = 1`);
      return NextResponse.json(fallback);
    };

    const transcript = (history ?? [])
      .slice(-8)
      .map((m) => `${m.role === 'partner' ? scenario.partnerName : 'Learner'}: ${m.text}`)
      .join('\n');

    const vocabConstraint =
      unlockedWords.length > 0
        ? `CONSTRAIN YOUR GERMAN VOCABULARY primarily to words the learner has already unlocked in their database: [${unlockedWords.join(', ')}] plus essential glue words (ich, du, Sie, wir, der, die, das, ein, eine, ist, sind, haben, und, aber, oder, bitte, danke, ja, nein).`
        : `Keep vocabulary ultra-gentle A1.1 German so the learner never feels overwhelmed.`;

    const prompt = `You are ${scenario.partnerName} (${scenario.partnerRole}) in a live ${scenario.level} German voice conversation set in "${scenario.setting}" using "${scenario.register}" register.
The learner is a native Hindi speaker rebuilding German from zero.
${vocabConstraint}
They are WELCOME to mix English or Hinglish rescue words whenever they freeze (e.g., "Ich brauche ek ticket" or "Kann ich please reschedule").

Conversation so far:
${transcript}
${userMessage?.trim() ? `Learner said: "${userMessage.trim()}"` : 'Listen to the attached audio clip from the learner and transcribe what they said in userTranscript.'}

Return valid JSON with:
- userTranscript: what the learner said (exact transcription if audio was attached, or their message)
- germanReply: natural, concise reply in 1-2 short German sentences using mostly their unlocked words
- englishMeaning: clean English translation of germanReply
- hindiMeaning: clean Devanagari Hindi translation of germanReply
- hinglishRescueTip: warm Hinglish hint translating any stuck English/Hinglish word or nudging what to say next
- gentleCorrection: natural German version of what the learner tried to say IF there was a grammar/article/verb-order mistake or Hinglish rescue word (otherwise empty string)
- grammarRuleHindi: if gentleCorrection is non-empty, a 1-line Hindi grammar parallel explaining the fix (e.g. V2 rule, Akkusativ einen, weil verb-final).`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (audioBase64) {
      parts.push({
        inlineData: {
          mimeType: audioMimeType || 'audio/webm',
          data: audioBase64,
        },
      });
    }
    parts.push({ text: prompt });

    type SpeakData = {
      userTranscript?: string;
      germanReply?: string;
      englishMeaning?: string;
      hindiMeaning?: string;
      hinglishRescueTip?: string;
      gentleCorrection?: string;
      grammarRuleHindi?: string;
    };
    const answer = await aiCall<SpeakData>(db, {
      mode: 'speak',
      models: [GEMINI_FLASH_MODEL],
      maxOutputTokens: 2048,
      timeoutMs: 30_000,
      parse: (res) => {
        const parsed = extractJsonObject<SpeakData>(res.text, {});
        return parsed.germanReply ? parsed : null;
      },
      request: (model) => ({
      contents: { parts },
      config: {
        maxOutputTokens: 2048,
        thinkingConfig: thinkingFor(model, 'small'),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            userTranscript: { type: Type.STRING },
            germanReply: { type: Type.STRING },
            englishMeaning: { type: Type.STRING },
            hindiMeaning: { type: Type.STRING },
            hinglishRescueTip: { type: Type.STRING },
            gentleCorrection: { type: Type.STRING },
            grammarRuleHindi: { type: Type.STRING },
          },
          // Without this the model may leave out the reply itself.
          required: ['userTranscript', 'germanReply', 'englishMeaning', 'hindiMeaning', 'hinglishRescueTip', 'gentleCorrection', 'grammarRuleHindi'],
        },
      },
      }),
    });
    if (!answer.ok) return await offlineReply();
    const data = answer.value;

    const finalTranscript = data.userTranscript || userMessage?.trim() || '(Voice message)';
    let grammarMistakeLogged = false;

    if (data.gentleCorrection && data.gentleCorrection.trim().length > 2) {
      await db.query(
        `INSERT INTO speaking_mistakes (scenario_title, cefr_level, user_utterance, natural_german, grammar_note_hindi)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          scenario.title,
          scenario.level,
          finalTranscript,
          data.gentleCorrection.trim(),
          data.grammarRuleHindi || data.hinglishRescueTip || '',
        ]
      );
      grammarMistakeLogged = true;
    }

    await db.query(`UPDATE user_stats SET xp = xp + 20, updated_at = NOW() WHERE id = 1`);

    return NextResponse.json({
      userTranscript: finalTranscript,
      germanReply: data.germanReply || 'Sehr gut! Erzählen Sie mir gern noch ein bisschen mehr.',
      englishMeaning: data.englishMeaning || 'Very good! Please tell me a bit more.',
      hindiMeaning: data.hindiMeaning || 'बहुत बढ़िया! थोड़ा और बताइए।',
      hinglishRescueTip: data.hinglishRescueTip || '',
      gentleCorrection: data.gentleCorrection || '',
      grammarRuleHindi: data.grammarRuleHindi || '',
      grammarMistakeLogged,
      unlockedVocabCount: unlockedWords.length,
      mode: 'gemini',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not generate roleplay response.' },
      { status: 500 }
    );
  }
}
