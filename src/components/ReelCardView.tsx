'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Bookmark,
  Check,
  Eye,
  EyeOff,
  RotateCcw,
  ShieldCheck,
  Volume2,
  Zap,
} from 'lucide-react';
import type { ReelCard } from '@/types';
import { checkSentenceLego } from '@/utils/engine';
import { playGermanAudio } from '@/utils/audio';
import { detectGermanGender, genderBadgeClass } from '@/utils/formatting';
import { playSoftNudge, playSuccessChime, playTapClick } from '@/utils/sounds';
import { WordTokenText } from './WordTokenText';

interface ReelCardViewProps {
  card: ReelCard;
  isMastered: boolean;
  isFastTracked?: boolean;
  isSaved: boolean;
  lowBatteryMode: boolean;
  onReviewCard: (
    card: ReelCard,
    action: 'mastered' | 'fast_tracked' | 'again'
  ) => void;
  onToggleSave: (card: ReelCard) => void;
  onNextCard: () => void;
}

const KIND_LABELS: Record<ReelCard['kind'], string> = {
  'listen-feel': 'Listen & Feel',
  'hindi-bridge': 'Hindi-German Bridge',
  'sentence-lego': '1-Tap Sentence Lego',
  'workplace-survival': 'Workplace & Daily Survival',
  'ear-check': 'Audio Recognition',
};

const BUCKET_META = {
  active: { label: 'Active Unit', style: { color: 'var(--accent)' } },
  'memory-unlock': { label: 'Memory Unlock', style: { color: 'var(--hindi-text)' } },
  'srs-review': { label: 'SM-2 Review', style: { color: 'var(--success-text)' } },
};

