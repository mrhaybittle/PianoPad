// js/games/noteCraft/state.js
import { CHUNK_HEIGHT, NOTE_WARP_CONFIG } from './constants.js';
import campusPreset from './campusPreset.js';

// 500 Classroom-Safe Name Words (250 Prefixes + 250 Suffixes) for Mix-and-Match Sprite Naming
export const SPRITE_NAME_PREFIXES = [
    // Musical & Virtuoso Titles (1–60)
    'Maestro', 'Captain', 'Professor', 'DJ', 'Sir', 'Lady', 'Baron', 'Duke', 'Count', 'Aria',
    'Allegro', 'Adagio', 'Forte', 'Piano', 'Staccato', 'Legato', 'Crescendo', 'Vivace', 'Presto', 'Largo',
    'Andante', 'Sonata', 'Symphony', 'Harmony', 'Rhythm', 'Chord', 'Arpeggio', 'Sharp', 'Flat', 'Natural',
    'Clef', 'Staff', 'Meter', 'Pulse', 'Groove', 'Funky', 'Jazz', 'Bluesy', 'Rockin', 'Classic',
    'Electric', 'Acoustic', 'Synth', 'Pedal', 'Hammer', 'Damper', 'Ivory', 'Ebony', 'Keytar', 'Virtuoso',
    'Prodigy', 'Encore', 'Overture', 'Finale', 'Chorus', 'Verse', 'Bridge', 'Soloist', 'Duet', 'Trio',

    // Australian & Nature Adjectives (61–120)
    'Kookaburra', 'Kangaroo', 'Koala', 'Wombat', 'Platypus', 'Echidna', 'Cockatoo', 'Magpie', 'Galah', 'Lorikeet',
    'Rosella', 'Budgie', 'Lyrebird', 'Cassowary', 'Emu', 'Pelican', 'Penguin', 'Quokka', 'Bilby', 'Bandicoot',
    'Possum', 'Glider', 'Wallaby', 'Dingo', 'Tassie', 'Quoll', 'Numbat', 'Potoroo', 'Bettong', 'Goanna',
    'Gecko', 'Skink', 'Blue-Tongue', 'Frill-Neck', 'Saltie', 'Freshie', 'Dolphin', 'Stingray', 'Dugong', 'Albatross',
    'Wedge-Tail', 'Sea-Eagle', 'Kestrel', 'Bowerbird', 'Bellbird', 'Whipbird', 'Kingfisher', 'Jabiru', 'Brolga', 'Ibis',
    'Boobook', 'Cicada', 'Eucalyptus', 'Wattle', 'Banksia', 'Waratah', 'Bottlebrush', 'Gumtree', 'Billabong', 'Outback',

    // School, House & Heroic Titles (121–185)
    'Crown', 'Ignatius', 'Keira', 'McMahon', 'Rice', 'Waterford', 'Prefect', 'Scholar', 'Student', 'Freshman',
    'Sophomore', 'Junior', 'Senior', 'Graduate', 'Librarian', 'Lab-Coat', 'Chemist', 'Physicist', 'Biologist', 'Astronomer',
    'Geographer', 'Historian', 'Coder', 'Builder', 'Architect', 'Engineer', 'Designer', 'Artist', 'Sculptor', 'Painter',
    'Actor', 'Director', 'Stagehand', 'Tech-Crew', 'Sound-Guy', 'Lighting', 'Coach', 'Referee', 'Umpire', 'Striker',
    'Keeper', 'Halfback', 'Winger', 'Bowler', 'Batter', 'Sprinter', 'Jumper', 'Swimmer', 'Surfer', 'Skater',
    'Cyclist', 'Rower', 'Hoops', 'Dunker', 'Ace', 'Champion', 'Medalist', 'Trophy', 'Pennant', 'Banner',
    'Mascot', 'Canteen', 'Baker', 'Chef', 'Barista',

    // Mythical, Sci-Fi & Fun Mascot Modifiers (186–250)
    'Ember', 'Frost', 'Storm', 'Golden', 'Shadow', 'Crystal', 'Stone', 'Iron', 'Moss', 'Cloud',
    'Starlight', 'Thunder', 'Ocean', 'Coral', 'Sky', 'Solar', 'Lunar', 'Astral', 'Cosmic', 'Nebula',
    'Astro', 'Rocket', 'Orbit', 'Comet', 'Meteor', 'Galaxy', 'Pulsar', 'Quasar', 'Supernova', 'Gravity',
    'Laser', 'Plasma', 'Photon', 'Quantum', 'Cyber', 'Robo', 'Mecha', 'Byte', 'Pixel', 'Voxel',
    'Circuit', 'Gadget', 'Gizmo', 'Dynamo', 'Turbo', 'Nitro', 'Sparky', 'Volt', 'Amp', 'Watt',
    'Merlin', 'Paladin', 'Squire', 'Archer', 'Wizard', 'Sorcerer', 'Alchemist', 'Bard', 'Minstrel', 'Explorer',
    'Voyager', 'Navigator', 'Pioneer', 'Trailblazer', 'Pathfinder'
];

