// js/games/noteCraft/notecraft.js
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { BLOCKS, BLOCK_COSTS, BUILDING_PREFABS } from './constants.js';
import {
    ncState,
    SPRITE_NAME_PREFIXES,
    SPRITE_NAME_SUFFIXES,
    buildCombinedSpriteName
} from './state.js';
import {
    WORLD_HALF_X,
    WORLD_HALF_Z,
    MAX_BRUSH_SPAN,
    getBlockAt,
    getNoteWarpAt,
    canUserModifyBlock,
    pushUndoEntry,
    breakTargetBlock,
    placeSelectedBlock,
    placeInstantBuildingPrefab,
    throwShakeGrenade,
    updateGrenades,
    triggerNoteBlockWarp,
    initCampusWildlife,
    syncRiverCrocodiles,
    updateWildlifeAndCrocodiles,
    setBlockAt,
    undoLastAction,
    updatePlayerPhysics,
    updateExplosions,
    updateCreatures,
    toggleLockOnTargetOrLastBuild,
    fireGrappleGun
} from './engine.js';
import {
    initRender3D,
    render3DFrame,
    resizeRender3D,
    getThreeScene,
    disposeRender3D
} from './render3d.js';
import {
    initHud,
    renderHudFrame,
    resizeHud,
    showNoteCraftToast,
    disposeHud
} from './hud.js';
import {
    initAvatarSprites,
    updateAvatarSprites,
    disposeAvatarSprites,
    buildCustomSpriteGroup
} from './sprites.js';
import {
    calculateRoundReward,
    updateInventory,
    isTeacherBuilder,
    recordChallengeNote,
    normalizeNoteToken
} from './economy.js';
import {
    connectNoteCraftNetwork,
    syncBlockChange,
    syncBatchBlockChanges,
    syncLockUpdates,
    syncCustomSpriteSpawn,
    removeCustomSprite,
    sendGrenadeShakeHit,
    saveStudentWallet,
    exportWorldSnapshotJson,
    importWorldSnapshotJson,
    saveWorldSnapshot,
    restoreLatestWorldSnapshot,
    clearRemoteBuilders,
    disconnectNoteCraftNetwork,
    duplicateCurrentWorldWithName,
    renameCurrentWorld,
    inviteTeammateToWorld,
    joinWorldByCode,
    fetchAccessibleWorlds,
    isCustomWorld
} from './network.js';

let keyDownHandler = null;
let keyUpHandler = null;
let mouseDownHandler = null;
let mouseMoveHandler = null;
let pointerLockHandler = null;
let contextMenuHandler = null;
let resizeHandler = null;
let activeSessionToken = 0;

const BRUSH_MODES = ['single', 'line', 'wall', 'fill', 'hollow'];
const IMPORT_PASSWORD = 'REBUILD';
const CUSTOM_SPRITE_COST = 40;

// Walk-on Note Block Web Audio synthesizer state
let ncAudioCtx = null;
let lastWalkedNoteKey = '';
let lastWalkedNoteAt = 0;

// Copy & Stamp 7x7x7 Blueprint buffer
let copiedBlueprint = null;

// Obby / Parkour Checkpoint & Stopwatch state
const parkourState = {
    checkpoint: null,
    timerStartedAt: 0,
    bestTimeSec: null,
    lastFireRespawnAt: 0
};

// ERC Campus Sight-Reading Treasure Hunt state
const TREASURE_QUESTS = [
    { id: 'tq_admin',   zone: 'Admin Courtyard',       x: 12,  y: 2.6, z: -10, notes: ['C4', 'E4', 'G4'] },
    { id: 'tq_chapel',  zone: 'College Chapel',        x: 17,  y: 2.6, z: 13,  notes: ['D4', 'F#4', 'A4'] },
    { id: 'tq_library', zone: 'College Library',       x: 34,  y: 2.6, z: -9,  notes: ['G4', 'B4', 'D5'] },
    { id: 'tq_pelin',   zone: 'Br. Pelin Hall',        x: 15,  y: 2.6, z: 11,  notes: ['F4', 'A4', 'C5'] },
    { id: 'tq_courts',  zone: 'Basketball Courts',     x: -28, y: 2.6, z: 38,  notes: ['E4', 'G4', 'B4'] },
    { id: 'tq_music',   zone: 'E4 & Music Wing',       x: 78,  y: 2.6, z: -32, notes: ['C5', 'G4', 'E4'] },
    { id: 'tq_cola',    zone: 'COLA Canopy',           x: 68,  y: 2.6, z: -34, notes: ['A4', 'C5', 'E5'] },
    { id: 'tq_erc',     zone: 'ERC Innovation Hub',    x: -32, y: 2.6, z: -28, notes: ['G4', 'A4', 'B4'] }
];
let treasureMeshes = [];
let completedTreasureIds = new Set();
let activeTreasureQuest = null;
let treasureNoteProgress = 0;

// Day / Sunset / Night Cycle presets
const SKY_PRESETS = [
    { name: 'Bright Day',    sky: 0x7dd3fc, fog: 0x7dd3fc, hemi: 1.15, dir: 0.90, dirColor: 0xfffbeb },
    { name: 'Golden Sunset', sky: 0xfb923c, fog: 0xfdba74, hemi: 0.85, dir: 0.95, dirColor: 0xffedd5 },
    { name: 'Midnight Neon', sky: 0x0f172a, fog: 0x1e1b4b, hemi: 0.45, dir: 0.35, dirColor: 0x93c5fd }
];
let skyPresetIndex = 0;

// Quick Campus Waypoints
const CAMPUS_WAYPOINTS = [
    { label: '🏫 Main Spawn & Br. Pelin Hall', x: 12,  y: 3, z: 2 },
    { label: '🎵 E4 & Music Wing (G1–G3)',     x: 78,  y: 3, z: -34 },
    { label: '🏛️ Admin & Library Quad',        x: 24,  y: 3, z: -18 },
    { label: '⛪ College Chapel',              x: 17,  y: 3, z: 12 },
    { label: '🏀 Basketball Courts',           x: -28, y: 3, z: 38 },
    { label: '⚽ Western Sports Field',        x: -72, y: 3, z: -20 },
    { label: '🌲 North Expansion Park',        x: 0,   y: 3, z: -140 },
    { label: '🏞️ South Expansion Park',        x: 0,   y: 3, z: 140 }
];

// Safe Preset Classroom Room Labels (zero free text)
const SAFE_PRESET_LABELS = [
    '🎵 Music Studio',
    '🎼 Concert Hall',
    '🏁 Obby Start',
    '🏆 Obby Finish',
    '⚡ Parkour Zone',
    '🎸 Band Jam Stage',
    '🤫 Quiet Practice Zone',
    '🎭 Amphitheatre'
];
let presetLabelSprites = [];

