import { initAudio, playErrorClackSound, playTone, audioCtx } from '../../audio.js';
import { noteToPitch, getNoteFrequency } from '../../musicTheory.js';

export const gameMeta = {
    title: 'Barrel Break',
    icon: '🏄',
    subtitle: 'Bidirectional barrel surfing, Boomwhacker notes & MIDI keys'
};

let animFrameId = null;
let lastFrameTime = 0;
let gamePhase = 'instructions'; // 'instructions' | 'surfing' | 'wipeout' | 'gameover'

// ============================================================================
// ASSIGNABLE MIDI / KEYBOARD CALIBRATION STATE
// ============================================================================
let assignedUpNote = localStorage.getItem('barrelBreak_upNote') || null;
let assignedDownNote = localStorage.getItem('barrelBreak_downNote') || null;
let listeningForCalibration = null; // 'up' | 'down' | null

// ============================================================================
// SPRITE SHEET LOADER & CHECKERBOARD TRANSPARENCY CLEANER (12 cols x 7 rows)
// ============================================================================
const SPRITE_COLS = 12;
const SPRITE_ROWS = 7;
let cleanSpriteCanvas = null;
let spriteCellW = 0;
let spriteCellH = 0;

function loadSurferSpriteSheet() {
    const candidates = ['./sprites.png', './sprites.jpg', './image_0.png', './image_0.jpg'];
    let idx = 0;

    const tryNext = () => {
        if (idx >= candidates.length) {
            console.warn('Barrel Break: Could not find sprite image in js/games/barrelBreak/');
            return;
        }
        const img = new Image();
        img.src = new URL(candidates[idx++], import.meta.url).href;
        img.onload = () => {
            const off = document.createElement('canvas');
            off.width = img.naturalWidth;
            off.height = img.naturalHeight;
            const octx = off.getContext('2d');
            octx.drawImage(img, 0, 0);

            try {
                const imgData = octx.getImageData(0, 0, off.width, off.height);
                const d = imgData.data;
                for (let i = 0; i < d.length; i += 4) {
                    const r = d[i], g = d[i + 1], b = d[i + 2];
                    const isNeutralGrayOrWhite =
                        Math.abs(r - g) < 16 &&
                        Math.abs(g - b) < 16 &&
                        Math.abs(r - b) < 16 &&
                        r >= 165;
                    if (isNeutralGrayOrWhite) {
                        d[i + 3] = 0;
                    }
                }
                octx.putImageData(imgData, 0, 0);
            } catch (e) {
                console.warn('Pixel transparency pass skipped:', e);
            }

            cleanSpriteCanvas = off;
            spriteCellW = off.width / SPRITE_COLS;
            spriteCellH = off.height / SPRITE_ROWS;
        };
        img.onerror = tryNext;
    };

    tryNext();
}
loadSurferSpriteSheet();

const POSE_GRID = {
    cruising:    [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]],
    carveUp:     [[6, 0], [7, 0], [8, 0], [9, 0], [10, 0]],
    carveDown:   [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1]],
    pump:        [[6, 1], [7, 1], [8, 1], [9, 1], [10, 1], [11, 1]],
    crouch:      [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2]],
    tube:        [[6, 2], [7, 2], [8, 2], [9, 2], [10, 2], [11, 2]],
    deepTube:    [[0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3]],
    tubeExit:    [[6, 3], [7, 3], [8, 3], [9, 3], [10, 3], [11, 3]],
    airSpin:     [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [9, 4], [10, 4], [11, 4]],
    airGrab:     [[0, 5], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5], [9, 5], [10, 5], [11, 5]],
    wipeout:     [[1, 6], [2, 6], [3, 6], [4, 6], [5, 6]]
};

// Match & Heat State
const HEAT_DURATION = 60.0;
const MAX_LIVES = 3;
let timeRemaining = HEAT_DURATION;
let lives = MAX_LIVES;
let totalScore = 0;
let currentRideScore = 0;
let bestRideScore = 0;
let wipeoutTimer = 0;
let wipeoutReason = '';
let judgeScores = [];

// Bidirectional Smooth Surfer Physics State
const surfer = {
    x: 320,
    y: 220,
    vx: 0,
    vy: 0,
    angle: 0.06,
    targetAngle: 0.06,
    angularVel: 0,
    speed: 620,
    facing: 1,          // 1 = surfing forward (right), -1 = surfing backwards into barrel (left)
    reverseHoldTimer: 0,
    airborne: false,
    airRotation: 0,
    airTime: 0,
    inBarrel: false,
    barrelTime: 0,
    ducking: false,
    comboMult: 1,
    hasShield: false,
    dashTarget: null,
    dashTimer: 0,
    carveHoldTimer: 0
};

const heldKeys = new Set();

// Wave, Power-Ups & Hazards State
let wavePhase = 0;
let foamX = 110;
let particles = [];
let seagulls = [];
let sharks = [];
let powerUps = [];
let callouts = [];
let hazardTimer = 0;
let powerUpTimer = 0;
let bridgeRef = null;

// Standard Chroma-Notes / Boomwhacker Colour Scale
const BOOMWHACKER_COLORS = {
    C: { color: '#ef4444', glow: '#dc2626' }, // Red
    D: { color: '#f97316', glow: '#ea580c' }, // Orange
    E: { color: '#facc15', glow: '#eab308' }, // Yellow
    F: { color: '#4ade80', glow: '#22c55e' }, // Light Green
    G: { color: '#0d9488', glow: '#0f766e' }, // Dark Green / Teal
    A: { color: '#8b5cf6', glow: '#7c3aed' }, // Violet / Purple
    B: { color: '#ec4899', glow: '#db2777' }  // Magenta / Pink
};

const POWERUP_LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const POWERUP_TYPES = [
    { kind: 'TURBO',  label: '⚡ TURBO' },
    { kind: 'MULTI',  label: '🔥 +1 MULT' },
    { kind: 'SHIELD', label: '🛡️ SHIELD' }
];

const PIANO_KEY_ORDER = [
    { key: 'z', note: 'c1', letter: 'C' }, { key: 's', note: 'c#1', letter: 'C#' }, { key: 'x', note: 'd1', letter: 'D' },
    { key: 'd', note: 'd#1', letter: 'D#' }, { key: 'c', note: 'e1', letter: 'E' }, { key: 'v', note: 'f1', letter: 'F' },
    { key: 'g', note: 'f#1', letter: 'F#' }, { key: 'b', note: 'g1', letter: 'G' }, { key: 'h', note: 'g#1', letter: 'G#' },
    { key: 'n', note: 'a1', letter: 'A' }, { key: 'j', note: 'a#1', letter: 'A#' }, { key: 'm', note: 'b1', letter: 'B' },
    { key: ',', note: 'c2', letter: 'C' }, { key: 'l', note: 'c#2', letter: 'C#' }, { key: '.', note: 'd2', letter: 'D' },
    { key: 'q', note: 'c2', letter: 'C' }, { key: '2', note: 'c#2', letter: 'C#' }, { key: 'w', note: 'd2', letter: 'D' },
    { key: '3', note: 'd#2', letter: 'D#' }, { key: 'e', note: 'e2', letter: 'E' }, { key: 'r', note: 'f2', letter: 'F' },
    { key: '5', note: 'f#2', letter: 'F#' }, { key: 't', note: 'g2', letter: 'G' }, { key: '6', note: 'g#2', letter: 'G#' },
    { key: 'y', note: 'a2', letter: 'A' }, { key: '7', note: 'a#2', letter: 'A#' }, { key: 'u', note: 'b2', letter: 'B' },
    { key: 'i', note: 'c3', letter: 'C' }, { key: '9', note: 'c#3', letter: 'C#' }, { key: 'o', note: 'd3', letter: 'D' },
    { key: '0', note: 'd#3', letter: 'D#' }, { key: 'p', note: 'e3', letter: 'E' }
];

// ============================================================================
// RETRO CALIFORNIA GAMES FAST-PACED SURF ROCK CHIPTUNE ENGINE
// ============================================================================
let surfMusicTimer = null;
let surfMusicStep = 0;
let surfMusicMuted = false;

