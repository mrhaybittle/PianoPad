import { state, saveRecords } from './state.js';
import { KEY_TO_DRUM, BOSS_STAGES } from './constants.js';
import { ONE_BAR_PATTERNS, generate16BarPattern } from './patterns.js';
import { initAudio, preloadKitSamples } from './audio.js';
import { resizeCanvas, drawSheetMusic } from './canvas.js';
import { initMIDI, startCalibration, importMidiFile } from './midi.js';
import { exportComposedBeatWav, exportComposedBeatMidi, encodeBeatCode, decodeBeatCode } from './export.js';
import { playBeat, stopBeat, togglePause, triggerPadHit, advanceStep } from './engine.js';
import { initComposerEvents, applyCustomHitsToTimeline } from './composer.js';
import {
    initBarGrid,
    buildDrumPads,
    updateBarTimeline,
    updateMetronomeVisual,
    setMetronomeState,
    setHiHatActiveMode,
    updateExportButtonsVisibility,
    updateStepStatusUI,
    updateBossHud,
    updateSurvivalHud,
    updateRankAndTokensUI,
    applyPadSkin,
    refreshShopUI,
    renderRecordsModal
} from './ui.js';

const speedSlider = document.getElementById('speed-slider');
const speedLabel = document.getElementById('speed-label');
const songSelect = document.getElementById('song-select');
const statusEl = document.getElementById('status');
const btnMetro = document.getElementById('btn-metro');
const kitSoundSelect = document.getElementById('kit-sound-select');
const btnBacking = document.getElementById('btn-backing');
const btnCompose = document.getElementById('btn-compose');
const btnExportWav = document.getElementById('btn-export-wav');
const btnExportMidi = document.getElementById('btn-export-midi');
const btnShareCode = document.getElementById('btn-share-code');
const btnLoadCode = document.getElementById('btn-load-code');

const btnFillZone = document.getElementById('btn-fill-zone');
const btnCallResp = document.getElementById('btn-call-resp');
const btnBpmRamp = document.getElementById('btn-bpm-ramp');
const btnSurvival = document.getElementById('btn-survival');
const btnBoss = document.getElementById('btn-boss');
const btnShop = document.getElementById('btn-shop');
const btnRecords = document.getElementById('btn-records');

const shopModal = document.getElementById('shop-modal');
const recordsModal = document.getElementById('records-modal');
const bossHud = document.getElementById('boss-hud');

// Hi-hat toggles
document.getElementById('pill-open').addEventListener('click', () => setHiHatActiveMode('open'));
document.getElementById('pill-closed').addEventListener('click', () => setHiHatActiveMode('closed'));

// Metronome & Backing Track
btnMetro.addEventListener('click', () => {
    setMetronomeState(!state.isMetronomeEnabled);
});

kitSoundSelect.addEventListener('change', (e) => {
    const chosen = e.target.value;
    state.equippedKitSound = chosen;
    if (!state.unlockedKits.includes(chosen)) {
        state.unlockedKits.push(chosen);
    }
    saveRecords();
    refreshShopUI();
    statusEl.textContent = `Switched Drum Kit Sound to ${chosen.toUpperCase()}!`;
});

btnBacking.addEventListener('click', () => {
    state.isBackingTrackEnabled = !state.isBackingTrackEnabled;
    btnBacking.classList.toggle('btn-metro-active', state.isBackingTrackEnabled);
    btnBacking.textContent = `🎸 Backing: ${state.isBackingTrackEnabled ? 'ON' : 'OFF'}`;
    if (state.isBackingTrackEnabled) {
        statusEl.textContent = "🎸 Backing Synth Bass & Power-Chords ENABLED!";
    }
});

// Keyboard shortcuts (Spacebar + Full QWERTY Drum Kit)
window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

    if (e.code === 'Space') {
        e.preventDefault();
        initAudio();
        if (!state.isPlaying) {
            playBeat();
        } else if (state.isStepMode) {
            advanceStep();
        }
        return;
    }

    const mappedDrum = KEY_TO_DRUM[e.code];
    if (mappedDrum) {
        e.preventDefault();
        triggerPadHit(mappedDrum);
    }
});

// Freestyle Fill Zones
btnFillZone.addEventListener('click', () => {
    state.isFillZoneMode = !state.isFillZoneMode;
    btnFillZone.classList.toggle('btn-mode-toggle-active', state.isFillZoneMode);
    preloadKitSamples('kit1');
initBarGrid();
    state.activeSongTimeline = generate16BarPattern(state.activeConfig, state.isFillZoneMode);
    drawSheetMusic(0);
    if (state.isFillZoneMode) {
        statusEl.textContent = "🔥 FILL ZONES ACTIVE: Bars 4, 8, 12, and 16 are open for freestyle fills!";
    }
});

// Call & Response, BPM Ramp, Survival Mode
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

