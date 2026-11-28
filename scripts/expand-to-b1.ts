import 'dotenv/config';
import { Type } from '@google/genai';
import { closeDb, ensureDbReady } from '../src/db/client';
import { buildAudioSsml, buildNormalizedKey } from '../src/db/seed';
import { extractJsonObject, GEMINI_FLASH_MODEL, getGeminiClient } from '../src/lib/gemini';

interface DbVocabRow {
  id: number;
  german_text: string;
  article_or_pos: string;
  english_meaning: string;
  hindi_devanagari: string;
  hinglish_anchor: string;
  cefr_level: string;
}

interface GeneratedSentence {
  cefr_level: 'A2.2' | 'B1';
  german_text: string;
  english_meaning: string;
  hindi_devanagari: string;
  hinglish_anchor: string;
  hindi_bridge_note: string;
  workplace_variant_de: string;
  casual_variant_de: string;
}

const TARGET_COUNT = Number(process.env.EXPAND_B1_COUNT || 1050);

/**
 * Generates realistic A2.2 / B1 workplace & daily-life sentences grounded strictly
 * in the exact vocabulary already stored in Postgres.
 * Uses Gemini batches when GEMINI_API_KEY is configured, and fills up to 1,000+
 * deduplicated sentences using high-craft German B1 syntactic frames + DB nouns/verbs.
 */