const SURF_LEAD_FREQS = [
    164.81, 164.81, 174.61, 207.65,  220.00, 220.00, 246.94, 261.63,
    311.13, 311.13, 261.63, 246.94,  220.00, 207.65, 174.61, 164.81,
    164.81, 164.81, 246.94, 261.63,  311.13, 329.63, 349.23, 329.63,
    311.13, 261.63, 246.94, 220.00,  207.65, 174.61, 164.81, 164.81
];

const SURF_BASS_FREQS = [
    82.41, 0, 82.41, 123.47,  110.00, 0, 110.00, 130.81,
    123.47, 0, 123.47, 155.56, 110.00, 103.83, 87.31, 82.41
];

function startSurfMusic() {
    stopSurfMusic();
    if (surfMusicMuted) return;

    try {
        initAudio();
        if (!audioCtx) return;
        surfMusicStep = 0;

        surfMusicTimer = setInterval(() => {
            if (surfMusicMuted || gamePhase !== 'surfing' || !audioCtx) return;
            if (audioCtx.state === 'suspended') audioCtx.resume();

            const now = audioCtx.currentTime;
            const step = surfMusicStep % 32;

            const leadFreq = SURF_LEAD_FREQS[step];
            if (leadFreq > 0) {
                const osc = audioCtx.createOscillator();
                const filter = audioCtx.createBiquadFilter();
                const gain = audioCtx.createGain();

                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(leadFreq * 2, now);

                filter.type = 'bandpass';
                filter.frequency.setValueAtTime(1450, now);
                filter.Q.setValueAtTime(2.2, now);

                gain.gain.setValueAtTime(0.055, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

                osc.connect(filter);
                filter.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start(now);
                osc.stop(now + 0.09);
            }

            if (step % 2 === 0) {
                const bassFreq = SURF_BASS_FREQS[(step / 2) % 16];
                if (bassFreq > 0) {
                    const bOsc = audioCtx.createOscillator();
                    const bGain = audioCtx.createGain();
                    bOsc.type = 'triangle';
                    bOsc.frequency.setValueAtTime(bassFreq, now);

                    bGain.gain.setValueAtTime(0.09, now);
                    bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

                    bOsc.connect(bGain);
                    bGain.connect(audioCtx.destination);
                    bOsc.start(now);
                    bOsc.stop(now + 0.17);
                }
            }

            if (step % 4 === 2) {
                const nOsc = audioCtx.createOscillator();
                const nGain = audioCtx.createGain();
                nOsc.type = 'square';
                nOsc.frequency.setValueAtTime(920, now);
                nOsc.frequency.exponentialRampToValueAtTime(190, now + 0.05);

                nGain.gain.setValueAtTime(0.03, now);
                nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

                nOsc.connect(nGain);
                nGain.connect(audioCtx.destination);
                nOsc.start(now);
                nOsc.stop(now + 0.06);
            }

            surfMusicStep++;
        }, 92);
    } catch (e) {}
}

function stopSurfMusic() {
    if (surfMusicTimer !== null) {
        clearInterval(surfMusicTimer);
        surfMusicTimer = null;
    }
}

// ============================================================================
// KEYBOARD & MIDI CALIBRATION INPUT HANDLERS
// ============================================================================
function captureCalibrationNote(rawNote) {
    if (!listeningForCalibration) return false;
    const clean = (rawNote || '').toLowerCase().trim();
    if (!clean) return false;

    if (listeningForCalibration === 'up') {
        assignedUpNote = clean;
        localStorage.setItem('barrelBreak_upNote', clean);
    } else if (listeningForCalibration === 'down') {
        assignedDownNote = clean;
        localStorage.setItem('barrelBreak_downNote', clean);
    }
    listeningForCalibration = null;
    updateCalibrationButtonsUI();

    const freq = getNoteFrequency(clean);
    if (freq) playTone(freq, 0.25, 0.9);
    return true;
}

function updateCalibrationButtonsUI() {
    const upBtn = document.getElementById('btn-calib-up-key');
    const downBtn = document.getElementById('btn-calib-down-key');
    if (upBtn) {
        if (listeningForCalibration === 'up') {
            upBtn.textContent = '🎹 Press any MIDI / Piano key...';
            upBtn.style.background = '#0284c7';
            upBtn.style.borderColor = '#facc15';
        } else {
            upBtn.textContent = assignedUpNote ? `⬆️ UP Key: ${assignedUpNote.toUpperCase()}` : '⬆️ Assign UP Key (Auto: Right Keys)';
            upBtn.style.background = assignedUpNote ? '#0369a1' : 'rgba(255,255,255,0.1)';
            upBtn.style.borderColor = '#38bdf8';
        }
    }
    if (downBtn) {
        if (listeningForCalibration === 'down') {
            downBtn.textContent = '🎹 Press any MIDI / Piano key...';
            downBtn.style.background = '#b45309';
            downBtn.style.borderColor = '#facc15';
        } else {
            downBtn.textContent = assignedDownNote ? `⬇️ DOWN Key: ${assignedDownNote.toUpperCase()}` : '⬇️ Assign DOWN Key (Auto: Left Keys)';
            downBtn.style.background = assignedDownNote ? '#92400e' : 'rgba(255,255,255,0.1)';
            downBtn.style.borderColor = '#facc15';
        }
    }
}

function handleDirectKeyDown(e) {
    const isArrow = e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight';

    if (listeningForCalibration && gamePhase === 'instructions') {
        if (isArrow) {
            e.preventDefault();
            e.stopImmediatePropagation();
            captureCalibrationNote(e.key);
            return;
        }
        const k = (e.key || '').toLowerCase();
        const found = PIANO_KEY_ORDER.find(item => item.key === k);
        if (found) {
            e.preventDefault();
            e.stopImmediatePropagation();
            captureCalibrationNote(found.note);
            return;
        }
    }

    if (gamePhase !== 'surfing') return;

    if (isArrow) {
        e.preventDefault();
        e.stopImmediatePropagation();
    }

    const k = (e.key || '').toLowerCase();
    heldKeys.add(k);

    if (e.repeat) return;

    if (e.key === 'ArrowUp') {
        applySteerNormalized(0.92);
        return;
    }
    if (e.key === 'ArrowDown') {
        applySteerNormalized(0.08);
        return;
    }
    if (e.key === 'ArrowLeft') {
        turnSurferDirection(-1);
        return;
    }
    if (e.key === 'ArrowRight') {
        turnSurferDirection(1);
        surfer.speed = Math.min(1080, surfer.speed + 55);
        return;
    }

    const idx = PIANO_KEY_ORDER.findIndex(item => item.key === k);
    if (idx !== -1) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const entry = PIANO_KEY_ORDER[idx];
        const norm = idx / (PIANO_KEY_ORDER.length - 1);
        if (!tryLockOntoPowerUp(entry.letter)) {
            applySteerNormalized(norm);
        }
    }
}

function handleDirectKeyUp(e) {
    const k = (e.key || '').toLowerCase();
    heldKeys.delete(k);
    if (gamePhase === 'surfing' && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        e.stopImmediatePropagation();
    }
}

function playSurfSfx(type) {
    try {
        initAudio();
        if (!audioCtx) return;
        const now = audioCtx.currentTime;

        if (type === 'launch') {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(280, now);
            osc.frequency.exponentialRampToValueAtTime(760, now + 0.18);
            gain.gain.setValueAtTime(0.14, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(now);
            osc.stop(now + 0.21);
        } else if (type === 'land') {
            [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, now + i * 0.035);
                gain.gain.setValueAtTime(0.12, now + i * 0.035);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.035 + 0.18);
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start(now + i * 0.035);
                osc.stop(now + i * 0.035 + 0.2);
            });
        } else if (type === 'powerup') {
            [587.33, 880, 1174.66].forEach((freq, i) => {
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + i * 0.04);
                gain.gain.setValueAtTime(0.15, now + i * 0.04);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.04 + 0.22);
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start(now + i * 0.04);
                osc.stop(now + i * 0.04 + 0.24);
            });
        } else if (type === 'barrel') {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(340, now);
            osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(now);
            osc.stop(now + 0.14);
        } else if (type === 'wipeout') {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(185, now);
            osc.frequency.exponentialRampToValueAtTime(38, now + 0.36);
            gain.gain.setValueAtTime(0.22, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(now);
            osc.stop(now + 0.4);
        }
    } catch (e) {}
}

