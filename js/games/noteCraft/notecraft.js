// js/games/noteCraft/notecraft.js
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { BLOCKS, BLOCK_COSTS, BUILDING_PREFABS, PLAYER_EYE_HEIGHT } from './constants.js';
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

const BRUSH_MODES = ['single', 'line', 'wall', 'fill', 'hollow', 'stairs', 'tower', 'dome'];
const IMPORT_PASSWORD = 'REBUILD';
const CUSTOM_SPRITE_COST = 40;

let ncAudioCtx = null;
let lastWalkedNoteKey = '';
let lastWalkedNoteAt = 0;
let copiedBlueprint = null;

const parkourState = {
    checkpoint: null,
    timerStartedAt: 0,
    bestTimeSec: null,
    lastFireRespawnAt: 0
};

// ==========================================
// TIER 1 & TIER 2 MINECRAFT SYSTEMS STATE
// ==========================================
// Tier 1 #1: Dynamic Day/Sunset/Night Cycle + Sleeping ([Shift+Z])
const dayCycleState = { autoCycle: true, timeOfDay: 0.25 }; // 0..1 (0.25 = Noon, 0.52 = Sunset, 0.75 = Midnight)

// Tier 1 #2: Survival Hearts, Hunger & Underwater Oxygen Toggle ([Shift+H])
const survivalState = {
    enabled: false,
    hearts: 20,      // 20 half-hearts = 10 full hearts
    hunger: 20,      // 20 half-drumsticks
    oxygen: 20,      // 20 half-bubbles
    lastAirY: 3,
    lastDrainAt: 0,
    lastDrownAt: 0
};

// Tier 1 #4: Elytra Wing Gliding
const elytraState = { gliding: false, speed: 12.0 };

// Tier 1 #5: Rideable Campus Mounts & Crocodiles ([Shift+U])
let mountedEntity = null; // { kind: 'animal'|'crocodile'|'custom', ref }

// Tier 1 #6: 10 3D Treasure Loot Chests
let lootChests = [];

// Tier 1 #7: Potions & Musical Buffs
const potionBuffs = {
    leapingUntil: 0,
    nightVisionUntil: 0,
    featherFallingUntil: 0
};

// Tier 1 #8: Obsidian Sky-End Dimension Portal
let skyPortalMesh = null;
let lastPortalWarpAt = 0;

// Tier 2 #9: Villager Music Traders
const VILLAGER_TRADERS_ROSTER = [
    { id: 'vt_melody', name: 'Trader Melody', x: 8,  z: -6, robeColor: 0x15803d, questLabel: 'C4 → E4 → G4', notes: ['C4', 'E4', 'G4'], rewardCoins: 45, rewardBuff: 'leaping' },
    { id: 'vt_cadence', name: 'Trader Cadence', x: 64, z: -28, robeColor: 0x7e22ce, questLabel: 'G4 → B4 → D5', notes: ['G4', 'B4', 'D5'], rewardCoins: 55, rewardBuff: 'feather' },
    { id: 'vt_harmony', name: 'Trader Harmony', x: -18, z: 24, robeColor: 0x0369a1, questLabel: 'F4 → A4 → C5', notes: ['F4', 'A4', 'C5'], rewardCoins: 50, rewardBuff: 'nightVision' }
];
let activeTraderQuest = null;
let traderNoteStep = 0;

// Tier 2 #10: Hostile Night Raid Defense Arena ([Shift+N])
let nightRaidActive = false;
let lastRaidSpawnAt = 0;

// Existing Single-File Features State
const metronomeState = { active: false, bpm: 110, beatCount: 0, lastTickAt: 0 };
let walkPercussionActive = false;
let lastPercussionStepKey = '';
let recentArpeggioNotes = [];
const musicalDoors = [];
let activeFireworks = [];
let pendingEchoTimers = [];
const sequencerState = { active: false, origin: null, dirX: 1, dirZ: 0, step: 0, lastStepAt: 0 };
const symmetryState = { active: false, axis: 'x', coord: 0 };
let rulerStartPoint = null;
let coinTokens = [];
const freezeTagState = { active: false, isRed: false, nextSwitchAt: 0, lastPlayerX: 0, lastPlayerZ: 0 };
const lavaChallengeState = { active: false, endsAt: 0 };
let speedrunRings = [];
let speedrunRingIdx = 0;
let speedrunStartAt = 0;
const simonSaysState = { active: false, sequence: [], inputIndex: 0 };
let kothSeconds = 0;
let kothLastAwardSec = 0;
let spyglassActive = false;
let orbitDroneActive = false;
let orbitDroneAngle = 0;
let thirdPersonActive = false;
let weatherMode = 'none';
let weatherPoints = null;
const sessionStats = { blocksPlaced: 0, coinsEarned: 0, questsSolved: 0, ringsCleared: 0 };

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

const SKY_PRESETS = [
    { name: 'Bright Day',    sky: 0x7dd3fc, fog: 0x7dd3fc, hemi: 1.15, dir: 0.90, dirColor: 0xfffbeb },
    { name: 'Golden Sunset', sky: 0xfb923c, fog: 0xfdba74, hemi: 0.85, dir: 0.95, dirColor: 0xffedd5 },
    { name: 'Midnight Neon', sky: 0x0f172a, fog: 0x1e1b4b, hemi: 0.45, dir: 0.35, dirColor: 0x93c5fd }
];
let skyPresetIndex = 0;

const CAMPUS_WAYPOINTS = [
    { label: '🏫 Main Spawn & Br. Pelin Hall', x: 12,  y: 3, z: 2 },
    { label: '🎵 E4 & Music Wing (G1–G3)',     x: 78,  y: 3, z: -34 },
    { label: '🏛️ Admin & Library Quad',        x: 24,  y: 3, z: -18 },
    { label: '⛪ College Chapel',              x: 17,  y: 3, z: 12 },
    { label: '🏀 Basketball Courts',           x: -28, y: 3, z: 38 },
    { label: '⚽ Western Sports Field',        x: -72, y: 3, z: -20 },
    { label: '🌌 Sky-End Floating Arena',      x: 0,   y: 48, z: 0 },
    { label: '🌲 North Expansion Park',        x: 0,   y: 3, z: -140 }
];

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

function getAudioContext() {
    if (!ncAudioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) ncAudioCtx = new Ctx();
    }
    if (ncAudioCtx && ncAudioCtx.state === 'suspended') ncAudioCtx.resume();
    return ncAudioCtx;
}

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

