// js/games/noteCraft/network.js
import { GRENADE_CONFIG } from './constants.js';
import { ncState } from './state.js';
import { showNoteCraftToast } from './hud.js';

let roomUnsubscribe = null;
let lastPosSyncAt = 0;
let lastProcessedGrenadeHitId = null;

function getWorldBasePath(worldId) {
    return `pianopad_tournaments/notecraft_worlds_${worldId || 'school_campus_main'}`;
}

function getBackupBasePath(worldId) {
    return `pianopad_tournaments/notecraft_backups_${worldId || 'school_campus_main'}`;
}

function getUserWorldsPath(userId) {
    const safeId = String(userId || 'default').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    return `pianopad_tournaments/notecraft_user_worlds/${safeId}`;
}

function getLocalStorageIndexKey(userId) {
    const safeId = String(userId || 'default').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    return `notecraft_saved_worlds_index_${safeId}`;
}

function getLocalStorageWorldKey(worldId) {
    return `notecraft_world_data_${worldId || 'school_campus_main'}`;
}

function saveWorldLocally(worldId, meta, blocks, owners, locks, noteWarps, customSprites) {
    try {
        localStorage.setItem(
            getLocalStorageWorldKey(worldId),
            JSON.stringify({ meta, blocks, owners, locks, noteWarps, customSprites, savedAt: Date.now() })
        );
    } catch (e) {
        console.warn('Local world cache full:', e);
    }
}

function loadWorldLocally(worldId) {
    try {
        const raw = localStorage.getItem(getLocalStorageWorldKey(worldId));
        return raw ? JSON.parse(raw) : null;
    } catch (_) {
        return null;
    }
}

function upsertLocalWorldIndex(userId, entry) {
    try {
        const key = getLocalStorageIndexKey(userId);
        const existing = JSON.parse(localStorage.getItem(key) || '{}');
        existing[entry.id] = entry;
        localStorage.setItem(key, JSON.stringify(existing));
    } catch (_) {}
}

function getLocalWorldIndex(userId) {
    try {
        return JSON.parse(localStorage.getItem(getLocalStorageIndexKey(userId)) || '{}');
    } catch (_) {
        return {};
    }
}

export function isCustomWorld(worldId = ncState.worldId) {
    return String(worldId || '').startsWith('custom_');
}

function mergeCustomSpritesFromRemote(remoteMap) {
    if (!ncState.customSprites || typeof ncState.customSprites !== 'object') {
        ncState.customSprites = {};
    }
    const incoming = (remoteMap && typeof remoteMap === 'object') ? remoteMap : {};

    // Remove deleted sprites
    for (const existingId of Object.keys(ncState.customSprites)) {
        if (!Object.prototype.hasOwnProperty.call(incoming, existingId)) {
            delete ncState.customSprites[existingId];
        }
    }

    // Add new sprites while preserving smooth local roaming coordinates for already-active sprites
    for (const [sid, data] of Object.entries(incoming)) {
        if (!data || typeof data !== 'object') continue;
        const curr = ncState.customSprites[sid];
        if (!curr) {
            ncState.customSprites[sid] = {
                ...data,
                x: Number(data.homeX ?? data.x ?? 12),
                y: Number(data.y ?? 2),
                z: Number(data.homeZ ?? data.z ?? 2),
                targetX: Number(data.homeX ?? data.x ?? 12) + 3,
                targetZ: Number(data.homeZ ?? data.z ?? 2) + 3,
                yaw: Number(data.yaw || 0),
                walkPhase: Number(data.walkPhase || 0),
                pauseTimer: 0
            };
        } else {
            // Update static appearance fields without snapping roaming position
            curr.name = data.name || curr.name;
            curr.archetype = data.archetype || curr.archetype;
            curr.headStyle = data.headStyle || curr.headStyle;
            curr.accessory = data.accessory || curr.accessory;
            curr.primaryColor = data.primaryColor || curr.primaryColor;
            curr.secondaryColor = data.secondaryColor || curr.secondaryColor;
            curr.eyeColor = data.eyeColor || curr.eyeColor;
            curr.facePixels = Array.isArray(data.facePixels) ? data.facePixels : curr.facePixels;
        }
    }
}