export function stopBarrelBreak() {
    if (animFrameId !== null) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
    }
    stopSurfMusic();
    listeningForCalibration = null;
    heldKeys.clear();
    gamePhase = 'gameover';
    window.removeEventListener('keydown', handleDirectKeyDown, { capture: true });
    window.removeEventListener('keyup', handleDirectKeyUp, { capture: true });

    const popup = document.getElementById('barrel-break-popup');
    if (popup) popup.style.display = 'none';

    const canvas = document.getElementById('waterfall-canvas');
    if (canvas) {
        canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    }
}

export function startBarrelBreak(bridge) {
    initAudio();
    stopBarrelBreak();
    bridgeRef = bridge;

    bridge.exitActiveMiniGame();
    document.getElementById('game-results-modal')?.classList.remove('open');
    document.getElementById('arcade-hub')?.classList.remove('open');

    bridge.setActiveMiniGame('barrelBreak');
    bridge.resetGameStats();

    window.addEventListener('keydown', handleDirectKeyDown, { capture: true });
    window.addEventListener('keyup', handleDirectKeyUp, { capture: true });

    timeRemaining = HEAT_DURATION;
    lives = MAX_LIVES;
    totalScore = 0;
    currentRideScore = 0;
    bestRideScore = 0;
    judgeScores = [];
    particles = [];
    seagulls = [];
    sharks = [];
    powerUps = [];
    callouts = [];

    gamePhase = 'instructions';
    showInstructionsPopup(bridge);

    const statusEl = document.getElementById('status');
    if (statusEl) {
        statusEl.textContent = '🏄 Barrel Break: Assign your UP/DOWN MIDI keys or Paddle Out!';
    }
}

function showInstructionsPopup(bridge) {
    let popup = document.getElementById('barrel-break-popup');
    if (!popup) {
        popup = document.createElement('div');
        popup.id = 'barrel-break-popup';
        popup.style.cssText = `
            position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%);
            background: linear-gradient(145deg, #0c4a6e, #0f172a);
            border: 3px solid #38bdf8; border-radius: 16px; padding: 20px 24px;
            color: #ffffff; font-family: -apple-system, sans-serif; z-index: 9999;
            width: 92%; max-width: 490px; box-shadow: 0 22px 50px rgba(0,0,0,0.85);
            text-align: center;
        `;
        document.body.appendChild(popup);
    }

    popup.innerHTML = `
        <div style="font-size: 11px; font-weight: 900; letter-spacing: 2px; color: #facc15; text-transform: uppercase;">California Classic Surf</div>
        <h2 style="margin: 4px 0 10px 0; font-size: 28px; font-weight: 900; color: #38bdf8;">🏄 BARREL BREAK</h2>
        <div style="background: rgba(0,0,0,0.42); padding: 12px 14px; border-radius: 10px; text-align: left; font-size: 13px; line-height: 1.5; margin-bottom: 12px; border: 1px solid rgba(255,255,255,0.12);">
            <div style="margin-bottom: 5px;">🎵 <b>BOOMWHACKER NOTE POWER-UPS:</b> Play the matching note letter (<span style="color:#ef4444;font-weight:900;">C</span> <span style="color:#f97316;font-weight:900;">D</span> <span style="color:#facc15;font-weight:900;">E</span> <span style="color:#4ade80;font-weight:900;">F</span> <span style="color:#0d9488;font-weight:900;">G</span> <span style="color:#8b5cf6;font-weight:900;">A</span> <span style="color:#ec4899;font-weight:900;">B</span>) to glide smoothly toward the power-up!</div>
            <div style="margin-bottom: 5px;">🔄 <b>SURF BACKWARDS INTO BARREL:</b> Press low keys (or <b>Left Arrow</b>) to turn left into the hollow tube, and high keys (or <b>Right Arrow</b>) to cut back out!</div>
            <div>🌀 <b>360° AERIALS:</b> Launch off the lip, spin, and land flat or nose-down!</div>
        </div>

        <div style="background: rgba(15, 23, 42, 0.75); padding: 11px; border-radius: 10px; margin-bottom: 14px; border: 1px solid rgba(56, 189, 248, 0.35);">
            <div style="font-size: 11px; font-weight: 900; letter-spacing: 1px; color: #94a3b8; text-transform: uppercase; margin-bottom: 8px;">
                🎹 Optional MIDI / Piano Key Calibration
            </div>
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 6px;">
                <button id="btn-calib-up-key" type="button" style="padding: 9px 8px; border-radius: 8px; border: 2px solid #38bdf8; color: #ffffff; font-size: 12px; font-weight: 800; cursor: pointer;"></button>
                <button id="btn-calib-down-key" type="button" style="padding: 9px 8px; border-radius: 8px; border: 2px solid #facc15; color: #ffffff; font-size: 12px; font-weight: 800; cursor: pointer;"></button>
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: #cbd5e1;">
                <button id="btn-toggle-surf-music" type="button" style="background: rgba(255,255,255,0.12); border: 1px solid rgba(255,255,255,0.2); color: #facc15; border-radius: 6px; padding: 4px 10px; font-size: 11px; font-weight: 800; cursor: pointer;">
                    ${surfMusicMuted ? '🔇 Surf Music: OFF' : '🎸 Surf Music: ON'}
                </button>
                <button id="btn-reset-calib-keys" type="button" style="background: transparent; border: none; color: #94a3b8; text-decoration: underline; font-size: 11px; cursor: pointer;">
                    Reset Keys
                </button>
            </div>
        </div>

        <button id="btn-start-barrel-break" style="background: linear-gradient(135deg, #f59e0b, #ea580c); color: #ffffff; border: none; padding: 13px; font-size: 17px; font-weight: 900; border-radius: 10px; cursor: pointer; width: 100%; box-shadow: 0 4px 0 #9a3412; text-transform: uppercase;">
            🌊 Paddle Out!
        </button>
    `;
    popup.style.display = 'block';
    updateCalibrationButtonsUI();

    document.getElementById('btn-calib-up-key').onclick = () => {
        listeningForCalibration = listeningForCalibration === 'up' ? null : 'up';
        updateCalibrationButtonsUI();
    };
    document.getElementById('btn-calib-down-key').onclick = () => {
        listeningForCalibration = listeningForCalibration === 'down' ? null : 'down';
        updateCalibrationButtonsUI();
    };
    document.getElementById('btn-reset-calib-keys').onclick = () => {
        assignedUpNote = null;
        assignedDownNote = null;
        listeningForCalibration = null;
        localStorage.removeItem('barrelBreak_upNote');
        localStorage.removeItem('barrelBreak_downNote');
        updateCalibrationButtonsUI();
    };
    document.getElementById('btn-toggle-surf-music').onclick = (e) => {
        surfMusicMuted = !surfMusicMuted;
        e.target.textContent = surfMusicMuted ? '🔇 Surf Music: OFF' : '🎸 Surf Music: ON';
    };

    document.getElementById('btn-start-barrel-break').onclick = () => {
        listeningForCalibration = null;
        popup.style.display = 'none';
        resetSurferRun();
        gamePhase = 'surfing';
        startSurfMusic();
        lastFrameTime = performance.now();
        if (animFrameId === null) {
            animFrameId = requestAnimationFrame((now) => gameLoop(now, bridge));
        }
    };
}