function buildTemplateB1Sentences(vocab: DbVocabRow[], count: number): GeneratedSentence[] {
  const nouns = vocab.filter((v) =>
    /^(der|die|das)\s+/i.test(v.german_text)
  );
  const verbs = vocab.filter((v) =>
    v.article_or_pos.toLowerCase().includes('verb') &&
    !v.article_or_pos.toLowerCase().includes('separable') &&
    !v.german_text.includes(' ')
  );
  const phrases = vocab.filter(
    (v) => v.article_or_pos.toLowerCase().includes('adjective') || v.article_or_pos.toLowerCase().includes('adverb')
  );

  const workplaceFrames: Array<{
    level: 'A2.2' | 'B1';
    make: (n: DbVocabRow, idx: number) => GeneratedSentence;
  }> = [
    {
      level: 'A2.2',
      make: (n) => {
        const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
        return {
          cefr_level: 'A2.2',
          german_text: `Im heutigen Stand-up sprechen wir kurz über ${n.german_text} (${n.english_meaning}).`.replace(/\s*\([^)]*\)/, ''),
          english_meaning: `In today's stand-up we are speaking briefly about ${n.english_meaning}.`,
          hindi_devanagari: `आज के स्टैंड-अप में हम ${n.hindi_devanagari || n.english_meaning} पर संक्षेप में बात कर रहे हैं।`,
          hinglish_anchor: `Stand-up topic: ${bare}`,
          hindi_bridge_note: `Reuses "${n.german_text}" (${n.hindi_devanagari || n.english_meaning}) with V2 inversion after "Im heutigen Stand-up".`,
          workplace_variant_de: `Lassen Sie uns im heutigen Meeting kurz ${n.german_text} besprechen.`,
          casual_variant_de: `Lass uns gleich mal kurz über ${bare} reden.`,
        };
      },
    },
    {
      level: 'B1',
      make: (n) => {
        const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
        return {
          cefr_level: 'B1',
          german_text: `Meiner Meinung nach sollten wir ${n.german_text} noch einmal genau prüfen.`,
          english_meaning: `In my opinion we should check ${n.english_meaning} carefully once more.`,
          hindi_devanagari: `मेरी राय में हमें ${n.hindi_devanagari || n.english_meaning} को एक बार फिर ध्यान से जाँचना चाहिए।`,
          hinglish_anchor: `Opinion frame + ${bare}`,
          hindi_bridge_note: `B1 opinion opener "Meiner Meinung nach" + modal verb bracket ("sollten ... prüfen") around "${n.german_text}".`,
          workplace_variant_de: `Aus meiner Sicht sollten wir ${n.german_text} vorab sorgfältig prüfen.`,
          casual_variant_de: `Ich finde, wir sollten ${bare} noch mal checken.`,
        };
      },
    },
    {
      level: 'B1',
      make: (n) => {
        const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
        return {
          cefr_level: 'B1',
          german_text: `Obwohl wir wenig Zeit hatten, war ${n.german_text} heute sehr hilfreich.`,
          english_meaning: `Although we had little time, ${n.english_meaning} was very helpful today.`,
          hindi_devanagari: `हालाँकि हमारे पास कम समय था, आज ${n.hindi_devanagari || n.english_meaning} बहुत मददगार रहा।`,
          hinglish_anchor: `Obwohl (verb-final) + ${bare}`,
          hindi_bridge_note: `Combines Hindi-style verb-final "Obwohl ... hatten" with your existing word "${n.german_text}".`,
          workplace_variant_de: `Trotz des engen Zeitplans war ${n.german_text} äußerst hilfreich.`,
          casual_variant_de: `Obwohl kaum Zeit war, hat ${bare} echt geholfen.`,
        };
      },
    },
    {
      level: 'A2.2',
      make: (n) => {
        const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
        return {
          cefr_level: 'A2.2',
          german_text: `Könnten Sie mir bis morgen kurz ein Update zu ${n.german_text} schicken?`,
          english_meaning: `Could you send me a brief update regarding ${n.english_meaning} by tomorrow?`,
          hindi_devanagari: `क्या आप मुझे कल तक ${n.hindi_devanagari || n.english_meaning} पर एक छोटा अपडेट भेज सकते हैं?`,
          hinglish_anchor: `Polite Konjunktiv II + ${bare}`,
          hindi_bridge_note: `Softens an office request using "Könnten Sie..." (क्या आप कर पाएँगे?) with "${n.german_text}".`,
          workplace_variant_de: `Wäre es Ihnen möglich, mir bis morgen ein Update zu ${bare} zu senden?`,
          casual_variant_de: `Kannst du mir morgen kurz ein Update zu ${bare} schicken?`,
        };
      },
    },
    {
      level: 'B1',
      make: (n) => {
        const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
        return {
          cefr_level: 'B1',
          german_text: `Wir dokumentieren ${n.german_text}, um Missverständnisse im Team zu vermeiden.`,
          english_meaning: `We document ${n.english_meaning} in order to avoid misunderstandings in the team.`,
          hindi_devanagari: `टीम में ग़लतफ़हमी से बचने के लिए हम ${n.hindi_devanagari || n.english_meaning} को डॉक्यूमेंट करते हैं।`,
          hinglish_anchor: `um ... zu vermeiden + ${bare}`,
          hindi_bridge_note: `B1 purpose clause "um ... zu vermeiden" (बचने के लिए) paired with "${n.german_text}".`,
          workplace_variant_de: `Zur besseren Nachvollziehbarkeit dokumentieren wir ${n.german_text}.`,
          casual_variant_de: `Lass uns ${bare} kurz aufschreiben, damit alles klar bleibt.`,
        };
      },
    },
    {
      level: 'A2.2',
      make: (n) => {
        const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
        return {
          cefr_level: 'A2.2',
          german_text: `Gestern habe ich eine Frage zu ${bare} geklärt, deshalb kommen wir schneller voran.`,
          english_meaning: `Yesterday I clarified a question about ${n.english_meaning}, so we are moving ahead faster.`,
          hindi_devanagari: `कल मैंने ${n.hindi_devanagari || n.english_meaning} से जुड़ा सवाल सुलझा लिया, इसलिए हम तेज़ी से आगे बढ़ रहे हैं।`,
          hinglish_anchor: `Perfekt + deshalb + ${bare}`,
          hindi_bridge_note: `Connects past Perfekt ("habe ... geklärt") and cause ("deshalb kommen wir...") using "${n.german_text}".`,
          workplace_variant_de: `Die offene Frage zu ${bare} wurde gestern geklärt; daher liegen wir im Plan.`,
          casual_variant_de: `Hab gestern ${bare} geklärt, jetzt geht's fix weiter!`,
        };
      },
    },
    {
      level: 'B1',
      make: (n) => {
        const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
        return {
          cefr_level: 'B1',
          german_text: `Sobald ${n.german_text} bereit ist, gebe ich dem gesamten Team Bescheid.`,
          english_meaning: `As soon as ${n.english_meaning} is ready, I will let the entire team know.`,
          hindi_devanagari: `जैसे ही ${n.hindi_devanagari || n.english_meaning} तैयार होगा, मैं पूरी टीम को बता दूँगा।`,
          hinglish_anchor: `Sobald (जैसे ही) + ${bare}`,
          hindi_bridge_note: `"Sobald" kicks "ist" to the end (like Hindi "जैसे ही ... होगा") + idiomatic "Bescheid geben".`,
          workplace_variant_de: `Sobald ${n.german_text} vorliegt, informiere ich Sie umgehend.`,
          casual_variant_de: `Sobald ${bare} fertig ist, sag ich Bescheid!`,
        };
      },
    },
    {
      level: 'B1',
      make: (n) => {
        const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
        return {
          cefr_level: 'B1',
          german_text: `Ich bin froh, dass wir heute über ${bare} offen sprechen konnten.`,
          english_meaning: `I am glad that we were able to speak openly about ${n.english_meaning} today.`,
          hindi_devanagari: `मुझे ख़ुशी है कि हम आज ${n.hindi_devanagari || n.english_meaning} पर खुलकर बात कर सके।`,
          hinglish_anchor: `dass-clause + ${bare}`,
          hindi_bridge_note: `Warm B1 reflection using "dass ... sprechen konnten" with your known vocabulary "${n.german_text}".`,
          workplace_variant_de: `Vielen Dank für den offenen Austausch zum Thema ${bare}.`,
          casual_variant_de: `Super, dass wir heute ehrlich über ${bare} geredet haben!`,
        };
      },
    },
    {
      level: 'A2.2',
      make: (n) => {
        const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
        return {
          cefr_level: 'A2.2',
          german_text: `In meinem Alltag in Deutschland spielt ${n.german_text} eine wichtige Rolle.`,
          english_meaning: `In my daily life in Germany, ${n.english_meaning} plays an important role.`,
          hindi_devanagari: `जर्मनी में मेरी रोज़मर्रा की ज़िंदगी में ${n.hindi_devanagari || n.english_meaning} की अहम भूमिका है।`,
          hinglish_anchor: `Daily life in Germany + ${bare}`,
          hindi_bridge_note: `Classic Goethe B1 speaking phrase ("spielt eine wichtige Rolle") anchored on "${n.german_text}".`,
          workplace_variant_de: `Im Berufsalltag spielt ${n.german_text} eine zentrale Rolle.`,
          casual_variant_de: `Im Alltag ist ${bare} echt wichtig.`,
        };
      },
    },
    {
      level: 'B1',
      make: (n) => {
        const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
        return {
          cefr_level: 'B1',
          german_text: `Einerseits ist ${n.german_text} sehr praktisch, andererseits erfordert es gute Planung.`,
          english_meaning: `On one hand ${n.english_meaning} is very practical, on the other hand it requires good planning.`,
          hindi_devanagari: `एक तरफ़ ${n.hindi_devanagari || n.english_meaning} बहुत व्यावहारिक है, दूसरी तरफ़ इसके लिए अच्छी योजना चाहिए।`,
          hinglish_anchor: `Einerseits ... andererseits + ${bare}`,
          hindi_bridge_note: `Balanced B1 connector pair ("एक तरफ़ ... दूसरी तरफ़") using your unlocked word "${n.german_text}".`,
          workplace_variant_de: `Einerseits bietet ${n.german_text} große Vorteile, andererseits braucht es klare Planung.`,
          casual_variant_de: `${bare} ist einerseits cool, braucht aber auch Planung.`,
        };
      },
    },
    {
      level: 'B1',
      make: (n) => {
        const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
        return {
          cefr_level: 'B1',
          german_text: `Für nächste Woche habe ich mir vorgenommen, ${bare} noch besser zu organisieren.`,
          english_meaning: `For next week I have resolved to organize ${n.english_meaning} even better.`,
          hindi_devanagari: `अगले हफ़्ते के लिए मैंने तय किया है कि ${n.hindi_devanagari || n.english_meaning} को और बेहतर तरीक़े से व्यवस्थित करूँगा।`,
          hinglish_anchor: `sich vornehmen + zu + ${bare}`,
          hindi_bridge_note: `"sich vornehmen" (तय करना / plan to) + infinitive "zu organisieren" at the end!`,
          workplace_variant_de: `In der kommenden Woche möchten wir ${bare} noch strukturierter planen.`,
          casual_variant_de: `Nächste Woche plane ich ${bare} besser.`,
        };
      },
    },
  ];

  const out: GeneratedSentence[] = [];
  const seen = new Set<string>();

  // 1. Noun-grounded workplace & daily B1 sentences
  for (let f = 0; f < workplaceFrames.length && out.length < count; f++) {
    const frame = workplaceFrames[f];
    for (let i = 0; i < nouns.length && out.length < count; i++) {
      const sentence = frame.make(nouns[i], i);
      const key = sentence.german_text.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(sentence);
    }
  }

  // 2. Verb-grounded B1 daily & office sentences
  const contexts = [
    { de: 'im Büro', en: 'in the office', hi: 'ऑफ़िस में' },
    { de: 'im täglichen Stand-up', en: 'in the daily stand-up', hi: 'डेली स्टैंड-अप में' },
    { de: 'auf dem Weg zur Arbeit', en: 'on the way to work', hi: 'काम पर जाते समय' },
    { de: 'mit meinen Kolleginnen und Kollegen', en: 'with my colleagues', hi: 'अपने सहकर्मियों के साथ' },
    { de: 'am Wochenende in Berlin', en: 'on the weekend in Berlin', hi: 'वीकेंड पर बर्लिन में' },
    { de: 'vor der wichtigen Präsentation', en: 'before the important presentation', hi: 'अहम प्रेज़ेंटेशन से पहले' },
  ];

  for (const ctx of contexts) {
    for (const v of verbs) {
      if (out.length >= count) break;
      const de = `Ich versuche, ${ctx.de} regelmäßig zu ${v.german_text}.`;
      const key = de.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        cefr_level: 'B1',
        german_text: de,
        english_meaning: `I try to regularly ${v.english_meaning.replace(/^to\s+/i, '')} ${ctx.en}.`,
        hindi_devanagari: `मैं ${ctx.hi} नियमित रूप से ${v.hindi_devanagari || v.english_meaning} की कोशिश करता हूँ।`,
        hinglish_anchor: `versuchen + zu ${v.german_text}`,
        hindi_bridge_note: `Uses B1 "versuchen ... zu + verb" (कोशिश करना) with your verb "${v.german_text}"!`,
        workplace_variant_de: `Ich bemühe mich, ${ctx.de} konsequent zu ${v.german_text}.`,
        casual_variant_de: `Ich probiere, ${ctx.de} öfter zu ${v.german_text}.`,
      });
    }
  }

  // 3. Adjective / connector combinations for extra variety up to TARGET_COUNT
  for (const p of phrases) {
    for (const n of nouns) {
      if (out.length >= count) break;
      const bare = n.german_text.replace(/^(der|die|das)\s+/i, '');
      const de = `Weil ${n.german_text} heute besonders wichtig ist, reagieren wir ${p.german_text.toLowerCase()}.`;
      const key = de.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        cefr_level: 'B1',
        german_text: de,
        english_meaning: `Because ${n.english_meaning} is especially important today, we respond (${p.english_meaning}).`,
        hindi_devanagari: `क्योंकि आज ${n.hindi_devanagari || bare} ख़ास तौर पर ज़रूरी है, हम समय पर प्रतिक्रिया देते हैं।`,
        hinglish_anchor: `Weil-clause + ${bare} + ${p.german_text}`,
        hindi_bridge_note: `Starts with verb-final "Weil ... ist" then flips into verb-first main clause "reagieren wir"!`,
        workplace_variant_de: `Da ${n.german_text} heute hohe Priorität hat, handeln wir zügig.`,
        casual_variant_de: `Weil ${bare} heute wichtig ist, machen wir das direkt.`,
      });
    }
  }

  return out;
}

