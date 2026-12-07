// js/games/noteCraft/render3d.js
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { BLOCKS, PLAYER_EYE_HEIGHT, GRENADE_CONFIG } from './constants.js';
import { ncState } from './state.js';
import { WORLD_HALF_X, WORLD_HALF_Z, getBaseTerrainBlock, isBlockSolid } from './engine.js';
import campusPreset from './campusPreset.js';

let renderer = null;
let scene = null;
let camera = null;
let voxelGroup = null;
let highlightMesh = null;
let campusBlueprintMesh = null;
let cicOutlineMesh = null;
let grappleLineMesh = null;

let fireAnimCanvas = null;
let fireAnimCtx = null;
let fireAnimTexture = null;
let lastFireFrameAt = 0;

let waterAnimCanvas = null;
let waterAnimCtx = null;
let waterAnimTexture = null;
let lastWaterFrameAt = 0;

const sharedGeo = new THREE.BoxGeometry(1, 1, 1);
const fuseGeo = new THREE.BoxGeometry(1.06, 1.06, 1.06);
const grenadeGeo = new THREE.SphereGeometry(0.24, 12, 12);
const materialCache = new Map();
const fuseMeshMap = new Map();
const grenadeMeshMap = new Map();

function createAnimatedFireTexture() {
    fireAnimCanvas = document.createElement('canvas');
    fireAnimCanvas.width = 32;
    fireAnimCanvas.height = 32;
    fireAnimCtx = fireAnimCanvas.getContext('2d');
    updateAnimatedFireTexture(performance.now());

    fireAnimTexture = new THREE.CanvasTexture(fireAnimCanvas);
    fireAnimTexture.magFilter = THREE.NearestFilter;
    fireAnimTexture.minFilter = THREE.NearestFilter;
    fireAnimTexture.colorSpace = THREE.SRGBColorSpace;
    return fireAnimTexture;
}

function updateAnimatedFireTexture(now) {
    if (!fireAnimCtx || !fireAnimTexture) return;
    if (now - lastFireFrameAt < 85) return;
    lastFireFrameAt = now;

    const ctx = fireAnimCtx;
    ctx.clearRect(0, 0, 32, 32);

    const t = Math.floor(now / 85);
    for (let x = 0; x < 32; x += 2) {
        const wave = Math.sin(x * 0.45 + t * 0.9) * 4 + Math.cos(x * 0.8 - t * 1.3) * 3;
        const flameHeight = Math.max(8, Math.min(30, 20 + wave));
        const topY = 32 - flameHeight;

        ctx.fillStyle = '#ea580c';
        ctx.fillRect(x, topY, 2, flameHeight);

        ctx.fillStyle = '#facc15';
        ctx.fillRect(x, topY + 5, 2, Math.max(2, flameHeight - 5));

        ctx.fillStyle = '#fef9c3';
        ctx.fillRect(x, 26, 2, 6);
    }
    fireAnimTexture.needsUpdate = true;
}

function createAnimatedWaterTexture() {
    waterAnimCanvas = document.createElement('canvas');
    waterAnimCanvas.width = 32;
    waterAnimCanvas.height = 32;
    waterAnimCtx = waterAnimCanvas.getContext('2d');
    updateAnimatedWaterTexture(performance.now());

    waterAnimTexture = new THREE.CanvasTexture(waterAnimCanvas);
    waterAnimTexture.magFilter = THREE.NearestFilter;
    waterAnimTexture.minFilter = THREE.NearestFilter;
    waterAnimTexture.colorSpace = THREE.SRGBColorSpace;
    return waterAnimTexture;
}

function updateAnimatedWaterTexture(now) {
    if (!waterAnimCtx || !waterAnimTexture) return;
    if (now - lastWaterFrameAt < 110) return;
    lastWaterFrameAt = now;

    const ctx = waterAnimCtx;
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(0, 0, 32, 32);

    const t = Math.floor(now / 110);
    for (let y = 0; y < 32; y += 4) {
        const shift = Math.round(Math.sin((y + t) * 0.5) * 4);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect((shift + 32) % 32, y, 12, 2);
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect((shift + 16) % 32, y + 1, 6, 1);
    }
    waterAnimTexture.needsUpdate = true;
}

