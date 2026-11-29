import { PDFDocument } from 'pdf-lib';
import { Type } from '@google/genai';
import { ensureDbReady } from '../db/client';
import { buildAudioSsml, buildNormalizedKey } from '../db/seed';
import type { DbCefrLevel } from '../db/seed-units';
import { extractJsonObject, GEMINI_FLASH_MODEL, hasGeminiKey } from './gemini';
import { aiCall, thinkingFor } from './ai/gateway';
import type { DbClient } from '../db/client';
import { enrichGermanTermWithHindi } from './hindi-bridge-dictionary';

export interface ExtractedVocabItem {
  item_type: 'word' | 'phrase' | 'sentence' | 'dialogue';
  german_text: string;
  article_or_pos: string;
  plural_form?: string;
  english_meaning: string;
  hindi_devanagari: string;
  hinglish_anchor: string;
  hindi_bridge_note: string;
  example_sentence_de: string;
  example_sentence_en: string;
  example_sentence_hi: string;
  workplace_variant_de?: string;
  casual_variant_de?: string;
  frequency_rank?: number;
}

export interface ExtractedGrammarPattern {
  pattern_name: string;
  simple_hindi_rule: string;
  pattern_examples_json: {
    de: string;
    en: string;
    hindi: string;
    audio_script: string;
  }[];
}

export interface PdfIngestResult {
  fileName: string;
  cefrLevel: DbCefrLevel;
  unitId: number;
  pageCount: number;
  wordsInserted: number;
  wordsSkippedDuplicate: number;
  grammarInserted: number;
  mode: 'gemini' | 'local-text';
  summary: string;
  sampleItems: {
    id: number;
    german_text: string;
    english_meaning: string;
    hindi_devanagari: string;
    item_type: string;
  }[];
}

export function detectCefrFromFilename(fileName: string): DbCefrLevel {
  const upper = fileName.toUpperCase();
  if (upper.includes('A1.1') || upper.includes('A1_1') || upper.includes('A1-1')) return 'A1.1';
  if (upper.includes('A1.2') || upper.includes('A1_2') || upper.includes('A1-2')) return 'A1.2';
  if (upper.includes('A2.1') || upper.includes('A2_1') || upper.includes('A2-1')) return 'A2.1';
  if (upper.includes('A2.2') || upper.includes('A2_2') || upper.includes('A2-2')) return 'A2.2';
  if (upper.includes('B1')) return 'B1';
  if (upper.includes('A2')) return 'A2.1';
  return 'A1.1';
}

function isNoisyLine(line: string): boolean {
  if (!line || line.length < 3) return true;
  if (/ivogel\.vn|Du học|Vũ Ngọc|Tiếng Đức|Goethe-Institut|VS_02_|A2_Wortliste_|Seite\s+\d+|^\d+\s*WORTLISTE|^WORTLISTE\s*\d*$/i.test(line)) {
    return true;
  }
  // Reject heavy OCR artifacts or blank fill-in lines
  if (/[~^\\|_]{2,}|-{4,}|\.{4,}/.test(line)) return true;
  return false;
}

function cleanSentence(s: string): string {
  return s.replace(/\s+/g, ' ').replace(/^[\s–—\-•]+/, '').trim();
}

