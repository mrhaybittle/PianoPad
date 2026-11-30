import { state } from './state.js';
import { ONE_BAR_PATTERNS, generate16BarPattern } from './patterns.js';
import { initAudio } from './audio.js';
import { resizeCanvas, drawSheetMusic } from './canvas.js';
import { initMIDI, startCalibration } from './midi.js';
import { exportComposedBeatWav, exportComposedBeatMidi } from './export.js';
import { playBeat, stopBeat, togglePause, triggerPadHit, advanceStep } from './engine.js';
import { initComposerEvents } from './composer.js';
import {
    initBarGrid,
    buildDrumPads,
    updateBarTimeline,
    updateMetronomeVisual,
    setMetronomeState,
    setHiHatActiveMode,
    updateExportButtonsVisibility,
    updateStepStatusUI,
    updateBossHud
} from './ui.js';

const speedSlider = document.getElementById('speed-slider');
const speedLabel = document.getElementById('speed-label');
const songSelect = document.getElementById('song-select');
const statusEl = document.getElementById('status');
const btnMetro = document.getElementById('btn-metro');
const btnCompose = document.getElementById('btn-compose');
const btnExportWav = document.getElementById('btn-export-wav');
const btnExportMidi = document.getElementById('btn-export-midi');
const tokenCountEl = document.getElementById('token-count');

const btnCallResp = document.getElementById('btn-call-resp');
const btnBpmRamp = document.getElementById('btn-bpm-ramp');
const btnBoss = document.getElementById('btn-boss');
const btnShop = document.getElementById('btn-shop');
const shopModal = document.getElementById('shop-modal');
const bossHud = document.getElementById('boss-hud');

// Hi-hat toggles
document.getElementById('pill-open').addEventListener('click', () => setHiHatActiveMode('open'));
document.getElementById('pill-closed').addEventListener('click', () => setHiHatActiveMode('closed'));

// Metronome
btnMetro.addEventListener('click', () => {
    setMetronomeState(!state.isMetronomeEnabled);
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
        e.preventDefault();
        initAudio();
        if (!state.isPlaying) {
            playBeat();
        } else if (state.isStepMode) {
            advanceStep();
        }
    }
});

// Modes & Shop
btnCallResp.addEventListener('click', () => {
    state.isCallResponseMode = !state.isCallResponseMode;
    btnCallResp.classList.toggle('btn-mode-toggle-active', state.isCallResponseMode);
    if (state.isCallResponseMode) statusEl.textContent = "CALL & RESPONSE MODE: Listen bar 1, play bar 2!";
});

btnBpmRamp.addEventListener('click', () => {
    state.isBpmRampMode = !state.isBpmRampMode;
    btnBpmRamp.classList.toggle('btn-mode-toggle-active', state.isBpmRampMode);
    if (state.isBpmRampMode) statusEl.textContent = "BPM RAMP UP: +5 BPM awarded for clean 16-bar runs!";
});

btnBoss.addEventListener('click', () => {
    state.isBossMode = !state.isBossMode;
    bossHud.classList.toggle('active', state.isBossMode);
    if (state.isBossMode) {
        state.playerHp = 100;
        state.bossHp = 500;
        updateBossHud(stopBeat);
        setMetronomeState(true);
        statusEl.textContent = "RHYTHM BOSS BATTLE! Hit notes to damage the Groove Monster!";
    }
});

btnShop.addEventListener('click', () => shopModal.classList.add('open'));
document.getElementById('btn-shop-close').addEventListener('click', () => shopModal.classList.remove('open'));

document.getElementById('btn-buy-808').addEventListener('click', () => {
    if (state.rhythmTokens >= 50 && !state.unlockedKits.includes('808')) {
        state.rhythmTokens -= 50;
        state.unlockedKits.push('808');
        tokenCountEl.textContent = state.rhythmTokens;
    }
    if (state.unlockedKits.includes('808')) {
        state.equippedKitSound = '808';
        statusEl.textContent = "Equipped 808 Electronic Trap Kit!";
        shopModal.classList.remove('open');
    }
});

document.getElementById('btn-buy-chip').addEventListener('click', () => {
    if (state.rhythmTokens >= 100 && !state.unlockedKits.includes('chiptune')) {
        state.rhythmTokens -= 100;
        state.unlockedKits.push('chiptune');
        tokenCountEl.textContent = state.rhythmTokens;
    }
    if (state.unlockedKits.includes('chiptune')) {
        state.equippedKitSound = 'chiptune';
        statusEl.textContent = "Equipped Chiptune 8-Bit Kit!";
        shopModal.classList.remove('open');
    }
});

