// js/standaloneAudio.js
// Self-contained Web Audio engine with iOS Safari touch-unlock support.

let ctx = null;

const SEMITONE_MAP = {
  c: 0, 'c#': 1, db: 1,
  d: 2, 'd#': 3, eb: 3,
  e: 4,
  f: 5, 'f#': 6, gb: 6,
  g: 7, 'g#': 8, ab: 8,
  a: 9, 'a#': 10, bb: 10,
  b: 11
};

export function getAudioContext() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  return ctx;
}

export function initAudio() {
  const c = getAudioContext();
  if (!c) return null;
  if (c.state === 'suspended') {
    c.resume().catch(() => {});
  }
  return c;
}

export function unlockAudioSync() {
  try {
    const c = initAudio();
    if (!c) return;
    if (c.state === 'suspended') {
      c.resume().catch(() => {});
    }
    const osc = c.createOscillator();
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, c.currentTime);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(c.currentTime);
    osc.stop(c.currentTime + 0.015);
  } catch (e) {}
}

export function getNoteFrequency(noteInput) {
  if (!noteInput) return null;
  if (typeof noteInput === 'number') {
    if (!Number.isFinite(noteInput) || noteInput < 0 || noteInput > 127) return null;
    return 440 * Math.pow(2, (noteInput - 69) / 12);
  }
  const s = String(noteInput).trim().toLowerCase();
  const m = s.match(/^([a-g][#b]?)(-?\d+)?$/);
  if (!m) return null;
  const semi = SEMITONE_MAP[m[1]];
  if (semi === undefined) return null;
  const octave = m[2] !== undefined ? parseInt(m[2], 10) : 4;
  const midi = (octave + 1) * 12 + semi;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function playTone(freq, duration = 0.22, volume = 0.2) {
  try {
    const c = initAudio();
    if (!c || !freq) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    const safeVol = Math.min(0.4, Math.max(0.01, volume * 0.25));
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(safeVol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  } catch (e) {}
}

export function playErrorClackSound() {
  try {
    const c = initAudio();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.14);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  } catch (e) {}
}

export { ctx as audioCtx };
