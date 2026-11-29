export interface GrammarCheatTable {
  headers: string[];
  rows: string[][];
}

export interface GrammarExample {
  de: string;
  en: string;
  hindi: string;
}

export interface GrammarDrillQuestion {
  id: string;
  promptDe: string;
  promptEn: string;
  options: string[];
  correctIndex: number;
  explanationEn: string;
  explanationHindi: string;
}

export interface GrammarTopicFull {
  id: string;
  level: 'A1.1' | 'A1.2' | 'A2.1' | 'A2.2' | 'B1';
  category:
    | 'Verbs & Tenses'
    | 'Cases & Articles'
    | 'Sentence Structure'
    | 'Prepositions'
    | 'Adjectives & Style';
  title: string;
  subtitle: string;
  englishRule: string;
  hindiParallel: string;
  cheatTable?: GrammarCheatTable;
  examples: GrammarExample[];
  drills: GrammarDrillQuestion[];
}

export const GRAMMAR_TOPICS_A1: GrammarTopicFull[] = [
  {
    id: 'g-a11-pronouns-sein-haben',
    level: 'A1.1',
    category: 'Verbs & Tenses',
    title: 'Personal Pronouns, sein (to be) & haben (to have)',
    subtitle: 'The two backbone verbs powering 70% of everyday German & Perfekt past tense',
    englishRule:
      'German has three "you" forms: du (singular casual), ihr (plural casual), and Sie (formal singular & plural — always capitalized). Master sein and haben cold because they also build past tense (Perfekt).',
    hindiParallel:
      'German "Sie" = Hindi "आप" (formal), "du" = "तुम" (casual), "ihr" = "तुम सब" (plural casual). Just like Hindi होना (sein) and पास होना (haben), these are your core anchors.',
    cheatTable: {
      headers: ['Pronoun', 'English / Hindi', 'sein (to be)', 'haben (to have)'],
      rows: [
        ['ich', 'I / मैं', 'bin', 'habe'],
        ['du', 'you (casual) / तुम', 'bist', 'hast'],
        ['er / sie / es', 'he / she / it / वह', 'ist', 'hat'],
        ['wir', 'we / हम', 'sind', 'haben'],
        ['ihr', 'you all / तुम सब', 'seid', 'habt'],
        ['sie / Sie', 'they / you (formal आप)', 'sind', 'haben'],
      ],
    },
    examples: [
      { de: 'Ich bin Ingenieur und habe eine Wohnung in Zürich.', en: 'I am an engineer and have an apartment in Zurich.', hindi: 'मैं इंजीनियर हूँ और मेरे पास ज़्यूरिख में एक फ़्लैट है।' },
      { de: 'Bist du heute im Büro?', en: 'Are you in the office today? (casual)', hindi: 'क्या तुम आज ऑफ़िस में हो?' },
      { de: 'Haben Sie morgen kurz Zeit?', en: 'Do you have a moment tomorrow? (formal)', hindi: 'क्या कल आपके पास थोड़ा समय है?' },
      { de: 'Wir sind pünktlich und haben alle Unterlagen dabei.', en: 'We are on time and have all documents with us.', hindi: 'हम समय पर हैं और हमारे पास सारे दस्तावेज़ हैं।' },
    ],
    drills: [
      {
        id: 'd-sein-1',
        promptDe: '___ Sie neu hier im Team?',
        promptEn: 'Are you (formal) new here on the team?',
        options: ['Bist', 'Sind', 'Seid'],
        correctIndex: 1,
        explanationEn: 'Formal "Sie" always takes "sind" (same as wir/sie plural).',
        explanationHindi: 'Formal "Sie" (आप) के साथ हमेशा "sind" आता है।',
      },
      {
        id: 'd-sein-2',
        promptDe: 'Mein Bruder ___ heute leider keine Zeit.',
        promptEn: 'Unfortunately my brother has no time today.',
        options: ['habe', 'hast', 'hat'],
        correctIndex: 2,
        explanationEn: '"Mein Bruder" = er (he) → "hat" (notice the "b" drops!).',
        explanationHindi: '"Mein Bruder" (er) के साथ "hat" आता है।',
      },
    ],
  },
  {
    id: 'g-a11-regular-verbs',
    level: 'A1.1',
    category: 'Verbs & Tenses',
    title: 'Regular Verb Conjugation (Präsens)',
    subtitle: 'One simple 6-ending formula unlocks thousands of German verbs',
    englishRule:
      'Remove "-en" from the infinitive (e.g. lernen → lern-) and attach: -e (ich), -st (du), -t (er/sie/es), -en (wir), -t (ihr), -en (sie/Sie). If the stem ends in -t or -d (arbeiten), add a buffer "-e-" (du arbeitest, er arbeitet).',
    hindiParallel:
      'Memorize the rhythmic chant: "e - st - t - en - t - en"! Works for lernen, wohnen, kommen, machen, kaufen, fragen, bestellen, and hundreds more.',
    cheatTable: {
      headers: ['Pronoun', 'Ending', 'lernen (learn)', 'arbeiten (work, -t stem)'],
      rows: [
        ['ich', '-e', 'lerne', 'arbeite'],
        ['du', '-st / -est', 'lernst', 'arbeitest'],
        ['er / sie / es', '-t / -et', 'lernt', 'arbeitet'],
        ['wir / sie / Sie', '-en', 'lernen', 'arbeiten'],
        ['ihr', '-t / -et', 'lernt', 'arbeitet'],
      ],
    },
    examples: [
      { de: 'Ich wohne seit zwei Jahren in der Schweiz.', en: 'I have lived in Switzerland for two years.', hindi: 'मैं दो साल से स्विट्ज़रलैंड में रहता हूँ।' },
      { de: 'Wo arbeitest du aktuell?', en: 'Where do you currently work?', hindi: 'तुम अभी कहाँ काम करते हो?' },
      { de: 'Sie lernt jeden Morgen zehn Minuten Deutsch.', en: 'She learns German for ten minutes every morning.', hindi: 'वह हर सुबह दस मिनट जर्मन सीखती है।' },
      { de: 'Wir bestellen gleich das Mittagessen.', en: 'We are ordering lunch right away.', hindi: 'हम अभी लंच ऑर्डर कर रहे हैं।' },
    ],
    drills: [
      {
        id: 'd-reg-1',
        promptDe: 'Wann ___ du normalerweise mit der Arbeit?',
        promptEn: 'When do you normally finish/start working? (verb: starten)',
        options: ['startst', 'startest', 'startet'],
        correctIndex: 1,
        explanationEn: 'Stems ending in -t add "-est" for "du" so you can pronounce it smoothly: du startest.',
        explanationHindi: '-t पर ख़त्म होने वाली क्रियाओं में "du" के साथ "-est" जुड़ता है: du startest।',
      },
    ],
  },
  {
    id: 'g-a11-irregular-verbs',
    level: 'A1.1',
    category: 'Verbs & Tenses',
    title: 'Stem-Changing Irregular Verbs (e→i, e→ie, a→ä)',
    subtitle: 'Only "du" and "er/sie/es" shift their vowel — never ich or wir!',
    englishRule:
      'High-frequency verbs like sprechen, essen, geben, nehmen, lesen, sehen, fahren, and schlafen change their stem vowel ONLY in 2nd & 3rd person singular (du & er/sie/es). ich, wir, ihr, and Sie stay completely regular!',
    hindiParallel:
      'Great news: "ich" और "wir" कभी नहीं बदलते! सिर्फ़ "du" और "er/sie/es" में vowel बदलता है — जैसे sprechen → du sprichst, fahren → er fährt।',
    cheatTable: {
      headers: ['Pattern', 'Infinitive', 'ich (normal)', 'du (shifted!)', 'er/sie/es (shifted!)'],
      rows: [
        ['e → i', 'sprechen (speak)', 'spreche', 'sprichst', 'spricht'],
        ['e → i', 'nehmen (take)', 'nehme', 'nimmst', 'nimmt'],
        ['e → ie', 'lesen (read)', 'lese', 'liest', 'liest'],
        ['e → ie', 'sehen (see)', 'sehe', 'siehst', 'sieht'],
        ['a → ä', 'fahren (drive/ride)', 'fahre', 'fährst', 'fährt'],
        ['a → ä', 'schlafen (sleep)', 'schlafe', 'schläfst', 'schläft'],
      ],
    },
    examples: [
      { de: 'Sprichst du auch Hindi und Englisch?', en: 'Do you also speak Hindi and English?', hindi: 'क्या तुम हिंदी और अंग्रेज़ी भी बोलते हो?' },
      { de: 'Der Zug fährt pünktlich um acht Uhr ab.', en: 'The train departs punctually at eight o’clock.', hindi: 'ट्रेन ठीक आठ बजे छूटती है।' },
      { de: 'Sie liest jeden Abend ein Kapitel.', en: 'She reads a chapter every evening.', hindi: 'वह हर शाम एक अध्याय पढ़ती है।' },
      { de: 'Er nimmt heute das Fahrrad statt der Bahn.', en: 'He is taking the bicycle instead of the train today.', hindi: 'वह आज ट्रेन की बजाय साइकिल ले रहा है।' },
    ],
    drills: [
      {
        id: 'd-irreg-1',
        promptDe: 'Welchen Zug ___ du morgen früh?',
        promptEn: 'Which train are you taking tomorrow morning? (nehmen)',
        options: ['nehmst', 'nimmst', 'nimmt'],
        correctIndex: 1,
        explanationEn: 'nehmen shifts e → i and doubles the m: du nimmst, er nimmt.',
        explanationHindi: 'nehmen में "du" के साथ "nimmst" बनता है।',
      },
      {
        id: 'd-irreg-2',
        promptDe: 'Meine Kollegin ___ sehr gut Deutsch.',
        promptEn: 'My colleague speaks very good German. (sprechen)',
        options: ['sprecht', 'sprechst', 'spricht'],
        correctIndex: 2,
        explanationEn: '3rd person singular (sie) of sprechen shifts e → i: spricht.',
        explanationHindi: '"Meine Kollegin" (sie) के साथ e→i बदलकर "spricht" बनता है।',
      },
    ],
  },
  {
    id: 'g-a11-articles-gender',
    level: 'A1.1',
    category: 'Cases & Articles',
    title: 'Articles & Gender Shortcuts (der / die / das)',
    subtitle: 'Stop guessing gender — 75% of German nouns follow predictable endings',
    englishRule:
      'Every German noun is capitalized and has a grammatical gender: masculine (der), feminine (die), or neuter (das). Plural is ALWAYS "die". Memorize the 100%-reliable suffix rules below to instantly know hundreds of articles.',
    hindiParallel:
      'हिंदी की तरह हर वस्तु का लिंग होता है, पर जर्मन में endings से लिंग पकड़ना बेहद आसान है: -ung/-heit/-keit/-tät/-ion = हमेशा "die", और -chen/-lein = हमेशा "das"!',
    cheatTable: {
      headers: ['Gender', '100% / High-Confidence Endings', 'Examples'],
      rows: [
        ['der (Masc)', '-er (people/tools), -ling, -ismus, days/months/seasons', 'der Lehrer, der Montag, der Sommer, der Zug'],
        ['die (Fem)', '-ung, -heit, -keit, -schaft, -tät, -ion, -ik, most -e', 'die Wohnung, die Gesundheit, die Priorität, die Frage'],
        ['das (Neut)', '-chen, -lein, -ment, -um, -nis, Ge-..., verb nouns', 'das Mädchen, das Dokument, das Studium, das Essen'],
        ['die (Plural)', 'ALL plurals take "die" in Nominativ/Akkusativ!', 'die Termine, die Züge, die Kinder'],
      ],
    },
    examples: [
      { de: 'Die Besprechung dauert dreißig Minuten.', en: 'The meeting lasts thirty minutes.', hindi: 'मीटिंग तीस मिनट चलती है। (-ung = die!)' },
      { de: 'Das Brötchen ist noch warm.', en: 'The bread roll is still warm.', hindi: 'ब्रेड रोल अभी गरम है। (-chen = das!)' },
      { de: 'Der Montag ist immer sehr produktiv.', en: 'Monday is always very productive.', hindi: 'सोमवार हमेशा बहुत उपयोगी होता है। (days = der!)' },
    ],
    drills: [
      {
        id: 'd-gen-1',
        promptDe: '___ Entscheidung war wirklich sinnvoll.',
        promptEn: 'The decision was really sensible.',
        options: ['Der', 'Die', 'Das'],
        correctIndex: 1,
        explanationEn: '100% of nouns ending in "-ung" are feminine ("die")!',
        explanationHindi: '"-ung" पर ख़त्म होने वाले 100% शब्द "die" होते हैं!',
      },
      {
        id: 'd-gen-2',
        promptDe: '___ Universität liegt im Zentrum.',
        promptEn: 'The university is located in the center.',
        options: ['Der', 'Die', 'Das'],
        correctIndex: 1,
        explanationEn: 'All nouns ending in "-tät" (Universität, Qualität, Priorität) are feminine ("die").',
        explanationHindi: '"-tät" पर ख़त्म होने वाले सभी शब्द "die" होते हैं।',
      },
    ],
  },
  {
    id: 'g-a11-v2-wfragen',
    level: 'A1.1',
    category: 'Sentence Structure',
    title: 'Word Order: V2 Rule, W-Fragen & Yes/No Questions',
    subtitle: 'Master the 3 sentence blueprints that govern every main clause',
    englishRule:
      '1) Statement: Conjugated verb ALWAYS sits in Position 2 — if Time/Place moves to Position 1, the Subject flips to Position 3 ("Heute arbeite ich"). 2) W-Question (Wer, Was, Wo, Wann, Warum, Wie): W-word in Position 1, Verb in Position 2. 3) Yes/No Question: Verb sits right in Position 1 ("Kommst du?").',
    hindiParallel:
      'जर्मन वाक्य को 4 कुर्सियों की तरह देखें — सीधी बात में क्रिया हमेशा सीट #2 पर जमी रहती है, और हाँ/ना वाले सवाल में क्रिया सीट #1 पर आ जाती है!',
    cheatTable: {
      headers: ['Sentence Type', 'Seat 1', 'Seat 2 (Verb)', 'Seat 3', 'Rest'],
      rows: [
        ['Standard', 'Ich', 'fahre', 'morgen', 'nach Berlin.'],
        ['Time First (Inversion)', 'Morgen', 'fahre', 'ich', 'nach Berlin.'],
        ['W-Question', 'Wann', 'fährst', 'du', 'nach Berlin?'],
        ['Yes/No Question', 'Fährst', 'du', 'morgen', 'nach Berlin?'],
      ],
    },
    examples: [
      { de: 'Heute lerne ich zwanzig neue Wörter.', en: 'Today I am learning twenty new words.', hindi: 'आज मैं बीस नए शब्द सीख रहा हूँ।' },
      { de: 'Woher kommen Sie ursprünglich?', en: 'Where do you originally come from?', hindi: 'आप मूल रूप से कहाँ से हैं?' },
      { de: 'Hast du morgen Abend Zeit?', en: 'Do you have time tomorrow evening?', hindi: 'क्या कल शाम तुम्हारे पास समय है?' },
    ],
    drills: [
      {
        id: 'd-v2-1',
        promptDe: 'Am Montag ___ im Büro.',
        promptEn: 'On Monday I am working in the office.',
        options: ['ich arbeite', 'arbeite ich', 'arbeiten ich'],
        correctIndex: 1,
        explanationEn: '"Am Montag" occupies Seat #1, so the conjugated verb "arbeite" MUST sit in Seat #2 before "ich".',
        explanationHindi: '"Am Montag" सीट #1 पर है, इसलिए क्रिया "arbeite" सीट #2 पर आएगी: "Am Montag arbeite ich".',
      },
    ],
  },
  {
    id: 'g-a11-negation',
    level: 'A1.1',
    category: 'Cases & Articles',
    title: 'Negation: "nicht" vs "kein / keine"',
    subtitle: 'Never hesitate between nicht and kein again',
    englishRule:
      'Use "kein/keine/keinen" to negate nouns that have an indefinite article (ein/eine) OR no article at all ("Ich habe keine Zeit", "Ich trinke keinen Kaffee"). Use "nicht" to negate verbs, adjectives, adverbs, definite nouns ("nicht den Film"), and prepositional phrases.',
    hindiParallel:
      'सीधा नियम: संज्ञा (noun) से पहले "ein" हो या कुछ न हो → "kein/keine" लगाओ। क्रिया या विशेषण (adjective) के लिए → "nicht" लगाओ!',
    cheatTable: {
      headers: ['Positive', 'Negative', 'Rule'],
      rows: [
        ['Ich habe ein Auto.', 'Ich habe kein Auto.', 'Negate ein/eine → kein/keine'],
        ['Ich habe Zeit.', 'Ich habe keine Zeit.', 'Negate zero-article noun → kein(e)'],
        ['Das ist teuer.', 'Das ist nicht teuer.', 'Negate adjective → nicht before adj'],
        ['Ich komme heute.', 'Ich komme heute nicht.', 'Negate verb → nicht near end'],
      ],
    },
    examples: [
      { de: 'Ich habe leider keine Zeit für ein Treffen.', en: 'Unfortunately I have no time for a meeting.', hindi: 'दुर्भाग्य से मेरे पास मीटिंग के लिए समय नहीं है।' },
      { de: 'Das Problem ist nicht so groß.', en: 'The problem is not that big.', hindi: 'समस्या इतनी बड़ी नहीं है।' },
      { de: 'Ich trinke heute keinen Kaffee mehr.', en: 'I am not drinking any more coffee today.', hindi: 'आज मैं अब और कॉफ़ी नहीं पी रहा।' },
    ],
    drills: [
      {
        id: 'd-neg-1',
        promptDe: 'Ich habe heute ___ Hunger.',
        promptEn: 'I am not hungry today (literally: I have no hunger).',
        options: ['nicht', 'keinen', 'keine'],
        correctIndex: 1,
        explanationEn: '"der Hunger" is a masculine noun in Akkusativ with no article → "keinen Hunger".',
        explanationHindi: '"der Hunger" पुल्लिंग संज्ञा है (Akkusativ) → "keinen Hunger" लगेगा।',
      },
    ],
  },
  {
    id: 'g-a11-separable-verbs',
    level: 'A1.1',
    category: 'Verbs & Tenses',
    title: 'Separable vs Inseparable Prefix Verbs',
    subtitle: 'Why prefixes like "auf-", "an-", "ab-" fly to the end — and "ver-/be-" stay glued',
    englishRule:
      'Separable prefixes (ab-, an-, auf-, aus-, ein-, mit-, vor-, zu-, zurück-) split off in present tense and jump to the VERY END of the clause ("Ich rufe dich an"). Inseparable prefixes (be-, emp-, ent-, er-, ge-, miss-, ver-, zer-) NEVER split and NEVER take "ge-" in Perfekt!',
    hindiParallel:
      'हिंदी बोलने वालों के लिए मज़ेदार ट्रिक: separable prefix (an/auf/ab) वाक्य के आख़िर में जाता है! और be-/er-/ver- वाले verb कभी नहीं टूटते और न ही Perfekt में "ge-" लेते हैं।',
    cheatTable: {
      headers: ['Type', 'Prefixes', 'Present Example', 'Perfekt Past'],
      rows: [
        ['Separable (splits!)', 'ab, an, auf, aus, ein, mit, vor, zu', 'Ich stehe um 7 Uhr auf.', 'Ich bin aufgestanden.'],
        ['Inseparable (glued)', 'be, er, ver, ent, emp, zer', 'Ich verstehe alles.', 'Ich habe alles verstanden.'],
      ],
    },
    examples: [
      { de: 'Das Meeting fängt pünktlich um zehn Uhr an.', en: 'The meeting starts punctually at ten o’clock.', hindi: 'मीटिंग ठीक दस बजे शुरू होती है।' },
      { de: 'Ich kaufe nach der Arbeit kurz ein.', en: 'I do a quick grocery shop after work.', hindi: 'मैं काम के बाद थोड़ी ख़रीदारी करता हूँ।' },
      { de: 'Ich habe meinen Schlüssel im Büro vergessen.', en: 'I forgot my key in the office.', hindi: 'मैं अपनी चाबी ऑफ़िस में भूल गया।' },
    ],
    drills: [
      {
        id: 'd-sep-1',
        promptDe: 'Ich ___ dich heute Abend um acht Uhr ___.',
        promptEn: 'I will call you this evening at eight o’clock. (anrufen)',
        options: ['anrufe ... -', 'rufe ... an', 'rufe ... auf'],
        correctIndex: 1,
        explanationEn: 'anrufen is separable: conjugate "rufen" in Seat #2 and send "an" to the very end!',
        explanationHindi: 'anrufen अलग होने वाली क्रिया है: "rufe" सीट #2 पर और "an" सबसे आख़िर में!',
      },
    ],
  },
  {
    id: 'g-a12-akkusativ',
    level: 'A1.2',
    category: 'Cases & Articles',
    title: 'Akkusativ Case (Direct Object)',
    subtitle: 'The easiest case rule in German: ONLY masculine "der" changes!',
    englishRule:
      'Use Akkusativ for the direct object (who/what is directly acted upon — after haben, brauchen, suchen, kaufen, trinken, essen, sehen, nehmen, kennen, es gibt). Only masculine changes: der → den, ein → einen, mein → meinen. Feminine (die), neuter (das), and plural stay 100% identical!',
    hindiParallel:
      'रिलैक्स! Akkusativ में "die" और "das" बिल्कुल नहीं बदलते — बस "der" को "den" और "ein" को "einen" बना दो!',
    cheatTable: {
      headers: ['Gender', 'Nominativ (Subject)', 'Akkusativ (Direct Object)', 'Example'],
      rows: [
        ['Masculine ★', 'der / ein / kein', 'den / einen / keinen', 'Ich trinke einen Kaffee.'],
        ['Feminine', 'die / eine / keine', 'die / eine / keine', 'Ich lese eine E-Mail.'],
        ['Neuter', 'das / ein / kein', 'das / ein / kein', 'Ich kaufe ein Ticket.'],
        ['Plural', 'die / - / keine', 'die / - / keine', 'Ich habe keine Fragen.'],
      ],
    },
    examples: [
      { de: 'Ich brauche einen neuen Laptop für die Arbeit.', en: 'I need a new laptop for work.', hindi: 'मुझे काम के लिए एक नया लैपटॉप चाहिए।' },
      { de: 'Kennst du den neuen Kollegen schon?', en: 'Do you already know the new colleague?', hindi: 'क्या तुम नए सहकर्मी को पहले से जानते हो?' },
      { de: 'Es gibt hier einen tollen Park in der Nähe.', en: 'There is a great park nearby here.', hindi: 'यहाँ पास में एक बढ़िया पार्क है।' },
    ],
    drills: [
      {
        id: 'd-akk-1',
        promptDe: 'Ich suche ___ ruhigen Arbeitsplatz.',
        promptEn: 'I am looking for a quiet workspace. (der Arbeitsplatz)',
        options: ['ein', 'einen', 'einem'],
        correctIndex: 1,
        explanationEn: 'suchen takes Akkusativ, and der Arbeitsplatz is masculine → "einen".',
        explanationHindi: 'suchen के साथ Akkusativ लगता है, और der Arbeitsplatz पुल्लिंग है → "einen"!',
      },
    ],
  },
  {
    id: 'g-a12-dativ',
    level: 'A1.2',
    category: 'Cases & Articles',
    title: 'Dativ Case (Indirect Object & Dativ Verbs)',
    subtitle: 'For "to/for whom" + essential verbs like helfen, danken, gefallen, gehören, passen',
    englishRule:
      'Use Dativ for the indirect recipient ("I send MY COLLEAGUE an email") and after core Dativ verbs: helfen (help), danken (thank), gefallen (please/like), gehören (belong), passen (suit), schmecken (taste), antworten (reply). Remember "MRMN": deM, deR, deM, deN (+n on plural nouns)!',
    hindiParallel:
      'Dativ = हिंदी का "को" (दोस्त को, बॉस को)! छोटा कोड याद रखो: M-R-M-N → der→dem, die→der, das→dem, Plural→den (+n)!',
    cheatTable: {
      headers: ['Gender', 'Nominativ', 'Dativ (M-R-M-N)', 'Pronoun (to me/you/him/her)'],
      rows: [
        ['Masculine', 'der / ein', 'dem / einem', 'ich → mir, du → dir'],
        ['Feminine', 'die / eine', 'der / einer', 'er/es → ihm, sie → ihr'],
        ['Neuter', 'das / ein', 'dem / einem', 'wir → uns, ihr → euch'],
        ['Plural', 'die', 'den (+ -n on noun)', 'sie → ihnen, Sie → Ihnen'],
      ],
    },
    examples: [
      { de: 'Kannst du mir bitte kurz helfen?', en: 'Can you please help me briefly?', hindi: 'क्या तुम मेरी थोड़ी मदद कर सकते हो?' },
      { de: 'Ich schicke dem Kunden heute den Bericht.', en: 'I am sending the report to the client today.', hindi: 'मैं आज क्लाइंट को रिपोर्ट भेज रहा हूँ।' },
      { de: 'Wie gefällt Ihnen die neue Wohnung?', en: 'How do you like the new apartment?', hindi: 'आपको नया फ़्लैट कैसा लगा?' },
      { de: 'Der Termin passt mir am Donnerstag perfekt.', en: 'The appointment suits me perfectly on Thursday.', hindi: 'गुरुवार का अपॉइंटमेंट मुझे बिल्कुल सूट करता है।' },
    ],
    drills: [
      {
        id: 'd-dat-1',
        promptDe: 'Ich danke ___ für die schnelle Hilfe!',
        promptEn: 'I thank you (formal) for the quick help!',
        options: ['Sie', 'Ihnen', 'Ihr'],
        correctIndex: 1,
        explanationEn: 'danken ALWAYS takes Dativ → formal Sie becomes "Ihnen" (and casual du becomes "dir").',
        explanationHindi: 'danken हमेशा Dativ लेता है → Sie का रूप "Ihnen" बन जाता है।',
      },
    ],
  },
  {
    id: 'g-a12-modal-verbs',
    level: 'A1.2',
    category: 'Verbs & Tenses',
    title: 'Modal Verbs (können, müssen, dürfen, wollen, sollen, möchten)',
    subtitle: 'Express ability, necessity, permission, and politeness effortlessly',
    englishRule:
      'Conjugate the modal verb in Seat #2 and kick the main verb (infinitive) to the VERY END of the sentence! Notice that in all modal verbs, "ich" and "er/sie/es" are IDENTICAL (no -e or -t ending: ich kann / er kann, ich muss / er muss).',
    hindiParallel:
      'सुपर आसान: modal क्रिया सीट #2 पर, और मुख्य क्रिया बिल्कुल हिंदी की तरह सबसे आख़िर में! ("मैं कार्ड से पे कर सकता हूँ" → "Ich kann mit Karte bezahlen.")',
    cheatTable: {
      headers: ['Modal', 'Meaning', 'ich / er / sie / es', 'du', 'wir / Sie'],
      rows: [
        ['können', 'can / able to', 'kann', 'kannst', 'können'],
        ['müssen', 'must / have to', 'muss', 'musst', 'müssen'],
        ['dürfen', 'may / allowed to', 'darf', 'darfst', 'dürfen'],
        ['wollen', 'want to', 'will', 'willst', 'wollen'],
        ['sollen', 'should / supposed to', 'soll', 'sollst', 'sollen'],
        ['möchten', 'would like (polite)', 'möchte', 'möchtest', 'möchten'],
      ],
    },
    examples: [
      { de: 'Kann ich hier mit Karte bezahlen?', en: 'Can I pay by card here?', hindi: 'क्या मैं यहाँ कार्ड से भुगतान कर सकता हूँ?' },
      { de: 'Wir müssen das Projekt bis Freitag abschließen.', en: 'We must finish the project by Friday.', hindi: 'हमें शुक्रवार तक प्रोजेक्ट पूरा करना होगा।' },
      { de: 'Darf ich kurz eine Frage stellen?', en: 'May I ask a quick question?', hindi: 'क्या मैं एक छोटा सवाल पूछ सकता हूँ?' },
    ],
    drills: [
      {
        id: 'd-mod-1',
        promptDe: 'Er ___ morgen leider früher nach Hause gehen.',
        promptEn: 'Unfortunately he has to go home earlier tomorrow.',
        options: ['musst', 'muss', 'müssen'],
        correctIndex: 1,
        explanationEn: 'For modal verbs, ich and er/sie/es share the exact same form with NO -t: "er muss".',
        explanationHindi: 'Modal verbs में ich और er/sie/es बिल्कुल एक जैसे होते हैं: "er muss".',
      },
    ],
  },
  {
    id: 'g-a12-imperativ',
    level: 'A1.2',
    category: 'Verbs & Tenses',
    title: 'Imperativ (Polite Requests & Commands)',
    subtitle: 'Put the verb in Seat #1 for clear polite requests or friendly nudges',
    englishRule:
      'Formal (Sie): Verb + Sie ("Sprechen Sie bitte langsamer!"). Casual plural (ihr): normal ihr-form without "ihr" ("Kommt herein!"). Casual singular (du): drop "-st" from du-form and drop umlaut on a→ä ("Fahr vorsichtig!", "Lies das!", "Sprich lauter!"). Exception: sein → Sei / Seid / Seien Sie!',
    hindiParallel:
      'अनुरोध/आदेश के लिए क्रिया को सीट #1 पर रखो: आप (Sie) = "Kommen Sie bitte!", तुम (du) = "Komm bitte!"',
    cheatTable: {
      headers: ['Verb', 'Formal (Sie / आप)', 'Casual (du / तुम)', 'Plural (ihr)'],
      rows: [
        ['kommen', 'Kommen Sie bitte!', 'Komm bitte!', 'Kommt bitte!'],
        ['sprechen', 'Sprechen Sie langsamer!', 'Sprich langsamer!', 'Sprecht langsamer!'],
        ['fahren', 'Fahren Sie geradeaus!', 'Fahr geradeaus!', 'Fahrt geradeaus!'],
        ['sein', 'Seien Sie pünktlich!', 'Sei pünktlich!', 'Seid pünktlich!'],
      ],
    },
    examples: [
      { de: 'Füllen Sie bitte dieses Formular aus!', en: 'Please fill out this form!', hindi: 'कृपया यह फ़ॉर्म भर दीजिए!' },
      { de: 'Gib mir einfach kurz Bescheid!', en: 'Just let me know briefly!', hindi: 'बस मुझे थोड़ा बता देना!' },
      { de: 'Nimm dir ruhig noch einen Kaffee!', en: 'Feel free to grab yourself another coffee!', hindi: 'आराम से एक और कॉफ़ी ले लो!' },
    ],
    drills: [
      {
        id: 'd-imp-1',
        promptDe: '___ mir bitte kurz den Link auf Slack!',
        promptEn: 'Please send me the link on Slack! (casual du: schicken)',
        options: ['Schickst', 'Schick', 'Schicken'],
        correctIndex: 1,
        explanationEn: 'Drop "-st" from "du schickst" → "Schick!"',
        explanationHindi: '"du schickst" से "-st" हटाओ → "Schick!"',
      },
    ],
  },
  {
    id: 'g-a12-possessive',
    level: 'A1.2',
    category: 'Cases & Articles',
    title: 'Possessive Articles (mein, dein, sein, ihr, unser, Ihr)',
    subtitle: 'Saying "my, your, his, her, our" with the exact same endings as ein/eine',
    englishRule:
      'Pick the owner stem first (ich→mein, du→dein, er/es→sein, sie→ihr, wir→unser, ihr→euer, sie/Sie→ihr/Ihr), then add the EXACT same case ending as "ein/eine/einen/einem/einer" based on the owned noun!',
    hindiParallel:
      'पहले मालिक चुनो (मेरा=mein, तुम्हारा=dein, आपका=Ihr), फिर ठीक "ein/eine/einen" वाला ending लगा दो — कोई नया टेबल नहीं रटना!',
    cheatTable: {
      headers: ['Owner', 'Base Stem', 'Masc/Neut (Nom)', 'Fem/Plural (Nom)', 'Masc Akkusativ'],
      rows: [
        ['ich (my)', 'mein-', 'mein Name', 'meine Arbeit', 'meinen Zug'],
        ['du (your)', 'dein-', 'dein Termin', 'deine Frage', 'deinen Chef'],
        ['er / es (his/its)', 'sein-', 'sein Büro', 'seine E-Mail', 'seinen Schlüssel'],
        ['sie (her)', 'ihr-', 'ihr Team', 'ihre Idee', 'ihren Kaffee'],
        ['wir (our)', 'unser-', 'unser Projekt', 'unsere Lösung', 'unseren Plan'],
        ['Sie (your formal)', 'Ihr-', 'Ihr Ausweis', 'Ihre Adresse', 'Ihren Vertrag'],
      ],
    },
    examples: [
      { de: 'Ich habe meinen Ausweis zu Hause vergessen.', en: 'I forgot my ID at home.', hindi: 'मैं अपना पहचान पत्र घर पर भूल गया।' },
      { de: 'Vielen Dank für Ihre schnelle Rückmeldung!', en: 'Thank you very much for your quick reply!', hindi: 'आपके तुरंत जवाब के लिए बहुत धन्यवाद!' },
      { de: 'Unser Team trifft sich jeden Dienstag.', en: 'Our team meets every Tuesday.', hindi: 'हमारी टीम हर मंगलवार को मिलती है।' },
    ],
    drills: [
      {
        id: 'd-pos-1',
        promptDe: 'Ich schicke ___ Managerin heute das Update.',
        promptEn: 'I am sending my (female) manager the update today.',
        options: ['meine', 'meiner', 'meinen'],
        correctIndex: 1,
        explanationEn: 'Recipient is Dativ feminine ("die Managerin" → "der") → "meiner Managerin".',
        explanationHindi: 'Dativ feminine (die → der) के कारण "meiner Managerin" होगा।',
      },
    ],
  },
  {
    id: 'g-a12-perfekt',
    level: 'A1.2',
    category: 'Verbs & Tenses',
    title: 'Spoken Past Tense — Perfekt (haben / sein + Partizip II)',
    subtitle: '90% of spoken German past tense uses this single 2-part frame',
    englishRule:
      'Put conjugated "haben" (most verbs) or "sein" (movement A→B like gehen/fahren/kommen/fliegen, state change like aufwachen/werden, plus bleiben & passieren) in Seat #2, and put the Partizip II at the VERY END: regular ge+stem+t (gemacht), irregular ge+stem+en (gesprochen), separable an+ge+stem+t (angerufen), inseparable & -ieren take NO ge- (verstanden, studiert).',
    hindiParallel:
      'बोलचाल में भूतकाल (Perfekt): "habe/bin" सीट #2 पर और "ge-..." वाला काम सबसे आख़िर में — बिल्कुल हिंदी की तरह! चलने/जाने/आने में हमेशा "bin" लगाओ।',
    cheatTable: {
      headers: ['Verb Group', 'Rule', 'Auxiliary', 'Example'],
      rows: [
        ['Regular', 'ge- + stem + -t', 'haben', 'Ich habe lange gearbeitet.'],
        ['Irregular', 'ge- + stem + -en', 'haben', 'Wir haben gut gesprochen.'],
        ['Movement / Change', 'A → B or bleiben/passieren', 'sein ★', 'Ich bin nach Zürich gefahren.'],
        ['Separable', 'prefix + ge + stem', 'haben/sein', 'Er hat mich angerufen.'],
        ['Inseparable / -ieren', 'NO ge-!', 'haben', 'Sie hat das Dokument repariert.'],
      ],
    },
    examples: [
      { de: 'Gestern habe ich das neue Feature getestet.', en: 'Yesterday I tested the new feature.', hindi: 'कल मैंने नया फ़ीचर टेस्ट किया।' },
      { de: 'Am Wochenende bin ich in den Bergen gewandert.', en: 'On the weekend I hiked in the mountains.', hindi: 'वीकेंड पर मैंने पहाड़ों में हाइकिंग की।' },
      { de: 'Hast du meine Nachricht schon bekommen?', en: 'Have you already received my message?', hindi: 'क्या तुम्हें मेरा संदेश मिल गया?' },
    ],
    drills: [
      {
        id: 'd-perf-1',
        promptDe: 'Letzte Woche ___ ich mit dem Zug nach München gefahren.',
        promptEn: 'Last week I traveled to Munich by train.',
        options: ['habe', 'bin', 'war'],
        correctIndex: 1,
        explanationEn: 'fahren expresses movement from A to B → always uses "sein" (ich bin gefahren).',
        explanationHindi: 'fahren (यात्रा/जाना) में हमेशा "sein" (ich bin gefahren) लगता है।',
      },
      {
        id: 'd-perf-2',
        promptDe: 'Ich habe die E-Mail leider nicht ___.',
        promptEn: 'Unfortunately I did not understand the email. (verstehen)',
        options: ['geverstanden', 'verstanden', 'versteht'],
        correctIndex: 1,
        explanationEn: 'Inseparable prefixes (ver-, be-, er-) NEVER take "ge-" → "verstanden"!',
        explanationHindi: 'ver- वाले verbs कभी "ge-" नहीं लेते → "verstanden"!',
      },
    ],
  },
  {
    id: 'g-a12-prepositions',
    level: 'A1.2',
    category: 'Prepositions',
    title: 'Core Prepositions: Akkusativ vs Dativ',
    subtitle: 'Two short chants that lock in the right case after prepositions forever',
    englishRule:
      'Always Akkusativ ("DOGFU"): durch (through), ohne (without), gegen (against), für (for), um (around/at time). Always Dativ ("Aus-Bei-Mit-Nach-Seit-Von-Zu"): aus (from), bei (at/near), mit (with/by), nach (after/to cities), seit (since/for), von (from/of), zu (to people/places).',
    hindiParallel:
      'दो छोटे मंत्र याद करो — Akkusativ = "DOGFU" (durch, ohne, gegen, für, um), Dativ = "aus, bei, mit, nach, seit, von, zu" (इनके बाद हमेशा dem/der)!',
    cheatTable: {
      headers: ['Case', 'Prepositions', 'Contractions', 'Example'],
      rows: [
        ['Always Akkusativ', 'durch, für, gegen, ohne, um', 'fürs (für das)', 'Das ist für meinen Freund.'],
        ['Always Dativ', 'aus, bei, mit, nach, seit, von, zu', 'beim, vom, zum, zur', 'Ich fahre mit dem Zug zum Büro.'],
      ],
    },
    examples: [
      { de: 'Ich trinke meinen Tee ohne Zucker.', en: 'I drink my tea without sugar.', hindi: 'मैं अपनी चाय बिना चीनी के पीता हूँ।' },
      { de: 'Seit einem Monat lerne ich wieder regelmäßig Deutsch.', en: 'For a month I have been learning German regularly again.', hindi: 'एक महीने से मैं फिर से नियमित जर्मन सीख रहा हूँ।' },
      { de: 'Nach dem Stand-up gehe ich kurz zum Bäcker.', en: 'After stand-up I am quickly going to the bakery.', hindi: 'स्टैंड-अप के बाद मैं थोड़ी देर बेकरी जा रहा हूँ।' },
    ],
    drills: [
      {
        id: 'd-prep-1',
        promptDe: 'Ich fahre jeden Tag mit ___ U-Bahn zur Arbeit.',
        promptEn: 'I commute every day by subway to work. (die U-Bahn)',
        options: ['die', 'der', 'dem'],
        correctIndex: 1,
        explanationEn: '"mit" ALWAYS takes Dativ, and feminine "die U-Bahn" becomes "der U-Bahn" in Dativ!',
        explanationHindi: '"mit" हमेशा Dativ लेता है, और "die" बदलकर "der" बनता है: "mit der U-Bahn"!',
      },
    ],
  },
];