btnSurvival.addEventListener('click', () => {
    state.isSurvivalMode = !state.isSurvivalMode;
    btnSurvival.classList.toggle('btn-survival-active', state.isSurvivalMode);
    if (state.isSurvivalMode) {
        state.survivalHearts = 3;
        state.survivalBarsSurvived = 0;
        setMetronomeState(true);
        statusEl.textContent = "💀 SURVIVAL MODE: 3 Hearts! Tempo rises +2 BPM every 2 bars!";
    }
    updateSurvivalHud();
});

// Multi-Stage Boss Battle
function loadCurrentBossStage() {
    const stage = BOSS_STAGES[state.bossStageIndex] || BOSS_STAGES[0];
    state.playerHp = 100;
    state.bossMaxHp = stage.maxHp;
    state.bossHp = stage.maxHp;

    state.currentBPM = stage.bpm;
    speedSlider.value = stage.bpm;
    state.speedFactor = stage.bpm / 100;
    speedLabel.textContent = `${stage.bpm} BPM`;

    if (ONE_BAR_PATTERNS[stage.pattern]) {
        songSelect.value = stage.pattern;
        state.activeSongKey = stage.pattern;
        state.activeConfig = ONE_BAR_PATTERNS[stage.pattern];
        state.activeSongTimeline = generate16BarPattern(state.activeConfig, state.isFillZoneMode);
    }

    updateBossHud(stopBeat);
    drawSheetMusic(0);
    statusEl.textContent = `${stage.name} (${stage.bpm} BPM) — Hit notes to deal combo damage!`;
}

btnBoss.addEventListener('click', () => {
    state.isBossMode = !state.isBossMode;
    bossHud.classList.toggle('active', state.isBossMode);
    btnBoss.classList.toggle('btn-game-active', state.isBossMode);
    if (state.isBossMode) {
        setMetronomeState(true);
        loadCurrentBossStage();
    } else {
        statusEl.textContent = "Boss Battle Mode OFF.";
    }
});

document.getElementById('btn-next-boss').addEventListener('click', () => {
    state.bossStageIndex = (state.bossStageIndex + 1) % BOSS_STAGES.length;
    loadCurrentBossStage();
});

// Shop, Mystery Crates & Records
btnShop.addEventListener('click', () => {
    refreshShopUI();
    document.getElementById('crate-result-banner').textContent = '';
    shopModal.classList.add('open');
});
document.getElementById('btn-shop-close').addEventListener('click', () => shopModal.classList.remove('open'));

document.getElementById('sound-pack-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('.sound-select-btn');
    if (!btn) return;
    const soundId = btn.dataset.sound;
    const cost = parseInt(btn.dataset.cost || '0', 10);

    if (!state.unlockedKits.includes(soundId)) {
        if (state.rhythmTokens >= cost) {
            state.rhythmTokens -= cost;
            state.unlockedKits.push(soundId);
            updateRankAndTokensUI();
        } else {
            statusEl.textContent = `Not enough tokens! Need ${cost} 🪙.`;
            return;
        }
    }
    state.equippedKitSound = soundId;
    if (kitSoundSelect) kitSoundSelect.value = soundId;
    saveRecords();
    refreshShopUI();
    statusEl.textContent = `Equipped ${soundId.toUpperCase()} Sound Pack!`;
});

document.getElementById('skin-pack-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('.skin-select-btn');
    if (!btn) return;
    const skinId = btn.dataset.skin;
    const cost = parseInt(btn.dataset.cost || '0', 10);

    if (!state.unlockedSkins.includes(skinId)) {
        if (state.rhythmTokens >= cost) {
            state.rhythmTokens -= cost;
            state.unlockedSkins.push(skinId);
            updateRankAndTokensUI();
        } else {
            statusEl.textContent = `Not enough tokens! Need ${cost} 🪙.`;
            return;
        }
    }
    applyPadSkin(skinId);
    statusEl.textContent = `Equipped ${skinId.toUpperCase()} Pad Skin!`;
});

document.getElementById('btn-open-crate').addEventListener('click', () => {
    const CRATE_COST = 35;
    const banner = document.getElementById('crate-result-banner');
    if (state.rhythmTokens < CRATE_COST) {
        banner.style.color = '#ef4444';
        banner.textContent = `Need ${CRATE_COST} 🪙 to open a Mystery Crate!`;
        return;
    }

    const lockedSounds = ['808', 'chiptune', 'metal', 'lofi', 'taiko'].filter(s => !state.unlockedKits.includes(s));
    const lockedSkins = ['cyberpunk', 'lava', 'matrix', 'gold'].filter(s => !state.unlockedSkins.includes(s));
    const pool = [
        ...lockedSounds.map(id => ({ type: 'sound', id })),
        ...lockedSkins.map(id => ({ type: 'skin', id }))
    ];

    state.rhythmTokens -= CRATE_COST;

    if (pool.length === 0) {
        state.rhythmTokens += 50;
        state.totalTokensEarned += 50;
        banner.style.color = '#059669';
        banner.textContent = "🎉 All items unlocked! Jackpot +50 🪙 Token Refund!";
    } else {
        const reward = pool[Math.floor(Math.random() * pool.length)];
        banner.style.color = '#7c3aed';
        if (reward.type === 'sound') {
            state.unlockedKits.push(reward.id);
            state.equippedKitSound = reward.id;
            if (kitSoundSelect) kitSoundSelect.value = reward.id;
            banner.textContent = `🎁 UNLOCKED & EQUIPPED SOUND PACK: ${reward.id.toUpperCase()}!`;
        } else {
            state.unlockedSkins.push(reward.id);
            applyPadSkin(reward.id);
            banner.textContent = `🎁 UNLOCKED & EQUIPPED PAD SKIN: ${reward.id.toUpperCase()}!`;
        }
    }

    updateRankAndTokensUI();
    refreshShopUI();
    saveRecords();
});