export const SPRITE_NAME_SUFFIXES = [
    // Classic & Friendly Character Names (1–85)
    'Max', 'Octave', 'Riff', 'Treble', 'Bassline', 'Melody', 'Beat', 'Tempo', 'Cadence', 'Spark',
    'Ace', 'Andy', 'Finn', 'Pete', 'Sam', 'Leo', 'Cole', 'Dan', 'Vince', 'Parker',
    'Liam', 'Alex', 'Syd', 'Seth', 'Hank', 'Riley', 'Charlie', 'Artie', 'Sean', 'Freddie',
    'Nate', 'Caleb', 'Stanley', 'Miles', 'Toby', 'Gavin', 'Felix', 'Jasper', 'Ben', 'Rory',
    'Cooper', 'Eli', 'Archie', 'Simon', 'Patty', 'Harry', 'Dean', 'Ivan', 'Evan', 'Kyle',
    'Vic', 'Paul', 'Eddie', 'Owen', 'Flynn', 'Chris', 'Victor', 'Brody', 'Henry', 'Sid',
    'Drew', 'Troy', 'Quinn', 'Quincy', 'Oscar', 'Billy', 'Percy', 'Scott', 'Marty', 'Timmy',
    'Pip', 'Tommy', 'Theo', 'Rex', 'Ezra', 'Ross', 'Dylan', 'Cam', 'Trent', 'Vern',
    'Gus', 'Trevor', 'Frank', 'Cody', 'Dave', 'Dex', 'Phil', 'Alfie', 'Bobby', 'Will',

    // Wildlife & Creature Nouns (86–170)
    'Dom', 'Zack', 'Sonny', 'Hugo', 'Seb', 'Jude', 'Kev', 'Kip', 'Kenny', 'Wally',
    'Perry', 'Louie', 'Ruby', 'Buddy', 'Lenny', 'Carl', 'Ernie', 'Quinny', 'Benji', 'Paddy',
    'Walt', 'Dusty', 'Taz', 'Reggie', 'Ned', 'Barnaby', 'Pat', 'Gordy', 'Greg', 'Sammy',
    'Baz', 'Chomp', 'Fred', 'Tim', 'Dash', 'Stan', 'Nemo', 'Barry', 'Dougie', 'Albie',
    'Wes', 'Kurt', 'Beau', 'Benny', 'Woody', 'Ken', 'Jack', 'Bruce', 'Bob', 'Frankie',
    'Bertie', 'Rick', 'Jake', 'Ollie', 'Bart', 'Stu', 'Bo', 'Don', 'Mick', 'Spike',
    'Uri', 'Kai', 'Kit', 'Ike', 'Koby', 'Ed', 'Cory', 'Noah', 'Luke', 'Blake',
    'Chuck', 'Cal', 'Dragon', 'Wyvern', 'Griffin', 'Phoenix', 'Pegasus', 'Unicorn', 'Golem', 'Titan',
    'Treant', 'Sprite', 'Pixie', 'Yeti', 'Kraken', 'Leviathan', 'Serpent', 'Sphinx', 'Wolf', 'Owl',

    // Animal Breeds & Fun Food Mascots (171–250)
    'Fox', 'Lynx', 'Mike', 'Chase', 'Mason', 'Tom', 'Beagle', 'Corgi', 'Cavoodle', 'Labrador',
    'Golden', 'Rottweiler', 'Bulldog', 'Dalmatian', 'Pug', 'Terrier', 'Willy', 'Mittens', 'Garfield', 'Panther',
    'Tiger', 'Lionheart', 'Cheetah', 'Leopard', 'Panda', 'Grizzly', 'Polar-Bear', 'Pablo', 'Otter', 'Beaver',
    'Squirrel', 'Chipmunk', 'Hedgehog', 'Hamster', 'Guinea-Pig', 'Rabbit', 'Bunny', 'Ferret', 'Raccoon', 'Badger',
    'Moose', 'Rudy', 'Alpaca', 'Llama', 'Camel', 'Zebra', 'Giraffe', 'Hippo', 'Rhino', 'Elephant',
    'George', 'Chimp', 'Orangutan', 'Lemur', 'Sloth', 'Armadillo', 'Chameleon', 'Iguana', 'Tortoise', 'Froggy',
    'Tadpole', 'Axolotl', 'Octopus', 'Squidward', 'Crabby', 'Lobster', 'Seahorse', 'Starfish', 'Jellyfish', 'Narwhal',
    'Walrus', 'Puffin', 'Flamingo', 'Toucan', 'Parrot', 'Einstein', 'Falcon', 'Hawk', 'Robin', 'Sparrow',
    'Woodpecker', 'Waffle', 'Pancake', 'Muffin', 'Cookie', 'Biscuit', 'Brownie', 'Cupcake', 'Donut', 'Pretzel',
    'Popcorn', 'Nacho', 'Taco', 'Burrito', 'Pizza', 'Noodle', 'Dumpling', 'Sushi', 'Mango', 'Banana',
    'Pineapple', 'Coconut', 'Vegemite', 'Tim-Tam', 'Lamington', 'Pavlova'
];

