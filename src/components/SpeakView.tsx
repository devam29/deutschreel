'use client';

import { IOS_MIC_HINT, isIosHomeScreenApp } from '@/utils/speech';
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, Mic, MicOff, Send, Volume2 } from 'lucide-react';
import type { RoleplayMessage, RoleplayScenario, SpeakingMistakeLog } from '@/types';
import { ROLEPLAY_SCENARIOS } from '@/data/curriculum';
import { playGermanAudio } from '@/utils/audio';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

interface SpeakViewProps {
  unlockedWordCount: number;
  speakingMistakes: SpeakingMistakeLog[];
  onRefreshStats: () => void;
}

export function SpeakView({
  unlockedWordCount,
  speakingMistakes,
  onRefreshStats,
}: SpeakViewProps) {
  const [activeScenario, setActiveScenario] = useState<RoleplayScenario>(
    ROLEPLAY_SCENARIOS[0]
  );
  const [messages, setMessages] = useState<RoleplayMessage[]>([
    {
      id: 'init-0',
      role: 'partner',
      text: ROLEPLAY_SCENARIOS[0].starterGerman,
      englishMeaning: ROLEPLAY_SCENARIOS[0].starterEnglish,
      hindiMeaning: ROLEPLAY_SCENARIOS[0].starterHindi,
    },
  ]);
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [voiceSpeed, setVoiceSpeed] = useState<0.75 | 1.0>(0.75);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const selectScenario = (scenario: RoleplayScenario) => {
    setActiveScenario(scenario);
    setMessages([
      {
        id: `init-${scenario.id}`,
        role: 'partner',
        text: scenario.starterGerman,
        englishMeaning: scenario.starterEnglish,
        hindiMeaning: scenario.starterHindi,
      },
    ]);
    setDraft('');
    setErrorMsg(null);
  };

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const toggleVoiceInput = () => {
    setErrorMsg(null);
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    if (isIosHomeScreenApp()) {
      setErrorMsg(IOS_MIC_HINT);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg(
        'Live mic dictation is not supported in this browser — type or tap a Hinglish rescue starter below.'
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'de-DE';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript;
        if (transcript) {
          setDraft((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setIsListening(false);
      };
      rec.onend = () => {
        setIsListening(false);
      };
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setErrorMsg('Could not access microphone. You can type your reply anytime.');
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? draft).trim();
    if (!content) {
      setErrorMsg('Say or type a short German or Hinglish line first.');
      return;
    }

    setErrorMsg(null);
    const userMsg: RoleplayMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: content,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setDraft('');
    setIsSending(true);

    try {
      const res = await fetch('/api/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenario: {
            level: activeScenario.level,
            title: activeScenario.title,
            partnerName: activeScenario.partnerName,
            partnerRole: activeScenario.partnerRole,
            setting: activeScenario.setting,
            register: activeScenario.register,
          },
          history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          userMessage: content,
        }),
      });
      const data = (await res.json()) as {
        germanReply?: string;
        englishMeaning?: string;
        hindiMeaning?: string;
        hinglishRescueTip?: string;
        gentleCorrection?: string;
        grammarRuleHindi?: string;
        grammarMistakeLogged?: boolean;
        error?: string;
      };

      if (!res.ok || !data.germanReply) {
        throw new Error(data.error || 'Roleplay partner could not respond right now.');
      }

      const partnerMsg: RoleplayMessage = {
        id: `partner-${Date.now()}`,
        role: 'partner',
        text: data.germanReply,
        englishMeaning: data.englishMeaning,
        hindiMeaning: data.hindiMeaning,
        hinglishRescueTip: data.hinglishRescueTip,
        gentleCorrection: data.gentleCorrection,
        grammarRuleHindi: data.grammarRuleHindi,
      };
      setMessages((prev) => [...prev, partnerMsg]);
      void playGermanAudio(data.germanReply, voiceSpeed);
      onRefreshStats();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reach voice roleplay coach.'
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <section
      aria-label="Speak AI Voice Roleplay"
      className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 pb-24 md:py-7"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#71717A]">
            Speaking practice · Uses your{' '}
            <span className="font-mono font-semibold text-[#1D4ED8]">
              {unlockedWordCount}
            </span>{' '}
            unlocked words · Hinglish is OK if you get stuck
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-[#18181B]">
            Speak Without Freezing Up
          </h1>
        </div>

        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[#ECEAE4]/80">
          <button
            type="button"
            onClick={() => setVoiceSpeed(0.75)}
            className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-mono font-semibold cursor-pointer ${
              voiceSpeed === 0.75
                ? 'bg-white text-[#18181B] shadow-xs'
                : 'text-[#52525B]'
            }`}
          >
            0.75x Slow
          </button>
          <button
            type="button"
            onClick={() => setVoiceSpeed(1.0)}
            className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-mono font-semibold cursor-pointer ${
              voiceSpeed === 1.0
                ? 'bg-white text-[#18181B] shadow-xs'
                : 'text-[#52525B]'
            }`}
          >
            1.0x Normal
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Scenario Picker Rail + Auto-logged Grammar Mistakes */}
        <div className="lg:col-span-4 space-y-4">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-[#71717A]">
              Choose Your Scene (A1.1 → B1 Workplace)
            </p>
            {ROLEPLAY_SCENARIOS.map((sc) => {
              const isSelected = sc.id === activeScenario.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => selectScenario(sc)}
                  className={`w-full text-left rounded-2xl p-4 border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-white border-[#1D4ED8] shadow-xs'
                      : 'bg-white/70 border-[#E5E3DC] hover:border-[#A1A1AA]'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-[#71717A]">
                    <span className="font-mono font-semibold text-[#1D4ED8]">
                      {sc.level}
                    </span>
                    <span>
                      {sc.register === 'Sie' ? 'Sie (आप)' : 'du (तुम)'}
                    </span>
                  </div>
                  <p className="mt-1 font-display font-bold text-sm text-[#18181B]">
                    {sc.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[#52525B]">
                    With {sc.partnerName} · {sc.partnerRole}
                  </p>
                </button>
              );
            })}
          </div>

          {speakingMistakes.length > 0 && (
            <div className="rounded-2xl bg-white border border-[#E5E3DC] p-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9A3412]">
                <AlertCircle className="w-4 h-4" aria-hidden="true" />
                <span>Auto-Logged Speaking Fixes ({speakingMistakes.length})</span>
              </div>
              <div className="space-y-2">
                {speakingMistakes.slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl bg-[#FAF9F6] border border-[#ECEAE4] p-2.5 text-xs space-y-1"
                  >
                    <p className="text-[#71717A] line-through">{m.user_utterance}</p>
                    <p className="font-semibold text-[#15803D]">{m.natural_german}</p>
                    {m.grammar_note_hindi && (
                      <p className="text-[#9A3412]">{m.grammar_note_hindi}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Active Conversation Stage */}
        <div className="lg:col-span-8 rounded-3xl bg-white border border-[#E5E3DC] overflow-hidden flex flex-col">
          <div className="relative h-36 sm:h-44 bg-[#ECEAE4] overflow-hidden">
            {activeScenario.coverImage && (
              <img
                src={activeScenario.coverImage}
                alt={activeScenario.setting}
                className="w-full h-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent" />
            <div className="absolute bottom-3.5 left-5 right-5 text-white">
              <p className="text-xs text-white/85">
                {activeScenario.level} · {activeScenario.partnerName} ({activeScenario.partnerRole})
              </p>
              <h2 className="font-display text-lg sm:text-xl font-bold">
                {activeScenario.title}
              </h2>
            </div>
          </div>

          <div className="p-5 space-y-4 max-h-[420px] overflow-y-auto">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[82%] rounded-2xl p-4 space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-[#18181B] text-white'
                      : 'bg-[#FAF9F6] border border-[#ECEAE4] text-[#18181B]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm sm:text-[15px] font-semibold leading-relaxed">
                      {msg.text}
                    </p>
                    {msg.role === 'partner' && (
                      <button
                        type="button"
                        onClick={() => void playGermanAudio(msg.text, voiceSpeed)}
                        aria-label={`Play ${activeScenario.partnerName}'s reply`}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-[#1D4ED8] hover:bg-[#1D4ED8]/10 shrink-0 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  {msg.hindiMeaning && (
                    <p className="text-xs font-medium text-[#C2410C]">
                      {msg.hindiMeaning}
                    </p>
                  )}
                  {msg.englishMeaning && (
                    <p className="text-xs text-[#71717A]">{msg.englishMeaning}</p>
                  )}

                  {msg.gentleCorrection && (
                    <div className="pt-2 border-t border-[#ECEAE4] text-xs space-y-0.5">
                      <span className="font-semibold text-[#15803D]">
                        Natural German (logged for review):{' '}
                      </span>
                      <span className="text-[#18181B] font-medium">
                        {msg.gentleCorrection}
                      </span>
                    </div>
                  )}

                  {msg.hinglishRescueTip && (
                    <div className="rounded-xl bg-[#FFF7ED] border border-[#FED7AA] px-3 py-2 text-xs text-[#9A3412]">
                      <span className="font-semibold">Hinglish Rescue Tip: </span>
                      {msg.hinglishRescueTip}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="flex items-center gap-2 text-xs text-[#71717A]">
                <Loader2 className="w-4 h-4 animate-spin text-[#1D4ED8]" aria-hidden="true" />
                <span>{activeScenario.partnerName} is replying...</span>
              </div>
            )}
          </div>

          <div className="px-5 py-3 border-t border-[#F1EFE9] bg-[#FAF9F6] space-y-2">
            <p className="text-xs font-medium text-[#71717A]">
              Stuck? Tap a German or Hinglish-mix starter:
            </p>
            <div className="flex flex-wrap gap-2">
              {activeScenario.rescuePrompts.map((chip, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => void sendMessage(chip)}
                  disabled={isSending}
                  className="px-3 py-2 min-h-[38px] rounded-xl bg-white border border-[#E4E2DC] text-xs font-medium text-[#27272A] hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors cursor-pointer text-left"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="p-4 border-t border-[#ECEAE4] space-y-2"
          >
            {errorMsg && (
              <p role="alert" className="text-xs text-[#B91C1C]">
                {errorMsg}
              </p>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-label={isListening ? 'Stop voice input' : 'Speak into microphone'}
                aria-pressed={isListening}
                className={`min-w-[46px] min-h-[46px] rounded-xl flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                  isListening
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-[#F4F3EE] text-[#18181B] hover:bg-[#E7E5DF]'
                }`}
              >
                {isListening ? (
                  <MicOff className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Mic className="w-5 h-5" aria-hidden="true" />
                )}
              </button>

              <label htmlFor="speak-reply-input" className="sr-only">
                Reply in German or mix Hinglish rescue words
              </label>
              <input
                id="speak-reply-input"
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Speak or type German (Hinglish rescue words OK, e.g. 'Ich brauche ek Kaffee')"
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#FAF9F6] border border-[#E4E2DC] text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#1D4ED8]"
              />

              <button
                type="submit"
                disabled={isSending}
                aria-label="Send roleplay reply"
                className="min-w-[46px] min-h-[46px] px-4 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] disabled:opacity-60 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
