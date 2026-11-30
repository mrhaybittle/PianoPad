import { state, saveRecords } from './state.js';
import { DRUM_KIT, BOSS_STAGES, RANK_TIERS } from './constants.js';
import { triggerDrumSound } from './audio.js';

const barGridEl = document.getElementById('bar-grid');
const barProgressTextEl = document.getElementById('bar-progress-text');
const metroArmEl = document.getElementById('metro-arm');
const btnMetro = document.getElementById('btn-metro');
const btnExportWav = document.getElementById('btn-export-wav');
const btnExportMidi = document.getElementById('btn-export-midi');
const btnShareCode = document.getElementById('btn-share-code');
const btnLoadCode = document.getElementById('btn-load-code');
const dragGhostEl = document.getElementById('drag-ghost');
const statusEl = document.getElementById('status');
const tokenCountEl = document.getElementById('token-count');
const rankBadgeEl = document.getElementById('rank-badge');

const comboHudEl = document.getElementById('combo-hud');
const comboCountEl = document.getElementById('combo-count');
const multiplierBadgeEl = document.getElementById('multiplier-badge');
const visualizerWrapperEl = document.getElementById('visualizer-wrapper');

const survivalHudEl = document.getElementById('survival-hud');
const survivalHeartsEl = document.getElementById('survival-hearts');
const survivalBarsEl = document.getElementById('survival-bars');

export function updateRankAndTokensUI() {
    tokenCountEl.textContent = state.rhythmTokens;
    let currentRank = RANK_TIERS[0].title;
    for (const tier of RANK_TIERS) {
        if (state.totalTokensEarned >= tier.minTokens) {
            currentRank = tier.title;
        }
    }
    rankBadgeEl.textContent = currentRank;
}

export function applyPadSkin(skinId) {
    state.equippedPadSkin = skinId;
    const appContainer = document.getElementById('app-container');
    appContainer.classList.remove('skin-cyberpunk', 'skin-lava', 'skin-matrix', 'skin-gold');
    if (skinId && skinId !== 'default') {
        appContainer.classList.add(`skin-${skinId}`);
    }
    refreshShopUI();
    saveRecords();
}

export function refreshShopUI() {
    document.querySelectorAll('#sound-pack-grid .shop-item').forEach(card => {
        const soundId = card.dataset.sound;
        const btn = card.querySelector('.sound-select-btn');
        const unlocked = state.unlockedKits.includes(soundId);
        const equipped = state.equippedKitSound === soundId;
        card.classList.toggle('active-item', equipped);

        if (equipped) {
            btn.textContent = 'EQUIPPED';
            btn.className = 'btn-secondary sound-select-btn';
        } else if (unlocked) {
            btn.textContent = 'Equip';
            btn.className = 'btn-success sound-select-btn';
        } else {
            btn.textContent = `Unlock (${btn.dataset.cost} 🪙)`;
            btn.className = 'btn-warning sound-select-btn';
        }
    });

    document.querySelectorAll('#skin-pack-grid .shop-item').forEach(card => {
        const skinId = card.dataset.skin;
        const btn = card.querySelector('.skin-select-btn');
        const unlocked = state.unlockedSkins.includes(skinId);
        const equipped = state.equippedPadSkin === skinId;
        card.classList.toggle('active-item', equipped);

        if (equipped) {
            btn.textContent = 'EQUIPPED';
            btn.className = 'btn-secondary skin-select-btn';
        } else if (unlocked) {
            btn.textContent = 'Equip';
            btn.className = 'btn-success skin-select-btn';
        } else {
            btn.textContent = `Unlock (${btn.dataset.cost} 🪙)`;
            btn.className = 'btn-warning skin-select-btn';
        }
    });
}

export function updateComboUI() {
    if (state.currentCombo >= 50) {
        state.comboMultiplier = 4;
    } else if (state.currentCombo >= 25) {
        state.comboMultiplier = 3;
    } else if (state.currentCombo >= 10) {
        state.comboMultiplier = 2;
    } else {
        state.comboMultiplier = 1;
    }

    if (state.currentCombo > state.bestCombo) {
        state.bestCombo = state.currentCombo;
    }

    visualizerWrapperEl.classList.remove('fever-2x', 'fever-3x', 'fever-4x');
    if (state.comboMultiplier >= 2) {
        visualizerWrapperEl.classList.add(`fever-${state.comboMultiplier}x`);
    }

    if (state.isPlaying && (state.isGameMode || state.isBossMode || state.isSurvivalMode)) {
        comboHudEl.classList.add('active');
        comboCountEl.textContent = `${state.currentCombo} HIT STREAK`;
        multiplierBadgeEl.textContent = `${state.comboMultiplier}x FEVER`;
        multiplierBadgeEl.className = `multiplier-pill mult-${state.comboMultiplier}`;
    } else {
        comboHudEl.classList.remove('active');
    }
}