function noteToFrequency(noteStr) {
    const clean = normalizeNoteToken(noteStr || 'C4');
    const match = clean.match(/^([A-G]#?)(-?\d+)$/);
    if (!match) return 261.63;
    const semitoneMap = {
        'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5,
        'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11
    };
    const semi = semitoneMap[match[1]] ?? 0;
    const oct = parseInt(match[2], 10);
    const midi = (oct + 1) * 12 + semi;
    return 440 * Math.pow(2, (midi - 69) / 12);
}

function playSynthNoteFrequency(noteStr, durationSec = 0.35) {
    try {
        if (!ncAudioCtx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) ncAudioCtx = new Ctx();
        }
        if (!ncAudioCtx) return;
        if (ncAudioCtx.state === 'suspended') ncAudioCtx.resume();

        const now = ncAudioCtx.currentTime;
        const osc = ncAudioCtx.createOscillator();
        const gain = ncAudioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(noteToFrequency(noteStr), now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

        osc.connect(gain);
        gain.connect(ncAudioCtx.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
    } catch (_) {}
}

function isPointInsideRect(px, py, rect) {
    if (!rect) return false;
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

function quitNoteCraft() {
    if (!ncState.active) return;
    if (document.pointerLockElement) {
        document.exitPointerLock?.();
    }
    stopNoteCraft(true);
}

// ==========================================
// CUSTOM CHARACTER & ANIMAL SPRITE STUDIO ([U])
// ==========================================
function handleSpriteBuilderModal() {
    if (document.pointerLockElement) {
        document.exitPointerLock?.();
    }

    const existingModal = document.getElementById('notecraft-sprite-modal');
    if (existingModal) existingModal.remove();

    const teacher = isTeacherBuilder();
    const lp = ncState.localPlayer;
    const draft = ncState.spriteBuilderDraft;
    if (!Array.isArray(draft.facePixels) || draft.facePixels.length !== 64) {
        draft.facePixels = Array(64).fill(null);
    }

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-sprite-modal';
    modal.style.cssText = `
        position: absolute; inset: 0; z-index: 128;
        display: flex; align-items: center; justify-content: center;
        background: rgba(15, 23, 42, 0.86); backdrop-filter: blur(4px);
    `;

    const SWATCH_COLORS = [
        '#2563eb', '#dc2626', '#16a34a', '#f59e0b', '#9333ea',
        '#0891b2', '#ea580c', '#f8fafc', '#1e293b', '#f1c27d'
    ];
    const PIXEL_PALETTE = ['#0f172a', '#ffffff', '#facc15', '#ef4444', '#38bdf8', '#22c55e', '#f472b6', null];

    let activeBrushColor = '#0f172a';
    let mirrorMode = true;
    let previewAnimId = null;

    const prefixOptionsHtml = SPRITE_NAME_PREFIXES.map((w, i) =>
        `<option value="${i}" ${i === (draft.prefixIndex || 0) ? 'selected' : ''}>${w}</option>`
    ).join('');
    const suffixOptionsHtml = SPRITE_NAME_SUFFIXES.map((w, i) =>
        `<option value="${i}" ${i === (draft.suffixIndex || 0) ? 'selected' : ''}>${w}</option>`
    ).join('');

    const mySprites = Object.values(ncState.customSprites || {}).filter(
        s => s && (s.ownerId === lp.id || teacher)
    );
    const activeSpritesHtml = mySprites.length > 0
        ? mySprites.map(s => `
            <div style="display:flex; align-items:center; justify-content:space-between; background:#1e293b; border:1px solid #334155; border-radius:6px; padding:4px 8px; font-size:11px;">
                <span>🐾 <strong>${s.name}</strong> (${s.archetype})</span>
                <button type="button" data-del-sprite="${s.id}" style="background:#7f1d1d; color:#fca5a5; border:none; border-radius:4px; padding:2px 6px; font-weight:800; cursor:pointer;">Remove</button>
            </div>
        `).join('')
        : `<div style="font-size:10.5px; color:#94a3b8;">No custom sprites spawned yet. Design one above!</div>`;

    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #f472b6; border-radius:12px; padding:14px 18px; width:740px; max-width:96%; max-height:92%; overflow-y:auto; color:#fff; font-family:sans-serif; box-shadow:0 18px 44px rgba(0,0,0,0.75);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div>
                    <div style="font-weight:900; font-size:15px; color:#f472b6;">🎨 CUSTOM CHARACTER & ANIMAL SPRITE STUDIO</div>
                    <div style="font-size:11px; color:#94a3b8;">Assemble an articulated 3D character or animal, paint its face, and mix a 500-word name!</div>
                </div>
                <button id="nc-spr-close" type="button" style="background:transparent; border:none; color:#94a3b8; font-size:18px; font-weight:900; cursor:pointer;">✕</button>
            </div>

            <div style="display:grid; grid-template-columns: 220px 1fr; gap:14px; align-items:start;">
                <!-- Left: Live 3D Spinning Preview -->
                <div style="background:#1e293b; border:1.5px solid #475569; border-radius:10px; padding:10px; text-align:center;">
                    <canvas id="nc-spr-preview-canvas" width="196" height="210" style="width:196px; height:210px; border-radius:8px; background:#020617; display:block; margin:0 auto;"></canvas>
                    <div id="nc-spr-live-name" style="margin-top:8px; font-weight:900; font-size:13px; color:#facc15;">
                        ${buildCombinedSpriteName(draft.prefixIndex, draft.suffixIndex)}
                    </div>
                    <div style="font-size:10px; color:#94a3b8; margin-top:2px;">Live 3D Preview</div>
                </div>

                <!-- Right: Controls & 8x8 Pixel Face Painter -->
                <div style="display:flex; flex-direction:column; gap:9px;">
                    <!-- Name Mixer (500 safe words combined) -->
                    <div style="background:#1e293b; border:1px solid #334155; border-radius:8px; padding:8px;">
                        <div style="font-size:10.5px; font-weight:900; color:#facc15; margin-bottom:5px;">🏷️ MIX-AND-MATCH NAME (500 SAFE WORDS)</div>
                        <div style="display:flex; gap:6px; align-items:center;">
                            <select id="nc-spr-prefix" style="flex:1; padding:5px 7px; border-radius:6px; border:1px solid #475569; background:#0f172a; color:#fff; font-size:12px; font-weight:700;">
                                ${prefixOptionsHtml}
                            </select>
                            <select id="nc-spr-suffix" style="flex:1; padding:5px 7px; border-radius:6px; border:1px solid #475569; background:#0f172a; color:#fff; font-size:12px; font-weight:700;">
                                ${suffixOptionsHtml}
                            </select>
                            <button id="nc-spr-rand-name" type="button" style="padding:5px 9px; border-radius:6px; border:none; background:#38bdf8; color:#0f172a; font-weight:900; font-size:11px; cursor:pointer;">🎲 Mix</button>
                        </div>
                    </div>

                    <!-- Body Type, Head & Accessory -->
                    <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px;">
                        <div>
                            <label style="display:block; font-size:10px; font-weight:800; color:#cbd5e1; margin-bottom:2px;">Body & Gait</label>
                            <select id="nc-spr-archetype" style="width:100%; padding:5px; border-radius:6px; border:1px solid #475569; background:#1e293b; color:#fff; font-size:11.5px;">
                                <option value="biped" ${draft.archetype === 'biped' ? 'selected' : ''}>🚶 Character (Walk)</option>
                                <option value="quadruped" ${draft.archetype === 'quadruped' ? 'selected' : ''}>🐕 4-Leg Animal (Trot)</option>
                                <option value="hopper" ${draft.archetype === 'hopper' ? 'selected' : ''}>🦘 Kangaroo/Roo (Hop)</option>
                                <option value="flyer" ${draft.archetype === 'flyer' ? 'selected' : ''}>🦅 Winged Flyer (Soar)</option>
                            </select>
                        </div>
                        <div>
                            <label style="display:block; font-size:10px; font-weight:800; color:#cbd5e1; margin-bottom:2px;">Head Shape</label>
                            <select id="nc-spr-head" style="width:100%; padding:5px; border-radius:6px; border:1px solid #475569; background:#1e293b; color:#fff; font-size:11.5px;">
                                <option value="human" ${draft.headStyle === 'human' ? 'selected' : ''}>🧑 Human</option>
                                <option value="dog" ${draft.headStyle === 'dog' ? 'selected' : ''}>🐶 Floppy Dog</option>
                                <option value="fox" ${draft.headStyle === 'fox' ? 'selected' : ''}>🦊 Pointed Fox</option>
                                <option value="kangaroo" ${draft.headStyle === 'kangaroo' ? 'selected' : ''}>🦘 Tall-Ear Roo</option>
                                <option value="bird" ${draft.headStyle === 'bird' ? 'selected' : ''}>🦜 Crested Bird</option>
                                <option value="dragon" ${draft.headStyle === 'dragon' ? 'selected' : ''}>🐉 Horned Dragon</option>
                                <option value="robot" ${draft.headStyle === 'robot' ? 'selected' : ''}>🤖 Cyber Bot</option>
                            </select>
                        </div>
                        <div>
                            <label style="display:block; font-size:10px; font-weight:800; color:#cbd5e1; margin-bottom:2px;">Hat / Prop</label>
                            <select id="nc-spr-acc" style="width:100%; padding:5px; border-radius:6px; border:1px solid #475569; background:#1e293b; color:#fff; font-size:11.5px;">
                                <option value="none" ${draft.accessory === 'none' ? 'selected' : ''}>None</option>
                                <option value="baton" ${draft.accessory === 'baton' ? 'selected' : ''}>🪄 Conductor Baton</option>
                                <option value="guitar" ${draft.accessory === 'guitar' ? 'selected' : ''}>🎸 Electric Guitar</option>
                                <option value="crown" ${draft.accessory === 'crown' ? 'selected' : ''}>👑 Gold Crown</option>
                                <option value="wizard_hat" ${draft.accessory === 'wizard_hat' ? 'selected' : ''}>🧙 Wizard Hat</option>
                                <option value="jetpack" ${draft.accessory === 'jetpack' ? 'selected' : ''}>🚀 Jetpack</option>
                            </select>
                        </div>
                    </div>

                    <!-- Primary & Accent Colors -->
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; background:#1e293b; padding:7px; border-radius:8px; border:1px solid #334155;">
                        <div>
                            <div style="font-size:10px; font-weight:800; color:#cbd5e1; margin-bottom:4px;">Primary Body Color</div>
                            <div style="display:flex; gap:4px; flex-wrap:wrap;">
                                ${SWATCH_COLORS.map(c => `<button type="button" data-prim-col="${c}" style="width:18px; height:18px; border-radius:4px; background:${c}; border:2px solid ${draft.primaryColor === c ? '#facc15' : '#0f172a'}; cursor:pointer;"></button>`).join('')}
                            </div>
                        </div>
                        <div>
                            <div style="font-size:10px; font-weight:800; color:#cbd5e1; margin-bottom:4px;">Accent / Belly / Ear Color</div>
                            <div style="display:flex; gap:4px; flex-wrap:wrap;">
                                ${SWATCH_COLORS.map(c => `<button type="button" data-sec-col="${c}" style="width:18px; height:18px; border-radius:4px; background:${c}; border:2px solid ${draft.secondaryColor === c ? '#facc15' : '#0f172a'}; cursor:pointer;"></button>`).join('')}
                            </div>
                        </div>
                    </div>

                    <!-- 8x8 Symmetrical Face Pixel Painter -->
                    <div style="background:#1e293b; padding:8px; border-radius:8px; border:1px solid #334155;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                            <span style="font-size:10px; font-weight:900; color:#38bdf8;">🖌️ 8×8 FACE PIXEL PAINTER</span>
                            <div style="display:flex; gap:6px; align-items:center;">
                                <label style="font-size:10px; color:#cbd5e1; cursor:pointer;">
                                    <input id="nc-spr-mirror" type="checkbox" checked /> Mirror L/R
                                </label>
                                <button id="nc-spr-clear-px" type="button" style="padding:2px 6px; border-radius:4px; border:1px solid #475569; background:#0f172a; color:#cbd5e1; font-size:10px; cursor:pointer;">Reset Face</button>
                            </div>
                        </div>
                        <div style="display:flex; gap:10px; align-items:center;">
                            <div id="nc-spr-pixel-grid" style="display:grid; grid-template-columns:repeat(8, 16px); grid-template-rows:repeat(8, 16px); gap:1px; background:#0f172a; padding:3px; border-radius:6px;">
                                ${Array.from({ length: 64 }).map((_, idx) => {
                                    const fill = draft.facePixels[idx] || draft.primaryColor;
                                    return `<div data-px-idx="${idx}" style="width:16px; height:16px; background:${fill}; cursor:pointer; border-radius:2px;"></div>`;
                                }).join('')}
                            </div>
                            <div style="display:flex; flex-direction:column; gap:4px;">
                                <div style="font-size:9.5px; color:#94a3b8;">Pixel Brush:</div>
                                <div style="display:flex; gap:4px; flex-wrap:wrap; max-width:110px;">
                                    ${PIXEL_PALETTE.map((c, i) => `
                                        <button type="button" data-brush-col="${c || 'ERASE'}"
                                            style="width:20px; height:20px; border-radius:4px; background:${c || '#334155'}; color:#fff; font-size:9px; font-weight:900; border:2px solid ${i === 0 ? '#facc15' : '#0f172a'}; cursor:pointer;">
                                            ${c ? '' : '⌫'}
                                        </button>
                                    `).join('')}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Spawn Footer & Active Custom Sprites -->
            <div style="margin-top:10px; padding-top:10px; border-top:1px solid #334155; display:flex; justify-content:space-between; align-items:center; gap:10px;">
                <div style="font-size:11px; color:#cbd5e1;">
                    Spawn Cost: <strong style="color:#4ade80;">${teacher ? 'FREE (Teacher)' : `${CUSTOM_SPRITE_COST} 🎵 NoteCoins`}</strong>
                </div>
                <button id="nc-spr-spawn-btn" type="button"
                    style="padding:8px 16px; border-radius:8px; border:none; background:#f472b6; color:#0f172a; font-weight:900; font-size:12.5px; cursor:pointer;">
                    ✨ Spawn Roaming Sprite into Campus!
                </button>
            </div>

            <div style="margin-top:10px; display:flex; flex-direction:column; gap:4px;">
                <div style="font-size:10.5px; font-weight:900; color:#94a3b8;">YOUR ROAMING SPRITES IN THIS WORLD:</div>
                ${activeSpritesHtml}
            </div>
        </div>
    `;

    container.appendChild(modal);

    // Setup Live 3D Three.js Preview inside modal
    const previewCanvas = modal.querySelector('#nc-spr-preview-canvas');
    let previewRenderer = null;
    let previewScene = null;
    let previewCamera = null;
    let previewWrapper = null;

    try {
        previewRenderer = new THREE.WebGLRenderer({ canvas: previewCanvas, antialias: true, alpha: true });
        previewRenderer.setSize(196, 210);
        previewScene = new THREE.Scene();
        previewCamera = new THREE.PerspectiveCamera(45, 196 / 210, 0.1, 20);
        previewCamera.position.set(0, 1.35, 3.4);
        previewCamera.lookAt(0, 1.0, 0);

        previewScene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.25));
        const dLight = new THREE.DirectionalLight(0xfffbeb, 0.95);
        dLight.position.set(3, 5, 4);
        previewScene.add(dLight);

        previewWrapper = new THREE.Group();
        previewScene.add(previewWrapper);
    } catch (_) {}

    const rebuildPreviewModel = () => {
        if (!previewWrapper) return;
        while (previewWrapper.children.length > 0) {
            const ch = previewWrapper.children[0];
            previewWrapper.remove(ch);
            ch.traverse(o => {
                o.geometry?.dispose();
                if (Array.isArray(o.material)) o.material.forEach(m => { m.map?.dispose(); m.dispose(); });
                else if (o.material) { o.material.map?.dispose(); o.material.dispose(); }
            });
        }
        const built = buildCustomSpriteGroup(draft, false);
        previewWrapper.add(built.group);

        const nameEl = modal.querySelector('#nc-spr-live-name');
        if (nameEl) nameEl.textContent = buildCombinedSpriteName(draft.prefixIndex, draft.suffixIndex);
    };

    rebuildPreviewModel();

    const animatePreview = () => {
        if (!document.getElementById('notecraft-sprite-modal')) return;
        if (previewWrapper) previewWrapper.rotation.y += 0.022;
        if (previewRenderer && previewScene && previewCamera) {
            previewRenderer.render(previewScene, previewCamera);
        }
        previewAnimId = requestAnimationFrame(animatePreview);
    };
    previewAnimId = requestAnimationFrame(animatePreview);

    const closeModal = () => {
        if (previewAnimId) cancelAnimationFrame(previewAnimId);
        if (previewRenderer) previewRenderer.dispose();
        if (modal.parentNode) modal.parentNode.removeChild(modal);
    };

    modal.querySelector('#nc-spr-close').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') closeModal(); };

    // Name Dropdowns & Random Mixer
    const prefixSel = modal.querySelector('#nc-spr-prefix');
    const suffixSel = modal.querySelector('#nc-spr-suffix');
    prefixSel.onchange = () => { draft.prefixIndex = Number(prefixSel.value); rebuildPreviewModel(); };
    suffixSel.onchange = () => { draft.suffixIndex = Number(suffixSel.value); rebuildPreviewModel(); };
    modal.querySelector('#nc-spr-rand-name').onclick = () => {
        draft.prefixIndex = Math.floor(Math.random() * SPRITE_NAME_PREFIXES.length);
        draft.suffixIndex = Math.floor(Math.random() * SPRITE_NAME_SUFFIXES.length);
        prefixSel.value = String(draft.prefixIndex);
        suffixSel.value = String(draft.suffixIndex);
        rebuildPreviewModel();
    };

    // Archetype, Head & Accessory Selectors
    modal.querySelector('#nc-spr-archetype').onchange = (e) => { draft.archetype = e.target.value; rebuildPreviewModel(); };
    modal.querySelector('#nc-spr-head').onchange = (e) => { draft.headStyle = e.target.value; rebuildPreviewModel(); };
    modal.querySelector('#nc-spr-acc').onchange = (e) => { draft.accessory = e.target.value; rebuildPreviewModel(); };

    // Color Swatches
    modal.querySelectorAll('[data-prim-col]').forEach(btn => {
        btn.onclick = () => {
            draft.primaryColor = btn.getAttribute('data-prim-col');
            modal.querySelectorAll('[data-prim-col]').forEach(b => b.style.borderColor = '#0f172a');
            btn.style.borderColor = '#facc15';
            refreshPixelGridDom();
            rebuildPreviewModel();
        };
    });
    modal.querySelectorAll('[data-sec-col]').forEach(btn => {
        btn.onclick = () => {
            draft.secondaryColor = btn.getAttribute('data-sec-col');
            modal.querySelectorAll('[data-sec-col]').forEach(b => b.style.borderColor = '#0f172a');
            btn.style.borderColor = '#facc15';
            rebuildPreviewModel();
        };
    });

    // Pixel Grid Painting
    const refreshPixelGridDom = () => {
        modal.querySelectorAll('[data-px-idx]').forEach(cell => {
            const idx = Number(cell.getAttribute('data-px-idx'));
            cell.style.background = draft.facePixels[idx] || draft.primaryColor;
        });
    };

    modal.querySelector('#nc-spr-mirror').onchange = (e) => { mirrorMode = e.target.checked; };
    modal.querySelector('#nc-spr-clear-px').onclick = () => {
        draft.facePixels = Array(64).fill(null);
        refreshPixelGridDom();
        rebuildPreviewModel();
    };

    modal.querySelectorAll('[data-brush-col]').forEach(btn => {
        btn.onclick = () => {
            const val = btn.getAttribute('data-brush-col');
            activeBrushColor = val === 'ERASE' ? null : val;
            modal.querySelectorAll('[data-brush-col]').forEach(b => b.style.borderColor = '#0f172a');
            btn.style.borderColor = '#facc15';
        };
    });

    modal.querySelectorAll('[data-px-idx]').forEach(cell => {
        cell.onclick = () => {
            const idx = Number(cell.getAttribute('data-px-idx'));
            draft.facePixels[idx] = activeBrushColor;
            if (mirrorMode) {
                const row = Math.floor(idx / 8);
                const col = idx % 8;
                const mirrorIdx = row * 8 + (7 - col);
                draft.facePixels[mirrorIdx] = activeBrushColor;
            }
            refreshPixelGridDom();
            rebuildPreviewModel();
        };
    });

    // Remove Existing Custom Sprite
    modal.querySelectorAll('[data-del-sprite]').forEach(btn => {
        btn.onclick = async () => {
            const sid = btn.getAttribute('data-del-sprite');
            await removeCustomSprite(sid);
            showNoteCraftToast('🗑️ Removed custom sprite from campus.', '#94a3b8', 1800);
            handleSpriteBuilderModal();
        };
    });

    // Spawn New Custom Sprite into World
    modal.querySelector('#nc-spr-spawn-btn').onclick = async () => {
        if (!teacher && lp.noteCoins < CUSTOM_SPRITE_COST) {
            showNoteCraftToast(`Need ${CUSTOM_SPRITE_COST} NoteCoins to spawn a custom sprite!`, '#f87171', 2400);
            return;
        }
        if (!teacher) {
            lp.noteCoins -= CUSTOM_SPRITE_COST;
            saveStudentWallet(lp.name);
        }

        const spawnX = Math.max(-WORLD_HALF_X + 4, Math.min(WORLD_HALF_X - 4, lp.x - Math.sin(lp.yaw) * 3.5));
        const spawnZ = Math.max(-WORLD_HALF_Z + 4, Math.min(WORLD_HALF_Z - 4, lp.z - Math.cos(lp.yaw) * 3.5));
        const chosenName = buildCombinedSpriteName(draft.prefixIndex, draft.suffixIndex);

        const spriteObj = {
            id: `cspr_${lp.id}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            name: chosenName,
            archetype: draft.archetype,
            headStyle: draft.headStyle,
            accessory: draft.accessory,
            primaryColor: draft.primaryColor,
            secondaryColor: draft.secondaryColor,
            eyeColor: draft.eyeColor || '#0f172a',
            facePixels: [...draft.facePixels],
            homeX: spawnX,
            homeZ: spawnZ,
            x: spawnX,
            y: draft.archetype === 'flyer' ? 6.8 : 2,
            z: spawnZ,
            targetX: spawnX + 4,
            targetZ: spawnZ + 4,
            yaw: lp.yaw + Math.PI,
            walkPhase: 0,
            pauseTimer: 0,
            ownerId: lp.id,
            ownerName: lp.name || 'Builder'
        };

        closeModal();
        await syncCustomSpriteSpawn(spriteObj);
        showNoteCraftToast(`✨ "${chosenName}" is now roaming the campus!`, '#f472b6', 3400);
    };
}

// ==========================================
// WALK-ON NOTE BLOCKS & PARKOUR OBBY
// ==========================================
function updateWalkOnMechanics(now) {
    const lp = ncState.localPlayer;
    const fx = Math.floor(lp.x);
    const fy = Math.floor(lp.y - 0.15);
    const fz = Math.floor(lp.z);
    const footBlock = getBlockAt(fx, fy, fz);

    if (footBlock === BLOCKS.NOTE_BLOCK) {
        const key = `${fx}_${fy}_${fz}`;
        if (key !== lastWalkedNoteKey || (now - lastWalkedNoteAt) > 450) {
            lastWalkedNoteKey = key;
            lastWalkedNoteAt = now;
            const warpInfo = getNoteWarpAt(fx, fy, fz);
            const pitch = warpInfo?.note || lp.lastPlayedNote || 'C4';
            playSynthNoteFrequency(pitch, 0.42);
            showNoteCraftToast(`🎹 Stepped on Note Block: ♪ ${pitch}`, '#facc15', 1100);

            if (parkourState.timerStartedAt > 0 && (now - parkourState.timerStartedAt) > 1500) {
                const elapsedSec = ((now - parkourState.timerStartedAt) / 1000).toFixed(2);
                parkourState.timerStartedAt = 0;
                const isRecord = parkourState.bestTimeSec === null || Number(elapsedSec) < parkourState.bestTimeSec;
                if (isRecord) parkourState.bestTimeSec = Number(elapsedSec);
                showNoteCraftToast(
                    `🏁 Obby Course Finished in ${elapsedSec}s!${isRecord ? ' 🏆 NEW RECORD!' : ''}`,
                    '#4ade80',
                    3500
                );
            }
        }
    } else {
        lastWalkedNoteKey = '';
    }

    if (parkourState.checkpoint && (now - parkourState.lastFireRespawnAt) > 1000) {
        const bodyBlock = getBlockAt(Math.floor(lp.x), Math.floor(lp.y + 0.3), Math.floor(lp.z));
        if (footBlock === BLOCKS.FIRE || bodyBlock === BLOCKS.FIRE) {
            parkourState.lastFireRespawnAt = now;
            lp.x = parkourState.checkpoint.x;
            lp.y = parkourState.checkpoint.y;
            lp.z = parkourState.checkpoint.z;
            lp.velocity = { x: 0, y: 0, z: 0 };
            parkourState.timerStartedAt = now;
            showNoteCraftToast('🔥 Touched Fire! Respawned at Checkpoint — Timer restarted!', '#f87171', 2200);
        }
    }
}

function handleSetParkourCheckpoint() {
    const lp = ncState.localPlayer;
    parkourState.checkpoint = { x: lp.x, y: lp.y + 0.2, z: lp.z };
    parkourState.timerStartedAt = performance.now();
    showNoteCraftToast(
        `🚩 Obby Checkpoint set at (${Math.round(lp.x)}, ${Math.round(lp.y)}, ${Math.round(lp.z)})! Timer running — step on a Note Block to finish!`,
        '#38bdf8',
        3400
    );
}

// ==========================================
// HOLLOW ROOM SHELL BRUSH
// ==========================================
function handleHollowShellBrushPlacement() {
    const target = ncState.targetBlock;
    const lp = ncState.localPlayer;
    if (!target || !target.hit) return true;

    const blockId = lp.inventory[lp.selectedSlot];
    const isPrefab = (blockId === BLOCKS.TREE || blockId === BLOCKS.ROCK || blockId === BLOCKS.DRAGON || blockId === BLOCKS.GRENADE);
    if (!blockId || isPrefab) return false;

    const px = target.x + target.normal.x;
    const py = target.y + target.normal.y;
    const pz = target.z + target.normal.z;
    const endPt = { x: px, y: Math.max(2, py), z: pz };

    if (!ncState.brushAnchor) {
        ncState.brushAnchor = endPt;
        showNoteCraftToast(
            `📦 HOLLOW ROOM corner 1 set at (${endPt.x}, ${endPt.y}, ${endPt.z}) — click opposite top corner!`,
            '#38bdf8',
            2600
        );
        return true;
    }

    const a = ncState.brushAnchor;
    ncState.brushAnchor = null;

    const minX = Math.min(a.x, endPt.x);
    const maxX = Math.max(a.x, endPt.x);
    const minY = Math.max(2, Math.min(a.y, endPt.y));
    const maxY = Math.max(minY, Math.max(a.y, endPt.y));
    const minZ = Math.min(a.z, endPt.z);
    const maxZ = Math.max(a.z, endPt.z);

    const coords = [];
    for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
            for (let z = minZ; z <= maxZ; z++) {
                const isShell = (x === minX || x === maxX || y === minY || y === maxY || z === minZ || z === maxZ);
                if (isShell) coords.push({ x, y, z });
            }
        }
    }

    if (coords.length > MAX_BRUSH_SPAN) {
        showNoteCraftToast(`Hollow shell too large (${coords.length} > ${MAX_BRUSH_SPAN} blocks).`, '#f87171', 2600);
        return true;
    }

    const teacher = isTeacherBuilder();
    const unitCost = teacher ? 0 : (BLOCK_COSTS[blockId] || 0);
    const candidates = [];
    for (const pt of coords) {
        const prev = getBlockAt(pt.x, pt.y, pt.z);
        if (prev === blockId) continue;
        if (!canUserModifyBlock(pt.x, pt.y, pt.z)) continue;
        candidates.push({ x: pt.x, y: pt.y, z: pt.z, prev });
    }

    const totalCost = teacher ? 0 : unitCost * candidates.length;
    if (!teacher && lp.noteCoins < totalCost) {
        showNoteCraftToast(`Need ${totalCost} NoteCoins to build this hollow room!`, '#f87171', 2400);
        return true;
    }

    const generatedChanges = [];
    const recordedUndo = [];
    for (const item of candidates) {
        const c = setBlockAt(item.x, item.y, item.z, blockId);
        if (c) {
            generatedChanges.push(c);
            recordedUndo.push({ x: item.x, y: item.y, z: item.z, prevBlockId: item.prev, refundedCost: 0, change: c });
        }
    }

    if (generatedChanges.length > 0) {
        if (!teacher) lp.noteCoins -= totalCost;
        recordedUndo[0].refundedCost = totalCost;
        pushUndoEntry(recordedUndo);
        syncBatchBlockChanges(generatedChanges);
        if (!teacher) saveStudentWallet(lp.name);
        showNoteCraftToast(`🏠 Built Hollow Room Shell (${generatedChanges.length} blocks)!`, '#4ade80', 2400);
    }
    return true;
}

