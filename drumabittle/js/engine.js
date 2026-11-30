import { state, saveRecords } from './state.js';
import { initAudio, triggerDrumSound, triggerMetronomeClick, playErrorClackSound, triggerBackingRiffStep } from './audio.js';
import { drawSheetMusic } from './canvas.js';
import {
    updateBarTimeline,
    updateMetronomeVisual,
    setMetronomePosition,
    updateGameStatus,
    updateStepStatusUI,
    updateBossHud,
    showGameResultsPopUp,
    setHiHatActiveMode,
    updateExportButtonsVisibility,
    updateComboUI,
    updateSurvivalHud,
    updateRankAndTokensUI
} from './ui.js';

const statusEl = document.getElementById('status');
const countinTextEl = document.getElementById('countin-text');
const speedSlider = document.getElementById('speed-slider');
const speedLabel = document.getElementById('speed-label');
const btnCompose = document.getElementById('btn-compose');

export function advanceStep() {
    if (state.currentStepIndex < state.activeSongTimeline.length) {
        const currentMs = state.activeSongTimeline[state.currentStepIndex].timeMs;
        while (state.currentStepIndex < state.activeSongTimeline.length && Math.abs(state.activeSongTimeline[state.currentStepIndex].timeMs - currentMs) < 30) {
            state.currentStepIndex++;
        }
        updateStepStatusUI();
    }
}

function registerMistake(pad = null) {
    state.currentCombo = 0;
    updateComboUI();
    playErrorClackSound();

    if (state.isBossMode) {
        state.playerHp = Math.max(0, state.playerHp - 8);
        updateBossHud(stopBeat);
    }

    if (state.isSurvivalMode) {
        state.survivalHearts = Math.max(0, state.survivalHearts - 1);
        updateSurvivalHud();
        if (state.survivalHearts <= 0) {
            if (state.survivalBarsSurvived > state.bestSurvivalBars) {
                state.bestSurvivalBars = state.survivalBarsSurvived;
                saveRecords();
            }
            const bars = state.survivalBarsSurvived;
            stopBeat();
            showGameResultsPopUp(`💀 SUDDEN DEATH OVER! Survived ${bars} Bars`);
            return;
        }
    }

    if (pad) {
        pad.classList.add('pad-missed');
        setTimeout(() => pad.classList.remove('pad-missed'), 200);
    }
}

export function triggerPadHit(drumId) {
    triggerDrumSound(drumId);

    if (drumId === 'closedHiHat') setHiHatActiveMode('closed');
    if (drumId === 'openHiHat') setHiHatActiveMode('open');
    if (drumId === 'hiHatPedal') setHiHatActiveMode(state.activeHiHatMode === 'open' ? 'closed' : 'open');

    const pad = document.getElementById(`pad-${drumId}`);
    if (pad) {
        pad.classList.add('active');
        setTimeout(() => pad.classList.remove('active'), 120);
    }

    if (state.isCalibrating) return;

    // Fill Zone freestyle scoring on Bars 4, 8, 12, 16
    if (state.isFillZoneMode && state.isPlaying && !state.isPaused && (state.currentBarNumber % 4 === 0)) {
        if (['snare', 'tom1', 'tom2', 'floorTom', 'crash'].includes(drumId)) {
            state.fillHitsThisBar++;
            state.currentCombo++;
            updateComboUI();
            if (state.fillHitsThisBar <= 8) {
                state.rhythmTokens += 1;
                state.totalTokensEarned += 1;
                updateRankAndTokensUI();
                statusEl.textContent = `🔥 FILL ZONE COMBO! ${state.fillHitsThisBar} fill hits (+1 🪙)!`;
            }
        }
        return;
    }

    if (state.isStepMode && state.isPlaying) {
        const target = state.activeSongTimeline[state.currentStepIndex];
        if (target && target.drumId === drumId) {
            advanceStep();
        }
    } else if ((state.isGameMode || state.isBossMode || state.isSurvivalMode) && state.isPlaying && !state.isPaused) {
        const effectiveElapsed = (performance.now() - state.playbackStartTime) - state.accumulatedPauseMs;

        const target = state.activeSongTimeline.find(n =>
            n.drumId === drumId &&
            n.gameStatus === 'pending' &&
            Math.abs((n.timeMs / state.speedFactor) - effectiveElapsed) <= 300
        );

        if (target) {
            const diff = Math.abs((target.timeMs / state.speedFactor) - effectiveElapsed);
            state.currentCombo++;
            updateComboUI();

            if (diff <= 120) {
                target.gameStatus = 'perfect';
                state.gameStats.perfect++;
                if (state.isBossMode) {
                    state.bossHp = Math.max(0, state.bossHp - (10 * state.comboMultiplier));
                    updateBossHud(stopBeat);
                }
            } else {
                target.gameStatus = 'earlyLate';
                state.gameStats.earlyLate++;
                if (state.isBossMode) {
                    state.bossHp = Math.max(0, state.bossHp - (5 * state.comboMultiplier));
                    updateBossHud(stopBeat);
                }
            }
            updateGameStatus();
        } else {
            registerMistake(pad);
        }
    }
}