export async function connectNoteCraftNetwork(worldId, localPlayerInfo) {
    disconnectNoteCraftNetwork();
    ncState.worldId = worldId || 'school_campus_main';

    const localCached = loadWorldLocally(ncState.worldId);
    if (localCached && isCustomWorld(ncState.worldId)) {
        ncState.worldMeta = localCached.meta || {
            id: ncState.worldId,
            name: ncState.worldId,
            ownerId: localPlayerInfo.id,
            ownerName: localPlayerInfo.name,
            members: {}
        };
        ncState.world.deltas = localCached.blocks || {};
        ncState.world.owners = localCached.owners || {};
        ncState.world.locks = localCached.locks || {};
        ncState.world.noteWarps = localCached.noteWarps || {};
        mergeCustomSpritesFromRemote(localCached.customSprites || {});
        ncState.world.dirty = true;
    } else {
        ncState.worldMeta = {
            id: ncState.worldId,
            name: ncState.worldId === 'school_campus_main' ? 'Edmund Rice College Campus' : 'Custom World',
            ownerId: null,
            ownerName: null,
            members: {}
        };
        ncState.customSprites = {};
    }

    if (!window.firebaseDb || !window.firebaseRef) return;

    try {
        const { onValue, set, update } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const basePath = getWorldBasePath(ncState.worldId);

        // 1. World metadata
        const metaRef = window.firebaseRef(window.firebaseDb, `${basePath}/meta`);
        const unsubMeta = onValue(metaRef, (snapshot) => {
            if (!ncState.active) return;
            const val = snapshot.val();
            if (val && typeof val === 'object') {
                ncState.worldMeta = {
                    id: ncState.worldId,
                    name: val.name || (ncState.worldId === 'school_campus_main' ? 'Edmund Rice College Campus' : ncState.worldId),
                    ownerId: val.ownerId || null,
                    ownerName: val.ownerName || null,
                    members: val.members && typeof val.members === 'object' ? val.members : {}
                };
            }
        });

        // 2. Persistent world blocks
        const blocksRef = window.firebaseRef(window.firebaseDb, `${basePath}/blocks`);
        const unsubBlocks = onValue(blocksRef, (snapshot) => {
            if (!ncState.active) return;
            const data = snapshot.val();
            if (data !== null) {
                ncState.world.deltas = data;
                ncState.world.dirty = true;
                if (isCustomWorld(ncState.worldId)) {
                    saveWorldLocally(ncState.worldId, ncState.worldMeta, ncState.world.deltas, ncState.world.owners, ncState.world.locks, ncState.world.noteWarps, ncState.customSprites);
                }
            }
        });

        // 3. Per-block creator ownership
        const ownersRef = window.firebaseRef(window.firebaseDb, `${basePath}/owners`);
        const unsubOwners = onValue(ownersRef, (snapshot) => {
            if (!ncState.active) return;
            const data = snapshot.val();
            if (data !== null) {
                ncState.world.owners = data;
            }
        });

        // 4. Creation locks
        const locksRef = window.firebaseRef(window.firebaseDb, `${basePath}/locks`);
        const unsubLocks = onValue(locksRef, (snapshot) => {
            if (!ncState.active) return;
            const data = snapshot.val();
            if (data !== null) {
                ncState.world.locks = data;
                ncState.world.dirty = true;
            }
        });

        // 5. Tuned Note Warp Blocks
        const noteWarpsRef = window.firebaseRef(window.firebaseDb, `${basePath}/noteWarps`);
        const unsubNoteWarps = onValue(noteWarpsRef, (snapshot) => {
            if (!ncState.active) return;
            const data = snapshot.val();
            ncState.world.noteWarps = (data && typeof data === 'object') ? data : {};
            ncState.world.dirty = true;
        });

        // 6. Custom Student-Built Roaming Characters & Animals
        const customSpritesRef = window.firebaseRef(window.firebaseDb, `${basePath}/customSprites`);
        const unsubCustomSprites = onValue(customSpritesRef, (snapshot) => {
            if (!ncState.active) return;
            const data = snapshot.val();
            mergeCustomSpritesFromRemote(data || {});
            if (isCustomWorld(ncState.worldId)) {
                saveWorldLocally(ncState.worldId, ncState.worldMeta, ncState.world.deltas, ncState.world.owners, ncState.world.locks, ncState.world.noteWarps, ncState.customSprites);
            }
        });

        // 7. Register local builder presence
        const myPlayerRef = window.firebaseRef(window.firebaseDb, `${basePath}/players/${localPlayerInfo.id}`);
        await set(myPlayerRef, {
            id: localPlayerInfo.id,
            name: localPlayerInfo.name,
            avatar: localPlayerInfo.avatar,
            x: Number(ncState.localPlayer.x.toFixed(2)),
            y: Number(ncState.localPlayer.y.toFixed(2)),
            z: Number(ncState.localPlayer.z.toFixed(2)),
            yaw: Number(ncState.localPlayer.yaw.toFixed(3)),
            incomingGrenadeHit: null,
            updatedAt: Date.now()
        });
        if (window.firebaseOnDisconnect) {
            window.firebaseOnDisconnect(myPlayerRef).remove();
        }

        // 8. Listen for incoming grenade screen-shake hits on local player
        const myGrenadeHitRef = window.firebaseRef(window.firebaseDb, `${basePath}/players/${localPlayerInfo.id}/incomingGrenadeHit`);
        const unsubGrenadeHit = onValue(myGrenadeHitRef, (snapshot) => {
            if (!ncState.active) return;
            const hit = snapshot.val();
            if (!hit || !hit.id || hit.id === lastProcessedGrenadeHitId) return;
            lastProcessedGrenadeHitId = hit.id;

            const ageMs = Date.now() - (hit.timestamp || Date.now());
            if (ageMs > 5000) return;

            const lp = ncState.localPlayer;
            lp.shakeUntil = performance.now() + GRENADE_CONFIG.SHAKE_DURATION_MS;
            lp.shakeIntensity = Number(hit.intensity || 1.0);
            lp.shakeFromName = hit.fromName || 'A classmate';
            showNoteCraftToast(`💥 HIT BY ${lp.shakeFromName.toUpperCase()}'S SHAKE GRENADE!`, '#ef4444', 2800);
        });

        // 9. Listen to classmate/teammate avatars
        const playersRef = window.firebaseRef(window.firebaseDb, `${basePath}/players`);
        const unsubPlayers = onValue(playersRef, (snapshot) => {
            if (!ncState.active) return;
            const allPlayers = snapshot.val() || {};
            const now = Date.now();
            const filtered = {};
            for (const [pid, pObj] of Object.entries(allPlayers)) {
                if (pid === localPlayerInfo.id || !pObj) continue;
                if (pObj.updatedAt && (now - pObj.updatedAt) > 25000) continue;
                filtered[pid] = pObj;
            }
            ncState.remotePlayers = filtered;
        });

        // 10. Periodic position broadcast (8 Hz)
        ncState.syncIntervalId = setInterval(() => {
            if (!ncState.active || !window.firebaseDb) return;
            const now = performance.now();
            if (now - lastPosSyncAt < 110) return;
            lastPosSyncAt = now;

            const lp = ncState.localPlayer;
            update(myPlayerRef, {
                x: Number(lp.x.toFixed(2)),
                y: Number(lp.y.toFixed(2)),
                z: Number(lp.z.toFixed(2)),
                yaw: Number(lp.yaw.toFixed(3)),
                updatedAt: Date.now()
            }).catch(() => {});
        }, 125);

        roomUnsubscribe = () => {
            unsubMeta();
            unsubBlocks();
            unsubOwners();
            unsubLocks();
            unsubNoteWarps();
            unsubCustomSprites();
            unsubGrenadeHit();
            unsubPlayers();
            if (window.firebaseDb && window.firebaseRef) {
                set(myPlayerRef, null).catch(() => {});
            }
        };
    } catch (err) {
        console.warn('NoteCraft Firebase sync error:', err);
    }
}