// ==========================================
// COPY & STAMP BLUEPRINT TOOL (7x7x7)
// ==========================================
function handleCopyBlueprintAction() {
    const target = ncState.targetBlock;
    if (!target || !target.hit) {
        showNoteCraftToast('Aim at a structure first, then press [C] to copy a 7×7×7 blueprint!', '#facc15', 2200);
        return;
    }

    const items = [];
    const baseY = Math.max(2, target.y);
    for (let dx = -3; dx <= 3; dx++) {
        for (let dy = 0; dy <= 6; dy++) {
            for (let dz = -3; dz <= 3; dz++) {
                const bid = getBlockAt(target.x + dx, baseY + dy, target.z + dz);
                if (bid && bid !== BLOCKS.AIR) {
                    items.push({ dx, dy, dz, blockId: bid });
                }
            }
        }
    }

    if (items.length === 0) {
        showNoteCraftToast('No blocks found to copy in that 7×7×7 area.', '#94a3b8', 2000);
        return;
    }

    copiedBlueprint = {
        items,
        sourceYaw: ncState.localPlayer.yaw
    };
    showNoteCraftToast(`📋 Copied Blueprint (${items.length} blocks)! Aim & press [Shift+V] to stamp!`, '#38bdf8', 3000);
}

function handleStampBlueprintAction() {
    if (!copiedBlueprint || copiedBlueprint.items.length === 0) {
        showNoteCraftToast('No blueprint copied yet! Aim at a build and press [C] first.', '#facc15', 2200);
        return;
    }

    const target = ncState.targetBlock;
    const lp = ncState.localPlayer;
    const anchorX = target && target.hit ? (target.x + target.normal.x) : Math.round(lp.x - Math.sin(lp.yaw) * 5);
    const anchorY = target && target.hit ? Math.max(2, target.y + target.normal.y) : 2;
    const anchorZ = target && target.hit ? (target.z + target.normal.z) : Math.round(lp.z - Math.cos(lp.yaw) * 5);

    const deltaTurns = (Math.round((lp.yaw - copiedBlueprint.sourceYaw) / (Math.PI / 2)) + 4) & 3;
    const rotate = (dx, dz) => {
        if (deltaTurns === 1) return { rx: -dz, rz: dx };
        if (deltaTurns === 2) return { rx: -dx, rz: -dz };
        if (deltaTurns === 3) return { rx: dz, rz: -dx };
        return { rx: dx, rz: dz };
    };

    const teacher = isTeacherBuilder();
    let totalCost = 0;
    const candidates = [];

    for (const item of copiedBlueprint.items) {
        const { rx, rz } = rotate(item.dx, item.dz);
        const bx = anchorX + rx;
        const by = anchorY + item.dy;
        const bz = anchorZ + rz;

        if (bx < -WORLD_HALF_X + 1 || bx >= WORLD_HALF_X - 1 || bz < -WORLD_HALF_Z + 1 || bz >= WORLD_HALF_Z - 1) continue;
        if (by < 2 || by >= 23) continue;
        if (!canUserModifyBlock(bx, by, bz)) continue;

        const prev = getBlockAt(bx, by, bz);
        if (prev === item.blockId) continue;
        totalCost += teacher ? 0 : (BLOCK_COSTS[item.blockId] || 0);
        candidates.push({ x: bx, y: by, z: bz, blockId: item.blockId, prev });
    }

    if (candidates.length === 0) {
        showNoteCraftToast('Nothing new to stamp here.', '#94a3b8', 1800);
        return;
    }

    if (!teacher && lp.noteCoins < totalCost) {
        showNoteCraftToast(`Need ${totalCost} NoteCoins to stamp this blueprint!`, '#f87171', 2400);
        return;
    }

    const generatedChanges = [];
    const recordedUndo = [];
    for (const item of candidates) {
        const c = setBlockAt(item.x, item.y, item.z, item.blockId);
        if (c) {
            generatedChanges.push(c);
            recordedUndo.push({ x: item.x, y: item.y, z: item.z, prevBlockId: item.prev, refundedCost: 0, change: c });
        }
    }

    if (generatedChanges.length > 0) {
        if (!teacher) lp.noteCoins -= totalCost;
        recordedUndo[0].refundedCost = totalCost;
        pushUndoEntry(recordedUndo);
        syncBatchBlockChanges(generatedChanges);
        syncRiverCrocodiles(true);
        if (!teacher) saveStudentWallet(lp.name);
        showNoteCraftToast(`🖨️ Stamped Blueprint (${generatedChanges.length} blocks)!`, '#4ade80', 2600);
    }
}

