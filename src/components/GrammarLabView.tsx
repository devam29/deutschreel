'use client';

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookMarked,
  Check,
  ChevronDown,
  ChevronUp,
  Languages,
  Sparkles,
  Trophy,
  Volume2,
} from 'lucide-react';
import type { DbGrammarPattern, DbUnitSummary } from '@/types';
import {
  ALL_GRAMMAR_TOPICS,
  type GrammarDrillQuestion,
  type GrammarTopicFull,
} from '@/data/grammar-curriculum';
import { playGermanAudio } from '@/utils/audio';
import { playSoftNudge, playSuccessChime, playTapClick } from '@/utils/sounds';

interface GrammarLabViewProps {
  patterns: DbGrammarPattern[];
  units: DbUnitSummary[];
  onEarnXp?: (delta: number, label: string) => void;
}

interface AnimatedToken {
  id: string;
  text: string;
  role: 'subject' | 'verb' | 'connector' | 'object' | 'time';
  seatLabel?: string;
}

const INTERACTIVE_LABS: {
  id: string;
  badge: string;
  title: string;
  englishHook: string;
  hindiHook: string;
  states: {
    label: string;
    englishEquivalent: string;
    hindiEquivalent: string;
    tokens: AnimatedToken[];
    audio: string;
  }[];
}[] = [
  {
    id: 'v2-mover',
    badge: 'A1.1 · V2 Rule',
    title: 'V2 Magnet: The Verb NEVER Leaves Seat #2',
    englishHook:
      'In main statements, the conjugated verb is locked in Position 2. Move "Heute" (today) to Position 1 and the subject "ich" flips neatly behind the verb!',
    hindiHook:
      'जब आप समय ("Heute") को आगे लाते हैं, तो Subject पीछे खिसक जाता है और क्रिया सीट #2 पर जमी रहती है!',
    states: [
      {
        label: 'Subject First ("Ich lerne...")',
        englishEquivalent: 'I am learning German today.',
        hindiEquivalent: 'मैं आज जर्मन सीखता हूँ।',
        audio: 'Ich lerne heute Deutsch.',
        tokens: [
          { id: 'subj', text: 'Ich', role: 'subject', seatLabel: 'Seat 1' },
          { id: 'verb', text: 'lerne', role: 'verb', seatLabel: 'Seat 2 ★ VERB' },
          { id: 'time', text: 'heute', role: 'time', seatLabel: 'Seat 3' },
          { id: 'obj', text: 'Deutsch.', role: 'object', seatLabel: 'Seat 4' },
        ],
      },
      {
        label: 'Time First ("Heute lerne ich...")',
        englishEquivalent: 'Today I am learning German.',
        hindiEquivalent: 'आज मैं जर्मन सीखता हूँ।',
        audio: 'Heute lerne ich Deutsch.',
        tokens: [
          { id: 'time', text: 'Heute', role: 'time', seatLabel: 'Seat 1' },
          { id: 'verb', text: 'lerne', role: 'verb', seatLabel: 'Seat 2 ★ LOCKED' },
          { id: 'subj', text: 'ich', role: 'subject', seatLabel: 'Seat 3 (flipped!)' },
          { id: 'obj', text: 'Deutsch.', role: 'object', seatLabel: 'Seat 4' },
        ],
      },
    ],
  },
  {
    id: 'weil-hindi-twin',
    badge: 'A2.1 · weil / dass',
    title: '"weil" (because) Kicks the Verb to the END — Like Hindi!',
    englishHook:
      'Unlike English ("because the train HAS a delay"), German "weil", "dass", "wenn", and "obwohl" send the conjugated verb straight to the very end of the clause.',
    hindiHook:
      'हिंदी सुपरपावर! "...क्योंकि ट्रेन लेट है" (क्रिया आख़िर में) = "...weil der Zug Verspätung hat" (क्रिया आख़िर में)!',
    states: [
      {
        label: 'Normal Main Clause',
        englishEquivalent: 'The train has a delay.',
        hindiEquivalent: 'ट्रेन लेट है।',
        audio: 'Der Zug hat Verspätung.',
        tokens: [
          { id: 'subj', text: 'Der Zug', role: 'subject', seatLabel: 'Subject' },
          { id: 'verb', text: 'hat', role: 'verb', seatLabel: 'Seat 2 ★ VERB' },
          { id: 'obj', text: 'Verspätung.', role: 'object', seatLabel: 'Object' },
        ],
      },
      {
        label: 'Add "weil" (Verb Flies to End!)',
        englishEquivalent: '...because the train has a delay.',
        hindiEquivalent: '...क्योंकि ट्रेन लेट है।',
        audio: 'Ich komme später, weil der Zug Verspätung hat.',
        tokens: [
          { id: 'conn', text: '..., weil', role: 'connector', seatLabel: 'because / क्योंकि' },
          { id: 'subj', text: 'der Zug', role: 'subject', seatLabel: 'Subject' },
          { id: 'obj', text: 'Verspätung', role: 'object', seatLabel: 'Object' },
          { id: 'verb', text: 'hat.', role: 'verb', seatLabel: 'END ★ VERB!' },
        ],
      },
    ],
  },
  {
    id: 'akkusativ-der',
    badge: 'A1.2 · Akkusativ',
    title: 'Akkusativ Spotlight: ONLY Masculine "der" Changes!',
    englishHook:
      'Direct objects take Akkusativ — and ONLY masculine changes (der → den, ein → einen). Feminine (die/eine) and neuter (das/ein) never change!',
    hindiHook:
      '"die" और "das" बिल्कुल नहीं बदलते — बस "der Kaffee" बदलकर "einen Kaffee" बनता है!',
    states: [
      {
        label: 'Nominativ (Subject)',
        englishEquivalent: 'The coffee is hot.',
        hindiEquivalent: 'कॉफ़ी गरम है।',
        audio: 'Der Kaffee ist heiß.',
        tokens: [
          { id: 'art', text: 'Der', role: 'connector', seatLabel: 'Masc (der)' },
          { id: 'noun', text: 'Kaffee', role: 'object', seatLabel: 'Noun' },
          { id: 'verb', text: 'ist', role: 'verb', seatLabel: 'Seat 2 ★ VERB' },
          { id: 'adj', text: 'heiß.', role: 'time', seatLabel: 'Adjective' },
        ],
      },
      {
        label: 'Akkusativ (Direct Object)',
        englishEquivalent: 'I would like a coffee.',
        hindiEquivalent: 'मुझे एक कॉफ़ी चाहिए।',
        audio: 'Ich möchte einen Kaffee.',
        tokens: [
          { id: 'subj', text: 'Ich', role: 'subject', seatLabel: 'Subject' },
          { id: 'verb', text: 'möchte', role: 'verb', seatLabel: 'Seat 2 ★ VERB' },
          { id: 'art', text: 'einen', role: 'connector', seatLabel: 'der → einen!' },
          { id: 'noun', text: 'Kaffee.', role: 'object', seatLabel: 'Object' },
        ],
      },
    ],
  },
  {
    id: 'perfekt-sandwich',
    badge: 'A1.2 · Perfekt Past',
    title: 'Perfekt Sandwich: Helper in Seat #2, Action at the End!',
    englishHook:
      'In spoken past tense, conjugate haben (or sein for motion) in Seat #2 and put the Partizip II (ge-...t / ge-...en) at the very end.',
    hindiHook:
      '"habe/bin" सीट #2 पर और असली काम ("gearbeitet") बिल्कुल हिंदी की तरह आख़िर में!',
    states: [
      {
        label: 'Present Tense (Today)',
        englishEquivalent: 'Today I work in the office.',
        hindiEquivalent: 'आज मैं ऑफ़िस में काम करता हूँ।',
        audio: 'Heute arbeite ich im Büro.',
        tokens: [
          { id: 'time', text: 'Heute', role: 'time', seatLabel: 'Time' },
          { id: 'verb', text: 'arbeite', role: 'verb', seatLabel: 'Seat 2 ★ VERB' },
          { id: 'subj', text: 'ich', role: 'subject', seatLabel: 'Subject' },
          { id: 'place', text: 'im Büro.', role: 'object', seatLabel: 'Place' },
        ],
      },
      {
        label: 'Perfekt Spoken Past (Yesterday)',
        englishEquivalent: 'Yesterday I worked in the office.',
        hindiEquivalent: 'कल मैंने ऑफ़िस में काम किया।',
        audio: 'Gestern habe ich im Büro gearbeitet.',
        tokens: [
          { id: 'time', text: 'Gestern', role: 'time', seatLabel: 'Past Time' },
          { id: 'aux', text: 'habe', role: 'connector', seatLabel: 'Seat 2 ★ Helper' },
          { id: 'subj', text: 'ich', role: 'subject', seatLabel: 'Subject' },
          { id: 'place', text: 'im Büro', role: 'object', seatLabel: 'Place' },
          { id: 'verb', text: 'gearbeitet.', role: 'verb', seatLabel: 'END ★ ge-t!' },
        ],
      },
    ],
  },
  {
    id: 'passiv-b1',
    badge: 'B1 · Passiv Voice',
    title: 'Workplace Passive: "werden" + Partizip II at the End',
    englishHook:
      'Turn any active sentence into crisp workplace passive: move the object to Seat #1, put "wird / wurde" in Seat #2, and place the Partizip II at the end.',
    hindiHook:
      '"रिपोर्ट जाँची जा रही है" = "Der Bericht wird geprüft" — ऑफ़िस ईमेल के लिए सुपर उपयोगी!',
    states: [
      {
        label: 'Active ("We check the report")',
        englishEquivalent: 'We are reviewing the report today.',
        hindiEquivalent: 'हम आज रिपोर्ट जाँच रहे हैं।',
        audio: 'Wir prüfen heute den Bericht.',
        tokens: [
          { id: 'subj', text: 'Wir', role: 'subject', seatLabel: 'Actor' },
          { id: 'verb', text: 'prüfen', role: 'verb', seatLabel: 'Seat 2 ★ VERB' },
          { id: 'time', text: 'heute', role: 'time', seatLabel: 'Time' },
          { id: 'obj', text: 'den Bericht.', role: 'object', seatLabel: 'Object' },
        ],
      },
      {
        label: 'Passive ("The report is reviewed")',
        englishEquivalent: 'The report is being reviewed today.',
        hindiEquivalent: 'आज रिपोर्ट जाँची जा रही है।',
        audio: 'Der Bericht wird heute geprüft.',
        tokens: [
          { id: 'obj', text: 'Der Bericht', role: 'subject', seatLabel: 'Focus (Nom)' },
          { id: 'aux', text: 'wird', role: 'connector', seatLabel: 'Seat 2 ★ wird' },
          { id: 'time', text: 'heute', role: 'time', seatLabel: 'Time' },
          { id: 'verb', text: 'geprüft.', role: 'verb', seatLabel: 'END ★ Partizip II' },
        ],
      },
    ],
  },
];

