// js/games/noteCraft/engine.js
import {
    BLOCKS,
    BLOCK_COSTS,
    BUILDING_PREFABS,
    GRENADE_CONFIG,
    NOTE_WARP_CONFIG,
    WILDLIFE_CONFIG,
    GRAVITY,
    PLAYER_EYE_HEIGHT,
    PLAYER_RADIUS
} from './constants.js';
import { ncState } from './state.js';
import { isTeacherBuilder, isCreatureChallengeCompleted, CREATURE_CHALLENGES, normalizeNoteToken } from './economy.js';
import campusPreset from './campusPreset.js';

export const WORLD_HALF_X = 256;
export const WORLD_HALF_Z = 192;
export const MAX_BRUSH_SPAN = 512;

const EXPLOSION_RADIUS = 3;
const EXPLOSION_FUSE_MS = 5000;

export const CAMPUS_ZONES = [
    { name: 'Centenary Innovation Centre', minX: 4,   maxX: 44,  minZ: 12,  maxZ: 40,  color: '#facc15' },
    { name: 'Indoor Sports Centre',        minX: -48, maxX: -8,  minZ: -16, maxZ: 28,  color: '#ef4444' },
    { name: 'Basketball Courts',           minX: -40, maxX: 0,   minZ: 24,  maxZ: 56,  color: '#f97316' },
    { name: 'Western Sports Field',        minX: -108,maxX: -44, minZ: -52, maxZ: 8,   color: '#4ade80' },
    { name: 'Main Quad & Solar Roofs',     minX: 8,   maxX: 60,  minZ: -52, maxZ: -8,  color: '#38bdf8' },
    { name: 'E4 & Music Wing (G1–G3)',     minX: 60,  maxX: 96,  minZ: -56, maxZ: -20, color: '#c084fc' },
    { name: 'Southern Oval',               minX: 0,   maxX: 68,  minZ: 40,  maxZ: 88,  color: '#22c55e' },
    { name: 'North Expansion Park',        minX: -256,maxX: 256, minZ: -192,maxZ: -96, color: '#34d399' },
    { name: 'South Expansion Park',        minX: -256,maxX: 256, minZ: 96,  maxZ: 192, color: '#34d399' },
    { name: 'West Expansion Valley',       minX: -256,maxX: -128,minZ: -96, maxZ: 96,  color: '#60a5fa' },
    { name: 'East Expansion Valley',       minX: 128, maxX: 256, minZ: -96, maxZ: 96,  color: '#60a5fa' }
];

export function getCoordKey(x, y, z) {
    return `${Math.floor(x)}_${Math.floor(y)}_${Math.floor(z)}`;
}

export function isBlockLocked(x, y, z) {
    const locks = ncState.world && ncState.world.locks ? ncState.world.locks : {};
    return Boolean(locks[getCoordKey(x, y, z)]);
}

export function getBlockOwner(x, y, z) {
    const owners = ncState.world && ncState.world.owners ? ncState.world.owners : {};
    return owners[getCoordKey(x, y, z)] || null;
}

export function getNoteWarpAt(x, y, z) {
    const warps = ncState.world && ncState.world.noteWarps ? ncState.world.noteWarps : {};
    return warps[getCoordKey(x, y, z)] || null;
}

export function canUserModifyBlock(x, y, z, options = {}) {
    if (options.ignoreOwnership || isTeacherBuilder()) return true;
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    const key = getCoordKey(bx, by, bz);
    const lpId = ncState.localPlayer?.id;

    // 1. Check explicit lock
    const lockInfo = ncState.world?.locks?.[key];
    if (lockInfo && lockInfo.ownerId && lockInfo.ownerId !== lpId) {
        return false;
    }

    // 2. Check block creator ownership
    const ownerInfo = ncState.world?.owners?.[key];
    if (ownerInfo && ownerInfo.ownerId && ownerInfo.ownerId !== lpId) {
        return false;
    }

    // 3. Allow digging y === 1 ground/paths, while protecting pre-built campus structures above y = 1
    if (by > 1) {
        const currentBlock = getBlockAt(bx, by, bz);
        if (currentBlock !== BLOCKS.AIR && !ownerInfo) {
            const baseBlock = getBaseTerrainBlock(bx, by, bz);
            if (currentBlock !== baseBlock) {
                return false;
            }
        }
    }

    return true;
}

export function toggleLockOnTargetOrLastBuild() {
    if (!ncState.world.locks) ncState.world.locks = {};
    const lp = ncState.localPlayer;
    const teacher = isTeacherBuilder();
    const target = ncState.targetBlock;
    const updatedLocks = [];

    if (target && target.hit && target.y > 1) {
        const key = getCoordKey(target.x, target.y, target.z);
        const existing = ncState.world.locks[key];
        const blockOwner = ncState.world.owners ? ncState.world.owners[key] : null;
        if (existing && existing.ownerId && existing.ownerId !== lp.id && !teacher) {
            return { error: 'NOT_OWNER', ownerName: existing.ownerName || 'another builder' };
        }
        if (blockOwner && blockOwner.ownerId && blockOwner.ownerId !== lp.id && !teacher) {
            return { error: 'NOT_OWNER', ownerName: blockOwner.ownerName || 'another builder' };
        }
        if (existing) {
            delete ncState.world.locks[key];
            updatedLocks.push({ key, lockData: null });
            return { locked: false, count: 1, updatedLocks };
        } else {
            const lockData = {
                ownerId: lp.id,
                ownerName: lp.name || 'Builder',
                lockedAt: Date.now()
            };
            ncState.world.locks[key] = lockData;
            updatedLocks.push({ key, lockData });
            return { locked: true, count: 1, updatedLocks };
        }
    }

    const stack = ncState.world.undoStack || [];
    const lastBatch = stack[stack.length - 1];
    if (!Array.isArray(lastBatch) || lastBatch.length === 0) {
        return { error: 'NO_TARGET_OR_BUILD' };
    }

    let anyUnlocked = false;
    for (const item of lastBatch) {
        if (item.y <= 1) continue;
        const k = getCoordKey(item.x, item.y, item.z);
        const ex = ncState.world.locks[k];
        if (!ex) {
            anyUnlocked = true;
            break;
        }
    }

    for (const item of lastBatch) {
        if (item.y <= 1) continue;
        const k = getCoordKey(item.x, item.y, item.z);
        const ex = ncState.world.locks[k];
        if (anyUnlocked) {
            if (!ex) {
                const lockData = {
                    ownerId: lp.id,
                    ownerName: lp.name || 'Builder',
                    lockedAt: Date.now()
                };
                ncState.world.locks[k] = lockData;
                updatedLocks.push({ key: k, lockData });
            }
        } else if (ex && (ex.ownerId === lp.id || teacher)) {
            delete ncState.world.locks[k];
            updatedLocks.push({ key: k, lockData: null });
        }
    }

    return { locked: anyUnlocked, count: updatedLocks.length, updatedLocks };
}

export function getCurrentCampusZone(x, z) {
    for (const zone of CAMPUS_ZONES) {
        if (x >= zone.minX && x <= zone.maxX && z >= zone.minZ && z <= zone.maxZ) {
            return zone;
        }
    }
    return { name: 'Edmund Rice College Grounds', color: '#94a3b8' };
}

export function getBaseTerrainBlock(x, y, z) {
    if (x < -WORLD_HALF_X || x >= WORLD_HALF_X || z < -WORLD_HALF_Z || z >= WORLD_HALF_Z) {
        return BLOCKS.AIR;
    }
    const presetBlock = campusPreset.getCampusBlockAt(x, y, z);
    if (presetBlock !== undefined) return presetBlock;

    if (y === 0) return BLOCKS.DIRT;
    if (y === 1) return BLOCKS.GRASS;
    return BLOCKS.AIR;
}

export function getBlockAt(x, y, z) {
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    if (by < 0 || by >= 24) return BLOCKS.AIR;

    const key = getCoordKey(bx, by, bz);
    if (Object.prototype.hasOwnProperty.call(ncState.world.deltas, key)) {
        return ncState.world.deltas[key];
    }
    return getBaseTerrainBlock(bx, by, bz);
}

