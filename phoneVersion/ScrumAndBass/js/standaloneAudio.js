let ctx = null;
let bgLoopTimer = null;
let bgLoopRunning = false;
let bgLoopMuted = false;
let bgStepIndex = 0;

const SEMITONE_MAP = {
  c: 0, 'c#': 1, db: 1,
  d: 2, 'd#': 3, eb: 3,
  e: 4,
  f: 5, 'f#': 6, gb: 6,
  g: 7, 'g#': 8, ab: 8,
  a: 9, 'a#': 10, bb: 10,
  b: 11
};

export const MIDI_BG_NOTES = [
  'A3', 'A3', 'C#4', 'D4', 'C#4', 'D4', 'C#4',
  'A3', 'A3', 'C#4', 'D4', 'C#4', 'D4', 'C#4',
  'A3', 'A3', 'C#4', 'D4', 'C#4', 'A3', 'F#4',
  'D4', 'C#4', 'D4', 'C#4'
];

export const MIDI_BG_DURATIONS_MS = [
  0, 761, 302, 201, 311, 90, 90,
  406, 729, 315, 208, 308, 90, 90,
  376, 778, 263, 248, 268, 537, 523,
  243, 532, 242, 249
];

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

function playMidiSynthNote(noteStr, stepMs) {
  try {
    if (bgLoopMuted) return;
    const c = getAudioContext();
    if (!c || c.state !== 'running') return;
    const freq = getNoteFrequency(noteStr);
    if (!freq) return;

    const now = c.currentTime;
    const durSec = Math.max(0.06, Math.min(0.9, (stepMs / 1000) * 0.82));

    const oscMain = c.createOscillator();
    const oscSub = c.createOscillator();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();

    oscMain.type = 'sawtooth';
    oscSub.type = 'triangle';
    oscMain.frequency.setValueAtTime(freq, now);
    oscSub.frequency.setValueAtTime(freq * 0.5, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(1800, freq * 7), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 2.2), now + durSec);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durSec);

    oscMain.connect(filter);
    oscSub.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);

    oscMain.start(now);
    oscSub.start(now);
    oscMain.stop(now + durSec + 0.02);
    oscSub.stop(now + durSec + 0.02);
  } catch (e) {}
}

function scheduleNextMidiStep() {
  if (!bgLoopRunning) return;
  if (bgLoopTimer !== null) {
    clearTimeout(bgLoopTimer);
    bgLoopTimer = null;
  }

  const idx = bgStepIndex % MIDI_BG_NOTES.length;
  const rawStepMs = MIDI_BG_DURATIONS_MS[idx] ?? 250;
  const delayMs = Math.max(45, rawStepMs > 0 ? rawStepMs : 180);

  if (rawStepMs > 0) {
    playMidiSynthNote(MIDI_BG_NOTES[idx], rawStepMs);
  }

  bgStepIndex = (bgStepIndex + 1) % MIDI_BG_NOTES.length;
  bgLoopTimer = setTimeout(scheduleNextMidiStep, delayMs);
}

export function startBackgroundMidiLoop() {
  initAudio();
  bgLoopRunning = true;
  if (bgLoopTimer === null) {
    scheduleNextMidiStep();
  }
}

export function stopBackgroundMidiLoop() {
  bgLoopRunning = false;
  bgStepIndex = 0;
  if (bgLoopTimer !== null) {
    clearTimeout(bgLoopTimer);
    bgLoopTimer = null;
  }
}

export function setBackgroundMidiMuted(muted) {
  bgLoopMuted = Boolean(muted);
}

export function isBackgroundMidiMuted() {
  return bgLoopMuted;
}

export { ctx as audioCtx };
