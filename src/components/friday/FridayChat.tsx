'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ChevronLeft, Mic, RotateCcw, SendHorizontal } from 'lucide-react';
import { FridayOrb } from '@/components/ui/FridayOrb';
import { PressButton } from '@/components/ui/PressButton';
import { QUICK_CHIPS, type CardSummary, type ChatTurn, type FridayReply, type QuickChip, type Scene } from '@/lib/friday/types';
import { listenOnce, micAvailable, speakBrowser } from '@/utils/speech';
import { CorrectedText, DevBubble, FixCard, FridayLines, Typing } from './ChatBits';

type Tab = 'ask' | 'explain' | 'roleplay' | 'write';

const TABS: { id: Tab; label: string }[] = [
  { id: 'ask', label: 'Ask' },
  { id: 'explain', label: 'Explain this card' },
  { id: 'roleplay', label: 'Roleplay' },
  { id: 'write', label: 'Write' },
];

const API_MODE: Record<Tab, string> = { ask: 'chat', explain: 'explain', roleplay: 'roleplay', write: 'write-check' };

interface Message {
  id: string;
  role: 'dev' | 'friday';
  text: string;
  reply?: FridayReply;
  /** Write mode: the text that was checked. */
  original?: string;
}

/** Conversations live in this browser only (key = tab, or tab + card / scene). */
type Threads = Record<string, Message[]>;

const THREADS_KEY = 'friday-chat-v1';
/** Things Dev said that Friday has not yet looked at for her memory. */
const MEMORY_KEY = 'friday-memory-queue';
const MAX_KEPT = 30;
const MEMORY_BATCH = 6;

function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) || 'null') as T) ?? fallback;
  } catch {
    return fallback;
  }
}

/** Sends the queued messages for memory extraction (also works while leaving the page). */
function flushMemory() {
  const queue = readJson<string[]>(MEMORY_KEY, []);
  if (queue.length === 0) return;
  localStorage.removeItem(MEMORY_KEY);
  void fetch('/api/friday/memory', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages: queue }),
    keepalive: true,
  }).catch(() => {});
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const asHistory = (m: Message[]): ChatTurn[] => m.filter((x) => x.text).map((x) => ({ role: x.role, text: x.text }));

