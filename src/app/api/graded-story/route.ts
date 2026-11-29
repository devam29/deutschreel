import { NextRequest, NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { ensureDbReady } from '@/db/client';
import { extractJsonObject, GEMINI_FLASH_MODEL } from '@/lib/gemini';
import { aiCall, thinkingFor } from '@/lib/ai/gateway';
import { requireLogin } from '@/lib/auth/guard';

interface DbWordRow {
  german_text: string;
  article_or_pos: string;
  english_meaning: string;
  hindi_devanagari: string;
  hinglish_anchor: string;
  example_sentence_de: string;
  example_sentence_en: string;
  example_sentence_hi: string;
}

/** Writing a story takes up to 90 seconds. */
export const maxDuration = 120;

export async function POST(req: NextRequest) {
  const denied = await requireLogin(req);
  if (denied) return denied;
  try {
    const body = (await req.json().catch(() => ({}))) as {
      level?: string;
    };

    const db = await ensureDbReady();

    // 1. Pull 90% pool from learning / fast_tracked / mastered rows
    const knownRes = await db.query<DbWordRow>(`
      SELECT l.german_text, l.article_or_pos, l.english_meaning,
             l.hindi_devanagari, l.hinglish_anchor,
             l.example_sentence_de, l.example_sentence_en, l.example_sentence_hi
      FROM (SELECT * FROM lexicon_items WHERE is_active) l
      JOIN user_memory_state m ON m.item_id = l.id
      WHERE m.status IN ('learning', 'fast_tracked', 'mastered')
      ORDER BY m.updated_at DESC
      LIMIT 45
    `);

    // If user is brand-new with <6 known rows, supplement from Unit 1 starter rows
    let knownWords = knownRes.rows;
    if (knownWords.length < 6) {
      const unit1Res = await db.query<DbWordRow>(`
        SELECT l.german_text, l.article_or_pos, l.english_meaning,
               l.hindi_devanagari, l.hinglish_anchor,
               l.example_sentence_de, l.example_sentence_en, l.example_sentence_hi
        FROM (SELECT * FROM lexicon_items WHERE is_active) l
        JOIN curriculum_units u ON u.id = l.unit_id
        WHERE u.cefr_level = 'A1.1'
        ORDER BY l.frequency_rank ASC
        LIMIT 18
      `);
      knownWords = [...knownWords, ...unit1Res.rows];
    }

    // 2. Pull 10% new stretch context words (unseen)
    const newRes = await db.query<DbWordRow>(`
      SELECT l.german_text, l.article_or_pos, l.english_meaning,
             l.hindi_devanagari, l.hinglish_anchor,
             l.example_sentence_de, l.example_sentence_en, l.example_sentence_hi
      FROM (SELECT * FROM lexicon_items WHERE is_active) l
      LEFT JOIN user_memory_state m ON m.item_id = l.id
      WHERE COALESCE(m.status, 'unseen') = 'unseen'
      ORDER BY l.frequency_rank ASC
      LIMIT 5
    `);

    const targetLevel = body.level || 'A1.1';

    let storyData: {
      title: string;
      germanTitle: string;
      hindiIntro: string;
      sentences: { de: string; en: string; hindi: string }[];
      glossary: { de: string; hindi: string; hinglish: string; en: string; article?: string }[];
      newContextWords: string[];
    };

    let usedAi = false;
    {
      const knownList = knownWords.map((w) => w.german_text).join(', ');
      const stretchList = newRes.rows.map((w) => `${w.german_text} (${w.english_meaning})`).join(', ');

      const prompt = `Write a warm, engaging 2-minute graded German story (8 to 10 natural sentences) for a native Hindi speaker at ${targetLevel} level.
VOCABULARY RATIO CONSTRAINT:
- 90% of content words MUST come from the learner's known Postgres database rows: [${knownList}], plus basic glue words (ich, du, Sie, er, sie, wir, der, die, das, ein, eine, ist, sind, hat, und, aber, mit, in, am, nicht, ja, nein).
- 10% (2 to 3 words) should gently weave in these NEW context words so the learner absorbs them naturally: [${stretchList}].

Return valid JSON with title, germanTitle, hindiIntro (1 warm sentence in Hindi/Hinglish), sentences (array of {de, en, hindi}), glossary (the 12 most useful words at most, with Devanagari hindi, hinglish, en, article), and newContextWords (array of the 2-3 new German words introduced).`;

      const answer = await aiCall<Partial<typeof storyData>>(db, {
        mode: 'story',
        models: [GEMINI_FLASH_MODEL],
        maxOutputTokens: 10_000,
        timeoutMs: 90_000,
        parse: (res) => {
          const p = extractJsonObject<Partial<typeof storyData>>(res.text, {});
          return Array.isArray(p.sentences) && p.sentences.length > 0 ? p : null;
        },
        request: (model) => ({
        contents: prompt,
        config: {
          maxOutputTokens: 10_000,
          thinkingConfig: thinkingFor(model, 'off'),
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
              newContextWords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['title', 'germanTitle', 'hindiIntro', 'sentences', 'glossary', 'newContextWords'],
          },
        },
        }),
      });

      if (answer.ok) {
      usedAi = true;
      const parsed = answer.value;
      storyData = {
        title: parsed.title || 'A Morning in Berlin',
        germanTitle: parsed.germanTitle || 'Ein Morgen in Berlin',
        hindiIntro:
          parsed.hindiIntro ||
          'यह कहानी आपके 90% अनलॉक किए गए शब्दों और 10% नए संदर्भ शब्दों से बनी है।',
        sentences: Array.isArray(parsed.sentences) && parsed.sentences.length > 0
          ? parsed.sentences
          : knownWords.slice(0, 6).map((w) => ({
              de: w.example_sentence_de,
              en: w.example_sentence_en,
              hindi: w.example_sentence_hi,
            })),
        glossary: Array.isArray(parsed.glossary) ? parsed.glossary : [],
        newContextWords: Array.isArray(parsed.newContextWords)
          ? parsed.newContextWords
          : newRes.rows.slice(0, 3).map((w) => w.german_text),
      };
    } else {
      // No key, budget used up, or Gemini unavailable.
      // High-craft local 90/10 graded story composer built directly from user's DB rows!
      const knownSentences = knownWords
        .filter((w) => w.example_sentence_de)
        .slice(0, 6)
        .map((w) => ({
          de: w.example_sentence_de,
          en: w.example_sentence_en,
          hindi: w.example_sentence_hi || w.hindi_devanagari,
        }));

      const stretchSentences = newRes.rows
        .filter((w) => w.example_sentence_de)
        .slice(0, 2)
        .map((w) => ({
          de: w.example_sentence_de,
          en: `${w.example_sentence_en} (New context word: ${w.german_text})`,
          hindi: `${w.example_sentence_hi || w.hindi_devanagari} (नया शब्द: ${w.german_text})`,
        }));

      const allGlossary = [...knownWords.slice(0, 6), ...newRes.rows.slice(0, 2)].map((w) => {
        const artMatch = w.article_or_pos.match(/^(der|die|das)\b/i);
        return {
          de: w.german_text.replace(/^(der|die|das)\s+/i, '').trim(),
          hindi: w.hindi_devanagari || w.english_meaning,
          hinglish: w.hinglish_anchor || w.english_meaning,
          en: w.english_meaning,
          article: artMatch ? artMatch[1].toLowerCase() : undefined,
        };
      });

      storyData = {
        title: `My ${targetLevel} Berlin Day (90% Known + 10% New)`,
        germanTitle: `Mein Tag in Berlin (${targetLevel})`,
        hindiIntro:
          'आपके डेटाबेस के 90% जाने-पहचाने शब्दों और 10% नए शब्दों से बनी 2-मिनट की कहानी — किसी भी शब्द पर टैप करें!',
        sentences: [...knownSentences, ...stretchSentences],
        glossary: allGlossary,
        newContextWords: newRes.rows.slice(0, 2).map((w) => w.german_text),
      };
      }
    }

    const coverImages = [
      '/images/story_berlin_cafe_1795797375593.jpg',
      '/images/story_train_commute_1795797377877.jpg',
      '/images/story_office_standup_1795797375353.jpg',
    ];
    const coverImage = coverImages[Math.floor(Math.random() * coverImages.length)];
    const requiredWords = knownWords.slice(0, 8).map((w) => w.german_text);

    // Persist story in Postgres
    const saved = await db.query<{ id: number }>(
      `INSERT INTO graded_stories (
         cefr_level, title, german_title, hindi_intro, read_time_label,
         cover_image, sentences_json, glossary_json, required_words_json, is_custom_ai
       )
       VALUES ($1,$2,$3,$4,'2 min read',$5,$6::jsonb,$7::jsonb,$8::jsonb,TRUE)
       RETURNING id`,
      [
        targetLevel,
        storyData.title,
        storyData.germanTitle,
        storyData.hindiIntro,
        coverImage,
        JSON.stringify(storyData.sentences),
        JSON.stringify(storyData.glossary),
        JSON.stringify(requiredWords),
      ]
    );

    await db.query(`UPDATE user_stats SET xp = xp + 25, updated_at = NOW() WHERE id = 1`);

    return NextResponse.json({
      id: `db-story-${saved.rows[0].id}`,
      level: targetLevel,
      title: storyData.title,
      germanTitle: storyData.germanTitle,
      hindiIntro: storyData.hindiIntro,
      readTimeLabel: '2 min read',
      coverImage,
      sentences: storyData.sentences,
      glossary: storyData.glossary,
      requiredWords,
      newContextWords: storyData.newContextWords,
      isCustomAi: true,
      mode: usedAi ? 'gemini' : 'local-composer',
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not generate graded story.' },
      { status: 500 }
    );
  }
}
