'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Check,
  Clock,
  Eye,
  Flame,
  Gamepad2,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  Zap,
} from 'lucide-react';
import { playGermanAudio } from '@/utils/audio';
import {
  playComboFanfare,
  playSoftNudge,
  playSuccessChime,
  playTapClick,
} from '@/utils/sounds';

interface ArticleCard {
  itemId: number;
  cefrLevel: string;
  article: 'der' | 'die' | 'das';
  noun: string;
  pluralForm: string;
  englishMeaning: string;
  hindiDevanagari: string;
  hindiBridgeNote: string;
  exampleDe: string;
  sourceLabel: string;
}

interface RevivalCard {
  itemId: number;
  cefrLevel: string;
  germanText: string;
  articleOrPos: string;
  pluralForm: string;
  englishMeaning: string;
  hindiDevanagari: string;
  hinglishAnchor: string;
  hindiBridgeNote: string;
  exampleDe: string;
  exampleEn: string;
  exampleHi: string;
  sourceLabel: string;
  status: string;
}

interface ArcadeViewProps {
  onGameEvent: (opts: { xpGained?: number; comboHit?: boolean; gameCompleted?: boolean }) => void;
  onRefreshStats: () => void;
}

export function ArcadeView({ onGameEvent, onRefreshStats }: ArcadeViewProps) {
  const [mode, setMode] = useState<'articles' | 'revival'>('articles');

  // Article Blitz state
  const [articleCards, setArticleCards] = useState<ArticleCard[]>([]);
  const [articleIdx, setArticleIdx] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [feedback, setFeedback] = useState<{
    correct: boolean;
    chosen: 'der' | 'die' | 'das';
    card: ArticleCard;
  } | null>(null);
  const [roundDone, setRoundDone] = useState(false);

  // Mid-A2 Revival Sprint state
  const [revivalCards, setRevivalCards] = useState<RevivalCard[]>([]);
  const [revivalIdx, setRevivalIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [revivalStats, setRevivalStats] = useState({
    fastTracked: 0,
    fuzzy: 0,
    forgot: 0,
  });

  const loadArticles = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/arcade?mode=articles&level=A1_A2&limit=35', {
        cache: 'no-store',
      });
      const data = await res.json();
      setArticleCards(data.cards || []);
      setArticleIdx(0);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadRevival = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/arcade?mode=revival&limit=25', {
        cache: 'no-store',
      });
      const data = await res.json();
      setRevivalCards(data.cards || []);
      setRevivalIdx(0);
      setRevealed(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (mode === 'articles') {
      void loadArticles();
    } else {
      void loadRevival();
    }
  }, [mode, loadArticles, loadRevival]);

  // Countdown timer for Article Blitz
  useEffect(() => {
    if (!isPlaying || roundDone) return;
    if (secondsLeft <= 0) {
      setIsPlaying(false);
      setRoundDone(true);
      playComboFanfare();
      onGameEvent({ gameCompleted: true });
      onRefreshStats();
      return;
    }
    const t = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [isPlaying, secondsLeft, roundDone, onGameEvent, onRefreshStats]);

  const startBlitz = () => {
    playTapClick();
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setAttempts(0);
    setCorrectCount(0);
    setSecondsLeft(60);
    setRoundDone(false);
    setFeedback(null);
    setArticleIdx(0);
    setIsPlaying(true);
  };

  const currentArticle = articleCards[articleIdx % Math.max(1, articleCards.length)];

  const handlePickArticle = useCallback(
    (chosen: 'der' | 'die' | 'das') => {
      if (!currentArticle || roundDone) return;
      if (!isPlaying) setIsPlaying(true);

      const isRight = chosen === currentArticle.article;
      setAttempts((a) => a + 1);
      setFeedback({ correct: isRight, chosen, card: currentArticle });

      if (isRight) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setBestStreak((b) => Math.max(b, nextStreak));
        const mult = nextStreak >= 5 ? 3 : nextStreak >= 3 ? 2 : 1;
        setScore((s) => s + 15 * mult);
        setCorrectCount((c) => c + 1);
        if (nextStreak === 5 || nextStreak === 10) playComboFanfare();
        else playSuccessChime(nextStreak);
        onGameEvent({ xpGained: 15, comboHit: true });

        void fetch('/api/memory/review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId: currentArticle.itemId, action: 'mastered', durationSec: 8 }),
        });
      } else {
        setStreak(0);
        playSoftNudge();
        onGameEvent({ comboHit: false });

        void fetch('/api/memory/review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId: currentArticle.itemId, action: 'again', durationSec: 8 }),
        });
      }

      setTimeout(() => {
        setArticleIdx((idx) => (idx + 1) % Math.max(1, articleCards.length));
      }, isRight ? 420 : 1200);
    },
    [currentArticle, roundDone, isPlaying, streak, articleCards.length, onGameEvent]
  );

  // Keyboard shortcuts 1 / 2 / 3 for Article Blitz!
  useEffect(() => {
    if (mode !== 'articles' || roundDone) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1') handlePickArticle('der');
      else if (e.key === '2') handlePickArticle('die');
      else if (e.key === '3') handlePickArticle('das');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, roundDone, handlePickArticle]);

  const currentRevival = revivalCards[revivalIdx];

  const handleRevivalChoice = async (
    choice: 'fast_tracked' | 'learning' | 'again'
  ) => {
    if (!currentRevival) return;
    if (choice === 'fast_tracked') {
      playSuccessChime(3);
      setRevivalStats((s) => ({ ...s, fastTracked: s.fastTracked + 1 }));
      onGameEvent({ xpGained: 25, comboHit: true });
    } else if (choice === 'learning') {
      playTapClick();
      setRevivalStats((s) => ({ ...s, fuzzy: s.fuzzy + 1 }));
      onGameEvent({ xpGained: 10 });
    } else {
      playSoftNudge();
      setRevivalStats((s) => ({ ...s, forgot: s.forgot + 1 }));
    }

    void fetch('/api/memory/review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId: currentRevival.itemId, action: choice, durationSec: 10 }),
    });

    setRevealed(false);
    if (revivalIdx + 1 >= revivalCards.length) {
      playComboFanfare();
      onGameEvent({ gameCompleted: true });
      onRefreshStats();
      void loadRevival();
    } else {
      setRevivalIdx((i) => i + 1);
    }
  };

  return (
    <section
      aria-label="German Arcade and Memory Revival"
      className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 pb-24 md:py-7 space-y-6"
    >
      {/* Header + Mode Switcher */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p style={{ color: 'var(--accent)' }} className="text-xs font-bold uppercase tracking-wider">
            High-Dopamine German Play Studio
          </p>
          <h1
            style={{ color: 'var(--text-primary)' }}
            className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight"
          >
            Make Old German Click Again — Fast
          </h1>
        </div>

        <div
          role="tablist"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
          className="inline-flex p-1 rounded-2xl border gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'articles'}
            data-testid="arcade-tab-articles"
            onClick={() => setMode('articles')}
            style={
              mode === 'articles'
                ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }
                : { color: 'var(--text-secondary)' }
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-all"
          >
            <Gamepad2 className="w-4 h-4" aria-hidden="true" />
            <span>60s der/die/das Blitz</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'revival'}
            data-testid="arcade-tab-revival"
            onClick={() => setMode('revival')}
            style={
              mode === 'revival'
                ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }
                : { color: 'var(--text-secondary)' }
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer transition-all"
          >
            <Zap className="w-4 h-4" aria-hidden="true" />
            <span>Mid-A2 Memory Revival</span>
          </button>
        </div>
      </div>

      {/* ================= MODE A: 60-SEC ARTICLE BLITZ ================= */}
      {mode === 'articles' && (
        <div className="space-y-5">
          {/* Live HUD Bar */}
          <div className="grid grid-cols-3 gap-3">
            <div className="dr-surface rounded-2xl border p-4 flex items-center justify-between">
              <div>
                <p style={{ color: 'var(--text-muted)' }} className="text-[11px] font-semibold">
                  Time Left
                </p>
                <p
                  style={{
                    color: secondsLeft <= 10 ? 'var(--die-fg)' : 'var(--text-primary)',
                  }}
                  className="font-mono tabular-nums text-2xl font-extrabold"
                >
                  {secondsLeft}s
                </p>
              </div>
              <Clock className="w-5 h-5" style={{ color: 'var(--accent)' }} aria-hidden="true" />
            </div>

            <div className="dr-surface rounded-2xl border p-4 flex items-center justify-between">
              <div>
                <p style={{ color: 'var(--text-muted)' }} className="text-[11px] font-semibold">
                  Combo Streak
                </p>
                <p
                  style={{ color: 'var(--hindi-text)' }}
                  className="font-mono tabular-nums text-2xl font-extrabold"
                >
                  {streak}x
                </p>
              </div>
              <Flame className="w-5 h-5" style={{ color: 'var(--hindi-text)' }} aria-hidden="true" />
            </div>

            <div className="dr-surface rounded-2xl border p-4 flex items-center justify-between">
              <div>
                <p style={{ color: 'var(--text-muted)' }} className="text-[11px] font-semibold">
                  Arcade Score
                </p>
                <p
                  style={{ color: 'var(--accent)' }}
                  className="font-mono tabular-nums text-2xl font-extrabold"
                >
                  {score}
                </p>
              </div>
              <Trophy className="w-5 h-5" style={{ color: 'var(--success-text)' }} aria-hidden="true" />
            </div>
          </div>

          {isLoading ? (
            <div className="dr-surface rounded-3xl border p-12 text-center">
              <Loader2 className="w-6 h-6 animate-spin mx-auto" style={{ color: 'var(--accent)' }} />
              <p style={{ color: 'var(--text-secondary)' }} className="mt-3 text-sm">
                Loading Goethe A1/A2 nouns from Postgres...
              </p>
            </div>
          ) : roundDone ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="dr-surface rounded-3xl border p-8 text-center space-y-5"
            >
              <div
                style={{
                  backgroundColor: 'var(--success-bg)',
                  color: 'var(--success-text)',
                }}
                className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center"
              >
                <Trophy className="w-7 h-7" />
              </div>
              <div>
                <h2 style={{ color: 'var(--text-primary)' }} className="font-display text-2xl font-extrabold">
                  60-Second Blitz Complete!
                </h2>
                <p style={{ color: 'var(--text-secondary)' }} className="mt-1 text-sm">
                  Every right answer just strengthened your Postgres SM-2 memory!
                </p>
              </div>
              <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
                <div className="dr-surface-2 rounded-2xl border p-3">
                  <p style={{ color: 'var(--accent)' }} className="font-mono text-2xl font-extrabold">
                    {score}
                  </p>
                  <p style={{ color: 'var(--text-muted)' }} className="text-xs">Points</p>
                </div>
                <div className="dr-surface-2 rounded-2xl border p-3">
                  <p style={{ color: 'var(--success-text)' }} className="font-mono text-2xl font-extrabold">
                    {attempts > 0 ? Math.round((correctCount / attempts) * 100) : 0}%
                  </p>
                  <p style={{ color: 'var(--text-muted)' }} className="text-xs">Accuracy</p>
                </div>
                <div className="dr-surface-2 rounded-2xl border p-3">
                  <p style={{ color: 'var(--hindi-text)' }} className="font-mono text-2xl font-extrabold">
                    {bestStreak}x
                  </p>
                  <p style={{ color: 'var(--text-muted)' }} className="text-xs">Best Combo</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  void loadArticles();
                  startBlitz();
                }}
                style={{ backgroundColor: 'var(--accent)' }}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-[color:var(--accent-ink)] text-sm font-bold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Another 60s Round</span>
              </button>
            </motion.div>
          ) : currentArticle ? (
            <div className="dr-surface rounded-3xl border p-6 sm:p-10 text-center space-y-6">
              <div className="flex items-center justify-center gap-2 text-xs">
                <span
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                  className="px-2.5 py-0.5 rounded-full font-mono font-bold"
                >
                  {currentArticle.cefrLevel}
                </span>
                <span style={{ color: 'var(--text-muted)' }}>{currentArticle.sourceLabel}</span>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={currentArticle.itemId}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.16 }}
                  className="space-y-2"
                >
                  <div className="flex items-center justify-center gap-3">
                    <h2
                      style={{ color: 'var(--text-primary)' }}
                      className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight"
                    >
                      ___ {currentArticle.noun}
                    </h2>
                    <button
                      type="button"
                      onClick={() => void playGermanAudio(`${currentArticle.article} ${currentArticle.noun}`, 0.75)}
                      aria-label={`Pronounce ${currentArticle.noun}`}
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      className="w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-5 h-5" />
                    </button>
                  </div>
                  <p style={{ color: 'var(--hindi-text)' }} className="text-base font-semibold">
                    {currentArticle.hindiDevanagari}
                  </p>
                  <p style={{ color: 'var(--text-secondary)' }} className="text-sm">
                    {currentArticle.englishMeaning}
                  </p>
                </motion.div>
              </AnimatePresence>

              {/* Big Color-Coded der / die / das Buttons */}
              <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto pt-2">
                {(['der', 'die', 'das'] as const).map((art, idx) => (
                  <button
                    key={art}
                    type="button"
                    data-testid={`blitz-btn-${art}`}
                    onClick={() => handlePickArticle(art)}
                    className={`py-4 sm:py-5 rounded-2xl border-2 font-display text-xl sm:text-2xl font-extrabold transition-all hover:scale-[1.03] active:scale-[0.96] cursor-pointer gender-${art}`}
                  >
                    <span>{art}</span>
                    <span className="block text-[10px] font-mono opacity-75 mt-0.5">
                      {art === 'der' ? 'Masc · Key 1' : art === 'die' ? 'Fem · Key 2' : 'Neut · Key 3'}
                    </span>
                  </button>
                ))}
              </div>

              {/* Instant Hindi Gender-Rule Feedback */}
              {feedback && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`max-w-lg mx-auto rounded-2xl border px-4 py-3 text-xs sm:text-sm ${
                    feedback.correct ? 'dr-success-box' : 'dr-hindi-box'
                  }`}
                >
                  {feedback.correct ? (
                    <p style={{ color: 'var(--success-text)' }} className="font-bold">
                      ✓ Yes! {feedback.card.article} {feedback.card.noun} — {feedback.card.hindiBridgeNote}
                    </p>
                  ) : (
                    <p style={{ color: 'var(--hindi-text)' }} className="font-bold">
                      It&rsquo;s{' '}
                      <span className="underline">
                        {feedback.card.article} {feedback.card.noun}
                      </span>
                      ! {feedback.card.hindiBridgeNote}
                    </p>
                  )}
                </motion.div>
              )}

              {!isPlaying && (
                <p style={{ color: 'var(--text-muted)' }} className="text-xs">
                  Tap <strong>der</strong>, <strong>die</strong>, or <strong>das</strong> (or press keys 1 / 2 / 3) to start your 60-second sprint!
                </p>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* ================= MODE B: MID-A2 MEMORY REVIVAL SPRINT ================= */}
      {mode === 'revival' && (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="dr-success-box rounded-2xl border p-3.5">
              <p style={{ color: 'var(--success-text)' }} className="font-mono text-2xl font-extrabold">
                {revivalStats.fastTracked}
              </p>
              <p style={{ color: 'var(--success-text)' }} className="text-xs font-semibold">
                Fast-Tracked ⚡
              </p>
            </div>
            <div className="dr-hindi-box rounded-2xl border p-3.5">
              <p style={{ color: 'var(--hindi-text)' }} className="font-mono text-2xl font-extrabold">
                {revivalStats.fuzzy}
              </p>
              <p style={{ color: 'var(--hindi-text)' }} className="text-xs font-semibold">
                Warming Up 🤔
              </p>
            </div>
            <div className="dr-surface rounded-2xl border p-3.5">
              <p style={{ color: 'var(--accent)' }} className="font-mono text-2xl font-extrabold">
                {revivalStats.forgot}
              </p>
              <p style={{ color: 'var(--text-muted)' }} className="text-xs font-semibold">
                Queued to Rebuild
              </p>
            </div>
          </div>

          {isLoading || !currentRevival ? (
            <div className="dr-surface rounded-3xl border p-12 text-center">
              <Loader2 className="w-6 h-6 animate-spin mx-auto" style={{ color: 'var(--accent)' }} />
              <p style={{ color: 'var(--text-secondary)' }} className="mt-3 text-sm">
                Pulling A1.1 → A2.1 revival cards from Postgres...
              </p>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={currentRevival.itemId}
                initial={{ opacity: 0, x: 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.18 }}
                className="dr-surface rounded-3xl border p-6 sm:p-9 space-y-6"
              >
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                      className="px-2.5 py-0.5 rounded-full font-mono font-bold"
                    >
                      {currentRevival.cefrLevel}
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {currentRevival.sourceLabel}
                    </span>
                  </div>
                  <span style={{ color: 'var(--text-muted)' }} className="font-mono">
                    Card {revivalIdx + 1} / {revivalCards.length}
                  </span>
                </div>

                <div className="text-center space-y-3 py-3">
                  <div className="flex items-center justify-center gap-3">
                    <h2
                      style={{ color: 'var(--text-primary)' }}
                      className="font-display text-3xl sm:text-4xl font-extrabold"
                    >
                      {currentRevival.germanText}
                    </h2>
                    <button
                      type="button"
                      onClick={() => void playGermanAudio(currentRevival.exampleDe || currentRevival.germanText, 0.75)}
                      aria-label="Hear German pronunciation"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      className="w-11 h-11 rounded-2xl flex items-center justify-center cursor-pointer"
                    >
                      <Volume2 className="w-5 h-5" />
                    </button>
                  </div>
                  {currentRevival.pluralForm && (
                    <p style={{ color: 'var(--text-muted)' }} className="font-mono text-xs">
                      Plural: {currentRevival.pluralForm}
                    </p>
                  )}

                  {!revealed ? (
                    <button
                      type="button"
                      onClick={() => {
                        playTapClick();
                        setRevealed(true);
                      }}
                      style={{
                        backgroundColor: 'var(--bg-surface-2)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border text-sm font-semibold cursor-pointer mt-2"
                    >
                      <Eye className="w-4 h-4" />
                      <span>Tap to reveal Hindi &amp; English meaning</span>
                    </button>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="dr-hindi-box rounded-2xl border p-4 max-w-xl mx-auto text-left space-y-1.5"
                    >
                      <p style={{ color: 'var(--hindi-text)' }} className="text-lg font-bold">
                        {currentRevival.hindiDevanagari}
                      </p>
                      <p style={{ color: 'var(--text-primary)' }} className="text-sm font-semibold">
                        {currentRevival.englishMeaning}
                      </p>
                      <p style={{ color: 'var(--hindi-body)' }} className="text-xs leading-relaxed">
                        {currentRevival.hindiBridgeNote}
                      </p>
                      {currentRevival.exampleDe && (
                        <p
                          style={{
                            color: 'var(--text-secondary)',
                            borderColor: 'var(--hindi-border)',
                          }}
                          className="text-xs pt-2 border-t font-medium"
                        >
                          &ldquo;{currentRevival.exampleDe}&rdquo;
                        </p>
                      )}
                    </motion.div>
                  )}
                </div>

                {/* 3 Honest Mid-A2 Triage Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                  <button
                    type="button"
                    data-testid="revival-forgot-btn"
                    onClick={() => void handleRevivalChoice('again')}
                    style={{
                      backgroundColor: 'var(--bg-surface-2)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                    className="py-3.5 px-4 rounded-2xl border text-sm font-bold hover:opacity-90 cursor-pointer"
                  >
                    😅 Forgot — Rebuild It
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRevivalChoice('learning')}
                    className="dr-hindi-box py-3.5 px-4 rounded-2xl border text-sm font-bold hover:opacity-90 cursor-pointer"
                    style={{ color: 'var(--hindi-text)' }}
                  >
                    🤔 Vaguely Remember
                  </button>
                  <button
                    type="button"
                    data-testid="revival-fasttrack-btn"
                    onClick={() => void handleRevivalChoice('fast_tracked')}
                    className="dr-success-box py-3.5 px-4 rounded-2xl border text-sm font-bold hover:opacity-90 cursor-pointer inline-flex items-center justify-center gap-1.5"
                    style={{ color: 'var(--success-text)' }}
                  >
                    <Check className="w-4 h-4" />
                    <span>⚡ Still Know It!</span>
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      )}
    </section>
  );
}