function resetSurferRun() {
    const canvas = document.getElementById('waterfall-canvas');
    const W = canvas ? canvas.width : 1232;
    const H = canvas ? canvas.height : 380;

    surfer.x = W * 0.34;
    surfer.y = H * 0.56;
    surfer.vx = 0;
    surfer.vy = 0;
    surfer.angle = 0.06;
    surfer.targetAngle = 0.06;
    surfer.angularVel = 0;
    surfer.speed = 620;
    surfer.facing = 1;
    surfer.reverseHoldTimer = 0;
    surfer.airborne = false;
    surfer.airRotation = 0;
    surfer.airTime = 0;
    surfer.inBarrel = false;
    surfer.barrelTime = 0;
    surfer.ducking = false;
    surfer.comboMult = 1;
    surfer.hasShield = false;
    surfer.dashTarget = null;
    surfer.dashTimer = 0;
    surfer.carveHoldTimer = 0;

    currentRideScore = 0;
    judgeScores = [];
    foamX = W * 0.11;
    seagulls = [];
    sharks = [];
    powerUps = [];
    hazardTimer = 1.6;
    powerUpTimer = 0.5;
}

function addCallout(x, y, text, color = '#facc15') {
    callouts.push({ x, y, text, color, life: 1.05 });
}

function spawnSpray(x, y, count = 8, color = '#ffffff', speedMult = 1.6) {
    for (let i = 0; i < count; i++) {
        const ang = Math.PI + (Math.random() - 0.5) * 1.6;
        const spd = (140 + Math.random() * 240) * speedMult;
        particles.push({
            x,
            y,
            vx: Math.cos(ang) * spd - 160,
            vy: Math.sin(ang) * spd - 60,
            size: 2.5 + Math.random() * 3.5,
            color,
            life: 0.45 + Math.random() * 0.3
        });
    }
}

function turnSurferDirection(dir) {
    if (surfer.facing !== dir) {
        surfer.facing = dir;
        spawnSpray(surfer.x, surfer.y + 8, 10, '#e0f2fe', 1.3);
        if (dir === -1) {
            addCallout(surfer.x, surfer.y - 26, '🔄 SWITCH STANCE (BACKWARDS)!', '#38bdf8');
        }
    }
    if (dir === -1) {
        surfer.reverseHoldTimer = 0.65;
    } else {
        surfer.reverseHoldTimer = 0;
    }
}

function tryLockOntoPowerUp(playedLetter) {
    if (!playedLetter) return false;
    const targetLetter = playedLetter.replace(/[^A-G]/gi, '').toUpperCase();
    if (!targetLetter) return false;

    let best = null;
    let bestDist = Infinity;
    for (const p of powerUps) {
        if (!p.collected && p.letter === targetLetter && p.x > foamX - 10) {
            const d = Math.hypot(p.x - surfer.x, p.y - surfer.y);
            if (d < bestDist) {
                bestDist = d;
                best = p;
            }
        }
    }

    if (best) {
        best.locked = true;
        surfer.dashTarget = best;
        surfer.dashTimer = 3.6; // Halved again (~205 px/s gentle glide)
        surfer.airborne = false;
        surfer.facing = best.x < surfer.x - 12 ? -1 : 1;
        const freq = getNoteFrequency(`${targetLetter.toLowerCase()}2`);
        if (freq) playTone(freq, 0.25, 0.9);
        addCallout(surfer.x, surfer.y - 30, `🎵 ${targetLetter} LOCK-ON!`, best.color);
        return true;
    }
    return false;
}

function collectPowerUp(p) {
    if (p.collected) return;
    p.collected = true;
    surfer.dashTarget = null;
    surfer.dashTimer = 0;

    surfer.targetAngle = 0.08;
    surfer.vy *= 0.35;

    playSurfSfx('powerup');
    spawnSpray(p.x, p.y, 20, p.color, 1.8);

    if (p.kind === 'TURBO') {
        const pts = 300 * surfer.comboMult;
        currentRideScore += pts;
        surfer.speed = Math.min(1120, surfer.speed + 220);
        addCallout(p.x, p.y - 24, `⚡ ${p.letter} TURBO BOOST! +${pts}`, p.color);
    } else if (p.kind === 'MULTI') {
        surfer.comboMult = Math.min(8, surfer.comboMult + 1);
        const pts = 350 * surfer.comboMult;
        currentRideScore += pts;
        addCallout(p.x, p.y - 24, `🔥 ${p.letter} COMBO x${surfer.comboMult}! +${pts}`, p.color);
    } else if (p.kind === 'SHIELD') {
        surfer.hasShield = true;
        const pts = 250 * surfer.comboMult;
        currentRideScore += pts;
        addCallout(p.x, p.y - 24, `🛡️ ${p.letter} WIPEOUT SHIELD! +${pts}`, p.color);
    }
}

function applySteerNormalized(norm) {
    if (surfer.airborne) {
        if (norm >= 0.5) {
            surfer.angularVel = Math.max(-9.5, surfer.angularVel - 5.2);
        } else {
            surfer.angularVel = Math.min(9.5, surfer.angularVel + 5.2);
        }
    } else {
        if (norm <= 0.22) {
            turnSurferDirection(-1);
        } else if (norm >= 0.62) {
            turnSurferDirection(1);
        }

        const desiredAngle = (0.5 - norm) * 1.56;
        surfer.targetAngle = Math.max(-0.82, Math.min(0.78, desiredAngle));
        surfer.carveHoldTimer = 0.34;
        surfer.ducking = norm < 0.30;
        surfer.speed = Math.min(1080, surfer.speed + 32);
        spawnSpray(surfer.x - 16 * surfer.facing, surfer.y + 8, 5, '#e0f2fe', 1.1);
    }
}

export function handleBarrelBreakInput(noteStr, bridge) {
    const cleanNote = (noteStr || '').toLowerCase().trim();

    if (gamePhase === 'instructions' && listeningForCalibration) {
        captureCalibrationNote(cleanNote);
        if (bridge?.highlightKey) bridge.highlightKey(noteStr, 250, '#38bdf8');
        return;
    }

    if (gamePhase !== 'surfing') return;

    const letterMatch = cleanNote.match(/^([a-g])/i);
    const playedLetter = letterMatch ? letterMatch[1].toUpperCase() : null;

    const matchedPowerUp = playedLetter ? tryLockOntoPowerUp(playedLetter) : false;

    let norm = 0.5;
    if (assignedUpNote && cleanNote === assignedUpNote) {
        norm = 0.94;
    } else if (assignedDownNote && cleanNote === assignedDownNote) {
        norm = 0.06;
    } else if (assignedUpNote && assignedDownNote) {
        const p = noteToPitch(cleanNote);
        const pDown = noteToPitch(assignedDownNote);
        const pUp = noteToPitch(assignedUpNote);
        if (p !== null && pDown !== null && pUp !== null && pUp !== pDown) {
            norm = Math.max(0, Math.min(1, (p - pDown) / (pUp - pDown)));
        }
    } else {
        const state = bridge?.getState ? bridge.getState() : null;
        const layout = state?.keyLayout;

        if (Array.isArray(layout) && layout.length > 1) {
            const idx = layout.findIndex(k => (k.note || '').toLowerCase().trim() === cleanNote);
            if (idx !== -1) {
                norm = idx / (layout.length - 1);
            } else {
                const p = noteToPitch(cleanNote);
                const firstP = noteToPitch(layout[0].note) ?? 12;
                const lastP = noteToPitch(layout[layout.length - 1].note) ?? 48;
                norm = p !== null ? Math.max(0, Math.min(1, (p - firstP) / Math.max(1, lastP - firstP))) : 0.5;
            }
        } else {
            const pitchNum = noteToPitch(cleanNote);
            if (pitchNum !== null) {
                norm = Math.max(0, Math.min(1, (pitchNum - 12) / 36));
            }
        }
    }

    if (!matchedPowerUp) {
        applySteerNormalized(norm);
    }

    // Highlight piano key in its Boomwhacker colour when matched, or directional colour
    const boomColor = playedLetter && BOOMWHACKER_COLORS[playedLetter] ? BOOMWHACKER_COLORS[playedLetter].color : null;
    const keyColor = matchedPowerUp && boomColor ? boomColor : (norm >= 0.55 ? '#38bdf8' : (norm <= 0.3 ? '#facc15' : '#22c55e'));
    if (bridge?.highlightKey) bridge.highlightKey(noteStr, 220, keyColor);
}

