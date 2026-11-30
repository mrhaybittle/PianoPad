// js/games/noteCraft/hud.js
import { BLOCKS, BLOCK_COSTS } from './constants.js';
import { ncState } from './state.js';
import { WORLD_HALF_X, WORLD_HALF_Z, getCurrentCampusZone, isBlockLocked } from './engine.js';
import { isTeacherBuilder, CREATURE_CHALLENGES, isCreatureChallengeCompleted } from './economy.js';
import campusPreset from './campusPreset.js';

let hudCanvas = null;
let hudCtx = null;
let mapImg = null;
let mapImgLoaded = false;

const BLOCK_META = {
    [BLOCKS.DIRT]:         { label: 'Dirt',   swatch: '#7c4d2b', accent: '#5e381d', hotkey: '1' },
    [BLOCKS.GRASS]:        { label: 'Grass',  swatch: '#22c55e', accent: '#7c4d2b', hotkey: '2' },
    [BLOCKS.STONE]:        { label: 'Stone',  swatch: '#94a3b8', accent: '#475569', hotkey: '3' },
    [BLOCKS.BRICK]:        { label: 'Brick',  swatch: '#b91c1c', accent: '#e2e8f0', hotkey: '4' },
    [BLOCKS.WOOD]:         { label: 'Timber', swatch: '#d97706', accent: '#92400e', hotkey: '5' },
    [BLOCKS.LEAVES]:       { label: 'Hedge',  swatch: '#15803d', accent: '#22c55e', hotkey: '6' },
    [BLOCKS.GLASS]:        { label: 'Glass',  swatch: '#bae6fd', accent: '#ffffff', hotkey: '7' },
    [BLOCKS.NOTE_BLOCK]:   { label: 'Note♪',  swatch: '#581c87', accent: '#facc15', hotkey: '8' },
    [BLOCKS.PATH]:         { label: 'Path',   swatch: '#5e381d', accent: '#451a03', hotkey: '!' },
    [BLOCKS.WATER]:        { label: 'Water',  swatch: '#3b82f6', accent: '#2563eb', hotkey: '@' },
    [BLOCKS.TREE]:         { label: 'Tree',   swatch: '#22c55e', accent: '#14532d', hotkey: '$' },
    [BLOCKS.ROCK]:         { label: 'Rock',   swatch: '#64748b', accent: '#334155', hotkey: '%' },
    [BLOCKS.DRAGON]:       { label: 'Dragon', swatch: '#d97706', accent: '#92400e', hotkey: '^' },
    [BLOCKS.TNT]:          { label: 'TNT',    swatch: '#ef4444', accent: '#fef08a', hotkey: '9' },
    [BLOCKS.JUMP_PAD]:     { label: 'Jump',   swatch: '#22c55e', accent: '#fef08a', hotkey: '0' },
    [BLOCKS.BOUNCE_BLOCK]: { label: 'Bounce', swatch: '#a855f7', accent: '#f0abfc', hotkey: '-' },
    [BLOCKS.SPEED_STRIP]:  { label: 'Boost',  swatch: '#0ea5e9', accent: '#e0f2fe', hotkey: '=' },
    [BLOCKS.SLIDE_BLOCK]:  { label: 'Slide',  swatch: '#bae6fd', accent: '#ffffff', hotkey: '[' },
    [BLOCKS.FIRE]:         { label: 'Fire',   swatch: '#ea580c', accent: '#facc15', hotkey: ']' }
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
    const btnW = 106;
    const btnH = 30;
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
    ctx.font = '900 10.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🚪 QUIT [X]', bx + btnW / 2, quitY + 19);

    // 2. Download / Export World JSON Button
    const exportY = quitY + btnH + 5;
    ncState.exportButtonRect = { x: bx, y: exportY, w: btnW, h: btnH };

    ctx.fillStyle = 'rgba(6, 78, 59, 0.94)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, exportY, btnW, btnH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10.5px sans-serif';
    ctx.fillText('⬇️ EXPORT [P]', bx + btnW / 2, exportY + 19);

    // 3. Password-Protected Import JSON Button
    const importY = exportY + btnH + 5;
    ncState.importButtonRect = { x: bx, y: importY, w: btnW, h: btnH };

    ctx.fillStyle = 'rgba(120, 53, 15, 0.94)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, importY, btnW, btnH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 10.5px sans-serif';
    ctx.fillText('⬆️ IMPORT [I]', bx + btnW / 2, importY + 19);

    // 4. Teacher Snapshot Restore Button
    if (teacher) {
        const restoreY = importY + btnH + 5;
        ncState.restoreButtonRect = { x: bx, y: restoreY, w: btnW, h: btnH };

        ctx.fillStyle = 'rgba(30, 58, 138, 0.94)';
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(bx, restoreY, btnW, btnH, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 10px sans-serif';
        ctx.fillText('⏪ RESTORE [O]', bx + btnW / 2, restoreY + 19);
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

    if (mapImgLoaded && mapImg) ctx.drawImage(mapImg, 0, 0, mapW, mapH);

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

    const cicX = ((4 + WORLD_HALF_X) / spanX) * mapW;
    const cicY = ((12 + WORLD_HALF_Z) / spanZ) * mapH;
    const cicW = (40 / spanX) * mapW;
    const cicH = (28 / spanZ) * mapH;
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
    ctx.lineWidth = 1.5 / zoom;
    ctx.strokeRect(cicX, cicY, cicW, cicH);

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

function drawBuildModeToggleSwitch(ctx, W, H) {
    const isFlat = Boolean(ncState.flatMode);
    const brushMode = String(ncState.brushMode || 'single').toUpperCase();
    const anchorStr = ncState.brushAnchor
        ? ` • Anchor (${ncState.brushAnchor.x},${ncState.brushAnchor.y},${ncState.brushAnchor.z})`
        : '';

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

    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(W / 2 - 215, sy - 19, 430, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText(`[T] Flat/Block • [B] Brush: ${brushMode}${anchorStr} • [G] Grapple • [L] Lock • [P] Export`, W / 2, sy - 8);
}

export function renderHudFrame(now) {
    if (!hudCtx || !hud