function playSynthNoteFrequency(noteStr, durationSec = 0.35, waveType = 'triangle', peakGain = 0.22) {
    try {
        const ctx = getAudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = waveType;
        osc.frequency.setValueAtTime(noteToFrequency(noteStr), now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
    } catch (_) {}
}

function playPercussionHit(kind = 'kick') {
    try {
        const ctx = getAudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        if (kind === 'kick') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(140, now);
            osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
            gain.gain.setValueAtTime(0.32, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        } else if (kind === 'snare') {
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(240, now);
            osc.frequency.exponentialRampToValueAtTime(95, now + 0.11);
            gain.gain.setValueAtTime(0.22, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
        } else {
            osc.type = 'square';
            osc.frequency.setValueAtTime(1150, now);
            gain.gain.setValueAtTime(0.10, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        }
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.2);
    } catch (_) {}
}

function isPointInsideRect(px, py, rect) {
    if (!rect) return false;
    return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

function quitNoteCraft() {
    if (!ncState.active) return;
    if (document.pointerLockElement) document.exitPointerLock?.();
    stopNoteCraft(true);
}

// ==========================================
// TIER 1 #1: DYNAMIC DAY/SUNSET/NIGHT CYCLE & SLEEPING
// ==========================================
function updateDynamicDayNightCycle(dt, now) {
    const scene = getThreeScene();
    if (!scene) return;
    if (dayCycleState.autoCycle) {
        // Full 20-minute Minecraft day cycle (1 / 1200 per sec)
        dayCycleState.timeOfDay = (dayCycleState.timeOfDay + dt / 1200) % 1.0;
    }

    const t = dayCycleState.timeOfDay;
    const sunAngle = (t - 0.25) * Math.PI * 2;
    const sunHeight = Math.cos(sunAngle); // +1 Noon, 0 Horizon, -1 Midnight
    const hasNightVision = now < potionBuffs.nightVisionUntil;

    const skyColor = new THREE.Color();
    if (sunHeight > 0.25) {
        skyColor.setHex(0x7dd3fc);
    } else if (sunHeight > -0.15) {
        const blend = (sunHeight + 0.15) / 0.40;
        skyColor.setHex(0x0f172a).lerp(new THREE.Color(0xfb923c), blend);
    } else {
        skyColor.setHex(0x090d16);
    }

    scene.background = skyColor;
    if (scene.fog) scene.fog.color.copy(skyColor);

    const lightFactor = hasNightVision ? 1.25 : Math.max(0.32, (sunHeight + 1) * 0.55);
    scene.traverse((obj) => {
        if (obj.isHemisphereLight) {
            obj.intensity = 0.4 + lightFactor * 0.8;
        } else if (obj.isDirectionalLight) {
            obj.intensity = 0.25 + lightFactor * 0.75;
            obj.position.set(Math.sin(sunAngle) * 45, Math.max(10, sunHeight * 55), 22);
        }
    });
}

function sleepUntilMorning() {
    dayCycleState.timeOfDay = 0.25;
    if (survivalState.enabled) {
        survivalState.hearts = Math.min(20, survivalState.hearts + 6);
    }
    showNoteCraftToast('🛏️ Slept through the night! Good morning Edmund Rice College!', '#facc15', 2600);
}

// ==========================================
// TIER 1 #2: SURVIVAL HEARTS, HUNGER & OXYGEN BARS
// ==========================================
function updateSurvivalBars(dt, now) {
    const lp = ncState.localPlayer;
    if (!survivalState.enabled) {
        survivalState.lastAirY = lp.y;
        return;
    }

    // Track fall damage when landing
    if (lp.isGrounded) {
        const fallDist = survivalState.lastAirY - lp.y;
        if (fallDist > 4.5 && !lp.isFlying && !elytraState.gliding && now >= potionBuffs.featherFallingUntil) {
            const dmg = Math.floor(fallDist - 3.5);
            survivalState.hearts = Math.max(0, survivalState.hearts - dmg);
            showNoteCraftToast(`💔 Fall damage (-${(dmg / 2).toFixed(1)} Hearts)!`, '#ef4444', 1800);
        }
        survivalState.lastAirY = lp.y;
    } else if (lp.y > survivalState.lastAirY) {
        survivalState.lastAirY = lp.y;
    }

    // Underwater oxygen bubbles
    const headBlock = getBlockAt(Math.floor(lp.x), Math.floor(lp.y + PLAYER_EYE_HEIGHT), Math.floor(lp.z));
    if (headBlock === BLOCKS.WATER) {
        if (now - survivalState.lastDrownAt > 750) {
            survivalState.lastDrownAt = now;
            if (survivalState.oxygen > 0) {
                survivalState.oxygen = Math.max(0, survivalState.oxygen - 2);
            } else {
                survivalState.hearts = Math.max(0, survivalState.hearts - 2);
                showNoteCraftToast('🫧 Out of air! Swim up to breathe!', '#38bdf8', 1500);
            }
        }
    } else {
        survivalState.oxygen = Math.min(20, survivalState.oxygen + dt * 6);
    }

    // Gradual hunger drain & natural regeneration
    if (now - survivalState.lastDrainAt > 12000) {
        survivalState.lastDrainAt = now;
        if (survivalState.hunger > 0) {
            survivalState.hunger = Math.max(0, survivalState.hunger - 1);
            if (survivalState.hunger >= 18 && survivalState.hearts < 20) {
                survivalState.hearts = Math.min(20, survivalState.hearts + 1);
            }
        } else {
            survivalState.hearts = Math.max(2, survivalState.hearts - 1);
        }
    }

    // Respawn if hearts reach 0
    if (survivalState.hearts <= 0) {
        survivalState.hearts = 20;
        survivalState.hunger = 20;
        survivalState.oxygen = 20;
        lp.x = 12; lp.y = 3; lp.z = 2;
        lp.velocity = { x: 0, y: 0, z: 0 };
        showNoteCraftToast('💀 You ran out of hearts! Respawned at Main Quad.', '#ef4444', 2800);
    }
}

function drawSurvivalOverlayHUD() {
    if (!survivalState.enabled) return;
    const hud = document.getElementById('notecraft-hud');
    if (!hud) return;
    const ctx = hud.getContext('2d');
    if (!ctx) return;

    const W = hud.width;
    const H = hud.height;
    const yBase = H - 122;

    // 10 Hearts (Left of center)
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    const fullHearts = Math.ceil(survivalState.hearts / 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 245, yBase - 14, 155, 18, 6);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.fillText('❤️'.repeat(fullHearts) + '🖤'.repeat(Math.max(0, 10 - fullHearts)), W / 2 - 240, yBase - 1);

    // 10 Hunger Drumsticks (Right of center)
    const fullFood = Math.ceil(survivalState.hunger / 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(W / 2 + 90, yBase - 14, 155, 18, 6);
    ctx.fill();
    ctx.fillText('🍗'.repeat(fullFood) + '▫️'.repeat(Math.max(0, 10 - fullFood)), W / 2 + 95, yBase - 1);

    // Oxygen Bubbles if underwater
    if (survivalState.oxygen < 20) {
        const fullBubbles = Math.ceil(survivalState.oxygen / 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('🫧'.repeat(fullBubbles), W / 2 + 95, yBase - 19);
    }
}

// ==========================================
// TIER 1 #4: ELYTRA WING GLIDING & #5: RIDEABLE MOUNTS
// ==========================================
function updateElytraAndMounts(dt) {
    const lp = ncState.localPlayer;
    const keys = ncState.keysHeld;

    // 1. Rideable Mounts ([Shift+U] to mount/dismount)
    if (mountedEntity && mountedEntity.ref) {
        const m = mountedEntity.ref;
        let forward = 0;
        let turn = 0;
        if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) turn += 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) turn -= 1;

        lp.yaw += turn * 2.2 * dt;
        const speed = mountedEntity.kind === 'crocodile' ? 7.5 : 9.5;
        const stepX = -Math.sin(lp.yaw) * forward * speed * dt;
        const stepZ = -Math.cos(lp.yaw) * forward * speed * dt;

        const nx = Math.max(-WORLD_HALF_X + 2, Math.min(WORLD_HALF_X - 2, m.x + stepX));
        const nz = Math.max(-WORLD_HALF_Z + 2, Math.min(WORLD_HALF_Z - 2, m.z + stepZ));
        if (mountedEntity.kind === 'crocodile' || getBlockAt(Math.floor(nx), 2, Math.floor(nz)) === BLOCKS.AIR) {
            m.x = nx;
            m.z = nz;
            if (Math.abs(forward) > 0.1) m.walkPhase = (m.walkPhase || 0) + dt * 10;
        }
        m.yaw = lp.yaw + Math.PI;
        lp.x = m.x;
        lp.z = m.z;
        lp.y = (m.y || 2) + 0.85;
        lp.velocity = { x: 0, y: 0, z: 0 };
        return;
    }

    // 2. Elytra Gliding when pressing Space while falling
    if (!lp.isGrounded && !lp.isFlying && lp.velocity.y < -1.5 && keys.has('Space')) {
        if (!elytraState.gliding) {
            elytraState.gliding = true;
            elytraState.speed = 11.5;
            showNoteCraftToast('🪂 Elytra Wings Deployed! Pitch down to dive, pitch up to swoop!', '#38bdf8', 2200);
        }
    }

    if (elytraState.gliding) {
        if (lp.isGrounded || lp.isFlying) {
            elytraState.gliding = false;
            return;
        }
        // Pitch affects speed & lift
        elytraState.speed = Math.max(6.5, Math.min(24.0, elytraState.speed - Math.sin(lp.pitch) * 14.0 * dt));
        const gx = -Math.sin(lp.yaw) * Math.cos(lp.pitch) * elytraState.speed * dt;
        const gz = -Math.cos(lp.yaw) * Math.cos(lp.pitch) * elytraState.speed * dt;
        lp.x = Math.max(-WORLD_HALF_X + 2, Math.min(WORLD_HALF_X - 2, lp.x + gx));
        lp.z = Math.max(-WORLD_HALF_Z + 2, Math.min(WORLD_HALF_Z - 2, lp.z + gz));
        lp.velocity.y = Math.max(-4.5, Math.sin(lp.pitch) * elytraState.speed * 0.75 - 1.2);
    }
}

function toggleMountNearestCreature() {
    if (mountedEntity) {
        showNoteCraftToast(`🐾 Dismounted ${mountedEntity.name}!`, '#94a3b8', 1600);
        mountedEntity = null;
        return;
    }

    const lp = ncState.localPlayer;
    let best = null;
    let bestDist = 4.2;

    for (const a of (ncState.animals || [])) {
        if (a.species === 'cockatoo') continue;
        const d = Math.hypot(a.x - lp.x, a.z - lp.z);
        if (d < bestDist) {
            bestDist = d;
            best = { kind: 'animal', ref: a, name: a.species.toUpperCase() };
        }
    }
    for (const c of (ncState.crocodiles || [])) {
        const d = Math.hypot(c.x - lp.x, c.z - lp.z);
        if (d < bestDist) {
            bestDist = d;
            best = { kind: 'crocodile', ref: c, name: 'River Crocodile' };
        }
    }
    for (const cs of Object.values(ncState.customSprites || {})) {
        const d = Math.hypot((cs.x || 0) - lp.x, (cs.z || 0) - lp.z);
        if (d < bestDist) {
            bestDist = d;
            best = { kind: 'custom', ref: cs, name: cs.name };
        }
    }

    if (!best) {
        showNoteCraftToast('Walk close to a Kangaroo, Dog, Crocodile, or Custom Sprite and press [Shift+U] to ride!', '#facc15', 2600);
        return;
    }

    mountedEntity = best;
    showNoteCraftToast(`🐎 Riding ${best.name}! Use WASD to steer • [Shift+U] to dismount`, '#4ade80', 2600);
}

// ==========================================
// TIER 1 #6: 10 3D TREASURE LOOT CHESTS & #8: SKY-END PORTAL
// ==========================================
function initLootChestsAndPortal(scene) {
    disposeLootChestsAndPortal(scene);
    if (!scene) return;

    // 10 Treasure Loot Chests across campus
    const chestSpots = [
        [15, 2, -14], [22, 2, -32], [38, 2, -62], [88, 2, -26], [66, 2, -16],
        [18, 2, 18],  [26, 2, 38],  [-26, 2, 12], [-44, 2, -30], [0, 46, 4]
    ];
    const boxGeo = new THREE.BoxGeometry(0.85, 0.72, 0.65);
    const latchGeo = new THREE.BoxGeometry(0.16, 0.22, 0.70);
    const chestMat = new THREE.MeshLambertMaterial({ color: 0xb45309 });
    const latchMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    lootChests = chestSpots.map(([x, y, z], idx) => {
        const g = new THREE.Group();
        const body = new THREE.Mesh(boxGeo, chestMat);
        body.position.y = 0.36;
        const latch = new THREE.Mesh(latchGeo, latchMat);
        latch.position.y = 0.44;
        g.add(body, latch);
        g.position.set(x + 0.5, y, z + 0.5);
        scene.add(g);
        return { id: `chest_${idx}`, x: x + 0.5, y, z: z + 0.5, group: g, opened: false };
    });

    // Tier 1 #8: Glowing Obsidian Sky-End Portal at (20, 2, -26)
    const pGroup = new THREE.Group();
    const obsMat = new THREE.MeshLambertMaterial({ color: 0x1e1b4b });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.75, side: THREE.DoubleSide });
    const frameGeo = new THREE.BoxGeometry(3.2, 4.2, 0.5);
    const innerGeo = new THREE.PlaneGeometry(2.2, 3.4);
    const frame = new THREE.Mesh(frameGeo, obsMat);
    frame.position.y = 2.1;
    const inner = new THREE.Mesh(innerGeo, glowMat);
    inner.position.set(0, 2.1, 0.28);
    pGroup.add(frame, inner);
    pGroup.position.set(20, 2, -26);
    scene.add(pGroup);
    skyPortalMesh = pGroup;

    // Build Sky-End Floating Crystal Platform at y = 45 (x: -8..8, z: -8..8)
    for (let sx = -8; sx <= 8; sx++) {
        for (let sz = -8; sz <= 8; sz++) {
            if (Math.hypot(sx, sz) <= 8) {
                const key = `${sx}_45_${sz}`;
                if (!ncState.world.deltas[key]) {
                    ncState.world.deltas[key] = (Math.abs(sx) + Math.abs(sz)) % 4 === 0 ? BLOCKS.NOTE_BLOCK : BLOCKS.STONE;
                }
            }
        }
    }
    ncState.world.dirty = true;
}

function updateLootChestsAndPortal(now) {
    const lp = ncState.localPlayer;
    const scene = getThreeScene();

    for (const ch of lootChests) {
        if (ch.opened) continue;
        if (Math.hypot(ch.x - lp.x, ch.y - lp.y, ch.z - lp.z) < 1.65) {
            ch.opened = true;
            if (scene) scene.remove(ch.group);
            const rewards = [
                () => { lp.noteCoins += 35; return '🪙 +35 NoteCoins'; },
                () => { lp.isFlying = true; lp.flightTimer = 20; return '🪽 Feather of Flight (20s)'; },
                () => { lp.speedBoostTimer = 10; return '⚡ Potion of Swiftness (10s)'; }
            ];
            const pick = rewards[Math.floor(Math.random() * rewards.length)]();
            if (!isTeacherBuilder()) saveStudentWallet(lp.name);
            playSynthNoteFrequency('C5', 0.25, 'triangle', 0.24);
            showNoteCraftToast(`🧰 Opened Treasure Chest: ${pick}!`, '#facc15', 3000);
        }
    }

    // Check Sky-End Portal Warp at (20, 2, -26)
    if (skyPortalMesh && (now - lastPortalWarpAt) > 3500) {
        if (Math.hypot(20 - lp.x, 3 - lp.y, -26 - lp.z) < 1.8) {
            lastPortalWarpAt = now;
            lp.x = 0; lp.y = 47; lp.z = 0;
            lp.velocity = { x: 0, y: 0, z: 0 };
            playSynthNoteFrequency('G5', 0.5, 'sine', 0.25);
            showNoteCraftToast('🌌 Warped through Portal to the SKY-END FLOATING ARENA (Y = 47)!', '#c084fc', 3500);
        }
    }
}

function disposeLootChestsAndPortal(scene) {
    for (const ch of lootChests) {
        if (scene) scene.remove(ch.group);
    }
    lootChests = [];
    if (skyPortalMesh && scene) {
        scene.remove(skyPortalMesh);
        skyPortalMesh = null;
    }
}

// ==========================================
// TIER 1 #7: POTIONS & MUSICAL BUFFS MODAL ([Shift+P])
// ==========================================
function handlePotionsModal() {
    if (document.pointerLockElement) document.exitPointerLock?.();
    const existing = document.getElementById('notecraft-potions-modal');
    if (existing) existing.remove();

    const lp = ncState.localPlayer;
    const teacher = isTeacherBuilder();
    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-potions-modal';
    modal.style.cssText = 'position:absolute; inset:0; z-index:129; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.84); backdrop-filter:blur(4px);';

    const potions = [
        { id: 'leap', name: '🐇 Potion of Leaping', desc: 'Super high jumps for 30s', cost: 15, col: '#4ade80' },
        { id: 'swift', name: '⚡ Potion of Swiftness', desc: '2.15× movement speed for 20s', cost: 15, col: '#38bdf8' },
        { id: 'night', name: '🦉 Potion of Night Vision', desc: 'Full brightness at midnight for 60s', cost: 10, col: '#facc15' },
        { id: 'feather', name: '🪶 Potion of Feather Falling', desc: 'Zero fall damage for 60s', cost: 10, col: '#c084fc' },
        { id: 'snack', name: '🍎 Canteen Apple & Pie', desc: 'Restores +6 Hearts & +8 Hunger', cost: 5, col: '#f87171' }
    ];

    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #c084fc; border-radius:12px; padding:16px 20px; width:430px; max-width:94%; color:#fff; font-family:sans-serif; box-shadow:0 16px 40px rgba(0,0,0,0.7);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <div style="font-weight:900; font-size:15px; color:#c084fc;">🧪 BREWING STAND & CANTEEN BUFFS</div>
                <button id="nc-pot-close" type="button" style="background:transparent; border:none; color:#94a3b8; font-size:18px; font-weight:900; cursor:pointer;">✕</button>
            </div>
            <div style="display:flex; flex-direction:column; gap:7px;">
                ${potions.map(p => `
                    <div style="display:flex; justify-content:space-between; align-items:center; background:#1e293b; border:1px solid ${p.col}; border-radius:8px; padding:8px 10px;">
                        <div>
                            <div style="font-weight:900; font-size:12.5px; color:${p.col};">${p.name}</div>
                            <div style="font-size:10.5px; color:#cbd5e1;">${p.desc}</div>
                        </div>
                        <button type="button" data-drink-pot="${p.id}" data-pot-cost="${p.cost}"
                            style="padding:6px 11px; border-radius:6px; border:none; background:${p.col}; color:#0f172a; font-weight:900; font-size:11px; cursor:pointer;">
                            ${teacher ? 'Drink (Free)' : `Drink (${p.cost}🎵)`}
                        </button>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
    container.appendChild(modal);
    const close = () => modal.remove();
    modal.querySelector('#nc-pot-close').onclick = close;
    modal.onclick = (e) => { if (e.target === modal) close(); };
    modal.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); };

    modal.querySelectorAll('[data-drink-pot]').forEach(btn => {
        btn.onclick = () => {
            const pid = btn.getAttribute('data-drink-pot');
            const cost = Number(btn.getAttribute('data-pot-cost'));
            if (!teacher && lp.noteCoins < cost) {
                showNoteCraftToast(`Need ${cost} NoteCoins!`, '#f87171', 2000);
                return;
            }
            if (!teacher) {
                lp.noteCoins -= cost;
                saveStudentWallet(lp.name);
            }
            close();
            const now = performance.now();
            if (pid === 'leap') potionBuffs.leapingUntil = now + 30000;
            else if (pid === 'swift') lp.speedBoostTimer = 20;
            else if (pid === 'night') potionBuffs.nightVisionUntil = now + 60000;
            else if (pid === 'feather') potionBuffs.featherFallingUntil = now + 60000;
            else if (pid === 'snack') {
                survivalState.hearts = Math.min(20, survivalState.hearts + 6);
                survivalState.hunger = Math.min(20, survivalState.hunger + 8);
            }
            playSynthNoteFrequency('A5', 0.25, 'sine', 0.22);
            showNoteCraftToast(`🧪 Drank ${pid.toUpperCase()} Potion!`, '#4ade80', 2200);
        };
    });
}

// ==========================================
// TIER 1 #3: SLASH COMMANDS CONSOLE (/)
// ==========================================
function handleSlashCommandModal() {
    if (document.pointerLockElement) document.exitPointerLock?.();
    const existing = document.getElementById('notecraft-cmd-modal');
    if (existing) existing.remove();

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-cmd-modal';
    modal.style.cssText = 'position:absolute; inset:0; z-index:130; display:flex; align-items:flex-end; justify-content:center; padding-bottom:24px; background:rgba(15,23,42,0.55);';
    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #38bdf8; border-radius:10px; padding:12px 16px; width:560px; max-width:95%; color:#fff; font-family:monospace; box-shadow:0 12px 30px rgba(0,0,0,0.7);">
            <div style="font-size:11px; color:#94a3b8; margin-bottom:6px;">
                Commands: <code>/tp x y z</code> • <code>/time day|sunset|night</code> • <code>/weather clear|rain|snow</code> • <code>/survival on|off</code> • <code>/portal</code> • <code>/raid</code> • <code>/potions</code>
            </div>
            <div style="display:flex; gap:8px;">
                <input id="nc-cmd-input" type="text" value="/" autocomplete="off"
                    style="flex:1; padding:8px 10px; border-radius:6px; border:1px solid #38bdf8; background:#020617; color:#4ade80; font-size:13px; font-family:monospace; outline:none;" />
                <button id="nc-cmd-run" type="button" style="padding:8px 14px; border-radius:6px; border:none; background:#38bdf8; color:#0f172a; font-weight:900; cursor:pointer;">Run</button>
            </div>
        </div>
    `;
    container.appendChild(modal);

    const input = modal.querySelector('#nc-cmd-input');
    const close = () => modal.remove();
    modal.onclick = (e) => { if (e.target === modal) close(); };
    modal.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') close();
        if (e.key === 'Enter') executeSlashCommand(input.value, close);
    };
    modal.querySelector('#nc-cmd-run').onclick = () => executeSlashCommand(input.value, close);
    setTimeout(() => { input.focus(); input.setSelectionRange(1, 1); }, 15);
}

function executeSlashCommand(raw, closeFn) {
    closeFn();
    const parts = String(raw || '').trim().toLowerCase().split(/\s+/);
    const cmd = parts[0];
    const lp = ncState.localPlayer;

    if (cmd === '/tp' && parts.length >= 4) {
        const tx = Math.max(-WORLD_HALF_X + 2, Math.min(WORLD_HALF_X - 2, Number(parts[1]) || 12));
        const ty = Math.max(2, Math.min(80, Number(parts[2]) || 3));
        const tz = Math.max(-WORLD_HALF_Z + 2, Math.min(WORLD_HALF_Z - 2, Number(parts[3]) || 2));
        lp.x = tx; lp.y = ty; lp.z = tz;
        showNoteCraftToast(`🧭 Teleported to (${tx}, ${ty}, ${tz})`, '#38bdf8', 2200);
    } else if (cmd === '/time') {
        if (parts[1] === 'day') dayCycleState.timeOfDay = 0.25;
        else if (parts[1] === 'sunset') dayCycleState.timeOfDay = 0.50;
        else if (parts[1] === 'night') dayCycleState.timeOfDay = 0.75;
        showNoteCraftToast(`🕒 Time set to ${parts[1] || 'day'}`, '#facc15', 2000);
    } else if (cmd === '/weather') {
        weatherMode = parts[1] === 'rain' ? 'none' : (parts[1] === 'snow' ? 'rain' : 'snow');
        cycleWeatherEffect();
    } else if (cmd === '/survival') {
        survivalState.enabled = parts[1] !== 'off';
        survivalState.hearts = 20; survivalState.hunger = 20; survivalState.oxygen = 20;
        showNoteCraftToast(`❤️ Survival Mode: ${survivalState.enabled ? 'ON' : 'OFF'}`, '#4ade80', 2200);
    } else if (cmd === '/portal') {
        lp.x = 0; lp.y = 47; lp.z = 0;
        showNoteCraftToast('🌌 Teleported to Sky-End Floating Arena!', '#c084fc', 2400);
    } else if (cmd === '/raid') {
        toggleNightRaidMiniGame();
    } else if (cmd === '/potions') {
        handlePotionsModal();
    } else if (cmd === '/fly' && isTeacherBuilder()) {
        lp.isFlying = !lp.isFlying;
        lp.flightTimer = 3600;
    } else {
        showNoteCraftToast(`Unknown command: ${raw}`, '#f87171', 2000);
    }
}

// ==========================================
// TIER 2 #9: VILLAGER TRADERS & #10: NIGHT RAID ARENA
// ==========================================
function initVillagerTraders() {
    ncState.villagerTraders = VILLAGER_TRADERS_ROSTER.map(v => ({
        ...v,
        y: 2,
        yaw: 0
    }));
}

function updateVillagerTradersAndRaid(dt, now) {
    const lp = ncState.localPlayer;

    // 1. Villager Music Traders proximity check
    for (const tr of (ncState.villagerTraders || [])) {
        tr.yaw = Math.atan2(lp.x - tr.x, lp.z - tr.z);
        if (Math.hypot(tr.x - lp.x, tr.z - lp.z) < 2.4 && (!activeTraderQuest || activeTraderQuest.id !== tr.id)) {
            activeTraderQuest = tr;
            traderNoteStep = 0;
            showNoteCraftToast(
                `💎 ${tr.name}: "Play ${tr.questLabel} on your keyboard for +${tr.rewardCoins} NoteCoins & a free Potion!"`,
                '#4ade80',
                5200
            );
        }
    }

    // 2. Hostile Night Raid Defense Arena
    if (!nightRaidActive) return;
    if (!Array.isArray(ncState.raidMonsters)) ncState.raidMonsters = [];

    if (ncState.raidMonsters.length < 5 && (now - lastRaidSpawnAt) > 4500) {
        lastRaidSpawnAt = now;
        const chords = ['C Major', 'G Major', 'A Minor', 'F Major'];
        const angle = Math.random() * Math.PI * 2;
        const sx = Math.max(-WORLD_HALF_X + 6, Math.min(WORLD_HALF_X - 6, lp.x + Math.cos(angle) * 18));
        const sz = Math.max(-WORLD_HALF_Z + 6, Math.min(WORLD_HALF_Z - 6, lp.z + Math.sin(angle) * 18));
        ncState.raidMonsters.push({
            id: `mob_${now}_${Math.random().toString(36).slice(2, 5)}`,
            kind: Math.random() > 0.45 ? 'zombie' : 'skeleton',
            weaknessChord: chords[Math.floor(Math.random() * chords.length)],
            x: sx,
            y: 2,
            z: sz,
            yaw: 0,
            walkPhase: 0
        });
    }

    for (let i = ncState.raidMonsters.length - 1; i >= 0; i--) {
        const m = ncState.raidMonsters[i];
        const dx = lp.x - m.x;
        const dz = lp.z - m.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 1.2) {
            m.x += (dx / dist) * 2.1 * dt;
            m.z += (dz / dist) * 2.1 * dt;
            m.yaw = Math.atan2(dx, dz);
            m.walkPhase += dt * 7.5;
        } else if (survivalState.enabled) {
            survivalState.hearts = Math.max(0, survivalState.hearts - dt * 2.5);
        }
    }
}

function checkVillagerTraderNote(normalizedNote) {
    if (!activeTraderQuest) return false;
    const expected = activeTraderQuest.notes[traderNoteStep];
    if (normalizedNote === expected) {
        traderNoteStep++;
        if (traderNoteStep >= activeTraderQuest.notes.length) {
            const tr = activeTraderQuest;
            activeTraderQuest = null;
            traderNoteStep = 0;
            if (!isTeacherBuilder()) {
                ncState.localPlayer.noteCoins += tr.rewardCoins;
                saveStudentWallet(ncState.localPlayer.name);
            }
            const now = performance.now();
            if (tr.rewardBuff === 'leaping') potionBuffs.leapingUntil = now + 30000;
            else if (tr.rewardBuff === 'feather') potionBuffs.featherFallingUntil = now + 60000;
            else potionBuffs.nightVisionUntil = now + 60000;

            showNoteCraftToast(`💎 Trade Complete with ${tr.name}! +${tr.rewardCoins} NoteCoins & Potion Buff!`, '#4ade80', 3600);
            return true;
        }
    }
    return false;
}

function toggleNightRaidMiniGame() {
    nightRaidActive = !nightRaidActive;
    if (nightRaidActive) {
        dayCycleState.timeOfDay = 0.75; // Switch to midnight
        ncState.raidMonsters = [];
        lastRaidSpawnAt = 0;
        showNoteCraftToast('⚔️ NIGHT RAID STARTED! Play Major/Minor chords on your piano to banish Zombies & Skeletons!', '#ef4444', 4400);
    } else {
        ncState.raidMonsters = [];
        dayCycleState.timeOfDay = 0.25;
        showNoteCraftToast('☀️ Night Raid Ended — Campus is peaceful again.', '#4ade80', 2200);
    }
}

function banishMonstersWithChord(chordQuality) {
    if (!nightRaidActive || !Array.isArray(ncState.raidMonsters) || ncState.raidMonsters.length === 0) return 0;
    const q = String(chordQuality || '').toLowerCase();
    let banished = 0;
    ncState.raidMonsters = ncState.raidMonsters.filter(m => {
        const w = m.weaknessChord.toLowerCase();
        const matches = (q.includes('major') && w.includes('major')) || (q.includes('minor') && w.includes('minor'));
        if (matches) {
            banished++;
            return false;
        }
        return true;
    });
    if (banished > 0) {
        if (!isTeacherBuilder()) {
            ncState.localPlayer.noteCoins += banished * 15;
            saveStudentWallet(ncState.localPlayer.name);
        }
        showNoteCraftToast(`⚡ Chord Blast banished ${banished} Night Raider(s)! (+${banished * 15} NoteCoins)`, '#facc15', 2600);
    }
    return banished;
}

// ==========================================
// METRONOME, SEQUENCER, DOORS, FIREWORKS & COLLECTIBLES
// ==========================================
function updateMetronomeAndSequencer(now) {
    if (metronomeState.active) {
        const intervalMs = 60000 / metronomeState.bpm;
        if (now - metronomeState.lastTickAt >= intervalMs) {
            metronomeState.lastTickAt = now;
            metronomeState.beatCount = (metronomeState.beatCount % 4) + 1;
            const isDownbeat = metronomeState.beatCount === 1;
            playSynthNoteFrequency(isDownbeat ? 'C6' : 'G5', 0.06, 'sine', isDownbeat ? 0.18 : 0.09);
        }
    }

    if (sequencerState.active && sequencerState.origin) {
        const stepMs = 380;
        if (now - sequencerState.lastStepAt >= stepMs) {
            sequencerState.lastStepAt = now;
            const sx = sequencerState.origin.x + sequencerState.dirX * sequencerState.step;
            const sy = sequencerState.origin.y;
            const sz = sequencerState.origin.z + sequencerState.dirZ * sequencerState.step;
            if (getBlockAt(sx, sy, sz) === BLOCKS.NOTE_BLOCK) {
                const warp = getNoteWarpAt(sx, sy, sz);
                playSynthNoteFrequency(warp?.note || 'C4', 0.30, 'triangle', 0.22);
            }
            sequencerState.step = (sequencerState.step + 1) % 8;
        }
    }
}

function bindMusicalSecretDoor() {
    const target = ncState.targetBlock;
    if (!target || !target.hit || target.y <= 1) {
        showNoteCraftToast('Aim at a built wall first, then press [Shift+G] to bind a Musical Door!', '#facc15', 2400);
        return;
    }
    const note = normalizeNoteToken(ncState.localPlayer.lastPlayedNote || 'C4');
    const blocks = [];
    for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
                const bx = target.x + dx;
                const by = target.y + dy;
                const bz = target.z + dz;
                if (by <= 1) continue;
                const bid = getBlockAt(bx, by, bz);
                if (bid && bid !== BLOCKS.AIR && canUserModifyBlock(bx, by, bz)) {
                    blocks.push({ x: bx, y: by, z: bz, blockId: bid });
                }
            }
        }
    }
    if (blocks.length === 0) return;
    musicalDoors.push({ note, blocks, openUntil: 0, isOpen: false });
    showNoteCraftToast(`🚪 Secret Wall bound to "${note}" (${blocks.length} blocks)! Play ${note} to open for 4s!`, '#c084fc', 3200);
}

