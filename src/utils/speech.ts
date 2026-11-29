/*
 * The browser's own German voice and microphone (free, no Gemini call).
 * Speech recognition exists mainly in Chrome and Edge, which send the audio to
 * their maker's servers to turn it into text.
 */

export function speakBrowser(text: string, rate = 1, lang = 'de-DE'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = rate;
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2)));
  const voice = voices.find((v) => v.lang === 'de-CH') ?? voices[0];
  if (voice) u.voice = voice;
  window.speechSynthesis.speak(u);
}

interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

function recognitionClass(): (new () => Recognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * iPhone/iPad app opened from the Home Screen. Apple's speech recognition does
 * not work reliably there (it can listen forever and return nothing).
 */
export function isIosHomeScreenApp(): boolean {
  return typeof navigator !== 'undefined' && (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export const IOS_MIC_HINT = 'In the iPhone app, tap into the text field and use the microphone on your keyboard.';

export function micAvailable(): boolean {
  return Boolean(recognitionClass()) && !isIosHomeScreenApp();
}

/** Listens for one sentence. Returns a stop function. */
export function listenOnce(lang: string, onText: (text: string) => void, onDone: (failed: boolean) => void): () => void {
  const Cls = recognitionClass();
  if (!Cls) {
    onDone(true);
    return () => {};
  }
  const r = new Cls();
  let failed = false;
  r.lang = lang;
  r.interimResults = false;
  r.maxAlternatives = 1;
  r.onresult = (e) => onText(e.results[0]?.[0]?.transcript ?? '');
  r.onerror = () => {
    failed = true;
  };
  r.onend = () => onDone(failed);
  r.start();
  return () => r.stop();
}
