export type DbCefrLevel = 'A1.1' | 'A1.2' | 'A2.1' | 'A2.2' | 'B1';

export interface SeedUnit {
  cefr_level: DbCefrLevel;
  unit_order: number;
  title: string;
  hindi_subtitle: string;
  summary: string;
  source_pdf: string | null;
  unlocked: boolean;
}

export interface SeedGrammarPattern {
  cefr_level: DbCefrLevel;
  unit_order: number;
  pattern_name: string;
  simple_hindi_rule: string;
  pattern_examples_json: {
    de: string;
    en: string;
    hindi: string;
    audio_script: string;
  }[];
}

export interface SeedLexiconItem {
  cefr_level: DbCefrLevel;
  unit_order: number;
  item_type: 'word' | 'phrase' | 'sentence' | 'dialogue';
  german_text: string;
  article_or_pos: string;
  plural_form?: string;
  english_meaning: string;
  hindi_bridge_note: string;
  hindi_devanagari: string;
  hinglish_anchor: string;
  example_sentence_de: string;
  example_sentence_en: string;
  example_sentence_hi: string;
  workplace_variant_de?: string;
  casual_variant_de?: string;
  frequency_rank: number;
}

export const SEED_UNITS: SeedUnit[] = [
  {
    cefr_level: 'A1.1',
    unit_order: 1,
    title: 'Greetings, Introductions & Hindi Cognates',
    hindi_subtitle: 'परिचय और हिंदी-जर्मन जुड़वाँ शब्द',
    summary: 'Start from zero with Indo-European cognates (Name/नाम, Bruder/भ्राता), introductions, and the German Verb-Second rule.',
    source_pdf: 'starter-a1-1',
    unlocked: true,
  },
  {
    cefr_level: 'A1.1',
    unit_order: 2,
    title: 'Café, Bakery & Polite Ordering',
    hindi_subtitle: 'कैफ़े, बेकरी और विनम्र ऑर्डर',
    summary: 'Order coffee, water, bread, and ask for the bill using möchte, bitte, and Akkusativ einen/eine.',
    source_pdf: 'starter-a1-1',
    unlocked: false,
  },
  {
    cefr_level: 'A1.1',
    unit_order: 3,
    title: 'Family, Daily Routine & Clock Time',
    hindi_subtitle: 'परिवार, दिनचर्या और समय',
    summary: 'Talk about family, days of the week, clock times (um 9 Uhr), and separable verbs like aufstehen.',
    source_pdf: 'starter-a1-1',
    unlocked: false,
  },
  {
    cefr_level: 'A1.2',
    unit_order: 1,
    title: 'Commute, Trains & Navigating Germany',
    hindi_subtitle: 'ट्रेन, स्टेशन और रास्ता पूछना',
    summary: 'Handle DB delays, platforms (Gleis), tickets, and polite directions around German cities.',
    source_pdf: 'starter-a1-2',
    unlocked: false,
  },
  {
    cefr_level: 'A1.2',
    unit_order: 2,
    title: 'Shopping, Appointments & Errands',
    hindi_subtitle: 'ख़रीदारी, अपॉइंटमेंट और ज़रूरी काम',
    summary: 'Book appointments (Termin), pay by card, compare prices, and use modal verbs (können, müssen).',
    source_pdf: 'starter-a1-2',
    unlocked: false,
  },
  {
    cefr_level: 'A1.2',
    unit_order: 3,
    title: 'Yesterday & Perfekt Spoken Past',
    hindi_subtitle: 'कल की बात — Perfekt काल',
    summary: 'Tell stories about yesterday using haben/sein + ge-...t/en at the end — just like Hindi verb-final rhythm!',
    source_pdf: 'starter-a1-2',
    unlocked: false,
  },
  {
    cefr_level: 'A2.1',
    unit_order: 1,
    title: 'Because-Clauses (weil), Health & Housing',
    hindi_subtitle: 'क्योंकि-वाक्य (weil), सेहत और घर',
    summary: 'Connect ideas with weil and dass (verb kicks to the end like Hindi!), talk to doctors, and handle apartment basics.',
    source_pdf: 'starter-a2-1',
    unlocked: false,
  },
  {
    cefr_level: 'A2.1',
    unit_order: 2,
    title: 'Office Basics, Emails & Polite Sie/du',
    hindi_subtitle: 'ऑफ़िस, ईमेल और आप/तुम का फ़र्क़',
    summary: 'Switch naturally between formal Sie (आप) for managers and casual du (तुम) for colleagues in calls and emails.',
    source_pdf: 'starter-a2-1',
    unlocked: false,
  },
  {
    cefr_level: 'A2.2',
    unit_order: 1,
    title: 'Stand-ups, Deadlines & Project Updates',
    hindi_subtitle: 'स्टैंड-अप, डेडलाइन और प्रोजेक्ट अपडेट',
    summary: 'Give crisp daily status updates, report blockers, and reschedule meetings politely using Konjunktiv II (könnten/würden).',
    source_pdf: 'starter-a2-2',
    unlocked: false,
  },
  {
    cefr_level: 'A2.2',
    unit_order: 2,
    title: 'Explaining Problems & Proposing Fixes',
    hindi_subtitle: 'समस्या समझाना और हल सुझाना',
    summary: 'Use obwohl, deshalb, and reflexive verbs to explain technical issues and suggest next steps calmly.',
    source_pdf: 'starter-a2-2',
    unlocked: false,
  },
  {
    cefr_level: 'B1',
    unit_order: 1,
    title: 'Meetings, Opinions & Constructive Debate',
    hindi_subtitle: 'मीटिंग, राय रखना और सहमति बनाना',
    summary: 'Express balanced opinions (Meiner Meinung nach...), agree/disagree diplomatically, and summarize decisions.',
    source_pdf: 'starter-b1',
    unlocked: false,
  },
  {
    cefr_level: 'B1',
    unit_order: 2,
    title: 'Career, Feedback & Natural Everyday B1',
    hindi_subtitle: 'करियर, फ़ीडबैक और सहज B1 जर्मन',
    summary: 'Sound natural in German offices and friendships with idiomatic connectors (um ... zu, stattdessen, allerdings).',
    source_pdf: 'starter-b1',
    unlocked: false,
  },
];

