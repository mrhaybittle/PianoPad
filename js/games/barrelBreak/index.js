import { initAudio, playErrorClackSound, audioCtx } from '../../audio.js';
import { noteToPitch } from '../../musicTheory.js';

export const gameMeta = {
    title: 'Barrel Break',
    icon: '🏄',
    subtitle: 'California-style wave carving, tubes & 360° airs'
};

let animFrameId = null;
let lastFrameTime = 0;
let gamePhase = 'instructions'; // 'instructions' | 'surfing' | 'wipeout' | 'gameover'

// ============================================================================
// SPRITE SHEET LOADER & CHECKERBOARD TRANSPARENCY CLEANER (12 cols x 7 rows)
// ============================================================================
const SPRITE_COLS = 12;
const SPRITE_ROWS = 7;
let cleanSpriteCanvas = null;
let spriteCellW = 0;
let spriteCellH = 0;

function loadSurferSpriteSheet() {
    const candidates = ['./sprites.png', './image_0.png'];
    let idx = 0;

    const tryNext = () => {
        if (idx >= candidates.length) return;
        const img = new Image();
        img.src = new URL(candidates[idx++], import.meta.url).href;
        img.onload = () => {
            const off = document.createElement('canvas');
            off.width = img.naturalWidth;
            off.height = img.naturalHeight;
            const octx = off.getContext('2d');
            octx.drawImage(img, 0, 0);

            // Strip light-gray/white checkerboard background pixels
            const imgData = octx.getImageData(0, 0, off.width, off.height);
            const d = imgData.data;
            for (let i = 0; i < d.length; i += 4) {
                const r = d[i], g = d[i + 1], b = d[i + 2];
                const isNeutralGrayOrWhite =
                    Math.abs(r - g) < 14 &&
                    Math.abs(g - b) < 14 &&
                    Math.abs(r - b) < 14 &&
                    r >= 170;
                if (isNeutralGrayOrWhite) {
                    d[i + 3] = 0;
                }
            }
            octx.putImageData(imgData, 0, 0);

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

const surfer = {
    x: 260,
    y: 220,
    vy: 0,
    angle: 0,
    targetAngle: 0,
    speed: 220,
    airborne: false,
    airRotation: 0,
    airTime: 0,
    inBarrel: false,
    barrelTime: 0,
    ducking: false,
    comboMult: 1
};

let wavePhase = 0;
let foamX = 95;
let particles = [];
let seagulls = [];
let sharks = [];
let callouts = [];
let hazardTimer = 0;
let bridgeRef = null;

// Direct QWERTY + Arrow key mapping (works even if main.js/miniGames.js is cached)
const PIANO_KEY_ORDER = [
    'z', 's', 'x', 'd', 'c', 'v', 'g', 'b', 'h', 'n', 'j', 'm', ',', 'l', '.',
    'q', '2', 'w', '3', 'e', 'r', '5', 't', '6', 'y', '7', 'u', 'i', '9', 'o', '0', 'p'
];

function handleDirectKeyDown(e) {
    if (gamePhase !== 'surfing') return;

    if (e.key === 'ArrowUp') {
        e.preventDefault();
        applySteerNormalized(0.92);
        return;
    }
    if (e.key === 'ArrowDown') {
        e.preventDefault();
        applySteerNormalized(0.08);
        return;
    }
    if (e.key === 'ArrowRight') {
        e.preventDefault();
        surfer.speed = Math.min(400, surfer.speed + 24);
        return;
    }

    const k = (e.key || '').toLowerCase();
    const idx = PIANO_KEY_ORDER.indexOf(k);
    if (idx !== -1) {
        const norm = idx / (PIANO_KEY_ORDER.length - 1);
        applySteerNormalized(norm);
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
            osc.frequency.setValueAtTime(240, now);
            osc.frequency.exponentialRampToValueAtTime(680, now + 0.22);
            gain.gain.setValueAtTime(0.14, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(now);
            osc.stop(now + 0.25);
        } else if (type === 'land') {
            [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, now + i * 0.045);
                gain.gain.setValueAtTime(0.12, now + i * 0.045);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.22);
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start(now + i * 0.045);
                osc.stop(now + i * 0.045 + 0.24);
            });
        } else if (type === 'barrel') {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(330, now);
            osc.frequency.exponentialRampToValueAtTime(495, now + 0.14);
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(now);
            osc.stop(now + 0.16);
        } else if (type === 'wipeout') {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(175, now);
            osc.frequency.exponentialRampToValueAtTime(38, now + 0.42);
            gain.gain.setValueAtTime(0.22, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(now);
            osc.stop(now + 0.46);
        }
    } catch (e) {}
}

export function stopBarrelBreak() {
    if (animFrameId !== null) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
    }
    gamePhase = 'gameover';
    window.removeEventListener('keydown', handleDirectKeyDown, { capture: true });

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

    timeRemaining = HEAT_DURATION;
    lives = MAX_LIVES;
    totalScore = 0;
    currentRideScore = 0;
    bestRideScore = 0;
    judgeScores = [];
    particles = [];
    seagulls = [];
    sharks = [];
    callouts = [];

    gamePhase = 'instructions';
    showInstructionsPopup(bridge);

    const statusEl = document.getElementById('status');
    if (statusEl) {
        statusEl.textContent = '🏄 Barrel Break: Right keys / Up Arrow carve UP • Left keys / Down Arrow dive DOWN!';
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
            border: 3px solid #38bdf8; border-radius: 16px; padding: 22px 24px;
            color: #ffffff; font-family: -apple-system, sans-serif; z-index: 9999;
            width: 92%; max-width: 450px; box-shadow: 0 22px 50px rgba(0,0,0,0.85);
            text-align: center;
        `;
        document.body.appendChild(popup);
    }

    popup.innerHTML = `
        <div style="font-size: 11px; font-weight: 900; letter-spacing: 2px; color: #facc15; text-transform: uppercase;">California Classic Surf</div>
        <h2 style="margin: 4px 0 12px 0; font-size: 30px; font-weight: 900; color: #38bdf8;">🏄 BARREL BREAK</h2>
        <div style="background: rgba(0,0,0,0.42); padding: 14px; border-radius: 10px; text-align: left; font-size: 13.5px; line-height: 1.55; margin-bottom: 16px; border: 1px solid rgba(255,255,255,0.12);">
            <div style="margin-bottom: 6px;">🎹 <b>HIGH NOTES (Right side / Up Arrow):</b> Carve <b>UP</b> the wave face &amp; launch off the lip!</div>
            <div style="margin-bottom: 6px;">🎹 <b>LOW NOTES (Left side / Down Arrow):</b> Dive <b>DOWN</b> into the trough for speed &amp; duck into the tube!</div>
            <div style="margin-bottom: 6px;">🌀 <b>IN MID-AIR:</b> Tap high/low notes to spin <b>360° / 720°</b>! Land angled <b>DOWN</b> with the wave!</div>
            <div>🦈 <b>HAZARDS:</b> Outrun the crashing foam &amp; dodge sharks!</div>
        </div>
        <button id="btn-start-barrel-break" style="background: linear-gradient(135deg, #f59e0b, #ea580c); color: #ffffff; border: none; padding: 13px; font-size: 17px; font-weight: 900; border-radius: 10px; cursor: pointer; width: 100%; box-shadow: 0 4px 0 #9a3412; text-transform: uppercase;">
            🌊 Paddle Out!
        </button>
    `;
    popup.style.display = 'block';

    document.getElementById('btn-start-barrel-break').onclick = () => {
        popup.style.display = 'none';
        resetSurferRun();
        gamePhase = 'surfing';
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

    surfer.x = Math.round(W * 0.28);
    surfer.y = Math.round(H * 0.56);
    surfer.vy = 0;
    surfer.angle = 0.15;
    surfer.targetAngle = 0.15;
    surfer.speed = 230;
    surfer.airborne = false;
    surfer.airRotation = 0;
    surfer.airTime = 0;
    surfer.inBarrel = false;
    surfer.barrelTime = 0;
    surfer.ducking = false;
    surfer.comboMult = 1;

    currentRideScore = 0;
    judgeScores = [];
    foamX = Math.round(W * 0.11);
    seagulls = [];
    sharks = [];
    hazardTimer = 1.4;
}

function addCallout(x, y, text, color = '#facc15') {
    callouts.push({ x, y, text, color, life: 1.25 });
}

function spawnSpray(x, y, count = 8, color = '#ffffff', speedMult = 1) {
    for (let i = 0; i < count; i++) {
        const ang = Math.PI + (Math.random() - 0.5) * 1.6;
        const spd = (60 + Math.random() * 140) * speedMult;
        particles.push({
            x,
            y,
            vx: Math.cos(ang) * spd - 60,
            vy: Math.sin(ang) * spd - 40,
            size: 2.5 + Math.random() * 3.5,
            color,
            life: 0.7 + Math.random() * 0.4
        });
    }
}

function applySteerNormalized(norm) {
    if (surfer.airborne) {
        if (norm >= 0.5) {
            surfer.targetAngle -= 0.78;
        } else {
            surfer.targetAngle += 0.78;
        }
    } else {
        const steerAngle = (0.5 - norm) * 1.75;
        surfer.targetAngle = Math.max(-0.92, Math.min(0.88, steerAngle));
        surfer.ducking = norm < 0.28;
        surfer.speed = Math.min(395, surfer.speed + 16);
        spawnSpray(surfer.x - 16, surfer.y + 8, 6, '#e0f2fe', 0.9);
    }
}

export function handleBarrelBreakInput(noteStr, bridge) {
    if (gamePhase !== 'surfing') return;

    const cleanNote = (noteStr || '').toLowerCase().trim();
    const state = bridge?.getState ? bridge.getState() : null;
    const layout = state?.keyLayout;

    let norm = 0.5;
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
        if (pitchNum === null) return;
        norm = Math.max(0, Math.min(1, (pitchNum - 12) / 36));
    }

    applySteerNormalized(norm);

    const keyColor = norm >= 0.55 ? '#38bdf8' : (norm <= 0.3 ? '#facc15' : '#22c55e');
    if (bridge?.highlightKey) bridge.highlightKey(noteStr, 220, keyColor);
}

function getWaveGeometry(x, W, H, t) {
    const swell = Math.sin(t * 2.1 + x * 0.006) * 16 + Math.cos(t * 1.3 - x * 0.004) * 10;
    const lipY = Math.round(H * 0.26 + swell);
    const troughY = Math.round(H * 0.84 + Math.sin(t * 1.7 + x * 0.005) * 8);
    return { lipY, troughY };
}

function computeJudgeScores(ridePts, reason) {
    const rawRating = Math.min(9.9, Math.max(1.2, (ridePts / 320) + (reason === 'HEAT COMPLETE!' ? 1.5 : 0)));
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
    gamePhase = 'wipeout';
    wipeoutTimer = 2.3;
    wipeoutReason = reason;
    lives--;

    playSurfSfx('wipeout');
    playErrorClackSound();
    spawnSpray(surfer.x, surfer.y, 28, '#ffffff', 1.6);

    const finalizedRide = Math.floor(currentRideScore);
    totalScore += finalizedRide;
    bestRideScore = Math.max(bestRideScore, finalizedRide);
    judgeScores = computeJudgeScores(finalizedRide, reason);
}

function finishHeat(bridge) {
    gamePhase = 'gameover';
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
    }, 1750);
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
        p.vy += 260 * dt;
        p.life -= dt;
        if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = callouts.length - 1; i >= 0; i--) {
        const c = callouts[i];
        c.y -= 36 * dt;
        c.life -= dt;
        if (c.life <= 0) callouts.splice(i, 1);
    }

    if (gamePhase === 'surfing') {
        timeRemaining = Math.max(0, timeRemaining - dt);
        if (timeRemaining <= 0) {
            finishHeat(bridge);
        }

        const { lipY, troughY } = getWaveGeometry(surfer.x, W, H, wavePhase);

        const prevAngle = surfer.angle;
        surfer.angle += (surfer.targetAngle - surfer.angle) * Math.min(1, dt * 9.5);

        if (surfer.airborne) {
            surfer.airTime += dt;
            surfer.airRotation += Math.abs(surfer.angle - prevAngle);
            surfer.vy += 430 * dt;
            surfer.y += surfer.vy * dt;
            surfer.x += (surfer.speed - 210) * 0.45 * dt;

            if (surfer.y >= lipY + 6 && surfer.vy > 0) {
                surfer.airborne = false;
                surfer.y = lipY + 8;

                let normAngle = surfer.angle % (Math.PI * 2);
                if (normAngle > Math.PI) normAngle -= Math.PI * 2;
                if (normAngle < -Math.PI) normAngle += Math.PI * 2;

                if (normAngle >= -0.35 && normAngle <= 1.25) {
                    const fullSpins = Math.floor((surfer.airRotation + 0.55) / (Math.PI * 2));
                    const airPts = Math.round((150 + fullSpins * 350 + surfer.airTime * 120) * surfer.comboMult);
                    currentRideScore += airPts;
                    surfer.comboMult = Math.min(5, surfer.comboMult + 1);
                    surfer.speed = Math.min(410, surfer.speed + 65);
                    surfer.angle = Math.max(0.15, normAngle);
                    surfer.targetAngle = surfer.angle;

                    playSurfSfx('land');
                    spawnSpray(surfer.x, surfer.y + 10, 18, '#ffffff', 1.3);
                    const label = fullSpins >= 2
                        ? `🔥 ${fullSpins * 360}° MEGA AIR! +${airPts}`
                        : (fullSpins === 1 ? `🌀 360° AERIAL! +${airPts}` : `✈️ CLEAN RE-ENTRY! +${airPts}`);
                    addCallout(surfer.x, surfer.y - 28, label, '#22c55e');
                } else {
                    triggerWipeout('BAD LANDING ANGLE!');
                }
            }
        } else {
            const verticalVel = Math.sin(surfer.angle) * surfer.speed;
            surfer.y += verticalVel * dt;

            surfer.speed += (Math.sin(surfer.angle) * 145 - 38) * dt;
            surfer.speed = Math.max(135, Math.min(400, surfer.speed));

            const targetX = W * 0.16 + ((surfer.speed - 135) / 265) * (W * 0.44);
            surfer.x += (targetX - surfer.x) * Math.min(1, dt * 2.4);
            surfer.x = Math.max(foamX + 18, Math.min(W * 0.78, surfer.x));

            if (surfer.y > troughY - 8) {
                surfer.y = troughY - 8;
                if (surfer.targetAngle > 0) surfer.targetAngle = 0;
            }

            if (surfer.y < lipY - 4) {
                if (surfer.speed >= 215 && surfer.angle < -0.18) {
                    surfer.airborne = true;
                    surfer.airRotation = 0;
                    surfer.airTime = 0;
                    surfer.inBarrel = false;
                    surfer.vy = -Math.max(210, Math.abs(verticalVel) * 1.15);
                    playSurfSfx('launch');
                    spawnSpray(surfer.x, lipY, 14, '#ffffff', 1.2);
                    addCallout(surfer.x, lipY - 22, '🚀 LIP LAUNCH!', '#38bdf8');
                } else {
                    triggerWipeout('STALLED OVER THE LIP!');
                }
            }

            const barrelZoneY = lipY + (troughY - lipY) * 0.36;
            const inPocketX = surfer.x < W * 0.36;
            if (!surfer.airborne && surfer.y <= barrelZoneY && inPocketX) {
                surfer.inBarrel = true;
                surfer.barrelTime += dt;
                const tickPts = 140 * dt * surfer.comboMult;
                currentRideScore += tickPts;
                if (Math.floor((surfer.barrelTime - dt) * 2) < Math.floor(surfer.barrelTime * 2)) {
                    playSurfSfx('barrel');
                    addCallout(surfer.x + 15, surfer.y - 24, `🌊 TUBE RIDE! x${surfer.comboMult}`, '#facc15');
                }
            } else {
                if (surfer.inBarrel && surfer.barrelTime >= 1.2) {
                    const exitBonus = Math.round(surfer.barrelTime * 150);
                    currentRideScore += exitBonus;
                    surfer.comboMult = Math.min(5, surfer.comboMult + 1);
                    addCallout(surfer.x, surfer.y - 30, `🤙 CLEAN TUBE EXIT! +${exitBonus}`, '#4ade80');
                }
                surfer.inBarrel = false;
                surfer.barrelTime = 0;
            }

            if (Math.abs(surfer.angle) > 0.25 && Math.random() < 0.55) {
                spawnSpray(surfer.x - 14, surfer.y + 8, 1, '#f8fafc', 0.65);
                currentRideScore += 22 * dt;
            }
        }

        foamX = W * 0.11 + Math.sin(wavePhase * 2.4) * 16;
        if (surfer.x <= foamX + 14 && !surfer.airborne) {
            triggerWipeout('CAUGHT IN THE WHITEWATER!');
        }

        hazardTimer -= dt;
        if (hazardTimer <= 0) {
            hazardTimer = 2.6 + Math.random() * 1.8;
            if (Math.random() < 0.52) {
                seagulls.push({
                    x: W + 30,
                    y: Math.round(H * 0.14 + Math.random() * 45),
                    vx: -(170 + Math.random() * 70),
                    flap: Math.random() * Math.PI * 2,
                    hit: false
                });
            } else {
                sharks.push({
                    x: W + 30,
                    y: Math.round(H * 0.76 + Math.random() * 26),
                    vx: -(195 + Math.random() * 75)
                });
            }
        }

        for (let i = seagulls.length - 1; i >= 0; i--) {
            const g = seagulls[i];
            g.x += g.vx * dt;
            g.flap += dt * 11;
            if (!g.hit && Math.hypot(surfer.x - g.x, surfer.y - g.y) < 34) {
                g.hit = true;
                const gullBonus = 250 * surfer.comboMult;
                currentRideScore += gullBonus;
                playSurfSfx('land');
                addCallout(g.x, g.y - 16, `🕊️ SEAGULL TAP! +${gullBonus}`, '#facc15');
            }
            if (g.x < -50) seagulls.splice(i, 1);
        }

        for (let i = sharks.length - 1; i >= 0; i--) {
            const s = sharks[i];
            s.x += s.vx * dt;
            if (!surfer.airborne && Math.hypot(surfer.x - s.x, surfer.y - s.y) < 28) {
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
            }
        }
    }

    renderOceanScene(ctx, W, H, wavePhase);
    drawSurferSprite(ctx, surfer, wavePhase, gamePhase === 'wipeout');
    drawCurlingBarrelLip(ctx, W, H, wavePhase, surfer.inBarrel);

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
        ctx.font = '900 15px -apple-system, sans-serif';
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
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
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

function renderOceanScene(ctx, W, H, t) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.34);
    skyGrad.addColorStop(0, '#1e1b4b');
    skyGrad.addColorStop(0.55, '#db2777');
    skyGrad.addColorStop(1, '#f97316');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H * 0.36);

    const sunX = W * 0.78;
    const sunY = H * 0.21;
    ctx.save();
    ctx.beginPath();
    ctx.arc(sunX, sunY, 42, 0, Math.PI * 2);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.fillRect(sunX - 44, sunY + 8, 88, 4);
    ctx.fillRect(sunX - 44, sunY + 18, 88, 5);
    ctx.fillRect(sunX - 44, sunY + 29, 88, 6);
    ctx.restore();

    const waveGrad = ctx.createLinearGradient(0, H * 0.24, 0, H);
    waveGrad.addColorStop(0, '#38bdf8');
    waveGrad.addColorStop(0.35, '#0284c7');
    waveGrad.addColorStop(0.8, '#0369a1');
    waveGrad.addColorStop(1, '#0c4a6e');

    ctx.fillStyle = waveGrad;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 24) {
        const { lipY } = getWaveGeometry(x, W, H, t);
        ctx.lineTo(x, lipY);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.24)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 5; row++) {
        ctx.beginPath();
        const yOffset = 34 + row * 48;
        for (let x = 0; x <= W; x += 32) {
            const { lipY } = getWaveGeometry(x, W, H, t);
            const wy = lipY + yOffset + Math.sin(x * 0.02 + t * 6 + row) * 5;
            if (x === 0) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
        }
        ctx.stroke();
    }

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.22);
    for (let y = H * 0.22; y <= H; y += 16) {
        const puff = Math.sin(y * 0.08 + t * 9) * 14 + Math.cos(y * 0.04 - t * 5) * 10;
        ctx.lineTo(foamX + puff, y);
    }
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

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
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(-14, 6);
        ctx.quadraticCurveTo(-4, -18, 10, -20);
        ctx.quadraticCurveTo(6, -4, 14, 6);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 6, 18, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    });
}

function drawCurlingBarrelLip(ctx, W, H, t, isSurferInside) {
    const barrelSpan = W * 0.38;
    const { lipY } = getWaveGeometry(barrelSpan * 0.5, W, H, t);

    ctx.save();
    ctx.globalAlpha = isSurferInside ? 0.52 : 0.85;
    const curlGrad = ctx.createLinearGradient(0, lipY - 8, 0, lipY + 46);
    curlGrad.addColorStop(0, '#e0f2fe');
    curlGrad.addColorStop(0.5, '#38bdf8');
    curlGrad.addColorStop(1, 'rgba(2, 132, 199, 0)');

    ctx.fillStyle = curlGrad;
    ctx.beginPath();
    ctx.moveTo(foamX - 10, lipY - 6);
    ctx.quadraticCurveTo(barrelSpan * 0.65, lipY - 14, barrelSpan, lipY + 26);
    ctx.quadraticCurveTo(barrelSpan * 0.55, lipY + 14, foamX + 10, lipY + 44);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function selectPoseCell(s, t, isWipeout) {
    const tick = Math.floor(t * 10);
    if (isWipeout) {
        const idx = Math.min(POSE_GRID.wipeout.length - 1, Math.floor((2.3 - wipeoutTimer) * 2.5));
        return POSE_GRID.wipeout[Math.max(0, idx)];
    }
    if (s.airborne) {
        const list = s.airRotation > 1.2 ? POSE_GRID.airSpin : POSE_GRID.airGrab;
        const spinIdx = Math.floor((Math.abs(s.angle) / (Math.PI * 2)) * list.length) % list.length;
        return list[spinIdx];
    }
    if (s.inBarrel) {
        const list = s.barrelTime > 1.0 ? POSE_GRID.deepTube : POSE_GRID.tube;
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
    ctx.roundRect(12, 10, 260, 48, 10);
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
    ctx.fillText(`WAVE: +${Math.floor(currentRideScore)}  (x${surfer.comboMult} COMBO)`, 22, 47);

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

    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(W / 2 - 235, H - 24, 470, 20);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '800 11px -apple-system, sans-serif';
    ctx.fillText('HIGH KEYS = CARVE UP & 360° AIR   •   LOW KEYS = DIVE & BARREL TUBE', W / 2, H - 10);

    ctx.restore();
}