export async function syncCustomSpriteSpawn(spriteObj) {
    if (!spriteObj || !spriteObj.id) return;
    if (!ncState.customSprites) ncState.customSprites = {};
    ncState.customSprites[spriteObj.id] = spriteObj;

    if (isCustomWorld()) {
        saveWorldLocally(ncState.worldId, ncState.worldMeta, ncState.world.deltas, ncState.world.owners, ncState.world.locks, ncState.world.noteWarps, ncState.customSprites);
    }

    if (!window.firebaseDb || !window.firebaseRef) return;
    try {
        const { set } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const basePath = getWorldBasePath(ncState.worldId);
        // Save clean recipe payload without transient animation timers
        const cleanPayload = {
            id: spriteObj.id,
            name: spriteObj.name,
            archetype: spriteObj.archetype,
            headStyle: spriteObj.headStyle,
            accessory: spriteObj.accessory,
            primaryColor: spriteObj.primaryColor,
            secondaryColor: spriteObj.secondaryColor,
            eyeColor: spriteObj.eyeColor,
            facePixels: Array.isArray(spriteObj.facePixels) ? spriteObj.facePixels : [],
            homeX: Number(spriteObj.homeX.toFixed(2)),
            homeZ: Number(spriteObj.homeZ.toFixed(2)),
            y: Number(spriteObj.y.toFixed(2)),
            ownerId: spriteObj.ownerId,
            ownerName: spriteObj.ownerName,
            createdAt: Date.now()
        };
        await set(window.firebaseRef(window.firebaseDb, `${basePath}/customSprites/${spriteObj.id}`), cleanPayload);
    } catch (err) {
        console.warn('Custom sprite sync error:', err);
    }
}

export async function removeCustomSprite(spriteId) {
    if (!spriteId) return;
    if (ncState.customSprites) delete ncState.customSprites[spriteId];

    if (isCustomWorld()) {
        saveWorldLocally(ncState.worldId, ncState.worldMeta, ncState.world.deltas, ncState.world.owners, ncState.world.locks, ncState.world.noteWarps, ncState.customSprites);
    }

    if (!window.firebaseDb || !window.firebaseRef) return;
    try {
        const { set } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const basePath = getWorldBasePath(ncState.worldId);
        await set(window.firebaseRef(window.firebaseDb, `${basePath}/customSprites/${spriteId}`), null);
    } catch (err) {
        console.warn('Custom sprite remove error:', err);
    }
}