// ==========================================
// ERC CAMPUS SIGHT-READING TREASURE HUNT
// ==========================================
function initTreasureHuntMarkers(scene) {
    disposeTreasureHuntMarkers(scene);
    if (!scene) return;

    const geo = new THREE.OctahedronGeometry(0.45, 0);
    for (const q of TREASURE_QUESTS) {
        if (completedTreasureIds.has(q.id)) continue;
        const mat = new THREE.MeshBasicMaterial({ color: 0xfacc15, wireframe: false });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(q.x + 0.5, q.y, q.z + 0.5);
        scene.add(mesh);
        treasureMeshes.push({ quest: q, mesh, mat });
    }
}

function updateTreasureHunt(now) {
    const lp = ncState.localPlayer;
    for (let i = treasureMeshes.length - 1; i >= 0; i--) {
        const entry = treasureMeshes[i];
        entry.mesh.rotation.y = now * 0.0025;
        entry.mesh.position.y = entry.quest.y + Math.sin(now * 0.004 + i) * 0.25;

        const dist = Math.hypot(entry.quest.x + 0.5 - lp.x, entry.quest.z + 0.5 - lp.z);
        if (dist < 1.8 && (!activeTreasureQuest || activeTreasureQuest.id !== entry.quest.id)) {
            activeTreasureQuest = entry.quest;
            treasureNoteProgress = 0;
            showNoteCraftToast(
                `🎵 TREASURE AT ${entry.quest.zone.toUpperCase()}! Play: ${entry.quest.notes.join(' → ')} (+50 NoteCoins)`,
                '#facc15',
                6000
            );
        }
    }
}

function checkTreasureQuestNote(normalizedNote) {
    if (!activeTreasureQuest) return false;
    const expected = activeTreasureQuest.notes[treasureNoteProgress];
    if (normalizedNote === expected) {
        treasureNoteProgress++;
        if (treasureNoteProgress >= activeTreasureQuest.notes.length) {
            const finished = activeTreasureQuest;
            activeTreasureQuest = null;
            treasureNoteProgress = 0;
            completedTreasureIds.add(finished.id);

            const scene = getThreeScene();
            const idx = treasureMeshes.findIndex(m => m.quest.id === finished.id);
            if (idx >= 0) {
                if (scene) scene.remove(treasureMeshes[idx].mesh);
                treasureMeshes[idx].mesh.geometry?.dispose();
                treasureMeshes[idx].mat?.dispose();
                treasureMeshes.splice(idx, 1);
            }

            if (!isTeacherBuilder()) {
                ncState.localPlayer.noteCoins += 50;
                saveStudentWallet(ncState.localPlayer.name);
            }
            showNoteCraftToast(
                `🏆 ${finished.zone} Sight-Reading Complete! +50 NoteCoins (${completedTreasureIds.size}/${TREASURE_QUESTS.length})!`,
                '#4ade80',
                3800
            );
            return true;
        } else {
            const nextNote = activeTreasureQuest.notes[treasureNoteProgress];
            showNoteCraftToast(
                `✅ Good! Next note for ${activeTreasureQuest.zone}: ${nextNote} (${treasureNoteProgress}/${activeTreasureQuest.notes.length})`,
                '#38bdf8',
                2500
            );
            return true;
        }
    }
    return false;
}

function disposeTreasureHuntMarkers(scene) {
    for (const entry of treasureMeshes) {
        if (scene) scene.remove(entry.mesh);
        entry.mesh.geometry?.dispose();
        entry.mat?.dispose();
    }
    treasureMeshes = [];
}

// ==========================================
// DAY / SUNSET / MIDNIGHT CYCLE ([Y])
// ==========================================
function cycleSkyLightingPreset() {
    const scene = getThreeScene();
    if (!scene) return;
    skyPresetIndex = (skyPresetIndex + 1) % SKY_PRESETS.length;
    const preset = SKY_PRESETS[skyPresetIndex];

    scene.background = new THREE.Color(preset.sky);
    if (scene.fog) scene.fog.color = new THREE.Color(preset.fog);

    scene.traverse((obj) => {
        if (obj.isHemisphereLight) {
            obj.intensity = preset.hemi;
        } else if (obj.isDirectionalLight) {
            obj.intensity = preset.dir;
            obj.color = new THREE.Color(preset.dirColor);
        }
    });

    showNoteCraftToast(`🌅 Sky Lighting: ${preset.name}`, '#facc15', 2000);
}

// ==========================================
// QUICK CAMPUS & TEAMMATE TELEPORT ([J])
// ==========================================
function handleTeleportMenuModal() {
    if (document.pointerLockElement) {
        document.exitPointerLock?.();
    }

    const existing = document.getElementById('notecraft-teleport-modal');
    if (existing) existing.remove();

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-teleport-modal';
    modal.style.cssText = `
        position: absolute; inset: 0; z-index: 127;
        display: flex; align-items: center; justify-content: center;
        background: rgba(15, 23, 42, 0.82); backdrop-filter: blur(4px);
    `;

    const remoteList = Object.values(ncState.remotePlayers || {});
    const teammatesHtml = remoteList.length > 0
        ? remoteList.map((p, idx) => `
            <button type="button" data-tp-player="${idx}"
                style="padding:7px 10px; border-radius:7px; border:1px solid #38bdf8; background:#1e293b; color:#f8fafc; font-weight:800; font-size:11.5px; text-align:left; cursor:pointer;">
                ${p.avatar || '🏃'} Teleport to ${p.name || 'Classmate'}
            </button>
        `).join('')
        : `<div style="font-size:11px; color:#94a3b8;">No other classmates online in this world right now.</div>`;

    const waypointsHtml = CAMPUS_WAYPOINTS.map((wp, idx) => `
        <button type="button" data-tp-wp="${idx}"
            style="padding:7px 10px; border-radius:7px; border:1px solid #475569; background:#1e293b; color:#f8fafc; font-weight:800; font-size:11.5px; text-align:left; cursor:pointer;">
            ${wp.label}
        </button>
    `).join('');

    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #38bdf8; border-radius:12px; padding:16px 20px; width:460px; max-width:94%; max-height:88%; overflow-y:auto; color:#fff; font-family:sans-serif; box-shadow:0 16px 40px rgba(0,0,0,0.7);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <div style="font-weight:900; font-size:15px; color:#38bdf8;">🧭 CAMPUS & TEAMMATE TELEPORT</div>
                <button id="nc-tp-close" type="button" style="background:transparent; border:none; color:#94a3b8; font-size:18px; font-weight:900; cursor:pointer;">✕</button>
            </div>
            <div style="font-size:11px; font-weight:900; color:#facc15; margin-bottom:6px;">📍 CAMPUS LANDMARKS</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:12px;">
                ${waypointsHtml}
            </div>
            <div style="font-size:11px; font-weight:900; color:#4ade80; margin-bottom:6px;">👥 ONLINE CLASSMATES</div>
            <div style="display:grid; grid-template-columns:1fr; gap:6px;">
                ${teammatesHtml}
            </div>
        </div>
    `;

    container.appendChild(modal);
    const closeModal = () => { if (modal.parentNode) modal.parentNode.removeChild(modal); };
    modal.querySelector('#nc-tp-close').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') closeModal(); };

    modal.querySelectorAll('[data-tp-wp]').forEach(btn => {
        btn.onclick = () => {
            const wp = CAMPUS_WAYPOINTS[Number(btn.getAttribute('data-tp-wp'))];
            closeModal();
            if (!wp) return;
            const lp = ncState.localPlayer;
            lp.x = wp.x; lp.y = wp.y; lp.z = wp.z;
            lp.velocity = { x: 0, y: 0, z: 0 };
            showNoteCraftToast(`🧭 Teleported to ${wp.label}!`, '#38bdf8', 2200);
        };
    });

    modal.querySelectorAll('[data-tp-player]').forEach(btn => {
        btn.onclick = () => {
            const targetP = remoteList[Number(btn.getAttribute('data-tp-player'))];
            closeModal();
            if (!targetP) return;
            const lp = ncState.localPlayer;
            lp.x = Number(targetP.x || 12) + 1.5;
            lp.y = Number(targetP.y || 3) + 0.5;
            lp.z = Number(targetP.z || 2) + 1.5;
            lp.velocity = { x: 0, y: 0, z: 0 };
            showNoteCraftToast(`🤝 Teleported to ${targetP.name}!`, '#4ade80', 2200);
        };
    });
}

// ==========================================
// SAFE PRESET ROOM LABELS ([N])
// ==========================================
function handlePresetLabelModal() {
    if (document.pointerLockElement) {
        document.exitPointerLock?.();
    }

    const existing = document.getElementById('notecraft-label-modal');
    if (existing) existing.remove();

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-label-modal';
    modal.style.cssText = `
        position: absolute; inset: 0; z-index: 127;
        display: flex; align-items: center; justify-content: center;
        background: rgba(15, 23, 42, 0.82); backdrop-filter: blur(4px);
    `;

    const optionsHtml = SAFE_PRESET_LABELS.map((lbl, idx) => `
        <button type="button" data-lbl-idx="${idx}"
            style="padding:8px 10px; border-radius:7px; border:1px solid #facc15; background:#1e293b; color:#fff; font-weight:800; font-size:12px; cursor:pointer;">
            ${lbl}
        </button>
    `).join('');

    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #facc15; border-radius:12px; padding:16px 20px; width:400px; max-width:94%; color:#fff; font-family:sans-serif; box-shadow:0 16px 40px rgba(0,0,0,0.7);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="font-weight:900; font-size:14.5px; color:#facc15;">🏷️ PLACE SCHOOL ZONE LABEL</div>
                <button id="nc-lbl-close" type="button" style="background:transparent; border:none; color:#94a3b8; font-size:18px; font-weight:900; cursor:pointer;">✕</button>
            </div>
            <div style="font-size:11px; color:#94a3b8; margin-bottom:10px;">Choose a preset sign to float above your current build spot:</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:7px;">
                ${optionsHtml}
            </div>
        </div>
    `;

    container.appendChild(modal);
    const closeModal = () => { if (modal.parentNode) modal.parentNode.removeChild(modal); };
    modal.querySelector('#nc-lbl-close').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') closeModal(); };

    modal.querySelectorAll('[data-lbl-idx]').forEach(btn => {
        btn.onclick = () => {
            const labelText = SAFE_PRESET_LABELS[Number(btn.getAttribute('data-lbl-idx'))];
            closeModal();
            const scene = getThreeScene();
            if (!scene || !labelText) return;

            const lp = ncState.localPlayer;
            const target = ncState.targetBlock;
            const sx = target && target.hit ? target.x + 0.5 : lp.x;
            const sy = target && target.hit ? target.y + 1.8 : lp.y + 2.5;
            const sz = target && target.hit ? target.z + 0.5 : lp.z;

            const canvas = document.createElement('canvas');
            canvas.width = 320;
            canvas.height = 68;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.roundRect(8, 8, 304, 52, 12);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 22px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(labelText, 160, 35);

            const tex = new THREE.CanvasTexture(canvas);
            tex.colorSpace = THREE.SRGBColorSpace;
            const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
            const sprite = new THREE.Sprite(mat);
            sprite.position.set(sx, sy, sz);
            sprite.scale.set(3.2, 0.68, 1);
            scene.add(sprite);
            presetLabelSprites.push({ sprite, mat, tex });

            showNoteCraftToast(`🏷️ Placed "${labelText}" sign!`, '#facc15', 2200);
        };
    });
}

function disposePresetLabels(scene) {
    for (const item of presetLabelSprites) {
        if (scene) scene.remove(item.sprite);
        item.tex?.dispose();
        item.mat?.dispose();
    }
    presetLabelSprites = [];
}

// ==========================================
// POSTCARD SCREENSHOT CAPTURE ([F2])
// ==========================================
function captureCampusPostcard() {
    const glCanvas = document.getElementById('notecraft-canvas');
    if (!glCanvas) return;

    render3DFrame(performance.now());

    const out = document.createElement('canvas');
    out.width = glCanvas.width;
    out.height = glCanvas.height;
    const ctx = out.getContext('2d');
    ctx.drawImage(glCanvas, 0, 0);

    const barH = 44;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(0, out.height - barH, out.width, barH);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`🏫 EDMUND RICE COLLEGE — NOTECRAFT CAMPUS BUILDER`, 18, out.height - 16);

    ctx.fillStyle = '#38bdf8';
    ctx.textAlign = 'right';
    ctx.fillText(`Builder: ${ncState.localPlayer.name || 'Student'}`, out.width - 18, out.height - 16);

    const link = document.createElement('a');
    link.download = `notecraft_postcard_${Date.now()}.png`;
    link.href = out.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showNoteCraftToast('📸 Saved Campus Postcard PNG!', '#4ade80', 2600);
}