export function setBlockAt(x, y, z, blockId, options = {}) {
    const bx = Math.floor(x);
    const by = Math.floor(y);
    const bz = Math.floor(z);
    if (bx < -WORLD_HALF_X || bx >= WORLD_HALF_X || bz < -WORLD_HALF_Z || bz >= WORLD_HALF_Z) return null;
    if (by < 1 || by >= 23) return null;

    const key = getCoordKey(bx, by, bz);
    if (!options.ignoreLocks && !canUserModifyBlock(bx, by, bz, options)) {
        return null;
    }

    if (!ncState.world.owners) ncState.world.owners = {};
    if (!ncState.world.noteWarps) ncState.world.noteWarps = {};

    ncState.world.deltas[key] = blockId;

    let ownerData = null;
    let noteWarpData = undefined;

    if (blockId === BLOCKS.AIR) {
        delete ncState.world.owners[key];
        if (ncState.world.noteWarps[key]) {
            delete ncState.world.noteWarps[key];
            noteWarpData = null;
        }
        if (!options.ignoreLocks && ncState.world.locks && ncState.world.locks[key]) {
            delete ncState.world.locks[key];
        }
    } else {
        ownerData = {
            ownerId: options.ownerId || ncState.localPlayer?.id || 'unknown',
            ownerName: options.ownerName || ncState.localPlayer?.name || 'Builder'
        };
        ncState.world.owners[key] = ownerData;

        if (blockId === BLOCKS.NOTE_BLOCK) {
            const assignedNote = normalizeNoteToken(options.note || ncState.localPlayer?.lastPlayedNote || NOTE_WARP_CONFIG.DEFAULT_NOTE);
            noteWarpData = {
                note: assignedNote,
                ownerId: ownerData.ownerId,
                ownerName: ownerData.ownerName
            };
            ncState.world.noteWarps[key] = noteWarpData;
        } else if (ncState.world.noteWarps[key]) {
            delete ncState.world.noteWarps[key];
            noteWarpData = null;
        }
    }

    ncState.world.dirty = true;
    const result = { key, x: bx, y: by, z: bz, blockId, ownerData };
    if (noteWarpData !== undefined) {
        result.noteWarpData = noteWarpData;
    }
    return result;
}

export function isBlockSolid(blockId) {
    return blockId !== BLOCKS.AIR &&
           blockId !== BLOCKS.FIRE &&
           blockId !== BLOCKS.WATER &&
           blockId !== undefined &&
           blockId !== null;
}

function collidesAt(px, py, pz) {
    const minX = Math.floor(px - PLAYER_RADIUS);
    const maxX = Math.floor(px + PLAYER_RADIUS);
    const minY = Math.floor(py);
    const maxY = Math.floor(py + PLAYER_EYE_HEIGHT + 0.15);
    const minZ = Math.floor(pz - PLAYER_RADIUS);
    const maxZ = Math.floor(pz + PLAYER_RADIUS);

    for (let x = minX; x <= maxX; x++) {
        for (let y = minY; y <= maxY; y++) {
            for (let z = minZ; z <= maxZ; z++) {
                if (isBlockSolid(getBlockAt(x, y, z))) return true;
            }
        }
    }
    return false;
}

export function raycastVoxel(maxDist = 6.5) {
    const lp = ncState.localPlayer;
    const ox = lp.x;
    const oy = lp.y + PLAYER_EYE_HEIGHT;
    const oz = lp.z;

    const cosPitch = Math.cos(lp.pitch);
    const dx = -Math.sin(lp.yaw) * cosPitch;
    const dy = Math.sin(lp.pitch);
    const dz = -Math.cos(lp.yaw) * cosPitch;

    let prevBx = Math.floor(ox);
    let prevBy = Math.floor(oy);
    let prevBz = Math.floor(oz);

    const step = 0.06;
    for (let d = 0.25; d <= maxDist; d += step) {
        const rx = ox + dx * d;
        const ry = oy + dy * d;
        const rz = oz + dz * d;

        const bx = Math.floor(rx);
        const by = Math.floor(ry);
        const bz = Math.floor(rz);

        if (bx === prevBx && by === prevBy && bz === prevBz) continue;

        const blockId = getBlockAt(bx, by, bz);
        if (isBlockSolid(blockId) || blockId === BLOCKS.WATER) {
            return { hit: true, x: bx, y: by, z: bz, blockId, normal: { x: prevBx - bx, y: prevBy - by, z: prevBz - bz } };
        }

        prevBx = bx;
        prevBy = by;
        prevBz = bz;
    }
    return { hit: false };
}

export function pushUndoEntry(changesArray) {
    if (!Array.isArray(ncState.world.undoStack)) ncState.world.undoStack = [];
    ncState.world.undoStack.push(changesArray);
    if (ncState.world.undoStack.length > 50) ncState.world.undoStack.shift();
}

export function breakTargetBlock() {
    const target = ncState.targetBlock;
if (!target || !target.hit || target.y < 1) return null;

    const teacher = isTeacherBuilder();
    const key = getCoordKey(target.x, target.y, target.z);
    const lockInfo = ncState.world.locks ? ncState.world.locks[key] : null;
    const ownerInfo = ncState.world.owners ? ncState.world.owners[key] : null;

    if (!teacher) {
        if (lockInfo && lockInfo.ownerId !== ncState.localPlayer?.id) {
            return { error: 'LOCKED_BLOCK', ownerName: lockInfo.ownerName || 'another builder' };
        }
        if (ownerInfo && ownerInfo.ownerId && ownerInfo.ownerId !== ncState.localPlayer?.id) {
            return { error: 'NOT_BLOCK_OWNER', ownerName: ownerInfo.ownerName || 'another builder' };
        }
        if (!ownerInfo && getBlockAt(target.x, target.y, target.z) !== getBaseTerrainBlock(target.x, target.y, target.z)) {
            return { error: 'NOT_BLOCK_OWNER', ownerName: 'another builder' };
        }
    }

    const prevBlockId = getBlockAt(target.x, target.y, target.z);
    const prevNoteWarp = getNoteWarpAt(target.x, target.y, target.z);
    const change = setBlockAt(target.x, target.y, target.z, BLOCKS.AIR);
    if (!change) return null;
    pushUndoEntry([{ x: target.x, y: target.y, z: target.z, prevBlockId, prevNoteWarp, refundedCost: 0, change }]);
    return { changes: [change], cost: 0 };
}

function resolveTerrainBlockId(blockId) {
    if (blockId === BLOCKS.TNT) return BLOCKS.BRICK;
    return blockId;
}

// ==========================================
// TUNED NOTE WARP BLOCKS (MUSICAL JUMP)
// ==========================================
export function triggerNoteBlockWarp(playedNoteStr) {
    const token = normalizeNoteToken(playedNoteStr);
    if (!token) return null;

    const now = performance.now();
    const lp = ncState.localPlayer;
    if (now - (lp.lastWarpAt || 0) < NOTE_WARP_CONFIG.WARP_COOLDOWN_MS) return null;

    const warps = ncState.world?.noteWarps || {};
    let bestTarget = null;
    let bestDist = Infinity;

    for (const [key, info] of Object.entries(warps)) {
        if (!info || normalizeNoteToken(info.note) !== token) continue;
        const [wx, wy, wz] = key.split('_').map(Number);
        if (getBlockAt(wx, wy, wz) !== BLOCKS.NOTE_BLOCK) continue;

        const destX = wx + 0.5;
        const destY = wy + 1.05;
        const destZ = wz + 0.5;
        const dist = Math.hypot(destX - lp.x, destY - lp.y, destZ - lp.z);

        if (dist < 1.35 || dist > NOTE_WARP_CONFIG.MAX_RANGE) continue;

        if (dist < bestDist) {
            bestDist = dist;
            bestTarget = { x: destX, y: destY, z: destZ, dist };
        }
    }

    if (!bestTarget) return null;

    let landY = bestTarget.y;
    for (let dy = 0; dy <= 3; dy++) {
        if (!collidesAt(bestTarget.x, bestTarget.y + dy, bestTarget.z)) {
            landY = bestTarget.y + dy;
            break;
        }
    }

    lp.lastWarpAt = now;
    lp.x = Math.max(-WORLD_HALF_X + 1, Math.min(WORLD_HALF_X - 1, bestTarget.x));
    lp.z = Math.max(-WORLD_HALF_Z + 1, Math.min(WORLD_HALF_Z - 1, bestTarget.z));
    lp.y = landY;
    lp.velocity.y = 5.4;
    lp.isGrounded = false;
    detachGrappleGun(false);

    return { warped: true, note: token, distance: bestTarget.dist };
}