function extractGrammarFromFile(
  fileName: string,
  sentences: string[]
): ExtractedGrammarPattern[] {
  const lower = fileName.toLowerCase();
  const pickExamples = (fallback: { de: string; en: string; hindi: string }[]) => {
    const cleanPdf = sentences
      .filter((s) => s.length >= 16 && s.length <= 95 && !s.includes('___'))
      .slice(0, 5)
      .map((de) => ({
        de,
        en: 'Example from your course PDF',
        hindi: 'पाठ्यक्रम पीडीएफ़ उदाहरण',
        audio_script: de,
      }));
    if (cleanPdf.length >= 3) return cleanPdf;
    return fallback.map((f) => ({ ...f, audio_script: f.de }));
  };

  if (lower.includes('modal_verb')) {
    return [
      {
        pattern_name: 'Modal Verbs (können, müssen, dürfen, wollen, sollen, möchten)',
        simple_hindi_rule:
          'Modal क्रिया (kann/muss/darf/will) हमेशा सीट #2 पर बैठती है और मुख्य क्रिया (infinitive) बिल्कुल हिंदी की तरह वाक्य के सबसे आख़िर में जाती है!',
        pattern_examples_json: pickExamples([
          { de: 'Ich kann heute gut Deutsch üben.', en: 'I can practice German well today.', hindi: 'मैं आज अच्छे से जर्मन अभ्यास कर सकता हूँ।' },
          { de: 'Wir müssen morgen früh aufstehen.', en: 'We must wake up early tomorrow.', hindi: 'हमें कल जल्दी उठना होगा।' },
          { de: 'Darf ich hier kurz sitzen?', en: 'May I sit here briefly?', hindi: 'क्या मैं यहाँ थोड़ी देर बैठ सकता हूँ?' },
          { de: 'Er will in Zürich studieren.', en: 'He wants to study in Zurich.', hindi: 'वह ज़्यूरिख में पढ़ाई करना चाहता है।' },
          { de: 'Du sollst viel Wasser trinken.', en: 'You should drink lots of water.', hindi: 'तुम्हें ख़ूब पानी पीना चाहिए।' },
        ]),
      },
    ];
  }
  if (lower.includes('kasus')) {
    return [
      {
        pattern_name: 'Kasus Table: Nominativ, Akkusativ & Dativ',
        simple_hindi_rule:
          'आसान ट्रिक: Akkusativ में सिर्फ़ "der → den / einen" बदलता है। Dativ में "der/das → dem", "die → der", और Plural → "den + n" बन जाता है!',
        pattern_examples_json: pickExamples([
          { de: 'Der Mann trinkt einen Kaffee.', en: 'The man drinks a coffee.', hindi: 'आदमी एक कॉफ़ी पीता है।' },
          { de: 'Ich gebe dem Freund das Buch.', en: 'I give the book to the friend.', hindi: 'मैं दोस्त को किताब देता हूँ।' },
          { de: 'Sie fährt mit der Bahn zur Uni.', en: 'She takes the train to university.', hindi: 'वह ट्रेन से यूनिवर्सिटी जाती है।' },
          { de: 'Wir helfen den Kindern.', en: 'We help the children.', hindi: 'हम बच्चों की मदद करते हैं।' },
          { de: 'Ich sehe den Lehrer im Kurs.', en: 'I see the teacher in class.', hindi: 'मैं कक्षा में शिक्षक को देखता हूँ।' },
        ]),
      },
    ];
  }
  if (lower.includes('imperativ')) {
    return [
      {
        pattern_name: 'Imperativ (Polite Sie vs Casual du Commands)',
        simple_hindi_rule:
          'आदेश या अनुरोध के लिए क्रिया को सीट #1 पर रखो: Formal में "Sprechen Sie bitte!" (कृपया बोलिए) और casual "du" में "-st" हटाकर "Sprich!" (बोलो)।',
        pattern_examples_json: pickExamples([
          { de: 'Kommen Sie bitte herein!', en: 'Please come in! (formal)', hindi: 'कृपया अंदर आइए!' },
          { de: 'Füllen Sie bitte das Formular aus!', en: 'Please fill out the form!', hindi: 'कृपया फ़ॉर्म भरिए!' },
          { de: 'Mach bitte das Fenster auf!', en: 'Please open the window! (casual)', hindi: 'कृपया खिड़की खोलो!' },
          { de: 'Lies den Text laut vor!', en: 'Read the text aloud!', hindi: 'टेक्स्ट को ज़ोर से पढ़ो!' },
          { de: 'Seien Sie bitte pünktlich!', en: 'Please be punctual!', hindi: 'कृपया समय पर आइए!' },
        ]),
      },
    ];
  }
  if (lower.includes('negation')) {
    return [
      {
        pattern_name: 'Negation: "nicht" vs "kein / keine"',
        simple_hindi_rule:
          'किसी भी अनिश्चित संज्ञा (ein/eine या बिना article वाले noun) के लिए "kein/keine" लगाओ ("Ich habe keine Zeit"), और क्रिया/विशेषण के लिए "nicht" ("Ich komme nicht")।',
        pattern_examples_json: pickExamples([
          { de: 'Ich habe heute leider keine Zeit.', en: 'Unfortunately I have no time today.', hindi: 'आज मेरे पास दुर्भाग्य से समय नहीं है।' },
          { de: 'Ich trinke keinen Kaffee am Abend.', en: 'I do not drink coffee in the evening.', hindi: 'मैं शाम को कॉफ़ी नहीं पीता।' },
          { de: 'Das ist nicht schwer.', en: 'That is not difficult.', hindi: 'यह मुश्किल नहीं है।' },
          { de: 'Er wohnt nicht in Berlin.', en: 'He does not live in Berlin.', hindi: 'वह बर्लिन में नहीं रहता।' },
          { de: 'Wir haben kein Problem damit.', en: 'We have no problem with that.', hindi: 'हमें इससे कोई दिक्कत नहीं है।' },
        ]),
      },
    ];
  }
  if (lower.includes('praepos')) {
    return [
      {
        pattern_name: 'Prepositions: Akkusativ (für/ohne/durch) & Dativ (mit/nach/aus/zu/bei/von/seit)',
        simple_hindi_rule:
          'याद रखने का मंत्र — Dativ prepositions: "aus, bei, mit, nach, seit, von, zu" (इनके बाद हमेशा dem/der)। Akkusativ: "durch, für, gegen, ohne, um" (der → den)!',
        pattern_examples_json: pickExamples([
          { de: 'Das Geschenk ist für meinen Bruder.', en: 'The gift is for my brother.', hindi: 'यह तोहफ़ा मेरे भाई के लिए है।' },
          { de: 'Ich trinke Tee ohne Zucker.', en: 'I drink tea without sugar.', hindi: 'मैं बिना चीनी के चाय पीता हूँ।' },
          { de: 'Sie kommt aus Indien und wohnt seit Mai hier.', en: 'She comes from India and has lived here since May.', hindi: 'वह भारत से है और मई से यहाँ रहती है।' },
          { de: 'Wir fahren mit dem Zug nach Zürich.', en: 'We travel by train to Zurich.', hindi: 'हम ट्रेन से ज़्यूरिख जाते हैं।' },
          { de: 'Nach dem Kurs gehe ich zum Bahnhof.', en: 'After class I go to the station.', hindi: 'क्लास के बाद मैं स्टेशन जाता हूँ।' },
        ]),
      },
    ];
  }
  if (lower.includes('w-fragen')) {
    return [
      {
        pattern_name: 'W-Questions (Wer, Was, Wo, Wohin, Woher, Wann, Warum, Wie)',
        simple_hindi_rule:
          'हिंदी के "क" सवालों (कौन, क्या, कहाँ, कब, क्यों, कैसे) की तरह जर्मन में सब "W" से शुरू होते हैं — और क्रिया हमेशा ठीक उनके बाद सीट #2 पर बैठती है!',
        pattern_examples_json: pickExamples([
          { de: 'Woher kommen Sie?', en: 'Where do you come from?', hindi: 'आप कहाँ से हैं?' },
          { de: 'Wohin fahren wir am Wochenende?', en: 'Where are we going on the weekend?', hindi: 'हम वीकेंड पर कहाँ जा रहे हैं?' },
          { de: 'Wann fängt die Vorlesung an?', en: 'When does the lecture start?', hindi: 'लेक्चर कब शुरू होता है?' },
          { de: 'Warum lernst du Deutsch?', en: 'Why are you learning German?', hindi: 'तुम जर्मन क्यों सीख रहे हो?' },
          { de: 'Wie lange dauert die Fahrt?', en: 'How long does the ride take?', hindi: 'सफ़र में कितना समय लगता है?' },
        ]),
      },
    ];
  }
  if (lower.includes('unregelmaessige') || lower.includes('regelmaess')) {
    const isIrreg = lower.includes('unregelmaessige');
    return [
      {
        pattern_name: isIrreg
          ? 'Irregular Vowel-Changing Verbs (e→i / a→ä in du & er/sie/es)'
          : 'Regular Verb Conjugation (e / st / t / en / t / en)',
        simple_hindi_rule: isIrreg
          ? 'अनियमित क्रियाओं में सिर्फ़ "du" और "er/sie/es" में स्वर बदलता है: sprechen → du sprichst, fahren → er fährt, lesen → sie liest!'
          : 'नियमित क्रियाओं का फ़ॉर्मूला: stem + ich (-e), du (-st), er/sie/es (-t), wir/Sie (-en), ihr (-t)!',
        pattern_examples_json: pickExamples([
          { de: 'Ich spreche Deutsch, und er spricht auch Französisch.', en: 'I speak German, and he also speaks French.', hindi: 'मैं जर्मन बोलता हूँ, और वह फ्रेंच भी बोलता है।' },
          { de: 'Fährst du morgen mit dem Zug?', en: 'Are you taking the train tomorrow?', hindi: 'क्या तुम कल ट्रेन से जा रहे हो?' },
          { de: 'Sie liest jeden Morgen die Zeitung.', en: 'She reads the newspaper every morning.', hindi: 'वह हर सुबह अख़बार पढ़ती है।' },
          { de: 'Wir lernen zusammen für die Prüfung.', en: 'We study together for the exam.', hindi: 'हम परीक्षा के लिए साथ पढ़ते हैं।' },
          { de: 'Er gibt mir das Buch zurück.', en: 'He gives me the book back.', hindi: 'वह मुझे किताब वापस देता है।' },
        ]),
      },
    ];
  }
  if (lower.includes('grammatik_aktiv')) {
    return [
      {
        pattern_name: 'Grammatik aktiv A1–B1: Konjunktiv II, Passiv & Relativsätze',
        simple_hindi_rule:
          'Grammatik aktiv के तीन B1 स्तंभ: (1) विनम्र अनुरोध के लिए könnten/würden, (2) "werden + Partizip II" से Passiv ("Das Paket wird geliefert"), और (3) Relativsatz में क्रिया आख़िर में ("der Mann, der dort steht")!',
        pattern_examples_json: pickExamples([
          { de: 'Könnten Sie das bitte kurz wiederholen?', en: 'Could you please repeat that briefly?', hindi: 'क्या आप कृपया इसे संक्षेप में दोहरा सकते हैं?' },
          { de: 'Die E-Mail wird heute Nachmittag verschickt.', en: 'The email is being sent this afternoon.', hindi: 'ईमेल आज दोपहर भेजा जा रहा है।' },
          { de: 'Das ist der Kollege, der mir geholfen hat.', en: 'That is the colleague who helped me.', hindi: 'यह वही सहकर्मी है जिसने मेरी मदद की।' },
          { de: 'Wenn ich mehr Zeit hätte, würde ich mehr lesen.', en: 'If I had more time, I would read more.', hindi: 'अगर मेरे पास ज़्यादा समय होता, तो मैं और पढ़ता।' },
          { de: 'Obwohl das Wetter schlecht war, sind wir gewandert.', en: 'Although the weather was bad, we went hiking.', hindi: 'हालाँकि मौसम ख़राब था, हम हाइकिंग पर गए।' },
        ]),
      },
    ];
  }

  return [];
}