function triggerMatchingMusicalDoors(noteToken) {
    const now = performance.now();
    let triggered = false;
    for (const door of musicalDoors) {
        if (door.note !== noteToken) continue;
        door.openUntil = now + 4000;
        if (!door.isOpen) {
            door.isOpen = true;
            const changes = [];
            for (const b of door.blocks) {
                const c = setBlockAt(b.x, b.y, b.z, BLOCKS.AIR);
                if (c) changes.push(c);
            }
            if (changes.length > 0) syncBatchBlockChanges(changes);
        }
        triggered = true;
    }
    if (triggered) showNoteCraftToast(`🚪 Secret Musical Wall [${noteToken}] opened for 4 seconds!`, '#c084fc', 2000);
}

function updateMusicalDoors(now) {
    for (const door of musicalDoors) {
        if (door.isOpen && now >= door.openUntil) {
            door.isOpen = false;
            const changes = [];
            for (const b of door.blocks) {
                if (getBlockAt(b.x, b.y, b.z) === BLOCKS.AIR) {
                    const c = setBlockAt(b.x, b.y, b.z, b.blockId);
                    if (c) changes.push(c);
                }
            }
            if (changes.length > 0) syncBatchBlockChanges(changes);
        }
    }
}

function launchNoteFirework(noteToken) {
    const scene = getThreeScene();
    if (!scene) return;
    const lp = ncState.localPlayer;
    const letter = String(noteToken || 'C').charAt(0);
    const colorMap = {
        'C': 0xef4444, 'D': 0xf97316, 'E': 0xfacc15, 'F': 0x22c55e,
        'G': 0x38bdf8, 'A': 0x6366f1, 'B': 0xe879f9
    };
    const hex = colorMap[letter] || 0xfacc15;
    const cx = lp.x - Math.sin(lp.yaw) * 6;
    const cy = lp.y + 9;
    const cz = lp.z - Math.cos(lp.yaw) * 6;

    const particles = [];
    const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const mat = new THREE.MeshBasicMaterial({ color: hex });
    for (let i = 0; i < 18; i++) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(cx, cy, cz);
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI;
        const spd = 3.5 + Math.random() * 3.5;
        scene.add(mesh);
        particles.push({
            mesh,
            vx: Math.sin(phi) * Math.cos(theta) * spd,
            vy: Math.cos(phi) * spd,
            vz: Math.sin(phi) * Math.sin(theta) * spd
        });
    }
    playSynthNoteFrequency(noteToken || 'C5', 0.45, 'sine', 0.25);
    activeFireworks.push({ particles, geo, mat, expiresAt: performance.now() + 1200 });
}

function updateFireworks(dt, now) {
    const scene = getThreeScene();
    for (let i = activeFireworks.length - 1; i >= 0; i--) {
        const fw = activeFireworks[i];
        if (now >= fw.expiresAt) {
            for (const p of fw.particles) if (scene) scene.remove(p.mesh);
            fw.geo.dispose();
            fw.mat.dispose();
            activeFireworks.splice(i, 1);
            continue;
        }
        for (const p of fw.particles) {
            p.vy -= 4.2 * dt;
            p.mesh.position.x += p.vx * dt;
            p.mesh.position.y += p.vy * dt;
            p.mesh.position.z += p.vz * dt;
        }
    }
}

function initCollectiblesAndRings(scene) {
    disposeCollectiblesAndRings(scene);
    if (!scene) return;

    const coinCoords = [
        [12, 11, -18], [20, 7, -36], [28, 11, -60], [74, 11, -49], [90, 11, -30],
        [67, 7, -17],  [34, 7, -16], [15, 8, 2],    [17, 7, 19],   [24, 11, 40],
        [-25, 11, 13], [-33, 11, -28],[-29, 3, 39],  [0, 3, -120],  [0, 3, 120]
    ];
    const coinGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.12, 12);
    coinGeo.rotateX(Math.PI / 2);
    coinTokens = coinCoords.map(([x, y, z], idx) => {
        const mat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
        const mesh = new THREE.Mesh(coinGeo, mat);
        mesh.position.set(x + 0.5, y + 0.6, z + 0.5);
        scene.add(mesh);
        return { id: `coin_${idx}`, x: x + 0.5, y: y + 0.6, z: z + 0.5, mesh, mat, collected: false };
    });

    const ringCoords = [
        [12, 6, -15], [45, 9, -35], [75, 11, -20], [20, 8, 25], [-25, 9, 15]
    ];
    const ringGeo = new THREE.TorusGeometry(1.6, 0.14, 8, 20);
    speedrunRings = ringCoords.map(([x, y, z], idx) => {
        const mat = new THREE.MeshBasicMaterial({ color: idx === 0 ? 0x4ade80 : 0x38bdf8 });
        const mesh = new THREE.Mesh(ringGeo, mat);
        mesh.position.set(x, y, z);
        scene.add(mesh);
        return { x, y, z, mesh, mat };
    });
    speedrunRingIdx = 0;
    speedrunStartAt = 0;
}

