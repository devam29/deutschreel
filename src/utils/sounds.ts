/**
 * Crisp, zero-dependency Web Audio tactile chimes for DeutschReel.
 * Adds subtle positive dopamine feedback on mastery, combos, and Article Blitz wins.
 */

let audioCtx: AudioContext | null = null;
let isMuted = false;

export function setSoundMuted(muted: boolean) {
  isMuted = muted;
  if (typeof window !== 'undefined') {
    window.localStorage.setItem('deutschreel_sound_muted', muted ? '1' : '0');
  }
}

export function getSoundMuted(): boolean {
  if (typeof window === 'undefined') return false;
  isMuted = window.localStorage.getItem('deutschreel_sound_muted') === '1';
  return isMuted;
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined' || isMuted) return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  delay = 0,
  volume = 0.08
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSuccessChime(combo = 1) {
  const boost = Math.min(combo - 1, 6) * 35;
  playTone(523.25 + boost, 0.14, 'triangle', 0, 0.09);
  playTone(659.25 + boost, 0.18, 'triangle', 0.08, 0.09);
}

export function playComboFanfare() {
  playTone(523.25, 0.12, 'triangle', 0, 0.08);
  playTone(659.25, 0.12, 'triangle', 0.08, 0.08);
  playTone(783.99, 0.15, 'triangle', 0.16, 0.09);
  playTone(1046.5, 0.28, 'sine', 0.25, 0.1);
}

export function playSoftNudge() {
  playTone(260, 0.14, 'sine', 0, 0.06);
  playTone(220, 0.18, 'sine', 0.09, 0.05);
}

export function playTapClick() {
  playTone(420, 0.04, 'sine', 0, 0.04);
}
