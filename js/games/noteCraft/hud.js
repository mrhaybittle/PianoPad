// js/games/noteCraft/hud.js
import { BLOCKS, BLOCK_COSTS, BUILDING_PREFABS, GRENADE_CONFIG } from './constants.js';
import { ncState } from './state.js';
import { WORLD_HALF_X, WORLD_HALF_Z, getCurrentCampusZone, isBlockLocked, getBlockOwner, getNoteWarpAt } from './engine.js';
import { isTeacherBuilder, CREATURE_CHALLENGES, isCreatureChallengeCompleted } from './economy.js';
import campusPreset from './campusPreset.js';

let hudCanvas = null;
let hudCtx = null;
let mapImg = null;
let mapImgLoaded = false;

const BLOCK_META = {
    [BLOCKS.DIRT]:         { label: 'Dirt',    swatch: '#7c4d2b', accent: '#5e381d', hotkey: '1' },
    [BLOCKS.GRASS]:        { label: 'Grass',   swatch: '#22c55e', accent: '#7c4d2b', hotkey: '2' },
    [BLOCKS.STONE]:        { label: 'Stone',   swatch: '#94a3b8', accent: '#475569', hotkey: '3' },
    [BLOCKS.BRICK]:        { label: 'Brick',   swatch: '#b91c1c', accent: '#e2e8f0', hotkey: '4' },
    [BLOCKS.WOOD]:         { label: 'Timber',  swatch: '#d97706', accent: '#92400e', hotkey: '5' },
    [BLOCKS.LEAVES]:       { label: 'Hedge',   swatch: '#15803d', accent: '#22c55e', hotkey: '6' },
    [BLOCKS.GLASS]:        { label: 'Glass',   swatch: '#bae6fd', accent: '#ffffff', hotkey: '7' },
    [BLOCKS.NOTE_BLOCK]:   { label: 'Warp♪',   swatch: '#581c87', accent: '#facc15', hotkey: '8' },
    [BLOCKS.PATH]:         { label: 'Path',    swatch: '#5e381d', accent: '#451a03', hotkey: '!' },
    [BLOCKS.WATER]:        { label: 'Water',   swatch: '#0284c7', accent: '#38bdf8', hotkey: '@' },
    [BLOCKS.TREE]:         { label: 'Tree',    swatch: '#22c55e', accent: '#14532d', hotkey: '$' },
    [BLOCKS.ROCK]:         { label: 'Rock',    swatch: '#64748b', accent: '#334155', hotkey: '%' },
    [BLOCKS.DRAGON]:       { label: 'Dragon',  swatch: '#d97706', accent: '#92400e', hotkey: '^' },
    [BLOCKS.TNT]:          { label: 'TNT',     swatch: '#ef4444', accent: '#fef08a', hotkey: '9' },
    [BLOCKS.JUMP_PAD]:     { label: 'Jump',    swatch: '#22c55e', accent: '#fef08a', hotkey: '0' },
    [BLOCKS.BOUNCE_BLOCK]: { label: 'Bounce',  swatch: '#a855f7', accent: '#f0abfc', hotkey: '-' },
    [BLOCKS.SPEED_STRIP]:  { label: 'Boost',   swatch: '#0ea5e9', accent: '#e0f2fe', hotkey: '=' },
    [BLOCKS.SLIDE_BLOCK]:  { label: 'Slide',   swatch: '#bae6fd', accent: '#ffffff', hotkey: '[' },
    [BLOCKS.FIRE]:         { label: 'Fire',    swatch: '#ea580c', accent: '#facc15', hotkey: ']' },
    [BLOCKS.GRENADE]:      { label: 'Grenade', swatch: '#15803d', accent: '#ef4444', hotkey: '\\' }
};

export function initHud(containerEl) {
    disposeHud();
    hudCanvas = document.createElement('canvas');
    hudCanvas.id = 'notecraft-hud';
    hudCanvas.style.cssText = 'position:absolute; inset:0; width:100%; height:100%; pointer-events:none; z-index:6;';
    hudCanvas.width = containerEl.clientWidth || 1232;
    hudCanvas.height = containerEl.clientHeight || 380;
    containerEl.appendChild(hudCanvas);
    hudCtx = hudCanvas.getContext('2d');

    if (!mapImg) {
        mapImg = new Image();
        mapImg.onload = () => { mapImgLoaded = true; };
        mapImg.src = './assets/erc_map.jpg';
    }
}