export async function sendGrenadeShakeHit(targetPlayerId, intensity = 1.0) {
    if (!targetPlayerId || !window.firebaseDb || !window.firebaseRef) return;
    try {
        const { update } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const basePath = getWorldBasePath(ncState.worldId);
        const lp = ncState.localPlayer;
        await update(window.firebaseRef(window.firebaseDb, `${basePath}/players/${targetPlayerId}`), {
            incomingGrenadeHit: {
                id: `gren_${lp.id}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                fromId: lp.id,
                fromName: lp.name || 'Builder',
                intensity: Number(intensity.toFixed(2)),
                timestamp: Date.now()
            }
        });
    } catch (err) {
        console.warn('Grenade hit sync error:', err);
    }
}

export async function duplicateCurrentWorldWithName(worldName, localPlayerInfo) {
    const cleanName = String(worldName || '').trim().slice(0, 36) || `${localPlayerInfo?.name || 'Builder'}'s World`;
    const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 18) || 'world';
    const rand = Math.random().toString(36).slice(2, 7);
    const newWorldId = `custom_${slug}_${rand}`;

    const clonedBlocks = { ...(ncState.world.deltas || {}) };
    const clonedOwners = { ...(ncState.world.owners || {}) };
    const clonedLocks = { ...(ncState.world.locks || {}) };
    const clonedNoteWarps = { ...(ncState.world.noteWarps || {}) };
    const clonedSprites = { ...(ncState.customSprites || {}) };

    const meta = {
        id: newWorldId,
        name: cleanName,
        ownerId: localPlayerInfo.id,
        ownerName: localPlayerInfo.name || 'Builder',
        createdAt: Date.now(),
        members: {
            [localPlayerInfo.id]: {
                id: localPlayerInfo.id,
                name: localPlayerInfo.name || 'Builder',
                role: 'owner',
                joinedAt: Date.now()
            }
        }
    };

    const indexEntry = {
        id: newWorldId,
        name: cleanName,
        ownerId: localPlayerInfo.id,
        ownerName: localPlayerInfo.name || 'Builder',
        role: 'owner',
        updatedAt: Date.now()
    };

    saveWorldLocally(newWorldId, meta, clonedBlocks, clonedOwners, clonedLocks, clonedNoteWarps, clonedSprites);
    upsertLocalWorldIndex(localPlayerInfo.id, indexEntry);

    let firebaseSaved = false;
    if (window.firebaseDb && window.firebaseRef) {
        try {
            const { set } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
            const basePath = getWorldBasePath(newWorldId);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/meta`), meta);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/blocks`), clonedBlocks);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/owners`), clonedOwners);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/locks`), clonedLocks);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/noteWarps`), clonedNoteWarps);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/customSprites`), clonedSprites);

            await set(window.firebaseRef(window.firebaseDb, `${getUserWorldsPath(localPlayerInfo.id)}/${newWorldId}`), indexEntry);
            if (localPlayerInfo.name) {
                await set(window.firebaseRef(window.firebaseDb, `${getUserWorldsPath(`name_${localPlayerInfo.name}`)}/${newWorldId}`), indexEntry);
            }
            firebaseSaved = true;
        } catch (err) {
            console.error('Firebase world duplicate write failed:', err);
            showNoteCraftToast(`⚠️ Saved locally only (Firebase error: ${err.code || err.message})`, '#facc15', 4000);
        }
    }

    ncState.world.deltas = clonedBlocks;
    ncState.world.owners = clonedOwners;
    ncState.world.locks = clonedLocks;
    ncState.world.noteWarps = clonedNoteWarps;
    ncState.customSprites = clonedSprites;
    ncState.world.undoStack = [];
    ncState.world.dirty = true;

    await connectNoteCraftNetwork(newWorldId, localPlayerInfo);
    ncState.worldMeta = meta;

    return {
        ok: true,
        worldId: newWorldId,
        name: cleanName,
        blockCount: Object.keys(clonedBlocks).length,
        firebaseSaved
    };
}

export async function renameCurrentWorld(newName, localPlayerInfo) {
    const cleanName = String(newName || '').trim().slice(0, 36);
    if (!cleanName) return { error: 'EMPTY_NAME' };
    if (ncState.worldId === 'school_campus_main') return { error: 'CANNOT_RENAME_MAIN' };

    if (ncState.worldMeta) ncState.worldMeta.name = cleanName;
    saveWorldLocally(ncState.worldId, ncState.worldMeta, ncState.world.deltas, ncState.world.owners, ncState.world.locks, ncState.world.noteWarps, ncState.customSprites);

    if (localPlayerInfo?.id) {
        upsertLocalWorldIndex(localPlayerInfo.id, {
            id: ncState.worldId,
            name: cleanName,
            ownerId: ncState.worldMeta?.ownerId || localPlayerInfo.id,
            ownerName: ncState.worldMeta?.ownerName || localPlayerInfo.name || 'Builder',
            role: 'owner',
            updatedAt: Date.now()
        });
    }

    if (window.firebaseDb && window.firebaseRef) {
        try {
            const { update } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
            const basePath = getWorldBasePath(ncState.worldId);
            await update(window.firebaseRef(window.firebaseDb, `${basePath}/meta`), { name: cleanName });

            if (localPlayerInfo?.id) {
                await update(window.firebaseRef(window.firebaseDb, `${getUserWorldsPath(localPlayerInfo.id)}/${ncState.worldId}`), {
                    name: cleanName,
                    updatedAt: Date.now()
                }).catch(() => {});
            }
            if (localPlayerInfo?.name) {
                await update(window.firebaseRef(window.firebaseDb, `${getUserWorldsPath(`name_${localPlayerInfo.name}`)}/${ncState.worldId}`), {
                    name: cleanName,
                    updatedAt: Date.now()
                }).catch(() => {});
            }
        } catch (err) {
            console.warn('Rename sync error:', err);
        }
    }
    return { ok: true, name: cleanName };
}

