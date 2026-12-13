// Emberfall Banner — tiny WebAudio synth for UI and combat feedback.
// No audio files, no network: every sound is two oscillators and an envelope.
// The context is created lazily on the first user gesture, as browsers require.

let ctx = null;
let muted = false;

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function tone(freqFrom, freqTo, seconds, type, gainPeak, delay = 0) {
  if (muted) return;
  const ac = ensureContext();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), t0 + seconds);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + seconds + 0.05);
}

export const sfx = {
  select() { tone(660, 880, 0.09, 'triangle', 0.08); },
  move() { tone(220, 180, 0.12, 'sine', 0.05); },
  slash() { tone(1400, 300, 0.16, 'sawtooth', 0.07); },
  arrow() { tone(900, 1600, 0.14, 'sine', 0.06); },
  fireball() { tone(180, 60, 0.4, 'sawtooth', 0.12); tone(90, 45, 0.45, 'square', 0.06, 0.05); },
  hex() { tone(520, 260, 0.3, 'triangle', 0.09); tone(780, 390, 0.3, 'sine', 0.05, 0.06); },
  hit() { tone(160, 70, 0.18, 'square', 0.11); },
  miss() { tone(500, 900, 0.12, 'sine', 0.05); },
  heal() { tone(523, 784, 0.25, 'sine', 0.08); tone(784, 1046, 0.3, 'sine', 0.06, 0.1); },
  death() { tone(300, 50, 0.6, 'triangle', 0.12); },
  turn() { tone(440, 440, 0.1, 'triangle', 0.06); tone(587, 587, 0.14, 'triangle', 0.06, 0.1); },
  victory() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.35, 'triangle', 0.1, i * 0.14));
  },
  defeat() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.94, 0.4, 'triangle', 0.1, i * 0.16));
  },
};