export const SEED_GRAMMAR_PATTERNS: SeedGrammarPattern[] = [
  {
    cefr_level: 'A1.1',
    unit_order: 1,
    pattern_name: 'V2 Rule: Verb Always Sits in Seat #2',
    simple_hindi_rule: 'हिंदी में क्रिया आख़िर में आती है ("मैं आज काम करता हूँ"), लेकिन जर्मन के सीधे वाक्य में क्रिया हमेशा दूसरी कुर्सी (Seat #2) पर बैठती है: "Heute arbeite ich."',
    pattern_examples_json: [
      { de: 'Ich komme aus Indien.', en: 'I come from India.', hindi: 'मैं भारत से आता हूँ।', audio_script: 'Ich komme aus Indien.' },
      { de: 'Heute arbeite ich im Büro.', en: 'Today I work in the office.', hindi: 'आज मैं ऑफ़िस में काम करता हूँ।', audio_script: 'Heute arbeite ich im Büro.' },
      { de: 'Mein Name ist Aarav.', en: 'My name is Aarav.', hindi: 'मेरा नाम आरव है।', audio_script: 'Mein Name ist Aarav.' },
      { de: 'Morgen lerne ich Deutsch.', en: 'Tomorrow I learn German.', hindi: 'कल मैं जर्मन सीखूँगा।', audio_script: 'Morgen lerne ich Deutsch.' },
      { de: 'Hier wohne ich seit März.', en: 'I have lived here since March.', hindi: 'मैं मार्च से यहाँ रहता हूँ।', audio_script: 'Hier wohne ich seit März.' },
    ],
  },
  {
    cefr_level: 'A1.1',
    unit_order: 2,
    pattern_name: 'Polite Ordering with "Ich möchte + einen/eine/ein"',
    simple_hindi_rule: 'ऑर्डर करते समय सिर्फ़ "der" शब्द "einen" बन जाता है (der Kaffee -> einen Kaffee)। "die" (eine) और "das" (ein) नहीं बदलते!',
    pattern_examples_json: [
      { de: 'Ich möchte bitte einen Kaffee.', en: 'I would like a coffee, please.', hindi: 'मुझे कृपया एक कॉफ़ी चाहिए।', audio_script: 'Ich möchte bitte einen Kaffee.' },
      { de: 'Ich hätte gern ein Wasser ohne Gas.', en: 'I would like a still water.', hindi: 'मुझे बिना गैस वाला पानी चाहिए।', audio_script: 'Ich hätte gern ein Wasser ohne Gas.' },
      { de: 'Wir nehmen eine Brezel und einen Tee.', en: 'We will take a pretzel and a tea.', hindi: 'हम एक ब्रेट्ज़ेल और एक चाय लेंगे।', audio_script: 'Wir nehmen eine Brezel und einen Tee.' },
      { de: 'Ich möchte die Rechnung, bitte.', en: 'I would like the bill, please.', hindi: 'कृपया बिल दे दीजिए।', audio_script: 'Ich möchte die Rechnung, bitte.' },
      { de: 'Kann ich bitte einen Orangensaft haben?', en: 'Can I please have an orange juice?', hindi: 'क्या मुझे एक ऑरेंज जूस मिल सकता है?', audio_script: 'Kann ich bitte einen Orangensaft haben?' },
    ],
  },
  {
    cefr_level: 'A1.1',
    unit_order: 3,
    pattern_name: 'Separable Verbs Split Like a Sandwich',
    simple_hindi_rule: 'जर्मन में aufstehen (उठना) या anfangen (शुरू करना) जैसी क्रियाओं का पहला हिस्सा वाक्य के आख़िर में चला जाता है — बिल्कुल हिंदी के आख़िरी शब्द जैसा!',
    pattern_examples_json: [
      { de: 'Ich stehe jeden Tag um sieben Uhr auf.', en: 'I wake up every day at seven o’clock.', hindi: 'मैं रोज़ सात बजे उठता हूँ।', audio_script: 'Ich stehe jeden Tag um sieben Uhr auf.' },
      { de: 'Das Meeting fängt um zehn Uhr an.', en: 'The meeting starts at ten o’clock.', hindi: 'मीटिंग दस बजे शुरू होती है।', audio_script: 'Das Meeting fängt um zehn Uhr an.' },
      { de: 'Ich rufe meine Mutter am Abend an.', en: 'I call my mother in the evening.', hindi: 'मैं शाम को अपनी माँ को फ़ोन करता हूँ।', audio_script: 'Ich rufe meine Mutter am Abend an.' },
      { de: 'Wir kaufen am Samstag im Supermarkt ein.', en: 'We shop at the supermarket on Saturday.', hindi: 'हम शनिवार को सुपरमार्केट में ख़रीदारी करते हैं।', audio_script: 'Wir kaufen am Samstag im Supermarkt ein.' },
      { de: 'Der Zug kommt um acht Uhr dreißig an.', en: 'The train arrives at 8:30.', hindi: 'ट्रेन साढ़े आठ बजे पहुँचती है।', audio_script: 'Der Zug kommt um acht Uhr dreißig an.' },
    ],
  },
  {
    cefr_level: 'A1.2',
    unit_order: 1,
    pattern_name: 'Dativ After "mit, nach, von, zu, bei" (Transport & Places)',
    simple_hindi_rule: '"mit" (से/के साथ) के बाद der/das "dem" बन जाता है और die "der" बन जाता है: mit dem Zug (ट्रेन से), mit der U-Bahn (मेट्रो से)।',
    pattern_examples_json: [
      { de: 'Ich fahre jeden Morgen mit dem Zug.', en: 'I travel every morning by train.', hindi: 'मैं हर सुबह ट्रेन से जाता हूँ।', audio_script: 'Ich fahre jeden Morgen mit dem Zug.' },
      { de: 'Sie fährt mit der U-Bahn ins Büro.', en: 'She takes the subway to the office.', hindi: 'वह मेट्रो से ऑफ़िस जाती है।', audio_script: 'Sie fährt mit der U-Bahn ins Büro.' },
      { de: 'Ich gehe nach der Arbeit zum Bahnhof.', en: 'I go to the station after work.', hindi: 'मैं काम के बाद स्टेशन जाता हूँ।', audio_script: 'Ich gehe nach der Arbeit zum Bahnhof.' },
      { de: 'Wir steigen am Hauptbahnhof um.', en: 'We transfer at the central station.', hindi: 'हम मेन स्टेशन पर ट्रेन बदलते हैं।', audio_script: 'Wir steigen am Hauptbahnhof um.' },
      { de: 'Von dem Gleis fünf fährt der ICE ab.', en: 'The ICE departs from platform five.', hindi: 'प्लेटफ़ॉर्म पाँच से ICE छूटती है।', audio_script: 'Von dem Gleis fünf fährt der ICE ab.' },
    ],
  },
  {
    cefr_level: 'A1.2',
    unit_order: 2,
    pattern_name: 'Modal Verb Bracket (können / müssen + Verb at the End)',
    simple_hindi_rule: 'जर्मन का Modal bracket हिंदी बोलने वालों के लिए सुपर आसान है! सहायक क्रिया (kann/muss) दूसरे स्थान पर, और असली काम (bezahlen/verschieben) बिल्कुल हिंदी की तरह वाक्य के आख़िर में!',
    pattern_examples_json: [
      { de: 'Kann ich hier mit Karte bezahlen?', en: 'Can I pay by card here?', hindi: 'क्या मैं यहाँ कार्ड से भुगतान कर सकता हूँ?', audio_script: 'Kann ich hier mit Karte bezahlen?' },
      { de: 'Ich muss heute einen Termin vereinbaren.', en: 'I must schedule an appointment today.', hindi: 'मुझे आज एक अपॉइंटमेंट तय करना है।', audio_script: 'Ich muss heute einen Termin vereinbaren.' },
      { de: 'Wir können das Treffen auf morgen verschieben.', en: 'We can move the meeting to tomorrow.', hindi: 'हम मीटिंग को कल पर टाल सकते हैं।', audio_script: 'Wir können das Treffen auf morgen verschieben.' },
      { de: 'Darf ich kurz eine Frage stellen?', en: 'May I ask a quick question?', hindi: 'क्या मैं एक छोटा सा सवाल पूछ सकता हूँ?', audio_script: 'Darf ich kurz eine Frage stellen?' },
      { de: 'Ich möchte eine neue Jacke anprobieren.', en: 'I would like to try on a new jacket.', hindi: 'मैं एक नई जैकेट ट्राई करना चाहता हूँ।', audio_script: 'Ich möchte eine neue Jacke anprobieren.' },
    ],
  },
  {
    cefr_level: 'A1.2',
    unit_order: 3,
    pattern_name: 'Spoken Past (Perfekt): haben/sein + ge-...t at the End',
    simple_hindi_rule: 'बीते हुए कल की बात के लिए haben (अधिकतर काम) या sein (जाना/आना/चलना) दूसरे स्थान पर रखो और ge- वाला शब्द सबसे आख़िर में!',
    pattern_examples_json: [
      { de: 'Gestern habe ich lange gearbeitet.', en: 'Yesterday I worked for a long time.', hindi: 'कल मैंने देर तक काम किया।', audio_script: 'Gestern habe ich lange gearbeitet.' },
      { de: 'Ich bin am Wochenende nach München gefahren.', en: 'I went to Munich on the weekend.', hindi: 'मैं वीकेंड पर म्यूनिख गया था।', audio_script: 'Ich bin am Wochenende nach München gefahren.' },
      { de: 'Wir haben zusammen zu Mittag gegessen.', en: 'We ate lunch together.', hindi: 'हमने साथ में लंच किया।', audio_script: 'Wir haben zusammen zu Mittag gegessen.' },
      { de: 'Hast du meine E-Mail schon gelesen?', en: 'Have you already read my email?', hindi: 'क्या तुमने मेरा ईमेल पढ़ लिया?', audio_script: 'Hast du meine E-Mail schon gelesen?' },
      { de: 'Er ist leider zu spät gekommen.', en: 'Unfortunately he arrived too late.', hindi: 'दुर्भाग्य से वह देर से आया।', audio_script: 'Er ist leider zu spät gekommen.' },
    ],
  },
  {
    cefr_level: 'A2.1',
    unit_order: 1,
    pattern_name: 'The "weil" (क्योंकि) Hindi Superpower — Verb Goes to the End!',
    simple_hindi_rule: 'हिंदी में हम कहते हैं: "...क्योंकि ट्रेन लेट है" (क्रिया "है" आख़िर में)। जर्मन में "weil" के बाद ठीक वही होता है: "...weil der Zug spät ist!"',
    pattern_examples_json: [
      { de: 'Ich komme später, weil der Zug Verspätung hat.', en: 'I am arriving later because the train is delayed.', hindi: 'मैं देर से आ रहा हूँ क्योंकि ट्रेन लेट है।', audio_script: 'Ich komme später, weil der Zug Verspätung hat.' },
      { de: 'Ich bleibe heute zu Hause, weil ich krank bin.', en: 'I am staying home today because I am sick.', hindi: 'मैं आज घर पर रुक रहा हूँ क्योंकि मैं बीमार हूँ।', audio_script: 'Ich bleibe heute zu Hause, weil ich krank bin.' },
      { de: 'Ich lerne Deutsch, weil ich in Berlin arbeite.', en: 'I learn German because I work in Berlin.', hindi: 'मैं जर्मन सीख रहा हूँ क्योंकि मैं बर्लिन में काम करता हूँ।', audio_script: 'Ich lerne Deutsch, weil ich in Berlin arbeite.' },
      { de: 'Wir suchen eine Wohnung, weil diese zu klein ist.', en: 'We are looking for an apartment because this one is too small.', hindi: 'हम घर ढूँढ़ रहे हैं क्योंकि यह बहुत छोटा है।', audio_script: 'Wir suchen eine Wohnung, weil diese zu klein ist.' },
      { de: 'Ich glaube, dass wir pünktlich fertig werden.', en: 'I believe that we will finish on time.', hindi: 'मुझे लगता है कि हम समय पर पूरा कर लेंगे।', audio_script: 'Ich glaube, dass wir pünktlich fertig werden.' },
    ],
  },
  {
    cefr_level: 'A2.1',
    unit_order: 2,
    pattern_name: 'Polite Sie (आप) vs Casual du (तुम) at Work',
    simple_hindi_rule: 'जर्मन का "Sie" ठीक हिंदी के "आप" जैसा है (बॉस, क्लाइंट, अजनबी के लिए) और "du" हिंदी के "तुम" जैसा (टीम के दोस्त और साथियों के लिए)।',
    pattern_examples_json: [
      { de: 'Könnten Sie mir das bitte kurz schicken?', en: 'Could you (formal) send me that briefly?', hindi: 'क्या आप मुझे यह कृपया भेज सकते हैं?', audio_script: 'Könnten Sie mir das bitte kurz schicken?' },
      { de: 'Kannst du mir kurz dabei helfen?', en: 'Can you (casual) help me briefly with this?', hindi: 'क्या तुम इसमें मेरी थोड़ी मदद कर सकते हो?', audio_script: 'Kannst du mir kurz dabei helfen?' },
      { de: 'Haben Sie heute Nachmittag kurz Zeit?', en: 'Do you (formal) have a moment this afternoon?', hindi: 'क्या आज दोपहर आपके पास थोड़ा समय है?', audio_script: 'Haben Sie heute Nachmittag kurz Zeit?' },
      { de: 'Hast du morgen Lust auf einen Kaffee?', en: 'Do you (casual) feel like a coffee tomorrow?', hindi: 'क्या कल कॉफ़ी पीने का मन है?', audio_script: 'Hast du morgen Lust auf einen Kaffee?' },
      { de: 'Vielen Dank für Ihre schnelle Rückmeldung!', en: 'Thank you very much for your quick reply!', hindi: 'आपके तुरंत जवाब के लिए बहुत धन्यवाद!', audio_script: 'Vielen Dank für Ihre schnelle Rückmeldung!' },
    ],
  },
  {
    cefr_level: 'A2.2',
    unit_order: 1,
    pattern_name: 'Softening Requests with Konjunktiv II (könnten / würden)',
    simple_hindi_rule: 'ऑफ़िस में "Können Sie..." की जगह "Könnten Sie..." और "Würden Sie..." बोलने से बात बेहद विनम्र और प्रोफ़ेशनल लगती है — जैसे हिंदी में "क्या आप कर पाएँगे?"',
    pattern_examples_json: [
      { de: 'Könnten wir das Meeting um eine Stunde verschieben?', en: 'Could we move the meeting by one hour?', hindi: 'क्या हम मीटिंग को एक घंटे आगे बढ़ा सकते हैं?', audio_script: 'Könnten wir das Meeting um eine Stunde verschieben?' },
      { de: 'Würden Sie bitte einen Blick auf den Bericht werfen?', en: 'Would you please take a look at the report?', hindi: 'क्या आप कृपया रिपोर्ट पर एक नज़र डालेंगे?', audio_script: 'Würden Sie bitte einen Blick auf den Bericht werfen?' },
      { de: 'Ich hätte noch eine kurze Rückfrage zum Zeitplan.', en: 'I would have one more quick follow-up question on the schedule.', hindi: 'मेरा टाइमलाइन को लेकर एक छोटा सवाल है।', audio_script: 'Ich hätte noch eine kurze Rückfrage zum Zeitplan.' },
      { de: 'Es wäre super, wenn wir das heute abschließen könnten.', en: 'It would be great if we could wrap this up today.', hindi: 'बहुत अच्छा होगा अगर हम इसे आज पूरा कर लें।', audio_script: 'Es wäre super, wenn wir das heute abschließen könnten.' },
      { de: 'Dürfte ich kurz meinen Bildschirm teilen?', en: 'Might I briefly share my screen?', hindi: 'क्या मैं थोड़ी देर अपनी स्क्रीन शेयर कर सकता हूँ?', audio_script: 'Dürfte ich kurz meinen Bildschirm teilen?' },
    ],
  },
  {
    cefr_level: 'A2.2',
    unit_order: 2,
    pattern_name: 'Cause & Contrast: "deshalb" (इसलिए) vs "obwohl" (हालाँकि)',
    simple_hindi_rule: '"deshalb" (इसलिए) के तुरंत बाद क्रिया आती है (Deshalb brauche ich...), जबकि "obwohl" (हालाँकि) क्रिया को हिंदी की तरह आख़िर में भेज देता है!',
    pattern_examples_json: [
      { de: 'Der Server ist langsam, deshalb prüfen wir die Logs.', en: 'The server is slow, therefore we are checking the logs.', hindi: 'सर्वर धीमा है, इसलिए हम लॉग्स जाँच रहे हैं।', audio_script: 'Der Server ist langsam, deshalb prüfen wir die Logs.' },
      { de: 'Obwohl es regnet, fahre ich mit dem Fahrrad.', en: 'Although it is raining, I am riding my bike.', hindi: 'हालाँकि बारिश हो रही है, मैं साइकिल से जा रहा हूँ।', audio_script: 'Obwohl es regnet, fahre ich mit dem Fahrrad.' },
      { de: 'Ich hatte viele Termine, deshalb antworte ich erst jetzt.', en: 'I had many meetings, so I am only replying now.', hindi: 'मेरी कई मीटिंग्स थीं, इसलिए अभी जवाब दे रहा हूँ।', audio_script: 'Ich hatte viele Termine, deshalb antworte ich erst jetzt.' },
      { de: 'Obwohl die Aufgabe schwer war, haben wir sie gelöst.', en: 'Although the task was hard, we solved it.', hindi: 'हालाँकि काम मुश्किल था, हमने इसे हल कर लिया।', audio_script: 'Obwohl die Aufgabe schwer war, haben wir sie gelöst.' },
      { de: 'Das Dokument fehlt noch, deshalb kann ich nicht weitermachen.', en: 'The document is still missing, so I cannot continue.', hindi: 'डॉक्यूमेंट अभी नहीं मिला है, इसलिए मैं आगे नहीं बढ़ सकता।', audio_script: 'Das Dokument fehlt noch, deshalb kann ich nicht weitermachen.' },
    ],
  },
  {
    cefr_level: 'B1',
    unit_order: 1,
    pattern_name: 'Diplomatic Opinions & "um ... zu" (के लिए)',
    simple_hindi_rule: 'मकसद बताने के लिए "um ... zu + verb" इस्तेमाल करो ("समय बचाने के लिए" = "um Zeit zu sparen") — क्रिया हमेशा आख़िर में "zu" के साथ!',
    pattern_examples_json: [
      { de: 'Meiner Meinung nach sollten wir zuerst testen.', en: 'In my opinion we should test first.', hindi: 'मेरी राय में हमें पहले टेस्ट करना चाहिए।', audio_script: 'Meiner Meinung nach sollten wir zuerst testen.' },
      { de: 'Wir automatisieren den Prozess, um Zeit zu sparen.', en: 'We automate the process in order to save time.', hindi: 'हम समय बचाने के लिए प्रोसेस को ऑटोमेट करते हैं।', audio_script: 'Wir automatisieren den Prozess, um Zeit zu sparen.' },
      { de: 'Ich stimme dir grundsätzlich zu, aber wir brauchen mehr Daten.', en: 'I basically agree with you, but we need more data.', hindi: 'मैं मूल रूप से तुमसे सहमत हूँ, पर हमें और डेटा चाहिए।', audio_script: 'Ich stimme dir grundsätzlich zu, aber wir brauchen mehr Daten.' },
      { de: 'Lass uns die Ergebnisse zusammenfassen, um Klarheit zu schaffen.', en: 'Let us summarize the results to create clarity.', hindi: 'स्पष्टता के लिए आइए नतीजों का सार निकालते हैं।', audio_script: 'Lass uns die Ergebnisse zusammenfassen, um Klarheit zu schaffen.' },
      { de: 'Einerseits ist es schnell, andererseits ist es riskant.', en: 'On one hand it is fast, on the other hand it is risky.', hindi: 'एक तरफ़ यह तेज़ है, दूसरी तरफ़ इसमें जोखिम है।', audio_script: 'Einerseits ist es schnell, andererseits ist es riskant.' },
    ],
  },
  {
    cefr_level: 'B1',
    unit_order: 2,
    pattern_name: 'Natural B1 Connectors: "allerdings", "stattdessen", "trotzdem"',
    simple_hindi_rule: 'B1 जर्मन में सिर्फ़ "aber" की जगह "allerdings" (हालाँकि/लेकिन) और "stattdessen" (इसकी बजाय) बोलो — तुरंत देसी जर्मन फ़्लो आ जाएगा!',
    pattern_examples_json: [
      { de: 'Die Idee ist stark; allerdings fehlt uns das Budget.', en: 'The idea is strong; however we lack the budget.', hindi: 'आइडिया मज़बूत है; हालाँकि हमारे पास बजट कम है।', audio_script: 'Die Idee ist stark; allerdings fehlt uns das Budget.' },
      { de: 'Wir verschieben den Launch nicht; stattdessen reduzieren wir den Umfang.', en: 'We are not delaying the launch; instead we are reducing the scope.', hindi: 'हम लॉन्च नहीं टालेंगे; इसकी बजाय स्कोप थोड़ा कम करेंगे।', audio_script: 'Wir verschieben den Launch nicht; stattdessen reduzieren wir den Umfang.' },
      { de: 'Der Tag war anstrengend, trotzdem habe ich zehn Minuten geübt.', en: 'The day was tiring, nevertheless I practiced for ten minutes.', hindi: 'दिन थकाने वाला था, फिर भी मैंने दस मिनट अभ्यास किया।', audio_script: 'Der Tag war anstrengend, trotzdem habe ich zehn Minuten geübt.' },
      { de: 'Vielen Dank für das ehrliche Feedback, das hilft mir sehr weiter.', en: 'Thank you for the honest feedback, that really helps me move forward.', hindi: 'ईमानदार फ़ीडबैक के लिए शुक्रिया, इससे मुझे बहुत मदद मिलेगी।', audio_script: 'Vielen Dank für das ehrliche Feedback, das hilft mir sehr weiter.' },
      { de: 'Sobald ich Neuigkeiten habe, melde ich mich sofort bei Ihnen.', en: 'As soon as I have news, I will get back to you immediately.', hindi: 'जैसे ही कोई नई जानकारी मिलेगी, मैं आपसे तुरंत संपर्क करूँगा।', audio_script: 'Sobald ich Neuigkeiten habe, melde ich mich sofort bei Ihnen.' },
    ],
  },
];