// ==========================================
// THROWABLE 3-SECOND SHAKE GRENADES
// ==========================================
export function throwShakeGrenade() {
    const now = performance.now();
    const lp = ncState.localPlayer;
    const teacher = isTeacherBuilder();

    const elapsed = now - (lp.lastGrenadeThrowAt || 0);
    if (elapsed < GRENADE_CONFIG.COOLDOWN_MS) {
        return {
            error: 'COOLDOWN',
            remainingSec: ((GRENADE_CONFIG.COOLDOWN_MS - elapsed) / 1000).toFixed(1)
        };
    }

    const cost = teacher ? 0 : (BLOCK_COSTS[BLOCKS.GRENADE] || 5);
    if (!teacher && lp.noteCoins < cost) {
        return { error: 'INSUFFICIENT_COINS', cost };
    }

    if (!teacher) lp.noteCoins -= cost;
    lp.lastGrenadeThrowAt = now;

    const cosPitch = Math.cos(lp.pitch);
    const dirX = -Math.sin(lp.yaw) * cosPitch;
    const dirY = Math.sin(lp.pitch);
    const dirZ = -Math.cos(lp.yaw) * cosPitch;

    if (!Array.isArray(ncState.activeGrenades)) ncState.activeGrenades = [];
    ncState.activeGrenades.push({
        id: `grenade_${lp.id}_${now}_${Math.random().toString(36).slice(2, 6)}`,
        x: lp.x + dirX * 0.65,
        y: lp.y + PLAYER_EYE_HEIGHT - 0.15,
        z: lp.z + dirZ * 0.65,
        vx: dirX * GRENADE_CONFIG.THROW_SPEED,
        vy: dirY * GRENADE_CONFIG.THROW_SPEED + GRENADE_CONFIG.THROW_UPWARD,
        vz: dirZ * GRENADE_CONFIG.THROW_SPEED,
        thrownAt: now,
        explodeAt: now + GRENADE_CONFIG.FUSE_MS
    });

    return { thrown: true, cost };
}

export function updateGrenades(dt, now, onDetonatePlayersHit) {
    if (!Array.isArray(ncState.activeGrenades) || ncState.activeGrenades.length === 0) return;

    const remaining = [];
    for (const g of ncState.activeGrenades) {
        if (now >= g.explodeAt) {
            const hitIds = [];
            let maxIntensity = 1.0;
            for (const [pid, pObj] of Object.entries(ncState.remotePlayers || {})) {
                if (!pObj) continue;
                const dist = Math.hypot(
                    Number(pObj.x || 0) - g.x,
                    (Number(pObj.y || 1) + 0.8) - g.y,
                    Number(pObj.z || 0) - g.z
                );
                if (dist <= GRENADE_CONFIG.BLAST_RADIUS) {
                    hitIds.push(pid);
                    const falloff = Math.max(0.55, 1.35 - (dist / GRENADE_CONFIG.BLAST_RADIUS) * 0.6);
                    if (falloff > maxIntensity) maxIntensity = falloff;
                }
            }
            if (typeof onDetonatePlayersHit === 'function') {
                onDetonatePlayersHit(hitIds, maxIntensity);
            }
            continue;
        }

        g.vy += GRAVITY * 0.85 * dt;

        const nextX = g.x + g.vx * dt;
        if (isBlockSolid(getBlockAt(Math.floor(nextX), Math.floor(g.y), Math.floor(g.z)))) {
            g.vx = -g.vx * 0.55;
        } else {
            g.x = Math.max(-WORLD_HALF_X + 1, Math.min(WORLD_HALF_X - 1, nextX));
        }

        const nextZ = g.z + g.vz * dt;
        if (isBlockSolid(getBlockAt(Math.floor(g.x), Math.floor(g.y), Math.floor(nextZ)))) {
            g.vz = -g.vz * 0.55;
        } else {
            g.z = Math.max(-WORLD_HALF_Z + 1, Math.min(WORLD_HALF_Z - 1, nextZ));
        }

        const nextY = g.y + g.vy * dt;
        if (nextY <= 1.25 || isBlockSolid(getBlockAt(Math.floor(g.x), Math.floor(nextY - 0.18), Math.floor(g.z)))) {
            g.vy = Math.abs(g.vy) * 0.42;
            g.vx *= 0.72;
            g.vz *= 0.72;
            if (g.vy < 0.6) g.vy = 0;
        } else {
            g.y = nextY;
        }

        remaining.push(g);
    }

    ncState.activeGrenades = remaining;
}

