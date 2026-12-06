// js/games/noteCraft/constants.js
export const CHUNK_SIZE = 16;
export const CHUNK_HEIGHT = 24;

export const GRAVITY = -22.0;
export const PLAYER_EYE_HEIGHT = 1.62;
export const PLAYER_RADIUS = 0.32;

export const BLOCKS = {
    AIR: 0,
    DIRT: 1,
    GRASS: 2,
    STONE: 3,
    BRICK: 4,
    WOOD: 5,
    LEAVES: 6,
    GLASS: 7,
    NOTE_BLOCK: 8,   // Tuned Musical Warp Block
    PATH: 9,         // Cobblestone / Edits Floor
    WATER: 10,       // Translucent Blue Water (spawns Crocodiles when >= 12 connected)
    TREE: 11,        // Voxel Prefab
    ROCK: 12,        // Voxel Prefab
    DRAGON: 13,      // Voxel Prefab
    TNT: 14,         // 5s Fuse Exploding Block
    JUMP_PAD: 15,    // High vertical launch pad
    BOUNCE_BLOCK: 16,// Elastic rebound block
    SPEED_STRIP: 17, // 2.2x velocity boost strip
    SLIDE_BLOCK: 18, // Low-friction ramp sliding block
    FIRE: 19,        // Animated Minecraft-style fire block
    GRENADE: 20      // Throwable 3s-fuse non-destructive shake grenade
};

export const BLOCK_COSTS = {
    [BLOCKS.DIRT]: 0,
    [BLOCKS.GRASS]: 0,
    [BLOCKS.STONE]: 5,
    [BLOCKS.BRICK]: 10,
    [BLOCKS.WOOD]: 10,
    [BLOCKS.LEAVES]: 5,
    [BLOCKS.GLASS]: 15,
    [BLOCKS.NOTE_BLOCK]: 20,
    [BLOCKS.PATH]: 5,
    [BLOCKS.WATER]: 5,
    [BLOCKS.TREE]: 25,
    [BLOCKS.ROCK]: 20,
    [BLOCKS.DRAGON]: 50,
    [BLOCKS.TNT]: 15,
    [BLOCKS.JUMP_PAD]: 15,
    [BLOCKS.BOUNCE_BLOCK]: 15,
    [BLOCKS.SPEED_STRIP]: 10,
    [BLOCKS.SLIDE_BLOCK]: 10,
    [BLOCKS.FIRE]: 10,
    [BLOCKS.GRENADE]: 5
};

export const COIN_REWARDS = {
    easy: 25,
    medium: 50,
    hard: 100,
    firstTimeBonus: 50
};

export const UNLOCK_THRESHOLDS = {
    [BLOCKS.DIRT]: 0,
    [BLOCKS.GRASS]: 0,
    [BLOCKS.STONE]: 0,
    [BLOCKS.LEAVES]: 1,
    [BLOCKS.WOOD]: 2,
    [BLOCKS.BRICK]: 3,
    [BLOCKS.GLASS]: 5,
    [BLOCKS.NOTE_BLOCK]: 0,
    [BLOCKS.PATH]: 0,
    [BLOCKS.WATER]: 0,
    [BLOCKS.TREE]: 4,
    [BLOCKS.ROCK]: 4,
    [BLOCKS.DRAGON]: 13,
    [BLOCKS.TNT]: 0,
    [BLOCKS.JUMP_PAD]: 0,
    [BLOCKS.BOUNCE_BLOCK]: 0,
    [BLOCKS.SPEED_STRIP]: 0,
    [BLOCKS.SLIDE_BLOCK]: 0,
    [BLOCKS.FIRE]: 0,
    [BLOCKS.GRENADE]: 0
};