function updateCollectiblesAndRings(dt, now) {
    const lp = ncState.localPlayer;
    const scene = getThreeScene();

    for (const c of coinTokens) {
        if (c.collected) continue;
        c.mesh.rotation.y += dt * 3.0;
        if (Math.hypot(c.x - lp.x, c.y - (lp.y + 0.9), c.z - lp.z) < 1.5) {
            c.collected = true;
            if (scene) scene.remove(c.mesh);
            c.mesh.geometry?.dispose();
            c.mat?.dispose();
            sessionStats.coinsEarned += 10;
            if (!isTeacherBuilder()) {
                lp.noteCoins += 10;
                saveStudentWallet(lp.name);
            }
            playSynthNoteFrequency('E5', 0.18, 'sine', 0.2);
            showNoteCraftToast('🪙 Collected Rooftop NoteCoin! (+10 NoteCoins)', '#facc15', 1600);
        }
    }

    if (speedrunRings.length > 0) {
        const targetRing = speedrunRings[speedrunRingIdx];
        if (targetRing) {
            targetRing.mesh.rotation.y += dt * 1.4;
            if (Math.hypot(targetRing.x - lp.x, targetRing.y - (lp.y + 0.9), targetRing.z - lp.z) < 2.1) {
                if (speedrunRingIdx === 0) speedrunStartAt = now;
                targetRing.mat.color.setHex(0x94a3b8);
                speedrunRingIdx++;
                playSynthNoteFrequency('G5', 0.2, 'triangle', 0.22);

                if (speedrunRingIdx >= speedrunRings.length) {
                    const totalSec = ((now - speedrunStartAt) / 1000).toFixed(2);
                    sessionStats.ringsCleared += 1;
                    if (!isTeacherBuilder()) {
                        lp.noteCoins += 35;
                        saveStudentWallet(lp.name);
                    }
                    showNoteCraftToast(`🏁 Aerial Ring Course Cleared in ${totalSec}s! (+35 NoteCoins)`, '#4ade80', 3600);
                    speedrunRingIdx = 0;
                    speedrunRings.forEach((r, idx) => r.mat.color.setHex(idx === 0 ? 0x4ade80 : 0x38bdf8));
                } else {
                    speedrunRings[speedrunRingIdx].mat.color.setHex(0x4ade80);
                    showNoteCraftToast(`⭕ Ring ${speedrunRingIdx}/5 cleared! Follow the next green ring!`, '#38bdf8', 1800);
                }
            }
        }
    }
}

function disposeCollectiblesAndRings(scene) {
    for (const c of coinTokens) {
        if (!c.collected && scene) scene.remove(c.mesh);
        c.mesh?.geometry?.dispose();
        c.mat?.dispose();
    }
    coinTokens = [];
    for (const r of speedrunRings) {
        if (scene) scene.remove(r.mesh);
        r.mesh?.geometry?.dispose();
        r.mat?.dispose();
    }
    speedrunRings = [];
}

function updateMiniGamesAndWeather(dt, now) {
    const lp = ncState.localPlayer;

    // Apply Leaping Potion boost if active
    if (now < potionBuffs.leapingUntil && lp.velocity.y > 6.5 && lp.velocity.y < 12) {
        lp.velocity.y = 12.5;
    }

    if (freezeTagState.active) {
        if (now >= freezeTagState.nextSwitchAt) {
            freezeTagState.isRed = !freezeTagState.isRed;
            freezeTagState.nextSwitchAt = now + (freezeTagState.isRed ? 2800 : 4200);
            freezeTagState.lastPlayerX = lp.x;
            freezeTagState.lastPlayerZ = lp.z;
            playSynthNoteFrequency(freezeTagState.isRed ? 'C3' : 'G4', 0.25, 'square', 0.18);
            showNoteCraftToast(
                freezeTagState.isRed ? '🛑 RED LIGHT! FREEZE! (Or play C4 to shield!)' : '🟢 GREEN LIGHT! MOVE!',
                freezeTagState.isRed ? '#ef4444' : '#4ade80',
                2200
            );
        } else if (freezeTagState.isRed) {
            const moved = Math.hypot(lp.x - freezeTagState.lastPlayerX, lp.z - freezeTagState.lastPlayerZ);
            if (moved > 0.65) {
                lp.x = 12; lp.y = 3; lp.z = 2;
                freezeTagState.lastPlayerX = lp.x;
                freezeTagState.lastPlayerZ = lp.z;
                showNoteCraftToast('🚨 Caught moving on RED LIGHT! Sent back to Spawn!', '#ef4444', 2200);
            }
        }
    }

    if (lavaChallengeState.active && now >= lavaChallengeState.endsAt) {
        lavaChallengeState.active = false;
        if (lp.y >= 10) {
            sessionStats.coinsEarned += 40;
            if (!isTeacherBuilder()) {
                lp.noteCoins += 40;
                saveStudentWallet(lp.name);
            }
            showNoteCraftToast('🌋 FLOOR-IS-LAVA SURVIVED! You reached high ground (+40 NoteCoins)!', '#4ade80', 3800);
        } else {
            showNoteCraftToast('🌋 Time up! You needed to climb to height Y ≥ 10 to survive!', '#f87171', 3000);
        }
    }

    if (lp.y >= 12 && !lp.isFlying) {
        kothSeconds += dt;
        const whole15 = Math.floor(kothSeconds / 15);
        if (whole15 > kothLastAwardSec) {
            kothLastAwardSec = whole15;
            sessionStats.coinsEarned += 5;
            if (!isTeacherBuilder()) {
                lp.noteCoins += 5;
                saveStudentWallet(lp.name);
            }
            showNoteCraftToast(`👑 King of the High Roof (${Math.floor(kothSeconds)}s)! +5 NoteCoins!`, '#facc15', 2000);
        }
    }

    if (weatherMode !== 'none' && weatherPoints) {
        const posAttr = weatherPoints.geometry.getAttribute('position');
        const fallSpeed = weatherMode === 'rain' ? 18.0 : 3.2;
        for (let i = 0; i < posAttr.count; i++) {
            let py = posAttr.getY(i) - fallSpeed * dt;
            if (py < 1.5) py = 26;
            posAttr.setY(i, py);
        }
        posAttr.needsUpdate = true;
    }
}

function cycleWeatherEffect() {
    const scene = getThreeScene();
    if (!scene) return;
    if (weatherPoints) {
        scene.remove(weatherPoints);
        weatherPoints.geometry?.dispose();
        weatherPoints.material?.dispose();
        weatherPoints = null;
    }

    const order = ['none', 'rain', 'snow'];
    weatherMode = order[(order.indexOf(weatherMode) + 1) % order.length];

    if (weatherMode !== 'none') {
        const count = 900;
        const positions = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 180;
            positions[i * 3 + 1] = 2 + Math.random() * 24;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 180;
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
            color: weatherMode === 'rain' ? 0x38bdf8 : 0xffffff,
            size: weatherMode === 'rain' ? 0.22 : 0.35
        });
        weatherPoints = new THREE.Points(geo, mat);
        scene.add(weatherPoints);
    }

    showNoteCraftToast(`🌦️ Campus Weather: ${weatherMode.toUpperCase()}`, '#38bdf8', 2000);
}

// ==========================================
// ADVANCED SHAPE BRUSHES & TOOLS
// ==========================================
function handleAdvancedShapeBrushPlacement() {
    const mode = ncState.brushMode;
    if (!['hollow', 'stairs', 'tower', 'dome'].includes(mode)) return false;

    const target = ncState.targetBlock;
    const lp = ncState.localPlayer;
    if (!target || !target.hit) return true;

    const blockId = lp.inventory[lp.selectedSlot];
    const isPrefab = (blockId === BLOCKS.TREE || blockId === BLOCKS.ROCK || blockId === BLOCKS.DRAGON || blockId === BLOCKS.GRENADE);
    if (!blockId || isPrefab) return false;

    const endPt = {
        x: target.x + target.normal.x,
        y: Math.max(2, target.y + target.normal.y),
        z: target.z + target.normal.z
    };

    if (!ncState.brushAnchor) {
        ncState.brushAnchor = endPt;
        showNoteCraftToast(`📍 ${mode.toUpperCase()} anchor set at (${endPt.x}, ${endPt.y}, ${endPt.z}) — click second point!`, '#38bdf8', 2400);
        return true;
    }

    const a = ncState.brushAnchor;
    ncState.brushAnchor = null;
    const coords = [];

    if (mode === 'hollow') {
        const minX = Math.min(a.x, endPt.x), maxX = Math.max(a.x, endPt.x);
        const minY = Math.max(2, Math.min(a.y, endPt.y)), maxY = Math.max(minY, Math.max(a.y, endPt.y));
        const minZ = Math.min(a.z, endPt.z), maxZ = Math.max(a.z, endPt.z);
        for (let x = minX; x <= maxX; x++) {
            for (let y = minY; y <= maxY; y++) {
                for (let z = minZ; z <= maxZ; z++) {
                    if (x === minX || x === maxX || y === minY || y === maxY || z === minZ || z === maxZ) coords.push({ x, y, z });
                }
            }
        }
    } else if (mode === 'stairs') {
        const dx = endPt.x - a.x, dy = endPt.y - a.y, dz = endPt.z - a.z;
        const steps = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz), 1);
        const seen = new Set();
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const sx = Math.round(a.x + dx * t);
            const sy = Math.max(2, Math.round(a.y + dy * t));
            const sz = Math.round(a.z + dz * t);
            const k = `${sx}_${sy}_${sz}`;
            if (!seen.has(k)) { seen.add(k); coords.push({ x: sx, y: sy, z: sz }); }
        }
    } else if (mode === 'tower') {
        const r = Math.max(2, Math.min(12, Math.round(Math.hypot(endPt.x - a.x, endPt.z - a.z))));
        const minY = Math.max(2, Math.min(a.y, endPt.y));
        const maxY = Math.max(minY + 3, Math.max(a.y, endPt.y));
        for (let y = minY; y <= maxY; y++) {
            for (let dx = -r; dx <= r; dx++) {
                for (let dz = -r; dz <= r; dz++) {
                    const d = Math.hypot(dx, dz);
                    if (d >= r - 1.1 && d <= r + 0.35) coords.push({ x: a.x + dx, y, z: a.z + dz });
                }
            }
        }
    } else if (mode === 'dome') {
        const r = Math.max(3, Math.min(11, Math.round(Math.hypot(endPt.x - a.x, endPt.z - a.z))));
        for (let dx = -r; dx <= r; dx++) {
            for (let dy = 0; dy <= r; dy++) {
                for (let dz = -r; dz <= r; dz++) {
                    const d = Math.hypot(dx, dy, dz);
                    if (d >= r - 1.05 && d <= r + 0.35) coords.push({ x: a.x + dx, y: a.y + dy, z: a.z + dz });
                }
            }
        }
    }

    if (coords.length > MAX_BRUSH_SPAN) {
        showNoteCraftToast(`Shape too large (${coords.length} > ${MAX_BRUSH_SPAN} blocks).`, '#f87171', 2400);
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
        showNoteCraftToast(`Need ${totalCost} NoteCoins to build this ${mode}!`, '#f87171', 2400);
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
        sessionStats.blocksPlaced += generatedChanges.length;
        if (!teacher) lp.noteCoins -= totalCost;
        recordedUndo[0].refundedCost = totalCost;
        pushUndoEntry(recordedUndo);
        syncBatchBlockChanges(generatedChanges);
        if (!teacher) saveStudentWallet(lp.name);
        showNoteCraftToast(`✨ Built ${mode.toUpperCase()} (${generatedChanges.length} blocks)!`, '#4ade80', 2400);
    }
    return true;
}

function handleSurfaceReplaceAction() {
    const target = ncState.targetBlock;
    const lp = ncState.localPlayer;
    if (!target || !target.hit || target.y <= 1) {
        showNoteCraftToast('Aim at a floor/wall surface (Y ≥ 2) and press [Shift+R] to flood-replace!', '#facc15', 2400);
        return;
    }
    const newBlockId = lp.inventory[lp.selectedSlot];
    const oldBlockId = getBlockAt(target.x, target.y, target.z);
    if (!newBlockId || newBlockId === oldBlockId || newBlockId === BLOCKS.GRENADE) return;

    const visited = new Set([`${target.x}_${target.z}`]);
    const queue = [{ x: target.x, z: target.z }];
    const found = [];

    while (queue.length > 0 && found.length < 180) {
        const curr = queue.shift();
        if (getBlockAt(curr.x, target.y, curr.z) === oldBlockId && canUserModifyBlock(curr.x, target.y, curr.z)) {
            found.push({ x: curr.x, y: target.y, z: curr.z });
            for (const [nx, nz] of [[curr.x + 1, curr.z], [curr.x - 1, curr.z], [curr.x, curr.z + 1], [curr.x, curr.z - 1]]) {
                const k = `${nx}_${nz}`;
                if (!visited.has(k) && Math.abs(nx - target.x) <= 14 && Math.abs(nz - target.z) <= 14) {
                    visited.add(k);
                    queue.push({ x: nx, z: nz });
                }
            }
        }
    }

    const teacher = isTeacherBuilder();
    const cost = teacher ? 0 : (BLOCK_COSTS[newBlockId] || 0) * found.length;
    if (!teacher && lp.noteCoins < cost) {
        showNoteCraftToast(`Need ${cost} NoteCoins to replace ${found.length} surface blocks!`, '#f87171', 2400);
        return;
    }

    const changes = [];
    const undo = [];
    for (const pt of found) {
        const c = setBlockAt(pt.x, pt.y, pt.z, newBlockId);
        if (c) {
            changes.push(c);
            undo.push({ x: pt.x, y: pt.y, z: pt.z, prevBlockId: oldBlockId, refundedCost: 0, change: c });
        }
    }
    if (changes.length > 0) {
        if (!teacher) lp.noteCoins -= cost;
        undo[0].refundedCost = cost;
        pushUndoEntry(undo);
        syncBatchBlockChanges(changes);
        syncRiverCrocodiles(true);
        showNoteCraftToast(`🎨 Replaced ${changes.length} connected surface blocks!`, '#4ade80', 2200);
    }
}

function handleGardenScatterAction() {
    const target = ncState.targetBlock;
    const lp = ncState.localPlayer;
    const cx = target && target.hit ? target.x : Math.round(lp.x - Math.sin(lp.yaw) * 6);
    const cz = target && target.hit ? target.z : Math.round(lp.z - Math.cos(lp.yaw) * 6);

    const changes = [];
    const undo = [];
    const add = (x, y, z, id) => {
        if (y < 2 || y >= 23 || !canUserModifyBlock(x, y, z)) return;
        const prev = getBlockAt(x, y, z);
        if (prev === id) return;
        const c = setBlockAt(x, y, z, id);
        if (c) {
            changes.push(c);
            undo.push({ x, y, z, prevBlockId: prev, refundedCost: 0, change: c });
        }
    };

    for (let i = 0; i < 6; i++) {
        const ox = cx + Math.round((Math.random() - 0.5) * 10);
        const oz = cz + Math.round((Math.random() - 0.5) * 10);
        if (i < 2) {
            for (let ty = 2; ty <= 4; ty++) add(ox, ty, oz, BLOCKS.WOOD);
            for (let lx = -1; lx <= 1; lx++) {
                for (let lz = -1; lz <= 1; lz++) add(ox + lx, 5, oz + lz, BLOCKS.LEAVES);
            }
        } else if (i < 4) {
            add(ox, 2, oz, BLOCKS.LEAVES);
            add(ox + 1, 2, oz, BLOCKS.LEAVES);
        } else {
            add(ox, 2, oz, BLOCKS.STONE);
        }
    }

    if (changes.length > 0) {
        pushUndoEntry(undo);
        syncBatchBlockChanges(changes);
        showNoteCraftToast(`🌳 Scattered Trees, Hedges & Rocks (${changes.length} blocks)!`, '#4ade80', 2200);
    }
}