export function resizeHud(containerEl) {
    if (!hudCanvas || !containerEl) return;
    hudCanvas.width = containerEl.clientWidth || 1232;
    hudCanvas.height = containerEl.clientHeight || 380;
}

export function showNoteCraftToast(text, color = '#facc15', durationMs = 2600) {
    ncState.toastMessage = { text, color, expiresAt: performance.now() + durationMs };
}

function getCurrentBuildingOrZone(x, z) {
    for (const b of campusPreset.buildings) {
        for (const p of b.parts) {
            if (x >= p.minX - 1 && x <= p.maxX + 1 && z >= p.minZ - 1 && z <= p.maxZ + 1) {
                return {
                    name: `${b.label} (${b.storeys === 2 ? '2-Storey' : '1-Storey'})`,
                    color: '#facc15'
                };
            }
        }
    }
    for (const s of campusPreset.structures) {
        if (s.label && x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ) {
            return { name: `${s.label} (Covered Area)`, color: '#38bdf8' };
        }
    }
    return getCurrentCampusZone(x, z);
}

function drawActionButtons(ctx, W, teacher) {
    const btnW = 132;
    const btnH = 26;
    const bx = W - btnW - 12;

    // 1. Quit Button
    const quitY = 78;
    ncState.quitButtonRect = { x: bx, y: quitY, w: btnW, h: btnH };

    ctx.fillStyle = 'rgba(127, 29, 29, 0.94)';
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, quitY, btnW, btnH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🚪 QUIT [X]', bx + btnW / 2, quitY + 17);

    // 2. Custom Sprite Studio Button
    const sprY = quitY + btnH + 4;
    ncState.spriteBuilderButtonRect = { x: bx, y: sprY, w: btnW, h: btnH };

    ctx.fillStyle = 'rgba(157, 23, 77, 0.94)';
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, sprY, btnW, btnH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px sans-serif';
    ctx.fillText('🎨 SPRITE STUDIO [U]', bx + btnW / 2, sprY + 17);

    // 3. Instant Buildings Prefab Selector Button
    const bldY = sprY + btnH + 4;
    ncState.buildingsButtonRect = { x: bx, y: bldY, w: btnW, h: btnH };

    ctx.fillStyle = 'rgba(30, 58, 138, 0.94)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, bldY, btnW, btnH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px sans-serif';
    ctx.fillText('🏛️ BUILDINGS [V]', bx + btnW / 2, bldY + 17);

    // 4. Worlds & Teams Manager Button
    const worldsY = bldY + btnH + 4;
    ncState.worldsButtonRect = { x: bx, y: worldsY, w: btnW, h: btnH };

    ctx.fillStyle = 'rgba(88, 28, 135, 0.94)';
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, worldsY, btnW, btnH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px sans-serif';
    ctx.fillText('👥 WORLDS [M]', bx + btnW / 2, worldsY + 17);

    // 5. Download / Export World JSON Button
    const exportY = worldsY + btnH + 4;
    ncState.exportButtonRect = { x: bx, y: exportY, w: btnW, h: btnH };

    ctx.fillStyle = 'rgba(6, 78, 59, 0.94)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, exportY, btnW, btnH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px sans-serif';
    ctx.fillText('⬇️ EXPORT [P]', bx + btnW / 2, exportY + 17);

    // 6. Import JSON Button
    const importY = exportY + btnH + 4;
    ncState.importButtonRect = { x: bx, y: importY, w: btnW, h: btnH };

    ctx.fillStyle = 'rgba(120, 53, 15, 0.94)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, importY, btnW, btnH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10px sans-serif';
    ctx.fillText('⬆️ IMPORT [I]', bx + btnW / 2, importY + 17);

    // 7. Teacher Snapshot Restore Button
    if (teacher) {
        const restoreY = importY + btnH + 4;
        ncState.restoreButtonRect = { x: bx, y: restoreY, w: btnW, h: btnH };

        ctx.fillStyle = 'rgba(30, 41, 59, 0.94)';
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(bx, restoreY, btnW, btnH, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 9.5px sans-serif';
        ctx.fillText('⏪ RESTORE [O]', bx + btnW / 2, restoreY + 17);
    } else {
        ncState.restoreButtonRect = null;
    }
}

function drawSatelliteMinimap(ctx, H) {
    const mapW = 136;
    const mapH = 102;
    const mx = 12;
    const my = H - mapH - 12;
    const lp = ncState.localPlayer;
    const spanX = WORLD_HALF_X * 2;
    const spanZ = WORLD_HALF_Z * 2;
    const zoom = ncState.mapZoom || 1.0;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(mx, my, mapW, mapH, 10);
    ctx.clip();
    ctx.fillStyle = '#14532d';
    ctx.fillRect(mx, my, mapW, mapH);

    const px = ((lp.x + WORLD_HALF_X) / spanX) * mapW;
    const pz = ((lp.z + WORLD_HALF_Z) / spanZ) * mapH;

    ctx.translate(mx + mapW / 2, my + mapH / 2);
    ctx.scale(zoom, zoom);

    if (zoom === 1.0) ctx.translate(-mapW / 2, -mapH / 2);
    else ctx.translate(-px, -pz);

    // Keep aerial satellite photo aligned to the central 256x192 ERC campus footprint inside the 512x384 world
    if (mapImgLoaded && mapImg) {
        ctx.drawImage(mapImg, mapW * 0.25, mapH * 0.25, mapW * 0.5, mapH * 0.5);
    }

    for (const b of campusPreset.buildings) {
        ctx.fillStyle = b.storeys === 2 ? 'rgba(248, 250, 252, 0.45)' : 'rgba(203, 213, 225, 0.35)';
        ctx.strokeStyle = b.storeys === 2 ? 'rgba(250, 204, 21, 0.85)' : 'rgba(148, 163, 184, 0.8)';
        ctx.lineWidth = 1 / zoom;
        for (const p of b.parts) {
            const bx = ((p.minX + WORLD_HALF_X) / spanX) * mapW;
            const bz = ((p.minZ + WORLD_HALF_Z) / spanZ) * mapH;
            const bw = ((p.maxX - p.minX) / spanX) * mapW;
            const bh = ((p.maxZ - p.minZ) / spanZ) * mapH;
            ctx.fillRect(bx, bz, bw, bh);
            ctx.strokeRect(bx, bz, bw, bh);
        }
    }

    // River Crocodile dots on minimap
    for (const croc of (ncState.crocodiles || [])) {
        const cx = ((croc.x + WORLD_HALF_X) / spanX) * mapW;
        const cz = ((croc.z + WORLD_HALF_Z) / spanZ) * mapH;
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.arc(cx, cz, 2.4 / zoom, 0, Math.PI * 2);
        ctx.fill();
    }

    // Student-built Custom Sprite dots on minimap
    for (const cs of Object.values(ncState.customSprites || {})) {
        const sx = (((cs.x || 0) + WORLD_HALF_X) / spanX) * mapW;
        const sz = (((cs.z || 0) + WORLD_HALF_Z) / spanZ) * mapH;
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.arc(sx, sz, 2.6 / zoom, 0, Math.PI * 2);
        ctx.fill();
    }

    for (const opp of Object.values(ncState.remotePlayers)) {
        const ox = (((opp.x || 0) + WORLD_HALF_X) / spanX) * mapW;
        const oz = (((opp.z || 0) + WORLD_HALF_Z) / spanZ) * mapH;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(ox, oz, 3.2 / zoom, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.translate(px, pz);
    ctx.rotate(-lp.yaw);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5 / zoom;
    ctx.beginPath();
    const s = 1 / Math.max(1, zoom * 0.6);
    ctx.moveTo(0, -6 * s);
    ctx.lineTo(4.5 * s, 5 * s);
    ctx.lineTo(0, 2.5 * s);
    ctx.lineTo(-4.5 * s, 5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();

    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(mx, my, mapW, mapH, 10);
    ctx.stroke();

    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(mx + 12, my + mapH - 14, mapW - 24, 12);
    ctx.fillStyle = '#facc15';
    ctx.font = '900 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`GPS [${zoom.toFixed(1)}x] Numpad -/+`, mx + mapW / 2, my + mapH - 5);
}

function drawBuildModeToggleSwitch(ctx, W, H, now) {
    const lp = ncState.localPlayer;
    const isFlat = Boolean(ncState.flatMode);
    const brushMode = String(ncState.brushMode || 'single').toUpperCase();
    const selectedBlockId = lp.inventory[lp.selectedSlot];
    const prefab = BUILDING_PREFABS[ncState.selectedBuildingIndex || 0] || BUILDING_PREFABS[0];

    const swW = 248;
    const swH = 34;
    const sx = (W - swW) / 2;
    const sy = H - 104;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.strokeStyle = isFlat ? '#38bdf8' : '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx, sy, swW, swH, 17);
    ctx.fill();
    ctx.stroke();

    const halfW = (swW - 8) / 2;
    const pillX = isFlat ? (sx + halfW + 4) : (sx + 4);
    ctx.fillStyle = isFlat ? '#0284c7' : '#ca8a04';
    ctx.beginPath();
    ctx.roundRect(pillX, sy + 4, halfW, swH - 8, 13);
    ctx.fill();

    ctx.fillStyle = !isFlat ? '#ffffff' : '#94a3b8';
    ctx.font = '900 10.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🧱 3D BLOCK', sx + 4 + halfW / 2, sy + 20);

    ctx.fillStyle = isFlat ? '#ffffff' : '#94a3b8';
    ctx.fillText('🟫 FLAT FLOOR', sx + halfW + 4 + halfW / 2, sy + 20);

    let ribbonText = `[T] Flat/Block • [B] Brush: ${brushMode} • [V] Buildings: ${prefab.icon} ${prefab.name} • [U] Sprite Studio`;
    if (selectedBlockId === BLOCKS.NOTE_BLOCK) {
        ribbonText = `🎵 WARP BLOCK READY: Will bind to "${lp.lastPlayedNote || 'C4'}" (Play any note on piano to change!)`;
    } else if (selectedBlockId === BLOCKS.GRENADE) {
        const cdLeft = Math.max(0, ((lp.lastGrenadeThrowAt || 0) + GRENADE_CONFIG.COOLDOWN_MS - now) / 1000);
        ribbonText = cdLeft > 0
            ? `💣 SHAKE GRENADE RELOADING (${cdLeft.toFixed(1)}s)...`
            : `💣 SHAKE GRENADE READY: Left-Click or [H] to throw (3s fuse • Shakes players • Safe on buildings)`;
    } else if (ncState.brushAnchor) {
        ribbonText = `📍 Anchor (${ncState.brushAnchor.x},${ncState.brushAnchor.y},${ncState.brushAnchor.z}) — Click end point!`;
    }

    ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 285, sy - 19, 570, 16, 6);
    ctx.fill();
    ctx.fillStyle = selectedBlockId === BLOCKS.NOTE_BLOCK ? '#facc15' : '#e2e8f0';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText(ribbonText, W / 2, sy - 8);
}

export function renderHudFrame(now) {
    if (!hudCtx || !hudCanvas) return;
    const W = hudCanvas.width;
    const H = hudCanvas.height;
    const ctx = hudCtx;
    const lp = ncState.localPlayer;
    const teacher = isTeacherBuilder();

    ctx.clearRect(0, 0, W, H);

    // Red shockwave border when hit by a classmate's Shake Grenade
    if (lp.shakeUntil && now < lp.shakeUntil) {
        const alpha = Math.min(0.65, ((lp.shakeUntil - now) / GRENADE_CONFIG.SHAKE_DURATION_MS) * 0.75);
        ctx.strokeStyle = `rgba(239, 68, 68, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 14;
        ctx.strokeRect(7, 7, W - 14, H - 14);
    }

    const cx = W / 2; const cy = H / 2;
    const target = ncState.targetBlock;
    const hasTarget = Boolean(target && target.hit && target.y > 1);
    const targetLocked = hasTarget && isBlockLocked(target.x, target.y, target.z);
    const targetOwner = hasTarget ? getBlockOwner(target.x, target.y, target.z) : null;
    const targetWarp = (target && target.hit) ? getNoteWarpAt(target.x, target.y, target.z) : null;
    const otherOwner = targetOwner && targetOwner.ownerId && targetOwner.ownerId !== lp.id;
    const grappleActive = Boolean(ncState.grapple && ncState.grapple.active);

    ctx.strokeStyle = (targetLocked || otherOwner)
        ? '#f87171'
        : (targetWarp ? '#c084fc' : (grappleActive ? '#38bdf8' : (hasTarget ? '#facc15' : 'rgba(255, 255, 255, 0.85)')));
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 9, cy); ctx.lineTo(cx + 9, cy);
    ctx.moveTo(cx, cy - 9); ctx.lineTo(cx, cy + 9);
    ctx.stroke();

    if (targetWarp) {
        ctx.fillStyle = '#e879f9';
        ctx.font = '900 10.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`🎵 NOTE WARP [${targetWarp.note}] — Play ${targetWarp.note} to warp here!`, cx, cy + 20);
    } else if (targetLocked) {
        ctx.fillStyle = '#f87171';
        ctx.font = '900 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🔒 LOCKED', cx, cy + 20);
    } else if (otherOwner) {
        ctx.fillStyle = '#fca5a5';
        ctx.font = '900 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`🧱 Built by ${targetOwner.ownerName || 'Teammate'}`, cx, cy + 20);
    } else if (grappleActive) {
        ctx.fillStyle = '#38bdf8';
        ctx.font = '900 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🪝 ZIPLINING [Space: Jump Off]', cx, cy + 20);
    }

    const builderCount = Object.keys(ncState.remotePlayers).length + 1;
    const zone = getCurrentBuildingOrZone(lp.x, lp.z);
    const worldName = ncState.worldMeta?.name || 'Edmund Rice College Campus';
    const crocCount = (ncState.crocodiles || []).length;
    const customSpriteCount = Object.keys(ncState.customSprites || {}).length;
    const wildlifeCount = (ncState.npcs || []).length + (ncState.animals || []).length + customSpriteCount;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = teacher ? '#4ade80' : '#facc15';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(12, 10, 425, 66, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = teacher ? '#4ade80' : '#facc15';
    ctx.font = '900 12.5px sans-serif';
    ctx.textAlign = 'left';
    if (teacher) ctx.fillText(`👑 TEACHER CREATIVE • ∞ NoteCoins • Last Note: ${lp.lastPlayedNote || 'C4'}`, 22, 29);
    else ctx.fillText(`🎵 ${lp.noteCoins} NoteCoins | 🎼 ${lp.masteredSongs.length} Songs | Last Note: ${lp.lastPlayedNote || 'C4'}`, 22, 29);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 11px sans-serif';
    const flyText = lp.isFlying ? ` • 🪽 FLY (${Math.ceil(lp.flightTimer)}s)` : '';
    const boostText = lp.speedBoostTimer > 0 ? ` • ⚡ BOOST (${lp.speedBoostTimer.toFixed(1)}s)` : '';
    const crocTag = crocCount > 0 ? ` • 🐊 ${crocCount} Crocs` : '';
    ctx.fillText(`🌍 ${worldName} (${builderCount} online • 🐾 ${wildlifeCount}${crocTag})${flyText}${boostText}`, 22, 47);

    ctx.fillStyle = zone.color;
    ctx.font = '900 11px sans-serif';
    ctx.fillText(`📍 ${zone.name}`, 22, 65);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(W - 465, 10, 453, 62, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#38bdf8';
    ctx.font = '900 11px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('WASD: Move • L-Click: Build • R-Click: Break Own • [H] Grenade • [U] Sprite Studio', W - 22, 28);

    const undoCount = Array.isArray(ncState.world.undoStack) ? ncState.world.undoStack.length : 0;
    ctx.fillStyle = undoCount > 0 ? '#facc15' : '#94a3b8';
    ctx.font = '900 11px sans-serif';
    ctx.fillText(`↩️ [Z] Undo (${undoCount}) • 🏛️ [V] Buildings • 🧭 [J] Teleport • 🎨 [U] Build Sprite`, W - 22, 46);

    const dragonChallenge = CREATURE_CHALLENGES[BLOCKS.DRAGON];
    const dragonReady = isCreatureChallengeCompleted(BLOCKS.DRAGON) || teacher;
    ctx.fillStyle = dragonReady ? '#4ade80' : '#facc15';
    ctx.font = 'bold 10px sans-serif';
    const challengeStatus = dragonReady
        ? '🐉 Dragon Unlocked! (Shift+6) • Play any note to warp to tuned Note Blocks♪'
        : `🐉 Challenge: 1st 8 notes of ${dragonChallenge.songTitle}`;
    ctx.fillText(challengeStatus, W - 22, 62);

    drawActionButtons(ctx, W, teacher);

    if (ncState.toastMessage && now < ncState.toastMessage.expiresAt) {
        const msg = ncState.toastMessage;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.strokeStyle = msg.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(W / 2 - 260, 78, 520, 32, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = msg.color;
        ctx.font = '900 11.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(msg.text, W / 2, 98);
    }

    drawSatelliteMinimap(ctx, H);
    drawBuildModeToggleSwitch(ctx, W, H, now);

    // Hotbar slots (20 slots including Grenade)
    const slots = lp.inventory.length || 20;
    const gap = 3;
    const maxAvailW = Math.max(540, W - 310);
    const slotW = Math.min(42, Math.max(28, Math.floor((maxAvailW - (slots * gap) - 48) / slots)));
    const slotH = 50;
    const totalW = slots * slotW + (slots - 1) * gap;
    const startX = (W - totalW - 48) / 2;
    const startY = H - slotH - 12;

    for (let i = 0; i < slots; i++) {
        const sx = startX + i * (slotW + gap);
        const blockId = lp.inventory[i];
        const isSelected = lp.selectedSlot === i;

        ctx.fillStyle = isSelected ? 'rgba(30, 41, 59, 0.96)' : 'rgba(15, 23, 42, 0.84)';
        ctx.strokeStyle = isSelected ? '#facc15' : '#475569';
        ctx.lineWidth = isSelected ? 2.5 : 1.2;
        ctx.beginPath();
        ctx.roundRect(sx, startY, slotW, slotH, 6);
        ctx.fill();
        ctx.stroke();

        if (blockId && BLOCK_META[blockId]) {
            const meta = BLOCK_META[blockId];
            const cost = teacher ? 0 : (BLOCK_COSTS[blockId] || 0);
            const challengeLocked = CREATURE_CHALLENGES[blockId] && !isCreatureChallengeCompleted(blockId) && !teacher;

            ctx.fillStyle = '#94a3b8';
            ctx.font = 'bold 8px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText(meta.hotkey, sx + 3, startY + 10);

            const swatchW = Math.min(15, slotW - 12);
            ctx.fillStyle = meta.swatch;
            ctx.strokeStyle = meta.accent;
            ctx.lineWidth = 1.2;
            ctx.fillRect(sx + (slotW - swatchW) / 2, startY + 12, swatchW, 15);
            ctx.strokeRect(sx + (slotW - swatchW) / 2, startY + 12, swatchW, 15);

            ctx.fillStyle = challengeLocked ? '#fca5a5' : '#ffffff';
            ctx.font = 'bold 7.5px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(meta.label, sx + slotW / 2, startY + 37);

            ctx.fillStyle = challengeLocked ? '#f87171' : (cost === 0 ? '#4ade80' : '#facc15');
            ctx.font = '900 7.5px sans-serif';
            ctx.fillText(challengeLocked ? 'SONG♪' : (cost === 0 ? 'FREE' : `${cost}🎵`), sx + slotW / 2, startY + 46);
        } else {
            ctx.fillStyle = '#64748b';
            ctx.font = 'bold 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('🔒', sx + slotW / 2, startY + 30);
        }
    }

    const undoX = startX + totalW + 6;
    ctx.fillStyle = undoCount > 0 ? 'rgba(15, 23, 42, 0.94)' : 'rgba(15, 23, 42, 0.65)';
    ctx.strokeStyle = undoCount > 0 ? '#facc15' : '#475569';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(undoX, startY, 42, slotH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = undoCount > 0 ? '#facc15' : '#64748b';
    ctx.font = '900 10.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('[Z]', undoX + 21, startY + 22);
    ctx.font = '900 8px sans-serif';
    ctx.fillText('UNDO', undoX + 21, startY + 36);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 7.5px sans-serif';
    ctx.fillText(`(${undoCount})`, undoX + 21, startY + 45);
}

export function disposeHud() {
    ncState.quitButtonRect = null;
    ncState.spriteBuilderButtonRect = null;
    ncState.worldsButtonRect = null;
    ncState.buildingsButtonRect = null;
    ncState.exportButtonRect = null;
    ncState.importButtonRect = null;
    ncState.restoreButtonRect = null;
    if (hudCanvas && hudCanvas.parentNode) hudCanvas.parentNode.removeChild(hudCanvas);
    hudCanvas = null;
    hudCtx = null;
}