function renderLoop(now) {
    if (!state.isPlaying || state.isPaused || state.isComposeMode) return;

    let effectiveElapsed = 0;
    if (state.isStepMode) {
        effectiveElapsed = state.activeSongTimeline[state.currentStepIndex] ? state.activeSongTimeline[state.currentStepIndex].timeMs / state.speedFactor : 0;
    } else {
        effectiveElapsed = (now - state.playbackStartTime) - state.accumulatedPauseMs;
    }

    const prevBar = state.currentBarNumber;
    updateBarTimeline(effectiveElapsed);
    updateMetronomeVisual(effectiveElapsed);

    // Survival Mode: track bars survived and escalate BPM every 2 bars
    if (state.isSurvivalMode && !state.isStepMode && state.currentBarNumber > prevBar) {
        state.survivalBarsSurvived += (state.currentBarNumber - prevBar);
        if (state.survivalBarsSurvived > state.bestSurvivalBars) {
            state.bestSurvivalBars = state.survivalBarsSurvived;
        }
        updateSurvivalHud();

        if (state.survivalBarsSurvived % 2 === 0) {
            state.currentBPM = Math.min(240, state.currentBPM + 2);
            speedSlider.value = state.currentBPM;
            state.speedFactor = state.currentBPM / 100;
            speedLabel.textContent = `${state.currentBPM} BPM`;
            statusEl.textContent = `💀 SURVIVAL: ${state.survivalBarsSurvived} Bars! Tempo escalated to ${state.currentBPM} BPM!`;
        }
    }

    const beatIntervalMs = (state.activeConfig.barDurationMs / state.activeConfig.beatsPerBar) / state.speedFactor;

    if (state.isMetronomeEnabled && !state.isStepMode) {
        const currentBeatIndex = Math.floor(effectiveElapsed / beatIntervalMs);
        if (currentBeatIndex > state.lastMetronomeBeatIndex) {
            state.lastMetronomeBeatIndex = currentBeatIndex;
            const isAccent = (currentBeatIndex % state.activeConfig.beatsPerBar === 0);
            triggerMetronomeClick(isAccent);
        }
    }

    // Dynamic Synth Backing Track on every beat
    if (state.isBackingTrackEnabled && !state.isStepMode) {
        const currentBackingBeat = Math.floor(effectiveElapsed / beatIntervalMs);
        if (currentBackingBeat > state.lastBackingStepIndex) {
            state.lastBackingStepIndex = currentBackingBeat;
            const stepInBar = currentBackingBeat % state.activeConfig.beatsPerBar;
            triggerBackingRiffStep(stepInBar, state.currentBarNumber);
        }
    }

    const isResponseBar = (state.currentBarNumber % 2 === 0);

    if (state.isCallResponseMode) {
        if (isResponseBar) {
            statusEl.textContent = `RESPONSE BAR ${state.currentBarNumber}: Your turn to play back the rhythm!`;
        } else {
            statusEl.textContent = `CALL BAR ${state.currentBarNumber}: Listen to the virtual drummer...`;
        }
    }

    if (state.isGameMode || state.isBossMode || state.isSurvivalMode || (state.isCallResponseMode && isResponseBar)) {
        state.activeSongTimeline.forEach(n => {
            if (n.gameStatus === 'pending' && effectiveElapsed > (n.timeMs / state.speedFactor) + 250) {
                n.gameStatus = 'miss';
                state.gameStats.miss++;
                state.currentCombo = 0;
                updateComboUI();

                if (state.isBossMode) {
                    state.playerHp = Math.max(0, state.playerHp - 12);
                    updateBossHud(stopBeat);
                }

                if (state.isSurvivalMode) {
                    state.survivalHearts = Math.max(0, state.survivalHearts - 1);
                    updateSurvivalHud();
                    if (state.survivalHearts <= 0) {
                        saveRecords();
                        const bars = state.survivalBarsSurvived;
                        stopBeat();
                        showGameResultsPopUp(`💀 SUDDEN DEATH OVER! Survived ${bars} Bars`);
                        return;
                    }
                }

                updateGameStatus();

                const pad = document.getElementById(`pad-${n.drumId}`);
                if (pad) {
                    pad.classList.add('pad-missed');
                    setTimeout(() => pad.classList.remove('pad-missed'), 180);
                }
            }
        });
    }

    if (!state.isStepMode && (!state.isCallResponseMode || !isResponseBar)) {
        state.activeSongTimeline.forEach(n => {
            if (!n.played && effectiveElapsed >= n.timeMs / state.speedFactor) {
                n.played = true;
                triggerDrumSound(n.drumId);
                const pad = document.getElementById(`pad-${n.drumId}`);
                if (pad) {
                    pad.classList.add('active');
                    setTimeout(() => pad.classList.remove('active'), 120);
                }
            }
        });
    }

    drawSheetMusic(effectiveElapsed);

    const lastNote = state.activeSongTimeline[state.activeSongTimeline.length - 1];
    if (lastNote && effectiveElapsed > (lastNote.timeMs / state.speedFactor) + 1200) {
        if (state.isGameMode || state.isBossMode || state.isSurvivalMode) {
            showGameResultsPopUp(state.isSurvivalMode ? `🏆 SURVIVED ALL 16 BARS! (${state.survivalBarsSurvived} Bars)` : null);
        }

        if (state.isBpmRampMode && state.gameStats.miss === 0) {
            state.currentBPM = Math.min(240, state.currentBPM + 5);
            speedSlider.value = state.currentBPM;
            state.speedFactor = state.currentBPM / 100;
            speedLabel.textContent = `${state.currentBPM} BPM`;
            statusEl.textContent = `GREAT JOB! Ramping BPM up to ${state.currentBPM}...`;
        }

        stopBeat();
        return;
    }

    state.animationFrameId = requestAnimationFrame(renderLoop);
}

