/**
 * Dual-mode German Speech Audio Engine.
 * Uses Gemini studio TTS (/api/tts) with in-memory WAV caching,
 * seamlessly falling back to Web Speech API (de-DE) when offline or unavailable.
 */

const wavCache = new Map<string, string>();
let activeAudio: HTMLAudioElement | null = null;

export function stopGermanAudio(): void {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function speakWithBrowserSpeech(text: string, rate: number): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      resolve();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'de-DE';
      utter.rate = rate;
      const voices = window.speechSynthesis.getVoices();
      const germanVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith('de')
      );
      if (germanVoice) {
        utter.voice = germanVoice;
      }
      utter.onend = () => resolve();
      utter.onerror = () => resolve();
      window.speechSynthesis.speak(utter);
    } catch {
      resolve();
    }
  });
}

function playDataUrl(dataUrl: string, rate: number): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      stopGermanAudio();
      const audio = new Audio(dataUrl);
      audio.playbackRate = rate;
      activeAudio = audio;
      audio.onended = () => {
        if (activeAudio === audio) activeAudio = null;
        resolve();
      };
      audio.onerror = () => {
        if (activeAudio === audio) activeAudio = null;
        reject(new Error('Audio element playback failed'));
      };
      audio.play().catch((err) => {
        if (activeAudio === audio) activeAudio = null;
        reject(err);
      });
    } catch (err) {
      reject(err);
    }
  });
}

export async function playGermanAudio(
  text: string,
  rate: 0.75 | 1.0 = 1.0
): Promise<'studio' | 'browser'> {
  const cleaned = text.trim();
  if (!cleaned) return 'browser';

  stopGermanAudio();

  const cacheKey = cleaned.toLowerCase();
  const cached = wavCache.get(cacheKey);
  if (cached) {
    try {
      await playDataUrl(cached, rate);
      return 'studio';
    } catch {
      await speakWithBrowserSpeech(cleaned, rate);
      return 'browser';
    }
  }

  // Try Gemini TTS endpoint with short timeout; fall back gracefully to de-DE SpeechSynthesis
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleaned }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
      if (data.audioBase64) {
        const mime = data.mimeType || 'audio/wav';
        const dataUrl = `data:${mime};base64,${data.audioBase64}`;
        wavCache.set(cacheKey, dataUrl);
        await playDataUrl(dataUrl, rate);
        return 'studio';
      }
    }
  } catch {
    // Fall back to browser German TTS
  }

  await speakWithBrowserSpeech(cleaned, rate);
  return 'browser';
}