function tokenStyle(role: AnimatedToken['role']) {
  if (role === 'verb') {
    return {
      backgroundColor: 'var(--accent)',
      color: 'var(--accent-ink)',
      borderColor: 'var(--accent)',
    };
  }
  if (role === 'connector') {
    return {
      backgroundColor: 'var(--hindi-bg)',
      color: 'var(--hindi-text)',
      borderColor: 'var(--hindi-border)',
    };
  }
  if (role === 'subject') {
    return {
      backgroundColor: 'var(--success-bg)',
      color: 'var(--success-text)',
      borderColor: 'var(--success-border)',
    };
  }
  return {
    backgroundColor: 'var(--bg-surface-2)',
    color: 'var(--text-primary)',
    borderColor: 'var(--border-strong)',
  };
}

const CATEGORIES = [
  'ALL',
  'Verbs & Tenses',
  'Cases & Articles',
  'Sentence Structure',
  'Prepositions',
  'Adjectives & Style',
] as const;

export function GrammarLabView({ onEarnXp }: GrammarLabViewProps) {
  const [activeLabIdx, setActiveLabIdx] = useState(0);
  const [stateIdx, setStateIdx] = useState(0);
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [langMode, setLangMode] = useState<'both' | 'english' | 'hindi'>('both');
  const [expandedId, setExpandedId] = useState<string>(ALL_GRAMMAR_TOPICS[0].id);
  const [answeredDrills, setAnsweredDrills] = useState<
    Record<string, { picked: number; correct: boolean }>
  >({});

  const activeLab = INTERACTIVE_LABS[activeLabIdx];
  const currentState = activeLab.states[stateIdx] ?? activeLab.states[0];

  const filteredTopics = useMemo(() => {
    return ALL_GRAMMAR_TOPICS.filter((t) => {
      if (levelFilter !== 'ALL' && t.level !== levelFilter) return false;
      if (categoryFilter !== 'ALL' && t.category !== categoryFilter) return false;
      return true;
    });
  }, [levelFilter, categoryFilter]);

  const masteredTopicCount = useMemo(() => {
    return ALL_GRAMMAR_TOPICS.filter((topic) =>
      topic.drills.every((d) => answeredDrills[d.id]?.correct)
    ).length;
  }, [answeredDrills]);

  const handleDrillPick = (drill: GrammarDrillQuestion, idx: number) => {
    const correct = idx === drill.correctIndex;
    const alreadyRight = answeredDrills[drill.id]?.correct;
    setAnsweredDrills((prev) => ({ ...prev, [drill.id]: { picked: idx, correct } }));
    if (correct) {
      playSuccessChime(2);
      if (!alreadyRight && onEarnXp) {
        onEarnXp(15, `Grammar Drill Mastered (+15 XP)`);
      }
    } else {
      playSoftNudge();
    }
  };

  return (
    <section
      aria-label="Complete A1 to B1 Interactive Grammar Studio"
      className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-24 md:py-7 space-y-6"
    >
      {/* Header + Bilingual Language Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p style={{ color: 'var(--accent)' }} className="text-xs font-bold uppercase tracking-wider">
            Complete A1.1 → B1 Grammar Mastery · Grammatik aktiv + ETH Syllabus
          </p>
          <h1
            style={{ color: 'var(--text-primary)' }}
            className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight"
          >
            All {ALL_GRAMMAR_TOPICS.length} German Grammar Pillars — English &amp; Hindi
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div
            role="group"
            aria-label="Explanation language mode"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
            className="inline-flex items-center p-1 rounded-xl border gap-1"
          >
            <Languages className="w-3.5 h-3.5 ml-2 mr-0.5" style={{ color: 'var(--accent)' }} />
            {(
              [
                { id: 'both', label: 'EN + हिंदी' },
                { id: 'english', label: 'English' },
                { id: 'hindi', label: 'हिंदी Bridge' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                data-testid={`grammar-lang-${m.id}`}
                onClick={() => {
                  playTapClick();
                  setLangMode(m.id);
                }}
                style={
                  langMode === m.id
                    ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }
                    : { color: 'var(--text-secondary)' }
                }
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-all"
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="dr-success-box inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold" style={{ color: 'var(--success-text)' }}>
            <Trophy className="w-3.5 h-3.5" />
            <span>
              {masteredTopicCount} / {ALL_GRAMMAR_TOPICS.length} drilled
            </span>
          </div>
        </div>
      </div>

      {/* 1. Interactive Animated Word-Order Stage */}
      <div className="dr-surface rounded-3xl border p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap gap-2">
          {INTERACTIVE_LABS.map((lab, idx) => {
            const active = idx === activeLabIdx;
            return (
              <button
                key={lab.id}
                type="button"
                onClick={() => {
                  playTapClick();
                  setActiveLabIdx(idx);
                  setStateIdx(0);
                }}
                style={
                  active
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)' }
                    : {
                        backgroundColor: 'var(--bg-surface-2)',
                        color: 'var(--text-secondary)',
                        borderColor: 'var(--border-subtle)',
                      }
                }
                className="px-3.5 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-all"
              >
                {lab.badge}
              </button>
            );
          })}
        </div>

        <div className="space-y-2">
          <h2 style={{ color: 'var(--text-primary)' }} className="font-display text-xl sm:text-2xl font-extrabold">
            {activeLab.title}
          </h2>
          {(langMode === 'both' || langMode === 'english') && (
            <p style={{ color: 'var(--text-secondary)' }} className="text-sm leading-relaxed">
              <strong style={{ color: 'var(--text-primary)' }}>English Rule: </strong>
              {activeLab.englishHook}
            </p>
          )}
          {(langMode === 'both' || langMode === 'hindi') && (
            <p style={{ color: 'var(--hindi-text)' }} className="text-sm font-medium leading-relaxed">
              <strong>Hindi Parallel: </strong>
              {activeLab.hindiHook}
            </p>
          )}
        </div>

        <div
          style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-subtle)' }}
          className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1.5 rounded-2xl border"
        >
          {activeLab.states.map((st, idx) => (
            <button
              key={st.label}
              type="button"
              data-testid={`grammar-state-${idx}`}
              onClick={() => {
                playTapClick();
                setStateIdx(idx);
              }}
              style={
                stateIdx === idx
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }
                  : { color: 'var(--text-secondary)' }
              }
              className="py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-all"
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="dr-surface-2 rounded-2xl border p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            {currentState.tokens.map((tok) => (
              <motion.div
                key={tok.id}
                layout
                transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                style={tokenStyle(tok.role)}
                className="px-4 py-3 rounded-2xl border-2 text-center shadow-xs min-w-[82px]"
              >
                <span className="block font-display text-lg sm:text-xl font-extrabold">
                  {tok.text}
                </span>
                {tok.seatLabel && (
                  <span className="block text-[10px] font-mono opacity-85 mt-0.5">
                    {tok.seatLabel}
                  </span>
                )}
              </motion.div>
            ))}
          </div>

          <div
            className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="space-y-0.5">
              {(langMode === 'both' || langMode === 'english') && (
                <p style={{ color: 'var(--text-primary)' }} className="text-sm font-semibold">
                  EN: {currentState.englishEquivalent}
                </p>
              )}
              {(langMode === 'both' || langMode === 'hindi') && (
                <p style={{ color: 'var(--hindi-text)' }} className="text-sm font-medium">
                  HI: {currentState.hindiEquivalent}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void playGermanAudio(currentState.audio, 0.75)}
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>Hear 0.75x</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Complete 28-Topic Grammar Curriculum with Cheat Tables + Interactive Drills */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            style={{ color: 'var(--text-primary)' }}
            className="font-display text-xl font-extrabold flex items-center gap-2"
          >
            <Sparkles className="w-5 h-5" style={{ color: 'var(--accent)' }} />
            <span>Complete A1.1 → B1 Grammar Curriculum ({filteredTopics.length} topics)</span>
          </h2>

          {/* Level Filter */}
          <div
            style={{ backgroundColor: 'var(--bg-subtle)' }}
            className="flex items-center gap-1 p-1 rounded-xl"
          >
            {['ALL', 'A1.1', 'A1.2', 'A2.1', 'A2.2', 'B1'].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                style={
                  levelFilter === lvl
                    ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                    : { color: 'var(--text-secondary)' }
                }
                className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer"
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {CATEGORIES.map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                style={
                  active
                    ? { backgroundColor: 'var(--accent)', color: 'var(--accent-ink)', borderColor: 'var(--accent)' }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-secondary)',
                        borderColor: 'var(--border-subtle)',
                      }
                }
                className="px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </button>
            );
          })}
        </div>

        {/* Topic Accordion Cards */}
        <div className="space-y-3">
          {filteredTopics.map((topic: GrammarTopicFull) => {
            const isOpen = expandedId === topic.id;
            const topicCompleted = topic.drills.every((d) => answeredDrills[d.id]?.correct);

            return (
              <div key={topic.id} className="dr-surface rounded-2xl border overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    playTapClick();
                    setExpandedId(isOpen ? '' : topic.id);
                  }}
                  className="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap text-xs">
                      <span
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        className="px-2 py-0.5 rounded-md font-mono font-bold"
                      >
                        {topic.level}
                      </span>
                      <span style={{ color: 'var(--text-muted)' }} className="font-semibold">
                        {topic.category}
                      </span>
                      {topicCompleted && (
                        <span
                          style={{ color: 'var(--success-text)' }}
                          className="inline-flex items-center gap-1 font-bold"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Mastered
                        </span>
                      )}
                    </div>
                    <h3
                      style={{ color: 'var(--text-primary)' }}
                      className="font-display text-base sm:text-lg font-extrabold flex items-center gap-2"
                    >
                      <BookMarked className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                      <span>{topic.title}</span>
                    </h3>
                    <p style={{ color: 'var(--text-secondary)' }} className="text-xs sm:text-sm">
                      {topic.subtitle}
                    </p>
                  </div>
                  <span style={{ color: 'var(--text-muted)' }} className="shrink-0">
                    {isOpen ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                  </span>
                </button>

                {isOpen && (
                  <div
                    style={{ borderColor: 'var(--border-subtle)' }}
                    className="px-4 sm:px-5 pb-5 pt-4 border-t space-y-5"
                  >
                    {/* Bilingual English + Hindi Explanation */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {(langMode === 'both' || langMode === 'english') && (
                        <div className="dr-surface-2 rounded-2xl border p-4 space-y-1.5">
                          <p style={{ color: 'var(--accent)' }} className="text-xs font-bold uppercase tracking-wide">
                            English Explanation
                          </p>
                          <p style={{ color: 'var(--text-primary)' }} className="text-sm leading-relaxed">
                            {topic.englishRule}
                          </p>
                        </div>
                      )}
                      {(langMode === 'both' || langMode === 'hindi') && (
                        <div className="dr-hindi-box rounded-2xl border p-4 space-y-1.5">
                          <p style={{ color: 'var(--hindi-text)' }} className="text-xs font-bold uppercase tracking-wide">
                            Hindi Memory Bridge (हिंदी सेतु)
                          </p>
                          <p style={{ color: 'var(--hindi-body)' }} className="text-sm leading-relaxed">
                            {topic.hindiParallel}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Visual Cheat Table */}
                    {topic.cheatTable && (
                      <div
                        style={{ borderColor: 'var(--border-subtle)' }}
                        className="rounded-2xl border overflow-x-auto"
                      >
                        <table className="w-full text-left text-xs sm:text-sm border-collapse">
                          <thead>
                            <tr style={{ backgroundColor: 'var(--bg-subtle)' }}>
                              {topic.cheatTable.headers.map((h) => (
                                <th
                                  key={h}
                                  style={{ color: 'var(--text-primary)', borderColor: 'var(--border-subtle)' }}
                                  className="px-3.5 py-2.5 font-bold border-b whitespace-nowrap"
                                >
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {topic.cheatTable.rows.map((row, rIdx) => (
                              <tr
                                key={rIdx}
                                style={{
                                  backgroundColor:
                                    rIdx % 2 === 0 ? 'var(--bg-surface)' : 'var(--bg-surface-2)',
                                }}
                              >
                                {row.map((cell, cIdx) => (
                                  <td
                                    key={cIdx}
                                    style={{
                                      color: cIdx === 0 ? 'var(--accent)' : 'var(--text-primary)',
                                      borderColor: 'var(--border-subtle)',
                                    }}
                                    className={`px-3.5 py-2.5 border-b ${
                                      cIdx === 0 ? 'font-mono font-bold' : ''
                                    }`}
                                  >
                                    {cell}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Real German Examples with English + Hindi + Audio */}
                    <div className="space-y-2">
                      <p style={{ color: 'var(--text-muted)' }} className="text-xs font-bold uppercase tracking-wide">
                        Real Examples (Tap speaker to hear 0.75x)
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {topic.examples.map((ex, i) => (
                          <div
                            key={i}
                            className="dr-surface-2 rounded-xl border px-3.5 py-2.5 flex items-start justify-between gap-2.5"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <p style={{ color: 'var(--text-primary)' }} className="text-sm font-bold">
                                {ex.de}
                              </p>
                              {(langMode === 'both' || langMode === 'english') && (
                                <p style={{ color: 'var(--text-secondary)' }} className="text-xs">
                                  {ex.en}
                                </p>
                              )}
                              {(langMode === 'both' || langMode === 'hindi') && (
                                <p style={{ color: 'var(--hindi-text)' }} className="text-xs font-medium">
                                  {ex.hindi}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => void playGermanAudio(ex.de, 0.75)}
                              aria-label={`Play ${ex.de}`}
                              style={{ color: 'var(--accent)' }}
                              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Volume2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Interactive Mini-Quiz Drill */}
                    <div className="space-y-3 pt-1">
                      <p style={{ color: 'var(--accent)' }} className="text-xs font-bold uppercase tracking-wide">
                        Quick Practice Drill (+15 XP each)
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {topic.drills.map((drill) => {
                          const state = answeredDrills[drill.id];
                          return (
                            <div
                              key={drill.id}
                              className="dr-surface-2 rounded-2xl border p-4 space-y-3"
                            >
                              <div>
                                <p style={{ color: 'var(--text-primary)' }} className="text-sm font-bold">
                                  {drill.promptDe}
                                </p>
                                <p style={{ color: 'var(--text-muted)' }} className="text-xs mt-0.5">
                                  {drill.promptEn}
                                </p>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {drill.options.map((opt, oIdx) => {
                                  const isPicked = state?.picked === oIdx;
                                  const isRightOption = oIdx === drill.correctIndex;
                                  let btnStyle = {
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: 'var(--border-strong)',
                                    color: 'var(--text-primary)',
                                  };
                                  if (state && isRightOption) {
                                    btnStyle = {
                                      backgroundColor: 'var(--success-bg)',
                                      borderColor: 'var(--success-border)',
                                      color: 'var(--success-text)',
                                    };
                                  } else if (isPicked && !state.correct) {
                                    btnStyle = {
                                      backgroundColor: 'var(--hindi-bg)',
                                      borderColor: 'var(--hindi-border)',
                                      color: 'var(--hindi-text)',
                                    };
                                  }

                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      data-testid={`drill-${drill.id}-opt-${oIdx}`}
                                      onClick={() => handleDrillPick(drill, oIdx)}
                                      style={btnStyle}
                                      className="px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-bold cursor-pointer transition-all"
                                    >
                                      {opt}
                                    </button>
                                  );
                                })}
                              </div>

                              {state && (
                                <div className="text-xs space-y-0.5 pt-1">
                                  {(langMode === 'both' || langMode === 'english') && (
                                    <p
                                      style={{
                                        color: state.correct
                                          ? 'var(--success-text)'
                                          : 'var(--hindi-text)',
                                      }}
                                      className="font-semibold"
                                    >
                                      {state.correct ? '✓ ' : 'Tip: '}
                                      {drill.explanationEn}
                                    </p>
                                  )}
                                  {(langMode === 'both' || langMode === 'hindi') && (
                                    <p style={{ color: 'var(--hindi-text)' }}>
                                      {drill.explanationHindi}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
