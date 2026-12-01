import { ONE_BAR_PATTERNS } from './patterns.js';

const STORAGE_KEY = 'drum_a_bit_tle_records_v1';

function loadSavedRecords() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) return JSON.parse(raw);
    } catch (e) {
        console.warn('Could not load saved records:', e);
    }
    return {
        rhythmTokens: 0,
        totalTokensEarned: 0,
        unlockedKits: ['kit1', 'acoustic', '808', 'chiptune', 'metal', 'lofi', 'taiko'],
        equippedKitSound: 'kit1',
        unlockedSkins: ['default'],
        equippedPadSkin: 'default',
        bestCombo: 0,
        bestSurvivalBars: 0,
        bossesDefeated: 0,
        bestScores: {},
        isKitCalibrated: false
    };
}

const saved = loadSavedRecords();

export const state = {
    audioCtx: null,
    midiMapping: {},
    customComposedHits: [],
    composeSubdivisions: 16, // Switches to 32 when recording performance
    activeSongTimeline: [],
    activeSongKey: "Beginner #1 - Individual Kit Parts",
    activeConfig: ONE_BAR_PATTERNS["Beginner #1 - Individual Kit Parts"],
    isPlaying: false,
    isPaused: false,
    isStepMode: false,
    isGameMode: false,
    isComposeMode: false,
    isMetronomeEnabled: false,
    isBackingTrackEnabled: false,
    isFillZoneMode: false,
    isCallResponseMode: false,
    isBpmRampMode: false,
    isSurvivalMode: false,
    isBossMode: false,
    currentBPM: 100,
    speedFactor: 1.0,
    playbackStartTime: 0,
    pauseStartTime: 0,
    accumulatedPauseMs: 0,
    animationFrameId: null,
    currentStepIndex: 0,
    countInTimer: null,
    activeHiHatMode: 'open',
    currentBarNumber: 1,
    lastMetronomeBeatIndex: -1,
    lastBackingStepIndex: -1,

    // Progression & Economy
    rhythmTokens: saved.rhythmTokens,
    totalTokensEarned: saved.totalTokensEarned,
    equippedKitSound: saved.equippedKitSound || 'kit1',
    unlockedKits: Array.from(new Set([...(saved.unlockedKits || []), 'kit1', 'acoustic', '808', 'chiptune', 'metal', 'lofi', 'taiko'])),
    equippedPadSkin: saved.equippedPadSkin,
    unlockedSkins: saved.unlockedSkins,
    bestCombo: saved.bestCombo,
    bestSurvivalBars: saved.bestSurvivalBars,
    bossesDefeated: saved.bossesDefeated,
    bestScores: saved.bestScores,

    // Combo & Fever
    currentCombo: 0,
    comboMultiplier: 1,
    fillHitsThisBar: 0,

    // Survival Mode
    survivalHearts: 3,
    survivalBarsSurvived: 0,
    lastSurvivalBarChecked: 1,

    // Boss Battle
    bossStageIndex: 0,
    playerHp: 100,
    bossHp: 300,
    bossMaxHp: 300,

    gameStats: { perfect: 0, earlyLate: 0, miss: 0 },
    isCalibrating: false,
    isKitCalibrated: Boolean(saved.isKitCalibrated || localStorage.getItem('drumabittle_calibrated') === 'true'),
    calibIndex: 0,
    dragSource: null,
    hoverSlot: -1
};

export function saveRecords() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            rhythmTokens: state.rhythmTokens,
            totalTokensEarned: state.totalTokensEarned,
            unlockedKits: state.unlockedKits,
            equippedKitSound: state.equippedKitSound,
            unlockedSkins: state.unlockedSkins,
            equippedPadSkin: state.equippedPadSkin,
            bestCombo: state.bestCombo,
            bestSurvivalBars: state.bestSurvivalBars,
            bossesDefeated: state.bossesDefeated,
            bestScores: state.bestScores,
            isKitCalibrated: state.isKitCalibrated
        }));
    } catch (e) {
        console.warn('Could not save records:', e);
    }
}