function startActualPlayback() {
    state.isPlaying = true;
    state.isPaused = false;
    state.playbackStartTime = performance.now();
    state.accumulatedPauseMs = 0;
    state.currentStepIndex = 0;
    state.lastMetronomeBeatIndex = -1;
    state.lastBackingStepIndex = -1;
    state.currentCombo = 0;
    state.comboMultiplier = 1;
    state.fillHitsThisBar = 0;
    state.gameStats = { perfect: 0, earlyLate: 0, miss: 0 };

    if (state.isSurvivalMode) {
        state.survivalHearts = 3;
        state.survivalBarsSurvived = 0;
        updateSurvivalHud();
    }

    updateComboUI();
    state.activeSongTimeline.forEach(n => { n.played = false; n.gameStatus = 'pending'; });

    if (state.isStepMode) {
        updateStepStatusUI();
    } else if (state.isGameMode || state.isSurvivalMode) {
        updateGameStatus();
    } else {
        statusEl.textContent = `Playing Groove at ${state.currentBPM} BPM...`;
    }

    state.animationFrameId = requestAnimationFrame(renderLoop);
}

function startCountInThenPlay() {
    initAudio();
    stopBeat();

    const totalCountBeats = state.activeConfig.countInBeats;
    const beatIntervalMs = (60 / state.currentBPM) * 1000;
    let beatCount = 1;

    countinTextEl.textContent = beatCount;
    statusEl.textContent = `Get Ready! Count-In: ${beatCount} of ${totalCountBeats}`;
    setMetronomePosition(beatCount);
    triggerMetronomeClick(true);

    state.countInTimer = setInterval(() => {
        beatCount++;
        if (beatCount <= totalCountBeats) {
            countinTextEl.textContent = beatCount;
            statusEl.textContent = `Get Ready! Count-In: ${beatCount} of ${totalCountBeats}`;
            setMetronomePosition(beatCount);
            triggerMetronomeClick(false);
        } else {
            clearInterval(state.countInTimer);
            state.countInTimer = null;
            countinTextEl.textContent = '';
            startActualPlayback();
        }
    }, beatIntervalMs);
}

export function playBeat() {
    if (state.activeSongTimeline.length === 0) return;
    if (state.isComposeMode) {
        state.isComposeMode = false;
        btnCompose.textContent = 'Compose';
        btnCompose.classList.remove('btn-compose-active');
        updateExportButtonsVisibility();
    }
    startCountInThenPlay();
}

export function stopBeat() {
    if (state.countInTimer) {
        clearInterval(state.countInTimer);
        state.countInTimer = null;
    }
    countinTextEl.textContent = '';
    state.isPlaying = false;
    state.isPaused = false;
    const pauseBtn = document.getElementById('btn-pause');
    if (pauseBtn) pauseBtn.textContent = 'Pause';
    state.currentCombo = 0;
    state.comboMultiplier = 1;
    updateComboUI();
    if (state.animationFrameId) cancelAnimationFrame(state.animationFrameId);
    document.querySelectorAll('.pad-node').forEach(p => p.classList.remove('step-target'));
    drawSheetMusic(0);
    updateBarTimeline(0);
    updateMetronomeVisual(0);
    statusEl.textContent = "Playback stopped.";
}

export function togglePause() {
    if (!state.isPlaying) return;
    state.isPaused = !state.isPaused;
    const pauseBtn = document.getElementById('btn-pause');
    if (state.isPaused) {
        state.pauseStartTime = performance.now();
        if (pauseBtn) pauseBtn.textContent = 'Resume';
        statusEl.textContent = "Playback paused.";
    } else {
        state.accumulatedPauseMs += (performance.now() - state.pauseStartTime);
        if (pauseBtn) pauseBtn.textContent = 'Pause';
        statusEl.textContent = `Playing Groove at ${state.currentBPM} BPM...`;
        state.animationFrameId = requestAnimationFrame(renderLoop);
    }
}
