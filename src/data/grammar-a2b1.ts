import type { GrammarTopicFull } from './grammar-a1';

export const GRAMMAR_TOPICS_A2B1: GrammarTopicFull[] = [
  {
    id: 'g-a21-wechselpraepositionen',
    level: 'A2.1',
    category: 'Prepositions',
    title: 'Two-Way Prepositions (Wo = Dativ vs Wohin = Akkusativ)',
    subtitle: 'Master in, an, auf, unter, über, vor, hinter, neben, zwischen in 30 seconds',
    englishRule:
      'These 9 spatial prepositions switch case based on one simple question: Static location ("Wo?" = Where is it? → liegen, stehen, sitzen, sein) takes DATIV ("Das Buch liegt auf dem Tisch"). Direction/movement into a new place ("Wohin?" = Where to? → legen, stellen, setzen, gehen) takes AKKUSATIV ("Ich lege das Buch auf den Tisch").',
    hindiParallel:
      'कहाँ पर है (रुका हुआ = Wo?) → Dativ ("im Büro / auf dem Tisch")। कहाँ जा रहा है (गति = Wohin?) → Akkusativ ("ins Büro / auf den Tisch")!',
    cheatTable: {
      headers: ['Question', 'Case', 'Verbs', 'Example'],
      rows: [
        ['Wo? (Where? Static)', 'DATIV (dem / der)', 'sein, stehen, liegen, sitzen', 'Ich bin im (= in dem) Büro.'],
        ['Wohin? (Where to? Motion)', 'AKKUSATIV (den / das)', 'gehen, fahren, stellen, legen', 'Ich gehe ins (= in das) Büro.'],
      ],
    },
    examples: [
      { de: 'Mein Laptop liegt auf dem Schreibtisch.', en: 'My laptop is lying on the desk. (Wo? → Dativ)', hindi: 'मेरा लैपटॉप डेस्क पर रखा है।' },
      { de: 'Ich stelle die Tasse auf den Tisch.', en: 'I put the cup onto the table. (Wohin? → Akkusativ)', hindi: 'मैं कप मेज़ पर रख रहा हूँ।' },
      { de: 'Wir sitzen im Café neben dem Bahnhof.', en: 'We are sitting in the café next to the station.', hindi: 'हम स्टेशन के पास कैफ़े में बैठे हैं।' },
    ],
    drills: [
      {
        id: 'd-wech-1',
        promptDe: 'Ich hänge das Bild an ___ Wand. (Wohin? die Wand)',
        promptEn: 'I hang the picture onto the wall.',
        options: ['die', 'der', 'dem'],
        correctIndex: 0,
        explanationEn: 'Motion towards a target (Wohin?) = Akkusativ → feminine stays "die Wand".',
        explanationHindi: 'Wohin (दिशा) = Akkusativ → "die Wand" नहीं बदलता!',
      },
      {
        id: 'd-wech-2',
        promptDe: 'Der Schlüssel liegt unter ___ Zeitung. (Wo? die Zeitung)',
        promptEn: 'The key is lying under the newspaper.',
        options: ['die', 'der', 'den'],
        correctIndex: 1,
        explanationEn: 'Static location (Wo?) = Dativ → feminine "die" becomes "der Zeitung".',
        explanationHindi: 'Wo (स्थिर जगह) = Dativ → "die" बदलकर "der Zeitung" बन जाता है।',
      },
    ],
  },
  {
    id: 'g-a21-nebensaetze',
    level: 'A2.1',
    category: 'Sentence Structure',
    title: 'Subordinate Clauses: weil, dass, wenn, ob (Verb-Final!)',
    subtitle: 'The #1 A2 milestone — and your native Hindi superpower!',
    englishRule:
      'After subordinating conjunctions — weil (because), dass (that), wenn (if/when), ob (whether), obwohl (although), sobald (as soon as) — put a comma and send the conjugated verb to the VERY END of the clause! If the subordinate clause comes FIRST, the main clause starts immediately with its verb ("Verb, Verb" collision!).',
    hindiParallel:
      'हिंदी सुपरपावर! हिंदी में "...क्योंकि ट्रेन लेट है" में क्रिया आख़िर में आती है — जर्मन में "weil / dass / wenn" के बाद ठीक वही होता है: "...weil der Zug spät ist!"',
    cheatTable: {
      headers: ['Conjunction', 'English / Hindi', 'Example (Verb at END!)'],
      rows: [
        ['weil', 'because / क्योंकि', 'Ich lerne Deutsch, weil ich in Zürich lebe.'],
        ['dass', 'that / कि', 'Ich hoffe, dass alles gut klappt.'],
        ['wenn', 'if, when / अगर, जब', 'Wenn ich Zeit habe, übe ich fünf Minuten.'],
        ['ob', 'whether, if / कि क्या', 'Ich weiß nicht, ob der Zug pünktlich kommt.'],
      ],
    },
    examples: [
      { de: 'Ich komme später, weil der Zug Verspätung hat.', en: 'I am arriving later because the train is delayed.', hindi: 'मैं देर से आ रहा हूँ क्योंकि ट्रेन लेट है।' },
      { de: 'Es freut mich, dass du wieder dabei bist.', en: 'I am glad that you are back on board.', hindi: 'मुझे ख़ुशी है कि तुम फिर से साथ हो।' },
      { de: 'Wenn du Hilfe brauchst, sag mir einfach Bescheid.', en: 'If you need help, just let me know.', hindi: 'अगर तुम्हें मदद चाहिए, तो बस बता देना।' },
    ],
    drills: [
      {
        id: 'd-neb-1',
        promptDe: 'Ich bleibe heute im Homeoffice, weil ___ .',
        promptEn: 'I am staying in home office today because I have a cold.',
        options: ['ich habe eine Erkältung', 'ich eine Erkältung habe', 'habe ich eine Erkältung'],
        correctIndex: 1,
        explanationEn: '"weil" kicks the conjugated verb "habe" to the very end of the clause!',
        explanationHindi: '"weil" क्रिया "habe" को बिल्कुल हिंदी की तरह आख़िर में भेज देता है।',
      },
    ],
  },
  {
    id: 'g-a21-reflexive',
    level: 'A2.1',
    category: 'Verbs & Tenses',
    title: 'Reflexive Verbs (sich freuen, sich kümmern, sich interessieren)',
    subtitle: 'Everyday verbs that bounce back onto the subject ("mich / dich / sich / uns")',
    englishRule:
      'Many everyday German verbs require a reflexive pronoun: ich → mich (Dat: mir), du → dich (Dat: dir), er/sie/es/Sie → sich, wir → uns, ihr → euch. Pair them with their fixed prepositions: sich freuen auf (look forward to), sich interessieren für (be interested in), sich kümmern um (take care of), sich entschuldigen für (apologize for).',
    hindiParallel:
      'जैसे हिंदी में "मैं ख़ुद को तैयार करता हूँ" — जर्मन में कई रोज़ाना काम reflexive होते हैं: "Ich freue mich" (मुझे ख़ुशी है), "Ich kümmere mich darum" (मैं इसे देख लूँगा)।',
    cheatTable: {
      headers: ['Verb + Preposition', 'English Meaning', 'Natural Example'],
      rows: [
        ['sich freuen auf (+Akk)', 'to look forward to', 'Ich freue mich auf das Wochenende!'],
        ['sich kümmern um (+Akk)', 'to take care of', 'Ich kümmere mich direkt darum.'],
        ['sich interessieren für', 'to be interested in', 'Ich interessiere mich für KI und Design.'],
        ['sich wohlfühlen', 'to feel comfortable', 'Ich fühle mich im Team sehr wohl.'],
      ],
    },
    examples: [
      { de: 'Ich freue mich sehr auf unser Gespräch morgen.', en: 'I am really looking forward to our talk tomorrow.', hindi: 'मैं कल की हमारी बातचीत का बेसब्री से इंतज़ार कर रहा हूँ।' },
      { de: 'Beeil dich, der Zug fährt in drei Minuten ab!', en: 'Hurry up, the train leaves in three minutes!', hindi: 'जल्दी करो, ट्रेन तीन मिनट में छूटने वाली है!' },
      { de: 'Ich möchte mich für die Verzögerung entschuldigen.', en: 'I would like to apologize for the delay.', hindi: 'मैं देरी के लिए माफ़ी चाहता हूँ।' },
    ],
    drills: [
      {
        id: 'd-ref-1',
        promptDe: 'Keine Sorge, ich kümmere ___ sofort darum!',
        promptEn: 'No worries, I will take care of it immediately!',
        options: ['sich', 'mich', 'uns'],
        correctIndex: 1,
        explanationEn: 'For "ich", the Akkusativ reflexive pronoun is "mich": ich kümmere mich.',
        explanationHindi: '"ich" के साथ reflexive pronoun "mich" लगता है।',
      },
    ],
  },
  {
    id: 'g-a21-praeteritum',
    level: 'A2.1',
    category: 'Verbs & Tenses',
    title: 'Simple Past — Präteritum (war, hatte, konnte, musste, wollte)',
    subtitle: 'Which verbs ALWAYS use 1-word past even in casual speech',
    englishRule:
      'While most German verbs use Perfekt in conversation, ALWAYS use simple Präteritum for sein (war), haben (hatte), and all modal verbs (konnte, musste, durfte, wollte, sollte) plus "es gab" (there was). In news & books, regular verbs add -te (machte, arbeitete).',
    hindiParallel:
      'बातचीत में बाकी सब verbs के लिए Perfekt बोलो, पर "था" (war), "पास था" (hatte), "कर सका" (konnte), "करना पड़ा" (musste) के लिए हमेशा छोटा 1-word Präteritum बोलो!',
    cheatTable: {
      headers: ['Verb', 'ich / er / sie / es', 'du', 'wir / Sie'],
      rows: [
        ['sein (was/were)', 'war', 'warst', 'waren'],
        ['haben (had)', 'hatte', 'hattest', 'hatten'],
        ['können (could)', 'konnte', 'konntest', 'konnten'],
        ['müssen (had to)', 'musste', 'musstest', 'mussten'],
        ['wollen (wanted)', 'wollte', 'wolltest', 'wollten'],
      ],
    },
    examples: [
      { de: 'Gestern war ich sehr müde, weil ich viele Meetings hatte.', en: 'Yesterday I was very tired because I had many meetings.', hindi: 'कल मैं बहुत थका हुआ था क्योंकि मेरी कई मीटिंग्स थीं।' },
      { de: 'Ich konnte das Problem zum Glück schnell lösen.', en: 'Fortunately I was able to solve the problem quickly.', hindi: 'सौभाग्य से मैं समस्या जल्दी हल कर सका।' },
      { de: 'Am Wochenende gab es schönes Wetter in Zürich.', en: 'There was lovely weather in Zurich on the weekend.', hindi: 'वीकेंड पर ज़्यूरिख में मौसम बहुत सुहावना था।' },
    ],
    drills: [
      {
        id: 'd-praet-1',
        promptDe: 'Gestern ___ ich leider keine Zeit für Sport.',
        promptEn: 'Yesterday I unfortunately had no time for sports.',
        options: ['war', 'hatte', 'konnte'],
        correctIndex: 1,
        explanationEn: 'Past of "haben" (had) = "hatte".',
        explanationHindi: '"haben" का भूतकाल "hatte" होता है।',
      },
    ],
  },
  {
    id: 'g-a21-comparative',
    level: 'A2.1',
    category: 'Adjectives & Style',
    title: 'Comparative & Superlative (schneller, am schnellsten, besser, lieber)',
    subtitle: 'Comparing options naturally with "als" (than) and "so ... wie" (as ... as)',
    englishRule:
      'Add "-er" for comparative (schnell → schneller) and "am ...-sten" for superlative (am schnellsten). Short one-syllable adjectives with a/o/u often take an umlaut (alt → älter, groß → größer, warm → wärmer). Use "als" for differences ("schneller als") and "so ... wie" for equals ("so gut wie").',
    hindiParallel:
      'तुलना के लिए "-er + als" (से ज़्यादा, e.g. besser als = से बेहतर), और बराबरी के लिए "genauso ... wie" (उतना ही ... जितना)!',
    cheatTable: {
      headers: ['Base', 'Comparative', 'Superlative', 'English'],
      rows: [
        ['schnell', 'schneller', 'am schnellsten', 'fast / faster / fastest'],
        ['gut ★', 'besser', 'am besten', 'good / better / best'],
        ['gern ★', 'lieber', 'am liebsten', 'gladly / prefer / favorite'],
        ['viel ★', 'mehr', 'am meisten', 'much / more / most'],
        ['hoch ★', 'höher', 'am höchsten', 'high / higher / highest'],
      ],
    },
    examples: [
      { de: 'Mit dem Zug bin ich schneller als mit dem Auto.', en: 'By train I am faster than by car.', hindi: 'ट्रेन से मैं कार के मुक़ाबले ज़्यादा तेज़ पहुँचता हूँ।' },
      { de: 'Ich trinke morgens lieber Kaffee als Tee.', en: 'In the morning I prefer drinking coffee over tea.', hindi: 'सुबह मैं चाय की बजाय कॉफ़ी पीना ज़्यादा पसंद करता हूँ।' },
      { de: 'Das ist die beste Lösung für unser Projekt.', en: 'That is the best solution for our project.', hindi: 'यह हमारे प्रोजेक्ट के लिए सबसे अच्छा समाधान है।' },
    ],
    drills: [
      {
        id: 'd-comp-1',
        promptDe: 'Abends koche ich ___ zu Hause, als ins Restaurant zu gehen.',
        promptEn: 'In the evening I prefer cooking at home rather than going to a restaurant.',
        options: ['gerner', 'lieber', 'besser'],
        correctIndex: 1,
        explanationEn: 'The irregular comparative of "gern" (like to) is "lieber" (prefer to)!',
        explanationHindi: '"gern" का तुलनात्मक रूप "lieber" होता है।',
      },
    ],
  },
  {
    id: 'g-a22-adjective-endings',
    level: 'A2.2',
    category: 'Adjectives & Style',
    title: 'Adjective Endings (Adjektivdeklination) Made Simple',
    subtitle: 'Skip the 48-cell chart — learn the 3 golden rules that cover 95% of speech',
    englishRule:
      'Rule 1 (After der/die/das): Almost everything gets "-en", EXCEPT Nominativ singular (der gute Mann, die gute Frau, das gute Buch) and feminine/neuter Akkusativ (die gute Frau, das gute Buch) which get "-e"! Rule 2 (After ein/mein): The adjective shows the gender signal if "ein" hides it (ein guter Mann, ein gutes Buch, eine gute Frau); everything in Dativ/Plural gets "-en"!',
    hindiParallel:
      '48 खाने रटने की ज़रूरत नहीं! गोल्डन शॉर्टकट: Dativ और Plural में विशेषण पर हमेशा "-en" लगाओ ("mit dem neuen Zug", "viele gute Ideen")। बाक़ी Nominativ में der/die/das के बाद "-e"!',
    cheatTable: {
      headers: ['Case', 'After der/die/das', 'After ein/mein', 'Example'],
      rows: [
        ['Nom Masc / Fem / Neut', '-e / -e / -e', '-er / -e / -es', 'der neue Job · ein neuer Job'],
        ['Akk Masc ★', '-en', '-en', 'Ich habe einen neuen Laptop.'],
        ['Akk Fem / Neut', '-e / -e', '-e / -es', 'Ich suche eine gute Wohnung.'],
        ['ALL Dativ & ALL Plural ★', '-en (ALWAYS!)', '-en (ALWAYS!)', 'mit dem schnellen Zug · die neuen Kollegen'],
      ],
    },
    examples: [
      { de: 'Ich habe eine interessante Stelle gefunden.', en: 'I found an interesting job position.', hindi: 'मुझे एक दिलचस्प नौकरी मिली है।' },
      { de: 'Vielen Dank für das konstruktive Gespräch!', en: 'Thank you very much for the constructive conversation!', hindi: 'सकारात्मक बातचीत के लिए बहुत धन्यवाद!' },
      { de: 'Wir arbeiten in einem tollen internationalen Team.', en: 'We work in a great international team.', hindi: 'हम एक शानदार अंतरराष्ट्रीय टीम में काम करते हैं।' },
    ],
    drills: [
      {
        id: 'd-adj-1',
        promptDe: 'Ich fahre mit dem ___ ICE nach Frankfurt.',
        promptEn: 'I am traveling on the fast ICE train to Frankfurt. (schnell)',
        options: ['schnelle', 'schneller', 'schnellen'],
        correctIndex: 2,
        explanationEn: 'Golden shortcut: in Dativ after an article ("mit dem"), adjectives ALWAYS end in "-en"!',
        explanationHindi: 'गोल्डन शॉर्टकट: Dativ ("mit dem") में विशेषण पर हमेशा "-en" लगता है!',
      },
    ],
  },
  {
    id: 'g-a22-konjunktiv2',
    level: 'A2.2',
    category: 'Verbs & Tenses',
    title: 'Konjunktiv II: Politeness & Wishes (könnten, würden, hätten, wären)',
    subtitle: 'Instant professional polish for German offices, cafés, and hypotheticals',
    englishRule:
      'Use Konjunktiv II to soften requests ("Könnten Sie..." = Could you..., "Ich hätte gern..." = I would like...) and express hypotheticals ("Wenn ich mehr Zeit hätte, würde ich..."). Only memorize 4 forms + "würde + Infinitiv" for all other verbs!',
    hindiParallel:
      'ऑफ़िस और कैफ़े में विनम्रता का जादू: "Können Sie" की जगह "Könnten Sie" (क्या आप कर पाएँगे?) और "Ich will" की जगह "Ich hätte gern / Ich würde gern" बोलो!',
    cheatTable: {
      headers: ['Verb', 'Konjunktiv II (ich / er)', 'Wir / Sie', 'Polite / Hypothetical Use'],
      rows: [
        ['können (could)', 'könnte', 'könnten', 'Könnten wir den Termin verschieben?'],
        ['haben (would have)', 'hätte', 'hätten', 'Ich hätte noch eine kurze Frage.'],
        ['sein (would be)', 'wäre', 'wären', 'Es wäre super, wenn das klappt.'],
        ['werden (would + verb)', 'würde', 'würden', 'Ich würde gern mehr Deutsch sprechen.'],
      ],
    },
    examples: [
      { de: 'Könnten Sie mir das Dokument bitte kurz zuschicken?', en: 'Could you please send me the document briefly?', hindi: 'क्या आप मुझे डॉक्यूमेंट कृपया भेज सकते हैं?' },
      { de: 'Es wäre toll, wenn wir das heute abschließen könnten.', en: 'It would be great if we could wrap this up today.', hindi: 'बहुत अच्छा होगा अगर हम इसे आज पूरा कर सकें।' },
      { de: 'An deiner Stelle würde ich das Angebot annehmen.', en: 'In your place I would accept the offer.', hindi: 'तुम्हारी जगह मैं यह ऑफ़र स्वीकार कर लेता।' },
    ],
    drills: [
      {
        id: 'd-k2-1',
        promptDe: '___ Sie morgen um 10 Uhr kurz Zeit für ein Gespräch?',
        promptEn: 'Would you (formal) have a moment tomorrow at 10 for a chat?',
        options: ['Haben', 'Hätten', 'Wären'],
        correctIndex: 1,
        explanationEn: 'Polite Konjunktiv II of "haben" for Sie = "Hätten Sie...?"',
        explanationHindi: '"haben" का विनम्र रूप (Konjunktiv II) "Hätten Sie...?" होता है।',
      },
    ],
  },
  {
    id: 'g-a22-connectors',
    level: 'A2.2',
    category: 'Sentence Structure',
    title: 'Connectors: Seat-0 (aber/denn), Seat-1 (deshalb/trotzdem) vs Verb-Final (obwohl)',
    subtitle: 'Connect ideas smoothly like a B1 speaker without breaking word order',
    englishRule:
      'Every German connector belongs to 1 of 3 word-order families: 1) Position-0 ("ADUSO": aber, denn, und, sondern, oder) — normal Subject+Verb order. 2) Position-1 Adverbs (deshalb, trotzdem, dann, stattdessen, allerdings) — VERB comes IMMEDIATELY after! 3) Subordinating (weil, obwohl, während, sobald) — VERB goes to the END!',
    hindiParallel:
      'तीन परिवार याद रखो: "aber/und/oder" कुछ नहीं बदलते; "deshalb/trotzdem" के तुरंत बाद क्रिया आती है; और "weil/obwohl" क्रिया को हिंदी की तरह आख़िर में भेजते हैं!',
    cheatTable: {
      headers: ['Family', 'Connectors', 'Word Order Example'],
      rows: [
        ['Seat 0 (No change)', 'und, aber, oder, denn, sondern', 'Ich bin müde, aber ich übe kurz.'],
        ['Seat 1 (Verb right after!)', 'deshalb, trotzdem, dann, stattdessen', 'Ich bin müde, trotzdem übe ich kurz.'],
        ['Verb-Final (End!)', 'weil, obwohl, dass, wenn, sobald', 'Obwohl ich müde bin, übe ich kurz.'],
      ],
    },
    examples: [
      { de: 'Der Zug hatte Verspätung, deshalb kam ich zehn Minuten später.', en: 'The train was delayed, therefore I arrived ten minutes later.', hindi: 'ट्रेन लेट थी, इसलिए मैं दस मिनट देर से आया।' },
      { de: 'Obwohl die Aufgabe komplex war, haben wir sie gelöst.', en: 'Although the task was complex, we solved it.', hindi: 'हालाँकि काम जटिल था, हमने इसे हल कर लिया।' },
      { de: 'Es war stressig; trotzdem hat das Projekt Spaß gemacht.', en: 'It was stressful; nevertheless the project was fun.', hindi: 'तनाव तो था; फिर भी प्रोजेक्ट में मज़ा आया।' },
    ],
    drills: [
      {
        id: 'd-con-1',
        promptDe: 'Es regnet stark, deshalb ___ .',
        promptEn: 'It is raining heavily, therefore I am taking the bus.',
        options: ['ich nehme den Bus', 'nehme ich den Bus', 'ich den Bus nehme'],
        correctIndex: 1,
        explanationEn: '"deshalb" is a Seat-1 adverb — the verb "nehme" MUST come immediately after it!',
        explanationHindi: '"deshalb" के तुरंत बाद क्रिया आती है: "deshalb nehme ich den Bus".',
      },
    ],
  },
  {
    id: 'g-a22-als-wenn',
    level: 'A2.2',
    category: 'Sentence Structure',
    title: '"als" vs "wenn" (Talking About "When" in Past vs Present)',
    subtitle: 'Fix one of the most common A2 mistakes in 15 seconds',
    englishRule:
      'Use "als" ONLY for a single completed event or era in the PAST ("Als ich 2023 nach Zürich kam..." = When I came to Zurich in 2023). Use "wenn" for ALL present/future times AND repeated past habits ("Immer wenn es regnete..." = Whenever it rained). Both send the verb to the end!',
    hindiParallel:
      'बीते समय में एक बार हुई घटना → "als" ("जब मैं पहली बार जर्मनी आया...")। आज, भविष्य, या बार-बार होने वाली बात → हमेशा "wenn"!',
    examples: [
      { de: 'Als ich in Deutschland ankam, sprach ich kaum Deutsch.', en: 'When I arrived in Germany (one-time past), I barely spoke German.', hindi: 'जब मैं जर्मनी पहुँचा, तो मैं मुश्किल से जर्मन बोलता था।' },
      { de: 'Immer wenn ich Zeit habe, höre ich einen deutschen Podcast.', en: 'Whenever I have time, I listen to a German podcast.', hindi: 'जब भी मेरे पास समय होता है, मैं जर्मन पॉडकास्ट सुनता हूँ।' },
    ],
    drills: [
      {
        id: 'd-aw-1',
        promptDe: '___ ich letztes Jahr meinen Job startete, war alles neu.',
        promptEn: 'When I started my job last year, everything was new.',
        options: ['Wenn', 'Als', 'Wann'],
        correctIndex: 1,
        explanationEn: 'Single past event ("last year") → always "Als"!',
        explanationHindi: 'बीते साल की एक बार की घटना → हमेशा "Als"!',
      },
    ],
  },
  {
    id: 'g-b1-relativsaetze',
    level: 'B1',
    category: 'Sentence Structure',
    title: 'Relative Clauses (Relativsätze: der, die, das, dem, denen)',
    subtitle: 'Describe people and things smoothly ("the colleague who...", "the app that...")',
    englishRule:
      'Use the definite article (der/die/das) as "who/which/that" — and send the relative clause verb to the END! Gender matches the noun you refer back to; Case depends on its role INSIDE the relative clause (e.g. "der Kollege, dem ich geholfen habe" — helfen takes Dativ → dem).',
    hindiParallel:
      'हिंदी का "जो / जिसे / जिसका": "वह सहकर्मी जिसने मेरी मदद की" = "der Kollege, der mir geholfen hat" — और क्रिया फिर से आख़िर में!',
    cheatTable: {
      headers: ['Case inside clause', 'Masc', 'Fem', 'Neut', 'Plural'],
      rows: [
        ['Nominativ (who/which)', 'der', 'die', 'das', 'die'],
        ['Akkusativ (whom/which)', 'den', 'die', 'das', 'die'],
        ['Dativ (to whom)', 'dem', 'der', 'dem', 'denen ★'],
      ],
    },
    examples: [
      { de: 'Das ist die Kollegin, die das neue System gebaut hat.', en: 'That is the colleague who built the new system.', hindi: 'यह वही सहकर्मी हैं जिन्होंने नया सिस्टम बनाया है।' },
      { de: 'Das Buch, das ich gerade lese, ist sehr hilfreich.', en: 'The book that I am currently reading is very helpful.', hindi: 'जो किताब मैं अभी पढ़ रहा हूँ, वह बहुत मददगार है।' },
      { de: 'Die Freunde, mit denen ich wandere, wohnen in Basel.', en: 'The friends with whom I hike live in Basel.', hindi: 'जिन दोस्तों के साथ मैं हाइकिंग करता हूँ, वे बाज़ल में रहते हैं।' },
    ],
    drills: [
      {
        id: 'd-rel-1',
        promptDe: 'Das ist der Kollege, ___ mir gestern geholfen hat.',
        promptEn: 'That is the colleague who helped me yesterday.',
        options: ['der', 'den', 'dem'],
        correctIndex: 0,
        explanationEn: 'Inside the clause, the colleague is the SUBJECT doing the helping (Nominativ masculine) → "der".',
        explanationHindi: 'वाक्य के अंदर सहकर्मी काम करने वाला (Nominativ masculine) है → "der"!',
      },
    ],
  },
  {
    id: 'g-b1-passiv',
    level: 'B1',
    category: 'Verbs & Tenses',
    title: 'Passive Voice (Passiv: werden + Partizip II)',
    subtitle: 'Essential for German workplace emails, processes, and news',
    englishRule:
      'Present Passive: conjugated "werden" (wird / werden) in Seat #2 + Partizip II at the end ("Der Bericht wird geprüft" = The report is being reviewed). Past Passive: "wurde / wurden" + Partizip II ("Der Fehler wurde behoben" = The bug was fixed). Modal Passive: "Das muss heute erledigt werden."',
    hindiParallel:
      'ऑफ़िस और न्यूज़ में हर जगह! "काम किया जा रहा है" = "wird gemacht", "किया गया" = "wurde gemacht", "किया जाना चाहिए" = "muss gemacht werden"!',
    cheatTable: {
      headers: ['Tense', 'Formula', 'Workplace Example'],
      rows: [
        ['Present Passive', 'wird / werden + Partizip II', 'Die Anfrage wird gerade bearbeitet.'],
        ['Past Passive', 'wurde / wurden + Partizip II', 'Das Problem wurde gestern behoben.'],
        ['Modal Passive', 'muss/kann + Partizip II + werden', 'Der Vertrag muss unterschrieben werden.'],
      ],
    },
    examples: [
      { de: 'Das Update wird heute Abend automatisch installiert.', en: 'The update is being installed automatically tonight.', hindi: 'अपडेट आज शाम अपने आप इंस्टॉल हो जाएगा।' },
      { de: 'Der Termin wurde auf nächste Woche verschoben.', en: 'The appointment was moved to next week.', hindi: 'अपॉइंटमेंट अगले हफ़्ते पर टाल दिया गया।' },
      { de: 'Dieser Punkt muss noch im Team besprochen werden.', en: 'This point still needs to be discussed in the team.', hindi: 'इस मुद्दे पर अभी टीम में चर्चा होनी है।' },
    ],
    drills: [
      {
        id: 'd-pas-1',
        promptDe: 'Der Bug ___ gestern innerhalb einer Stunde behoben.',
        promptEn: 'The bug was fixed within an hour yesterday.',
        options: ['wird', 'wurde', 'war'],
        correctIndex: 1,
        explanationEn: 'Past action passive ("was fixed") = "wurde + Partizip II" ("wurde behoben").',
        explanationHindi: 'बीते समय का Passiv = "wurde + Partizip II" ("wurde behoben").',
      },
    ],
  },
  {
    id: 'g-b1-zu-infinitiv',
    level: 'B1',
    category: 'Sentence Structure',
    title: 'Infinitive Clauses: zu + Infinitiv, um ... zu, statt ... zu',
    subtitle: 'Sound effortlessly fluent when expressing goals, plans, and attempts',
    englishRule:
      'After verbs like versuchen (try), vergessen (forget), planen (plan), hoffen (hope), or "es ist wichtig", attach "zu + infinitive" at the end ("Ich versuche, jeden Tag zu üben"). For separable verbs, tuck "zu" RIGHT BETWEEN prefix and stem ("anzurufen", "aufzustehen")! Use "um ... zu" for "in order to" and "ohne ... zu" for "without -ing".',
    hindiParallel:
      '"करने के लिए" = "um ... zu + verb" ("समय बचाने के लिए" → "um Zeit zu sparen")। ध्यान रहे: separable verb में "zu" बीच में घुसता है (an-zu-rufen)!',
    examples: [
      { de: 'Wir automatisieren den Test, um Zeit zu sparen.', en: 'We automate the test in order to save time.', hindi: 'हम समय बचाने के लिए टेस्ट को ऑटोमेट करते हैं।' },
      { de: 'Es ist wichtig, regelmäßig laut zu sprechen.', en: 'It is important to speak aloud regularly.', hindi: 'नियमित रूप से ज़ोर से बोलना ज़रूरी है।' },
      { de: 'Ich habe vergessen, meinen Kollegen anzurufen.', en: 'I forgot to call my colleague.', hindi: 'मैं अपने सहकर्मी को फ़ोन करना भूल गया।' },
    ],
    drills: [
      {
        id: 'd-zu-1',
        promptDe: 'Ich lerne täglich fünf Minuten, ___ mein Deutsch schnell zu verbessern.',
        promptEn: 'I study five minutes daily in order to improve my German quickly.',
        options: ['für', 'um', 'damit'],
        correctIndex: 1,
        explanationEn: 'With the same subject ("I study ... in order to improve"), ALWAYS use "um ... zu + Infinitiv"!',
        explanationHindi: 'मकसद ("के लिए") बताने के लिए हमेशा "um ... zu" लगता है!',
      },
    ],
  },
  {
    id: 'g-b1-genitiv',
    level: 'B1',
    category: 'Cases & Articles',
    title: 'Genitiv Case (Possession & wegen / trotz / während)',
    subtitle: 'Look polished in professional emails, reports, and Goethe B1 exams',
    englishRule:
      'Genitiv shows possession ("das Büro des Chefs" = the boss’s office) and follows 4 high-frequency B1 prepositions: wegen (because of), trotz (despite), während (during), statt (instead of). Masculine & neuter take "des + -(e)s" on the noun; feminine & plural take "der".',
    hindiParallel:
      'हिंदी का "का / के / की" और प्रोफ़ेशनल शब्द: wegen (की वजह से), trotz (के बावजूद), während (के दौरान)! Masc/Neut = "des + s", Fem/Pl = "der"!',
    cheatTable: {
      headers: ['Gender', 'Genitiv Article', 'Noun Ending', 'Example'],
      rows: [
        ['Masculine', 'des / eines', '+(e)s', 'wegen des Staus (because of traffic)'],
        ['Neuter', 'des / eines', '+(e)s', 'während des Meetings (during the meeting)'],
        ['Feminine', 'der / einer', 'none', 'trotz der Verspätung (despite the delay)'],
        ['Plural', 'der', 'none', 'wegen der vielen Termine'],
      ],
    },
    examples: [
      { de: 'Wegen des schlechten Wetters bleiben wir drinnen.', en: 'Because of the bad weather we are staying indoors.', hindi: 'ख़राब मौसम की वजह से हम अंदर ही रुक रहे हैं।' },
      { de: 'Während meines Urlaubs vertritt mich meine Kollegin.', en: 'During my vacation my colleague covers for me.', hindi: 'मेरी छुट्टी के दौरान मेरी सहकर्मी मेरा काम देखेंगी।' },
      { de: 'Trotz des Zeitdrucks war die Präsentation hervorragend.', en: 'Despite the time pressure the presentation was outstanding.', hindi: 'समय के दबाव के बावजूद प्रेज़ेंटेशन शानदार रहा।' },
    ],
    drills: [
      {
        id: 'd-genit-1',
        promptDe: 'Trotz ___ starken Regens sind wir spazieren gegangen.',
        promptEn: 'Despite the heavy rain we went for a walk. (der Regen)',
        options: ['dem', 'des', 'der'],
        correctIndex: 1,
        explanationEn: '"trotz" takes Genitiv → masculine "der Regen" becomes "des Regens"!',
        explanationHindi: '"trotz" के साथ Genitiv लगता है → "des starken Regens"!',
      },
    ],
  },
  {
    id: 'g-b1-twopart',
    level: 'B1',
    category: 'Adjectives & Style',
    title: 'Two-Part B1 Connectors (sowohl...als auch, weder...noch, je...desto)',
    subtitle: 'The ultimate B1 fluency upgrade for presentations and structured arguments',
    englishRule:
      'Use paired connectors to structure executive-level German effortlessly: sowohl ... als auch (both ... and), nicht nur ... sondern auch (not only ... but also), entweder ... oder (either ... or), weder ... noch (neither ... nor), einerseits ... andererseits (on one hand ... on the other), je ... desto (the more ... the more).',
    hindiParallel:
      'B1 प्रेज़ेंटेशन का सीक्रेट हथियार: "न केवल...बल्कि" (nicht nur...sondern auch), "या तो...या" (entweder...oder), "जितना...उतना" (je...desto)!',
    cheatTable: {
      headers: ['Pair', 'English / Hindi', 'Example'],
      rows: [
        ['sowohl ... als auch', 'both ... and / दोनों', 'Ich spreche sowohl Englisch als auch Hindi.'],
        ['entweder ... oder', 'either ... or / या तो ... या', 'Wir treffen uns entweder heute oder morgen.'],
        ['weder ... noch', 'neither ... nor / न तो ... न ही', 'Ich habe weder Zeit noch Lust dazu.'],
        ['je ... desto', 'the more ... the more / जितना ... उतना', 'Je mehr ich übe, desto sicherer spreche ich.'],
      ],
    },
    examples: [
      { de: 'Je öfter ich laut spreche, desto leichter fällt mir Deutsch.', en: 'The more often I speak aloud, the easier German gets for me.', hindi: 'जितनी ज़्यादा बार मैं ज़ोर से बोलता हूँ, जर्मन उतनी ही आसान लगती है।' },
      { de: 'Diese Lösung ist sowohl schnell als auch kostengünstig.', en: 'This solution is both fast and cost-effective.', hindi: 'यह समाधान तेज़ भी है और किफ़ायती भी।' },
    ],
    drills: [
      {
        id: 'd-two-1',
        promptDe: 'Je mehr ich übe, ___ schneller verstehe ich die Gespräche.',
        promptEn: 'The more I practice, the faster I understand conversations.',
        options: ['als', 'desto', 'oder'],
        correctIndex: 1,
        explanationEn: '"je ..." ALWAYS pairs with "desto + comparative" ("desto schneller").',
        explanationHindi: '"je ..." के साथ हमेशा "desto" जुड़ता है!',
      },
    ],
  },
];