// ==========================================
// 10 INSTANT MULTI-BLOCK BUILDING PREFABS
// ==========================================
function generateBuildingPrefabBlocks(prefabId) {
    const blocks = [];
    const put = (dx, dy, dz, blockId) => {
        blocks.push({ dx, dy, dz, blockId });
    };
    const fillBox = (x1, y1, z1, x2, y2, z2, blockId) => {
        for (let x = x1; x <= x2; x++) {
            for (let y = y1; y <= y2; y++) {
                for (let z = z1; z <= z2; z++) {
                    put(x, y, z, blockId);
                }
            }
        }
    };
    const hollowBox = (x1, y1, z1, x2, y2, z2, wallId, floorId = BLOCKS.STONE, roofId = BLOCKS.STONE) => {
        for (let x = x1; x <= x2; x++) {
            for (let y = y1; y <= y2; y++) {
                for (let z = z1; z <= z2; z++) {
                    const isEdgeX = x === x1 || x === x2;
                    const isEdgeZ = z === z1 || z === z2;
                    if (y === y1 && floorId !== null) put(x, y, z, floorId);
                    else if (y === y2 && roofId !== null) put(x, y, z, roofId);
                    else if (isEdgeX || isEdgeZ) put(x, y, z, wallId);
                }
            }
        }
    };

    if (prefabId === 'glass_skyscraper') {
        hollowBox(-3, 0, -3, 3, 16, 3, BLOCKS.GLASS, BLOCKS.STONE, BLOCKS.STONE);
        for (let y = 0; y <= 16; y++) {
            put(-3, y, -3, BLOCKS.STONE);
            put(3, y, -3, BLOCKS.STONE);
            put(-3, y, 3, BLOCKS.STONE);
            put(3, y, 3, BLOCKS.STONE);
            if (y > 0 && y % 4 === 0) fillBox(-2, y, -2, 2, y, 2, BLOCKS.WOOD);
        }
        put(0, 1, -3, BLOCKS.AIR);
        put(0, 2, -3, BLOCKS.AIR);
        put(0, 17, 0, BLOCKS.NOTE_BLOCK);
        put(0, 18, 0, BLOCKS.FIRE);
    } else if (prefabId === 'concert_hall') {
        hollowBox(-6, 0, -7, 6, 7, 7, BLOCKS.BRICK, BLOCKS.WOOD, BLOCKS.STONE);
        for (let z = -5; z <= 5; z += 2) {
            fillBox(-6, 2, z, -6, 5, z, BLOCKS.GLASS);
            fillBox(6, 2, z, 6, 5, z, BLOCKS.GLASS);
        }
        fillBox(-1, 1, -7, 1, 3, -7, BLOCKS.AIR);
        fillBox(-4, 1, 3, 4, 1, 6, BLOCKS.WOOD);
        put(-2, 2, 5, BLOCKS.NOTE_BLOCK);
        put(0, 2, 5, BLOCKS.NOTE_BLOCK);
        put(2, 2, 5, BLOCKS.NOTE_BLOCK);
    } else if (prefabId === 'medieval_castle') {
        hollowBox(-6, 0, -6, 6, 6, 6, BLOCKS.STONE, BLOCKS.PATH, null);
        for (let i = -6; i <= 6; i += 2) {
            put(i, 7, -6, BLOCKS.STONE);
            put(i, 7, 6, BLOCKS.STONE);
            put(-6, 7, i, BLOCKS.STONE);
            put(6, 7, i, BLOCKS.STONE);
        }
        const corners = [[-6, -6], [4, -6], [-6, 4], [4, 4]];
        for (const [cx, cz] of corners) {
            hollowBox(cx, 0, cz, cx + 2, 9, cz + 2, BLOCKS.STONE, BLOCKS.WOOD, BLOCKS.WOOD);
            put(cx + 1, 10, cz + 1, BLOCKS.FIRE);
        }
        fillBox(-1, 1, -6, 1, 3, -6, BLOCKS.AIR);
    } else if (prefabId === 'japanese_pagoda') {
        const tiers = [
            { r: 4, y0: 0, h: 3 },
            { r: 3, y0: 4, h: 3 },
            { r: 2, y0: 8, h: 3 }
        ];
        for (const t of tiers) {
            hollowBox(-t.r + 1, t.y0, -t.r + 1, t.r - 1, t.y0 + t.h - 1, t.r - 1, BLOCKS.WOOD, BLOCKS.WOOD, BLOCKS.BRICK);
            fillBox(-t.r, t.y0 + t.h, -t.r, t.r, t.y0 + t.h, t.r, BLOCKS.BRICK);
        }
        put(0, 1, -3, BLOCKS.AIR);
        put(0, 2, -3, BLOCKS.AIR);
        put(0, 12, 0, BLOCKS.STONE);
        put(0, 13, 0, BLOCKS.FIRE);
    } else if (prefabId === 'solar_villa') {
        hollowBox(-5, 0, -4, 1, 5, 4, BLOCKS.WOOD, BLOCKS.STONE, BLOCKS.GLASS);
        fillBox(-4, 2, -4, 0, 4, -4, BLOCKS.GLASS);
        fillBox(-1, 1, -4, 0, 2, -4, BLOCKS.AIR);
        fillBox(2, 0, -4, 5, 0, 4, BLOCKS.PATH);
        fillBox(3, 0, -2, 4, 0, 2, BLOCKS.WATER);
    } else if (prefabId === 'sandstone_pyramid') {
        for (let layer = 0; layer < 7; layer++) {
            const r = 6 - layer;
            hollowBox(-r, layer, -r, r, layer, r, BLOCKS.WOOD, layer === 0 ? BLOCKS.WOOD : null, layer === 6 ? BLOCKS.WOOD : null);
        }
        fillBox(0, 1, -6, 0, 2, -4, BLOCKS.AIR);
        put(0, 1, 0, BLOCKS.NOTE_BLOCK);
        put(0, 7, 0, BLOCKS.FIRE);
    } else if (prefabId === 'gothic_cathedral') {
        hollowBox(-4, 0, -6, 4, 8, 7, BLOCKS.STONE, BLOCKS.PATH, BLOCKS.BRICK);
        for (let z = -4; z <= 5; z += 3) {
            fillBox(-4, 2, z, -4, 6, z, BLOCKS.GLASS);
            fillBox(4, 2, z, 4, 6, z, BLOCKS.GLASS);
        }
        hollowBox(-2, 8, -6, 2, 13, -3, BLOCKS.STONE, BLOCKS.WOOD, BLOCKS.BRICK);
        put(0, 10, -4, BLOCKS.NOTE_BLOCK);
        put(0, 14, -4, BLOCKS.FIRE);
        fillBox(-1, 1, -6, 1, 3, -6, BLOCKS.AIR);
    } else if (prefabId === 'treehouse_fort') {
        fillBox(-1, 0, -1, 1, 7, 1, BLOCKS.WOOD);
        fillBox(-4, 5, -4, 4, 5, 4, BLOCKS.WOOD);
        hollowBox(-3, 6, -3, 3, 9, 3, BLOCKS.WOOD, null, BLOCKS.LEAVES);
        fillBox(-4, 9, -4, 4, 10, 4, BLOCKS.LEAVES);
        fillBox(-2, 11, -2, 2, 11, 2, BLOCKS.LEAVES);
        put(0, 6, -3, BLOCKS.AIR);
        put(0, 7, -3, BLOCKS.AIR);
    } else if (prefabId === 'cyber_bunker') {
        hollowBox(-5, 0, -5, 5, 5, 5, BLOCKS.STONE, BLOCKS.SPEED_STRIP, BLOCKS.BOUNCE_BLOCK);
        fillBox(-1, 1, -5, 1, 3, -5, BLOCKS.AIR);
        put(0, 1, 0, BLOCKS.JUMP_PAD);
        put(0, 6, 0, BLOCKS.JUMP_PAD);
        put(-4, 6, -4, BLOCKS.FIRE);
        put(4, 6, 4, BLOCKS.FIRE);
    } else {
        fillBox(-6, 0, -5, 6, 0, 5, BLOCKS.PATH);
        fillBox(-4, 1, -4, 4, 1, -2, BLOCKS.WOOD);
        put(0, 2, -3, BLOCKS.NOTE_BLOCK);
        fillBox(-5, 1, 1, 5, 1, 5, BLOCKS.STONE);
        fillBox(-6, 2, 2, 6, 2, 5, BLOCKS.STONE);
        fillBox(-6, 3, 3, 6, 3, 5, BLOCKS.STONE);
        fillBox(-6, 4, 4, 6, 4, 5, BLOCKS.STONE);
    }

    return blocks;
}

export function placeInstantBuildingPrefab(prefabIndex = 0) {
    const prefab = BUILDING_PREFABS[prefabIndex] || BUILDING_PREFABS[0];
    if (!prefab) return null;

    const lp = ncState.localPlayer;
    const teacher = isTeacherBuilder();
    const cost = teacher ? 0 : (prefab.cost || 80);

    if (!teacher && lp.noteCoins < cost) {
        return { error: 'INSUFFICIENT_COINS', cost, prefab };
    }

    const forwardX = -Math.sin(lp.yaw);
    const forwardZ = -Math.cos(lp.yaw);
    const anchorX = Math.round(lp.x + forwardX * 11);
    const anchorZ = Math.round(lp.z + forwardZ * 11);
    const baseY = 2;

    const quarterTurns = Math.round(lp.yaw / (Math.PI / 2)) & 3;
    const rotateOffset = (dx, dz) => {
        if (quarterTurns === 1) return { rx: -dz, rz: dx };
        if (quarterTurns === 2) return { rx: -dx, rz: -dz };
        if (quarterTurns === 3) return { rx: dz, rz: -dx };
        return { rx: dx, rz: dz };
    };

    const rawBlueprint = generateBuildingPrefabBlocks(prefab.id);
    const generatedChanges = [];
    const recordedUndo = [];

    for (const item of rawBlueprint) {
        const { rx, rz } = rotateOffset(item.dx, item.dz);
        const bx = anchorX + rx;
        const by = baseY + item.dy;
        const bz = anchorZ + rz;

        if (bx < -WORLD_HALF_X + 1 || bx >= WORLD_HALF_X - 1 || bz < -WORLD_HALF_Z + 1 || bz >= WORLD_HALF_Z - 1) continue;
        if (by < 2 || by >= 23) continue;
        if (!canUserModifyBlock(bx, by, bz)) continue;

        const prev = getBlockAt(bx, by, bz);
        if (prev === item.blockId) continue;

        const c = setBlockAt(bx, by, bz, item.blockId);
        if (c) {
            generatedChanges.push(c);
            recordedUndo.push({
                x: bx,
                y: by,
                z: bz,
                prevBlockId: prev,
                refundedCost: 0,
                change: c
            });
        }
    }

    if (generatedChanges.length === 0) {
        return { error: 'NO_SPACE', prefab };
    }

    if (!teacher) lp.noteCoins -= cost;
    if (recordedUndo.length > 0) {
        recordedUndo[0].refundedCost = cost;
        pushUndoEntry(recordedUndo);
    }

    return {
        changes: generatedChanges,
        cost,
        prefab,
        blockCount: generatedChanges.length
    };
}

// ==========================================
// ROAMING CAMPUS CHARACTERS, ANIMALS, CUSTOM SPRITES & RIVER CROCODILES
// ==========================================
const CAMPUS_NPC_ROSTER = [
    { id: 'npc_conductor', name: 'Mr. Harrison', role: 'Band Conductor', x: 14, z: -2, skinColor: 0xf1c27d, shirtColor: 0x0f172a, pantsColor: 0x1e293b, hairColor: 0x64748b, accentColor: 0xfacc15, prop: 'baton' },
    { id: 'npc_guitarist', name: 'Liam (Yr 10)', role: 'Campus Guitarist', x: 34, z: -30, skinColor: 0xe0ac69, shirtColor: 0xb91c1c, pantsColor: 0x1e3a8a, hairColor: 0x291709, accentColor: 0xffffff, prop: 'guitar' },
    { id: 'npc_coach', name: 'Coach Riley', role: 'Sports Coordinator', x: -24, z: 22, skinColor: 0xc68642, shirtColor: 0x15803d, pantsColor: 0x0f172a, hairColor: 0x111827, accentColor: 0x4ade80, prop: null },
    { id: 'npc_principal', name: 'Br. Edmund', role: 'College Guide', x: 10, z: -18, skinColor: 0xffdbac, shirtColor: 0x1e3a8a, pantsColor: 0x0f172a, hairColor: 0x94a3b8, accentColor: 0x38bdf8, prop: null },
    { id: 'npc_drummer', name: 'Noah (Yr 8)', role: 'Percussionist', x: 66, z: -34, skinColor: 0x8d5524, shirtColor: 0x6d28d9, pantsColor: 0x1e293b, hairColor: 0x09090b, accentColor: 0xfacc15, prop: 'baton' },
    { id: 'npc_prefect', name: 'Ethan (Capt)', role: 'Music Prefect', x: -4, z: 12, skinColor: 0xf1c27d, shirtColor: 0x0284c7, pantsColor: 0x1e293b, hairColor: 0x451a03, accentColor: 0xfacc15, prop: null }
];

