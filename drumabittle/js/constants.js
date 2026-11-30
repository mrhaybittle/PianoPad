export const DRUM_KIT = [
    { id: 'kick', name: 'KICK', key: 'V', color: '#e11d48', lineIndex: 0.5, head: 'note', midi: 36, isPedal: true, svg: '<ellipse cx="12" cy="12" rx="8" ry="5" fill="none"/>' },
    { id: 'floorTom', name: 'TOM 3', key: 'B', color: '#ea580c', lineIndex: 1.0, head: 'note', midi: 43, isPedal: false, svg: '<rect x="6" y="8" width="20" height="16" rx="2" fill="none"/>' },
    { id: 'tom2', name: 'TOM 2', key: 'F', color: '#d97706', lineIndex: 1.5, head: 'note', midi: 47, isPedal: false, svg: '<rect x="8" y="10" width="16" height="12" rx="2" fill="none"/>' },
    { id: 'tom1', name: 'TOM 1', key: 'D', color: '#ca8a04', lineIndex: 2.0, head: 'note', midi: 48, isPedal: false, svg: '<rect x="10" y="12" width="12" height="10" rx="2" fill="none"/>' },
    { id: 'snare', name: 'SNARE', key: 'C', color: '#16a34a', lineIndex: 2.5, head: 'note', midi: 38, isPedal: false, isSnare: true, svg: '<rect x="6" y="12" width="20" height="8" rx="1" fill="none"/><path d="M4 16h24"/>' },
    { id: 'ride', name: 'RIDE', key: 'G', color: '#0284c7', lineIndex: 4.0, head: 'diamond', midi: 51, isPedal: false, svg: '<ellipse cx="16" cy="16" rx="14" ry="4" fill="none"/>' },
    { id: 'crash', name: 'CRASH', key: 'S', color: '#06b6d4', lineIndex: 4.5, head: 'cross', midi: 49, isPedal: false, svg: '<ellipse cx="16" cy="16" rx="14" ry="3" fill="none"/>' },
    { id: 'closedHiHat', name: 'CLOSED HH', key: 'A', color: '#2563eb', lineIndex: 4.5, head: 'cross', midi: 42, isPedal: false, svg: '<ellipse cx="16" cy="12" rx="10" ry="3" fill="none"/><ellipse cx="16" cy="18" rx="10" ry="3" fill="none"/>' },
    { id: 'openHiHat', name: 'OPEN HH', key: 'Z', color: '#7c3aed', lineIndex: 4.5, head: 'circleCross', midi: 46, isPedal: false, svg: '<ellipse cx="16" cy="10" rx="10" ry="3" fill="none"/><ellipse cx="16" cy="20" rx="10" ry="3" fill="none"/>' },
    { id: 'hiHatPedal', name: 'OPEN/CLOSE', key: 'X', color: '#db2777', lineIndex: -1.0, head: 'crossStem', midi: 44, isPedal: true, svg: '<path d="M8 24l16-8v8H8z"/>' }
];

export const KEY_TO_DRUM = {
    'KeyZ': 'openHiHat',
    'KeyA': 'closedHiHat',
    'KeyX': 'hiHatPedal',
    'KeyC': 'snare',
    'KeyV': 'kick',
    'KeyB': 'floorTom',
    'KeyS': 'crash',
    'KeyD': 'tom1',
    'KeyF': 'tom2',
    'KeyG': 'ride'
};

export const BOSS_STAGES = [
    {
        stage: 1,
        name: "👺 STAGE 1: METRONOME GOBLIN",
        pattern: "1. Standard Money Rock Beat",
        bpm: 90,
        maxHp: 300,
        reward: 30
    },
    {
        stage: 2,
        name: "🤖 STAGE 2: SYNCOPATION CYBORG",
        pattern: "3. Offbeat Kick Groove",
        bpm: 110,
        maxHp: 500,
        reward: 50
    },
    {
        stage: 3,
        name: "🐉 STAGE 3: DOUBLE-KICK DRAGON",
        pattern: "12. Double-Kick Bounce Beat",
        bpm: 130,
        maxHp: 750,
        reward: 80
    },
    {
        stage: 4,
        name: "👑 STAGE 4: ODD-TIME OVERLORD",
        pattern: "18. 6/8 Heavy Metal March",
        bpm: 140,
        maxHp: 1000,
        reward: 120
    }
];

export const RANK_TIERS = [
    { minTokens: 0, title: "🥁 Leve - Air Drummer" },
    { minTokens: 30, title: "🎸 Garage Beginner" },
    { minTokens: 100, title: "🎧 Pocket Pro" },
    { minTokens: 250, title: "🏟️ Stadium Headliner" },
    { minTokens: 500, title: "⚡ Drum God" }
];