async function generateGeminiB1Bonus(vocab: DbVocabRow[]): Promise<GeneratedSentence[]> {
  const ai = getGeminiClient();
  if (!ai) return [];

  const wordSample = vocab
    .slice(0, 50)
    .map((v) => `${v.german_text} (${v.english_meaning})`)
    .join(', ');

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_FLASH_MODEL,
      contents: `Generate 25 authentic, natural A2.2 and B1 German workplace and daily-life sentences for a native Hindi speaker living in Germany.
Use vocabulary from this database list: ${wordSample}.
For each sentence provide: cefr_level ('A2.2' or 'B1'), german_text, english_meaning, hindi_devanagari, hinglish_anchor, hindi_bridge_note, workplace_variant_de, casual_variant_de.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            sentences: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  cefr_level: { type: Type.STRING },
                  german_text: { type: Type.STRING },
                  english_meaning: { type: Type.STRING },
                  hindi_devanagari: { type: Type.STRING },
                  hinglish_anchor: { type: Type.STRING },
                  hindi_bridge_note: { type: Type.STRING },
                  workplace_variant_de: { type: Type.STRING },
                  casual_variant_de: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });
    const parsed = extractJsonObject<{ sentences?: GeneratedSentence[] }>(response.text, { sentences: [] });
    return Array.isArray(parsed.sentences) ? parsed.sentences : [];
  } catch {
    return [];
  }
}

async function main() {
  const db = await ensureDbReady();
  console.log(`[expand-to-b1] Loading existing vocabulary from Postgres...`);

  const vocabRes = await db.query<DbVocabRow>(
    `SELECT l.id, l.german_text, l.article_or_pos, l.english_meaning,
            l.hindi_devanagari, l.hinglish_anchor, u.cefr_level
     FROM lexicon_items l
     JOIN curriculum_units u ON u.id = l.unit_id
     WHERE l.item_type IN ('word', 'phrase')
     ORDER BY l.frequency_rank ASC
     LIMIT 400`
  );

  if (vocabRes.rows.length === 0) {
    console.error('[expand-to-b1] No vocabulary found in database. Run `npm run db:seed` first.');
    await closeDb();
    process.exit(1);
  }

  // Ensure dedicated expansion units exist for A2.2 & B1
  const a22UnitRes = await db.query<{ id: number }>(
    `INSERT INTO curriculum_units (cefr_level, unit_order, title, hindi_subtitle, summary, source_pdf, unlocked)
     VALUES ('A2.2', 90, 'B1 Bridge: 500+ Workplace Expansion Sentences', 'ऑफ़िस और डेली लाइफ़ विस्तार', 'Generated from your exact database vocabulary to cement A2.2 fluency.', 'expand-to-b1', FALSE)
     ON CONFLICT (cefr_level, unit_order) DO UPDATE SET title = EXCLUDED.title
     RETURNING id`
  );
  const b1UnitRes = await db.query<{ id: number }>(
    `INSERT INTO curriculum_units (cefr_level, unit_order, title, hindi_subtitle, summary, source_pdf, unlocked)
     VALUES ('B1', 90, 'B1 Fluency: 500+ Natural Meeting & Daily Sentences', 'B1 सहज संवाद और मीटिंग वाक्य', 'High-frequency B1 connectors (obwohl, sobald, um...zu, meiner Meinung nach) built from your unlocked words.', 'expand-to-b1', FALSE)
     ON CONFLICT (cefr_level, unit_order) DO UPDATE SET title = EXCLUDED.title
     RETURNING id`
  );

  const a22UnitId = a22UnitRes.rows[0].id;
  const b1UnitId = b1UnitRes.rows[0].id;

  const geminiBonus = await generateGeminiB1Bonus(vocabRes.rows);
  const templated = buildTemplateB1Sentences(vocabRes.rows, TARGET_COUNT);
  const allGenerated = [...geminiBonus, ...templated].slice(0, TARGET_COUNT);

  console.log(
    `[expand-to-b1] Bulk inserting ${allGenerated.length} A2.2/B1 bridge sentences (Gemini bonus: ${geminiBonus.length})...`
  );

  let inserted = 0;
  let rank = 500;
  const chunkSize = 50;

  for (let start = 0; start < allGenerated.length; start += chunkSize) {
    const batch = allGenerated.slice(start, start + chunkSize);
    for (const s of batch) {
      const level: 'A2.2' | 'B1' = s.cefr_level === 'A2.2' ? 'A2.2' : 'B1';
      const unitId = level === 'A2.2' ? a22UnitId : b1UnitId;
      const normalizedKey = buildNormalizedKey(level, s.german_text);

      const res = await db.query<{ id: number }>(
        `INSERT INTO lexicon_items (
           unit_id, item_type, german_text, article_or_pos, plural_form,
           english_meaning, hindi_bridge_note, hindi_devanagari, hinglish_anchor,
           example_sentence_de, example_sentence_en, example_sentence_hi,
           workplace_variant_de, casual_variant_de, audio_ssml,
           frequency_rank, source_pdf, normalized_key
         )
         VALUES ($1,'sentence',$2,'sentence','',$3,$4,$5,$6,$2,$3,$5,$7,$8,$9,$10,'expand-to-b1',$11)
         ON CONFLICT (normalized_key) DO NOTHING
         RETURNING id`,
        [
          unitId,
          s.german_text,
          s.english_meaning,
          s.hindi_bridge_note,
          s.hindi_devanagari,
          s.hinglish_anchor,
          s.workplace_variant_de,
          s.casual_variant_de,
          buildAudioSsml(s.german_text),
          rank++,
          normalizedKey,
        ]
      );

      if (res.rows.length > 0) {
        inserted++;
        await db.query(
          `INSERT INTO user_memory_state (item_id, status) VALUES ($1, 'unseen') ON CONFLICT (item_id) DO NOTHING`,
          [res.rows[0].id]
        );
      }
    }
  }

  const totalRes = await db.query<{ cnt: string }>('SELECT COUNT(*)::text AS cnt FROM lexicon_items');
  console.log(
    `[expand-to-b1] Complete! Inserted ${inserted} new A2.2/B1 sentences. Total lexicon_items in Postgres: ${totalRes.rows[0].cnt}.`
  );
  await closeDb();
}

main().catch(async (err) => {
  console.error('[expand-to-b1] Failed:', err);
  await closeDb();
  process.exit(1);
});