export function FridayChat() {
  const params = useSearchParams();
  const fromMission = params.get('mission');
  const fromStep = params.get('step');
  // "Why?" on a grammar answer. `back` is where it was asked (the mission, or a practice topic).
  const fromAnswer = params.get('answer');
  const back = params.get('back');
  const backHref = back?.startsWith('/practice') ? back : fromMission || back === '/mission' ? '/mission' : '/';

  const [tab, setTab] = useState<Tab>(params.get('mode') === 'explain' ? 'explain' : 'ask');
  const [info, setInfo] = useState<{ level: string; scenes: Scene[]; card: CardSummary | null; hasKey: boolean } | null>(null);
  const [threads, setThreads] = useState<Threads | null>(null);
  const [sceneId, setSceneId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [mustType, setMustType] = useState<string | null>(null);
  const [mic, setMic] = useState(false);
  const [listening, setListening] = useState(false);
  const stopMic = useRef<(() => void) | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const explained = useRef(new Set<string>());

  const scene = info?.scenes.find((s) => s.id === sceneId) ?? null;
  const threadKey =
    tab === 'explain'
      ? `explain:${info?.card ? (info.card.answerId ? `a${info.card.answerId}` : `${info.card.missionId}:${info.card.stepIndex}`) : 'none'}`
      : tab === 'roleplay'
        ? `roleplay:${sceneId}`
        : tab;
  const messages = threads?.[threadKey] ?? [];

  useEffect(() => {
    setThreads(readJson<Threads>(THREADS_KEY, {}));
    setMic(micAvailable());
    const q = new URLSearchParams();
    if (fromMission) q.set('mission', fromMission);
    if (fromStep) q.set('step', fromStep);
    if (fromAnswer) q.set('answer', fromAnswer);
    fetch(`/api/friday?${q}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => (d.error ? setNote(d.error) : setInfo(d)))
      .catch(() => setNote('Friday is not reachable right now.'));
  }, [fromMission, fromStep, fromAnswer]);

  // After a chat: leaving the screen or the app hands her the new messages.
  useEffect(() => {
    flushMemory();
    window.addEventListener('pagehide', flushMemory);
    return () => {
      window.removeEventListener('pagehide', flushMemory);
      flushMemory();
      stopMic.current?.();
    };
  }, []);

  useEffect(() => {
    if (!threads) return;
    // Only the latest conversations are kept, so the browser storage stays small.
    const kept = Object.fromEntries(Object.entries(threads).slice(-12));
    localStorage.setItem(THREADS_KEY, JSON.stringify(kept));
  }, [threads]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length, busy, tab, sceneId]);

  const add = useCallback((key: string, ...m: Message[]) => {
    setThreads((t) => ({ ...(t ?? {}), [key]: [...(t?.[key] ?? []), ...m].slice(-MAX_KEPT) }));
  }, []);

  const send = useCallback(
    async (opts: { message?: string; chip?: QuickChip; label?: string; silent?: boolean }) => {
      if (busy) return;
      const key = threadKey;
      const history = asHistory(messages);
      if (!opts.silent) add(key, { id: uid(), role: 'dev', text: opts.label ?? opts.message ?? '' });
      setBusy(true);
      setNote(null);
      try {
        const res = await fetch('/api/friday', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: API_MODE[tab],
            message: opts.message,
            chip: opts.chip,
            history,
            sceneId,
            missionId: info?.card?.answerId ? undefined : info?.card?.missionId,
            stepIndex: info?.card?.answerId ? undefined : info?.card?.stepIndex,
            answerId: info?.card?.answerId,
          }),
        });
        const reply = (await res.json()) as FridayReply & { error?: string };
        if (!res.ok) throw new Error(reply.error || 'Friday did not answer.');
        add(key, {
          id: uid(),
          role: 'friday',
          text: [reply.corrected, ...reply.lines.map((l) => l.text)].filter(Boolean).join(' '),
          reply,
          original: tab === 'write' ? opts.message : undefined,
        });
        setMustType(reply.fixes?.find((f) => f.typeThis)?.typeThis ?? null);
        if (reply.ai && opts.message && (tab === 'ask' || tab === 'explain')) {
          const queue = [...readJson<string[]>(MEMORY_KEY, []), opts.message].slice(-12);
          localStorage.setItem(MEMORY_KEY, JSON.stringify(queue));
          if (queue.length >= MEMORY_BATCH) flushMemory();
        }
        if (tab === 'write' && !reply.ai) setDraft(opts.message ?? ''); // keep his text for another try
      } catch (e) {
        setNote(e instanceof Error ? e.message : 'Friday did not answer.');
        if (opts.message) setDraft(opts.message);
      } finally {
        setBusy(false);
      }
    },
    [add, busy, info, messages, sceneId, tab, threadKey]
  );

  // Opened from a mission card: she starts explaining it right away.
  useEffect(() => {
    if (tab !== 'explain' || !threads || !info?.card || !(fromMission || fromAnswer)) return;
    if (messages.length > 0 || explained.current.has(threadKey)) return;
    explained.current.add(threadKey);
    void send({ silent: true });
  }, [tab, threads, info, fromMission, fromAnswer, messages.length, threadKey, send]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft('');
    void send({ message: text });
  };

  const chip = (id: QuickChip, label: string) => {
    if (id === 'slower') {
      const last = [...messages].reverse().flatMap((m) => m.reply?.lines.filter((l) => l.lang === 'de') ?? [])[0];
      const german = last?.text ?? (tab === 'roleplay' ? scene?.opening.de : undefined);
      if (german) speakBrowser(german, 0.6);
      else setNote('Nothing German to repeat yet.');
      return;
    }
    void send({ chip: id, label });
  };

  const toggleMic = () => {
    if (listening) {
      stopMic.current?.();
      return;
    }
    setListening(true);
    stopMic.current = listenOnce(
      tab === 'roleplay' || tab === 'write' ? 'de-DE' : 'en-US',
      (text) => setDraft((d) => `${d} ${text}`.trim()),
      (failed) => {
        setListening(false);
        if (failed) setNote('The microphone did not work. Check the browser permission, or type instead.');
      }
    );
  };

  const clearThread = () => {
    setThreads((t) => {
      const next = { ...(t ?? {}) };
      delete next[threadKey];
      return next;
    });
    explained.current.delete(threadKey);
    setMustType(null);
    if (tab === 'roleplay') setSceneId(null);
  };

  const subtitle =
    tab === 'roleplay'
      ? scene
        ? `Roleplay · ${scene.title} · ${info?.level ?? ''}`
        : 'Roleplay · pick a scene'
      : tab === 'explain'
        ? `Explain${info?.card ? ` · ${info.card.title}` : ''}`
        : tab === 'write'
          ? `Writing check · ${info?.level ?? ''}`
          : 'Your German teacher';

  const last = messages[messages.length - 1];
  const picking = tab === 'roleplay' && !scene;
  const locked = Boolean(mustType) && tab === 'roleplay';

  return (
    <div className="flex dr-screen-fixed flex-col">
      <header className="flex items-center gap-3 border-b border-[color:var(--line)] px-3 pt-4 pb-3">
        <Link
          href={backHref}
          aria-label={backHref === '/mission' ? 'Back to the mission' : backHref === '/' ? 'Back to Today' : 'Back to the practice'}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-ink-3 hover:text-ink"
        >
          <ChevronLeft className="h-6 w-6" aria-hidden="true" />
        </Link>
        <FridayOrb size="sm" />
        <div className="min-w-0 flex-1">
          <h1 className="text-[18px] font-bold leading-tight text-ink">Friday</h1>
          <p className="truncate text-[12px] font-semibold text-ink-3">{subtitle}</p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={clearThread}
            aria-label={tab === 'roleplay' ? 'End this scene and pick another' : 'Start a new conversation'}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[14px] bg-surface text-ink-3 hover:text-ink"
          >
            <RotateCcw className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </header>

      <div role="tablist" aria-label="What do you want to do?" className="no-scrollbar flex shrink-0 gap-2 overflow-x-auto px-4 py-3">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => {
              setTab(t.id);
              setNote(null);
              setMustType(null);
            }}
            className={`min-h-[44px] shrink-0 cursor-pointer rounded-full px-4 text-[14px] font-extrabold ${
              tab === t.id ? 'bg-primary text-on-primary' : 'border border-[color:var(--line)] bg-surface text-ink-2'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4" aria-live="polite">
        {info && !info.hasKey && (
          <p className="rounded-[14px] bg-inner p-3 text-[13px] font-bold text-streak">Offline mode: there is no Gemini key.</p>
        )}

        {picking && (
          <ul className="flex flex-col gap-2.5">
            {info?.scenes.map((s) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => setSceneId(s.id)}
                  className="flex min-h-[60px] w-full cursor-pointer flex-col items-start justify-center rounded-[18px] border border-[color:var(--line)] bg-surface px-4 py-3 text-left shadow-[0_4px_0_var(--shadow-deep)] active:translate-y-[3px]"
                >
                  <span className="text-[16px] font-extrabold text-ink">{s.title}</span>
                  <span className="text-[13px] font-semibold text-ink-3">{s.setting}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {scene && tab === 'roleplay' && (
          <>
            <p className="self-center rounded-full bg-inner px-3 py-1.5 text-center text-[12px] font-bold text-ink-3">{scene.setting}</p>
            <FridayLines lines={[{ lang: 'de', text: scene.opening.de }, { lang: 'en', text: scene.opening.en }]} />
          </>
        )}

        {tab === 'ask' && messages.length === 0 && (
          <FridayLines lines={[{ lang: 'en', text: 'Ask me anything about German. A word, a rule, why your landlord writes like that.' }]} />
        )}
        {tab === 'explain' && messages.length === 0 && !busy && info && (
          <div className="flex flex-col gap-3">
            <FridayLines
              lines={[
                {
                  lang: 'en',
                  text: info.card ? `Current card: ${info.card.title}. Want me to explain it?` : 'No mission card open. Start your mission, or ask me about any word below.',
                },
              ]}
            />
            {info.card && (
              <PressButton onClick={() => void send({ label: `Explain: ${info.card!.title}` })}>Explain it</PressButton>
            )}
          </div>
        )}
        {tab === 'write' && messages.length === 0 && (
          <FridayLines lines={[{ lang: 'en', text: 'Write a few German sentences: your day, a message to the Verwaltung, anything. I will fix them.' }]} />
        )}

        {!picking &&
          messages.map((m) =>
            m.role === 'dev' ? (
              <DevBubble key={m.id} text={m.text} />
            ) : (
              <div key={m.id} className="flex flex-col gap-3">
                {m.reply?.notice && <FridayLines lines={[{ lang: 'en', text: m.reply.notice }]} />}
                {m.reply?.corrected && m.original && <CorrectedText before={m.original} after={m.reply.corrected} />}
                {/* Roleplay: the fixes to his message come before her next line. */}
                {m.reply?.fixes && <FixCard fixes={m.reply.fixes} onTyped={() => setMustType(null)} />}
                {m.reply && m.reply.lines.length > 0 && <FridayLines lines={m.reply.lines} />}
              </div>
            )
          )}

        {busy && <Typing />}
        {note && (
          <p role="alert" className="rounded-[14px] bg-[rgba(255,155,155,0.12)] p-3 text-[14px] font-bold text-danger">
            {note}
          </p>
        )}
        <div ref={endRef} />
      </div>

      {!picking && (
        <div className="shrink-0 border-t border-[color:var(--line)] bg-inner px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+16px)]">
          {tab !== 'write' && (
            <div role="group" aria-label="Quick requests" className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">
              {QUICK_CHIPS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  disabled={busy || (c.id !== 'slower' && !last && tab !== 'roleplay')}
                  onClick={() => chip(c.id, c.label)}
                  className="min-h-[44px] shrink-0 cursor-pointer rounded-full border border-[color:var(--line-strong)] bg-surface px-3.5 text-[13px] font-bold text-ink disabled:cursor-default disabled:opacity-50"
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}
          <form onSubmit={submit} className="flex items-end gap-2.5">
            <label htmlFor="friday-input" className="sr-only">
              {tab === 'write' ? 'Your German text' : 'Message to Friday'}
            </label>
            {tab === 'write' ? (
              <textarea
                id="friday-input"
                lang="de"
                rows={4}
                maxLength={1500}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Schreib ein paar Sätze…"
                className="min-w-0 flex-1 resize-none rounded-[14px] border border-[color:var(--line-strong)] bg-surface p-3.5 text-[16px] leading-snug text-ink"
              />
            ) : (
              <input
                id="friday-input"
                value={draft}
                maxLength={600}
                disabled={locked}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={locked ? 'First type the correction above' : tab === 'roleplay' ? 'Antworte auf Deutsch…' : 'Ask in English or German…'}
                autoComplete="off"
                className="h-12 min-w-0 flex-1 rounded-[14px] border border-[color:var(--line-strong)] bg-surface px-3.5 text-[16px] text-ink disabled:opacity-60"
              />
            )}
            {mic && (
              <button
                type="button"
                onClick={toggleMic}
                disabled={locked}
                aria-pressed={listening}
                aria-label={listening ? 'Stop listening' : 'Speak instead of typing'}
                className={`flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-[14px] ${
                  listening ? 'bg-[color:var(--friday-2)] text-on-primary' : 'bg-surface text-cyan'
                }`}
              >
                <Mic className="h-5 w-5" aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              disabled={busy || locked || !draft.trim()}
              aria-label={tab === 'write' ? 'Check my German' : 'Send'}
              className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-[14px] bg-primary text-on-primary shadow-[0_4px_0_var(--primary-shadow)] disabled:cursor-default disabled:opacity-60"
            >
              <SendHorizontal className="h-5 w-5" aria-hidden="true" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