async function extractBatchWithGemini(
  db: DbClient,
  chunkBase64: string,
  fileName: string,
  cefrLevel: DbCefrLevel,
  pageRangeLabel: string
): Promise<{
  items: ExtractedVocabItem[];
  grammar: ExtractedGrammarPattern[];
  summary: string;
}> {
  const prompt = `You are DeutschReel's expert German-to-Hindi curriculum extractor.
Analyze pages ${pageRangeLabel} of the German textbook PDF "${fileName}" (CEFR level: ${cefrLevel}).

Extract EVERY meaningful:
1. Vocabulary word (MUST include exact article der/die/das + plural form for nouns, or part of speech for verbs/adjectives).
2. Practical phrase, example sentence, or short dialogue from these pages.
3. Grammar topic explained or demonstrated on these pages (with a simple Hindi/Hinglish rule and 5 real German examples).

For EVERY vocabulary/sentence item, enrich with:
- hindi_devanagari: crisp Devanagari Hindi meaning
- hinglish_anchor: short memorable Hinglish hook
- hindi_bridge_note: warm 1-sentence Hindi memory bridge (cognates, sound twins, or verb-position comparison with Hindi)
- example_sentence_de, example_sentence_en, example_sentence_hi
- workplace_variant_de (formal Sie) and casual_variant_de (du)

Return strictly valid JSON matching the schema.`;

  const answer = await aiCall<string>(db, {
    mode: 'pdf-import',
    models: [GEMINI_FLASH_MODEL],
    maxOutputTokens: 16_000,
    timeoutMs: 120_000,
    parse: (res) => res.text || null,
    request: (model) => ({
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: 'application/pdf',
            data: chunkBase64,
          },
        },
        { text: prompt },
      ],
    },
    config: {
      maxOutputTokens: 16_000,
      thinkingConfig: thinkingFor(model, 'off'),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                item_type: { type: Type.STRING },
                german_text: { type: Type.STRING },
                article_or_pos: { type: Type.STRING },
                plural_form: { type: Type.STRING },
                english_meaning: { type: Type.STRING },
                hindi_devanagari: { type: Type.STRING },
                hinglish_anchor: { type: Type.STRING },
                hindi_bridge_note: { type: Type.STRING },
                example_sentence_de: { type: Type.STRING },
                example_sentence_en: { type: Type.STRING },
                example_sentence_hi: { type: Type.STRING },
                workplace_variant_de: { type: Type.STRING },
                casual_variant_de: { type: Type.STRING },
              },
            },
          },
          grammar: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                pattern_name: { type: Type.STRING },
                simple_hindi_rule: { type: Type.STRING },
                pattern_examples_json: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      de: { type: Type.STRING },
                      en: { type: Type.STRING },
                      hindi: { type: Type.STRING },
                      audio_script: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    }),
  });
  if (!answer.ok) throw new Error(`AI unavailable (${answer.reason})`);

  const parsed = extractJsonObject<{
    summary?: string;
    items?: ExtractedVocabItem[];
    grammar?: ExtractedGrammarPattern[];
  }>(answer.value, { summary: '', items: [], grammar: [] });

  return {
    summary: parsed.summary || '',
    items: Array.isArray(parsed.items) ? parsed.items : [],
    grammar: Array.isArray(parsed.grammar) ? parsed.grammar : [],
  };
}