function createProceduralBlockTexture(type) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    if (type === 'grass_top') {
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#16a34a';
        for (let i = 0; i < 40; i++) {
            ctx.fillRect((i * 19) % 60, (i * 29) % 60, 4, 4);
        }
    } else if (type === 'dirt') {
        ctx.fillStyle = '#7c4d2b';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#5e381d';
        for (let i = 0; i < 36; i++) {
            ctx.fillRect((i * 23) % 60, (i * 17) % 60, 5, 5);
        }
    } else if (type === 'path') {
        ctx.fillStyle = '#a8a29e';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#78716c';
        ctx.fillRect(4, 4, 24, 24);
        ctx.fillRect(34, 6, 24, 22);
        ctx.fillRect(6, 34, 22, 24);
        ctx.fillRect(32, 34, 26, 24);
    } else if (type === 'stone') {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(4, 4, 24, 24);
        ctx.fillRect(34, 34, 24, 24);
    } else if (type === 'brick') {
        ctx.fillStyle = '#b91c1c';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(0, 14, 64, 3);
        ctx.fillRect(0, 30, 64, 3);
        ctx.fillRect(0, 46, 64, 3);
        ctx.fillRect(0, 61, 64, 3);
        ctx.fillRect(30, 0, 3, 14);
        ctx.fillRect(14, 17, 3, 13);
        ctx.fillRect(46, 17, 3, 13);
        ctx.fillRect(30, 33, 3, 13);
    } else if (type === 'wood') {
        ctx.fillStyle = '#d97706';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#92400e';
        ctx.fillRect(0, 12, 64, 3);
        ctx.fillRect(0, 32, 64, 3);
        ctx.fillRect(0, 52, 64, 3);
    } else if (type === 'leaves') {
        ctx.fillStyle = '#15803d';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#22c55e';
        for (let i = 0; i < 30; i++) {
            ctx.fillRect((i * 13) % 58, (i * 31) % 58, 6, 6);
        }
    } else if (type === 'note_block') {
        ctx.fillStyle = '#581c87';
        ctx.fillRect(0, 0, 64, 64);
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        ctx.strokeRect(3, 3, 58, 58);
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('♪', 32, 34);
    } else if (type === 'jump_pad') {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(8, 8, 48, 48);
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.moveTo(32, 12); ctx.lineTo(50, 34); ctx.lineTo(38, 34);
        ctx.lineTo(38, 52); ctx.lineTo(26, 52); ctx.lineTo(26, 34); ctx.lineTo(14, 34);
        ctx.closePath();
        ctx.fill();
    } else if (type === 'bounce_block') {
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(0, 0, 64, 64);
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 6;
        ctx.strokeRect(6, 6, 52, 52);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(22, 22, 20, 20);
    } else if (type === 'speed_strip') {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(8, 6, 12, 52);
        ctx.fillRect(26, 6, 12, 52);
        ctx.fillRect(44, 6, 12, 52);
    } else if (type === 'slide_block') {
        ctx.fillStyle = '#bae6fd';
        ctx.fillRect(0, 0, 64, 64);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(6, 10, 28, 6);
        ctx.fillRect(26, 36, 30, 6);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function getBlockMaterial(blockId) {
    if (materialCache.has(blockId)) return materialCache.get(blockId);

    let mat;
    if (blockId === BLOCKS.FIRE) {
        mat = new THREE.MeshBasicMaterial({
            map: createAnimatedFireTexture(),
            transparent: true,
            alphaTest: 0.1,
            side: THREE.DoubleSide
        });
    } else if (blockId === BLOCKS.WATER) {
        mat = new THREE.MeshLambertMaterial({
            map: createAnimatedWaterTexture(),
            transparent: true,
            opacity: 0.78
        });
    } else if (blockId === BLOCKS.GLASS) {
        mat = new THREE.MeshLambertMaterial({
            color: 0xbae6fd,
            transparent: true,
            opacity: 0.55
        });
    } else if (blockId === BLOCKS.GRASS) {
        const topMat = new THREE.MeshLambertMaterial({ map: createProceduralBlockTexture('grass_top') });
        const sideMat = new THREE.MeshLambertMaterial({ map: createProceduralBlockTexture('dirt') });
        mat = [sideMat, sideMat, topMat, sideMat, sideMat, sideMat];
    } else {
        const keyMap = {
            [BLOCKS.DIRT]: 'dirt',
            [BLOCKS.PATH]: 'path',
            [BLOCKS.STONE]: 'stone',
            [BLOCKS.BRICK]: 'brick',
            [BLOCKS.WOOD]: 'wood',
            [BLOCKS.LEAVES]: 'leaves',
            [BLOCKS.NOTE_BLOCK]: 'note_block',
            [BLOCKS.JUMP_PAD]: 'jump_pad',
            [BLOCKS.BOUNCE_BLOCK]: 'bounce_block',
            [BLOCKS.SPEED_STRIP]: 'speed_strip',
            [BLOCKS.SLIDE_BLOCK]: 'slide_block'
        };
        mat = new THREE.MeshLambertMaterial({
            map: createProceduralBlockTexture(keyMap[blockId] || 'stone')
        });
    }

    materialCache.set(blockId, mat);
    return mat;
}

function clearFuseMeshes() {
    for (const entry of fuseMeshMap.values()) {
        if (scene) scene.remove(entry.mesh);
        entry.mat.dispose();
    }
    fuseMeshMap.clear();
}

function clearGrenadeMeshes() {
    for (const entry of grenadeMeshMap.values()) {
        if (scene) scene.remove(entry.mesh);
        entry.mat.dispose();
    }
    grenadeMeshMap.clear();
}

function updateFuseAnimations(now = performance.now()) {
    if (!scene) return;
    const explosions = Array.isArray(ncState.activeExplosions) ? ncState.activeExplosions : [];
    const activeIds = new Set(explosions.map(exp => exp.id));

    for (const [id, entry] of fuseMeshMap.entries()) {
        if (!activeIds.has(id)) {
            scene.remove(entry.mesh);
            entry.mat.dispose();
            fuseMeshMap.delete(id);
        }
    }

    for (const exp of explosions) {
        let entry = fuseMeshMap.get(exp.id);
        if (!entry) {
            const mat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
            const mesh = new THREE.Mesh(fuseGeo, mat);
            mesh.position.set(exp.x + 0.5, exp.y + 0.5, exp.z + 0.5);
            scene.add(mesh);
            entry = { mesh, mat };
            fuseMeshMap.set(exp.id, entry);
        }

        const duration = Math.max(1, (exp.explodeAt || (exp.placedAt + 5000)) - (exp.placedAt || now));
        const progress = Math.min(1, Math.max(0, (now - (exp.placedAt || now)) / duration));
        const freq = 0.012 + progress * 0.05;
        const wave = 0.5 + 0.5 * Math.sin(now * freq);

        const scale = 1.0 + wave * (0.08 + progress * 0.14);
        entry.mesh.scale.set(scale, scale, scale);
        entry.mat.color.setHex(wave > 0.55 ? 0xfef08a : 0xef4444);
    }
}

function updateGrenadeVisuals(now = performance.now()) {
    if (!scene) return;
    const grenades = Array.isArray(ncState.activeGrenades) ? ncState.activeGrenades : [];
    const activeIds = new Set(grenades.map(g => g.id));

    for (const [id, entry] of grenadeMeshMap.entries()) {
        if (!activeIds.has(id)) {
            scene.remove(entry.mesh);
            entry.mat.dispose();
            grenadeMeshMap.delete(id);
        }
    }

    for (const g of grenades) {
        let entry = grenadeMeshMap.get(g.id);
        if (!entry) {
            const mat = new THREE.MeshLambertMaterial({ color: 0x15803d, emissive: 0x7f1d1d });
            const mesh = new THREE.Mesh(grenadeGeo, mat);
            scene.add(mesh);
            entry = { mesh, mat };
            grenadeMeshMap.set(g.id, entry);
        }

        entry.mesh.position.set(g.x, g.y, g.z);
        entry.mesh.rotation.x += 0.18;
        entry.mesh.rotation.z += 0.14;

        const duration = Math.max(1, (g.explodeAt || (g.thrownAt + GRENADE_CONFIG.FUSE_MS)) - (g.thrownAt || now));
        const progress = Math.min(1, Math.max(0, (now - (g.thrownAt || now)) / duration));
        const blink = 0.5 + 0.5 * Math.sin(now * (0.015 + progress * 0.06));
        entry.mat.emissive.setHex(blink > 0.55 ? 0xef4444 : 0x14532d);
        const pulse = 1.0 + blink * 0.22;
        entry.mesh.scale.set(pulse, pulse, pulse);
    }
}

function updateGrappleLineVisual() {
    if (!scene) return;
    const g = ncState.grapple;
    if (!g || !g.active || !g.anchor) {
        if (grappleLineMesh) grappleLineMesh.visible = false;
        return;
    }

    const lp = ncState.localPlayer;
    const points = [
        new THREE.Vector3(lp.x, lp.y + PLAYER_EYE_HEIGHT - 0.25, lp.z),
        new THREE.Vector3(g.anchor.x, g.anchor.y, g.anchor.z)
    ];

    if (!grappleLineMesh) {
        const geo = new THREE.BufferGeometry().setFromPoints(points);
        const mat = new THREE.LineBasicMaterial({ color: 0xfacc15, linewidth: 3 });
        grappleLineMesh = new THREE.Line(geo, mat);
        scene.add(grappleLineMesh);
    } else {
        grappleLineMesh.geometry.setFromPoints(points);
        grappleLineMesh.visible = true;
    }
}

function buildCampusGroundBlueprint() {
    // Keep satellite aerial blueprint aligned with the central 256x192 ERC campus footprint
    const coreCampusW = 256;
    const coreCampusD = 192;
    const loader = new THREE.TextureLoader();

    loader.load(
        './assets/erc_map.jpg',
        (tex) => {
            tex.colorSpace = THREE.SRGBColorSpace;
            const planeGeo = new THREE.PlaneGeometry(coreCampusW, coreCampusD);
            planeGeo.rotateX(-Math.PI / 2);
            const planeMat = new THREE.MeshLambertMaterial({
                map: tex,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -1
            });
            campusBlueprintMesh = new THREE.Mesh(planeGeo, planeMat);
            campusBlueprintMesh.position.set(0, 0.005, 0);
            if (scene) scene.add(campusBlueprintMesh);
        }
    );

    const cicGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(20, 0.25, 14));
    const cicMat = new THREE.LineBasicMaterial({ color: 0xfacc15 });
    cicOutlineMesh = new THREE.LineSegments(cicGeo, cicMat);
    cicOutlineMesh.position.set(12, 1.15, 13);
    scene.add(cicOutlineMesh);
}

