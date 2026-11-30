import { state } from './state.js';
import { DRUM_KIT } from './constants.js';
import { triggerDrumSound } from './audio.js';

const barGridEl = document.getElementById('bar-grid');
const barProgressTextEl = document.getElementById('bar-progress-text');
const metroArmEl = document.getElementById('metro-arm');
const btnMetro = document.getElementById('btn-metro');
const btnExportWav = document.getElementById('btn-export-wav');
const btnExportMidi = document.getElementById('btn-export-midi');
const dragGhostEl = document.getElementById('drag-ghost');
const statusEl = document.getElementById('status');
const tokenCountEl = document.getElementById('token-count');

export function initBarGrid() {
    barGridEl.innerHTML = '';
    for (let i = 1; i <= 16; i++) {
        const box = document.createElement('div');
        box.className = 'bar-box';
        box.id = `bar-box-${i}`;
        box.textContent = i;
        barGridEl.appendChild(box);
    }
}

export function updateBarTimeline(elapsedMs) {
    const barDurationMs = state.activeConfig.barDurationMs / state.speedFactor;
    let barNum = Math.floor(elapsedMs / barDurationMs) + 1;
    barNum = Math.max(1, Math.min(16, barNum));

    if (barNum !== state.currentBarNumber || elapsedMs === 0) {
        state.currentBarNumber = barNum;
        barProgressTextEl.textContent = `Bar ${barNum} of 16`;

        for (let i = 1; i <= 16; i++) {
            const box = document.getElementById(`bar-box-${i}`);
            if (box) {
                box.classList.remove('active', 'completed');
                if (i < barNum) {
                    box.classList.add('completed');
                } else if (i === barNum) {
                    box.classList.add('active');
                }
            }
        }
    }
}

export function setMetronomePosition(posIndex) {
    if (!state.isMetronomeEnabled) {
        metroArmEl.style.transform = 'rotate(0deg)';
        return;
    }
    const angle = (posIndex % 2 === 1) ? -26 : 26;
    metroArmEl.style.transform = `rotate(${angle}deg)`;
}

export function updateMetronomeVisual(elapsedMs) {
    if (!state.isMetronomeEnabled) {
        metroArmEl.style.transform = 'rotate(0deg)';
        return;
    }

    const beatIntervalMs = (state.activeConfig.barDurationMs / state.activeConfig.beatsPerBar) / state.speedFactor;
    const currentBeatIndex = Math.floor(elapsedMs / beatIntervalMs) + 1;
    setMetronomePosition(currentBeatIndex);
}

export function setMetronomeState(enabled) {
    state.isMetronomeEnabled = enabled;
    btnMetro.classList.toggle('btn-metro-active', state.isMetronomeEnabled);
    btnMetro.innerHTML = `
        <svg class="metronome-svg" viewBox="0 0 24 24">
            <path d="M12 2 L19 20 L5 20 Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
            <line x1="12" y1="18" x2="18" y2="6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
            <polygon points="17,5 20,8 18,10 15,7" fill="currentColor"/>
        </svg>
        Metro: ${state.isMetronomeEnabled ? 'ON' : 'OFF'}
    `;
    updateMetronomeVisual(0);
}

export function updateExportButtonsVisibility() {
    if (state.isComposeMode && state.customComposedHits.length > 0) {
        btnExportWav.style.display = 'inline-flex';
        btnExportMidi.style.display = 'inline-flex';
    } else {
        btnExportWav.style.display = 'none';
        btnExportMidi.style.display = 'none';
    }
}

export function updateGhostElement(drumId, pageX, pageY) {
    const drum = DRUM_KIT.find(d => d.id === drumId);
    if (!drum) return;

    dragGhostEl.style.display = 'block';
    dragGhostEl.style.left = `${pageX}px`;
    dragGhostEl.style.top = `${pageY}px`;
    dragGhostEl.innerHTML = `
        <svg width="32" height="32" viewBox="0 0 32 32">
            <circle cx="16" cy="16" r="14" fill="${drum.color}" />
        </svg>
    `;
}

export function hideGhostElement() {
    dragGhostEl.style.display = 'none';
}

export function setHiHatActiveMode(mode) {
    state.activeHiHatMode = mode;
    document.getElementById('pill-open').classList.toggle('active', mode === 'open');
    document.getElementById('pill-closed').classList.toggle('active', mode === 'closed');

    const openPad = document.getElementById('pad-openHiHat');
    const closedPad = document.getElementById('pad-closedHiHat');

    if (mode === 'open') {
        if (openPad) openPad.style.display = 'flex';
        if (closedPad) closedPad.style.display = 'none';
    } else {
        if (openPad) openPad.style.display = 'none';
        if (closedPad) closedPad.style.display = 'flex';
    }
}