function handleElevationRulerAction() {
    const target = ncState.targetBlock;
    if (!target || !target.hit) {
        showNoteCraftToast('Aim at a block and press [Shift+E] to measure 3D distance!', '#38bdf8', 2000);
        return;
    }
    if (!rulerStartPoint) {
        rulerStartPoint = { x: target.x, y: target.y, z: target.z };
        showNoteCraftToast(`📏 Ruler Point A set at (${target.x}, ${target.y}, ${target.z}) — aim at Point B & press [Shift+E]!`, '#38bdf8', 2800);
    } else {
        const dx = Math.abs(target.x - rulerStartPoint.x);
        const dy = Math.abs(target.y - rulerStartPoint.y);
        const dz = Math.abs(target.z - rulerStartPoint.z);
        const dist = Math.hypot(dx, dy, dz).toFixed(1);
        rulerStartPoint = null;
        showNoteCraftToast(`📐 Measurement: ΔX=${dx}, Height ΔY=${dy}, ΔZ=${dz} • 3D Distance = ${dist} blocks`, '#facc15', 4200);
    }
}

function handleArchitectScorecardModal() {
    if (document.pointerLockElement) document.exitPointerLock?.();
    const existing = document.getElementById('notecraft-stats-modal');
    if (existing) existing.remove();

    const lp = ncState.localPlayer;
    const totalScore = sessionStats.blocksPlaced + sessionStats.coinsEarned + (completedTreasureIds.size * 50);
    let rank = '🥉 Apprentice Builder';
    if (totalScore >= 500) rank = '👑 Grand Campus Composer';
    else if (totalScore >= 200) rank = '🥇 Master Voxel Architect';
    else if (totalScore >= 60) rank = '🥈 Junior Designer';

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-stats-modal';
    modal.style.cssText = 'position:absolute; inset:0; z-index:129; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.84); backdrop-filter:blur(4px);';
    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #facc15; border-radius:12px; padding:18px 22px; width:400px; max-width:94%; color:#fff; font-family:sans-serif; box-shadow:0 16px 40px rgba(0,0,0,0.7);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <div style="font-weight:900; font-size:15px; color:#facc15;">🏅 ARCHITECT RANK & SCORECARD</div>
                <button id="nc-st-close" type="button" style="background:transparent; border:none; color:#94a3b8; font-size:18px; font-weight:900; cursor:pointer;">✕</button>
            </div>
            <div style="background:#1e293b; border:1px solid #facc15; border-radius:8px; padding:10px; text-align:center; margin-bottom:12px;">
                <div style="font-size:11px; color:#94a3b8;">CURRENT RANK</div>
                <div style="font-size:17px; font-weight:900; color:#4ade80; margin-top:2px;">${rank}</div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; font-size:12px;">
                <div style="background:#1e293b; padding:8px; border-radius:6px;">🧱 Blocks Built: <strong>${sessionStats.blocksPlaced}</strong></div>
                <div style="background:#1e293b; padding:8px; border-radius:6px;">🎵 NoteCoins: <strong>${lp.noteCoins}</strong></div>
                <div style="background:#1e293b; padding:8px; border-radius:6px;">💎 Treasures: <strong>${completedTreasureIds.size}/8</strong></div>
                <div style="background:#1e293b; padding:8px; border-radius:6px;">⭕ Ring Courses: <strong>${sessionStats.ringsCleared}</strong></div>
            </div>
        </div>
    `;
    container.appendChild(modal);
    const close = () => modal.remove();
    modal.querySelector('#nc-st-close').onclick = close;
    modal.onclick = (e) => { if (e.target === modal) close(); };
    modal.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); };
}

function handleHelpCheatSheetModal() {
    if (document.pointerLockElement) document.exitPointerLock?.();
    const existing = document.getElementById('notecraft-help-modal');
    if (existing) existing.remove();

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-help-modal';
    modal.style.cssText = 'position:absolute; inset:0; z-index:129; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.86); backdrop-filter:blur(4px);';
    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #38bdf8; border-radius:12px; padding:16px 20px; width:660px; max-width:95%; max-height:90%; overflow-y:auto; color:#fff; font-family:sans-serif; box-shadow:0 16px 40px rgba(0,0,0,0.75);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="font-weight:900; font-size:15px; color:#38bdf8;">📖 NOTECRAFT CONTROLS & MINECRAFT FEATURES GUIDE</div>
                <button id="nc-hlp-close" type="button" style="background:transparent; border:none; color:#94a3b8; font-size:18px; font-weight:900; cursor:pointer;">✕</button>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:11px; line-height:1.45;">
                <div style="background:#1e293b; padding:9px; border-radius:8px;">
                    <div style="font-weight:900; color:#facc15; margin-bottom:4px;">🧱 BUILDING & SHAPES</div>
                    <div><strong>[V]</strong> 10 Instant Buildings • <strong>[U]</strong> Sprite Studio</div>
                    <div><strong>[B]</strong> Brushes (Single, Line, Wall, Fill, Hollow, Stairs, Tower, Dome)</div>
                    <div><strong>[C] / [Shift+V]</strong> Copy 7×7×7 & Stamp</div>
                    <div><strong>[Shift+X]</strong> Mirror Axis • <strong>[Shift+R]</strong> Replace Surface</div>
                    <div><strong>[Shift+T]</strong> Scatter Garden • <strong>[Shift+E]</strong> 3D Ruler</div>
                    <div><strong>[T]</strong> Flat/3D • <strong>[L]</strong> Lock • <strong>[Z]</strong> Undo</div>
                </div>
                <div style="background:#1e293b; padding:9px; border-radius:8px;">
                    <div style="font-weight:900; color:#4ade80; margin-bottom:4px;">💎 MINECRAFT SURVIVAL & ADVENTURE</div>
                    <div><strong>[/]</strong> Slash Commands (<code>/tp</code>, <code>/time</code>, <code>/portal</code>)</div>
                    <div><strong>[Shift+H]</strong> Survival Hearts/Hunger • <strong>[Shift+Z]</strong> Sleep</div>
                    <div><strong>[Shift+P]</strong> Potions & Canteen • <strong>[Shift+N]</strong> Night Raid</div>
                    <div><strong>[Shift+U]</strong> Mount/Ride Animal or Crocodile</div>
                    <div><strong>[Space] in Air</strong> Deploy Elytra Gliding Wings</div>
                    <div><strong>💎 Villager Traders</strong> Play their melody for rewards!</div>
                </div>
                <div style="background:#1e293b; padding:9px; border-radius:8px;">
                    <div style="font-weight:900; color:#f472b6; margin-bottom:4px;">🎹 MUSICAL POWERS & MINI-GAMES</div>
                    <div><strong>Note Block (8)</strong> Bind & warp • <strong>[Shift+G]</strong> Secret Door</div>
                    <div><strong>[Shift+F]</strong> Fireworks • <strong>[Shift+M]</strong> Metronome</div>
                    <div><strong>[Shift+D]</strong> Floor Drums • <strong>[Shift+S]</strong> Sequencer</div>
                    <div><strong>[Shift+Q]</strong> Simon Says • <strong>[Shift+L]</strong> Freeze-Tag</div>
                    <div><strong>[Shift+A]</strong> Floor-Is-Lava • <strong>[R]</strong> Obby Checkpoint</div>
                </div>
                <div style="background:#1e293b; padding:9px; border-radius:8px;">
                    <div style="font-weight:900; color:#c084fc; margin-bottom:4px;">🎥 CAMERA, WORLDS & TOOLS</div>
                    <div><strong>[J]</strong> Teleport • <strong>[M]</strong> Worlds & Teams</div>
                    <div><strong>[N]</strong> Preset Labels • <strong>[Y]</strong> Sky Cycle</div>
                    <div><strong>[Shift+W]</strong> Rain / Snow • <strong>[Alt]</strong> Spyglass Zoom</div>
                    <div><strong>[F4]</strong> Orbit Drone • <strong>[F5]</strong> 3rd-Person View</div>
                    <div><strong>[F2]</strong> Postcard PNG • <strong>[Shift+I]</strong> Architect Rank</div>
                </div>
            </div>
        </div>
    `;
    container.appendChild(modal);
    const close = () => modal.remove();
    modal.querySelector('#nc-hlp-close').onclick = close;
    modal.onclick = (e) => { if (e.target === modal) close(); };
    modal.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); };
}

// ==========================================
// CUSTOM CHARACTER & ANIMAL SPRITE STUDIO ([U])
// ==========================================
function handleSpriteBuilderModal() {
    if (document.pointerLockElement) document.exitPointerLock?.();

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
    modal.style.cssText = 'position:absolute; inset:0; z-index:128; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.86); backdrop-filter:blur(4px);';

    const SWATCH_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#f59e0b', '#9333ea', '#0891b2', '#ea580c', '#f8fafc', '#1e293b', '#f1c27d'];
    const PIXEL_PALETTE = ['#0f172a', '#ffffff', '#facc15', '#ef4444', '#38bdf8', '#22c55e', '#f472b6', null];

    let activeBrushColor = '#0f172a';
    let mirrorMode = true;
    let previewAnimId = null;

    const prefixOptionsHtml = SPRITE_NAME_PREFIXES.map((w, i) => `<option value="${i}" ${i === (draft.prefixIndex || 0) ? 'selected' : ''}>${w}</option>`).join('');
    const suffixOptionsHtml = SPRITE_NAME_SUFFIXES.map((w, i) => `<option value="${i}" ${i === (draft.suffixIndex || 0) ? 'selected' : ''}>${w}</option>`).join('');

    const mySprites = Object.values(ncState.customSprites || {}).filter(s => s && (s.ownerId === lp.id || teacher));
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
                <div style="background:#1e293b; border:1.5px solid #475569; border-radius:10px; padding:10px; text-align:center;">
                    <canvas id="nc-spr-preview-canvas" width="196" height="210" style="width:196px; height:210px; border-radius:8px; background:#020617; display:block; margin:0 auto;"></canvas>
                    <div id="nc-spr-live-name" style="margin-top:8px; font-weight:900; font-size:13px; color:#facc15;">
                        ${buildCombinedSpriteName(draft.prefixIndex, draft.suffixIndex)}
                    </div>
                    <div style="font-size:10px; color:#94a3b8; margin-top:2px;">Live 3D Preview</div>
                </div>

                <div style="display:flex; flex-direction:column; gap:9px;">
                    <div style="background:#1e293b; border:1px solid #334155; border-radius:8px; padding:8px;">
                        <div style="font-size:10.5px; font-weight:900; color:#facc15; margin-bottom:5px;">🏷️ MIX-AND-MATCH NAME (500 SAFE WORDS)</div>
                        <div style="display:flex; gap:6px; align-items:center;">
                            <select id="nc-spr-prefix" style="flex:1; padding:5px 7px; border-radius:6px; border:1px solid #475569; background:#0f172a; color:#fff; font-size:12px; font-weight:700;">${prefixOptionsHtml}</select>
                            <select id="nc-spr-suffix" style="flex:1; padding:5px 7px; border-radius:6px; border:1px solid #475569; background:#0f172a; color:#fff; font-size:12px; font-weight:700;">${suffixOptionsHtml}</select>
                            <button id="nc-spr-rand-name" type="button" style="padding:5px 9px; border-radius:6px; border:none; background:#38bdf8; color:#0f172a; font-weight:900; font-size:11px; cursor:pointer;">🎲 Mix</button>
                        </div>
                    </div>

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

                    <div style="background:#1e293b; padding:8px; border-radius:8px; border:1px solid #334155;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                            <span style="font-size:10px; font-weight:900; color:#38bdf8;">🖌️ 8×8 FACE PIXEL PAINTER</span>
                            <div style="display:flex; gap:6px; align-items:center;">
                                <label style="font-size:10px; color:#cbd5e1; cursor:pointer;"><input id="nc-spr-mirror" type="checkbox" checked /> Mirror L/R</label>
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
        if (previewRenderer && previewScene && previewCamera) previewRenderer.render(previewScene, previewCamera);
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

    modal.querySelector('#nc-spr-archetype').onchange = (e) => { draft.archetype = e.target.value; rebuildPreviewModel(); };
    modal.querySelector('#nc-spr-head').onchange = (e) => { draft.headStyle = e.target.value; rebuildPreviewModel(); };
    modal.querySelector('#nc-spr-acc').onchange = (e) => { draft.accessory = e.target.value; rebuildPreviewModel(); };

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

    modal.querySelectorAll('[data-del-sprite]').forEach(btn => {
        btn.onclick = async () => {
            const sid = btn.getAttribute('data-del-sprite');
            await removeCustomSprite(sid);
            showNoteCraftToast('🗑️ Removed custom sprite from campus.', '#94a3b8', 1800);
            handleSpriteBuilderModal();
        };
    });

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
// WALK-ON NOTE BLOCKS, DRUM PADS & PARKOUR OBBY
// ==========================================
function updateWalkOnMechanics(now) {
    const lp = ncState.localPlayer;
    const fx = Math.floor(lp.x);
    const fy = Math.floor(lp.y - 0.15);
    const fz = Math.floor(lp.z);
    const footBlock = getBlockAt(fx, fy, fz);
    const stepKey = `${fx}_${fy}_${fz}`;

    if (walkPercussionActive && stepKey !== lastPercussionStepKey && footBlock !== BLOCKS.AIR) {
        lastPercussionStepKey = stepKey;
        if (footBlock === BLOCKS.STONE) playPercussionHit('kick');
        else if (footBlock === BLOCKS.WOOD) playPercussionHit('snare');
        else if (footBlock === BLOCKS.GLASS) playPercussionHit('hat');
    } else if (footBlock === BLOCKS.AIR) {
        lastPercussionStepKey = '';
    }

    if (footBlock === BLOCKS.NOTE_BLOCK) {
        if (stepKey !== lastWalkedNoteKey || (now - lastWalkedNoteAt) > 450) {
            lastWalkedNoteKey = stepKey;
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
                showNoteCraftToast(`🏁 Obby Course Finished in ${elapsedSec}s!${isRecord ? ' 🏆 NEW RECORD!' : ''}`, '#4ade80', 3500);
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
    showNoteCraftToast(`🚩 Obby Checkpoint set at (${Math.round(lp.x)}, ${Math.round(lp.y)}, ${Math.round(lp.z)})!`, '#38bdf8', 3000);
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
                if (bid && bid !== BLOCKS.AIR) items.push({ dx, dy, dz, blockId: bid });
            }
        }
    }

    if (items.length === 0) {
        showNoteCraftToast('No blocks found to copy in that 7×7×7 area.', '#94a3b8', 2000);
        return;
    }

    copiedBlueprint = { items, sourceYaw: ncState.localPlayer.yaw };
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
        const bx = anchorX + rx, by = anchorY + item.dy, bz = anchorZ + rz;
        if (bx < -WORLD_HALF_X + 1 || bx >= WORLD_HALF_X - 1 || bz < -WORLD_HALF_Z + 1 || bz >= WORLD_HALF_Z - 1) continue;
        if (by < 2 || by >= 23 || !canUserModifyBlock(bx, by, bz)) continue;
        const prev = getBlockAt(bx, by, bz);
        if (prev === item.blockId) continue;
        totalCost += teacher ? 0 : (BLOCK_COSTS[item.blockId] || 0);
        candidates.push({ x: bx, y: by, z: bz, blockId: item.blockId, prev });
    }

    if (candidates.length === 0) return;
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
        sessionStats.blocksPlaced += generatedChanges.length;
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
        const mat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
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
            sessionStats.questsSolved += 1;
            sessionStats.coinsEarned += 50;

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