function getWaveGeometry(x, W, H, t) {
    const barrelPeak = Math.exp(-Math.pow((x - W * 0.24) / (W * 0.28), 2)) * 22;
    const swell = Math.sin(t * 4.2 + x * 0.0055) * 11 + Math.cos(t * 2.8 - x * 0.004) * 7;
    const lipY = H * 0.26 - barrelPeak + swell;
    const troughY = H * 0.87 + Math.sin(t * 3.5 + x * 0.005) * 6;
    return { lipY, troughY };
}

function computeJudgeScores(ridePts, reason) {
    const rawRating = Math.min(9.9, Math.max(1.2, (ridePts / 650) + (reason === 'HEAT COMPLETE!' ? 1.5 : 0)));
    const scores = [];
    for (let i = 0; i < 5; i++) {
        const jitter = (Math.random() - 0.5) * 0.8;
        const val = Math.max(0.5, Math.min(10.0, rawRating + jitter));
        scores.push(val.toFixed(1));
    }
    return scores;
}

function triggerWipeout(reason) {
    if (gamePhase !== 'surfing') return;

    if (surfer.hasShield) {
        surfer.hasShield = false;
        surfer.speed = 760;
        surfer.facing = 1;
        surfer.vx = 200;
        playSurfSfx('powerup');
        spawnSpray(surfer.x, surfer.y, 24, '#38bdf8', 1.8);
        addCallout(surfer.x, surfer.y - 32, '🛡️ SHIELD SAVED YOU!', '#38bdf8');
        return;
    }

    gamePhase = 'wipeout';
    stopSurfMusic();
    wipeoutTimer = 1.6;
    wipeoutReason = reason;
    lives--;

    playSurfSfx('wipeout');
    playErrorClackSound();
    spawnSpray(surfer.x, surfer.y, 30, '#ffffff', 1.9);

    const finalizedRide = Math.floor(currentRideScore);
    totalScore += finalizedRide;
    bestRideScore = Math.max(bestRideScore, finalizedRide);
    judgeScores = computeJudgeScores(finalizedRide, reason);
}

function finishHeat(bridge) {
    gamePhase = 'gameover';
    stopSurfMusic();
    const finalizedRide = Math.floor(currentRideScore);
    totalScore += finalizedRide;
    bestRideScore = Math.max(bestRideScore, finalizedRide);
    judgeScores = computeJudgeScores(bestRideScore, 'HEAT COMPLETE!');

    setTimeout(() => {
        if (bridge && bridge.getActiveMiniGame() === 'barrelBreak') {
            stopBarrelBreak();
            const avgJudge = (judgeScores.reduce((a, b) => a + parseFloat(b), 0) / judgeScores.length).toFixed(1);
            bridge.finishCustomMiniGame(
                'Barrel Break',
                totalScore,
                `Total Heat Score: <span style="color:#facc15; font-size:1.45rem; font-weight:900;">${totalScore}</span><br>` +
                `Best Wave: <span style="color:#38bdf8; font-weight:800;">${bestRideScore} pts</span> • Judges Avg: <span style="color:#22c55e; font-weight:800;">${avgJudge}/10</span>`,
                () => startBarrelBreak(bridge)
            );
        }
    }, 1200);
}