export function ReelCardView({
  card,
  isMastered,
  isFastTracked,
  isSaved,
  lowBatteryMode,
  onReviewCard,
  onToggleSave,
  onNextCard,
}: ReelCardViewProps) {
  const [playingSpeed, setPlayingSpeed] = useState<0.75 | 1.0 | null>(null);
  const [showTranslations, setShowTranslations] = useState(true);
  const [registerMode, setRegisterMode] = useState<'Sie' | 'du'>('Sie');
  const [xpPop, setXpPop] = useState<string | null>(null);

  const [pickedIndices, setPickedIndices] = useState<number[]>([]);
  const [legoStatus, setLegoStatus] = useState<'idle' | 'correct' | 'try-again'>('idle');
  const [selectedEarOption, setSelectedEarOption] = useState<string | null>(null);
  const [showEarTranscript, setShowEarTranscript] = useState(false);

  useEffect(() => {
    setPickedIndices([]);
    setLegoStatus('idle');
    setSelectedEarOption(null);
    setShowEarTranscript(false);
    setRegisterMode('Sie');
    setPlayingSpeed(null);
  }, [card.id]);

  const triggerXpPop = (label: string) => {
    setXpPop(label);
    setTimeout(() => setXpPop(null), 1100);
  };

  const handlePlay = async (text: string, rate: 0.75 | 1.0) => {
    setPlayingSpeed(rate);
    await playGermanAudio(text, rate);
    setPlayingSpeed(null);
  };

  const handlePickTile = (tileIdx: number) => {
    if (card.kind !== 'sentence-lego') return;
    if (pickedIndices.includes(tileIdx)) return;
    playTapClick();

    const nextIndices = [...pickedIndices, tileIdx];
    setPickedIndices(nextIndices);
    setLegoStatus('idle');

    if (nextIndices.length === card.targetTiles.length) {
      const selectedWords = nextIndices.map((i) => card.scrambledTiles[i]);
      const isRight = checkSentenceLego(selectedWords, card.targetTiles);
      if (isRight) {
        setLegoStatus('correct');
        playSuccessChime(2);
        triggerXpPop('+20 XP');
        onReviewCard(card, 'mastered');
        void handlePlay(card.audioText, 1.0);
      } else {
        setLegoStatus('try-again');
        playSoftNudge();
        onReviewCard(card, 'again');
      }
    }
  };

  const handleRemovePicked = (posInTray: number) => {
    playTapClick();
    setPickedIndices((prev) => prev.filter((_, idx) => idx !== posInTray));
    setLegoStatus('idle');
  };

  const handleEarSelect = (optId: string, isCorrect: boolean) => {
    setSelectedEarOption(optId);
    if (isCorrect) {
      setShowEarTranscript(true);
      playSuccessChime(2);
      const isFast = card.feedBucket === 'memory-unlock';
      triggerXpPop(isFast ? '+25 XP ⚡' : '+20 XP');
      onReviewCard(card, isFast ? 'fast_tracked' : 'mastered');
    } else {
      playSoftNudge();
      onReviewCard(card, 'again');
    }
  };

  const bucketInfo = card.feedBucket ? BUCKET_META[card.feedBucket] : null;
  const primaryGender = detectGermanGender(
    card.kind === 'hindi-bridge' ? card.germanTerm : card.title,
    card.vocabulary[0]?.article
  );

  return (
    <AnimatePresence mode="wait">
      <motion.article
        key={card.id}
        initial={{ opacity: 0, y: 14, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -12, scale: 0.99 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        data-testid={`reel-card-${card.id}`}
        className="relative dr-surface rounded-3xl border flex flex-col justify-between min-h-[460px] sm:min-h-[540px] md:min-h-[560px] p-4 sm:p-7 overflow-hidden"
      >
        {/* Floating XP Celebration Burst */}
        <AnimatePresence>
          {xpPop && (
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.85 }}
              animate={{ opacity: 1, y: -10, scale: 1 }}
              exit={{ opacity: 0, y: -28, scale: 0.9 }}
              className="pointer-events-none absolute top-5 right-16 z-20 px-3 py-1 rounded-full font-mono text-xs font-extrabold text-[color:var(--accent-ink)] shadow-md"
              style={{ backgroundColor: 'var(--accent)' }}
            >
              {xpPop}
            </motion.div>
          )}
        </AnimatePresence>

        <div>
          {/* Metadata Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div
                style={{ color: 'var(--text-muted)' }}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
              >
                <span
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                  className="px-2 py-0.5 rounded-md font-mono font-bold text-[11px]"
                >
                  {card.level}
                </span>
                {primaryGender && (
                  <span
                    className={`px-2 py-0.5 rounded-md border font-mono font-bold text-[11px] ${genderBadgeClass(primaryGender)}`}
                  >
                    {primaryGender}
                  </span>
                )}
                <span style={{ color: 'var(--text-secondary)' }} className="font-medium">
                  {KIND_LABELS[card.kind]}
                </span>
                {bucketInfo && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span style={bucketInfo.style} className="font-semibold">
                      {bucketInfo.label}
                    </span>
                  </>
                )}
                {card.source === 'pdf' && card.pdfTitle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span style={{ color: 'var(--hindi-text)' }} className="font-medium">
                      {card.pdfTitle}
                    </span>
                  </>
                )}
                {lowBatteryMode && (
                  <span
                    style={{ color: 'var(--success-text)' }}
                    className="inline-flex items-center gap-1 font-semibold"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Chill Mode
                  </span>
                )}
              </div>
              <h2
                style={{ color: 'var(--text-primary)' }}
                className="mt-2 font-display text-xl sm:text-2xl font-extrabold tracking-tight"
              >
                {card.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                playTapClick();
                onToggleSave(card);
              }}
              aria-label={isSaved ? 'Remove card from saved' : 'Save card for review'}
              aria-pressed={isSaved}
              style={
                isSaved
                  ? {
                      color: 'var(--accent)',
                      backgroundColor: 'var(--accent-soft)',
                    }
                  : { color: 'var(--text-muted)' }
              }
              className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center transition-colors shrink-0 cursor-pointer hover:opacity-80"
            >
              <Bookmark
                className={`w-5 h-5 ${isSaved ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>

          {/* Interactive Card Body */}
          <div className="mt-5">
            {/* 1. LISTEN & FEEL */}
            {card.kind === 'listen-feel' && (
              <div className="space-y-4">
                <div
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b"
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handlePlay(card.audioText, 0.75)}
                      style={
                        playingSpeed === 0.75
                          ? { backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }
                          : { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                      <span className="font-mono">0.75x</span>
                      <span>Slow</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePlay(card.audioText, 1.0)}
                      style={
                        playingSpeed === 1.0
                          ? { backgroundColor: 'var(--btn-dark-bg)', color: 'var(--btn-dark-text)' }
                          : {
                              backgroundColor: 'var(--bg-surface-2)',
                              color: 'var(--text-primary)',
                              borderColor: 'var(--border-subtle)',
                            }
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-sm font-semibold border cursor-pointer"
                    >
                      <span className="font-mono">1.0x</span>
                      <span>Normal</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowTranslations((v) => !v)}
                    style={{ color: 'var(--text-secondary)' }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold cursor-pointer hover:opacity-80"
                  >
                    {showTranslations ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    <span>{showTranslations ? 'Hide meanings' : 'Show meanings'}</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {card.lines.map((line, idx) => (
                    <div
                      key={`${card.id}-line-${idx}`}
                      className="dr-surface-2 rounded-2xl border p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          style={{ color: 'var(--text-muted)' }}
                          className="text-xs font-semibold"
                        >
                          {line.speaker}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handlePlay(line.de, 0.75)}
                          aria-label={`Play line by ${line.speaker}`}
                          style={{ color: 'var(--accent)' }}
                          className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                      <WordTokenText
                        text={line.de}
                        localGlossary={card.vocabulary}
                        className="text-base font-semibold"
                      />
                      {showTranslations && (
                        <div className="pt-1 text-xs space-y-0.5">
                          <p style={{ color: 'var(--hindi-text)' }} className="font-medium">
                            {line.hindi}
                          </p>
                          <p style={{ color: 'var(--text-muted)' }}>{line.en}</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <p style={{ color: 'var(--text-secondary)' }} className="text-xs leading-relaxed">
                  <strong style={{ color: 'var(--text-primary)' }}>Hindi Bridge: </strong>
                  {card.culturalTip}
                </p>
              </div>
            )}

            {/* 2. HINDI-GERMAN BRIDGE */}
            {card.kind === 'hindi-bridge' && (
              <div className="space-y-4">
                <div className="dr-hindi-box rounded-2xl border p-4 sm:p-5">
                  <div className="grid grid-cols-2 gap-3 sm:gap-5 items-center">
                    <div>
                      <p style={{ color: 'var(--hindi-text)' }} className="text-xs font-semibold">
                        German
                      </p>
                      <p
                        style={{ color: 'var(--text-primary)' }}
                        className="mt-1 font-display text-xl sm:text-2xl font-extrabold tracking-tight"
                      >
                        {card.germanTerm}
                      </p>
                      <p style={{ color: 'var(--text-secondary)' }} className="mt-1 text-xs sm:text-sm">
                        {card.englishMeaning}
                      </p>
                    </div>
                    <div
                      style={{ borderColor: 'var(--hindi-border)' }}
                      className="border-l pl-3 sm:pl-5"
                    >
                      <p style={{ color: 'var(--hindi-text)' }} className="text-xs font-semibold">
                        Hindi Bridge (सेतु)
                      </p>
                      <p
                        style={{ color: 'var(--hindi-text)' }}
                        className="mt-1 font-display text-xl sm:text-2xl font-bold"
                      >
                        {card.hindiAnchor}
                      </p>
                      <p style={{ color: 'var(--hindi-body)' }} className="mt-1 text-xs sm:text-sm">
                        {card.hinglishAnchor}
                      </p>
                    </div>
                  </div>
                </div>

                <p style={{ color: 'var(--text-secondary)' }} className="text-sm sm:text-[15px] leading-relaxed">
                  {card.bridgeExplanation}
                </p>

                <div className="dr-surface-2 rounded-2xl border p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: 'var(--text-muted)' }} className="text-xs font-medium">
                      Hear it in a real sentence
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handlePlay(card.exampleGerman, 0.75)}
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="font-mono">0.75x</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePlay(card.exampleGerman, 1.0)}
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg border text-xs font-semibold cursor-pointer"
                      >
                        <span className="font-mono">1.0x</span>
                      </button>
                    </div>
                  </div>
                  <WordTokenText
                    text={card.exampleGerman}
                    localGlossary={card.vocabulary}
                    className="text-base sm:text-lg font-bold"
                  />
                  <div className="text-xs space-y-0.5">
                    <p style={{ color: 'var(--hindi-text)' }} className="font-medium">
                      {card.exampleHindi}
                    </p>
                    <p style={{ color: 'var(--text-muted)' }}>{card.exampleEnglish}</p>
                  </div>
                </div>
              </div>
            )}

            {/* 3. 1-TAP SENTENCE LEGO */}
            {card.kind === 'sentence-lego' && (
              <div className="space-y-4">
                <div className="space-y-1">
                  <p style={{ color: 'var(--text-muted)' }} className="text-xs font-medium">
                    Tap the German tiles in order — zero typing
                  </p>
                  <p style={{ color: 'var(--text-primary)' }} className="text-lg font-bold">
                    {card.promptEnglish}
                  </p>
                  <p style={{ color: 'var(--hindi-text)' }} className="text-sm font-semibold">
                    {card.promptHindi}
                  </p>
                </div>

                <div
                  data-testid="lego-tray"
                  style={
                    legoStatus === 'correct'
                      ? { backgroundColor: 'var(--success-bg)', borderColor: 'var(--success-border)' }
                      : legoStatus === 'try-again'
                        ? { backgroundColor: 'var(--hindi-bg)', borderColor: 'var(--hindi-border)' }
                        : { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-subtle)' }
                  }
                  className="min-h-[82px] rounded-2xl border p-3.5 flex flex-wrap items-center gap-2 transition-colors"
                >
                  {pickedIndices.length === 0 ? (
                    <span style={{ color: 'var(--text-muted)' }} className="text-sm">
                      Tap tiles below to snap your German sentence together...
                    </span>
                  ) : (
                    pickedIndices.map((tileIdx, pos) => (
                      <motion.button
                        key={`picked-${tileIdx}-${pos}`}
                        initial={{ scale: 0.85, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        type="button"
                        onClick={() => handleRemovePicked(pos)}
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-ink)',
                        }}
                        className="px-3.5 py-2 min-h-[40px] rounded-xl text-sm font-semibold cursor-pointer shadow-xs"
                      >
                        {card.scrambledTiles[tileIdx]}
                      </motion.button>
                    ))
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {card.scrambledTiles.map((word, idx) => {
                    const isUsed = pickedIndices.includes(idx);
                    return (
                      <button
                        key={`tile-${word}-${idx}`}
                        type="button"
                        disabled={isUsed}
                        onClick={() => handlePickTile(idx)}
                        style={
                          isUsed
                            ? {
                                backgroundColor: 'var(--bg-subtle)',
                                borderColor: 'var(--border-subtle)',
                                color: 'transparent',
                              }
                            : {
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: 'var(--border-strong)',
                                color: 'var(--text-primary)',
                              }
                        }
                        className={`px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold border transition-all ${
                          isUsed
                            ? 'border-dashed select-none cursor-default'
                            : 'cursor-pointer hover:scale-[1.03] active:scale-[0.97]'
                        }`}
                      >
                        {word}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {legoStatus === 'correct' ? (
                    <div
                      style={{ color: 'var(--success-text)' }}
                      className="flex items-center gap-2 text-sm font-bold"
                    >
                      <Check className="w-4 h-4" aria-hidden="true" />
                      <span>Spot on! {card.grammarNudge}</span>
                    </div>
                  ) : legoStatus === 'try-again' ? (
                    <div style={{ color: 'var(--hindi-text)' }} className="text-sm font-medium">
                      Almost! Hint: {card.grammarNudge}
                    </div>
                  ) : (
                    <p style={{ color: 'var(--text-muted)' }} className="text-xs">
                      {card.grammarNudge}
                    </p>
                  )}

                  {pickedIndices.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPickedIndices([]);
                        setLegoStatus('idle');
                      }}
                      style={{ color: 'var(--text-secondary)' }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* 4. WORKPLACE & DAILY SURVIVAL */}
            {card.kind === 'workplace-survival' && (
              <div className="space-y-4">
                <p style={{ color: 'var(--text-secondary)' }} className="text-sm">
                  {card.situation}
                </p>

                <div
                  role="tablist"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                  className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl border"
                >
                  {(['Sie', 'du'] as const).map((reg) => {
                    const active = registerMode === reg;
                    return (
                      <button
                        key={reg}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          playTapClick();
                          setRegisterMode(reg);
                        }}
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--bg-surface)',
                                color: 'var(--text-primary)',
                              }
                            : { color: 'var(--text-secondary)' }
                        }
                        className="py-2.5 px-3 min-h-[42px] rounded-xl text-sm font-semibold transition-all cursor-pointer"
                      >
                        {reg === 'Sie' ? 'Sie (आप · Formal)' : 'du (तुम · Casual)'}
                      </button>
                    );
                  })}
                </div>

                {(() => {
                  const active = registerMode === 'Sie' ? card.formalSie : card.casualDu;
                  return (
                    <div className="dr-surface-2 rounded-2xl border p-5 space-y-3">
                      <WordTokenText
                        text={active.de}
                        localGlossary={card.vocabulary}
                        className="font-display text-xl sm:text-2xl font-bold"
                      />
                      <div className="space-y-1">
                        <p style={{ color: 'var(--hindi-text)' }} className="text-base font-semibold">
                          {active.hindi}
                        </p>
                        <p style={{ color: 'var(--text-secondary)' }} className="text-sm">
                          {active.en} · {active.hinglish}
                        </p>
                      </div>
                      <p
                        style={{
                          color: 'var(--text-muted)',
                          borderColor: 'var(--border-subtle)',
                        }}
                        className="text-xs pt-2 border-t"
                      >
                        {active.contextNote}
                      </p>

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handlePlay(active.de, 0.75)}
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl text-sm font-semibold cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                          <span className="font-mono">0.75x</span>
                          <span>Slow</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handlePlay(active.de, 1.0)}
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl border text-sm font-semibold cursor-pointer"
                        >
                          <span className="font-mono">1.0x</span>
                          <span>Normal</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* 5. AUDIO RECOGNITION */}
            {card.kind === 'ear-check' && (
              <div className="space-y-4">
                <div
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-border)',
                  }}
                  className="rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <p style={{ color: 'var(--accent)' }} className="text-xs font-bold">
                      {card.feedBucket === 'memory-unlock'
                        ? 'Rapid Memory Unlock Check'
                        : '3-Second Listening Check'}
                    </p>
                    <p style={{ color: 'var(--text-primary)' }} className="mt-1 text-sm font-medium">
                      Tap Play and pick the meaning you hear.
                    </p>
                    <p style={{ color: 'var(--text-secondary)' }} className="mt-0.5 text-xs">
                      Clue: {card.transcriptHint}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handlePlay(card.spokenGerman, 0.75)}
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--accent)',
                        borderColor: 'var(--accent-border)',
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] rounded-xl border text-sm font-semibold cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                      <span className="font-mono">0.75x</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handlePlay(card.spokenGerman, 1.0)}
                      style={{ backgroundColor: 'var(--accent)' }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl text-[color:var(--accent-ink)] text-sm font-semibold cursor-pointer"
                    >
                      <Volume2 className="w-4 h-4" aria-hidden="true" />
                      <span>Play</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {card.options.map((opt) => {
                    const isChosen = selectedEarOption === opt.id;
                    const showCorrect = isChosen && opt.isCorrect;
                    const showRetry = isChosen && !opt.isCorrect;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleEarSelect(opt.id, opt.isCorrect)}
                        style={
                          showCorrect
                            ? { backgroundColor: 'var(--success-bg)', borderColor: 'var(--success-border)' }
                            : showRetry
                              ? { backgroundColor: 'var(--hindi-bg)', borderColor: 'var(--hindi-border)' }
                              : { backgroundColor: 'var(--bg-surface-2)', borderColor: 'var(--border-subtle)' }
                        }
                        className="w-full text-left px-4 py-3.5 min-h-[54px] rounded-2xl border transition-all cursor-pointer hover:scale-[1.005]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span style={{ color: 'var(--text-primary)' }} className="text-sm font-semibold">
                            {opt.en}
                          </span>
                          {showCorrect && (
                            <span
                              style={{ color: 'var(--success-text)' }}
                              className="inline-flex items-center gap-1 text-xs font-bold shrink-0"
                            >
                              <Check className="w-4 h-4" aria-hidden="true" />
                              {card.feedBucket === 'memory-unlock' ? 'Fast-Tracked!' : 'Matched!'}
                            </span>
                          )}
                          {showRetry && (
                            <span style={{ color: 'var(--hindi-text)' }} className="text-xs font-semibold shrink-0">
                              Try 0.75x slow
                            </span>
                          )}
                        </div>
                        <p style={{ color: 'var(--text-muted)' }} className="mt-0.5 text-xs">
                          {opt.hindi}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setShowEarTranscript((v) => !v)}
                  style={{ color: 'var(--accent)' }}
                  className="text-xs font-semibold hover:underline cursor-pointer py-1"
                >
                  {showEarTranscript ? 'Hide German transcript' : 'Peek at German text'}
                </button>

                {showEarTranscript && (
                  <div className="dr-surface-2 rounded-xl border p-3.5 space-y-1">
                    <WordTokenText
                      text={card.spokenGerman}
                      localGlossary={card.vocabulary}
                      className="text-sm font-bold"
                    />
                    <p style={{ color: 'var(--hindi-text)' }} className="text-xs">
                      {card.hindiEcho}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Thumb-Zone SM-2 Action Bar */}
        <div
          style={{ borderColor: 'var(--border-subtle)' }}
          className="mt-5 pt-4 border-t flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                playSuccessChime(1);
                triggerXpPop('+20 XP');
                onReviewCard(card, 'mastered');
              }}
              data-testid="mark-mastered-btn"
              style={
                isMastered
                  ? {
                      backgroundColor: 'var(--success-bg)',
                      color: 'var(--success-text)',
                      borderColor: 'var(--success-border)',
                    }
                  : {
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-primary)',
                      borderColor: 'transparent',
                    }
              }
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border text-sm font-semibold transition-all cursor-pointer active:scale-[0.97]"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>{isMastered ? 'Mastered' : 'Got It'}</span>
            </button>

            {card.feedBucket === 'memory-unlock' && (
              <button
                type="button"
                onClick={() => {
                  playSuccessChime(3);
                  triggerXpPop('+25 XP ⚡');
                  onReviewCard(card, 'fast_tracked');
                  onNextCard();
                }}
                style={{
                  backgroundColor: 'var(--hindi-bg)',
                  color: 'var(--hindi-text)',
                  borderColor: 'var(--hindi-border)',
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl border text-xs sm:text-sm font-semibold transition-all cursor-pointer active:scale-[0.97]"
              >
                <Zap className="w-4 h-4" aria-hidden="true" />
                <span>{isFastTracked ? 'Fast-Tracked' : 'I Know This ⚡'}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              playTapClick();
              onNextCard();
            }}
            style={{
              backgroundColor: 'var(--btn-dark-bg)',
              color: 'var(--btn-dark-text)',
            }}
            className="px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
          >
            Next Reel →
          </button>
        </div>
      </motion.article>
    </AnimatePresence>
  );
}