export async function inviteTeammateToWorld(targetNameOrId, localPlayerInfo) {
    const rawTarget = String(targetNameOrId || '').trim();
    if (!rawTarget) return { error: 'EMPTY_TARGET' };
    if (ncState.worldId === 'school_campus_main') return { error: 'MAIN_WORLD_PUBLIC' };

    const meta = ncState.worldMeta || {};
    if (meta.ownerId && meta.ownerId !== localPlayerInfo.id) {
        return { error: 'NOT_WORLD_OWNER' };
    }

    const memberKey = rawTarget.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const memberObj = {
        id: memberKey,
        name: rawTarget,
        role: 'teammate',
        invitedBy: localPlayerInfo.name || 'Owner',
        joinedAt: Date.now()
    };

    if (!ncState.worldMeta.members) ncState.worldMeta.members = {};
    ncState.worldMeta.members[memberKey] = memberObj;
    saveWorldLocally(ncState.worldId, ncState.worldMeta, ncState.world.deltas, ncState.world.owners, ncState.world.locks, ncState.world.noteWarps, ncState.customSprites);

    if (window.firebaseDb && window.firebaseRef) {
        try {
            const { set } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
            const basePath = getWorldBasePath(ncState.worldId);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/meta/members/${memberKey}`), memberObj);

            const inviteRecord = {
                id: ncState.worldId,
                name: meta.name || ncState.worldId,
                ownerId: meta.ownerId || localPlayerInfo.id,
                ownerName: meta.ownerName || localPlayerInfo.name || 'Builder',
                role: 'teammate',
                invitedBy: localPlayerInfo.name || 'Builder',
                updatedAt: Date.now()
            };
            await set(window.firebaseRef(window.firebaseDb, `${getUserWorldsPath(memberKey)}/${ncState.worldId}`), inviteRecord);
            await set(window.firebaseRef(window.firebaseDb, `${getUserWorldsPath(`name_${rawTarget}`)}/${ncState.worldId}`), inviteRecord);
        } catch (err) {
            console.warn('Invite sync error:', err);
        }
    }

    return { ok: true, member: memberObj, worldCode: ncState.worldId };
}

export async function joinWorldByCode(worldCodeInput, localPlayerInfo) {
    const code = String(worldCodeInput || '').trim();
    if (!code) return { error: 'EMPTY_CODE' };

    if (!window.firebaseDb || !window.firebaseRef) {
        return { error: 'OFFLINE' };
    }

    try {
        const { get, set } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const metaSnap = await get(window.firebaseRef(window.firebaseDb, `${getWorldBasePath(code)}/meta`));
        const meta = metaSnap.val();
        if (!meta && code !== 'school_campus_main') {
            return { error: 'WORLD_NOT_FOUND' };
        }

        if (code !== 'school_campus_main') {
            const memberObj = {
                id: localPlayerInfo.id,
                name: localPlayerInfo.name || 'Builder',
                role: 'teammate',
                joinedAt: Date.now()
            };
            await set(window.firebaseRef(window.firebaseDb, `${getWorldBasePath(code)}/meta/members/${localPlayerInfo.id}`), memberObj);

            const indexEntry = {
                id: code,
                name: meta.name || code,
                ownerId: meta.ownerId || '',
                ownerName: meta.ownerName || 'Builder',
                role: 'teammate',
                updatedAt: Date.now()
            };
            upsertLocalWorldIndex(localPlayerInfo.id, indexEntry);
            await set(window.firebaseRef(window.firebaseDb, `${getUserWorldsPath(localPlayerInfo.id)}/${code}`), indexEntry);
            if (localPlayerInfo.name) {
                await set(window.firebaseRef(window.firebaseDb, `${getUserWorldsPath(`name_${localPlayerInfo.name}`)}/${code}`), indexEntry);
            }
        }

        await connectNoteCraftNetwork(code, localPlayerInfo);
        return { ok: true, worldId: code, name: meta?.name || 'Edmund Rice College Campus' };
    } catch (err) {
        console.warn('Join world error:', err);
        return { error: 'JOIN_FAILED' };
    }
}

export async function fetchAccessibleWorlds(localPlayerInfo) {
    const results = new Map();
    results.set('school_campus_main', {
        id: 'school_campus_main',
        name: 'Edmund Rice College Campus',
        ownerName: 'Class Shared',
        role: 'public'
    });

    const localMap = getLocalWorldIndex(localPlayerInfo.id);
    for (const [wid, info] of Object.entries(localMap)) {
        if (info && typeof info === 'object') {
            results.set(wid, info);
        }
    }

    if (window.firebaseDb && window.firebaseRef) {
        try {
            const { get } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
            const paths = [getUserWorldsPath(localPlayerInfo.id)];
            if (localPlayerInfo.name) {
                paths.push(getUserWorldsPath(`name_${localPlayerInfo.name}`));
            }

            for (const p of paths) {
                const snap = await get(window.firebaseRef(window.firebaseDb, p));
                const val = snap.val() || {};
                for (const [wid, info] of Object.entries(val)) {
                    if (info && typeof info === 'object') {
                        const entry = {
                            id: wid,
                            name: info.name || wid,
                            ownerName: info.ownerName || 'Builder',
                            role: info.role || 'teammate'
                        };
                        results.set(wid, entry);
                        upsertLocalWorldIndex(localPlayerInfo.id, entry);
                    }
                }
            }
        } catch (err) {
            console.warn('Could not load Firebase worlds list:', err);
        }
    }

    return Array.from(results.values());
}

export async function clearRemoteBuilders() {
    ncState.remotePlayers = {};
    if (!window.firebaseDb || !window.firebaseRef) return;
    try {
        const { set } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const basePath = getWorldBasePath(ncState.worldId);
        const playersRef = window.firebaseRef(window.firebaseDb, `${basePath}/players`);
        const lp = ncState.localPlayer;
        await set(playersRef, {
            [lp.id]: {
                id: lp.id,
                name: lp.name,
                avatar: lp.avatar,
                x: Number(lp.x.toFixed(2)),
                y: Number(lp.y.toFixed(2)),
                z: Number(lp.z.toFixed(2)),
                yaw: Number(lp.yaw.toFixed(3)),
                updatedAt: Date.now()
            }
        });
    } catch (err) {
        console.warn('Could not purge remote builders:', err);
    }
}

export async function syncBlockChange(change) {
    if (!change) return;

    if (isCustomWorld()) {
        saveWorldLocally(ncState.worldId, ncState.worldMeta, ncState.world.deltas, ncState.world.owners, ncState.world.locks, ncState.world.noteWarps, ncState.customSprites);
    }

    if (!window.firebaseDb || !window.firebaseRef) return;
    try {
        const { update } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const basePath = getWorldBasePath(ncState.worldId);
        await update(window.firebaseRef(window.firebaseDb, `${basePath}/blocks`), {
            [change.key]: change.blockId
        });
        await update(window.firebaseRef(window.firebaseDb, `${basePath}/owners`), {
            [change.key]: change.ownerData || null
        });
        if (Object.prototype.hasOwnProperty.call(change, 'noteWarpData')) {
            await update(window.firebaseRef(window.firebaseDb, `${basePath}/noteWarps`), {
                [change.key]: change.noteWarpData || null
            });
        }
    } catch (err) {
        console.warn('Block sync error:', err);
    }
}

export async function syncBatchBlockChanges(changes) {
    if (!Array.isArray(changes) || changes.length === 0) return;

    if (isCustomWorld()) {
        saveWorldLocally(ncState.worldId, ncState.worldMeta, ncState.world.deltas, ncState.world.owners, ncState.world.locks, ncState.world.noteWarps, ncState.customSprites);
    }

    if (!window.firebaseDb || !window.firebaseRef) return;
    try {
        const { update } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const basePath = getWorldBasePath(ncState.worldId);
        const blockPayload = {};
        const ownerPayload = {};
        const warpPayload = {};
        let hasWarpUpdates = false;

        for (const c of changes) {
            if (!c) continue;
            blockPayload[c.key] = c.blockId;
            ownerPayload[c.key] = c.ownerData || null;
            if (Object.prototype.hasOwnProperty.call(c, 'noteWarpData')) {
                warpPayload[c.key] = c.noteWarpData || null;
                hasWarpUpdates = true;
            }
        }

        await update(window.firebaseRef(window.firebaseDb, `${basePath}/blocks`), blockPayload);
        await update(window.firebaseRef(window.firebaseDb, `${basePath}/owners`), ownerPayload);
        if (hasWarpUpdates) {
            await update(window.firebaseRef(window.firebaseDb, `${basePath}/noteWarps`), warpPayload);
        }
    } catch (err) {
        console.warn('Batch block sync error:', err);
    }
}

export async function syncLockUpdates(updatedLocks) {
    if (!Array.isArray(updatedLocks) || updatedLocks.length === 0) return;

    if (isCustomWorld()) {
        saveWorldLocally(ncState.worldId, ncState.worldMeta, ncState.world.deltas, ncState.world.owners, ncState.world.locks, ncState.world.noteWarps, ncState.customSprites);
    }

    if (!window.firebaseDb || !window.firebaseRef) return;
    try {
        const { update } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const basePath = getWorldBasePath(ncState.worldId);
        const locksRef = window.firebaseRef(window.firebaseDb, `${basePath}/locks`);
        const payload = {};
        for (const item of updatedLocks) {
            payload[item.key] = item.lockData;
        }
        await update(locksRef, payload);
    } catch (err) {
        console.warn('Lock sync error:', err);
    }
}

export async function saveStudentWallet(studentName) {
    if (!studentName || !window.firebaseDb || !window.firebaseRef) return;
    try {
        const { update } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const safeKey = String(studentName).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
        const walletRef = window.firebaseRef(window.firebaseDb, `pianopad_notecraft_wallets/${safeKey}`);
        await update(walletRef, {
            noteCoins: ncState.localPlayer.noteCoins,
            masteredSongs: ncState.localPlayer.masteredSongs,
            unlockedCreatures: ncState.localPlayer.unlockedCreatures || [],
            updatedAt: Date.now()
        });
    } catch (err) {}
}

export function exportWorldSnapshotJson(exportedBy = 'Builder') {
    try {
        const blocksCopy = { ...(ncState.world.deltas || {}) };
        const ownersCopy = { ...(ncState.world.owners || {}) };
        const locksCopy = { ...(ncState.world.locks || {}) };
        const noteWarpsCopy = { ...(ncState.world.noteWarps || {}) };
        const customSpritesCopy = { ...(ncState.customSprites || {}) };
        const blockCount = Object.keys(blocksCopy).length;
        const now = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
        const safeWorld = String(ncState.worldMeta?.name || ncState.worldId || 'school_campus_main').replace(/[^a-z0-9_-]/gi, '_');
        const filename = `notecraft_${safeWorld}_${stamp}.json`;

        const payload = {
            worldId: ncState.worldId || 'school_campus_main',
            worldName: ncState.worldMeta?.name || ncState.worldId || 'school_campus_main',
            exportedAt: now.toISOString(),
            exportedBy: String(exportedBy || 'Builder'),
            blockCount,
            blocks: blocksCopy,
            owners: ownersCopy,
            locks: locksCopy,
            noteWarps: noteWarpsCopy,
            customSprites: customSpritesCopy
        };

        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1000);

        return { ok: true, filename, blockCount };
    } catch (err) {
        console.warn('World export error:', err);
        return { error: 'EXPORT_FAILED' };
    }
}

export async function importWorldSnapshotJson(rawJsonText) {
    try {
        const parsed = JSON.parse(rawJsonText);
        if (!parsed || typeof parsed !== 'object') {
            return { error: 'INVALID_JSON' };
        }

        const rawBlocks = parsed.blocks && typeof parsed.blocks === 'object' ? parsed.blocks : parsed;
        const rawOwners = parsed.owners && typeof parsed.owners === 'object' ? parsed.owners : {};
        const rawLocks = parsed.locks && typeof parsed.locks === 'object' ? parsed.locks : {};
        const rawNoteWarps = parsed.noteWarps && typeof parsed.noteWarps === 'object' ? parsed.noteWarps : {};
        const rawCustomSprites = parsed.customSprites && typeof parsed.customSprites === 'object' ? parsed.customSprites : {};

        const cleanBlocks = {};
        const coordPattern = /^-?\d+_-?\d+_-?\d+$/;
        for (const [key, val] of Object.entries(rawBlocks)) {
            if (coordPattern.test(key) && typeof val === 'number' && Number.isFinite(val)) {
                cleanBlocks[key] = val;
            }
        }

        const cleanOwners = {};
        for (const [key, ownerVal] of Object.entries(rawOwners)) {
            if (coordPattern.test(key) && ownerVal && typeof ownerVal === 'object') {
                cleanOwners[key] = ownerVal;
            }
        }

        const cleanLocks = {};
        for (const [key, lockVal] of Object.entries(rawLocks)) {
            if (coordPattern.test(key) && lockVal && typeof lockVal === 'object') {
                cleanLocks[key] = lockVal;
            }
        }

        const cleanNoteWarps = {};
        for (const [key, warpVal] of Object.entries(rawNoteWarps)) {
            if (coordPattern.test(key) && warpVal && typeof warpVal === 'object') {
                cleanNoteWarps[key] = warpVal;
            }
        }

        if (Object.keys(cleanBlocks).length === 0 && !parsed.blocks) {
            return { error: 'NO_VALID_BLOCKS' };
        }

        if (window.firebaseDb && window.firebaseRef) {
            const { set } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
            const basePath = getWorldBasePath(ncState.worldId);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/blocks`), cleanBlocks);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/owners`), cleanOwners);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/locks`), cleanLocks);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/noteWarps`), cleanNoteWarps);
            await set(window.firebaseRef(window.firebaseDb, `${basePath}/customSprites`), rawCustomSprites);
        }

        ncState.world.deltas = cleanBlocks;
        ncState.world.owners = cleanOwners;
        ncState.world.locks = cleanLocks;
        ncState.world.noteWarps = cleanNoteWarps;
        mergeCustomSpritesFromRemote(rawCustomSprites);
        ncState.world.undoStack = [];
        ncState.world.dirty = true;

        if (isCustomWorld()) {
            saveWorldLocally(ncState.worldId, ncState.worldMeta, cleanBlocks, cleanOwners, cleanLocks, cleanNoteWarps, ncState.customSprites);
        }

        return {
            ok: true,
            blockCount: Object.keys(cleanBlocks).length,
            syncedOnline: Boolean(window.firebaseDb && window.firebaseRef)
        };
    } catch (err) {
        console.warn('World import error:', err);
        return { error: 'IMPORT_FAILED' };
    }
}

export async function saveWorldSnapshot(savedBy = 'Builder') {
    if (!window.firebaseDb || !window.firebaseRef) {
        return { error: 'OFFLINE' };
    }
    try {
        const { push, set } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const backupRef = window.firebaseRef(window.firebaseDb, getBackupBasePath(ncState.worldId));
        const newSnapRef = push(backupRef);
        const blocksCopy = { ...(ncState.world.deltas || {}) };
        const ownersCopy = { ...(ncState.world.owners || {}) };
        const locksCopy = { ...(ncState.world.locks || {}) };
        const noteWarpsCopy = { ...(ncState.world.noteWarps || {}) };
        const customSpritesCopy = { ...(ncState.customSprites || {}) };

        await set(newSnapRef, {
            savedAt: Date.now(),
            savedBy: String(savedBy || 'Builder'),
            blockCount: Object.keys(blocksCopy).length,
            blocks: blocksCopy,
            owners: ownersCopy,
            locks: locksCopy,
            noteWarps: noteWarpsCopy,
            customSprites: customSpritesCopy
        });

        return { ok: true, id: newSnapRef.key, blockCount: Object.keys(blocksCopy).length };
    } catch (err) {
        console.warn('Snapshot save error:', err);
        return { error: 'SAVE_FAILED' };
    }
}

export async function restoreLatestWorldSnapshot() {
    if (!window.firebaseDb || !window.firebaseRef) {
        return { error: 'OFFLINE' };
    }
    try {
        const { get, set } = await import("https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js");
        const backupRef = window.firebaseRef(window.firebaseDb, getBackupBasePath(ncState.worldId));
        const snap = await get(backupRef);
        const allBackups = snap.val();
        if (!allBackups) return { error: 'NO_BACKUPS' };

        const entries = Object.values(allBackups).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
        const latest = entries[0];
        if (!latest) return { error: 'NO_BACKUPS' };

        const basePath = getWorldBasePath(ncState.worldId);
        const restoredBlocks = latest.blocks || {};
        const restoredOwners = latest.owners || {};
        const restoredLocks = latest.locks || {};
        const restoredNoteWarps = latest.noteWarps || {};
        const restoredCustomSprites = latest.customSprites || {};

        await set(window.firebaseRef(window.firebaseDb, `${basePath}/blocks`), restoredBlocks);
        await set(window.firebaseRef(window.firebaseDb, `${basePath}/owners`), restoredOwners);
        await set(window.firebaseRef(window.firebaseDb, `${basePath}/locks`), restoredLocks);
        await set(window.firebaseRef(window.firebaseDb, `${basePath}/noteWarps`), restoredNoteWarps);
        await set(window.firebaseRef(window.firebaseDb, `${basePath}/customSprites`), restoredCustomSprites);

        ncState.world.deltas = restoredBlocks;
        ncState.world.owners = restoredOwners;
        ncState.world.locks = restoredLocks;
        ncState.world.noteWarps = restoredNoteWarps;
        mergeCustomSpritesFromRemote(restoredCustomSprites);
        ncState.world.dirty = true;

        return {
            ok: true,
            savedAt: latest.savedAt,
            savedBy: latest.savedBy || 'Builder',
            blockCount: Object.keys(restoredBlocks).length
        };
    } catch (err) {
        console.warn('Snapshot restore error:', err);
        return { error: 'RESTORE_FAILED' };
    }
}

export function disconnectNoteCraftNetwork() {
    if (ncState.syncIntervalId !== null) {
        clearInterval(ncState.syncIntervalId);
        ncState.syncIntervalId = null;
    }
    if (typeof roomUnsubscribe === 'function') {
        roomUnsubscribe();
        roomUnsubscribe = null;
    }
    ncState.remotePlayers = {};
    ncState.customSprites = {};
}
