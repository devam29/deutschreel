import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sendApiError(res: Response, err: unknown, fallbackMsg: string): void {
  const message =
    err instanceof Error && err.message ? err.message : fallbackMsg;
  const status = message.includes('GEMINI_API_KEY')
    ? 503
    : message.includes('429') || message.includes('RESOURCE_EXHAUSTED')
      ? 429
      : 500;
  res.status(status).json({ error: message });
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // 1. Health endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, hasGeminiKey: Boolean(process.env.GEMINI_API_KEY) });
  });

  // 2. My Syllabus PDF Importer — Native Gemini PDF Understanding -> Playable Reel Cards
  app.post('/api/syllabus/import', async (req: Request, res: Response) => {
    try {
      const { fileName, base64Pdf, targetLevel } = req.body as {
        fileName?: string;
        base64Pdf?: string;
        targetLevel?: string;
      };

      if (!fileName || !base64Pdf || typeof base64Pdf !== 'string') {
        res.status(400).json({ error: 'Please upload a valid German course PDF file.' });
        return;
      }

      const safeLevel =
        targetLevel && ['A1.1', 'A1.2', 'A2.1', 'A2.2/B1'].includes(targetLevel)
          ? targetLevel
          : 'A1.1';

      const ai = getAiClient();
      const prompt = `You are DeutschReel's German curriculum designer for a native Hindi speaker rebuilding forgotten German (${safeLevel}).
Read the attached German course PDF ("${fileName}").
Extract the most practical vocabulary words, real-life example sentences, and grammar patterns directly from this PDF.
Create 6 playable micro-learning cards with authentic Hindi (Devanagari) and Hinglish memory bridges:
- 2 cards of kind "hindi-bridge" (connect German vocabulary or grammar patterns to Hindi cognates, sounds, or sentence structures like verb-final order)
- 1 card of kind "listen-feel" (a natural 3-line dialogue using phrases from the PDF)
- 1 card of kind "sentence-lego" (a practical German sentence from the PDF broken into 4 to 7 word tiles, plus a shuffled version)
- 1 card of kind "workplace-survival" (a practical daily/workplace phrase from the PDF shown in both formal "Sie (आप)" and casual "du (तुम)")
- 1 card of kind "ear-check" (a short spoken German sentence from the PDF with 3 English+Hindi meaning options, exactly 1 correct)

Rules:
- Keep German accurate, idiomatic, and grounded in the PDF content.
- Make every Hindi bridge intuitive, warm, and genuinely helpful for a native Hindi speaker.
- Populate vocabulary array on every card with key German words + Devanagari Hindi + Hinglish + English.
- Return valid JSON matching the schema.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: 'application/pdf',
                data: base64Pdf,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              cards: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    kind: { type: Type.STRING },
                    topicTitle: { type: Type.STRING },
                    title: { type: Type.STRING },
                    audioText: { type: Type.STRING },
                    lowBatteryTakeaway: { type: Type.STRING },
                    vocabulary: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          de: { type: Type.STRING },
                          hindi: { type: Type.STRING },
                          hinglish: { type: Type.STRING },
                          en: { type: Type.STRING },
                          article: { type: Type.STRING },
                        },
                      },
                    },
                    // listen-feel
                    sceneLabel: { type: Type.STRING },
                    lines: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          speaker: { type: Type.STRING },
                          de: { type: Type.STRING },
                          en: { type: Type.STRING },
                          hindi: { type: Type.STRING },
                        },
                      },
                    },
                    culturalTip: { type: Type.STRING },
                    // hindi-bridge
                    germanTerm: { type: Type.STRING },
                    hindiAnchor: { type: Type.STRING },
                    hinglishAnchor: { type: Type.STRING },
                    englishMeaning: { type: Type.STRING },
                    bridgeExplanation: { type: Type.STRING },
                    exampleGerman: { type: Type.STRING },
                    exampleHindi: { type: Type.STRING },
                    exampleEnglish: { type: Type.STRING },
                    bridgeType: { type: Type.STRING },
                    // sentence-lego
                    promptEnglish: { type: Type.STRING },
                    promptHindi: { type: Type.STRING },
                    targetTiles: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    scrambledTiles: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    grammarNudge: { type: Type.STRING },
                    // workplace-survival
                    situation: { type: Type.STRING },
                    formalSie: {
                      type: Type.OBJECT,
                      properties: {
                        de: { type: Type.STRING },
                        hindi: { type: Type.STRING },
                        hinglish: { type: Type.STRING },
                        en: { type: Type.STRING },
                        contextNote: { type: Type.STRING },
                      },
                    },
                    casualDu: {
                      type: Type.OBJECT,
                      properties: {
                        de: { type: Type.STRING },
                        hindi: { type: Type.STRING },
                        hinglish: { type: Type.STRING },
                        en: { type: Type.STRING },
                        contextNote: { type: Type.STRING },
                      },
                    },
                    // ear-check
                    spokenGerman: { type: Type.STRING },
                    transcriptHint: { type: Type.STRING },
                    hindiEcho: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          en: { type: Type.STRING },
                          hindi: { type: Type.STRING },
                          isCorrect: { type: Type.BOOLEAN },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const rawCards = Array.isArray(parsed.cards) ? parsed.cards : [];
      const packId = `pdf-${Date.now()}`;

      const normalizedCards = rawCards
        .filter((c: Record<string, unknown>) =>
          ['listen-feel', 'hindi-bridge', 'sentence-lego', 'workplace-survival', 'ear-check'].includes(
            String(c.kind)
          )
        )
        .map((c: Record<string, unknown>, idx: number) => ({
          ...c,
          id: `${packId}-card-${idx + 1}`,
          level: safeLevel,
          topicId: `pdf-topic-${packId}`,
          topicTitle: String(c.topicTitle || fileName.replace(/\.pdf$/i, '')),
          source: 'pdf',
          pdfTitle: fileName,
          durationSec: 20,
          vocabulary: Array.isArray(c.vocabulary) ? c.vocabulary : [],
        }));

      res.json({
        packId,
        summary:
          parsed.summary ||
          `Extracted ${normalizedCards.length} playable cards with Hindi bridges from ${fileName}.`,
        cards: normalizedCards,
      });
    } catch (err) {
      sendApiError(res, err, 'Could not analyze PDF with Gemini.');
    }
  });

  // 3. Speak AI Voice Roleplay (allows English/Hinglish rescue words when stuck)
  app.post('/api/speak/reply', async (req: Request, res: Response) => {
    try {
      const { scenario, history, userMessage } = req.body as {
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
      };

      if (!scenario || !userMessage || !userMessage.trim()) {
        res.status(400).json({ error: 'Please say or type a message first.' });
        return;
      }

      const ai = getAiClient();
      const transcript = (history ?? [])
        .slice(-8)
        .map((m) => `${m.role === 'partner' ? scenario.partnerName : 'Learner'}: ${m.text}`)
        .join('\n');

      const prompt = `You are ${scenario.partnerName} (${scenario.partnerRole}) in a ${scenario.level} German voice roleplay set in "${scenario.setting}" using "${scenario.register}" register.
The learner is a native Hindi speaker rebuilding German from scratch. They are ALLOWED to mix English or Hinglish rescue words when they get stuck (e.g., "Ich brauche ek ticket" or "Kann ich please reschedule").
Conversation so far:
${transcript}
Learner just said: "${userMessage}"

Respond warmly in-character in natural, concise ${scenario.level}-appropriate German (1 to 2 short sentences so it feels snappy to listen to).
Also provide:
- englishMeaning: clean English translation of your German reply
- hindiMeaning: clean Devanagari Hindi translation of your German reply
- hinglishRescueTip: if the learner used English/Hinglish rescue words or hesitated, warmly show the natural German word for those stuck parts in Hinglish (otherwise give a 1-line encouraging tip for what to say next)
- gentleCorrection: natural German version of what the learner tried to say (only if helpful, otherwise empty string).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              germanReply: { type: Type.STRING },
              englishMeaning: { type: Type.STRING },
              hindiMeaning: { type: Type.STRING },
              hinglishRescueTip: { type: Type.STRING },
              gentleCorrection: { type: Type.STRING },
            },
          },
        },
      });

      const data = JSON.parse((response.text ?? '{}').trim());
      res.json(data);
    } catch (err) {
      sendApiError(res, err, 'Could not generate roleplay response.');
    }
  });

  // 4. Read & Listen — Craft Graded Story strictly from user's unlocked words
  app.post('/api/read/generate', async (req: Request, res: Response) => {
    try {
      const { unlockedWords, level } = req.body as {
        unlockedWords?: string[];
        level?: string;
      };

      if (!Array.isArray(unlockedWords) || unlockedWords.length < 4) {
        res.status(400).json({
          error: 'Unlock at least 4 German words in the Feed to craft a custom story.',
        });
        return;
      }

      const ai = getAiClient();
      const wordList = unlockedWords.slice(0, 60).join(', ');

      const prompt = `Write a delightful, ultra-short graded German story (5 to 6 sentences) for a native Hindi speaker at ${level || 'A1.1'} level.
CRITICAL CONSTRAINT: Build the story primarily from ONLY these unlocked German words: [${wordList}], plus essential glue words (ich, du, Sie, er, sie, der, die, das, ein, eine, ist, sind, und, aber, in, am, mit, nicht, ja, nein).
Do NOT introduce obscure vocabulary outside this list.
Provide a natural English title, German title, a warm 1-sentence Hindi intro, sentence-by-sentence English & Devanagari Hindi meanings, and a glossary of the key words used.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              germanTitle: { type: Type.STRING },
              hindiIntro: { type: Type.STRING },
              sentences: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    de: { type: Type.STRING },
                    en: { type: Type.STRING },
                    hindi: { type: Type.STRING },
                  },
                },
              },
              glossary: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    de: { type: Type.STRING },
                    hindi: { type: Type.STRING },
                    hinglish: { type: Type.STRING },
                    en: { type: Type.STRING },
                    article: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const data = JSON.parse((response.text ?? '{}').trim());
      res.json({
        ...data,
        id: `ai-story-${Date.now()}`,
        level: level || 'A1.1',
        readTimeLabel: '1 min read',
        requiredWords: unlockedWords.slice(0, 8),
        isCustomAi: true,
      });
    } catch (err) {
      sendApiError(res, err, 'Could not generate a custom graded story.');
    }
  });

  // 5. Write — 2-Sentence Daily Micro-Journal ("My German" vs "Natural German")
  app.post('/api/write/feedback', async (req: Request, res: Response) => {
    try {
      const { myGerman, promptTitle, level } = req.body as {
        myGerman?: string;
        promptTitle?: string;
        level?: string;
      };

      if (!myGerman || !myGerman.trim()) {
        res.status(400).json({ error: 'Write 1 to 2 short German sentences first.' });
        return;
      }

      const ai = getAiClient();
      const prompt = `You are a warm German writing coach for a native Hindi speaker (${level || 'A1.1'}).
Daily micro-journal prompt: "${promptTitle || 'My day in 2 sentences'}"
Learner's German ("My German"): "${myGerman.trim()}"

Give encouraging, crisp side-by-side feedback:
- naturalGerman: How a friendly native German speaker would naturally write those exact 2 sentences (keep it close to their level, not overly academic).
- hindiExplanation: A concise, encouraging 2-sentence explanation in Hinglish/Hindi explaining what worked well and the 1-2 key tweaks (e.g. verb position, article, or natural phrasing).
- upgradedPhrases: 1 to 3 short before -> after upgrades with a quick Hinglish "whyHindi" tip.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              naturalGerman: { type: Type.STRING },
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

      const data = JSON.parse((response.text ?? '{}').trim());
      res.json(data);
    } catch (err) {
      sendApiError(res, err, 'Could not analyze your journal entry.');
    }
  });

  // 6. German TTS Endpoint (Gemini 3.8 Flash Lite TTS -> complete WAV base64)
  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      const { text } = req.body as { text?: string };
      if (!text || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.json({ audioBase64: null, mode: 'browser' });
        return;
      }

      const ttsAi = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.trim().slice(0, 400),
              },
            ],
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
        res.json({ audioBase64: null, mode: 'browser' });
        return;
      }

      res.json({
        audioBase64: inline.data,
        mimeType: inline.mimeType || 'audio/wav',
        mode: 'studio',
      });
    } catch {
      // Gracefully signal client to use native de-DE Web Speech API
      res.json({ audioBase64: null, mode: 'browser' });
    }
  });

  // Vite dev middleware vs production static assets
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DeutschReel server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start DeutschReel server:', err);
  process.exit(1);
});