// ==========================================
// EXPORT / BUILDINGS / WORLDS / IMPORT MODALS
// ==========================================
async function handleExportWorldAction() {
    const res = exportWorldSnapshotJson(ncState.localPlayer.name);
    if (res?.ok) {
        showNoteCraftToast(`⬇️ Downloaded ${res.filename} (${res.blockCount} blocks)!`, '#4ade80', 3000);
        if (isTeacherBuilder()) {
            await saveWorldSnapshot(ncState.localPlayer.name);
        }
    } else {
        showNoteCraftToast('⚠️ Could not export world file.', '#f87171', 2400);
    }
}

function handleInstantBuildingsModal() {
    if (document.pointerLockElement) {
        document.exitPointerLock?.();
    }

    const existingModal = document.getElementById('notecraft-buildings-modal');
    if (existingModal) existingModal.remove();

    const teacher = isTeacherBuilder();
    const lp = ncState.localPlayer;
    const container = document.getElementById('visualizer-wrapper') || document.body;

    const modal = document.createElement('div');
    modal.id = 'notecraft-buildings-modal';
    modal.style.cssText = `
        position: absolute; inset: 0; z-index: 126;
        display: flex; align-items: center; justify-content: center;
        background: rgba(15, 23, 42, 0.84); backdrop-filter: blur(4px);
    `;

    const cardsHtml = BUILDING_PREFABS.map((b, idx) => {
        const displayCost = teacher ? 'FREE (Teacher)' : `${b.cost} 🎵 NoteCoins`;
        const canAfford = teacher || lp.noteCoins >= b.cost;
        return `
            <div style="background:#1e293b; border:1.5px solid ${b.accentColor}; border-radius:10px; padding:10px; display:flex; flex-direction:column; justify-content:space-between; gap:6px;">
                <div>
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
                        <span style="font-size:12.5px; font-weight:900; color:#f8fafc;">${b.icon} ${b.name}</span>
                        <span style="font-size:10px; font-weight:800; background:#0f172a; color:${b.accentColor}; padding:2px 6px; border-radius:4px;">${b.sizeLabel}</span>
                    </div>
                    <div style="font-size:10.5px; color:#cbd5e1; margin-top:4px; line-height:1.3;">${b.description}</div>
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
                    <span style="font-size:11px; font-weight:900; color:${canAfford ? '#4ade80' : '#f87171'};">${displayCost}</span>
                    <button type="button" data-build-idx="${idx}"
                        style="padding:5px 11px; border-radius:6px; border:none; background:${canAfford ? b.accentColor : '#475569'}; color:#0f172a; font-weight:900; font-size:11px; cursor:pointer;">
                        ⚡ Build Now
                    </button>
                </div>
            </div>
        `;
    }).join('');

    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #38bdf8; border-radius:12px; padding:16px 20px; width:640px; max-width:95%; max-height:90%; overflow-y:auto; color:#fff; font-family:sans-serif; box-shadow:0 16px 40px rgba(0,0,0,0.7);">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px;">
                <div>
                    <div style="font-weight:900; font-size:15px; color:#38bdf8;">🏛️ INSTANT ARCHITECTURAL BUILDINGS (10 STYLES)</div>
                    <div style="font-size:11px; color:#94a3b8;">Constructs the entire multi-block building instantly in front of where you are facing!</div>
                </div>
                <button id="nc-bld-close" type="button" style="background:transparent; border:none; color:#94a3b8; font-size:18px; font-weight:900; cursor:pointer;">✕</button>
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:9px; margin-top:10px;">
                ${cardsHtml}
            </div>
        </div>
    `;

    container.appendChild(modal);

    const closeModal = () => {
        if (modal.parentNode) modal.parentNode.removeChild(modal);
    };

    modal.querySelector('#nc-bld-close').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') closeModal();
    };

    modal.querySelectorAll('[data-build-idx]').forEach(btn => {
        btn.onclick = async () => {
            const idx = Number(btn.getAttribute('data-build-idx'));
            ncState.selectedBuildingIndex = idx;
            closeModal();

            const res = placeInstantBuildingPrefab(idx);
            if (!res) return;
            if (res.error === 'INSUFFICIENT_COINS') {
                showNoteCraftToast(`Need ${res.cost} NoteCoins to construct ${res.prefab.name}!`, '#f87171', 2800);
                return;
            }
            if (res.error === 'NO_SPACE') {
                showNoteCraftToast('⚠️ No clear build space here (area may be locked or out of bounds).', '#f87171', 2800);
                return;
            }
            if (res.changes && res.changes.length > 0) {
                syncBatchBlockChanges(res.changes);
                syncRiverCrocodiles(true);
                if (!isTeacherBuilder()) saveStudentWallet(ncState.localPlayer.name);
                showNoteCraftToast(
                    `🏛️ Built ${res.prefab.icon} ${res.prefab.name} (${res.blockCount} blocks)! Press [Z] to Undo.`,
                    '#4ade80',
                    3400
                );
            }
        };
    });
}

async function handleWorldsAndTeamsModal() {
    if (document.pointerLockElement) {
        document.exitPointerLock?.();
    }

    const existingModal = document.getElementById('notecraft-worlds-modal');
    if (existingModal) existingModal.remove();

    const lp = ncState.localPlayer;
    const playerInfo = { id: lp.id, name: lp.name, avatar: lp.avatar };
    const accessibleWorlds = await fetchAccessibleWorlds(playerInfo);

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-worlds-modal';
    modal.style.cssText = `
        position: absolute; inset: 0; z-index: 125;
        display: flex; align-items: center; justify-content: center;
        background: rgba(15, 23, 42, 0.82); backdrop-filter: blur(4px);
    `;

    const currentName = ncState.worldMeta?.name || 'Edmund Rice College Campus';
    const isCustom = isCustomWorld();
    const isOwner = isCustom && (!ncState.worldMeta?.ownerId || ncState.worldMeta.ownerId === lp.id);
    const membersList = Object.values(ncState.worldMeta?.members || {});

    const worldOptionsHtml = accessibleWorlds.map(w => {
        const activeTag = w.id === ncState.worldId ? ' (Current)' : '';
        const roleTag = w.role === 'owner' ? '👑 Owner' : (w.role === 'teammate' ? '🤝 Teammate' : '🏫 Public');
        return `
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; padding:6px 8px; border-radius:6px; background:#1e293b; border:1px solid ${w.id === ncState.worldId ? '#c084fc' : '#334155'}; margin-bottom:5px;">
                <div style="min-width:0;">
                    <div style="font-size:12px; font-weight:800; color:#f8fafc; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${w.name}${activeTag}</div>
                    <div style="font-size:10px; color:#94a3b8;">${roleTag} • Host: ${w.ownerName}</div>
                </div>
                ${w.id !== ncState.worldId
                    ? `<button data-switch-world="${w.id}" type="button" style="padding:5px 10px; border-radius:6px; border:none; background:#38bdf8; color:#0f172a; font-weight:900; font-size:11px; cursor:pointer; flex-shrink:0;">Enter</button>`
                    : `<span style="font-size:10px; font-weight:900; color:#4ade80; flex-shrink:0;">ACTIVE</span>`
                }
            </div>
        `;
    }).join('');

    const teamSectionHtml = isCustom ? `
        <div style="margin-top:10px; padding-top:10px; border-top:1px solid #334155;">
            <div style="font-size:11px; font-weight:900; color:#38bdf8; margin-bottom:5px;">✏️ RENAME WORLD & TEAM INVITES</div>
            ${isOwner ? `
                <div style="display:flex; gap:6px; margin-bottom:8px;">
                    <input id="nc-rename-input" type="text" value="${currentName.replace(/"/g, '&quot;')}" placeholder="New world name..."
                        style="flex:1; padding:6px 8px; border-radius:6px; border:1px solid #475569; background:#1e293b; color:#fff; font-size:12px; outline:none;" />
                    <button id="nc-rename-btn" type="button"
                        style="padding:6px 10px; border-radius:6px; border:none; background:#facc15; color:#0f172a; font-weight:900; font-size:11px; cursor:pointer;">Rename</button>
                </div>
                <div style="display:flex; gap:6px; margin-bottom:6px;">
                    <input id="nc-invite-input" type="text" placeholder="Invite teammate by student name..."
                        style="flex:1; padding:6px 8px; border-radius:6px; border:1px solid #475569; background:#1e293b; color:#fff; font-size:12px; outline:none;" />
                    <button id="nc-invite-btn" type="button"
                        style="padding:6px 10px; border-radius:6px; border:none; background:#4ade80; color:#0f172a; font-weight:900; font-size:11px; cursor:pointer;">+ Invite</button>
                </div>
            ` : ''}
            <div style="font-size:10.5px; color:#cbd5e1; margin-bottom:4px;">
                World Invite Code: <code style="background:#020617; padding:2px 6px; border-radius:4px; color:#facc15; user-select:all;">${ncState.worldId}</code>
            </div>
            <div style="font-size:10.5px; color:#94a3b8;">
                Team Contributors (${membersList.length}): ${membersList.map(m => m.name).join(', ') || lp.name}
            </div>
        </div>
    ` : '';

    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #c084fc; border-radius:12px; padding:16px 20px; width:410px; max-width:94%; max-height:90%; overflow-y:auto; color:#fff; font-family:sans-serif; box-shadow:0 14px 36px rgba(0,0,0,0.65);">
            <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
                <div style="font-weight:900; font-size:15px; color:#c084fc;">👥 WORLDS & TEAM BUILDER</div>
                <button id="nc-worlds-close" type="button" style="background:transparent; border:none; color:#94a3b8; font-size:16px; font-weight:900; cursor:pointer;">✕</button>
            </div>

            <div style="font-size:11px; font-weight:900; color:#4ade80; margin-bottom:4px;">🧬 DUPLICATE CURRENT WORLD</div>
            <div style="display:flex; gap:6px; margin-bottom:10px;">
                <input id="nc-dup-name" type="text" placeholder="Name your new world (e.g. Year 8 Band Campus)..."
                    style="flex:1; padding:7px 9px; border-radius:6px; border:1px solid #475569; background:#1e293b; color:#fff; font-size:12px; outline:none;" />
                <button id="nc-dup-btn" type="button"
                    style="padding:7px 12px; border-radius:6px; border:none; background:#a855f7; color:#fff; font-weight:900; font-size:11.5px; cursor:pointer;">Duplicate</button>
            </div>

            <div style="font-size:11px; font-weight:900; color:#38bdf8; margin-bottom:4px;">🌍 YOUR WORLDS & TEAM INVITES</div>
            <div style="max-height:130px; overflow-y:auto; margin-bottom:8px;">
                ${worldOptionsHtml}
            </div>

            <div style="display:flex; gap:6px;">
                <input id="nc-join-code" type="text" placeholder="Paste invite World Code to join..."
                    style="flex:1; padding:6px 8px; border-radius:6px; border:1px solid #475569; background:#1e293b; color:#fff; font-size:11.5px; outline:none;" />
                <button id="nc-join-btn" type="button"
                    style="padding:6px 10px; border-radius:6px; border:1px solid #38bdf8; background:#0f172a; color:#38bdf8; font-weight:900; font-size:11px; cursor:pointer;">Join Code</button>
            </div>

            ${teamSectionHtml}
        </div>
    `;

    container.appendChild(modal);

    const closeModal = () => {
        if (modal.parentNode) modal.parentNode.removeChild(modal);
    };

    modal.querySelector('#nc-worlds-close').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') closeModal();
    };

    modal.querySelector('#nc-dup-btn').onclick = async () => {
        const nameInput = modal.querySelector('#nc-dup-name');
        const chosenName = (nameInput.value || '').trim();
        if (!chosenName) {
            showNoteCraftToast('⚠️ Please enter a name for your duplicated world!', '#facc15', 2400);
            nameInput.focus();
            return;
        }
        closeModal();
        showNoteCraftToast(`🧬 Creating "${chosenName}"...`, '#c084fc', 1600);
        const res = await duplicateCurrentWorldWithName(chosenName, playerInfo);
        if (res?.ok) {
            syncRiverCrocodiles(true);
            showNoteCraftToast(`✅ Created "${res.name}" (${res.blockCount} blocks)! Invite teammates via [M].`, '#4ade80', 3800);
        }
    };

    modal.querySelectorAll('[data-switch-world]').forEach(btn => {
        btn.onclick = async () => {
            const targetWorldId = btn.getAttribute('data-switch-world');
            closeModal();
            ncState.world.undoStack = [];
            ncState.world.dirty = true;
            await connectNoteCraftNetwork(targetWorldId, playerInfo);
            syncRiverCrocodiles(true);
            showNoteCraftToast(`🌍 Switched to ${ncState.worldMeta?.name || targetWorldId}!`, '#38bdf8', 2800);
        };
    });

    modal.querySelector('#nc-join-btn').onclick = async () => {
        const code = (modal.querySelector('#nc-join-code').value || '').trim();
        if (!code) return;
        const res = await joinWorldByCode(code, playerInfo);
        if (res?.ok) {
            closeModal();
            syncRiverCrocodiles(true);
            showNoteCraftToast(`🤝 Joined team world "${res.name}"!`, '#4ade80', 3200);
        } else {
            showNoteCraftToast('⚠️ World code not found.', '#f87171', 2400);
        }
    };

    const renameBtn = modal.querySelector('#nc-rename-btn');
    if (renameBtn) {
        renameBtn.onclick = async () => {
            const newName = (modal.querySelector('#nc-rename-input').value || '').trim();
            const res = await renameCurrentWorld(newName, playerInfo);
            if (res?.ok) {
                showNoteCraftToast(`✏️ World renamed to "${res.name}"!`, '#facc15', 2600);
                handleWorldsAndTeamsModal();
            }
        };
    }

    const inviteBtn = modal.querySelector('#nc-invite-btn');
    if (inviteBtn) {
        inviteBtn.onclick = async () => {
            const inviteInput = modal.querySelector('#nc-invite-input');
            const target = (inviteInput.value || '').trim();
            if (!target) return;
            const res = await inviteTeammateToWorld(target, playerInfo);
            if (res?.ok) {
                showNoteCraftToast(`📨 Invited ${res.member.name} to contribute!`, '#4ade80', 3000);
                handleWorldsAndTeamsModal();
            } else if (res?.error === 'NOT_WORLD_OWNER') {
                showNoteCraftToast('🔒 Only the world creator can invite teammates.', '#f87171', 2400);
            }
        };
    }
}