function cycleSkyLightingPreset() {
    dayCycleState.autoCycle = false;
    skyPresetIndex = (skyPresetIndex + 1) % SKY_PRESETS.length;
    dayCycleState.timeOfDay = skyPresetIndex === 0 ? 0.25 : (skyPresetIndex === 1 ? 0.50 : 0.75);
    showNoteCraftToast(`🌅 Sky Lighting: ${SKY_PRESETS[skyPresetIndex].name}`, '#facc15', 2000);
}

function handleTeleportMenuModal() {
    if (document.pointerLockElement) document.exitPointerLock?.();
    const existing = document.getElementById('notecraft-teleport-modal');
    if (existing) existing.remove();

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-teleport-modal';
    modal.style.cssText = 'position:absolute; inset:0; z-index:127; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.82); backdrop-filter:blur(4px);';

    const remoteList = Object.values(ncState.remotePlayers || {});
    const teammatesHtml = remoteList.length > 0
        ? remoteList.map((p, idx) => `<button type="button" data-tp-player="${idx}" style="padding:7px 10px; border-radius:7px; border:1px solid #38bdf8; background:#1e293b; color:#f8fafc; font-weight:800; font-size:11.5px; text-align:left; cursor:pointer;">${p.avatar || '🏃'} Teleport to ${p.name || 'Classmate'}</button>`).join('')
        : `<div style="font-size:11px; color:#94a3b8;">No other classmates online in this world right now.</div>`;

    const waypointsHtml = CAMPUS_WAYPOINTS.map((wp, idx) => `<button type="button" data-tp-wp="${idx}" style="padding:7px 10px; border-radius:7px; border:1px solid #475569; background:#1e293b; color:#f8fafc; font-weight:800; font-size:11.5px; text-align:left; cursor:pointer;">${wp.label}</button>`).join('');

    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #38bdf8; border-radius:12px; padding:16px 20px; width:460px; max-width:94%; max-height:88%; overflow-y:auto; color:#fff; font-family:sans-serif; box-shadow:0 16px 40px rgba(0,0,0,0.7);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                <div style="font-weight:900; font-size:15px; color:#38bdf8;">🧭 CAMPUS & TEAMMATE TELEPORT</div>
                <button id="nc-tp-close" type="button" style="background:transparent; border:none; color:#94a3b8; font-size:18px; font-weight:900; cursor:pointer;">✕</button>
            </div>
            <div style="font-size:11px; font-weight:900; color:#facc15; margin-bottom:6px;">📍 CAMPUS LANDMARKS & SKY-END</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:12px;">${waypointsHtml}</div>
            <div style="font-size:11px; font-weight:900; color:#4ade80; margin-bottom:6px;">👥 ONLINE CLASSMATES</div>
            <div style="display:grid; grid-template-columns:1fr; gap:6px;">${teammatesHtml}</div>
        </div>
    `;

    container.appendChild(modal);
    const closeModal = () => modal.remove();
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

function handlePresetLabelModal() {
    if (document.pointerLockElement) document.exitPointerLock?.();
    const existing = document.getElementById('notecraft-label-modal');
    if (existing) existing.remove();

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-label-modal';
    modal.style.cssText = 'position:absolute; inset:0; z-index:127; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.82); backdrop-filter:blur(4px);';

    const optionsHtml = SAFE_PRESET_LABELS.map((lbl, idx) => `<button type="button" data-lbl-idx="${idx}" style="padding:8px 10px; border-radius:7px; border:1px solid #facc15; background:#1e293b; color:#fff; font-weight:800; font-size:12px; cursor:pointer;">${lbl}</button>`).join('');

    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #facc15; border-radius:12px; padding:16px 20px; width:400px; max-width:94%; color:#fff; font-family:sans-serif; box-shadow:0 16px 40px rgba(0,0,0,0.7);">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <div style="font-weight:900; font-size:14.5px; color:#facc15;">🏷️ PLACE SCHOOL ZONE LABEL</div>
                <button id="nc-lbl-close" type="button" style="background:transparent; border:none; color:#94a3b8; font-size:18px; font-weight:900; cursor:pointer;">✕</button>
            </div>
            <div style="font-size:11px; color:#94a3b8; margin-bottom:10px;">Choose a preset sign to float above your current build spot:</div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:7px;">${optionsHtml}</div>
        </div>
    `;

    container.appendChild(modal);
    const closeModal = () => modal.remove();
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
            canvas.width = 320; canvas.height = 68;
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

function captureCampusPostcard() {
    const glCanvas = document.getElementById('notecraft-canvas');
    if (!glCanvas) return;

    render3DFrame(performance.now());
    const out = document.createElement('canvas');
    out.width = glCanvas.width; out.height = glCanvas.height;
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

async function handleExportWorldAction() {
    const res = exportWorldSnapshotJson(ncState.localPlayer.name);
    if (res?.ok) {
        showNoteCraftToast(`⬇️ Downloaded ${res.filename} (${res.blockCount} blocks)!`, '#4ade80', 3000);
        if (isTeacherBuilder()) await saveWorldSnapshot(ncState.localPlayer.name);
    } else {
        showNoteCraftToast('⚠️ Could not export world file.', '#f87171', 2400);
    }
}

function handleInstantBuildingsModal() {
    if (document.pointerLockElement) document.exitPointerLock?.();
    const existingModal = document.getElementById('notecraft-buildings-modal');
    if (existingModal) existingModal.remove();

    const teacher = isTeacherBuilder();
    const lp = ncState.localPlayer;
    const container = document.getElementById('visualizer-wrapper') || document.body;

    const modal = document.createElement('div');
    modal.id = 'notecraft-buildings-modal';
    modal.style.cssText = 'position:absolute; inset:0; z-index:126; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.84); backdrop-filter:blur(4px);';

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
                    <button type="button" data-build-idx="${idx}" style="padding:5px 11px; border-radius:6px; border:none; background:${canAfford ? b.accentColor : '#475569'}; color:#0f172a; font-weight:900; font-size:11px; cursor:pointer;">⚡ Build Now</button>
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
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:9px; margin-top:10px;">${cardsHtml}</div>
        </div>
    `;

    container.appendChild(modal);
    const closeModal = () => modal.remove();
    modal.querySelector('#nc-bld-close').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') closeModal(); };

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
                sessionStats.blocksPlaced += res.changes.length;
                syncBatchBlockChanges(res.changes);
                syncRiverCrocodiles(true);
                if (!isTeacherBuilder()) saveStudentWallet(ncState.localPlayer.name);
                showNoteCraftToast(`🏛️ Built ${res.prefab.icon} ${res.prefab.name} (${res.blockCount} blocks)! Press [Z] to Undo.`, '#4ade80', 3400);
            }
        };
    });
}

async function handleWorldsAndTeamsModal() {
    if (document.pointerLockElement) document.exitPointerLock?.();
    const existingModal = document.getElementById('notecraft-worlds-modal');
    if (existingModal) existingModal.remove();

    const lp = ncState.localPlayer;
    const playerInfo = { id: lp.id, name: lp.name, avatar: lp.avatar };
    const accessibleWorlds = await fetchAccessibleWorlds(playerInfo);

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-worlds-modal';
    modal.style.cssText = 'position:absolute; inset:0; z-index:125; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.82); backdrop-filter:blur(4px);';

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
            <div style="max-height:130px; overflow-y:auto; margin-bottom:8px;">${worldOptionsHtml}</div>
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
    const closeModal = () => modal.remove();
    modal.querySelector('#nc-worlds-close').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') closeModal(); };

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
    if (document.pointerLockElement) document.exitPointerLock?.();
    const existingModal = document.getElementById('notecraft-import-modal');
    if (existingModal) existingModal.remove();

    const container = document.getElementById('visualizer-wrapper') || document.body;
    const modal = document.createElement('div');
    modal.id = 'notecraft-import-modal';
    modal.style.cssText = 'position:absolute; inset:0; z-index:120; display:flex; align-items:center; justify-content:center; background:rgba(15,23,42,0.78); backdrop-filter:blur(3px);';

    modal.innerHTML = `
        <div style="background:#0f172a; border:2px solid #fbbf24; border-radius:12px; padding:18px 22px; width:320px; max-width:90%; color:#fff; font-family:sans-serif; box-shadow:0 12px 30px rgba(0,0,0,0.6);">
            <div style="font-weight:900; font-size:15px; color:#fbbf24; margin-bottom:6px;">⬆️ IMPORT WORLD JSON</div>
            <div style="font-size:12px; color:#cbd5e1; margin-bottom:12px;">Enter password to select a saved <code>.json</code> world file:</div>
            <input id="nc-import-pw" type="password" placeholder="Enter password..." autocomplete="off"
                style="width:100%; box-sizing:border-box; padding:8px 10px; border-radius:8px; border:1.5px solid #475569; background:#1e293b; color:#fff; font-size:13px; margin-bottom:12px; outline:none;" />
            <div style="display:flex; gap:8px; justify-content:flex-end;">
                <button id="nc-import-cancel" type="button" style="padding:7px 12px; border-radius:8px; border:1px solid #475569; background:#1e293b; color:#cbd5e1; font-weight:700; font-size:12px; cursor:pointer;">Cancel</button>
                <button id="nc-import-confirm" type="button" style="padding:7px 14px; border-radius:8px; border:none; background:#f59e0b; color:#0f172a; font-weight:900; font-size:12px; cursor:pointer;">Choose File</button>
            </div>
        </div>
    `;

    container.appendChild(modal);
    const pwInput = modal.querySelector('#nc-import-pw');
    const closeModal = () => modal.remove();

    modal.querySelector('#nc-import-cancel').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') closeModal();
        if (e.key === 'Enter') modal.querySelector('#nc-import-confirm').click();
    };

    const openFilePicker = () => {
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.json,application/json';
        fileInput.style.display = 'none';

        fileInput.onchange = async () => {
            const file = fileInput.files && fileInput.files[0];
            fileInput.remove();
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
            } catch (_) {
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

    modal.querySelector('#nc-import-confirm').onclick = () => {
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
    splash.style.cssText = 'position:absolute; inset:0; z-index:100; display:flex; flex-direction:column; align-items:center; justify-content:center; background:radial-gradient(circle, #2d3748 0%, #1a202c 100%); pointer-events:none; transition:opacity 0.8s ease-in-out;';

    const style = document.createElement('style');
    style.innerHTML = `
        @keyframes ncPopIn { 0% { transform: scale(0.6) translateY(-20px); opacity: 0; } 60% { transform: scale(1.05) translateY(0px); opacity: 1; } 100% { transform: scale(1) translateY(0px); opacity: 1; } }
        @keyframes ncFadeIn { to { opacity: 1; transform: translateY(0); } }
    `;
    const logo = document.createElement('div');
    logo.style.cssText = 'font-family:"Impact","Arial Black",sans-serif; font-size:clamp(48px,8vw,92px); color:#d1d5db; letter-spacing:5px; text-transform:uppercase; animation:ncPopIn 0.6s cubic-bezier(0.175,0.885,0.32,1.275) forwards; text-shadow:-3px -3px 0 #000,3px -3px 0 #000,-3px 3px 0 #000,3px 3px 0 #000,0px 4px 0 #78716c,0px 8px 0 #57534e,0px 12px 0 #292524,0px 16px 0 #000;';
    logo.innerText = 'NOTECRAFT';

    const subtitle = document.createElement('div');
    subtitle.style.cssText = 'margin-top:35px; font-family:sans-serif; font-weight:900; font-size:clamp(14px,2vw,20px); color:#facc15; text-shadow:2px 2px 0 #000; opacity:0; transform:translateY(10px); animation:ncFadeIn 0.6s ease-out forwards 0.4s;';
    subtitle.innerText = 'EDMUND RICE COLLEGE CAMPUS BUILDER';

    splash.appendChild(style); splash.appendChild(logo); splash.appendChild(subtitle);
    container.appendChild(splash);

    setTimeout(() => {
        splash.style.opacity = '0';
        setTimeout(() => splash.remove(), 800);
    }, 2800);
}

function toggleBuildFlatMode() {
    ncState.flatMode = !ncState.flatMode;
    showNoteCraftToast(
        ncState.flatMode ? '🟫 FLAT FLOOR MODE: Painting flush onto ground/surface' : '🧱 3D BLOCK MODE: Stacking full 3D blocks',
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
        hollow: 'Hollow Room Shell (2 clicks)',
        stairs: 'Diagonal Staircase (2 clicks)',
        tower: 'Circular Hollow Tower (2 clicks)',
        dome: 'Hemisphere Dome (2 clicks)'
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
        showNoteCraftToast(res.locked ? `🔒 Locked ${res.count} block(s)!` : `🔓 Unlocked ${res.count} block(s).`, res.locked ? '#4ade80' : '#facc15', 2200);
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
        if (!isTeacherBuilder() && res.cost > 0) saveStudentWallet(ncState.localPlayer.name);
        showNoteCraftToast('💣 Shake Grenade thrown! 3s countdown (Safe on buildings)', '#4ade80', 1800);
    }
}

function applySymmetryMirrorToChanges(changes) {
    if (!symmetryState.active || !Array.isArray(changes) || changes.length === 0) return changes;
    const extra = [];
    for (const c of changes) {
        if (!c || c.blockId === BLOCKS.AIR) continue;
        const mx = symmetryState.axis === 'x' ? (2 * symmetryState.coord - c.x) : c.x;
        const mz = symmetryState.axis === 'z' ? (2 * symmetryState.coord - c.z) : c.z;
        if (mx === c.x && mz === c.z) continue;
        if (!canUserModifyBlock(mx, c.y, mz)) continue;
        const mc = setBlockAt(mx, c.y, mz, c.blockId);
        if (mc) extra.push(mc);
    }
    return changes.concat(extra);
}

function handlePlaceBlockAction() {
    const lp = ncState.localPlayer;
    const selectedBlockId = lp.inventory[lp.selectedSlot];

    if (selectedBlockId === BLOCKS.GRENADE) {
        handleThrowGrenadeAction();
        return;
    }

    if (['hollow', 'stairs', 'tower', 'dome'].includes(ncState.brushMode)) {
        if (handleAdvancedShapeBrushPlacement()) return;
    }

    const res = placeSelectedBlock();
    if (!res) return;
    if (res.anchorSet) {
        showNoteCraftToast(`📍 ${res.mode.toUpperCase()} start set at (${res.anchor.x}, ${res.anchor.y}, ${res.anchor.z}) — click end point!`, '#38bdf8', 2400);
        return;
    }
    if (res.error === 'INSUFFICIENT_COINS') {
        showNoteCraftToast(`Need ${res.cost} NoteCoins! Play a song or chord to earn more.`, '#f87171');
        return;
    }
    if (res.error === 'CHALLENGE_LOCKED') {
        showNoteCraftToast(`🐉 Play first 8 notes of "${res.challenge.songTitle}" (${res.challenge.first8Notes.join(' ')}) to unlock!`, '#facc15', 4000);
        return;
    }
    if (res.error === 'BRUSH_TOO_LARGE') {
        showNoteCraftToast(`Span too large (${res.count} > ${res.max} blocks). Choose a smaller area.`, '#f87171', 2600);
        return;
    }
    if (res.changes && res.changes.length > 0) {
        const finalChanges = applySymmetryMirrorToChanges(res.changes);
        sessionStats.blocksPlaced += finalChanges.length;

        if (finalChanges.some(c => c && c.blockId === BLOCKS.NOTE_BLOCK && c.noteWarpData)) {
            const noteLabel = finalChanges.find(c => c.noteWarpData)?.noteWarpData?.note;
            playSynthNoteFrequency(noteLabel, 0.35);
            showNoteCraftToast(`🎵 Tuned Note Warp Block placed for "${noteLabel}"! Play ${noteLabel} anytime to warp here.`, '#e879f9', 3200);
        }
        if (finalChanges.some(c => c && c.blockId === BLOCKS.WATER)) {
            const crocRes = syncRiverCrocodiles(true);
            if (crocRes?.spawnedNew) {
                showNoteCraftToast(`🐊 River formed! ${crocRes.totalCrocs} Crocodile(s) moved into the water!`, '#4ade80', 3400);
            }
        }
        if (finalChanges.some(c => c && c.blockId === BLOCKS.BRICK)) {
            const hasActiveTnt = (ncState.activeExplosions || []).some(
                exp => finalChanges.some(c => c.x === exp.x && c.y === exp.y && c.z === exp.z)
            );
            if (hasActiveTnt) showNoteCraftToast('💣 TNT armed! 5s fuse before 3-block blast!', '#ef4444', 2200);
        }
        if (finalChanges.length > 1) syncBatchBlockChanges(finalChanges);
        else finalChanges.forEach(c => { if (c) syncBlockChange(c); });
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
    const stack = ncState.world.undoStack || [];
    const nextBatch = stack[stack.length - 1];
    const previewCount = Array.isArray(nextBatch) ? nextBatch.length : 0;

    const undone = undoLastAction();
    if (!undone || !undone.changes || undone.changes.length === 0) {
        showNoteCraftToast('Nothing left to undo (or blocks belong to another builder)!', '#94a3b8', 1800);
        return;
    }
    if (undone.changes.length > 1) syncBatchBlockChanges(undone.changes);
    else undone.changes.forEach(c => { if (c) syncBlockChange(c); });
    syncRiverCrocodiles(true);

    if (undone.refundedCost > 0 && !isTeacherBuilder()) {
        saveStudentWallet(ncState.localPlayer.name);
        showNoteCraftToast(`↩️ Undid ${previewCount} block(s) (+${undone.refundedCost} NoteCoins refunded)`, '#facc15', 1800);
    } else {
        showNoteCraftToast(`↩️ Undid ${previewCount} block(s) (${undone.remaining} left in history)`, '#facc15', 1800);
    }
}

function attachInputListeners(containerEl) {
    detachInputListeners();

    keyDownHandler = (e) => {
        if (!ncState.active) return;

        // Tier 1 #3: Slash Commands Console (/)
        if (e.code === 'Slash' && !e.shiftKey) {
            e.preventDefault();
            handleSlashCommandModal();
            return;
        }

        // Tier 1 #1: Sleep Until Morning ([Shift+Z])
        if (e.code === 'KeyZ' && e.shiftKey) {
            e.preventDefault();
            sleepUntilMorning();
            return;
        }

        // Tier 1 #2: Toggle Survival Mode ([Shift+H])
        if (e.code === 'KeyH' && e.shiftKey) {
            e.preventDefault();
            survivalState.enabled = !survivalState.enabled;
            survivalState.hearts = 20; survivalState.hunger = 20; survivalState.oxygen = 20;
            showNoteCraftToast(survivalState.enabled ? '❤️ Survival Mode ON (Hearts, Hunger & Oxygen)' : '🧱 Creative Survival Bars OFF', '#4ade80', 2200);
            return;
        }

        // Tier 1 #5: Mount / Dismount Creature or Crocodile ([Shift+U])
        if (e.code === 'KeyU' && e.shiftKey && !e.ctrlKey && !e.metaKey) {
            e.preventDefault();
            toggleMountNearestCreature();
            return;
        }

        // Tier 1 #7: Potions & Canteen Modal ([Shift+P])
        if (e.code === 'KeyP' && e.shiftKey) {
            e.preventDefault();
            handlePotionsModal();
            return;
        }

        // Tier 2 #10: Hostile Night Raid Arena ([Shift+N])
        if (e.code === 'KeyN' && e.shiftKey) {
            e.preventDefault();
            toggleNightRaidMiniGame();
            return;
        }

        if (e.code === 'AltLeft' || e.code === 'AltRight') {
            e.preventDefault();
            spyglassActive = true;
            return;
        }

        if (e.code === 'F1' || (e.code === 'Slash' && e.shiftKey)) {
            e.preventDefault();
            handleHelpCheatSheetModal();
            return;
        }

        if (e.code === 'F4') {
            e.preventDefault();
            orbitDroneActive = !orbitDroneActive;
            if (orbitDroneActive) thirdPersonActive = false;
            showNoteCraftToast(orbitDroneActive ? '🎥 Orbit Drone Camera: ON' : '🎥 First-Person Camera: ON', '#38bdf8', 1800);
            return;
        }

        if (e.code === 'F5') {
            e.preventDefault();
            thirdPersonActive = !thirdPersonActive;
            if (thirdPersonActive) orbitDroneActive = false;
            showNoteCraftToast(thirdPersonActive ? '🏃 Third-Person View: ON' : '👁️ First-Person View: ON', '#38bdf8', 1800);
            return;
        }

        if (e.code === 'Backspace') {
            e.preventDefault();
            const lp = ncState.localPlayer;
            lp.x = 12; lp.y = 3; lp.z = 2;
            lp.velocity = { x: 0, y: 0, z: 0 };
            showNoteCraftToast('🛟 Unstuck! Teleported back to Main Quad Spawn (12, 3, 2).', '#4ade80', 2200);
            return;
        }

        if (e.code === 'KeyX' && e.shiftKey) {
            e.preventDefault();
            symmetryState.active = !symmetryState.active;
            symmetryState.axis = Math.abs(Math.cos(ncState.localPlayer.yaw)) >= Math.abs(Math.sin(ncState.localPlayer.yaw)) ? 'x' : 'z';
            symmetryState.coord = symmetryState.axis === 'x' ? Math.round(ncState.localPlayer.x) : Math.round(ncState.localPlayer.z);
            showNoteCraftToast(
                symmetryState.active ? `🪞 Symmetry Mirror ON (${symmetryState.axis.toUpperCase()} = ${symmetryState.coord})` : '🪞 Symmetry Mirror OFF',
                '#c084fc', 2200
            );
            return;
        }

        if (e.code === 'KeyX' || (e.code === 'Escape' && e.shiftKey)) {
            e.preventDefault();
            quitNoteCraft();
            return;
        }

        if (e.code === 'F2') {
            e.preventDefault();
            captureCampusPostcard();
            return;
        }

        if (e.code === 'KeyM' && e.shiftKey) {
            e.preventDefault();
            metronomeState.active = !metronomeState.active;
            metronomeState.beatCount = 0;
            metronomeState.lastTickAt = 0;
            showNoteCraftToast(metronomeState.active ? `⏱️ Musical Metronome ON (${metronomeState.bpm} BPM)` : '⏱️ Musical Metronome OFF', '#facc15', 2000);
            return;
        }

        if (e.code === 'KeyD' && e.shiftKey) {
            e.preventDefault();
            walkPercussionActive = !walkPercussionActive;
            showNoteCraftToast(walkPercussionActive ? '🥁 Walk-On Drum Pads ON (Stone=Kick, Wood=Snare, Glass=Hat)' : '🥁 Walk-On Drum Pads OFF', '#38bdf8', 2400);
            return;
        }

        if (e.code === 'KeyG' && e.shiftKey) {
            e.preventDefault();
            bindMusicalSecretDoor();
            return;
        }

        if (e.code === 'KeyF' && e.shiftKey) {
            e.preventDefault();
            launchNoteFirework(ncState.localPlayer.lastPlayedNote || 'C5');
            showNoteCraftToast(`🎆 Launched Musical Firework (${ncState.localPlayer.lastPlayedNote || 'C5'})!`, '#facc15', 1600);
            return;
        }

        if (e.code === 'KeyS' && e.shiftKey) {
            e.preventDefault();
            sequencerState.active = !sequencerState.active;
            if (sequencerState.active) {
                const lp = ncState.localPlayer;
                sequencerState.origin = { x: Math.floor(lp.x), y: Math.floor(lp.y - 0.15), z: Math.floor(lp.z) };
                sequencerState.dirX = Math.round(-Math.sin(lp.yaw));
                sequencerState.dirZ = Math.round(-Math.cos(lp.yaw));
                sequencerState.step = 0;
                showNoteCraftToast('🎼 8-Step Floor Sequencer PLAYING across Note Blocks in front of you!', '#4ade80', 2600);
            } else {
                showNoteCraftToast('⏹️ Floor Sequencer STOPPED', '#94a3b8', 1600);
            }
            return;
        }

        if (e.code === 'KeyR' && e.shiftKey) {
            e.preventDefault();
            handleSurfaceReplaceAction();
            return;
        }

        if (e.code === 'KeyT' && e.shiftKey) {
            e.preventDefault();
            handleGardenScatterAction();
            return;
        }

        if (e.code === 'KeyE' && e.shiftKey) {
            e.preventDefault();
            handleElevationRulerAction();
            return;
        }

        if (e.code === 'KeyL' && e.shiftKey) {
            e.preventDefault();
            freezeTagState.active = !freezeTagState.active;
            freezeTagState.isRed = false;
            freezeTagState.nextSwitchAt = performance.now() + 3500;
            showNoteCraftToast(freezeTagState.active ? '🚦 Musical Freeze-Tag STARTED! Green = Move, Red = Freeze!' : '🚦 Musical Freeze-Tag STOPPED', '#facc15', 2600);
            return;
        }

        if (e.code === 'KeyA' && e.shiftKey) {
            e.preventDefault();
            lavaChallengeState.active = true;
            lavaChallengeState.endsAt = performance.now() + 60000;
            showNoteCraftToast('🌋 FLOOR IS LAVA! Climb to height Y ≥ 10 within 60 seconds to win +40 NoteCoins!', '#ef4444', 4200);
            return;
        }

        if (e.code === 'KeyQ' && e.shiftKey) {
            e.preventDefault();
            const pool = ['C4', 'D4', 'E4', 'G4', 'A4'];
            simonSaysState.sequence = Array.from({ length: 4 }, () => pool[Math.floor(Math.random() * pool.length)]);
            simonSaysState.inputIndex = 0;
            simonSaysState.active = true;
            simonSaysState.sequence.forEach((n, idx) => {
                setTimeout(() => playSynthNoteFrequency(n, 0.35, 'triangle', 0.24), idx * 450);
            });
            showNoteCraftToast(`🎹 SIMON SAYS! Play back: ${simonSaysState.sequence.join(' → ')} (+30 NoteCoins)`, '#38bdf8', 5000);
            return;
        }

        if (e.code === 'KeyW' && e.shiftKey) {
            e.preventDefault();
            cycleWeatherEffect();
            return;
        }

        if (e.code === 'KeyI' && e.shiftKey) {
            e.preventDefault();
            handleArchitectScorecardModal();
            return;
        }

        if (e.code === 'KeyB' && e.shiftKey && isTeacherBuilder()) {
            e.preventDefault();
            showNoteCraftToast('📢 TEACHER ANNOUNCEMENT: Everyone gather at Main Quad & Br. Pelin Hall!', '#facc15', 5500);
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

        if (e.code === 'KeyV') { e.preventDefault(); handleInstantBuildingsModal(); return; }
        if (e.code === 'KeyR') { e.preventDefault(); handleSetParkourCheckpoint(); return; }
        if (e.code === 'KeyY') { e.preventDefault(); cycleSkyLightingPreset(); return; }
        if (e.code === 'KeyJ') { e.preventDefault(); handleTeleportMenuModal(); return; }
        if (e.code === 'KeyN') { e.preventDefault(); handlePresetLabelModal(); return; }
        if (e.code === 'KeyH') { e.preventDefault(); handleThrowGrenadeAction(); return; }
        if (e.code === 'KeyM') { e.preventDefault(); handleWorldsAndTeamsModal(); return; }
        if (e.code === 'KeyP') { e.preventDefault(); handleExportWorldAction(); return; }
        if (e.code === 'KeyI') { e.preventDefault(); handleImportWorldAction(); return; }

        if (e.code === 'KeyO' && isTeacherBuilder()) {
            e.preventDefault();
            handleRestoreSnapshotAction();
            return;
        }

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

        if (e.code === 'KeyU') { e.preventDefault(); handleSpriteBuilderModal(); return; }
        if (e.code === 'KeyT' || e.code === 'Tab') { e.preventDefault(); toggleBuildFlatMode(); return; }
        if (e.code === 'KeyB') { e.preventDefault(); cycleBrushMode(); return; }

        if (e.code === 'KeyG') {
            e.preventDefault();
            const gRes = fireGrappleGun(32.0);
            if (gRes?.attached) showNoteCraftToast('🪝 Grapple attached! Sliding down flying fox ([Space] to jump off)', '#facc15', 2200);
            else if (gRes?.detached) showNoteCraftToast('🪝 Grapple detached', '#94a3b8', 1200);
            else if (gRes?.error === 'NO_TARGET') showNoteCraftToast('Aim at a block within 32m to fire grapple!', '#f87171', 1600);
            else if (gRes?.error === 'TOO_CLOSE') showNoteCraftToast('Target is too close to grapple!', '#94a3b8', 1400);
            return;
        }

        if (e.code === 'KeyL') { e.preventDefault(); handleToggleLockAction(); return; }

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
            showNoteCraftToast(ncState.localPlayer.isFlying ? '🪽 Creative Flight ON' : '🚶 Walking Mode ON', '#4ade80', 1800);
            return;
        }
        ncState.keysHeld.add(e.code);
    };

    keyUpHandler = (e) => {
        if (e.code === 'AltLeft' || e.code === 'AltRight') spyglassActive = false;
        ncState.keysHeld.delete(e.code);
    };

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
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.quitButtonRect)) { e.preventDefault(); e.stopPropagation(); quitNoteCraft(); return; }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.spriteBuilderButtonRect)) { e.preventDefault(); e.stopPropagation(); handleSpriteBuilderModal(); return; }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.buildingsButtonRect)) { e.preventDefault(); e.stopPropagation(); handleInstantBuildingsModal(); return; }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.worldsButtonRect)) { e.preventDefault(); e.stopPropagation(); handleWorldsAndTeamsModal(); return; }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.exportButtonRect)) { e.preventDefault(); e.stopPropagation(); handleExportWorldAction(); return; }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.importButtonRect)) { e.preventDefault(); e.stopPropagation(); handleImportWorldAction(); return; }
            if (e.button === 0 && isPointInsideRect(hx, hy, ncState.restoreButtonRect)) { e.preventDefault(); e.stopPropagation(); handleRestoreSnapshotAction(); return; }
        }

        if (document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
        if (e.button === 0) handlePlaceBlockAction();
        else if (e.button === 2) handleBreakBlockAction();
    };

    mouseMoveHandler = (e) => {
        if (!ncState.active) return;
        const canvas = document.getElementById('notecraft-canvas');
        if (document.pointerLockElement !== canvas) return;
        const sensitivity = spyglassActive ? 0.0008 : 0.0024;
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
        const now = performance.now();

        triggerMatchingMusicalDoors(normalizedNote);

        // Tier 2 #9: Check Villager Music Trader melody
        if (checkVillagerTraderNote(normalizedNote)) {
            return;
        }

        const lp = ncState.localPlayer;
        if (getBlockAt(Math.floor(lp.x), Math.floor(lp.y - 0.15), Math.floor(lp.z)) === BLOCKS.NOTE_BLOCK) {
            const tid = setTimeout(() => {
                if (ncState.active) playSynthNoteFrequency(normalizedNote, 0.35, 'sine', 0.12);
            }, 900);
            pendingEchoTimers.push(tid);
        }

        if (freezeTagState.active && freezeTagState.isRed && normalizedNote === 'C4') {
            freezeTagState.lastPlayerX = lp.x;
            freezeTagState.lastPlayerZ = lp.z;
            showNoteCraftToast('🛡️ C4 Musical Shield! Safe to reposition during Red Light!', '#38bdf8', 1500);
        }

        if (simonSaysState.active) {
            const expected = simonSaysState.sequence[simonSaysState.inputIndex];
            if (normalizedNote === expected) {
                simonSaysState.inputIndex++;
                if (simonSaysState.inputIndex >= simonSaysState.sequence.length) {
                    simonSaysState.active = false;
                    sessionStats.coinsEarned += 30;
                    if (!isTeacherBuilder()) {
                        lp.noteCoins += 30;
                        saveStudentWallet(lp.name);
                    }
                    showNoteCraftToast('🎉 SIMON SAYS PERFECT! +30 NoteCoins!', '#4ade80', 3000);
                }
            }
        }

        recentArpeggioNotes.push({ note: normalizedNote, at: now });
        recentArpeggioNotes = recentArpeggioNotes.filter(n => now - n.at < 1200);
        if (recentArpeggioNotes.length >= 3) {
            const distinct = new Set(recentArpeggioNotes.slice(-3).map(n => n.note));
            if (distinct.size === 3) {
                recentArpeggioNotes = [];
                const fx = -Math.sin(lp.yaw), fz = -Math.cos(lp.yaw);
                const blockId = lp.inventory[lp.selectedSlot] || BLOCKS.WOOD;
                const changes = [];
                for (let s = 1; s <= 3; s++) {
                    const bx = Math.round(lp.x + fx * s), by = Math.max(2, Math.floor(lp.y) + s - 1), bz = Math.round(lp.z + fz * s);
                    if (canUserModifyBlock(bx, by, bz) && getBlockAt(bx, by, bz) === BLOCKS.AIR) {
                        const c = setBlockAt(bx, by, bz, blockId);
                        if (c) changes.push(c);
                    }
                }
                if (changes.length > 0) {
                    syncBatchBlockChanges(changes);
                    showNoteCraftToast('🎶 Rapid Arpeggio! Auto-built 3-step staircase!', '#4ade80', 1800);
                }
            }
        }

        if (checkTreasureQuestNote(normalizedNote)) return;

        const unlocked = recordChallengeNote(rawNote);
        if (unlocked) {
            showNoteCraftToast(`🐉 Challenge Complete! "${unlocked.challenge.songTitle}" — ${unlocked.challenge.name} unlocked!`, '#4ade80', 4200);
            if (!isTeacherBuilder()) saveStudentWallet(ncState.localPlayer.name);
        }

        const warpRes = triggerNoteBlockWarp(normalizedNote);
        if (warpRes?.warped) {
            playSynthNoteFrequency(normalizedNote, 0.35);
            showNoteCraftToast(`🎵 Note Warp [${warpRes.note}]! Zoomed ${warpRes.distance.toFixed(1)}m toward Note Block!`, '#e879f9', 2000);
            return;
        }

        const currentHeldBlock = ncState.localPlayer.inventory[ncState.localPlayer.selectedSlot];
        if (currentHeldBlock === BLOCKS.NOTE_BLOCK) {
            showNoteCraftToast(`🎵 Note Warp Block tuned to "${normalizedNote}" — Click to place!`, '#facc15', 1600);
            return;
        }

        const exactMap = {
            'C4': 0, 'C#4': 8, 'DB4': 8, 'D4': 1, 'D#4': 9, 'EB4': 9, 'E4': 2,
            'F4': 3, 'F#4': 10, 'GB4': 10, 'G4': 4, 'G#4': 11, 'AB4': 11,
            'A4': 5, 'A#4': 12, 'BB4': 12, 'B4': 6, 'C5': 7
        };
        let slotIdx = exactMap[rawNote];
        if (slotIdx === undefined) {
            const letter = rawNote.replace(/[^A-G#]/g, '');
            const octave = rawNote.match(/\d+/) ? parseInt(rawNote.match(/\d+/)[0]) : 4;
            const baseMap = { 'C': 0, 'C#': 8, 'D': 1, 'D#': 9, 'E': 2, 'F': 3, 'F#': 10, 'G': 4, 'G#': 11, 'A': 5, 'A#': 12, 'B': 6 };
            slotIdx = (letter === 'C' && octave > 4) ? 7 : baseMap[letter];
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

        // Tier 2 #10: Banish Night Raid Monsters with Major/Minor Chords
        banishMonstersWithChord(quality);

        if (quality.includes('add9') || quality.includes('9')) {
            lp.speedBoostTimer = 6.0;
            showNoteCraftToast('⚡ 9th Chord Aura! 6-Second Super-Sprint activated!', '#facc15', 2200);
            return;
        }
        if (quality.includes('octave') || quality.includes('8va')) {
            lp.velocity.y = 19.5;
            lp.isGrounded = false;
            showNoteCraftToast('🚀 Octave Sky Launch! Soaring upward!', '#38bdf8', 2000);
            return;
        }
        if (quality.includes('dim')) {
            const px = Math.floor(lp.x), py = Math.floor(lp.y), pz = Math.floor(lp.z);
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
        const baseX = target.x + target.normal.x, baseY = target.y + target.normal.y, baseZ = target.z + target.normal.z;

        if (quality.includes('7')) {
            const spiralOffsets = [{ dx: 0, dz: 0 }, { dx: 1, dz: 0 }, { dx: 1, dz: 1 }, { dx: 0, dz: 1 }, { dx: -1, dz: 1 }, { dx: -1, dz: 0 }];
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
            const perpX = Math.round(Math.cos(lp.yaw)), perpZ = Math.round(-Math.sin(lp.yaw));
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

function applyCustomCameraOverrides(dt) {
    const scene = getThreeScene();
    if (!scene) return;
    let cam = null;
    scene.traverse((o) => { if (o.isCamera) cam = o; });
    if (!cam) return;

    const targetFov = spyglassActive ? 22 : 72;
    if (Math.abs(cam.fov - targetFov) > 0.2) {
        cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 12);
        cam.updateProjectionMatrix();
    }

    const lp = ncState.localPlayer;
    if (orbitDroneActive) {
        orbitDroneAngle += dt * 0.65;
        const radius = 14;
        cam.position.set(lp.x + Math.cos(orbitDroneAngle) * radius, lp.y + 8.5, lp.z + Math.sin(orbitDroneAngle) * radius);
        cam.lookAt(lp.x, lp.y + 1.5, lp.z);
    } else if (thirdPersonActive) {
        const backX = Math.sin(lp.yaw) * 3.6;
        const backZ = Math.cos(lp.yaw) * 3.6;
        cam.position.set(lp.x + backX, lp.y + PLAYER_EYE_HEIGHT + 0.9, lp.z + backZ);
    }
}

function gameLoop(now, sessionToken) {
    if (!ncState.active || sessionToken !== activeSessionToken) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - (ncState.lastFrameTime || now)) / 1000));
    ncState.lastFrameTime = now;

    if (!mountedEntity) {
        updatePlayerPhysics(dt);
    }
    updateElytraAndMounts(dt);
    updateSurvivalBars(dt, now);
    updateDynamicDayNightCycle(dt, now);
    updateWalkOnMechanics(now);
    updateMetronomeAndSequencer(now);
    updateMusicalDoors(now);
    updateFireworks(dt, now);
    updateTreasureHunt(now);
    updateCollectiblesAndRings(dt, now);
    updateLootChestsAndPortal(now);
    updateVillagerTradersAndRaid(dt, now);
    updateMiniGamesAndWeather(dt, now);
    updateExplosions(now, (change) => { if (change) syncBlockChange(change); });
    updateGrenades(dt, now, (hitPlayerIds, intensity) => {
        for (const pid of hitPlayerIds) sendGrenadeShakeHit(pid, intensity);
        if (hitPlayerIds.length > 0) showNoteCraftToast(`💥 Grenade hit ${hitPlayerIds.length} classmate(s) with violent screen shake!`, '#facc15', 2200);
    });
    updateCreatures(dt, now);
    updateWildlifeAndCrocodiles(dt, now);
    updateAvatarSprites(getThreeScene(), dt);
    render3DFrame(now);
    applyCustomCameraOverrides(dt);
    renderHudFrame(now);
    drawSurvivalOverlayHUD();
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
    ncState.villagerTraders = [];
    ncState.raidMonsters = [];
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
    activeTraderQuest = null;
    traderNoteStep = 0;
    nightRaidActive = false;
    mountedEntity = null;
    elytraState.gliding = false;
    dayCycleState.autoCycle = true;
    dayCycleState.timeOfDay = 0.25;
    survivalState.enabled = false;
    survivalState.hearts = 20;
    survivalState.hunger = 20;
    survivalState.oxygen = 20;
    skyPresetIndex = 0;
    metronomeState.active = false;
    walkPercussionActive = false;
    sequencerState.active = false;
    symmetryState.active = false;
    freezeTagState.active = false;
    lavaChallengeState.active = false;
    simonSaysState.active = false;
    spyglassActive = false;
    orbitDroneActive = false;
    thirdPersonActive = false;
    weatherMode = 'none';
    kothSeconds = 0;
    kothLastAwardSec = 0;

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

    const playerName = (bridge && (bridge.playerName || bridge.sessionStudentName)) || localStorage.getItem('pianopad_player_name') || localStorage.getItem('pianopad_name') || 'Builder';
    const playerAvatar = (bridge && (bridge.playerAvatar || bridge.sessionStudentAvatar)) || localStorage.getItem('pianopad_player_avatar') || localStorage.getItem('pianopad_avatar') || '🏃';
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
    initVillagerTraders();
    initRender3D(wrapper);
    initHud(wrapper);
    const scene = getThreeScene();
    initAvatarSprites(scene);
    initTreasureHuntMarkers(scene);
    initCollectiblesAndRings(scene);
    initLootChestsAndPortal(scene);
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
        showNoteCraftToast('👑 Teacher Mode: Press [F1] for All Shortcuts • [/] Commands • [U] Sprite Studio', '#4ade80', 4600);
    } else {
        showNoteCraftToast('Press [F1] for Guide • [/] Commands • [U] Sprite Studio • [Shift+U] Ride Mounts', '#38bdf8', 4400);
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
    ncState.villagerTraders = [];
    ncState.raidMonsters = [];
    ncState.brushAnchor = null;
    ncState.grapple = { active: false, anchor: null, ropeLength: 0, ziplineSpeed: 14.5 };
    mountedEntity = null;

    pendingEchoTimers.forEach(id => clearTimeout(id));
    pendingEchoTimers = [];

    if (ncState.animFrameId !== null) { cancelAnimationFrame(ncState.animFrameId); ncState.animFrameId = null; }
    if (document.pointerLockElement) document.exitPointerLock?.();
    detachInputListeners();
    disconnectNoteCraftNetwork();

    const scene = getThreeScene();
    if (weatherPoints && scene) {
        scene.remove(weatherPoints);
        weatherPoints.geometry?.dispose();
        weatherPoints.material?.dispose();
        weatherPoints = null;
    }
    for (const fw of activeFireworks) {
        for (const p of fw.particles) if (scene) scene.remove(p.mesh);
        fw.geo.dispose();
        fw.mat.dispose();
    }
    activeFireworks = [];

    disposeLootChestsAndPortal(scene);
    disposeCollectiblesAndRings(scene);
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
        sessionStats.coinsEarned += earned;
        ncState.localPlayer.noteCoins += earned;
        if (songTitle && !ncState.localPlayer.masteredSongs.includes(songTitle)) ncState.localPlayer.masteredSongs.push(songTitle);
        updateInventory();
        saveStudentWallet(ncState.localPlayer.name);
        showNoteCraftToast(`🏆 +${earned} NoteCoins earned for ${songTitle}!`, '#facc15', 3400);
    }
}
