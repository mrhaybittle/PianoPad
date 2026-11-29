import { getAudioContext, initAudio } from './standaloneAudio.js';

export function ensureSportsFonts() {
  if (document.getElementById('erc-sports-fonts')) return;
  const link = document.createElement('link');
  link.id = 'erc-sports-fonts';
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Chakra+Petch:ital,wght@0,600;0,700;1,700&family=Inter:wght@500;600;700;800&display=swap';
  document.head.appendChild(link);
}

function getCtx() {
  const c = getAudioContext() || initAudio();
  if (!c) return null;
  if (c.state === 'suspended') c.resume().catch(() => {});
  return c;
}

export function playPassSound() {
  try {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(250, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.09);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  } catch (e) {}
}

export function playTryFanfare(isHomeTry) {
  try {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;
    const notes = isHomeTry
      ? [523.25, 659.25, 783.99, 1046.50]
      : [392.00, 349.23, 311.13, 261.63];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.09;
      const dur = idx === notes.length - 1 ? 0.55 : 0.22;
      const osc = c.createOscillator();
      const osc2 = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc2.frequency.setValueAtTime(freq * 0.5, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.22, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(c.destination);
      osc.start(start);
      osc2.start(start);
      osc.stop(start + dur + 0.02);
      osc2.stop(start + dur + 0.02);
    });
  } catch (e) {}
}

export function playConversionKickSound(madeGoal) {
  try {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = madeGoal ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(madeGoal ? 330 : 180, now);
    osc.frequency.exponentialRampToValueAtTime(madeGoal ? 660 : 70, now + 0.28);
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.31);
  } catch (e) {}
}

export function playRefWhistle(style = 'short') {
  try {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;
    const totalDur = style === 'long' ? 0.54 : 0.28;

    const oscA = c.createOscillator();
    const oscB = c.createOscillator();
    const trillLfo = c.createOscillator();
    const trillDepth = c.createGain();
    const masterGain = c.createGain();

    oscA.type = 'sine';
    oscB.type = 'triangle';
    oscA.frequency.setValueAtTime(2760, now);
    oscB.frequency.setValueAtTime(2830, now);

    trillLfo.type = 'sine';
    trillLfo.frequency.setValueAtTime(34, now);
    trillDepth.gain.setValueAtTime(0.03, now);

    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.095, now + 0.018);
    masterGain.gain.setValueAtTime(0.085, now + totalDur - 0.08);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + totalDur);

    trillLfo.connect(trillDepth);
    trillDepth.connect(masterGain.gain);

    oscA.connect(masterGain);
    oscB.connect(masterGain);
    masterGain.connect(c.destination);

    trillLfo.start(now);
    oscA.start(now);
    oscB.start(now);
    trillLfo.stop(now + totalDur + 0.02);
    oscA.stop(now + totalDur + 0.02);
    oscB.stop(now + totalDur + 0.02);
  } catch (e) {}
}