export const SAFE_SPRITE_NAMES_500 = [
    ...SPRITE_NAME_PREFIXES,
    ...SPRITE_NAME_SUFFIXES
];

export function buildCombinedSpriteName(prefixIdx = 0, suffixIdx = 0) {
    const p = SPRITE_NAME_PREFIXES[Math.abs(Number(prefixIdx) || 0) % SPRITE_NAME_PREFIXES.length];
    const s = SPRITE_NAME_SUFFIXES[Math.abs(Number(suffixIdx) || 0) % SPRITE_NAME_SUFFIXES.length];
    return `${p} ${s}`;
}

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

    // Custom Character & Animal Sprite Builder State
    spriteBuilderOpen: false,
    spriteBuilderDraft: {
        archetype: 'biped',       // 'biped' | 'quadruped' | 'hopper' | 'flyer'
        headStyle: 'human',       // 'human' | 'dog' | 'fox' | 'kangaroo' | 'bird' | 'dragon' | 'robot'
        accessory: 'baton',       // 'none' | 'baton' | 'guitar' | 'crown' | 'wizard_hat' | 'jetpack'
        primaryColor: '#2563eb',
        secondaryColor: '#facc15',
        eyeColor: '#0f172a',
        prefixIndex: 0,
        suffixIndex: 0,
        facePixels: Array(64).fill(null) // 8x8 symmetrical face/emblem pixel grid
    },

    // HUD Button Hitboxes
    quitButtonRect: null,
    worldsButtonRect: null,
    buildingsButtonRect: null,
    spriteBuilderButtonRect: null,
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
    customSprites: {}, // { [spriteId]: { id, name, archetype, headStyle, accessory, primaryColor, secondaryColor, eyeColor, facePixels, x, y, z, homeX, homeZ, yaw, walkPhase, ownerId, ownerName } }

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