function gameLoop(now, bridge) {
    if (bridge.getActiveMiniGame() !== 'barrelBreak') {
        stopBarrelBreak();
        return;
    }

    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;

    const canvas = document.getElementById('waterfall-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;

    wavePhase += dt;

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 420 * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = callouts.length - 1; i >= 0; i--) {
        const c = callouts[i];
        c.y -= 55 * dt;
        c.life -= dt;
        if (c.life <= 0) callouts.splice(i, 1);
    }

    if (gamePhase === 'surfing') {
        timeRemaining = Math.max(0, timeRemaining - dt);
        if (timeRemaining <= 0) {
            finishHeat(bridge);
        }

        if (heldKeys.has('arrowup')) {
            surfer.targetAngle = Math.max(-0.82, surfer.targetAngle - 2.6 * dt);
            surfer.carveHoldTimer = 0.15;
            if (surfer.airborne) surfer.angularVel = Math.max(-9.5, surfer.angularVel - 16 * dt);
        } else if (heldKeys.has('arrowdown')) {
            surfer.targetAngle = Math.min(0.78, surfer.targetAngle + 2.6 * dt);
            surfer.carveHoldTimer = 0.15;
            surfer.ducking = true;
            if (surfer.airborne) surfer.angularVel = Math.min(9.5, surfer.angularVel + 16 * dt);
        }
        if (heldKeys.has('arrowleft')) {
            turnSurferDirection(-1);
        } else if (heldKeys.has('arrowright')) {
            turnSurferDirection(1);
        }

        const { lipY, troughY } = getWaveGeometry(surfer.x, W, H, wavePhase);

        // =====================================================================
        // 1. HALVED-AGAIN GENTLE GLIDE TO BOOMWHACKER POWER-UP (~205 px/s)
        // =====================================================================
        if (surfer.dashTarget && !surfer.dashTarget.collected && surfer.dashTimer > 0) {
            surfer.dashTimer -= dt;
            const target = surfer.dashTarget;
            const dx = target.x - surfer.x;
            const dy = target.y - surfer.y;
            const dist = Math.hypot(dx, dy);

            surfer.facing = dx < -10 ? -1 : 1;
            const desiredAngle = Math.atan2(dy, Math.max(60, Math.abs(dx))) * 0.65;
            surfer.angle += (desiredAngle - surfer.angle) * Math.min(1, dt * 8);
            surfer.targetAngle = surfer.angle;
            spawnSpray(surfer.x - 10 * surfer.facing, surfer.y, 1, target.color, 1.2);

            if (dist < 38) {
                surfer.x = target.x;
                surfer.y = target.y;
                collectPowerUp(target);
            } else {
                const glideSpeed = 205; // Halved again from 410 for slow, readable progression
                const desiredVx = (dx / dist) * glideSpeed;
                const desiredVy = (dy / dist) * glideSpeed;
                surfer.vx += (desiredVx - surfer.vx) * Math.min(1, dt * 8);
                surfer.vy += (desiredVy - surfer.vy) * Math.min(1, dt * 8);
                surfer.x += surfer.vx * dt;
                surfer.y += surfer.vy * dt;
            }
        } else {
            surfer.dashTarget = null;

            // =================================================================
            // 2. AIRBORNE PARABOLIC ARC & FORGIVING LANDING
            // =================================================================
            if (surfer.airborne) {
                surfer.airTime += dt;
                const prevAngle = surfer.angle;
                surfer.angle += surfer.angularVel * dt;
                surfer.angularVel *= Math.pow(0.22, dt);
                surfer.airRotation += Math.abs(surfer.angle - prevAngle);

                surfer.vy += 880 * dt;
                surfer.y += surfer.vy * dt;
                surfer.vx += (((surfer.speed - 620) * 0.45 * surfer.facing) - surfer.vx) * Math.min(1, dt * 6);
                surfer.x += surfer.vx * dt;

                if (surfer.y >= lipY + 6 && surfer.vy > 0) {
                    surfer.airborne = false;
                    surfer.y = lipY + 8;

                    let normAngle = ((surfer.angle + Math.PI) % (Math.PI * 2) + (Math.PI * 2)) % (Math.PI * 2) - Math.PI;

                    if (normAngle >= -0.85 && normAngle <= 2.65) {
                        const fullSpins = Math.floor((surfer.airRotation + 0.75) / (Math.PI * 2));
                        const airPts = Math.round((250 + fullSpins * 450 + surfer.airTime * 220) * surfer.comboMult);
                        currentRideScore += airPts;
                        surfer.comboMult = Math.min(8, surfer.comboMult + 1);
                        surfer.speed = Math.min(1100, surfer.speed + 140);

                        surfer.angle = 0.22;
                        surfer.targetAngle = 0.14;
                        surfer.angularVel = 0;
                        surfer.vy = Math.min(260, surfer.vy * 0.45);

                        playSurfSfx('land');
                        spawnSpray(surfer.x, surfer.y + 10, 20, '#ffffff', 1.7);
                        const label = fullSpins >= 2
                            ? `🔥 ${fullSpins * 360}° MEGA AIR! +${airPts}`
                            : (fullSpins === 1 ? `🌀 360° AERIAL! +${airPts}` : `✈️ CLEAN RE-ENTRY! +${airPts}`);
                        addCallout(surfer.x, surfer.y - 28, label, '#22c55e');
                    } else {
                        triggerWipeout('LANDED UPSIDE DOWN!');
                    }
                }
            } else {
                // =============================================================
                // 3. BIDIRECTIONAL WAVE-FACE SURFING (FORWARD & BACKWARDS INTO BARREL)
                // =============================================================
                if (surfer.carveHoldTimer > 0) {
                    surfer.carveHoldTimer -= dt;
                } else {
                    surfer.targetAngle += (0.05 - surfer.targetAngle) * Math.min(1, dt * 3.8);
                    surfer.ducking = false;
                }

                if (surfer.facing === -1) {
                    if (surfer.reverseHoldTimer > 0) {
                        surfer.reverseHoldTimer -= dt;
                    } else if (!heldKeys.has('arrowleft')) {
                        if (!surfer.inBarrel) {
                            surfer.facing = 1;
                        }
                    }
                }

                surfer.angle += (surfer.targetAngle - surfer.angle) * Math.min(1, dt * 11.5);

                const desiredVy = Math.sin(surfer.angle) * surfer.speed * 1.12;
                surfer.vy += (desiredVy - surfer.vy) * Math.min(1, dt * 9.5);
                surfer.y += surfer.vy * dt;

                surfer.speed += (Math.sin(surfer.angle) * 360 - 70) * dt;
                surfer.speed = Math.max(400, Math.min(1080, surfer.speed));

                let targetX;
                if (surfer.facing === -1) {
                    targetX = W * 0.22;
                } else {
                    targetX = W * 0.24 + ((surfer.speed - 400) / 680) * (W * 0.48);
                }

                const desiredVx = (targetX - surfer.x) * (surfer.facing === -1 ? 3.4 : 4.0);
                surfer.vx += (desiredVx - surfer.vx) * Math.min(1, dt * 7.5);
                surfer.x += surfer.vx * dt;
                surfer.x = Math.max(foamX + 8, Math.min(W * 0.82, surfer.x));

                if (surfer.y > troughY - 12) {
                    const depth = surfer.y - (troughY - 12);
                    surfer.vy -= depth * 28 * dt;
                    if (surfer.targetAngle > 0) surfer.targetAngle *= Math.pow(0.1, dt);
                }
                if (surfer.y > troughY - 4) {
                    surfer.y = troughY - 4;
                    if (surfer.vy > 0) surfer.vy = 0;
                }

                if (surfer.y < lipY - 4) {
                    if (surfer.speed >= 520 && surfer.angle < -0.14) {
                        surfer.airborne = true;
                        surfer.airRotation = 0;
                        surfer.airTime = 0;
                        surfer.inBarrel = false;
                        surfer.vy = -Math.max(440, Math.abs(surfer.vy) * 0.92);
                        surfer.angularVel = surfer.angle * 3.5;
                        playSurfSfx('launch');
                        spawnSpray(surfer.x, lipY, 16, '#ffffff', 1.6);
                        addCallout(surfer.x, lipY - 22, '🚀 LIP LAUNCH!', '#38bdf8');
                    } else {
                        triggerWipeout('STALLED OVER THE LIP!');
                    }
                }

                const barrelZoneY = lipY + (troughY - lipY) * 0.48;
                const inPocketX = surfer.x < W * 0.42;
                if (!surfer.airborne && surfer.y <= barrelZoneY && inPocketX) {
                    surfer.inBarrel = true;
                    surfer.barrelTime += dt;
                    const switchBonusMult = surfer.facing === -1 ? 1.5 : 1.0;
                    const tickPts = 300 * dt * surfer.comboMult * switchBonusMult;
                    currentRideScore += tickPts;
                    if (Math.floor((surfer.barrelTime - dt) * 2.2) < Math.floor(surfer.barrelTime * 2.2)) {
                        playSurfSfx('barrel');
                        const modeLabel = surfer.facing === -1 ? '🔄 SWITCH BARREL!' : '🌊 TUBE RIDE!';
                        addCallout(surfer.x + 15, surfer.y - 24, `${modeLabel} x${surfer.comboMult}`, '#facc15');
                    }
                } else {
                    if (surfer.inBarrel && surfer.barrelTime >= 0.7) {
                        const exitBonus = Math.round(surfer.barrelTime * 280);
                        currentRideScore += exitBonus;
                        surfer.comboMult = Math.min(8, surfer.comboMult + 1);
                        addCallout(surfer.x, surfer.y - 30, `🤙 CLEAN TUBE EXIT! +${exitBonus}`, '#4ade80');
                    }
                    surfer.inBarrel = false;
                    surfer.barrelTime = 0;
                }

                if (Math.abs(surfer.angle) > 0.22 && Math.random() < 0.75) {
                    spawnSpray(surfer.x - 14 * surfer.facing, surfer.y + 8, 1, '#f8fafc', 1.1);
                    currentRideScore += 55 * dt;
                }
            }
        }

        foamX = W * 0.11 + Math.sin(wavePhase * 4.8) * 12;
        if (surfer.x <= foamX + 4 && !surfer.airborne && !surfer.dashTarget && !surfer.inBarrel) {
            triggerWipeout('CAUGHT IN THE WHITEWATER!');
        }

        // =====================================================================
        // SPAWN & UPDATE BOOMWHACKER MUSICAL NOTE POWER-UPS
        // =====================================================================
        powerUpTimer -= dt;
        if (powerUpTimer <= 0) {
            powerUpTimer = 1.65 + Math.random() * 0.85;
            const letter = POWERUP_LETTERS[Math.floor(Math.random() * POWERUP_LETTERS.length)];
            const pType = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
            const boom = BOOMWHACKER_COLORS[letter];
            const { lipY: spawnLip, troughY: spawnTrough } = getWaveGeometry(W, W, H, wavePhase);

            const yBand = Math.random();
            const py = yBand < 0.25
                ? Math.max(46, spawnLip - 26)
                : Math.round(spawnLip + 28 + Math.random() * (spawnTrough - spawnLip - 52));

            powerUps.push({
                x: W + 36,
                y: py,
                vx: -(370 + Math.random() * 110),
                letter,
                kind: pType.kind,
                label: pType.label,
                color: boom.color,
                glow: boom.glow,
                pulse: Math.random() * Math.PI * 2,
                locked: false,
                collected: false
            });
        }

        for (let i = powerUps.length - 1; i >= 0; i--) {
            const p = powerUps[i];
            p.x += p.vx * dt;
            p.pulse += dt * 9;

            if (!p.collected && Math.hypot(surfer.x - p.x, surfer.y - p.y) < 40) {
                collectPowerUp(p);
            }
            if (p.collected || p.x < -60) {
                powerUps.splice(i, 1);
            }
        }

        // =====================================================================
        // SPAWN & UPDATE SEAGULLS & SHARKS
        // =====================================================================
        hazardTimer -= dt;
        if (hazardTimer <= 0) {
            hazardTimer = 2.15 + Math.random() * 1.25;
            if (Math.random() < 0.55) {
                seagulls.push({
                    x: W + 30,
                    y: Math.round(H * 0.14 + Math.random() * 42),
                    vx: -(360 + Math.random() * 110),
                    flap: Math.random() * Math.PI * 2,
                    hit: false
                });
            } else {
                sharks.push({
                    x: W + 30,
                    y: Math.round(H * 0.78 + Math.random() * 22),
                    vx: -(370 + Math.random() * 110)
                });
            }
        }

        for (let i = seagulls.length - 1; i >= 0; i--) {
            const g = seagulls[i];
            g.x += g.vx * dt;
            g.flap += dt * 22;
            if (!g.hit && Math.hypot(surfer.x - g.x, surfer.y - g.y) < 38) {
                g.hit = true;
                const gullBonus = 350 * surfer.comboMult;
                currentRideScore += gullBonus;
                playSurfSfx('land');
                addCallout(g.x, g.y - 16, `🕊️ SEAGULL TAP! +${gullBonus}`, '#facc15');
            }
            if (g.x < -50) seagulls.splice(i, 1);
        }

        for (let i = sharks.length - 1; i >= 0; i--) {
            const s = sharks[i];
            s.x += s.vx * dt;
            if (!surfer.airborne && !surfer.dashTarget && Math.hypot(surfer.x - s.x, surfer.y - s.y) < 19) {
                triggerWipeout('SHARK ENCOUNTER!');
                break;
            }
            if (s.x < -50) sharks.splice(i, 1);
        }
    } else if (gamePhase === 'wipeout') {
        wipeoutTimer -= dt;
        if (wipeoutTimer <= 0) {
            if (lives <= 0) {
                finishHeat(bridge);
            } else {
                resetSurferRun();
                gamePhase = 'surfing';
                startSurfMusic();
            }
        }
    }

    // =========================================================================
    // RENDER MULTI-LAYERED CURLING BARREL WAVE, POWER-UPS & SURFER
    // =========================================================================
    renderOceanScene(ctx, W, H, wavePhase);

    if (surfer.dashTarget && !surfer.dashTarget.collected) {
        ctx.save();
        ctx.strokeStyle = surfer.dashTarget.color;
        ctx.lineWidth = 4;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(surfer.x, surfer.y);
        ctx.lineTo(surfer.dashTarget.x, surfer.dashTarget.y);
        ctx.stroke();
        ctx.restore();
    }

    drawPowerUps(ctx, powerUps);
    drawSurferSprite(ctx, surfer, wavePhase, gamePhase === 'wipeout');
    drawCurlingBarrelForeground(ctx, W, H, wavePhase, surfer.inBarrel);

    particles.forEach(p => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });

    callouts.forEach(c => {
        ctx.save();
        ctx.globalAlpha = Math.min(1, c.life);
        ctx.font = '900 16px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(c.text, c.x + 1.5, c.y + 1.5);
        ctx.fillStyle = c.color;
        ctx.fillText(c.text, c.x, c.y);
        ctx.restore();
    });

    renderSurfHUD(ctx, W, H);

    if (gamePhase === 'wipeout') {
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.76)';
        ctx.fillRect(W / 2 - 220, H * 0.28, 440, 145);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.strokeRect(W / 2 - 220, H * 0.28, 440, 145);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#ef4444';
        ctx.font = '900 24px -apple-system, sans-serif';
        ctx.fillText(`WIPEOUT! ${wipeoutReason}`, W / 2, H * 0.28 + 34);

        ctx.fillStyle = '#f8fafc';
        ctx.font = '800 13px -apple-system, sans-serif';
        ctx.fillText('OFFICIAL SURF JUDGES PANEL', W / 2, H * 0.28 + 60);

        judgeScores.forEach((sc, idx) => {
            const cardX = W / 2 - 175 + idx * 72;
            const cardY = H * 0.28 + 74;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(cardX, cardY, 62, 46);
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2;
            ctx.strokeRect(cardX, cardY, 62, 46);

            ctx.fillStyle = '#0f172a';
            ctx.font = '900 18px monospace';
            ctx.fillText(sc, cardX + 31, cardY + 29);
        });
        ctx.restore();
    }

    if (gamePhase !== 'gameover') {
        animFrameId = requestAnimationFrame((t) => gameLoop(t, bridge));
    }
}