const CAMPUS_ANIMAL_ROSTER = [
    { id: 'ani_dog_1', species: 'dog', x: 2, z: 8, groundY: 2 },
    { id: 'ani_dog_2', species: 'dog', x: 40, z: -28, groundY: 2 },
    { id: 'ani_roo_1', species: 'kangaroo', x: -58, z: -20, groundY: 2 },
    { id: 'ani_roo_2', species: 'kangaroo', x: 28, z: 58, groundY: 2 },
    { id: 'ani_fox_1', species: 'fox', x: -16, z: -30, groundY: 2 },
    { id: 'ani_fox_2', species: 'fox', x: 52, z: 16, groundY: 2 },
    { id: 'ani_bird_1', species: 'cockatoo', x: 18, z: -12, groundY: 7.5 },
    { id: 'ani_bird_2', species: 'cockatoo', x: -22, z: 14, groundY: 8.5 }
];

export function initCampusWildlife() {
    ncState.npcs = CAMPUS_NPC_ROSTER.map((item, idx) => ({
        ...item,
        homeX: item.x,
        homeZ: item.z,
        y: 2,
        yaw: (idx * 1.1) % (Math.PI * 2),
        targetX: item.x + 4,
        targetZ: item.z + 4,
        walkPhase: idx * 0.9,
        pauseTimer: 0
    }));

    ncState.animals = CAMPUS_ANIMAL_ROSTER.map((item, idx) => ({
        ...item,
        homeX: item.x,
        homeZ: item.z,
        y: item.groundY,
        yaw: (idx * 0.8) % (Math.PI * 2),
        targetX: item.x + 5,
        targetZ: item.z - 5,
        walkPhase: idx * 1.3
    }));

    syncRiverCrocodiles(true);
}

export function syncRiverCrocodiles(forceScan = false) {
    void forceScan;
    const waterCoords = new Map();

    for (const [key, blockId] of Object.entries(ncState.world.deltas || {})) {
        if (blockId !== BLOCKS.WATER) continue;
        const [x, y, z] = key.split('_').map(Number);
        waterCoords.set(`${x}_${z}`, { x, y, z });
    }

    const visited = new Set();
    const rivers = [];

    for (const [xzKey, startCell] of waterCoords.entries()) {
        if (visited.has(xzKey)) continue;
        const cluster = [];
        const queue = [startCell];
        visited.add(xzKey);

        while (queue.length > 0) {
            const curr = queue.shift();
            cluster.push(curr);

            const neighbors = [
                { x: curr.x + 1, z: curr.z },
                { x: curr.x - 1, z: curr.z },
                { x: curr.x, z: curr.z + 1 },
                { x: curr.x, z: curr.z - 1 }
            ];
            for (const n of neighbors) {
                const nk = `${n.x}_${n.z}`;
                if (!visited.has(nk) && waterCoords.has(nk)) {
                    visited.add(nk);
                    queue.push(waterCoords.get(nk));
                }
            }
        }

        if (cluster.length >= WILDLIFE_CONFIG.MIN_RIVER_WATER_BLOCKS) {
            rivers.push(cluster);
        }
    }

    const nextCrocs = [];
    rivers.forEach((cluster, rIdx) => {
        const count = Math.min(
            WILDLIFE_CONFIG.MAX_CROCODILES_PER_RIVER,
            Math.max(1, Math.floor(cluster.length / 12))
        );
        for (let c = 0; c < count; c++) {
            const pick = cluster[Math.floor((c / count) * cluster.length)];
            const existing = (ncState.crocodiles || [])[nextCrocs.length];
            nextCrocs.push({
                id: `croc_r${rIdx}_${c}`,
                name: 'River Crocodile',
                tiles: cluster,
                x: existing ? existing.x : (pick.x + 0.5),
                y: pick.y + 0.72,
                z: existing ? existing.z : (pick.z + 0.5),
                targetX: pick.x + 0.5,
                targetZ: pick.z + 0.5,
                yaw: existing ? existing.yaw : (c * 1.7),
                swimPhase: existing ? existing.swimPhase : (c * 1.4)
            });
        }
    });

    ncState.crocodiles = nextCrocs;
    return {
        riverCount: rivers.length,
        totalCrocs: nextCrocs.length,
        spawnedNew: nextCrocs.length > 0
    };
}

