'use client';

import { useEffect, useState } from 'react';
import { Check, Sparkles, Volume2, X } from 'lucide-react';
import type { TopicNode } from '@/types';
import { evaluateMemoryCheck } from '@/utils/engine';
import { playGermanAudio } from '@/utils/audio';

interface MemoryCheckModalProps {
  topic: TopicNode | null;
  onClose: () => void;
  onComplete: (topic: TopicNode, action: 'fast-track' | 'teach-from-scratch') => void;
}

export function MemoryCheckModal({
  topic,
  onClose,
  onComplete,
}: MemoryCheckModalProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);

  useEffect(() => {
    setStepIndex(0);
    setAnswers([]);
  }, [topic?.id]);

  if (!topic) return null;

  const questions = topic.memoryCheck;
  const isFinished = answers.length >= questions.length && questions.length > 0;
  const result = isFinished ? evaluateMemoryCheck(answers) : null;
  const currentQuestion = !isFinished ? questions[stepIndex] : null;

  const handleAnswer = (isCorrect: boolean) => {
    const nextAnswers = [...answers, isCorrect];
    setAnswers(nextAnswers);
    if (stepIndex + 1 < questions.length) {
      setStepIndex(stepIndex + 1);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="memory-check-title"
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-[#E5E3DC] p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-[#71717A]">
              <span className="font-mono font-semibold text-[#1D4ED8]">
                {topic.level}
              </span>{' '}
              · Quick Memory Check · {topic.hindiSubtitle}
            </p>
            <h2
              id="memory-check-title"
              className="mt-1 font-display text-xl font-bold text-[#18181B]"
            >
              {topic.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick Memory Check"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[#71717A] hover:bg-[#F4F4F5] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {!isFinished && currentQuestion && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {questions.map((q, idx) => (
                <div
                  key={q.id}
                  className={`h-1.5 rounded-full transition-colors ${
                    idx < stepIndex
                      ? 'bg-[#1D4ED8]'
                      : idx === stepIndex
                        ? 'bg-[#18181B]'
                        : 'bg-[#E5E3DC]'
                  }`}
                />
              ))}
            </div>

            <div className="rounded-2xl bg-[#FAF9F6] border border-[#ECEAE4] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-[#71717A]">
                  Check {stepIndex + 1} of {questions.length}
                </span>
                <button
                  type="button"
                  onClick={() => void playGermanAudio(currentQuestion.promptAudio, 0.75)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-xl bg-[#EFF6FF] text-[#1D4ED8] text-xs font-semibold hover:bg-[#DBEAFE] cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                  <span>Hear German</span>
                </button>
              </div>
              <p className="text-base font-bold text-[#18181B]">
                {currentQuestion.visualPrompt}
              </p>
              <p className="text-xs font-medium text-[#C2410C]">
                Hindi clue: {currentQuestion.hindiClue}
              </p>
            </div>

            <div className="space-y-2.5">
              {currentQuestion.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleAnswer(opt.isCorrect)}
                  className="w-full text-left px-4 py-3.5 min-h-[48px] rounded-2xl bg-white border border-[#E4E2DC] text-sm font-semibold text-[#18181B] hover:border-[#1D4ED8] hover:bg-[#EFF6FF]/40 transition-colors cursor-pointer"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {isFinished && result && (
          <div className="space-y-5">
            {result.passed ? (
              <div className="rounded-2xl bg-[#F0FDF4] border border-[#86EFAC] p-5 space-y-2">
                <div className="flex items-center gap-2 text-[#15803D] font-bold text-base">
                  <Check className="w-5 h-5" aria-hidden="true" />
                  <span>
                    {result.score}/{result.total} Correct — Unit Fast-Tracked in Postgres!
                  </span>
                </div>
                <p className="text-sm text-[#166534]">
                  Your muscle memory still holds &ldquo;{topic.title}&rdquo;. All items in this unit are marked <code className="font-mono">fast_tracked</code> (21-day SM-2 interval) and the next unit is unlocked.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] p-4 space-y-1.5">
                  <p className="text-sm font-bold text-[#9A3412]">
                    {result.score}/{result.total} — Let&rsquo;s rebuild this gently from scratch
                  </p>
                  <p className="text-xs text-[#7C2D12]">
                    Zero dry grammar tables. Start by hearing these real-life examples, then practice this unit in your Feed.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[#71717A]">
                    Real Examples First
                  </p>
                  {topic.starterExamples.map((ex, i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-[#FAF9F6] border border-[#ECEAE4] p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold text-[#18181B]">{ex.de}</p>
                        <p className="text-xs font-medium text-[#C2410C]">{ex.hindi}</p>
                        <p className="text-xs text-[#71717A]">{ex.en}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void playGermanAudio(ex.de, 0.75)}
                        aria-label={`Play example ${ex.de}`}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-[#1D4ED8] hover:bg-[#1D4ED8]/10 shrink-0 cursor-pointer"
                      >
                        <Volume2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => onComplete(topic, result.action)}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold hover:bg-[#1E40AF] cursor-pointer"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>
                {result.passed
                  ? 'Fast-Track & Unlock Next Unit'
                  : 'Rebuild This Unit in Feed'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