// =========================================================================
// MULTI-LAYERED CURLING WAVE & SCENE RENDERERS
// =========================================================================
function renderOceanScene(ctx, W, H, t) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.34);
    skyGrad.addColorStop(0, '#0f172a');
    skyGrad.addColorStop(0.38, '#701a75');
    skyGrad.addColorStop(0.75, '#e11d48');
    skyGrad.addColorStop(1, '#fb923c');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H * 0.36);

    const sunX = W * 0.78;
    const sunY = H * 0.19;
    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
    ctx.fillStyle = '#fde047';
    ctx.fill();
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(sunX - 46, sunY + 8, 92, 4);
    ctx.fillRect(sunX - 46, sunY + 18, 92, 5);
    ctx.fillRect(sunX - 46, sunY + 29, 92, 6);
    ctx.restore();

    ctx.fillStyle = '#0c4a6e';
    ctx.fillRect(0, H * 0.25, W, H * 0.08);

    const waveGrad = ctx.createLinearGradient(0, H * 0.18, 0, H);
    waveGrad.addColorStop(0, '#5eead4');
    waveGrad.addColorStop(0.18, '#06b6d4');
    waveGrad.addColorStop(0.55, '#0284c7');
    waveGrad.addColorStop(0.88, '#0369a1');
    waveGrad.addColorStop(1, '#082f49');

    ctx.fillStyle = waveGrad;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 16) {
        const { lipY } = getWaveGeometry(x, W, H, t);
        ctx.lineTo(x, lipY);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.strokeStyle = 'rgba(204, 251, 241, 0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let x = foamX; x <= W; x += 16) {
        const { lipY } = getWaveGeometry(x, W, H, t);
        if (x === foamX) ctx.moveTo(x, lipY + 2);
        else ctx.lineTo(x, lipY + 2);
    }
    ctx.stroke();
    ctx.restore();

    const barrelWidth = W * 0.40;
    const { lipY: pocketLipY, troughY: pocketTroughY } = getWaveGeometry(barrelWidth * 0.45, W, H, t);

    ctx.save();
    const cavernGrad = ctx.createLinearGradient(foamX, pocketLipY, barrelWidth, pocketTroughY);
    cavernGrad.addColorStop(0, 'rgba(8, 47, 73, 0.88)');
    cavernGrad.addColorStop(0.55, 'rgba(14, 116, 144, 0.55)');
    cavernGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');

    ctx.fillStyle = cavernGrad;
    ctx.beginPath();
    ctx.moveTo(foamX, pocketLipY + 4);
    ctx.quadraticCurveTo(barrelWidth * 0.85, pocketLipY + 12, barrelWidth, pocketLipY + (pocketTroughY - pocketLipY) * 0.58);
    ctx.quadraticCurveTo(barrelWidth * 0.45, pocketTroughY * 0.86, foamX, pocketTroughY - 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.save();
    for (let row = 0; row < 7; row++) {
        const frac = (row + 1) / 8;
        ctx.strokeStyle = row % 2 === 0 ? 'rgba(204, 251, 241, 0.24)' : 'rgba(14, 116, 144, 0.28)';
        ctx.lineWidth = row % 2 === 0 ? 2.2 : 3.0;
        ctx.beginPath();
        for (let x = foamX; x <= W; x += 24) {
            const { lipY, troughY } = getWaveGeometry(x, W, H, t);
            const wallH = troughY - lipY;
            const suctionLift = Math.exp(-Math.pow((x - W * 0.28) / (W * 0.24), 2)) * (18 * (1 - frac));
            const ripple = Math.sin(x * 0.024 + t * 18 + row * 1.4) * 3.5;
            const wy = lipY + wallH * frac - suctionLift + ripple;
            if (x === foamX) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
        }
        ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.fillStyle = 'rgba(240, 249, 255, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 24) {
        const { troughY } = getWaveGeometry(x, W, H, t);
        const chop = Math.sin(x * 0.05 + t * 16) * 4;
        ctx.lineTo(x, troughY + chop);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    seagulls.forEach(g => {
        if (g.hit) return;
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        const wingY = Math.sin(g.flap) * 8;
        ctx.beginPath();
        ctx.moveTo(-12, wingY);
        ctx.quadraticCurveTo(-5, -6, 0, 0);
        ctx.quadraticCurveTo(5, -6, 12, wingY);
        ctx.stroke();
        ctx.restore();
    });

    sharks.forEach(s => {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(-14, 6);
        ctx.quadraticCurveTo(-4, -18, 10, -20);
        ctx.quadraticCurveTo(6, -4, 14, 6);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 6, 18, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    });
}

function drawCurlingBarrelForeground(ctx, W, H, t, isSurferInside) {
    const barrelSpan = W * 0.42;
    const { lipY } = getWaveGeometry(barrelSpan * 0.45, W, H, t);

    ctx.save();

    ctx.globalAlpha = isSurferInside ? 0.56 : 0.90;
    const hoodGrad = ctx.createLinearGradient(foamX, lipY - 14, barrelSpan, lipY + 62);
    hoodGrad.addColorStop(0, '#f0fdfa');
    hoodGrad.addColorStop(0.35, '#5eead4');
    hoodGrad.addColorStop(0.75, '#06b6d4');
    hoodGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');

    ctx.fillStyle = hoodGrad;
    ctx.beginPath();
    ctx.moveTo(foamX - 18, lipY - 8);
    ctx.bezierCurveTo(
        barrelSpan * 0.48, lipY - 22,
        barrelSpan * 0.92, lipY - 4,
        barrelSpan, lipY + 46
    );
    ctx.bezierCurveTo(
        barrelSpan * 0.72, lipY + 26,
        barrelSpan * 0.35, lipY + 28,
        foamX + 12, lipY + 64
    );
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(foamX + 8, lipY - 4);
    ctx.quadraticCurveTo(barrelSpan * 0.65, lipY - 12, barrelSpan, lipY + 46);
    ctx.stroke();

    ctx.globalAlpha = 1.0;

    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(0, lipY - 12);
    for (let y = lipY - 12; y <= H; y += 14) {
        const billow = Math.sin(y * 0.09 + t * 20) * 18 + Math.cos(y * 0.04 - t * 14) * 14;
        ctx.lineTo(foamX + 16 + billow, y);
    }
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, lipY - 6);
    for (let y = lipY - 6; y <= H; y += 12) {
        const billow = Math.cos(y * 0.11 + t * 24) * 15 + Math.sin(y * 0.05 + t * 16) * 11;
        ctx.lineTo(foamX + 4 + billow, y);
    }
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    for (let y = lipY + 6; y < H - 10; y += 22) {
        const puffX = foamX + 8 + Math.sin(y * 0.13 + t * 22) * 14;
        const radius = 12 + Math.cos(y * 0.2 + t * 18) * 4;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(puffX, y, Math.max(6, radius), 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

function drawPowerUps(ctx, list) {
    list.forEach(p => {
        if (p.collected) return;
        const boom = BOOMWHACKER_COLORS[p.letter] || { color: p.color, glow: p.glow };
        const noteColor = boom.color;
        const r = 22 + Math.sin(p.pulse) * 2.5;

        ctx.save();
        ctx.translate(p.x, p.y);

        // Dark high-contrast orb backing so every Boomwhacker letter pops against the ocean
        ctx.shadowColor = boom.glow;
        ctx.shadowBlur = p.locked ? 24 : 14;
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // Thick Boomwhacker-coloured border ring
        ctx.strokeStyle = noteColor;
        ctx.lineWidth = p.locked ? 4.5 : 3.5;
        ctx.stroke();

        // Bold Boomwhacker-coloured note letter (C=Red, D=Orange, E=Yellow, F=Lt Green, G=Dk Green, A=Violet, B=Pink)
        ctx.shadowBlur = 0;
        ctx.fillStyle = noteColor;
        ctx.font = '900 22px -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.letter, 0, 1);

        // Mini reward pill underneath
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.fillRect(-34, r + 4, 68, 15);
        ctx.fillStyle = noteColor;
        ctx.font = '900 9.5px -apple-system, sans-serif';
        ctx.fillText(p.label, 0, r + 11.5);

        ctx.restore();
    });
}

function selectPoseCell(s, t, isWipeout) {
    const tick = Math.floor(t * 24);
    if (isWipeout) {
        const idx = Math.min(POSE_GRID.wipeout.length - 1, Math.floor((1.6 - wipeoutTimer) * 3.5));
        return POSE_GRID.wipeout[Math.max(0, idx)];
    }
    if (s.airborne) {
        const list = s.airRotation > 1.2 ? POSE_GRID.airSpin : POSE_GRID.airGrab;
        const spinIdx = Math.floor((Math.abs(s.angle) / (Math.PI * 2)) * list.length) % list.length;
        return list[spinIdx];
    }
    if (s.inBarrel) {
        const list = s.barrelTime > 0.7 ? POSE_GRID.deepTube : POSE_GRID.tube;
        return list[tick % list.length];
    }
    if (s.ducking) {
        return POSE_GRID.crouch[tick % POSE_GRID.crouch.length];
    }
    if (s.angle < -0.22) {
        return POSE_GRID.carveUp[tick % POSE_GRID.carveUp.length];
    }
    if (s.angle > 0.25) {
        return POSE_GRID.carveDown[tick % POSE_GRID.carveDown.length];
    }
    return POSE_GRID.cruising[tick % POSE_GRID.cruising.length];
}

function drawSurferSprite(ctx, s, t, isWipeout) {
    ctx.save();
    ctx.translate(s.x, s.y);

    if (s.hasShield && !isWipeout) {
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.fillStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, -6, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
    }

    if (s.facing === -1) {
        ctx.scale(-1, 1);
    }

    if (!s.airborne && !isWipeout) {
        ctx.rotate(s.angle * 0.45);
    }

    if (cleanSpriteCanvas && spriteCellW > 0 && spriteCellH > 0) {
        const [col, row] = selectPoseCell(s, t, isWipeout);
        const labelCropTop = spriteCellH * 0.22;
        const sx = col * spriteCellW + 2;
        const sy = row * spriteCellH + labelCropTop;
        const sw = spriteCellW - 4;
        const sh = spriteCellH - labelCropTop - 2;

        const drawW = 72;
        const drawH = 56;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(cleanSpriteCanvas, sx, sy, sw, sh, -drawW / 2, -drawH * 0.72, drawW, drawH);
    } else {
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.ellipse(0, 6, 26, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ec4899';
        ctx.fillRect(-6, -20, 12, 15);
    }

    ctx.restore();
}

function renderSurfHUD(ctx, W, H) {
    ctx.save();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.beginPath();
    ctx.roundRect(12, 10, 295, 48, 10);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#facc15';
    ctx.font = '900 15px monospace';
    ctx.fillText(`HEAT PTS: ${String(totalScore + Math.floor(currentRideScore)).padStart(5, '0')}`, 22, 29);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 11px -apple-system, sans-serif';
    const shieldTag = surfer.hasShield ? ' • 🛡️ SHIELD' : '';
    const stanceTag = surfer.facing === -1 ? ' • 🔄 SWITCH' : '';
    ctx.fillText(`WAVE: +${Math.floor(currentRideScore)} (x${surfer.comboMult})${shieldTag}${stanceTag}`, 22, 47);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.beginPath();
    ctx.roundRect(W - 215, 10, 203, 48, 10);
    ctx.fill();

    ctx.textAlign = 'right';
    ctx.fillStyle = timeRemaining <= 10 ? '#ef4444' : '#ffffff';
    ctx.font = '900 15px monospace';
    ctx.fillText(`TIME: ${timeRemaining.toFixed(1)}s`, W - 22, 29);

    const boardsDisplay = '🏄'.repeat(Math.max(0, lives)) + '✖️'.repeat(Math.max(0, MAX_LIVES - lives));
    ctx.font = '13px sans-serif';
    ctx.fillText(`BOARDS: ${boardsDisplay}`, W - 22, 48);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.fillRect(W / 2 - 300, H - 24, 600, 20);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '800 11px -apple-system, sans-serif';
    const upLabel = assignedUpNote ? assignedUpNote.toUpperCase() : 'HIGH';
    const downLabel = assignedDownNote ? assignedDownNote.toUpperCase() : 'LOW';
    ctx.fillText(`BOOMWHACKER NOTES = POWER-UP GLIDE  •  ${upLabel} = UP/FWD  •  ${downLabel} = DOWN/BARREL`, W / 2, H - 10);

    ctx.restore();
}