btnCompose.addEventListener('click', () => {
    state.isComposeMode = !state.isComposeMode;
    if (state.isComposeMode) {
        btnCompose.textContent = 'Compose: ON';
        btnCompose.classList.add('btn-compose-active');
        if (state.isGameMode) { state.isGameMode = false; document.getElementById('btn-game').classList.remove('btn-game-active'); }
        if (state.isStepMode) { state.isStepMode = false; document.getElementById('btn-step').classList.remove('btn-step-active'); }
        stopBeat();
        songSelect.value = "Custom Composed Beat";
        state.activeConfig = ONE_BAR_PATTERNS["Custom Composed Beat"];
        statusEl.textContent = "Click and Drag the DRUM parts below to the Sheet Music";
        updateExportButtonsVisibility();
        drawSheetMusic(0);
    } else {
        btnCompose.textContent = 'Compose';
        btnCompose.classList.remove('btn-compose-active');
        statusEl.textContent = "Compose Mode OFF.";
        updateExportButtonsVisibility();
        drawSheetMusic(0);
    }
});

btnExportWav.addEventListener('click', () => exportComposedBeatWav(statusEl));
btnExportMidi.addEventListener('click', () => exportComposedBeatMidi(statusEl));

document.getElementById('btn-game').addEventListener('click', () => {
    state.isGameMode = !state.isGameMode;
    const btn = document.getElementById('btn-game');
    if (state.isGameMode) {
        btn.textContent = 'Game Mode: ON';
        btn.classList.add('btn-game-active');
        if (state.isStepMode) { state.isStepMode = false; document.getElementById('btn-step').classList.remove('btn-step-active'); }
        if (state.isComposeMode) {
            state.isComposeMode = false;
            btnCompose.textContent = 'Compose';
            btnCompose.classList.remove('btn-compose-active');
            updateExportButtonsVisibility();
        }
        setMetronomeState(true);
        statusEl.textContent = "GAME MODE ACTIVE! Press Play for Count-In.";
    } else {
        btn.textContent = 'Game Mode: OFF';
        btn.classList.remove('btn-game-active');
        statusEl.textContent = "Game Mode OFF.";
    }
});

document.getElementById('btn-step').addEventListener('click', () => {
    state.isStepMode = !state.isStepMode;
    const btn = document.getElementById('btn-step');
    if (state.isStepMode) {
        btn.classList.add('btn-step-active');
        if (state.isGameMode) { state.isGameMode = false; document.getElementById('btn-game').classList.remove('btn-game-active'); }
        if (state.isComposeMode) {
            state.isComposeMode = false;
            btnCompose.textContent = 'Compose';
            btnCompose.classList.remove('btn-compose-active');
            updateExportButtonsVisibility();
        }
        if (state.isPlaying) updateStepStatusUI();
    } else {
        btn.classList.remove('btn-step-active');
        document.querySelectorAll('.pad-node').forEach(p => p.classList.remove('step-target'));
    }
});

// Transport & Modals
document.getElementById('btn-play').addEventListener('click', playBeat);
document.getElementById('btn-stop').addEventListener('click', stopBeat);
document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-calib-start').addEventListener('click', startCalibration);
document.getElementById('btn-calib-cancel').addEventListener('click', () => {
    state.isCalibrating = false;
    document.getElementById('calib-modal').classList.remove('open');
});
document.getElementById('btn-game-results-close').addEventListener('click', () => {
    document.getElementById('game-results-modal').classList.remove('open');
});

speedSlider.addEventListener('input', () => {
    state.currentBPM = parseInt(speedSlider.value, 10);
    state.speedFactor = state.currentBPM / 100;
    speedLabel.textContent = `${state.currentBPM} BPM`;
});

songSelect.addEventListener('change', (e) => {
    const key = e.target.value;
    if (ONE_BAR_PATTERNS[key]) {
        state.activeConfig = ONE_BAR_PATTERNS[key];
        state.activeSongTimeline = generate16BarPattern(state.activeConfig);
        playBeat();
    }
});

window.addEventListener('resize', () => {
    resizeCanvas();
    drawSheetMusic(0);
});

// Boot Sequence
initBarGrid();
buildDrumPads(triggerPadHit);
resizeCanvas();
initMIDI(triggerPadHit);
initComposerEvents();

const defaultBeatKey = Object.keys(ONE_BAR_PATTERNS)[0];
state.activeConfig = ONE_BAR_PATTERNS[defaultBeatKey];
state.activeSongTimeline = generate16BarPattern(state.activeConfig);
songSelect.value = defaultBeatKey;

drawSheetMusic(0);
updateBarTimeline(0);
updateMetronomeVisual(0);
