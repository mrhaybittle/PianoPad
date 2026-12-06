// js/games/noteCraft/state.js
import { CHUNK_HEIGHT, NOTE_WARP_CONFIG } from './constants.js';
import campusPreset from './campusPreset.js';

export const ncState = {
    active: false,
    worldId: 'school_campus_main',
    worldMeta: {
        id: 'school_campus_main',
        name: 'Edmund Rice College Campus',
        ownerId: null,
        ownerName: null,
        members: {}
    },
    animFrameId: null,
    syncIntervalId: null,
    lastFrameTime: 0,
    isPointerLocked: false,
    isTeacher: false,
    mapZoom: 1.0,
    flatMode: false,
    brushMode: 'single',
    brushAnchor: null,

    // 10 Instant Building Prefabs UI & Selection State
    selectedBuildingIndex: 0,
    buildingMenuOpen: false,

    // HUD Button Hitboxes
    quitButtonRect: null,
    worldsButtonRect: null,
    buildingsButtonRect: null,
    exportButtonRect: null,
    importButtonRect: null,
    restoreButtonRect: null,

    localPlayer: {
        id: 'local',
        name: 'Builder',
        avatar: '🏃',
        x: 12,
        y: 3,
        z: 2,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: 0,
        pitch: -0.15,
        velocity: { x: 0, y: 0, z: 0 },
        isGrounded: false,
        isFlying: false,
        flightTimer: 0,
        speedBoostTimer: 0,
        slideMomentum: { x: 0, z: 0 },
        noteCoins: 150,
        masteredSongs: [],
        unlockedCreatures: [],
        recentNotes: [],
        lastPlayedNote: NOTE_WARP_CONFIG.DEFAULT_NOTE,
        lastWarpAt: 0,
        lastGrenadeThrowAt: 0,
        shakeUntil: 0,
        shakeIntensity: 0,
        shakeFromName: '',
        selectedSlot: 0,
        // 20 hotbar slots (includes Grenade in slot 20 / index 19)
        inventory: [1, 2, 3, null, null, null, null, null, null, null, null, null, null, null, 15, 16, 17, 18, 19, 20]
    },

    grapple: {
        active: false,
        anchor: null, // { x, y, z }
        ropeLength: 0,
        ziplineSpeed: 14.0
    },

    remotePlayers: {},
    creatures: [],
    npcs: [],
    animals: [],
    crocodiles: [],

    world: {
        preset: campusPreset,
        deltas: {},
        owners: {},
        locks: {},
        noteWarps: {}, // { "x_y_z": { note: "F#4", ownerId, ownerName } }
        undoStack: [],
        dirty: true,
        height: CHUNK_HEIGHT
    },

    activeExplosions: [],
    activeGrenades: [],
    targetBlock: { hit: false },
    keysHeld: new Set(),
    toastMessage: null,
    bridge: null
};