export function playKickSound(kind) {
  try {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(kind === 'bomb' || kind === 'kickoff' ? 190 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(kind === 'bomb' || kind === 'kickoff' ? 75 : 52, now + 0.2);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  } catch (e) {}
}

export function playTackleHitSound() {
  try {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime;

    const subOsc = c.createOscillator();
    const subGain = c.createGain();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(165, now);
    subOsc.frequency.exponentialRampToValueAtTime(36, now + 0.25);
    subGain.gain.setValueAtTime(0.48, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
    subOsc.connect(subGain);
    subGain.connect(c.destination);
    subOsc.start(now);
    subOsc.stop(now + 0.28);

    const bufferSize = Math.floor(c.sampleRate * 0.16);
    const noiseBuffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = c.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.16);
    const noiseGain = c.createGain();
    noiseGain.gain.setValueAtTime(0.5, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(c.destination);
    noise.start(now);
  } catch (e) {}
}

export function buildRugbyMarkup() {
  return `
    <style>
      #erc-rugby-container * { box-sizing: border-box; user-select: none; -webkit-user-select: none; }
      #erc-rugby-container .font-sports { font-family: 'Chakra Petch', sans-serif; }
      #erc-rugby-container .sports-btn {
        transition: transform 140ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 140ms ease, background-color 140ms ease;
        box-shadow: 0 4px 0 rgba(2, 6, 23, 0.72), 0 8px 16px rgba(0, 0, 0, 0.35);
        cursor: pointer;
        touch-action: manipulation;
      }
      #erc-rugby-container .sports-btn:hover { transform: translateY(-2px); }
      #erc-rugby-container .sports-btn:active { transform: translateY(2px); }
      #erc-rugby-container .erc-logo-badge {
        transform: skewX(-14deg); border: 2.5px solid #ffffff;
        background: linear-gradient(90deg, #dc2626 0%, #ffffff 50%, #1d4ed8 100%);
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.55); border-radius: 6px; padding: 3px 12px;
        overflow: hidden; display: inline-flex; align-items: center;
      }
      #erc-rugby-container .erc-logo-inner { transform: skewX(14deg); display: flex; align-items: baseline; gap: 5px; }
      #erc-rugby-container .sb-game-brand-banner {
        display: inline-flex; align-items: center; gap: 8px;
        padding: 4px 12px; border-radius: 999px;
        background: rgba(15, 23, 42, 0.92); border: 1.5px solid rgba(250, 204, 21, 0.55);
        font-family: 'Chakra Petch', sans-serif; font-style: italic; font-weight: 800;
        font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; color: #fde047;
      }
      #erc-rugby-container .pokie-window {
        background: linear-gradient(180deg, #090d16 0%, #162033 22%, #1e2b45 50%, #162033 78%, #090d16 100%);
        box-shadow: inset 0 8px 14px rgba(0, 0, 0, 0.85), inset 0 -8px 14px rgba(0, 0, 0, 0.85), 0 0 0 2px rgba(251, 191, 36, 0.35);
        position: relative; height: 58px; border-radius: 10px;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        padding: 0 12px; text-align: center; overflow: hidden;
      }
      #erc-game-canvas { display: block; width: 100%; height: 100%; image-rendering: pixelated; touch-action: none; }
      #erc-gameplay-hud {
        position: absolute;
        top: max(8px, env(safe-area-inset-top));
        right: max(10px, env(safe-area-inset-right));
        z-index: 20;
        display: none; flex-direction: column; align-items: flex-end; gap: 5px; pointer-events: none;
      }
      #erc-scoreboard {
        border-radius: 12px; background: rgba(2, 6, 23, 0.9);
        border: 1px solid rgba(255, 255, 255, 0.15); backdrop-filter: blur(8px);
        padding: 6px 11px; display: flex; align-items: center; gap: 10px;
      }
      #erc-key-legend {
        position: absolute;
        bottom: calc(58px + env(safe-area-inset-bottom));
        left: max(10px, env(safe-area-inset-left));
        z-index: 20; display: none; pointer-events: none;
        border-radius: 10px; background: rgba(2, 6, 23, 0.88); border: 1px solid rgba(255, 255, 255, 0.15);
        padding: 5px 9px; font-size: 10px; max-width: calc(100% - 24px);
      }
      #erc-piano-strip {
        position: absolute;
        bottom: max(6px, env(safe-area-inset-bottom));
        left: max(8px, env(safe-area-inset-left));
        right: max(8px, env(safe-area-inset-right));
        z-index: 20; display: none;
        border-radius: 12px; background: rgba(2, 6, 23, 0.92); border: 1px solid rgba(255, 255, 255, 0.18);
        padding: 5px; gap: 4px; align-items: center; justify-content: space-between;
        flex-wrap: nowrap; overflow-x: auto;
      }
      #erc-piano-strip .steer-strip-btn {
        min-width: 36px; height: 42px; border-radius: 8px; padding: 0 7px;
        border: 1px solid rgba(167, 139, 250, 0.55); border-bottom: 3px solid rgba(76, 29, 149, 0.85);
        background: rgba(139, 92, 246, 0.30); color: #ede9fe;
        font-weight: 800; font-size: 12px; flex-shrink: 0;
        display: flex; align-items: center; justify-content: center; cursor: pointer;
        touch-action: none;
      }
      #erc-piano-strip .steer-strip-btn.active-note { background: rgba(167, 139, 250, 0.65); transform: scale(0.95); }
      #erc-piano-strip .piano-key-btn {
        flex: 1 1 0; min-width: 30px; max-width: 48px; height: 42px; border-radius: 7px;
        background: #ffffff; color: #020617;
        border: none; border-bottom: 3px solid #cbd5e1; font-weight: 800; font-size: 12px;
        display: flex; align-items: flex-end; justify-content: center; padding-bottom: 4px; cursor: pointer;
        touch-action: none;
      }
      #erc-piano-strip .piano-key-btn.active-note { background: #fde047; transform: scale(0.94); }
      #erc-piano-strip .kick-strip-btn {
        height: 42px; border-radius: 7px; padding: 0 7px; flex-shrink: 0;
        border: 1px solid rgba(255,255,255,0.28); border-bottom: 3px solid rgba(2,6,23,0.75);
        font-weight: 800; font-size: 10px; text-transform: uppercase;
        display: flex; align-items: center; justify-content: center; cursor: pointer;
        touch-action: none;
      }
      #erc-piano-strip .kick-strip-btn.active-note { filter: brightness(1.3); transform: scale(0.94); outline: 2px solid #fde047; }
      #erc-coin-toss-bar {
        position: absolute; top: calc(10px + env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 25;
        display: none; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px;
        padding: 8px 14px; border-radius: 12px;
        background: rgba(2, 6, 23, 0.92); border: 1px solid rgba(250, 204, 21, 0.45);
        backdrop-filter: blur(8px); max-width: 94%;
      }
      .erc-toss-choice-btn {
        border: 1px solid rgba(255, 255, 255, 0.25); border-radius: 7px;
        background: rgba(30, 41, 59, 0.9); color: #f8fafc;
        font-weight: 800; font-size: 11px; padding: 6px 12px; text-transform: uppercase;
      }
      .erc-toss-choice-btn.active-choice {
        background: #f59e0b; color: #020617; border-color: #fde047;
      }
      #erc-kick3d-hud {
        position: absolute; bottom: calc(102px + env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%);