/**
 * High-accuracy local parser supporting:
 * 1. Official Goethe Wortlisten (A1 Start Deutsch 1 & A2 Wortliste) with exact articles, plurals & official example sentences!
 * 2. University / ETH Zurich bilingual vocab handouts ("die Flasche (bottle)", "kurz-short", etc.)
 * 3. German scripts & grammar textbooks (Grammatik aktiv, ETH scripts, Wortschatz A2-C1)
 */
async function extractLocallyFromPdfBytes(
  pdfBytes: Uint8Array,
  fileName: string
): Promise<{
  pageCount: number;
  items: ExtractedVocabItem[];
  grammar: ExtractedGrammarPattern[];
  summary: string;
}> {
  let pages: string[] = [];
  let pageCount = 1;
  try {
    const { extractText, totalPages } = await (async () => {
      const mod = await import('unpdf');
      const res = await mod.extractText(pdfBytes, { mergePages: false });
      return {
        extractText: Array.isArray(res.text) ? res.text : [String(res.text || '')],
        totalPages: res.totalPages || 1,
      };
    })();
    pages = extractText;
    pageCount = totalPages;
  } catch (err) {
    console.warn(`[pdf-ingest] unpdf extraction error on ${fileName}:`, err instanceof Error ? err.message : String(err));
    pages = [];
    pageCount = 1;
  }

  const fullText = pages.join('\n');
  const lines = fullText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => !isNoisyLine(l));

  const items: ExtractedVocabItem[] = [];
  const seen = new Set<string>();
  const collectedSentences: string[] = [];

  const isGoetheWortliste =
    /wortliste/i.test(fileName) || /A2_Wortliste|VS_02_280312|WORTLISTE/i.test(fullText.slice(0, 6000));

  const addItem = (item: ExtractedVocabItem) => {
    const key = item.german_text.toLowerCase().trim();
    if (!key || key.length < 2 || seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  // === MODE 1: OFFICIAL GOETHE WORTLISTE PARSER ===
  if (isGoetheWortliste) {
    // Pattern A: Noun with article (+ optional plural) + official example sentence
    // e.g. "die Adresse,-en Können Sie mir seine Adresse sagen?"
    // e.g. "der Ausflug, ¨-e Morgen machen wir einen Ausflug nach Heidelberg"
    const goetheNounRe =
      /^(der|die|das)\s+([A-ZÄÖÜ][a-zäöüß-]+)(?:\s*,\s*([¨\-a-zäöüßA-Z()./\s]{1,18}?))?\s+([A-ZÄÖÜ„"][^.!?]{6,140}[.!?]?)$/;

    // Pattern B: Verb / adjective / adverb + official example sentence
    // e.g. "abfahren Wir fahren um zwölf Uhr ab."
    // e.g. "ausfüllen, Füllen Sie/Füll bitte dieses Formular aus!"
    const goetheWordRe =
      /^([a-zäöüß]{2,26}(?:\s*\(sich\))?),?\s+([A-ZÄÖÜ„"][^.!?]{8,140}[.!?])$/;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const mNoun = goetheNounRe.exec(line);
      if (mNoun) {
        const article = mNoun[1].toLowerCase();
        const noun = mNoun[2].trim();
        const pluralRaw = (mNoun[3] || '').trim();
        let exDe = cleanSentence(mNoun[4]);
        // Join wrapped sentence continuation on next line if sentence didn't end with punctuation
        if (!/[.!?]$/.test(exDe) && i + 1 < lines.length) {
          const next = lines[i + 1];
          if (/^[a-zäöüß]/.test(next) && next.length < 70 && !goetheWordRe.test(next)) {
            exDe = cleanSentence(`${exDe} ${next}`);
          }
        }
        if (!/[.!?]$/.test(exDe)) exDe = `${exDe}.`;

        const term = `${article} ${noun}`;
        const pluralClean = pluralRaw && !/^(Sg\.|Pl\.)$/i.test(pluralRaw) ? pluralRaw : '';
        const enriched = enrichGermanTermWithHindi(term, `${article} (noun)`);
        collectedSentences.push(exDe);

        addItem({
          item_type: 'word',
          german_text: term,
          article_or_pos: `${article} (noun)`,
          plural_form: pluralClean,
          english_meaning: enriched.english,
          hindi_devanagari: enriched.hindi,
          hinglish_anchor: enriched.hinglish,
          hindi_bridge_note: enriched.bridgeNote,
          example_sentence_de: exDe,
          example_sentence_en: `${enriched.english} — official Goethe example`,
          example_sentence_hi: `${enriched.hindi} — ग्योथे उदाहरण वाक्य`,
          workplace_variant_de: exDe,
          casual_variant_de: exDe,
        });
        continue;
      }

      const mWord = goetheWordRe.exec(line);
      if (mWord) {
        const word = mWord[1].trim();
        if (/^(der|die|das|ein|eine|ich|du|er|sie|es|wir|ihr|hat|ist|sind)$/i.test(word)) {
          continue;
        }
        const exDe = cleanSentence(mWord[2]);
        const pos = /en(\s*\(sich\))?$/.test(word) ? 'verb' : 'word';
        const enriched = enrichGermanTermWithHindi(word, pos);
        collectedSentences.push(exDe);

        addItem({
          item_type: 'word',
          german_text: word,
          article_or_pos: pos,
          plural_form: '',
          english_meaning: enriched.english,
          hindi_devanagari: enriched.hindi,
          hinglish_anchor: enriched.hinglish,
          hindi_bridge_note: enriched.bridgeNote,
          example_sentence_de: exDe,
          example_sentence_en: `${enriched.english} — official Goethe example`,
          example_sentence_hi: `${enriched.hindi} — ग्योथे उदाहरण वाक्य`,
          workplace_variant_de: exDe,
          casual_variant_de: exDe,
        });
      }
    }
  }

  // === MODE 2: ETH ZURICH / BILINGUAL HANDOUT PARSER ===
  // 2a. "die Flasche (bottle)" / "der Tisch (table)"
  const parenGlossRe = /\b(der|die|das)\s+([A-ZÄÖÜ][a-zäöüß-]{2,28})\s*\(([A-Za-z][A-Za-z\s/,.'-]{1,36})\)/g;
  let pm: RegExpExecArray | null;
  while ((pm = parenGlossRe.exec(fullText)) !== null && items.length < 1800) {
    const article = pm[1].toLowerCase();
    const noun = pm[2].trim();
    const eng = pm[3].trim();
    const term = `${article} ${noun}`;
    const enriched = enrichGermanTermWithHindi(term, `${article} (noun)`, eng);
    addItem({
      item_type: 'word',
      german_text: term,
      article_or_pos: `${article} (noun)`,
      plural_form: '',
      english_meaning: enriched.english,
      hindi_devanagari: enriched.hindi,
      hinglish_anchor: enriched.hinglish,
      hindi_bridge_note: enriched.bridgeNote,
      example_sentence_de: `Ich brauche ${article === 'der' ? 'den' : article} ${noun} heute.`,
      example_sentence_en: `I need the ${eng} today.`,
      example_sentence_hi: `मुझे आज ${enriched.hindi} चाहिए।`,
      workplace_variant_de: `Könnten Sie mir kurz ${article === 'der' ? 'den' : article} ${noun} zeigen?`,
      casual_variant_de: `Hast du ${article === 'der' ? 'den' : article} ${noun} gesehen?`,
    });
  }

  // 2b. "kurz-short" / "schwierig - difficult" (Adjektiven--Tanslationn & vocab sheets)
  const dashPairRe = /\b([a-zäöüßA-ZÄÖÜ][a-zäöüß]{2,20})\s*[-–]\s*([a-zA-Z][a-zA-Z\s]{2,20})(?=\s+\d+\.|\s+[a-zäöüß]{2,20}\s*[-–]|$)/g;
  if (/adjektiv|vocab|fruit|vegetab|translation|tanslation|zahlen/i.test(fileName)) {
    for (const line of lines) {
      let dm: RegExpExecArray | null;
      while ((dm = dashPairRe.exec(line)) !== null && items.length < 1800) {
        const de = dm[1].trim();
        const en = dm[2].trim();
        if (de.toLowerCase() === en.toLowerCase() && de.length < 4) continue;
        if (/^(der|die|das|ein|eine|und|oder)$/i.test(de)) continue;
        const enriched = enrichGermanTermWithHindi(de, 'adjective/word', en);
        addItem({
          item_type: 'word',
          german_text: de,
          article_or_pos: 'word',
          plural_form: '',
          english_meaning: enriched.english,
          hindi_devanagari: enriched.hindi,
          hinglish_anchor: enriched.hinglish,
          hindi_bridge_note: enriched.bridgeNote,
          example_sentence_de: `Das ist heute wirklich ${de.toLowerCase()}.`,
          example_sentence_en: `That is really ${en} today.`,
          example_sentence_hi: `आज यह सच में ${enriched.hindi} है।`,
          workplace_variant_de: `Dieser Punkt ist sehr ${de.toLowerCase()}.`,
          casual_variant_de: `Echt ${de.toLowerCase()}!`,
        });
      }
    }
  }

  // === MODE 3: GENERAL GERMAN NOUNS + AUTHENTIC SENTENCES (Scripts & Textbooks) ===
  const nounCap = isGoetheWortliste ? 2000 : 120;
  const nounRegex = /\b(der|die|das)\s+([A-ZÄÖÜ][a-zäöüß]{2,26})\b/g;
  let nm: RegExpExecArray | null;
  let generalNounCount = 0;
  while ((nm = nounRegex.exec(fullText)) !== null && generalNounCount < nounCap && items.length < 2200) {
    const article = nm[1].toLowerCase();
    const noun = nm[2].trim();
    // Skip common PDF headers/meta words
    if (/^(Seite|Wortliste|Kapitel|Lektion|Übung|Aufgabe|Beispiel|Teil|Antwort|Frage|Lösung|Grammatik|Nummer|Person|Plural|Singular|Maskulin|Feminin|Neutrum)$/i.test(noun)) {
      continue;
    }
    const term = `${article} ${noun}`;
    if (seen.has(term.toLowerCase())) continue;

    // Try finding a clean surrounding sentence in the PDF that uses this noun
    const idx = nm.index;
    const windowStr = fullText.slice(Math.max(0, idx - 60), Math.min(fullText.length, idx + 110));
    const sentMatch = windowStr.match(/[A-ZÄÖÜ][^.!?\r\n]{12,95}[.!?]/);
    const candidateSent = sentMatch && !isNoisyLine(sentMatch[0]) ? cleanSentence(sentMatch[0]) : '';

    const enriched = enrichGermanTermWithHindi(term, `${article} (noun)`);
    generalNounCount++;

    addItem({
      item_type: 'word',
      german_text: term,
      article_or_pos: `${article} (noun)`,
      plural_form: '',
      english_meaning: enriched.english,
      hindi_devanagari: enriched.hindi,
      hinglish_anchor: enriched.hinglish,
      hindi_bridge_note: enriched.bridgeNote,
      example_sentence_de: candidateSent || `Ich lerne ${term} aus meinem Kurs.`,
      example_sentence_en: `${enriched.english} (${fileName})`,
      example_sentence_hi: enriched.hindi,
      workplace_variant_de: candidateSent || `Können wir kurz über ${term} sprechen?`,
      casual_variant_de: candidateSent || `Kennst du ${term}?`,
    });
  }

  // Extract clean German example sentences from scripts/workbooks (up to 45 per file)
  if (!isGoetheWortliste) {
    let sentAdded = 0;
    for (const line of lines) {
      if (sentAdded >= 45) break;
      if (line.length < 22 || line.length > 105) continue;
      if (!/^[A-ZÄÖÜ]/.test(line) || !/[.!?]$/.test(line)) continue;
      if (/\b(Ergänzen|Schreiben|Markieren|Hören|Ordnen|Verbinden|Kreuzen|Lesen)\s+Sie\b/i.test(line)) continue;
      if (!/\b(ich|du|wir|Sie|er|sie|mein|der|die|das|ist|sind|habe|haben|kann|muss|möchte|weil|wenn|aber|heute|morgen|gestern)\b/i.test(line)) {
        continue;
      }
      collectedSentences.push(line);
      sentAdded++;
      addItem({
        item_type: 'sentence',
        german_text: line,
        article_or_pos: 'sentence',
        plural_form: '',
        english_meaning: `Course sentence (${fileName.replace(/\.pdf$/i, '')})`,
        hindi_devanagari: 'पाठ्यक्रम अभ्यास वाक्य — सुनें और दोहराएँ',
        hinglish_anchor: 'Real course sentence',
        hindi_bridge_note: `Extracted from ${fileName}. Tap any German word for instant Hindi meaning and listen at 0.75x.`,
        example_sentence_de: line,
        example_sentence_en: `From ${fileName}`,
        example_sentence_hi: `${fileName} का वास्तविक जर्मन वाक्य`,
        workplace_variant_de: line,
        casual_variant_de: line,
      });
    }
  }

  const grammar = extractGrammarFromFile(fileName, collectedSentences);

  return {
    pageCount,
    items,
    grammar,
    summary:
      items.length > 0
        ? `Extracted ${items.length} structured German items & ${grammar.length} grammar rules across ${pageCount} pages from ${fileName}.`
        : `Read ${fileName} (${pageCount} pages), but it looks like a scanned image, so no words could be read. A PDF with selectable text works best.`,
  };
}

/**
 * Ingests a PDF buffer page-by-page (Gemini structured JSON when GEMINI_API_KEY is set,
 * or high-accuracy Goethe/ETH local parser when running free/offline), deduplicates via
 * normalized_key, and bulk-inserts into Postgres.
 */
export async function ingestPdfBuffer(params: {
  buffer: Buffer | Uint8Array;
  fileName: string;
  cefrLevel?: DbCefrLevel;
  pagesPerBatch?: number;
  maxPages?: number;
  onProgress?: (msg: string) => void;
}): Promise<PdfIngestResult> {
  const {
    buffer,
    fileName,
    pagesPerBatch = 3,
    maxPages = 60,
    onProgress = () => {},
  } = params;

  const cefrLevel = params.cefrLevel || detectCefrFromFilename(fileName);
  // Always convert Node Buffer into a pure Uint8Array (pdf.js/unpdf rejects Buffer instances)
  const pdfBytes = new Uint8Array(buffer);

  const db = await ensureDbReady();
  const useGemini = hasGeminiKey();
  const extractedItems: ExtractedVocabItem[] = [];
  const extractedGrammar: ExtractedGrammarPattern[] = [];
  const summaries: string[] = [];
  let totalPages = 1;

  if (useGemini) {
    const srcDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    totalPages = srcDoc.getPageCount();
    const pagesToProcess = Math.min(totalPages, maxPages);

    for (let startIdx = 0; startIdx < pagesToProcess; startIdx += pagesPerBatch) {
      const endIdx = Math.min(startIdx + pagesPerBatch, pagesToProcess);
      const pageRangeLabel = `${startIdx + 1}-${endIdx} of ${totalPages}`;
      onProgress(`Gemini analyzing ${fileName} pages ${pageRangeLabel}...`);

      const subDoc = await PDFDocument.create();
      const indices = Array.from(
        { length: endIdx - startIdx },
        (_, i) => startIdx + i
      );
      const copiedPages = await subDoc.copyPages(srcDoc, indices);
      for (const p of copiedPages) {
        subDoc.addPage(p);
      }
      const subBytes = await subDoc.save();
      const subBase64 = Buffer.from(subBytes).toString('base64');

      try {
        const batch = await extractBatchWithGemini(
          db,
          subBase64,
          fileName,
          cefrLevel,
          pageRangeLabel
        );
        extractedItems.push(...batch.items);
        extractedGrammar.push(...batch.grammar);
        if (batch.summary) summaries.push(batch.summary);
      } catch (err) {
        onProgress(
          `Batch ${pageRangeLabel} skipped: ${
            err instanceof Error ? err.message : 'unknown error'
          }`
        );
      }
    }
  }
  // No key, or Gemini gave nothing (e.g. the budget is used up): read the PDF locally.
  if (!useGemini || extractedItems.length === 0) {
    onProgress(`Extracting structured vocabulary & grammar locally from ${fileName}...`);
    const local = await extractLocallyFromPdfBytes(pdfBytes, fileName);
    totalPages = local.pageCount;
    extractedItems.push(...local.items);
    extractedGrammar.push(...local.grammar);
    if (local.summary) summaries.push(local.summary);
  }

  // Create or find a curriculum unit for this PDF
  const existingMaxRes = await db.query<{ max_order: string }>(
    `SELECT COALESCE(MAX(unit_order), 0)::text AS max_order FROM curriculum_units WHERE cefr_level = $1`,
    [cefrLevel]
  );
  const existingPdfUnit = await db.query<{ id: number }>(
    `SELECT id FROM curriculum_units WHERE source_pdf = $1 AND cefr_level = $2 LIMIT 1`,
    [fileName, cefrLevel]
  );

  let unitId: number;
  if (existingPdfUnit.rows.length > 0) {
    unitId = existingPdfUnit.rows[0].id;
  } else {
    const nextOrder = Number(existingMaxRes.rows[0]?.max_order ?? 0) + 1;
    const cleanTitle = fileName
      .replace(/^(A1\.1|A1\.2|A2\.1|A2\.2|B1)[_-]+/i, '')
      .replace(/\.docx?\.pdf$|\.pdf$/i, '')
      .replace(/[_-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 68);
    const unitRes = await db.query<{ id: number }>(
      `INSERT INTO curriculum_units (cefr_level, unit_order, title, hindi_subtitle, summary, source_pdf, unlocked)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        cefrLevel,
        nextOrder,
        cleanTitle,
        `${cefrLevel} पाठ्यक्रम पीडीएफ़`,
        `Extracted from ${fileName} (${totalPages} pages).`,
        fileName,
        cefrLevel === 'A1.1',
      ]
    );
    unitId = unitRes.rows[0].id;
  }

  // Deduplicate and bulk insert lexicon_items
  const maxRankRes = await db.query<{ max_rank: string }>(
    `SELECT COALESCE(MAX(frequency_rank), 300)::text AS max_rank FROM lexicon_items`
  );
  let nextRank = Number(maxRankRes.rows[0]?.max_rank ?? 300) + 1;

  let wordsInserted = 0;
  let wordsSkippedDuplicate = 0;
  const sampleItems: PdfIngestResult['sampleItems'] = [];

  for (const raw of extractedItems) {
    const germanText = String(raw.german_text || '').trim();
    if (!germanText || germanText.length < 2) continue;

    const itemType = ['word', 'phrase', 'sentence', 'dialogue'].includes(raw.item_type)
      ? raw.item_type
      : germanText.split(/\s+/).length >= 5
        ? 'sentence'
        : 'word';

    const normalizedKey = buildNormalizedKey(cefrLevel, germanText);
    const exDe = String(raw.example_sentence_de || germanText).trim();
    const audioSsml = buildAudioSsml(exDe);

    const insertRes = await db.query<{ id: number }>(
      `INSERT INTO lexicon_items (
         unit_id, item_type, german_text, article_or_pos, plural_form,
         english_meaning, hindi_bridge_note, hindi_devanagari, hinglish_anchor,
         example_sentence_de, example_sentence_en, example_sentence_hi,
         workplace_variant_de, casual_variant_de, audio_ssml,
         frequency_rank, source_pdf, normalized_key
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       ON CONFLICT (normalized_key) DO NOTHING
       RETURNING id`,
      [
        unitId,
        itemType,
        germanText,
        String(raw.article_or_pos || '').trim(),
        String(raw.plural_form || '').trim(),
        String(raw.english_meaning || 'Imported German item').trim(),
        String(raw.hindi_bridge_note || raw.hinglish_anchor || 'PDF syllabus item').trim(),
        String(raw.hindi_devanagari || '').trim(),
        String(raw.hinglish_anchor || '').trim(),
        exDe,
        String(raw.example_sentence_en || raw.english_meaning || '').trim(),
        String(raw.example_sentence_hi || raw.hindi_devanagari || '').trim(),
        String(raw.workplace_variant_de || exDe).trim(),
        String(raw.casual_variant_de || exDe).trim(),
        audioSsml,
        nextRank++,
        fileName,
        normalizedKey,
      ]
    );

    if (insertRes.rows.length > 0) {
      const id = insertRes.rows[0].id;
      wordsInserted++;
      await db.query(
        `INSERT INTO user_memory_state (item_id, status) VALUES ($1, 'unseen') ON CONFLICT (item_id) DO NOTHING`,
        [id]
      );
      if (sampleItems.length < 8) {
        sampleItems.push({
          id,
          german_text: germanText,
          english_meaning: String(raw.english_meaning || ''),
          hindi_devanagari: String(raw.hindi_devanagari || ''),
          item_type: itemType,
        });
      }
    } else {
      wordsSkippedDuplicate++;
    }
  }

  let grammarInserted = 0;
  for (const gp of extractedGrammar) {
    const name = String(gp.pattern_name || '').trim();
    const rule = String(gp.simple_hindi_rule || '').trim();
    if (!name || !rule) continue;
    const examples = Array.isArray(gp.pattern_examples_json)
      ? gp.pattern_examples_json.slice(0, 5)
      : [];

    const gRes = await db.query<{ id: number }>(
      `INSERT INTO grammar_patterns (unit_id, pattern_name, simple_hindi_rule, pattern_examples_json)
       VALUES ($1, $2, $3, $4::jsonb)
       ON CONFLICT (unit_id, pattern_name) DO NOTHING
       RETURNING id`,
      [unitId, name, rule, JSON.stringify(examples)]
    );
    if (gRes.rows.length > 0) grammarInserted++;
  }

  const finalSummary =
    summaries[0] ||
    `Processed ${totalPages} pages from ${fileName}: inserted ${wordsInserted} new items and ${grammarInserted} grammar patterns.`;

  await db.query(
    `INSERT INTO pdf_ingestion_logs (file_name, cefr_level, page_count, words_inserted, grammar_inserted, summary)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [fileName, cefrLevel, totalPages, wordsInserted, grammarInserted, finalSummary]
  );

  return {
    fileName,
    cefrLevel,
    unitId,
    pageCount: totalPages,
    wordsInserted,
    wordsSkippedDuplicate,
    grammarInserted,
    mode: useGemini ? 'gemini' : 'local-text',
    summary: finalSummary,
    sampleItems,
  };
}