export function updateWildlifeAndCrocodiles(dt, now = performance.now()) {
    void now;

    // 1. Update Roaming Campus Characters
    for (const npc of (ncState.npcs || [])) {
        if (npc.pauseTimer > 0) {
            npc.pauseTimer -= dt;
            continue;
        }
        const dx = npc.targetX - npc.x;
        const dz = npc.targetZ - npc.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.6) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 3 + Math.random() * 8;
            npc.targetX = Math.max(-WORLD_HALF_X + 4, Math.min(WORLD_HALF_X - 4, npc.homeX + Math.cos(angle) * radius));
            npc.targetZ = Math.max(-WORLD_HALF_Z + 4, Math.min(WORLD_HALF_Z - 4, npc.homeZ + Math.sin(angle) * radius));
            npc.pauseTimer = 0.8 + Math.random() * 1.6;
        } else {
            const speed = 1.65;
            const stepX = (dx / dist) * speed * dt;
            const stepZ = (dz / dist) * speed * dt;
            const nextBlock = getBlockAt(Math.floor(npc.x + stepX * 2), 2, Math.floor(npc.z + stepZ * 2));
            if (!isBlockSolid(nextBlock)) {
                npc.x += stepX;
                npc.z += stepZ;
                npc.yaw = Math.atan2(dx, dz);
                npc.walkPhase += dt * 7.5;
            } else {
                npc.targetX = npc.homeX + (Math.random() - 0.5) * 6;
                npc.targetZ = npc.homeZ + (Math.random() - 0.5) * 6;
            }
        }
    }

    // 2. Update Roaming Campus Animals
    for (const animal of (ncState.animals || [])) {
        const dx = animal.targetX - animal.x;
        const dz = animal.targetZ - animal.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.8) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 4 + Math.random() * 12;
            animal.targetX = Math.max(-WORLD_HALF_X + 4, Math.min(WORLD_HALF_X - 4, animal.homeX + Math.cos(angle) * radius));
            animal.targetZ = Math.max(-WORLD_HALF_Z + 4, Math.min(WORLD_HALF_Z - 4, animal.homeZ + Math.sin(angle) * radius));
        } else {
            const isBird = animal.species === 'cockatoo';
            const speed = isBird ? 3.8 : 2.3;
            const stepX = (dx / dist) * speed * dt;
            const stepZ = (dz / dist) * speed * dt;
            const blocked = !isBird && isBlockSolid(getBlockAt(Math.floor(animal.x + stepX * 2), 2, Math.floor(animal.z + stepZ * 2)));
            if (!blocked) {
                animal.x += stepX;
                animal.z += stepZ;
                animal.yaw = Math.atan2(dx, dz);
                animal.walkPhase += dt * (isBird ? 11.0 : 8.5);
                if (isBird) {
                    animal.y = animal.groundY + Math.sin(animal.walkPhase * 0.4) * 0.8;
                } else if (animal.species === 'kangaroo') {
                    animal.y = animal.groundY + Math.abs(Math.sin(animal.walkPhase * 0.7)) * 0.55;
                }
            } else {
                animal.targetX = animal.homeX + (Math.random() - 0.5) * 8;
                animal.targetZ = animal.homeZ + (Math.random() - 0.5) * 8;
            }
        }
    }

    // 3. Update River Crocodiles patrolling connected water tiles
    for (const croc of (ncState.crocodiles || [])) {
        if (!Array.isArray(croc.tiles) || croc.tiles.length === 0) continue;
        const dx = croc.targetX - croc.x;
        const dz = croc.targetZ - croc.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.45) {
            const nextTile = croc.tiles[Math.floor(Math.random() * croc.tiles.length)];
            croc.targetX = nextTile.x + 0.5;
            croc.targetZ = nextTile.z + 0.5;
            croc.y = nextTile.y + 0.72;
        } else {
            const swimSpeed = 1.45;
            croc.x += (dx / dist) * swimSpeed * dt;
            croc.z += (dz / dist) * swimSpeed * dt;
            croc.yaw = Math.atan2(dx, dz);
            croc.swimPhase += dt * 5.2;
        }
    }

    // 4. Update Custom Student-Built Roaming Characters & Animals
    for (const cs of Object.values(ncState.customSprites || {})) {
        if (!cs) continue;
        const homeX = Number(cs.homeX ?? cs.x ?? 12);
        const homeZ = Number(cs.homeZ ?? cs.z ?? 2);
        if (cs.targetX === undefined) cs.targetX = homeX + 4;
        if (cs.targetZ === undefined) cs.targetZ = homeZ + 4;
        if (cs.walkPhase === undefined) cs.walkPhase = 0;

        if ((cs.pauseTimer || 0) > 0) {
            cs.pauseTimer -= dt;
            continue;
        }

        const dx = cs.targetX - cs.x;
        const dz = cs.targetZ - cs.z;
        const dist = Math.hypot(dx, dz);
        const isFlyer = cs.archetype === 'flyer';
        const isHopper = cs.archetype === 'hopper';
        const isQuad = cs.archetype === 'quadruped';

        if (dist < 0.7) {
            const angle = Math.random() * Math.PI * 2;
            const radius = 4 + Math.random() * 14;
            cs.targetX = Math.max(-WORLD_HALF_X + 4, Math.min(WORLD_HALF_X - 4, homeX + Math.cos(angle) * radius));
            cs.targetZ = Math.max(-WORLD_HALF_Z + 4, Math.min(WORLD_HALF_Z - 4, homeZ + Math.sin(angle) * radius));
            if (!isFlyer) cs.pauseTimer = 0.5 + Math.random() * 1.4;
        } else {
            const speed = isFlyer ? 3.6 : (isQuad ? 2.4 : (isHopper ? 2.6 : 1.85));
            const stepX = (dx / dist) * speed * dt;
            const stepZ = (dz / dist) * speed * dt;
            const blocked = !isFlyer && isBlockSolid(getBlockAt(Math.floor(cs.x + stepX * 2), 2, Math.floor(cs.z + stepZ * 2)));

            if (!blocked) {
                cs.x += stepX;
                cs.z += stepZ;
                cs.yaw = Math.atan2(dx, dz);
                cs.walkPhase += dt * (isFlyer ? 10.5 : 8.2);

                if (isFlyer) {
                    cs.y = 6.8 + Math.sin(cs.walkPhase * 0.45) * 0.95;
                } else if (isHopper) {
                    cs.y = 2 + Math.abs(Math.sin(cs.walkPhase * 0.72)) * 0.65;
                } else {
                    cs.y = 2;
                }
            } else {
                cs.targetX = homeX + (Math.random() - 0.5) * 8;
                cs.targetZ = homeZ + (Math.random() - 0.5) * 8;
            }
        }
    }
}

// ==========================================
// TNT & BRUSH HELPERS
// ==========================================
function scheduleTntFuse(x, y, z) {
    if (!Array.isArray(ncState.activeExplosions)) ncState.activeExplosions = [];
    const now = performance.now();
    ncState.activeExplosions.push({
        id: `tnt_${x}_${y}_${z}_${now}_${Math.random().toString(36).slice(2, 6)}`,
        x,
        y,
        z,
        placedAt: now,
        explodeAt: now + EXPLOSION_FUSE_MS
    });
}

function detonateExplosion(exp) {
    const changes = [];
    const radiusSq = EXPLOSION_RADIUS * EXPLOSION_RADIUS;

    if (exp.y > 1 && getBlockAt(exp.x, exp.y, exp.z) !== BLOCKS.AIR && canUserModifyBlock(exp.x, exp.y, exp.z)) {
        const selfClear = setBlockAt(exp.x, exp.y, exp.z, BLOCKS.AIR);
        if (selfClear) changes.push(selfClear);
    }

    for (let dx = -EXPLOSION_RADIUS; dx <= EXPLOSION_RADIUS; dx++) {
        for (let dy = -EXPLOSION_RADIUS; dy <= EXPLOSION_RADIUS; dy++) {
            for (let dz = -EXPLOSION_RADIUS; dz <= EXPLOSION_RADIUS; dz++) {
                if (dx * dx + dy * dy + dz * dz > radiusSq) continue;

                const bx = exp.x + dx;
                const by = exp.y + dy;
                const bz = exp.z + dz;

                if (by <= 1) continue;
                if (!canUserModifyBlock(bx, by, bz)) continue;
                if (getBlockAt(bx, by, bz) === BLOCKS.AIR) continue;

                const cleared = setBlockAt(bx, by, bz, BLOCKS.AIR);
                if (cleared) changes.push(cleared);
            }
        }
    }

    return changes;
}

export function updateExplosions(now, onBlockChanged) {
    if (!Array.isArray(ncState.activeExplosions) || ncState.activeExplosions.length === 0) return;

    const remaining = [];
    for (const exp of ncState.activeExplosions) {
        if (now >= exp.explodeAt) {
            const changes = detonateExplosion(exp);
            if (typeof onBlockChanged === 'function') {
                changes.forEach(c => { if (c) onBlockChanged(c); });
            }
        } else {
            remaining.push(exp);
        }
    }
    ncState.activeExplosions = remaining;
}

function computeLinePoints(a, b) {
    const points = [];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const steps = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz), 1);
    const seen = new Set();
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = Math.round(a.x + dx * t);
        const y = Math.round(a.y + dy * t);
        const z = Math.round(a.z + dz * t);
        const k = `${x}_${y}_${z}`;
        if (!seen.has(k)) {
            seen.add(k);
            points.push({ x, y, z });
        }
    }
    return points;
}

function computeSpanCoords(mode, anchor, endPt, yaw, flatMode) {
    const minX = Math.min(anchor.x, endPt.x);
    const maxX = Math.max(anchor.x, endPt.x);
    const minY = Math.max(2, Math.min(anchor.y, endPt.y));
    const maxY = Math.max(minY, Math.max(anchor.y, endPt.y));
    const minZ = Math.min(anchor.z, endPt.z);
    const maxZ = Math.max(anchor.z, endPt.z);

    if (mode === 'line') {
        return computeLinePoints(
            { x: anchor.x, y: Math.max(2, anchor.y), z: anchor.z },
            { x: endPt.x, y: Math.max(2, endPt.y), z: endPt.z }
        );
    }

    if (mode === 'wall') {
        const coords = [];
        const spanX = maxX - minX;
        const spanZ = maxZ - minZ;
        const alongX = spanX === spanZ ? Math.abs(Math.cos(yaw)) >= Math.abs(Math.sin(yaw)) : spanX >= spanZ;
        for (let y = minY; y <= maxY; y++) {
            if (alongX) {
                for (let x = minX; x <= maxX; x++) coords.push({ x, y, z: anchor.z });
            } else {
                for (let z = minZ; z <= maxZ; z++) coords.push({ x: anchor.x, y, z });
            }
        }
        return coords;
    }

    if (mode === 'fill') {
        const coords = [];
        const yStart = flatMode ? Math.max(1, endPt.y) : minY;
        const yEnd = flatMode ? yStart : maxY;
        for (let x = minX; x <= maxX; x++) {
            for (let y = yStart; y <= yEnd; y++) {
                for (let z = minZ; z <= maxZ; z++) {
                    coords.push({ x, y, z });
                }
            }
        }
        return coords;
    }

    return [endPt];
}