// Grenade physics & violent shake parameters (non-destructive)
export const GRENADE_CONFIG = {
    FUSE_MS: 3000,          // 3-second countdown before detonation
    COOLDOWN_MS: 3000,      // 3-second throw cooldown
    THROW_SPEED: 19.5,
    THROW_UPWARD: 6.2,
    BLAST_RADIUS: 5.5,      // Player hit splash radius in blocks
    SHAKE_DURATION_MS: 3200 // Violent screen shake duration on victim
};

// Musical Note Warp Block configuration
export const NOTE_WARP_CONFIG = {
    MAX_RANGE: 32.0,
    DEFAULT_NOTE: 'C4',
    WARP_COOLDOWN_MS: 900
};

// River & Wildlife thresholds
export const WILDLIFE_CONFIG = {
    MIN_RIVER_WATER_BLOCKS: 12,
    MAX_CROCODILES_PER_RIVER: 3,
    CAMPUS_NPC_COUNT: 6,
    CAMPUS_ANIMAL_COUNT: 8
};

// 10 Instant Multi-Block Architectural Prefabs (varying sizes, heights & palettes)
export const BUILDING_PREFABS = [
    {
        id: 'glass_skyscraper',
        name: '1. Glass Skyscraper',
        icon: '🏙️',
        sizeLabel: '7×7×18',
        cost: 140,
        accentColor: '#38bdf8',
        description: 'Soaring 18-block glass & steel tower with rooftop beacon'
    },
    {
        id: 'concert_hall',
        name: '2. Grand Concert Hall',
        icon: '🎼',
        sizeLabel: '13×15×8',
        cost: 120,
        accentColor: '#facc15',
        description: 'Brick & timber auditorium with raised stage and Note Blocks'
    },
    {
        id: 'medieval_castle',
        name: '3. Medieval Castle',
        icon: '🏰',
        sizeLabel: '14×14×9',
        cost: 150,
        accentColor: '#94a3b8',
        description: 'Fortified stone keep with 4 corner watchtowers & battlements'
    },
    {
        id: 'japanese_pagoda',
        name: '4. Japanese Pagoda',
        icon: '⛩️',
        sizeLabel: '9×9×13',
        cost: 110,
        accentColor: '#f87171',
        description: 'Tiered timber & crimson shrine with wide overhanging eaves'
    },
    {
        id: 'solar_villa',
        name: '5. Modern Solar Villa',
        icon: '🏡',
        sizeLabel: '11×9×6',
        cost: 85,
        accentColor: '#22c55e',
        description: 'Cantilevered glass & wood luxury villa with blue lap pool'
    },
    {
        id: 'sandstone_pyramid',
        name: '6. Golden Pyramid',
        icon: '🔺',
        sizeLabel: '13×13×7',
        cost: 95,
        accentColor: '#fbbf24',
        description: 'Stepped desert monument with hollow inner chamber & torch'
    },
    {
        id: 'gothic_cathedral',
        name: '7. Gothic Cathedral',
        icon: '⛪',
        sizeLabel: '9×15×14',
        cost: 130,
        accentColor: '#c084fc',
        description: 'Tall stained-glass sanctuary with soaring bell spire'
    },
    {
        id: 'treehouse_fort',
        name: '8. Canopy Treehouse',
        icon: '🌳',
        sizeLabel: '9×9×11',
        cost: 75,
        accentColor: '#4ade80',
        description: 'Elevated multi-deck timber tree fort wrapped in lush leaves'
    },
    {
        id: 'cyber_bunker',
        name: '9. Neon Parkour Arena',
        icon: '⚡',
        sizeLabel: '11×11×6',
        cost: 90,
        accentColor: '#a855f7',
        description: 'Boost-strip runway, bounce chamber & jump-pad launch roof'
    },
    {
        id: 'amphitheatre',
        name: '10. Open Amphitheatre',
        icon: '🎭',
        sizeLabel: '13×11×5',
        cost: 70,
        accentColor: '#fb923c',
        description: 'Tiered semicircular stone seating facing a timber stage'
    }
];
