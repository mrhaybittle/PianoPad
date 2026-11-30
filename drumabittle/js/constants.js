export const DRUM_KIT = [
    { id: 'kick', name: 'KICK', color: '#e11d48', lineIndex: 0.5, head: 'note', midi: 36, isPedal: true, svg: '<ellipse cx="12" cy="12" rx="8" ry="5" fill="none"/>' },
    { id: 'floorTom', name: 'TOM 3', color: '#ea580c', lineIndex: 1.0, head: 'note', midi: 43, isPedal: false, svg: '<rect x="6" y="8" width="20" height="16" rx="2" fill="none"/>' },
    { id: 'tom2', name: 'TOM 2', color: '#d97706', lineIndex: 1.5, head: 'note', midi: 47, isPedal: false, svg: '<rect x="8" y="10" width="16" height="12" rx="2" fill="none"/>' },
    { id: 'tom1', name: 'TOM 1', color: '#ca8a04', lineIndex: 2.0, head: 'note', midi: 48, isPedal: false, svg: '<rect x="10" y="12" width="12" height="10" rx="2" fill="none"/>' },
    { id: 'snare', name: 'SNARE', color: '#16a34a', lineIndex: 2.5, head: 'note', midi: 38, isPedal: false, isSnare: true, svg: '<rect x="6" y="12" width="20" height="8" rx="1" fill="none"/><path d="M4 16h24"/>' },
    { id: 'ride', name: 'RIDE', color: '#0284c7', lineIndex: 4.0, head: 'diamond', midi: 51, isPedal: false, svg: '<ellipse cx="16" cy="16" rx="14" ry="4" fill="none"/>' },
    { id: 'crash', name: 'CRASH', color: '#06b6d4', lineIndex: 4.5, head: 'cross', midi: 49, isPedal: false, svg: '<ellipse cx="16" cy="16" rx="14" ry="3" fill="none"/>' },
    { id: 'closedHiHat', name: 'CLOSED HH', color: '#2563eb', lineIndex: 4.5, head: 'cross', midi: 42, isPedal: false, svg: '<ellipse cx="16" cy="12" rx="10" ry="3" fill="none"/><ellipse cx="16" cy="18" rx="10" ry="3" fill="none"/>' },
    { id: 'openHiHat', name: 'OPEN HH', color: '#7c3aed', lineIndex: 4.5, head: 'circleCross', midi: 46, isPedal: false, svg: '<ellipse cx="16" cy="10" rx="10" ry="3" fill="none"/><ellipse cx="16" cy="20" rx="10" ry="3" fill="none"/>' },
    { id: 'hiHatPedal', name: 'OPEN/CLOSE', color: '#db2777', lineIndex: -1.0, head: 'crossStem', midi: 44, isPedal: true, svg: '<path d="M8 24l16-8v8H8z"/>' }
];