export function initRender3D(containerEl) {
    disposeRender3D();

    const w = containerEl.clientWidth || 1232;
    const h = containerEl.clientHeight || 380;

    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.id = 'notecraft-canvas';
    renderer.domElement.style.cssText = 'position:absolute; inset:0; width:100%; height:100%; display:block; z-index:5; cursor:crosshair;';
    containerEl.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x7dd3fc);
    // Expanded fog & camera far plane for the 512x384 world
    scene.fog = new THREE.Fog(0x7dd3fc, 75, 210);

    camera = new THREE.PerspectiveCamera(72, w / h, 0.1, 260);
    camera.rotation.order = 'YXZ';

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 1.15);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfffbeb, 0.9);
    dirLight.position.set(28, 52, 22);
    scene.add(dirLight);

    voxelGroup = new THREE.Group();
    scene.add(voxelGroup);

    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02));
    highlightMesh = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xfacc15 }));
    highlightMesh.visible = false;
    scene.add(highlightMesh);

    buildCampusGroundBlueprint();
    ncState.world.dirty = true;
}

function shouldRenderVoxel(blockId) {
    return isBlockSolid(blockId) || blockId === BLOCKS.FIRE || blockId === BLOCKS.WATER;
}

export function rebuildWorldMeshes() {
    if (!voxelGroup) return;

    while (voxelGroup.children.length > 0) {
        const child = voxelGroup.children[0];
        voxelGroup.remove(child);
        if (child.isSprite) {
            child.material?.map?.dispose();
            child.material?.dispose();
        }
    }

    const buckets = new Map();

    // Base terrain floor (y = 1, plus exposed y = 0 dirt wherever y = 1 was dug out)
    for (let x = -WORLD_HALF_X; x < WORLD_HALF_X; x++) {
        for (let z = -WORLD_HALF_Z; z < WORLD_HALF_Z; z++) {
            const key = `${x}_1_${z}`;
            const blockId = Object.prototype.hasOwnProperty.call(ncState.world.deltas, key)
                ? ncState.world.deltas[key]
                : getBaseTerrainBlock(x, 1, z);

            if (shouldRenderVoxel(blockId)) {
                if (!buckets.has(blockId)) buckets.set(blockId, []);
                buckets.get(blockId).push({ x, y: 1, z });
            } else {
                if (!buckets.has(BLOCKS.DIRT)) buckets.set(BLOCKS.DIRT, []);
                buckets.get(BLOCKS.DIRT).push({ x, y: 0, z });
            }
        }
    }

    // Base campus preset buildings (y >= 2, unless overridden in deltas)
    for (const [key, presetBlockId] of campusPreset.getCampusPresetEntries()) {
        const [px, py, pz] = key.split('_').map(Number);
        if (py <= 1) continue;
        if (Object.prototype.hasOwnProperty.call(ncState.world.deltas, key)) continue;
        if (shouldRenderVoxel(presetBlockId)) {
            if (!buckets.has(presetBlockId)) buckets.set(presetBlockId, []);
            buckets.get(presetBlockId).push({ x: px, y: py, z: pz });
        }
    }

    // All student-placed blocks (y >= 2)
    for (const [key, blockId] of Object.entries(ncState.world.deltas)) {
        if (!shouldRenderVoxel(blockId)) continue;
        const [sx, sy, sz] = key.split('_').map(Number);
        if (sy === 1) continue;
        if (!buckets.has(blockId)) buckets.set(blockId, []);
        buckets.get(blockId).push({ x: sx, y: sy, z: sz });
    }

    const dummy = new THREE.Object3D();
    for (const [blockId, coords] of buckets.entries()) {
        if (coords.length === 0) continue;
        const instMesh = new THREE.InstancedMesh(sharedGeo, getBlockMaterial(blockId), coords.length);
        coords.forEach((c, idx) => {
            dummy.position.set(c.x + 0.5, c.y + 0.5, c.z + 0.5);
            dummy.updateMatrix();
            instMesh.setMatrixAt(idx, dummy.matrix);
        });
        instMesh.instanceMatrix.needsUpdate = true;
        voxelGroup.add(instMesh);
    }

    // Floating pitch badges above every tuned Note Warp Block
    const noteWarps = ncState.world.noteWarps || {};
    for (const [key, warpInfo] of Object.entries(noteWarps)) {
        if (!warpInfo || !warpInfo.note) continue;
        const [wx, wy, wz] = key.split('_').map(Number);
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = 56;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'rgba(88, 28, 135, 0.92)';
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(6, 6, 148, 44, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`♪ ${warpInfo.note}`, 80, 29);

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
        sprite.position.set(wx + 0.5, wy + 1.55, wz + 0.5);
        sprite.scale.set(1.6, 0.56, 1);
        voxelGroup.add(sprite);
    }

    // Campus building labels
    for (const anchor of campusPreset.getCampusLabelAnchors()) {
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.roundRect(8, 8, 240, 48, 12);
        ctx.fill();
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(anchor.label, 128, 33);

        const tex = new THREE.CanvasTexture(canvas);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
        sprite.position.set(anchor.x, anchor.y, anchor.z);
        sprite.scale.set(10, 2.5, 1);
        voxelGroup.add(sprite);
    }

    ncState.world.dirty = false;
}

