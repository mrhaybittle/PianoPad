import { state } from './state.js';
import { initAudio, triggerDrumSound, triggerMetronomeClick, playErrorClackSound } from './audio.js';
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
    updateExportButtonsVisibility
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

export function triggerPadHit(drumId) {
    triggerDrumSound(drumId);

    if (drumId === 'closedHiHat') setHiHatActiveMode('closed');
    if (drumId === 'openHiHat') setHiHatActiveMode('open');

    const pad = document.getElementById(`pad-${drumId}`);
    if (pad) {
        pad.classList.add('active');
        setTimeout(() => pad.classList.remove('active'), 120);
    }

    if (state.isCalibrating) return;

    if (state.isStepMode && state.isPlaying) {
        const target = state.activeSongTimeline[state.currentStepIndex];
        if (target && target.drumId === drumId) {
            advanceStep();
        }
    } else if ((state.isGameMode || state.isBossMode) && state.isPlaying && !state.isPaused) {
        const effectiveElapsed = (performance.now() - state.playbackStartTime) - state.accumulatedPauseMs;

        const target = state.activeSongTimeline.find(n =>
            n.drumId === drumId &&
            n.gameStatus === 'pending' &&
            Math.abs((n.timeMs / state.speedFactor) - effectiveElapsed) <= 300
        );

        if (target) {
            const diff = Math.abs((target.timeMs / state.speedFactor) - effectiveElapsed);
            if (diff <= 120) {
                target.gameStatus = 'perfect';
                state.gameStats.perfect++;
                if (state.isBossMode) {
                    state.bossHp = Math.max(0, state.bossHp - 10);
                    updateBossHud(stopBeat);
                }
            } else {
                target.gameStatus = 'earlyLate';
                state.gameStats.earlyLate++;
                if (state.isBossMode) {
                    state.bossHp = Math.max(0, state.bossHp - 5);
                    updateBossHud(stopBeat);
                }
            }
            updateGameStatus();
        } else {
            playErrorClackSound();
            if (state.isBossMode) {
                state.playerHp = Math.max(0, state.playerHp - 8);
                updateBossHud(stopBeat);
            }
            if (pad) {
                pad.classList.add('pad-missed');
                setTimeout(() => pad.classList.remove('pad-missed'), 200);
            }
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

    updateBarTimeline(effectiveElapsed);
    updateMetronomeVisual(effectiveElapsed);

    if (state.isMetronomeEnabled && !state.isStepMode) {
        const beatIntervalMs = (state.activeConfig.barDurationMs / state.activeConfig.beatsPerBar) / state.speedFactor;
        const currentBeatIndex = Math.floor(effectiveElapsed / beatIntervalMs);
        if (currentBeatIndex > state.lastMetronomeBeatIndex) {
            state.lastMetronomeBeatIndex = currentBeatIndex;
            const isAccent = (currentBeatIndex % state.activeConfig.beatsPerBar === 0);
            triggerMetronomeClick(isAccent);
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

    if (state.isGameMode || state.isBossMode || (state.isCallResponseMode && isResponseBar)) {
        state.activeSongTimeline.forEach(n => {
            if (n.gameStatus === 'pending' && effectiveElapsed > (n.timeMs / state.speedFactor) + 250) {
                n.gameStatus = 'miss';
                state.gameStats.miss++;
                if (state.isBossMode) {
                    state.playerHp = Math.max(0, state.playerHp - 12);
                    updateBossHud(stopBeat);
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
        if (state.isGameMode || state.isBossMode) showGameResultsPopUp();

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
    state.gameStats = { perfect: 0, earlyLate: 0, miss: 0 };

    state.activeSongTimeline.forEach(n => { n.played = false; n.gameStatus = 'pending'; });

    if (state.isStepMode) {
        updateStepStatusUI();
    } else if (state.isGameMode) {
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
    if (state.animationFrameId) cancelAnimationFrame(state.animationFrameId);
    document.querySelectorAll('.pad-node').forEach(p => p.classList.remove('step-target'));
    drawSheetMusic(0);
    updateBarTimeline(0);
    updateMetronomeVisual(0);
    statusEl.textContent = "Playback stopped.";
}

export function togglePause() {
    state.isPaused = !state.isPaused;
    if (state.isPaused) {
        state.pauseStartTime = performance.now();
    } else if (state.isPlaying) {
        state.accumulatedPauseMs += (performance.now() - state.pauseStartTime);
        state.animationFrameId = requestAnimationFrame(renderLoop);
    }
}