function handleImportWorldAction() {
    if (document.pointerLockElement) {
        document.exitPointerLock?.();
    }

    const existingModal = document.getElementById('notecraft-import-modal');
    if (existingModal) existingModal.remove();

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-import-modal';
    modal.style.cssText = `
        position: absolute; inset: 0; z-index: 120;
        display: flex; align-items: center; justify-content: center;
        background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(3px);
    `;

    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #fbbf24; border-radius:12px; padding:18px 22px; width:320px; max-width:90%; color:#fff; font-family:sans-serif; box-shadow:0 12px 30px rgba(0,0,0,0.6);">
            <div style="font-weight:900; font-size:15px; color:#fbbf24; margin-bottom:6px;">⬆️ IMPORT WORLD JSON</div>
            <div style="font-size:12px; color:#cbd5e1; margin-bottom:12px;">Enter password to select a saved <code>.json</code> world file:</div>
            <input id="nc-import-pw" type="password" placeholder="Enter password..." autocomplete="off"
                style="width:100%; box-sizing:border-box; padding:8px 10px; border-radius:8px; border:1.5px solid #475569; background:#1e293b; color:#fff; font-size:13px; margin-bottom:12px; outline:none;" />
            <div style="display:flex; gap:8px; justify-content:flex-end;">
                <button id="nc-import-cancel" type="button"
                    style="padding:7px 12px; border-radius:8px; border:1px solid #475569; background:#1e293b; color:#cbd5e1; font-weight:700; font-size:12px; cursor:pointer;">Cancel</button>
                <button id="nc-import-confirm" type="button"
                    style="padding:7px 14px; border-radius:8px; border:none; background:#f59e0b; color:#0f172a; font-weight:900; font-size:12px; cursor:pointer;">Choose File</button>
            </div>
        </div>
    `;

    container.appendChild(modal);

    const pwInput = modal.querySelector('#nc-import-pw');
    const cancelBtn = modal.querySelector('#nc-import-cancel');
    const confirmBtn = modal.querySelector('#nc-import-confirm');

    const closeModal = () => {
        if (modal.parentNode) modal.parentNode.removeChild(modal);
    };

    cancelBtn.onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };

    modal.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') closeModal();
        if (e.key === 'Enter') confirmBtn.click();
    };

    const openFilePicker = () => {
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.json,application/json';
        fileInput.style.display = 'none';

        fileInput.onchange = async () => {
            const file = fileInput.files && fileInput.files[0];
            if (fileInput.parentNode) fileInput.parentNode.removeChild(fileInput);
            closeModal();
            if (!file) return;

            try {
                const text = await file.text();
                showNoteCraftToast('⬆️ Importing world JSON...', '#38bdf8', 1500);
                const res = await importWorldSnapshotJson(text);
                if (res?.ok) {
                    syncRiverCrocodiles(true);
                    const syncNote = res.syncedOnline ? ' & synced to Firebase' : ' (offline local)';
                    showNoteCraftToast(`✅ Imported ${res.blockCount} blocks from ${file.name}${syncNote}!`, '#4ade80', 3600);
                } else if (res?.error === 'NO_VALID_BLOCKS') {
                    showNoteCraftToast('⚠️ JSON file contained no valid NoteCraft blocks.', '#facc15', 2800);
                } else {
                    showNoteCraftToast('⚠️ Invalid NoteCraft JSON file.', '#f87171', 2800);
                }
            } catch (err) {
                showNoteCraftToast('⚠️ Could not read selected file.', '#f87171', 2600);
            }
        };

        document.body.appendChild(fileInput);
        fileInput.click();
    };

    const isCustomOwner = isCustomWorld() && ncState.worldMeta?.ownerId === ncState.localPlayer?.id;
    if (isCustomOwner) {
        closeModal();
        openFilePicker();
        return;
    }

    confirmBtn.onclick = () => {
        const entered = (pwInput.value || '').trim().toUpperCase();
        if (entered !== IMPORT_PASSWORD) {
            showNoteCraftToast('🔒 Incorrect import password!', '#f87171', 2600);
            pwInput.value = '';
            pwInput.focus();
            return;
        }
        openFilePicker();
    };

    setTimeout(() => pwInput.focus(), 20);
}

async function handleRestoreSnapshotAction() {
    if (!isTeacherBuilder()) {
        showNoteCraftToast('🔒 Only teachers can restore campus snapshots!', '#f87171', 2400);
        return;
    }
    showNoteCraftToast('⏪ Restoring latest saved snapshot...', '#38bdf8', 1500);
    const res = await restoreLatestWorldSnapshot();
    if (res?.ok) {
        syncRiverCrocodiles(true);
        const timeStr = res.savedAt ? new Date(res.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
        showNoteCraftToast(`⏪ Restored ${res.blockCount} blocks (saved by ${res.savedBy} ${timeStr})!`, '#4ade80', 3400);
    } else if (res?.error === 'NO_BACKUPS') {
        showNoteCraftToast('No saved snapshots found yet!', '#facc15', 2400);
    } else {
        showNoteCraftToast('⚠️ Could not restore snapshot.', '#f87171', 2400);
    }
}

function showNoteCraftSplash(container) {
    const existing = document.getElementById('notecraft-splash');
    if (existing) existing.remove();

    const splash = document.createElement('div');
    splash.id = 'notecraft-splash';
    splash.style.cssText = `
        position: absolute; inset: 0; z-index: 100;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        background: radial-gradient(circle, #2d3748 0%, #1a202c 100%);
        pointer-events: none; transition: opacity 0.8s ease-in-out;
    `;

    const style = document.createElement('style');
    style.innerHTML = `
        @keyframes ncPopIn { 0% { transform: scale(0.6) translateY(-20px); opacity: 0; } 60% { transform: scale(1.05) translateY(0px); opacity: 1; } 100% { transform: scale(1) translateY(0px); opacity: 1; } }
        @keyframes ncFadeIn { to { opacity: 1; transform: translateY(0); } }
    `;
    const logo = document.createElement('div');
    logo.style.cssText = `
        font-family: "Impact", "Arial Black", sans-serif; font-size: clamp(48px, 8vw, 92px); color: #d1d5db; letter-spacing: 5px; text-transform: uppercase;
        animation: ncPopIn 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards;
        text-shadow: -3px -3px 0 #000, 3px -3px 0 #000, -3px 3px 0 #000, 3px 3px 0 #000, 0px 4px 0 #78716c, 0px 8px 0 #57534e, 0px 12px 0 #292524, 0px 16px 0 #000;
    `;
    logo.innerText = 'NOTECRAFT';

    const subtitle = document.createElement('div');
    subtitle.style.cssText = `
        margin-top: 35px; font-family: sans-serif; font-weight: 900; font-size: clamp(14px, 2vw, 20px); color: #facc15;
        text-shadow: 2px 2px 0 #000; opacity: 0; transform: translateY(10px); animation: ncFadeIn 0.6s ease-out forwards 0.4s;
    `;
    subtitle.innerText = 'EDMUND RICE COLLEGE CAMPUS BUILDER';

    splash.appendChild(style); splash.appendChild(logo); splash.appendChild(subtitle);
    container.appendChild(splash);

    setTimeout(() => {
        splash.style.opacity = '0';
        setTimeout(() => { if (splash.parentNode) splash.parentNode.removeChild(splash); }, 800);
    }, 2800);
}

function toggleBuildFlatMode() {
    ncState.flatMode = !ncState.flatMode;
    showNoteCraftToast(
        ncState.flatMode
            ? '🟫 FLAT FLOOR MODE: Painting flush onto ground/surface'
            : '🧱 3D BLOCK MODE: Stacking full 3D blocks',
        ncState.flatMode ? '#38bdf8' : '#facc15',
        1800
    );
}

function cycleBrushMode() {
    const idx = BRUSH_MODES.indexOf(ncState.brushMode || 'single');
    ncState.brushMode = BRUSH_MODES[(idx + 1) % BRUSH_MODES.length];
    ncState.brushAnchor = null;
    const labels = {
        single: 'Single Block',
        line: 'Line Span (2 clicks)',
        wall: 'Wall Span (2 clicks)',
        fill: 'Fill Region (2 clicks)',
        hollow: 'Hollow Room Shell (2 clicks)'
    };
    showNoteCraftToast(`🖌️ Brush Mode: ${labels[ncState.brushMode]}`, '#38bdf8', 2200);
}

function handleToggleLockAction() {
    const res = toggleLockOnTargetOrLastBuild();
    if (!res) return;
    if (res.error === 'NOT_OWNER') {
        showNoteCraftToast(`🔒 Only ${res.ownerName} or a teacher can modify this block!`, '#f87171', 2400);
        return;
    }
    if (res.error === 'NO_TARGET_OR_BUILD') {
        showNoteCraftToast('Aim at your block or place a creation first to lock/unlock it.', '#94a3b8', 2000);
        return;
    }
    if (res.updatedLocks && res.updatedLocks.length > 0) {
        syncLockUpdates(res.updatedLocks);
        showNoteCraftToast(
            res.locked
                ? `🔒 Locked ${res.count} block(s)!`
                : `🔓 Unlocked ${res.count} block(s).`,
            res.locked ? '#4ade80' : '#facc15',
            2200
        );
    }
}

function handleThrowGrenadeAction() {
    const res = throwShakeGrenade();
    if (!res) return;
    if (res.error === 'COOLDOWN') {
        showNoteCraftToast(`⏳ Grenade recharging (${res.remainingSec}s)...`, '#94a3b8', 1200);
        return;
    }
    if (res.error === 'INSUFFICIENT_COINS') {
        showNoteCraftToast(`Need ${res.cost} NoteCoins to throw a Shake Grenade!`, '#f87171', 2000);
        return;
    }
    if (res.thrown) {
        if (!isTeacherBuilder() && res.cost > 0) {
            saveStudentWallet(ncState.localPlayer.name);
        }
        showNoteCraftToast('💣 Shake Grenade thrown! 3s countdown (Safe on buildings)', '#4ade80', 1800);
    }
}

function handlePlaceBlockAction() {
    const lp = ncState.localPlayer;
    const selectedBlockId = lp.inventory[lp.selectedSlot];

    if (selectedBlockId === BLOCKS.GRENADE) {
        handleThrowGrenadeAction();
        return;
    }

    if (ncState.brushMode === 'hollow') {
        if (handleHollowShellBrushPlacement()) return;
    }

    const res = placeSelectedBlock();
    if (!res) return;
    if (res.anchorSet) {
        showNoteCraftToast(
            `📍 ${res.mode.toUpperCase()} start set at (${res.anchor.x}, ${res.anchor.y}, ${res.anchor.z}) — click end point!`,
            '#38bdf8',
            2400
        );
        return;
    }
    if (res.error === 'INSUFFICIENT_COINS') {
        showNoteCraftToast(`Need ${res.cost} NoteCoins! Play a song or chord to earn more.`, '#f87171');
        return;
    }
    if (res.error === 'CHALLENGE_LOCKED') {
        showNoteCraftToast(
            `🐉 Play first 8 notes of "${res.challenge.songTitle}" (${res.challenge.first8Notes.join(' ')}) to unlock!`,
            '#facc15',
            4000
        );
        return;
    }
    if (res.error === 'BRUSH_TOO_LARGE') {
        showNoteCraftToast(`Span too large (${res.count} > ${res.max} blocks). Choose a smaller area.`, '#f87171', 2600);
        return;
    }
    if (res.changes && res.changes.length > 0) {
        if (res.changes.some(c => c && c.blockId === BLOCKS.NOTE_BLOCK && c.noteWarpData)) {
            const noteLabel = res.changes.find(c => c.noteWarpData)?.noteWarpData?.note;
            playSynthNoteFrequency(noteLabel, 0.35);
            showNoteCraftToast(`🎵 Tuned Note Warp Block placed for "${noteLabel}"! Play ${noteLabel} anytime to warp here.`, '#e879f9', 3200);
        }
        if (res.changes.some(c => c && c.blockId === BLOCKS.WATER)) {
            const crocRes = syncRiverCrocodiles(true);
            if (crocRes?.spawnedNew) {
                showNoteCraftToast(`🐊 River formed! ${crocRes.totalCrocs} Crocodile(s) moved into the water!`, '#4ade80', 3400);
            }
        }
        if (res.changes.some(c => c && c.blockId === BLOCKS.BRICK)) {
            const hasActiveTnt = (ncState.activeExplosions || []).some(
                exp => res.changes.some(c => c.x === exp.x && c.y === exp.y && c.z === exp.z)
            );
            if (hasActiveTnt) {
                showNoteCraftToast('💣 TNT armed! 5s fuse before 3-block blast!', '#ef4444', 2200);
            }
        }
        if (res.changes.length > 1) {
            syncBatchBlockChanges(res.changes);
        } else {
            res.changes.forEach(c => { if (c) syncBlockChange(c); });
        }
        if (!isTeacherBuilder()) saveStudentWallet(ncState.localPlayer.name);
    }
}

function handleBreakBlockAction() {
    const res = breakTargetBlock();
    if (!res) return;
    if (res.error === 'LOCKED_BLOCK') {
        showNoteCraftToast(`🔒 Locked creation by ${res.ownerName} — cannot delete!`, '#f87171', 2600);
        return;
    }
    if (res.error === 'NOT_BLOCK_OWNER') {
        showNoteCraftToast(`🚫 You can only delete blocks that you added (built by ${res.ownerName})!`, '#f87171', 2600);
        return;
    }
    if (res.changes) {
        res.changes.forEach(c => { if (c) syncBlockChange(c); });
        syncRiverCrocodiles(true);
    }
}

function handleUndoAction() {
    const undone = undoLastAction();
    if (!undone || !undone.changes || undone.changes.length === 0) {
        showNoteCraftToast('Nothing left to undo (or blocks belong to another builder)!', '#94a3b8', 1800);
        return;
    }
    if (undone.changes.length > 1) {
        syncBatchBlockChanges(undone.changes);
    } else {
        undone.changes.forEach(c => { if (c) syncBlockChange(c); });
    }
    syncRiverCrocodiles(true);

    if (undone.refundedCost > 0 && !isTeacherBuilder()) {
        saveStudentWallet(ncState.localPlayer.name);
        showNoteCraftToast(`↩️ Undid build (+${undone.refundedCost} NoteCoins refunded)`, '#facc15', 1800);
    } else {
        showNoteCraftToast(`↩️ Undid last build (${undone.remaining} left in undo history)`, '#facc15', 1800);
    }
}

function attachInputListeners(containerEl) {
    detachInputListeners();

    keyDownHandler = (e) => {
        if (!ncState.active) return;

        if (e.code === 'KeyX' || (e.code === 'Escape' && e.shiftKey)) {
            e.preventDefault();
            quitNoteCraft();
            return;
        }

        if (e.code === 'F2' || (e.code === 'KeyP' && e.shiftKey)) {
            e.preventDefault();
            captureCampusPostcard();
            return;
        }

        if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            handleCopyBlueprintAction();
            return;
        }
        if (e.code === 'KeyV' && e.shiftKey) {
            e.preventDefault();
            handleStampBlueprintAction();
            return;
        }

        if (e.code === 'KeyV') {
            e.preventDefault();
            handleInstantBuildingsModal();
            return;
        }

        if (e.code === 'KeyR') {
            e.preventDefault();
            handleSetParkourCheckpoint();
            return;
        }

        if (e.code === 'KeyY') {
            e.preventDefault();
            cycleSkyLightingPreset();
            return;
        }

        if (e.code === 'KeyJ') {
            e.preventDefault();
            handleTeleportMenuModal();
            return;
        }

        if (e.code === 'KeyN') {
            e.preventDefault();
            handlePresetLabelModal();
            return;
        }

        if (e.code === 'KeyH') {
            e.preventDefault();
            handleThrowGrenadeAction();
            return;
        }

        if (e.code === 'KeyM') {
            e.preventDefault();
            handleWorldsAndTeamsModal();
            return;
        }

        if (e.code === 'KeyP') {
            e.preventDefault();
            handleExportWorldAction();
            return;
        }

        if (e.code === 'KeyI') {
            e.preventDefault();
            handleImportWorldAction();
            return;
        }

        if (e.code === 'KeyO' && isTeacherBuilder()) {
            e.preventDefault();
            handleRestoreSnapshotAction();
            return;
        }

        // Staff Override (Ctrl+Shift+U) vs Custom Sprite Studio (U)
        if (e.code === 'KeyU' && (e.ctrlKey || e.metaKey) && e.shiftKey) {
            e.preventDefault();
            localStorage.setItem('pianopad_is_teacher', 'true');
            ncState.isTeacher = true;
            ncState.localPlayer.noteCoins = 999999;
            ncState.localPlayer.isFlying = true;
            ncState.localPlayer.flightTimer = 3600;
            updateInventory();
            showNoteCraftToast('👑 Staff Override: All blocks & flight unlocked!', '#4ade80', 4000);
            return;
        }

        if (e.code === 'KeyU') {
            e.preventDefault();
            handleSpriteBuilderModal();
            return;
        }

        if (e.code === 'KeyT' || e.code === 'Tab') {
            e.preventDefault();
            toggleBuildFlatMode();
            return;
        }

        if (e.code === 'KeyB') {
            e.preventDefault();
            cycleBrushMode();
            return;
        }

        if (e.code === 'KeyG') {
            e.preventDefault();
            const gRes = fireGrappleGun(32.0);
            if (gRes?.attached) {
                showNoteCraftToast('🪝 Grapple attached! Sliding down flying fox ([Space] to jump off)', '#facc15', 2200);
            } else if (gRes?.detached) {
                showNoteCraftToast('🪝 Grapple detached', '#94a3b8', 1200);
            } else if (gRes?.error === 'NO_TARGET') {
                showNoteCraftToast('Aim at a block within 32m to fire grapple!', '#f87171', 1600);
            } else if (gRes?.error === 'TOO_CLOSE') {
                showNoteCraftToast('Target is too close to grapple!', '#94a3b8', 1400);
            }
            return;
        }

        if (e.code === 'KeyL') {
            e.preventDefault();
            handleToggleLockAction();
            return;
        }

        if (e.code === 'KeyK' && isTeacherBuilder()) {
            e.preventDefault();
            clearRemoteBuilders();
            showNoteCraftToast('🧹 Cleared all disconnected builder avatars from campus!', '#4ade80', 2400);
            return;
        }

        // Hotbar slots 1-20
        if (e.code === 'Digit1') { e.preventDefault(); ncState.localPlayer.selectedSlot = e.shiftKey ? 8 : 0; return; }
        if (e.code === 'Digit2') { e.preventDefault(); ncState.localPlayer.selectedSlot = e.shiftKey ? 9 : 1; return; }
        if (e.code === 'Digit3') { e.preventDefault(); ncState.localPlayer.selectedSlot = 2; return; }
        if (e.code === 'Digit4') { e.preventDefault(); ncState.localPlayer.selectedSlot = e.shiftKey ? 10 : 3; return; }
        if (e.code === 'Digit5') { e.preventDefault(); ncState.localPlayer.selectedSlot = e.shiftKey ? 11 : 4; return; }
        if (e.code === 'Digit6') { e.preventDefault(); ncState.localPlayer.selectedSlot = e.shiftKey ? 12 : 5; return; }
        if (e.code === 'Digit7') { e.preventDefault(); ncState.localPlayer.selectedSlot = 6; return; }
        if (e.code === 'Digit8') { e.preventDefault(); ncState.localPlayer.selectedSlot = 7; return; }
        if (e.code === 'Digit9') { e.preventDefault(); ncState.localPlayer.selectedSlot = 13; return; }
        if (e.code === 'Digit0') { e.preventDefault(); ncState.localPlayer.selectedSlot = 14; return; }
        if (e.code === 'Minus')  { e.preventDefault(); ncState.localPlayer.selectedSlot = 15; return; }
        if (e.code === 'Equal')  { e.preventDefault(); ncState.localPlayer.selectedSlot = 16; return; }
        if (e.code === 'BracketLeft')  { e.preventDefault(); ncState.localPlayer.selectedSlot = 17; return; }
        if (e.code === 'BracketRight') { e.preventDefault(); ncState.localPlayer.selectedSlot = 18; return; }
        if (e.code === 'Backslash')    { e.preventDefault(); ncState.localPlayer.selectedSlot = 19; return; }

        if (e.code === 'KeyZ') { e.preventDefault(); handleUndoAction(); return; }
        if (e.code === 'KeyE') { e.preventDefault(); handlePlaceBlockAction(); return; }
        if (e.code === 'KeyQ') { e.preventDefault(); handleBreakBlockAction(); return; }

        if (e.code === 'NumpadAdd') {
            ncState.mapZoom = Math.min(8.0, (ncState.mapZoom || 1.0) + 0.5);
            showNoteCraftToast(`🔍 Map Zoom: ${ncState.mapZoom.toFixed(1)}x`, '#38bdf8', 1200);
            return;
        }
        if (e.code === 'NumpadSubtract') {
            ncState.mapZoom = Math.max(1.0, (ncState.mapZoom || 1.0) - 0.5);
            showNoteCraftToast(`🔍 Map Zoom: ${ncState.mapZoom.toFixed(1)}x`, '#38bdf8', 1200);
            return;
        }

        if (e.code === 'KeyF' && isTeacherBuilder()) {
            e.preventDefault();
            ncState.localPlayer.isFlying = !ncState.localPlayer.isFlying;
            ncState.localPlayer.flightTimer = ncState.localPlayer.isFlying ? 3600 : 0;
            showNoteCraftToast(
                ncState.localPlayer.isFlying ? '🪽 Creative Flight ON (Space: Up, Shift: Down)' : '🚶 Walking Mode ON',
                '#4ade80', 1800
            );
            return;
        }
        ncState.keysHeld.add(e.code);
    };

    keyUpHandler = (e) => { ncState.keysHeld.delete(e.code); };

    mouseDownHandler = (e) => {
        if (!ncState.active) return;
        const canvas = document.getElementById('notecraft-canvas');
        if (!canvas || e.target !== canvas) return;

        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
            const scaleX = canvas.width / rect.width;
            const scaleY = canvas.height / rect.height;
            const hx = (e.clientX - rect.left) * scaleX;
            const hy = (e.clientY - rect.top) * scaleY;
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.quitButtonRect)) {
                e.preventDefault();
                e.stopPropagation();
                quitNoteCraft();
                return;
            }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.spriteBuilderButtonRect)) {
                e.preventDefault();
                e.stopPropagation();
                handleSpriteBuilderModal();
                return;
            }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.buildingsButtonRect)) {
                e.preventDefault();
                e.stopPropagation();
                handleInstantBuildingsModal();
                return;
            }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.worldsButtonRect)) {
                e.preventDefault();
                e.stopPropagation();
                handleWorldsAndTeamsModal();
                return;
            }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.exportButtonRect)) {
                e.preventDefault();
                e.stopPropagation();
                handleExportWorldAction();
                return;
            }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.importButtonRect)) {
                e.preventDefault();
                e.stopPropagation();
                handleImportWorldAction();
                return;
            }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.restoreButtonRect)) {
                e.preventDefault();
                e.stopPropagation();
                handleRestoreSnapshotAction();
                return;
            }
        }

        if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
        if (e.button === 0) handlePlaceBlockAction();
        else if (e.button === 2) handleBreakBlockAction();
    };

    mouseMoveHandler = (e) => {
        if (!ncState.active) return;
        const canvas = document.getElementById('notecraft-canvas');
        if (document.pointerLockElement !== canvas) return;
        const sensitivity = 0.0024;
        ncState.localPlayer.yaw -= e.movementX * sensitivity;
        ncState.localPlayer.pitch = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, ncState.localPlayer.pitch - e.movementY * sensitivity));
    };

    pointerLockHandler = () => {
        const canvas = document.getElementById('notecraft-canvas');
        ncState.isPointerLocked = Boolean(canvas && document.pointerLockElement === canvas);
    };

    contextMenuHandler = (e) => {
        const canvas = document.getElementById('notecraft-canvas');
        if (ncState.active && e.target === canvas) e.preventDefault();
    };

    resizeHandler = () => {
        if (!ncState.active) return;
        resizeRender3D(containerEl);
        resizeHud(containerEl);
    };

    window.addEventListener('keydown', keyDownHandler);
    window.addEventListener('keyup', keyUpHandler);
    window.addEventListener('mousedown', mouseDownHandler);
    window.addEventListener('mousemove', mouseMoveHandler);
    document.addEventListener('pointerlockchange', pointerLockHandler);
    window.addEventListener('contextmenu', contextMenuHandler);
    window.addEventListener('resize', resizeHandler);
}

function detachInputListeners() {
    if (keyDownHandler) window.removeEventListener('keydown', keyDownHandler);
    if (keyUpHandler) window.removeEventListener('keyup', keyUpHandler);
    if (mouseDownHandler) window.removeEventListener('mousedown', mouseDownHandler);
    if (mouseMoveHandler) window.removeEventListener('mousemove', mouseMoveHandler);
    if (pointerLockHandler) document.removeEventListener('pointerlockchange', pointerLockHandler);
    if (contextMenuHandler) window.removeEventListener('contextmenu', contextMenuHandler);
    if (resizeHandler) window.removeEventListener('resize', resizeHandler);
    ncState.keysHeld.clear();
}

export function handleNoteCraftInput(event) {
    if (!ncState.active || !event) return;

    if (event.type === 'note' || event.type === 'noteOn') {
        const rawNote = String(event.noteName || event.note || '').toUpperCase();
        const normalizedNote = normalizeNoteToken(rawNote);

        if (checkTreasureQuestNote(normalizedNote)) {
            return;
        }

        const unlocked = recordChallengeNote(rawNote);
        if (unlocked) {
            showNoteCraftToast(
                `🐉 Challenge Complete! "${unlocked.challenge.songTitle}" — ${unlocked.challenge.name} unlocked!`,
                '#4ade80',
                4200
            );
            if (!isTeacherBuilder()) saveStudentWallet(ncState.localPlayer.name);
        }

        const warpRes = triggerNoteBlockWarp(normalizedNote);
        if (warpRes?.warped) {
            playSynthNoteFrequency(normalizedNote, 0.35);
            showNoteCraftToast(
                `🎵 Note Warp [${warpRes.note}]! Zoomed ${warpRes.distance.toFixed(1)}m toward Note Block!`,
                '#e879f9',
                2000
            );
            return;
        }

        const currentHeldBlock = ncState.localPlayer.inventory[ncState.localPlayer.selectedSlot];
        if (currentHeldBlock === BLOCKS.NOTE_BLOCK) {
            showNoteCraftToast(`🎵 Note Warp Block tuned to "${normalizedNote}" — Click to place!`, '#facc15', 1600);
            return;
        }

        const exactMap = {
            'C4': 0, 'C#4': 8, 'DB4': 8,
            'D4': 1, 'D#4': 9, 'EB4': 9,
            'E4': 2,
            'F4': 3, 'F#4': 10, 'GB4': 10,
            'G4': 4, 'G#4': 11, 'AB4': 11,
            'A4': 5, 'A#4': 12, 'BB4': 12,
            'B4': 6, 'C5': 7
        };

        let slotIdx = exactMap[rawNote];

        if (slotIdx === undefined) {
            const letter = rawNote.replace(/[^A-G#]/g, '');
            const octave = rawNote.match(/\d+/) ? parseInt(rawNote.match(/\d+/)[0]) : 4;

            const baseMap = {
                'C': 0, 'C#': 8, 'D': 1, 'D#': 9, 'E': 2,
                'F': 3, 'F#': 10, 'G': 4, 'G#': 11, 'A': 5, 'A#': 12, 'B': 6
            };

            if (letter === 'C' && octave > 4) slotIdx = 7;
            else slotIdx = baseMap[letter];
        }

        if (slotIdx !== undefined && ncState.localPlayer.inventory[slotIdx] !== undefined) {
            ncState.localPlayer.selectedSlot = slotIdx;
            return;
        }
    }

    if (event.type === 'chord' && event.chordQuality) {
        const quality = String(event.chordQuality).toLowerCase();
        const lp = ncState.localPlayer;
        const blockId = lp.inventory[lp.selectedSlot] || BLOCKS.STONE;
        const target = ncState.targetBlock;

        if (quality.includes('octave') || quality.includes('8va')) {
            lp.velocity.y = 19.5;
            lp.isGrounded = false;
            showNoteCraftToast('🚀 Octave Sky Launch! Soaring upward!', '#38bdf8', 2000);
            return;
        }

        if (quality.includes('dim')) {
            const px = Math.floor(lp.x);
            const py = Math.floor(lp.y);
            const pz = Math.floor(lp.z);
            const extinguished = [];
            for (let dx = -6; dx <= 6; dx++) {
                for (let dy = -3; dy <= 6; dy++) {
                    for (let dz = -6; dz <= 6; dz++) {
                        if (getBlockAt(px + dx, py + dy, pz + dz) === BLOCKS.FIRE) {
                            const c = setBlockAt(px + dx, py + dy, pz + dz, BLOCKS.AIR);
                            if (c) extinguished.push(c);
                        }
                    }
                }
            }
            if (extinguished.length > 0) syncBatchBlockChanges(extinguished);
            showNoteCraftToast(`💧 Diminished Spell! Extinguished ${extinguished.length} fire block(s)!`, '#38bdf8', 2200);
            return;
        }

        if (quality.includes('sus') || quality.includes('maj7')) {
            lp.isFlying = true;
            lp.flightTimer = isTeacherBuilder() ? 3600 : 12;
            showNoteCraftToast('🪽 Sus4/Maj7 Chord! Creative Flight unlocked!', '#38bdf8');
            return;
        }

        if (!target || !target.hit) return;

        const baseX = target.x + target.normal.x;
        const baseY = target.y + target.normal.y;
        const baseZ = target.z + target.normal.z;

        if (quality.includes('7')) {
            const spiralOffsets = [
                { dx: 0, dz: 0 }, { dx: 1, dz: 0 }, { dx: 1, dz: 1 },
                { dx: 0, dz: 1 }, { dx: -1, dz: 1 }, { dx: -1, dz: 0 }
            ];
            const changes = [];
            spiralOffsets.forEach((off, step) => {
                const c = setBlockAt(baseX + off.dx, baseY + step, baseZ + off.dz, blockId);
                if (c) changes.push(c);
            });
            if (changes.length > 0) syncBatchBlockChanges(changes);
            showNoteCraftToast('🌀 7th Chord! Conjured 6-step spiral staircase!', '#facc15', 2200);
            return;
        }

        if (quality.includes('major')) {
            const perpX = Math.round(Math.cos(lp.yaw));
            const perpZ = Math.round(-Math.sin(lp.yaw));
            for (let i = -1; i <= 1; i++) {
                const c = setBlockAt(baseX + perpX * i, baseY, baseZ + perpZ * i, blockId);
                if (c) syncBlockChange(c);
            }
            showNoteCraftToast('🎶 Major Triad! Built 3-block horizontal beam!', '#4ade80');
        } else if (quality.includes('minor')) {
            for (let i = 0; i < 3; i++) {
                const c = setBlockAt(baseX, baseY + i, baseZ, blockId);
                if (c) syncBlockChange(c);
            }
            showNoteCraftToast('🎶 Minor Triad! Built 3-block vertical pillar!', '#c084fc');
        }
    }
}

function gameLoop(now, sessionToken) {
    if (!ncState.active || sessionToken !== activeSessionToken) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - (ncState.lastFrameTime || now)) / 1000));
    ncState.lastFrameTime = now;

    updatePlayerPhysics(dt);
    updateWalkOnMechanics(now);
    updateTreasureHunt(now);
    updateExplosions(now, (change) => {
        if (change) syncBlockChange(change);
    });
    updateGrenades(dt, now, (hitPlayerIds, intensity) => {
        for (const pid of hitPlayerIds) {
            sendGrenadeShakeHit(pid, intensity);
        }
        if (hitPlayerIds.length > 0) {
            showNoteCraftToast(`💥 Grenade hit ${hitPlayerIds.length} classmate(s) with violent screen shake!`, '#facc15', 2200);
        }
    });
    updateCreatures(dt, now);
    updateWildlifeAndCrocodiles(dt, now);
    updateAvatarSprites(getThreeScene(), dt);
    render3DFrame(now);
    renderHudFrame(now);
    ncState.animFrameId = requestAnimationFrame((t) => gameLoop(t, sessionToken));
}

export async function startNoteCraft(bridge, worldId = 'school_campus_main') {
    stopNoteCraft(false);
    const sessionToken = ++activeSessionToken;

    ncState.active = true;
    ncState.bridge = bridge || null;
    ncState.worldId = worldId;
    ncState.world.undoStack = [];
    ncState.world.locks = {};
    ncState.world.owners = {};
    ncState.world.noteWarps = {};
    ncState.activeExplosions = [];
    ncState.activeGrenades = [];
    ncState.creatures = [];
    ncState.npcs = [];
    ncState.animals = [];
    ncState.crocodiles = [];
    ncState.customSprites = {};
    ncState.flatMode = false;
    ncState.brushMode = 'single';
    ncState.brushAnchor = null;
    ncState.grapple = { active: false, anchor: null, ropeLength: 0, ziplineSpeed: 14.5 };
    ncState.quitButtonRect = null;
    ncState.spriteBuilderButtonRect = null;
    ncState.worldsButtonRect = null;
    ncState.buildingsButtonRect = null;
    ncState.exportButtonRect = null;
    ncState.importButtonRect = null;
    ncState.restoreButtonRect = null;

    parkourState.checkpoint = null;
    parkourState.timerStartedAt = 0;
    completedTreasureIds = new Set();
    activeTreasureQuest = null;
    treasureNoteProgress = 0;
    skyPresetIndex = 0;

    ncState.isTeacher = Boolean(
        (bridge && (bridge.isTeacher || bridge.isHost || bridge.mode === 'host')) ||
        localStorage.getItem('pianopad_is_teacher') === 'true' ||
        localStorage.getItem('isHost') === 'true'
    );

    if (bridge && typeof bridge.setActiveMiniGame === 'function') {
        bridge.setActiveMiniGame('noteCraft');
    }

    const wrapper = document.getElementById('visualizer-wrapper');
    const waterfallCanvas = document.getElementById('waterfall-canvas');
    if (!wrapper) return;
    if (waterfallCanvas) waterfallCanvas.style.visibility = 'hidden';
    wrapper.style.position = 'relative';
    wrapper.style.minHeight = '380px';

    const playerName =
        (bridge && (bridge.playerName || bridge.sessionStudentName)) ||
        localStorage.getItem('pianopad_player_name') ||
        localStorage.getItem('pianopad_name') ||
        'Builder';
    const playerAvatar =
        (bridge && (bridge.playerAvatar || bridge.sessionStudentAvatar)) ||
        localStorage.getItem('pianopad_player_avatar') ||
        localStorage.getItem('pianopad_avatar') ||
        '🏃';
    let playerId = (bridge && bridge.playerId) || localStorage.getItem('pianopad_notecraft_pid');
    if (!playerId) {
        playerId = `stu_${Math.random().toString(36).slice(2, 10)}`;
        localStorage.setItem('pianopad_notecraft_pid', playerId);
    }

    const lp = ncState.localPlayer;
    lp.id = playerId;
    lp.name = playerName;
    lp.avatar = playerAvatar;
    lp.recentNotes = [];
    lp.lastPlayedNote = 'C4';
    lp.lastWarpAt = 0;
    lp.lastGrenadeThrowAt = 0;
    lp.shakeUntil = 0;
    lp.shakeIntensity = 0;
    lp.speedBoostTimer = 0;
    lp.slideMomentum = { x: 0, z: 0 };
    lp.x = 12; lp.y = 3; lp.z = 2;
    lp.yaw = 0; lp.pitch = -0.15;
    lp.velocity = { x: 0, y: 0, z: 0 };

    updateInventory();
    initCampusWildlife();
    initRender3D(wrapper);
    initHud(wrapper);
    initAvatarSprites(getThreeScene());
    initTreasureHuntMarkers(getThreeScene());
    attachInputListeners(wrapper);

    showNoteCraftSplash(wrapper);

    await connectNoteCraftNetwork(worldId, { id: playerId, name: playerName, avatar: playerAvatar });
    if (!ncState.active || sessionToken !== activeSessionToken) return;

    syncRiverCrocodiles(true);

    if (isTeacherBuilder()) {
        lp.noteCoins = 999999;
        lp.isFlying = true;
        lp.flightTimer = 3600;
        updateInventory();
        showNoteCraftToast('👑 Teacher Mode: [U] Sprite Studio • [V] Buildings • [J] Teleport • [Y] Sky', '#4ade80', 4400);
    } else {
        showNoteCraftToast('[U] Sprite Studio • [V] Buildings • [J] Teleport • [C]/[Shift+V] Copy/Stamp', '#38bdf8', 4200);
    }

    ncState.lastFrameTime = performance.now();
    ncState.animFrameId = requestAnimationFrame((t) => gameLoop(t, sessionToken));
}

export function stopNoteCraft(notifyBridge = true) {
    activeSessionToken++;
    ncState.active = false;
    ncState.activeExplosions = [];
    ncState.activeGrenades = [];
    ncState.creatures = [];
    ncState.npcs = [];
    ncState.animals = [];
    ncState.crocodiles = [];
    ncState.customSprites = {};
    ncState.brushAnchor = null;
    ncState.grapple = { active: false, anchor: null, ropeLength: 0, ziplineSpeed: 14.5 };
    if (ncState.animFrameId !== null) { cancelAnimationFrame(ncState.animFrameId); ncState.animFrameId = null; }
    if (document.pointerLockElement) document.exitPointerLock?.();
    detachInputListeners();
    disconnectNoteCraftNetwork();

    const scene = getThreeScene();
    disposeTreasureHuntMarkers(scene);
    disposePresetLabels(scene);
    disposeAvatarSprites(scene);
    disposeHud();
    disposeRender3D();

    const wrapper = document.getElementById('visualizer-wrapper');
    if (wrapper) wrapper.style.minHeight = '';
    const waterfallCanvas = document.getElementById('waterfall-canvas');
    if (waterfallCanvas) waterfallCanvas.style.visibility = 'visible';
    if (notifyBridge && ncState.bridge && typeof ncState.bridge.setActiveMiniGame === 'function') {
        ncState.bridge.setActiveMiniGame(null);
    }
}

export function awardNoteCraftSongReward(songTitle, difficulty, accuracy, tempoPercent, isFirstTime) {
    if (!ncState.active) return;
    const earned = calculateRoundReward(songTitle, difficulty, accuracy, tempoPercent, isFirstTime);
    if (earned > 0) {
        ncState.localPlayer.noteCoins += earned;
        if (songTitle && !ncState.localPlayer.masteredSongs.includes(songTitle)) ncState.localPlayer.masteredSongs.push(songTitle);
        updateInventory();
        saveStudentWallet(ncState.localPlayer.name);
        showNoteCraftToast(`🏆 +${earned} NoteCoins earned for ${songTitle}!`, '#facc15', 3400);
    }
}