export function render3DFrame(now = performance.now()) {
    if (!renderer || !scene || !camera) return;

    if (ncState.world.dirty) {
        rebuildWorldMeshes();
    }

    updateAnimatedFireTexture(now);
    updateAnimatedWaterTexture(now);
    updateFuseAnimations(now);
    updateGrenadeVisuals(now);
    updateGrappleLineVisual();

    const lp = ncState.localPlayer;
    let shakeOffsetX = 0;
    let shakeOffsetY = 0;
    let shakePitch = 0;
    let shakeYaw = 0;
    let shakeRoll = 0;

    if (lp.shakeUntil && now < lp.shakeUntil) {
        const remainingRatio = Math.max(0, (lp.shakeUntil - now) / GRENADE_CONFIG.SHAKE_DURATION_MS);
        const mag = (lp.shakeIntensity || 1.0) * remainingRatio;
        shakeOffsetX = (Math.random() - 0.5) * 0.55 * mag;
        shakeOffsetY = (Math.random() - 0.5) * 0.45 * mag;
        shakePitch = (Math.random() - 0.5) * 0.16 * mag;
        shakeYaw = (Math.random() - 0.5) * 0.16 * mag;
        shakeRoll = (Math.random() - 0.5) * 0.22 * mag;
    }

    camera.position.set(lp.x + shakeOffsetX, lp.y + PLAYER_EYE_HEIGHT + shakeOffsetY, lp.z);
    camera.rotation.y = lp.yaw + shakeYaw;
    camera.rotation.x = lp.pitch + shakePitch;
    camera.rotation.z = shakeRoll;

    const target = ncState.targetBlock;
    if (target && target.hit && highlightMesh) {
        highlightMesh.visible = true;
        highlightMesh.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
    } else if (highlightMesh) {
        highlightMesh.visible = false;
    }

    renderer.render(scene, camera);
}