export function buildDrumPads(onPadHitCallback) {
    const stage = document.getElementById('drum-stage');
    stage.querySelectorAll('.pad-node').forEach(p => p.remove());

    DRUM_KIT.forEach(drum => {
        state.midiMapping[drum.midi] = drum.id;

        const pad = document.createElement('div');
        pad.className = 'pad-node';
        if (drum.isPedal) pad.classList.add('pedal-shape');
        if (drum.isSnare) pad.classList.add('snare-center');

        pad.id = `pad-${drum.id}`;
        pad.style.setProperty('--pad-color', drum.color);
        pad.innerHTML = `
            <svg class="pad-svg" viewBox="0 0 32 32">${drum.svg}</svg>
            <div class="pad-title">${drum.name}</div>
            <div class="pad-midi-code">MIDI ${drum.midi}</div>
        `;

        pad.addEventListener('mousedown', (e) => {
            triggerDrumSound(drum.id);
            if (state.isComposeMode) {
                state.dragSource = { type: 'pad', drumId: drum.id };
                updateGhostElement(drum.id, e.pageX, e.pageY);
                e.preventDefault();
            } else {
                onPadHitCallback(drum.id);
            }
        });

        stage.appendChild(pad);
    });

    setHiHatActiveMode('open');
}

export function updateGameStatus() {
    const total = state.gameStats.perfect + state.gameStats.earlyLate + state.gameStats.miss;
    const accuracy = total > 0 ? (((state.gameStats.perfect * 1.0 + state.gameStats.earlyLate * 0.5) / total) * 100).toFixed(1) : '100.0';
    statusEl.textContent = `Accuracy: ${accuracy}% | Perfect: ${state.gameStats.perfect} | Early/Late: ${state.gameStats.earlyLate} | Missed: ${state.gameStats.miss}`;
}

export function updateStepStatusUI() {
    if (state.currentStepIndex < state.activeSongTimeline.length) {
        const targetNote = state.activeSongTimeline[state.currentStepIndex];
        const drumObj = DRUM_KIT.find(d => d.id === targetNote.drumId);
        const barNum = Math.floor(targetNote.timeMs / state.activeConfig.barDurationMs) + 1;
        statusEl.textContent = `Step ${state.currentStepIndex + 1}/${state.activeSongTimeline.length} [Bar ${barNum}/16]: Strike -> [ ${drumObj.name} ] or Press SPACE BAR`;

        document.querySelectorAll('.pad-node').forEach(p => p.classList.remove('step-target'));
        const pad = document.getElementById(`pad-${targetNote.drumId}`);
        if (pad) pad.classList.add('step-target');
    } else {
        statusEl.textContent = "16-Bar Step Groove Complete! Great Job!";
        document.querySelectorAll('.pad-node').forEach(p => p.classList.remove('step-target'));
    }
}

export function showGameResultsPopUp() {
    const totalHits = state.gameStats.perfect + state.gameStats.earlyLate + state.gameStats.miss;
    const accuracy = totalHits > 0 ? (((state.gameStats.perfect * 1.0 + state.gameStats.earlyLate * 0.5) / totalHits) * 100).toFixed(1) : '0.0';

    if (accuracy >= 80) {
        const earned = Math.round(accuracy / 10);
        state.rhythmTokens += earned;
        tokenCountEl.textContent = state.rhythmTokens;
    }

    document.getElementById('game-summary-text').innerHTML = `Final Score: <span style="color:#22c55e;">${accuracy}%</span><br><span style="font-size:0.8rem; color:#64748b;">(${state.gameStats.perfect} Perfect, ${state.gameStats.earlyLate} Early/Late, ${state.gameStats.miss} Missed)</span>`;

    const greenPct = totalHits > 0 ? (state.gameStats.perfect / totalHits) * 100 : 0;
    const orangePct = totalHits > 0 ? (state.gameStats.earlyLate / totalHits) * 100 : 0;
    const redPct = totalHits > 0 ? (state.gameStats.miss / totalHits) * 100 : 0;

    document.getElementById('bar-green').style.height = `${greenPct}%`;
    document.getElementById('bar-orange').style.height = `${orangePct}%`;
    document.getElementById('bar-red').style.height = `${redPct}%`;

    document.getElementById('game-results-modal').classList.add('open');
}

export function updateBossHud(onBattleEndCallback) {
    document.getElementById('player-hp-bar').style.width = `${state.playerHp}%`;
    document.getElementById('player-hp-text').textContent = `${state.playerHp} / 100`;

    const bossPct = (state.bossHp / 500) * 100;
    document.getElementById('boss-hp-bar').style.width = `${bossPct}%`;
    document.getElementById('boss-hp-text').textContent = `${state.bossHp} / 500`;

    if (state.bossHp <= 0) {
        onBattleEndCallback();
        state.rhythmTokens += 50;
        tokenCountEl.textContent = state.rhythmTokens;
        document.getElementById('modal-result-title').textContent = "🏆 VICTORY! GROOVE MONSTER DEFEATED!";
        showGameResultsPopUp();
    } else if (state.playerHp <= 0) {
        onBattleEndCallback();
        document.getElementById('modal-result-title').textContent = "💀 DEFEAT! PLAYER OUT OF HEALTH";
        showGameResultsPopUp();
    }
}