function spawnCreatureEntity(blockId, x, y, z) {
    if (!Array.isArray(ncState.creatures)) ncState.creatures = [];
    const challenge = CREATURE_CHALLENGES[blockId];
    ncState.creatures.push({
        id: `creature_${blockId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        blockId,
        name: challenge ? challenge.name : 'Creature',
        baseX: x + 0.5,
        baseY: y + 1.2,
        baseZ: z + 0.5,
        x: x + 0.5,
        y: y + 1.2,
        z: z + 0.5,
        yaw: 0,
        phase: Math.random() * Math.PI * 2
    });
}

export function updateCreatures(dt, now = performance.now()) {
    if (!Array.isArray(ncState.creatures) || ncState.creatures.length === 0) return;
    for (const c of ncState.creatures) {
        c.phase += dt * 2.2;
        const radius = 2.2;
        c.x = c.baseX + Math.cos(c.phase * 0.65) * radius;
        c.z = c.baseZ + Math.sin(c.phase * 0.65) * radius;
        c.y = c.baseY + Math.sin(c.phase * 1.8) * 0.35;
        c.yaw = -c.phase * 0.65 + Math.PI / 2;
    }
    void now;
}

export function fireGrappleGun(maxRange = 32.0) {
    if (ncState.grapple && ncState.grapple.active) {
        ncState.grapple.active = false;
        ncState.grapple.anchor = null;
        return { detached: true };
    }

    const hit = raycastVoxel(maxRange);
    if (!hit || !hit.hit) {
        return { error: 'NO_TARGET' };
    }

    const lp = ncState.localPlayer;
    const anchor = {
        x: hit.x + 0.5 + hit.normal.x * 0.45,
        y: hit.y + 0.5 + hit.normal.y * 0.45,
        z: hit.z + 0.5 + hit.normal.z * 0.45
    };
    const dist = Math.hypot(anchor.x - lp.x, anchor.y - (lp.y + PLAYER_EYE_HEIGHT), anchor.z - lp.z);
    if (dist < 1.8) return { error: 'TOO_CLOSE' };

    ncState.grapple = {
        active: true,
        anchor,
        ropeLength: dist,
        ziplineSpeed: 14.5
    };
    lp.isGrounded = false;
    return { attached: true, anchor, dist };
}

export function detachGrappleGun(jumpBoost = false) {
    if (!ncState.grapple || !ncState.grapple.active) return;
    ncState.grapple.active = false;
    ncState.grapple.anchor = null;
    if (jumpBoost) {
        ncState.localPlayer.velocity.y = 8.2;
    }
}

export function placeSelectedBlock() {
    const target = ncState.targetBlock;
    const lp = ncState.localPlayer;
    if (!target || !target.hit) return null;

    const blockId = lp.inventory[lp.selectedSlot];
    if (!blockId) return null;

    if (CREATURE_CHALLENGES[blockId] && !isCreatureChallengeCompleted(blockId) && !isTeacherBuilder()) {
        return { error: 'CHALLENGE_LOCKED', challenge: CREATURE_CHALLENGES[blockId] };
    }

    const teacher = isTeacherBuilder();
    const unitCost = teacher ? 0 : (BLOCK_COSTS[blockId] || 0);

    let px = target.x + target.normal.x;
    let py = target.y + target.normal.y;
    let pz = target.z + target.normal.z;

    const brushMode = ncState.brushMode || 'single';
    const isPrefab = (blockId === BLOCKS.TREE || blockId === BLOCKS.ROCK || blockId === BLOCKS.DRAGON);

    if (!isPrefab && brushMode !== 'single') {
        const endPt = ncState.flatMode ? { x: target.x, y: Math.max(1, target.y), z: target.z } : { x: px, y: Math.max(2, py), z: pz };
        if (!ncState.brushAnchor) {
            ncState.brushAnchor = endPt;
            return { anchorSet: true, mode: brushMode, anchor: endPt };
        }

        const anchorPt = ncState.brushAnchor;
        ncState.brushAnchor = null;
        const spanCoords = computeSpanCoords(brushMode, anchorPt, endPt, lp.yaw, ncState.flatMode);
        if (spanCoords.length > MAX_BRUSH_SPAN) {
            return { error: 'BRUSH_TOO_LARGE', count: spanCoords.length, max: MAX_BRUSH_SPAN };
        }

        const renderId = resolveTerrainBlockId(blockId);
        const candidates = [];
        for (const pt of spanCoords) {
            const prev = getBlockAt(pt.x, pt.y, pt.z);
            if (prev === renderId) continue;
            if (!canUserModifyBlock(pt.x, pt.y, pt.z)) continue;
            candidates.push({ x: pt.x, y: pt.y, z: pt.z, prev });
        }

        const totalCost = teacher ? 0 : unitCost * candidates.length;
        if (!teacher && lp.noteCoins < totalCost) {
            return { error: 'INSUFFICIENT_COINS', cost: totalCost };
        }

        const generatedChanges = [];
        const recordedUndo = [];
        for (const item of candidates) {
            const c = setBlockAt(item.x, item.y, item.z, renderId);
            if (c) {
                generatedChanges.push(c);
                recordedUndo.push({ x: item.x, y: item.y, z: item.z, prevBlockId: item.prev, refundedCost: 0, change: c });
                if (blockId === BLOCKS.TNT) scheduleTntFuse(item.x, item.y, item.z);
            }
        }

        if (generatedChanges.length > 0) {
            if (!teacher) lp.noteCoins -= totalCost;
            if (recordedUndo.length > 0) {
                recordedUndo[0].refundedCost = totalCost;
                pushUndoEntry(recordedUndo);
            }
            return { changes: generatedChanges, cost: totalCost, brushMode };
        }
        return null;
    }

    if (!teacher && lp.noteCoins < unitCost) return { error: 'INSUFFICIENT_COINS', cost: unitCost };

    let generatedChanges = [];
    let recordedUndo = [];

    const addBlock = (bx, by, bz, id) => {
        const prev = getBlockAt(bx, by, bz);
        if (prev === id) return;
        const c = setBlockAt(bx, by, bz, id);
        if (c) {
            generatedChanges.push(c);
            recordedUndo.push({ x: bx, y: by, z: bz, prevBlockId: prev, refundedCost: 0, change: c });
        }
    };

    if (isPrefab) {
        if (py < 2) py = 2;

        if (blockId === BLOCKS.TREE) {
            for (let i = 0; i < 4; i++) addBlock(px, py + i, pz, BLOCKS.WOOD);
            for (let x = -2; x <= 2; x++) {
                for (let z = -2; z <= 2; z++) {
                    if (Math.abs(x) === 2 && Math.abs(z) === 2) continue;
                    addBlock(px + x, py + 3, pz + z, BLOCKS.LEAVES);
                    addBlock(px + x, py + 4, pz + z, BLOCKS.LEAVES);
                }
            }
            for (let x = -1; x <= 1; x++)
                for (let z = -1; z <= 1; z++)
                    if (Math.abs(x) !== 1 || Math.abs(z) !== 1) addBlock(px + x, py + 5, pz + z, BLOCKS.LEAVES);
            addBlock(px, py + 6, pz, BLOCKS.LEAVES);
        }
        else if (blockId === BLOCKS.ROCK) {
            addBlock(px, py, pz, BLOCKS.STONE);
            addBlock(px + 1, py, pz, BLOCKS.STONE);
            addBlock(px, py, pz + 1, BLOCKS.STONE);
            addBlock(px, py + 1, pz, BLOCKS.STONE);
        }
        else if (blockId === BLOCKS.DRAGON) {
            addBlock(px, py, pz, BLOCKS.WOOD);
            addBlock(px + 1, py, pz, BLOCKS.WOOD);
            addBlock(px - 1, py, pz, BLOCKS.WOOD);
            addBlock(px - 2, py, pz, BLOCKS.DIRT);
            addBlock(px - 3, py, pz, BLOCKS.DIRT);
            addBlock(px + 2, py, pz, BLOCKS.DIRT);
            addBlock(px + 2, py + 1, pz, BLOCKS.LEAVES);
            addBlock(px + 1, py, pz + 1, BLOCKS.DIRT);
            addBlock(px + 1, py, pz - 1, BLOCKS.DIRT);
            addBlock(px - 1, py, pz + 1, BLOCKS.DIRT);
            addBlock(px - 1, py, pz - 1, BLOCKS.DIRT);
            spawnCreatureEntity(BLOCKS.DRAGON, px, py, pz);
        }
    }
    else if (ncState.flatMode) {
        const renderId = resolveTerrainBlockId(blockId);
        addBlock(target.x, target.y, target.z, renderId);
        if (blockId === BLOCKS.TNT) scheduleTntFuse(target.x, target.y, target.z);
    }
    else {
        const playerMinY = Math.floor(lp.y);
        const playerMaxY = Math.floor(lp.y + PLAYER_EYE_HEIGHT);
        if (px === Math.floor(lp.x) && pz === Math.floor(lp.z) && py >= playerMinY && py <= playerMaxY) return null;

        const renderId = resolveTerrainBlockId(blockId);
        addBlock(px, py, pz, renderId);
        if (blockId === BLOCKS.TNT) scheduleTntFuse(px, py, pz);
    }

    if (generatedChanges.length > 0) {
        if (!teacher) lp.noteCoins -= unitCost;
        if (recordedUndo.length > 0) {
            recordedUndo[0].refundedCost = unitCost;
            pushUndoEntry(recordedUndo);
        }
        return { changes: generatedChanges, cost: unitCost };
    }
    return null;
}

export function undoLastAction() {
    const stack = ncState.world.undoStack;
    if (!Array.isArray(stack) || stack.length === 0) return null;

    const actionSet = stack.pop();
    const teacher = isTeacherBuilder();
    let syncedChanges = [];
    let totalRefund = 0;

    for (const action of actionSet) {
        if (!canUserModifyBlock(action.x, action.y, action.z) && !teacher) continue;
        const c = setBlockAt(action.x, action.y, action.z, action.prevBlockId, {
            note: action.prevNoteWarp ? action.prevNoteWarp.note : undefined
        });
        if (c) syncedChanges.push(c);
        if (action.refundedCost > 0) totalRefund += action.refundedCost;
    }

    if (totalRefund > 0 && !teacher && syncedChanges.length > 0) {
        ncState.localPlayer.noteCoins += totalRefund;
    }
    return { changes: syncedChanges, refundedCost: totalRefund, remaining: stack.length };
}

export function updatePlayerPhysics(dt) {
    const lp = ncState.localPlayer;
    const keys = ncState.keysHeld;

    if (lp.isFlying) {
        lp.flightTimer = Math.max(0, lp.flightTimer - dt);
        if (lp.flightTimer <= 0) lp.isFlying = false;
    }
    if (lp.speedBoostTimer > 0) {
        lp.speedBoostTimer = Math.max(0, lp.speedBoostTimer - dt);
    }

    if (ncState.grapple && ncState.grapple.active && ncState.grapple.anchor) {
        const a = ncState.grapple.anchor;
        const dx = a.x - lp.x;
        const dy = (a.y - 1.1) - lp.y;
        const dz = a.z - lp.z;
        const dist = Math.hypot(dx, dy, dz);

        if (keys.has('Space')) {
            detachGrappleGun(true);
        } else if (dist <= 1.45) {
            detachGrappleGun(false);
            lp.velocity.y = 3.0;
        } else {
            const speed = ncState.grapple.ziplineSpeed || 14.5;
            const stepX = (dx / dist) * speed * dt;
            const stepY = (dy / dist) * speed * dt;
            const stepZ = (dz / dist) * speed * dt;

            if (!collidesAt(lp.x + stepX, lp.y + 0.05, lp.z)) {
                lp.x = Math.max(-WORLD_HALF_X + 1, Math.min(WORLD_HALF_X - 1, lp.x + stepX));
            }
            if (!collidesAt(lp.x, lp.y + 0.05, lp.z + stepZ)) {
                lp.z = Math.max(-WORLD_HALF_Z + 1, Math.min(WORLD_HALF_Z - 1, lp.z + stepZ));
            }
            if (!collidesAt(lp.x, lp.y + stepY, lp.z)) {
                lp.y += stepY;
            } else {
                detachGrappleGun(false);
            }
            lp.velocity.y = 0;
            ncState.targetBlock = raycastVoxel(8.0);
            return;
        }
    }

    const footBlock = getBlockAt(Math.floor(lp.x), Math.floor(lp.y - 0.12), Math.floor(lp.z));
    if (footBlock === BLOCKS.SPEED_STRIP) {
        lp.speedBoostTimer = 1.5;
    }

    let forward = 0;
    let strafe = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) forward += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) forward -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) strafe += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) strafe -= 1;

    const len = Math.hypot(forward, strafe);
    if (len > 0) { forward /= len; strafe /= len; }

    let speed = lp.isFlying ? 9.5 : 6.0;
    if (footBlock === BLOCKS.WATER) speed *= 0.65;
    if (lp.speedBoostTimer > 0) speed *= 2.15;

    const sinY = Math.sin(lp.yaw);
    const cosY = Math.cos(lp.yaw);

    let moveX = (-sinY * forward + cosY * strafe) * speed;
    let moveZ = (-cosY * forward - sinY * strafe) * speed;

    if (!lp.slideMomentum) lp.slideMomentum = { x: 0, z: 0 };
    if (footBlock === BLOCKS.SLIDE_BLOCK && lp.isGrounded) {
        lp.slideMomentum.x = lp.slideMomentum.x * 0.92 + moveX * 0.14;
        lp.slideMomentum.z = lp.slideMomentum.z * 0.92 + moveZ * 0.14;

        const bx = Math.floor(lp.x);
        const by = Math.floor(lp.y - 0.12);
        const bz = Math.floor(lp.z);
        const slopeAccel = 18.0 * dt;
        if (getBlockAt(bx + 1, by - 1, bz) === BLOCKS.SLIDE_BLOCK) lp.slideMomentum.x += slopeAccel;
        if (getBlockAt(bx - 1, by - 1, bz) === BLOCKS.SLIDE_BLOCK) lp.slideMomentum.x -= slopeAccel;
        if (getBlockAt(bx, by - 1, bz + 1) === BLOCKS.SLIDE_BLOCK) lp.slideMomentum.z += slopeAccel;
        if (getBlockAt(bx, by - 1, bz - 1) === BLOCKS.SLIDE_BLOCK) lp.slideMomentum.z -= slopeAccel;

        moveX = lp.slideMomentum.x;
        moveZ = lp.slideMomentum.z;
    } else {
        lp.slideMomentum.x *= 0.75;
        lp.slideMomentum.z *= 0.75;
    }

    if (lp.isFlying) {
        let vy = 0;
        if (keys.has('Space')) vy += 5.5;
        if (keys.has('ShiftLeft') || keys.has('ShiftRight')) vy -= 5.5;
        lp.velocity.y = vy;
    } else {
        lp.velocity.y += GRAVITY * dt;
        if (keys.has('Space') && (lp.isGrounded || footBlock === BLOCKS.WATER)) {
            lp.velocity.y = footBlock === BLOCKS.WATER ? 5.6 : 7.4;
            lp.isGrounded = false;
        }
    }

    const nextX = lp.x + moveX * dt;
    if (!collidesAt(nextX, lp.y + 0.05, lp.z)) {
        lp.x = Math.max(-WORLD_HALF_X + 1, Math.min(WORLD_HALF_X - 1, nextX));
    } else {
        lp.slideMomentum.x = 0;
    }

    const nextZ = lp.z + moveZ * dt;
    if (!collidesAt(lp.x, lp.y + 0.05, nextZ)) {
        lp.z = Math.max(-WORLD_HALF_Z + 1, Math.min(WORLD_HALF_Z - 1, nextZ));
    } else {
        lp.slideMomentum.z = 0;
    }

    const preImpactVy = lp.velocity.y;
    const nextY = lp.y + lp.velocity.y * dt;
    if (collidesAt(lp.x, nextY, lp.z)) {
        if (preImpactVy < 0) {
            const landedBlock = getBlockAt(Math.floor(lp.x), Math.floor(nextY), Math.floor(lp.z));
            if (landedBlock === BLOCKS.JUMP_PAD) {
                lp.velocity.y = 16.5;
                lp.isGrounded = false;
            } else if (landedBlock === BLOCKS.BOUNCE_BLOCK) {
                const rebound = Math.min(18.0, Math.max(9.5, Math.abs(preImpactVy) * 0.92));
                lp.velocity.y = rebound;
                lp.isGrounded = false;
            } else {
                lp.isGrounded = true;
                lp.velocity.y = 0;
            }
        } else {
            lp.velocity.y = 0;
        }
    } else {
        lp.y = nextY;
        lp.isGrounded = false;
    }

    if (lp.y < -5) {
        lp.x = 12; lp.y = 3; lp.z = 2;
        lp.velocity.y = 0;
        detachGrappleGun(false);
    }

    ncState.targetBlock = raycastVoxel(8.0);
}