export function updateSurvivalHud() {
    if (!state.isSurvivalMode) {
        survivalHudEl.classList.remove('active');
        return;
    }
    survivalHudEl.classList.add('active');
    const hearts = '❤️'.repeat(Math.max(0, state.survivalHearts)) + '🖤'.repeat(Math.max(0, 3 - state.survivalHearts));
    survivalHeartsEl.textContent = hearts;
    survivalBarsEl.textContent = `Bars Survived: ${state.survivalBarsSurvived}`;
}

export function initBarGrid() {
    barGridEl.innerHTML = '';
    for (let i = 1; i <= 16; i++) {
        const box = document.createElement('div');
        box.className = 'bar-box';
        if (state.isFillZoneMode && i % 4 === 0) {
            box.classList.add('fill-bar-tag');
            box.title = 'Freestyle Drum Fill Zone';
        }
        box.id = `bar-box-${i}`;
        box.textContent = (state.isFillZoneMode && i % 4 === 0) ? `🔥${i}` : i;
        barGridEl.appendChild(box);
    }
}

export function updateBarTimeline(elapsedMs) {
    const barDurationMs = state.activeConfig.barDurationMs / state.speedFactor;
    let barNum = Math.floor(elapsedMs / barDurationMs) + 1;
    barNum = Math.max(1, Math.min(16, barNum));

    if (barNum !== state.currentBarNumber || elapsedMs === 0) {
        if (barNum > state.currentBarNumber) {
            state.fillHitsThisBar = 0;
        }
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
    if (state.isComposeMode) {
        btnLoadCode.style.display = 'inline-flex';
        if (state.customComposedHits.length > 0) {
            btnExportWav.style.display = 'inline-flex';
            btnExportMidi.style.display = 'inline-flex';
            btnShareCode.style.display = 'inline-flex';
        } else {
            btnExportWav.style.display = 'none';
            btnExportMidi.style.display = 'none';
            btnShareCode.style.display = 'none';
        }
    } else {
        btnExportWav.style.display = 'none';
        btnExportMidi.style.display = 'none';
        btnShareCode.style.display = 'none';
        btnLoadCode.style.display = 'none';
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
            <span class="pad-key-badge">${drum.key}</span>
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
    statusEl.textContent = `Accuracy: ${accuracy}% | Streak: ${state.currentCombo} (${state.comboMultiplier}x) | Perfect: ${state.gameStats.perfect} | Early/Late: ${state.gameStats.earlyLate} | Missed: ${state.gameStats.miss}`;
}

export function updateStepStatusUI() {
    if (state.currentStepIndex < state.activeSongTimeline.length) {
        const targetNote = state.activeSongTimeline[state.currentStepIndex];
        const drumObj = DRUM_KIT.find(d => d.id === targetNote.drumId);
        const barNum = Math.floor(targetNote.timeMs / state.activeConfig.barDurationMs) + 1;
        statusEl.textContent = `Step ${state.currentStepIndex + 1}/${state.activeSongTimeline.length} [Bar ${barNum}/16]: Strike -> [ ${drumObj.name} (${drumObj.key}) ] or Press SPACE`;

        document.querySelectorAll('.pad-node').forEach(p => p.classList.remove('step-target'));
        const pad = document.getElementById(`pad-${targetNote.drumId}`);
        if (pad) pad.classList.add('step-target');
    } else {
        statusEl.textContent = "16-Bar Step Groove Complete! Great Job!";
        document.querySelectorAll('.pad-node').forEach(p => p.classList.remove('step-target'));
    }
}

export function showGameResultsPopUp(customTitle = null) {
    const totalHits = state.gameStats.perfect + state.gameStats.earlyLate + state.gameStats.miss;
    const accuracyNum = totalHits > 0 ? (((state.gameStats.perfect * 1.0 + state.gameStats.earlyLate * 0.5) / totalHits) * 100) : 0;
    const accuracy = accuracyNum.toFixed(1);

    if (customTitle) {
        document.getElementById('modal-result-title').textContent = customTitle;
    } else {
        document.getElementById('modal-result-title').textContent = "Game Performance Summary";
    }

    // Save high score for this song
    if (state.activeSongKey && totalHits > 0) {
        const prevBest = state.bestScores[state.activeSongKey] || 0;
        if (accuracyNum > prevBest) {
            state.bestScores[state.activeSongKey] = parseFloat(accuracy);
        }
    }

    let earned = 0;
    if (accuracyNum >= 80) {
        earned = Math.round((accuracyNum / 10) * state.comboMultiplier);
        state.rhythmTokens += earned;
        state.totalTokensEarned += earned;
        updateRankAndTokensUI();
    }
    saveRecords();

    document.getElementById('game-summary-text').innerHTML = `Final Score: <span style="color:#22c55e;">${accuracy}%</span> | Max Combo: ${state.currentCombo} (${state.comboMultiplier}x)<br><span style="font-size:0.8rem; color:#64748b;">(${state.gameStats.perfect} Perfect, ${state.gameStats.earlyLate} Early/Late, ${state.gameStats.miss} Missed${earned > 0 ? ` • +${earned} 🪙` : ''})</span>`;

    const greenPct = totalHits > 0 ? (state.gameStats.perfect / totalHits) * 100 : 0;
    const orangePct = totalHits > 0 ? (state.gameStats.earlyLate / totalHits) * 100 : 0;
    const redPct = totalHits > 0 ? (state.gameStats.miss / totalHits) * 100 : 0;

    document.getElementById('bar-green').style.height = `${greenPct}%`;
    document.getElementById('bar-orange').style.height = `${orangePct}%`;
    document.getElementById('bar-red').style.height = `${redPct}%`;

    document.getElementById('game-results-modal').classList.add('open');
}

export function updateBossHud(onBattleEndCallback) {
    const bossStage = BOSS_STAGES[state.bossStageIndex] || BOSS_STAGES[0];
    document.getElementById('boss-title').textContent = bossStage.name;

    document.getElementById('player-hp-bar').style.width = `${state.playerHp}%`;
    document.getElementById('player-hp-text').textContent = `${state.playerHp} / 100`;

    const bossPct = (state.bossHp / state.bossMaxHp) * 100;
    document.getElementById('boss-hp-bar').style.width = `${bossPct}%`;
    document.getElementById('boss-hp-text').textContent = `${state.bossHp} / ${state.bossMaxHp}`;

    if (state.bossHp <= 0) {
        onBattleEndCallback();
        state.rhythmTokens += bossStage.reward;
        state.totalTokensEarned += bossStage.reward;
        state.bossesDefeated += 1;
        updateRankAndTokensUI();
        saveRecords();

        // Advance to next boss stage automatically
        state.bossStageIndex = (state.bossStageIndex + 1) % BOSS_STAGES.length;
        showGameResultsPopUp(`🏆 VICTORY! ${bossStage.name} DEFEATED (+${bossStage.reward} 🪙)`);
    } else if (state.playerHp <= 0) {
        onBattleEndCallback();
        showGameResultsPopUp("💀 DEFEAT! PLAYER OUT OF HEALTH");
    }
}

export function renderRecordsModal() {
    let currentRank = RANK_TIERS[0].title;
    for (const tier of RANK_TIERS) {
        if (state.totalTokensEarned >= tier.minTokens) currentRank = tier.title;
    }

    document.getElementById('rec-rank').textContent = currentRank;
    document.getElementById('rec-tokens').textContent = state.totalTokensEarned;
    document.getElementById('rec-combo').textContent = state.bestCombo;
    document.getElementById('rec-survival').textContent = state.bestSurvivalBars;
    document.getElementById('rec-bosses').textContent = state.bossesDefeated;

    const listEl = document.getElementById('rec-song-list');
    const entries = Object.entries(state.bestScores);
    if (entries.length === 0) {
        listEl.innerHTML = 'No scored runs recorded yet. Play in Game Mode to log records!';
    } else {
        listEl.innerHTML = entries
            .sort((a, b) => b[1] - a[1])
            .map(([song, score]) => `<div style="display:flex; justify-content:space-between; padding:3px 0; border-bottom:1px solid #e2e8f0;"><span>${song}</span><strong style="color:#16a34a;">${score}%</strong></div>`)
            .join('');
    }
}