btnRecords.addEventListener('click', () => {
    renderRecordsModal();
    recordsModal.classList.add('open');
});
document.getElementById('btn-records-close').addEventListener('click', () => recordsModal.classList.remove('open'));

// Compose & Shareable Beat Codes
btnCompose.addEventListener('click', () => {
    state.isComposeMode = !state.isComposeMode;
    if (state.isComposeMode) {
        btnCompose.textContent = 'Compose: ON';
        btnCompose.classList.add('btn-compose-active');
        if (state.isGameMode) { state.isGameMode = false; document.getElementById('btn-game').classList.remove('btn-game-active'); }
        if (state.isStepMode) { state.isStepMode = false; document.getElementById('btn-step').classList.remove('btn-step-active'); }
        stopBeat();
        songSelect.value = "Custom Composed Beat";
        state.activeSongKey = "Custom Composed Beat";
        state.activeConfig = ONE_BAR_PATTERNS["Custom Composed Beat"];
        statusEl.textContent = "Click and Drag the DRUM parts below to the Sheet Music (or Load a Beat Code)";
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

btnShareCode.addEventListener('click', () => {
    const code = encodeBeatCode();
    window.location.hash = code;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).catch(() => {});
    }
    statusEl.textContent = `Beat Code copied & added to URL! Share: ${code}`;
});

btnLoadCode.addEventListener('click', () => {
    const input = window.prompt("Paste a Drum-a-Bit-tle Beat Code (starts with DB1:...):");
    if (!input) return;
    try {
        const decoded = decodeBeatCode(input);
        state.currentBPM = decoded.bpm;
        speedSlider.value = state.currentBPM;
        state.speedFactor = state.currentBPM / 100;
        speedLabel.textContent = `${state.currentBPM} BPM`;
        state.customComposedHits = decoded.hits;
        applyCustomHitsToTimeline();
        statusEl.textContent = `Loaded custom beat (${decoded.hits.length} notes at ${decoded.bpm} BPM)!`;
    } catch (err) {
        statusEl.textContent = "Invalid Beat Code. Please check the code and try again.";
    }
});

// Game & Step Mode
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
document.getElementById('midi-input').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) {
        importMidiFile(file, () => {
            speedSlider.value = state.currentBPM;
            speedLabel.textContent = `${state.currentBPM} BPM`;
            songSelect.value = "Custom Composed Beat";
            drawSheetMusic(0);
            playBeat();
        });
    }
});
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
        state.activeSongKey = key;
        state.activeConfig = ONE_BAR_PATTERNS[key];
        state.activeSongTimeline = generate16BarPattern(state.activeConfig, state.isFillZoneMode);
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
updateRankAndTokensUI();
applyPadSkin(state.equippedPadSkin);
if (kitSoundSelect) kitSoundSelect.value = state.equippedKitSound;

// Load shared beat from URL hash if present
let initialBeatKey = "Beginner #1 - Individual Kit Parts";
if (window.location.hash && window.location.hash.startsWith('#DB1:')) {
    try {
        const decoded = decodeBeatCode(window.location.hash);
        state.currentBPM = decoded.bpm;
        speedSlider.value = state.currentBPM;
        state.speedFactor = state.currentBPM / 100;
        speedLabel.textContent = `${state.currentBPM} BPM`;
        state.customComposedHits = decoded.hits;
        ONE_BAR_PATTERNS["Custom Composed Beat"].hits = decoded.hits.map(h => [h.slot * 125, h.drumId]);
        initialBeatKey = "Custom Composed Beat";
        statusEl.textContent = `Loaded shared Beat Code (${decoded.hits.length} notes at ${decoded.bpm} BPM)!`;
    } catch (e) {
        console.warn('Invalid hash beat code:', e);
    }
}

state.activeSongKey = initialBeatKey;
state.activeConfig = ONE_BAR_PATTERNS[initialBeatKey];
state.activeSongTimeline = generate16BarPattern(state.activeConfig, state.isFillZoneMode);
songSelect.value = initialBeatKey;

drawSheetMusic(0);
updateBarTimeline(0);
updateMetronomeVisual(0);