export function resizeRender3D(containerEl) {
    if (!renderer || !camera || !containerEl) return;
    const w = containerEl.clientWidth || 1232;
    const h = containerEl.clientHeight || 380;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
}

export function getThreeScene() {
    return scene;
}

export function disposeRender3D() {
    clearFuseMeshes();
    clearGrenadeMeshes();
    if (grappleLineMesh) {
        if (scene) scene.remove(grappleLineMesh);
        grappleLineMesh.geometry?.dispose();
        grappleLineMesh.material?.dispose();
        grappleLineMesh = null;
    }
    if (campusBlueprintMesh) {
        if (campusBlueprintMesh.material?.map) campusBlueprintMesh.material.map.dispose();
        campusBlueprintMesh.material?.dispose();
        campusBlueprintMesh.geometry?.dispose();
        campusBlueprintMesh = null;
    }
    if (cicOutlineMesh) {
        cicOutlineMesh.material?.dispose();
        cicOutlineMesh.geometry?.dispose();
        cicOutlineMesh = null;
    }
    if (renderer) {
        if (renderer.domElement && renderer.domElement.parentNode) {
            renderer.domElement.parentNode.removeChild(renderer.domElement);
        }
        renderer.dispose();
        renderer = null;
    }
    scene = null;
    camera = null;
    voxelGroup = null;
    highlightMesh = null;
}
