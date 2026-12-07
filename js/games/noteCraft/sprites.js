// js/games/noteCraft/sprites.js
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
import { ncState } from './state.js';

const avatarMeshes = new Map();
const creatureMeshes = new Map();
const npcMeshes = new Map();
const animalMeshes = new Map();
const crocodileMeshes = new Map();
const customSpriteMeshes = new Map();
const villagerTraderMeshes = new Map();
const raidMonsterMeshes = new Map();

function disposeGroupResources(scene, group) {
    if (!group) return;
    if (scene) scene.remove(group);
    group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
            if (Array.isArray(obj.material)) {
                obj.material.forEach(m => {
                    m.map?.dispose();
                    m.dispose();
                });
            } else {
                obj.material.map?.dispose();
                obj.material.dispose();
            }
        }
    });
}

function createFloatingLabelTexture(text, borderColor = '#38bdf8', textColor = '#ffffff', subText = '') {
    const canvas = document.createElement('canvas');
    canvas.width = 340;
    canvas.height = subText ? 86 : 60;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 6, 320, canvas.height - 12, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = textColor;
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(text || '').slice(0, 24), 170, subText ? 28 : canvas.height / 2);

    if (subText) {
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 13.5px sans-serif';
        ctx.fillText(String(subText).slice(0, 32), 170, 58);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createAvatarBadgeTexture(name, avatarEmoji) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(12, 10, 232, 48, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(name || 'Builder').slice(0, 14), 128, 35);

    ctx.font = '48px sans-serif';
    ctx.fillText(avatarEmoji || '🏃', 128, 94);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function addBoxPart(parent, w, h, d, colorHex, x, y, z) {
    const mat = new THREE.MeshLambertMaterial({ color: colorHex });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
}

function createPixelFaceTexture(facePixels, baseColorHex, eyeColorHex) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = baseColorHex || '#2563eb';
    ctx.fillRect(0, 0, 64, 64);

    const hasCustomPixels = Array.isArray(facePixels) && facePixels.some(p => Boolean(p));
    if (hasCustomPixels) {
        for (let i = 0; i < 64; i++) {
            const col = facePixels[i];
            if (!col) continue;
            const gx = i % 8;
            const gy = Math.floor(i / 8);
            ctx.fillStyle = col;
            ctx.fillRect(gx * 8, gy * 8, 8, 8);
        }
    } else {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(12, 22, 12, 10);
        ctx.fillRect(40, 22, 12, 10);
        ctx.fillStyle = eyeColorHex || '#0f172a';
        ctx.fillRect(16, 22, 6, 10);
        ctx.fillRect(42, 22, 6, 10);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

// ==========================================
// TIER 2: VILLAGER MUSIC TRADERS
// ==========================================
function buildVillagerTraderGroup(trader) {
    const group = new THREE.Group();
    const robeCol = trader.robeColor || 0x15803d;
    const trimCol = 0xfacc15;
    const skinCol = 0xd9a066;

    // Long Villager Robe & Folded Arms
    addBoxPart(group, 0.56, 1.15, 0.36, robeCol, 0, 0.58, 0);
    addBoxPart(group, 0.60, 0.14, 0.38, trimCol, 0, 0.12, 0);
    addBoxPart(group, 0.68, 0.24, 0.28, robeCol, 0, 0.88, 0.16);

    // Tall Villager Head, Unibrow, Emerald Eyes & Signature Nose
    addBoxPart(group, 0.46, 0.58, 0.46, skinCol, 0, 1.46, 0);
    addBoxPart(group, 0.34, 0.06, 0.04, 0x3f2305, 0, 1.54, 0.24);
    addBoxPart(group, 0.08, 0.08, 0.04, 0x16a34a, -0.11, 1.46, 0.24);
    addBoxPart(group, 0.08, 0.08, 0.04, 0x16a34a, 0.11, 1.46, 0.24);
    addBoxPart(group, 0.12, 0.22, 0.16, 0xc68642, 0, 1.36, 0.28);

    // Merchant Hat
    addBoxPart(group, 0.64, 0.06, 0.64, 0x92400e, 0, 1.76, 0);
    addBoxPart(group, 0.44, 0.16, 0.44, 0xb45309, 0, 1.86, 0);

    const badgeTex = createFloatingLabelTexture(
        `💎 ${trader.name}`,
        '#4ade80',
        '#ffffff',
        `Play ${trader.questLabel} → +${trader.rewardCoins}🎵`
    );
    const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true });
    const badge = new THREE.Sprite(badgeMat);
    badge.position.set(0, 2.38, 0);
    badge.scale.set(2.5, 0.66, 1);
    group.add(badge);

    return { group };
}

// ==========================================
// TIER 2: HOSTILE NIGHT RAID MONSTERS
// ==========================================
function buildRaidMonsterGroup(monster) {
    const group = new THREE.Group();
    const isSkeleton = monster.kind === 'skeleton';

    const bodyCol = isSkeleton ? 0xe2e8f0 : 0x1d4ed8;
    const limbCol = isSkeleton ? 0xcbd5e1 : 0x15803d;
    const headCol = isSkeleton ? 0xf8fafc : 0x16a34a;

    addBoxPart(group, 0.52, 0.68, 0.28, bodyCol, 0, 0.96, 0);
    addBoxPart(group, 0.48, 0.48, 0.48, headCol, 0, 1.56, 0);
    addBoxPart(group, 0.10, 0.07, 0.04, 0xef4444, -0.11, 1.58, 0.25);
    addBoxPart(group, 0.10, 0.07, 0.04, 0xef4444, 0.11, 1.58, 0.25);

    // Outstretched Arms
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.36, 1.22, 0);
    addBoxPart(leftArm, 0.16, 0.16, 0.56, limbCol, 0, 0, 0.24);
    const rightArm = new THREE.Group();
    rightArm.position.set(0.36, 1.22, 0);
    addBoxPart(rightArm, 0.16, 0.16, 0.56, limbCol, 0, 0, 0.24);
    group.add(leftArm, rightArm);

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.14, 0.62, 0);
    addBoxPart(leftLeg, 0.18, 0.58, 0.18, isSkeleton ? 0xcbd5e1 : 0x312e81, 0, -0.28, 0);
    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.14, 0.62, 0);
    addBoxPart(rightLeg, 0.18, 0.58, 0.18, isSkeleton ? 0xcbd5e1 : 0x312e81, 0, -0.28, 0);
    group.add(leftLeg, rightLeg);

    const badgeTex = createFloatingLabelTexture(
        isSkeleton ? '💀 Rhythm Skeleton' : '🧟 Chord Zombie',
        '#ef4444',
        '#fca5a5',
        `Banish: Play ${monster.weaknessChord}`
    );
    const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true });
    const badge = new THREE.Sprite(badgeMat);
    badge.position.set(0, 2.25, 0);
    badge.scale.set(2.2, 0.58, 1);
    group.add(badge);

    return { group, leftLeg, rightLeg };
}

// ==========================================
// CUSTOM STUDENT-BUILT CHARACTER / ANIMAL ASSEMBLER
// ==========================================
export function buildCustomSpriteGroup(spec, includeBadge = true) {
    const group = new THREE.Group();
    const archetype = spec.archetype || 'biped';
    const headStyle = spec.headStyle || 'human';
    const accessory = spec.accessory || 'none';
    const primary = spec.primaryColor || '#2563eb';
    const secondary = spec.secondaryColor || '#facc15';
    const eyeCol = spec.eyeColor || '#0f172a';

    const joints = {
        archetype,
        leftArm: null,
        rightArm: null,
        leftLeg: null,
        rightLeg: null,
        flLeg: null,
        frLeg: null,
        blLeg: null,
        brLeg: null,
        tailPivot: null,
        leftWing: null,
        rightWing: null
    };

    const headContainer = new THREE.Group();

    if (archetype === 'quadruped') {
        addBoxPart(group, 0.48, 0.42, 0.84, primary, 0, 0.48, 0);
        addBoxPart(group, 0.40, 0.24, 0.36, secondary, 0, 0.42, 0.30);
        headContainer.position.set(0, 0.74, 0.48);

        const fl = new THREE.Group(); fl.position.set(-0.15, 0.32, 0.28);
        addBoxPart(fl, 0.13, 0.32, 0.13, primary, 0, -0.16, 0);
        const fr = new THREE.Group(); fr.position.set(0.15, 0.32, 0.28);
        addBoxPart(fr, 0.13, 0.32, 0.13, primary, 0, -0.16, 0);
        const bl = new THREE.Group(); bl.position.set(-0.15, 0.32, -0.28);
        addBoxPart(bl, 0.13, 0.32, 0.13, primary, 0, -0.16, 0);
        const br = new THREE.Group(); br.position.set(0.15, 0.32, -0.28);
        addBoxPart(br, 0.13, 0.32, 0.13, primary, 0, -0.16, 0);
        group.add(fl, fr, bl, br);
        joints.flLeg = fl; joints.frLeg = fr; joints.blLeg = bl; joints.brLeg = br;

        const tail = new THREE.Group(); tail.position.set(0, 0.58, -0.42);
        addBoxPart(tail, 0.15, 0.15, 0.46, secondary, 0, 0.06, -0.20);
        group.add(tail);
        joints.tailPivot = tail;
    } else if (archetype === 'hopper') {
        addBoxPart(group, 0.46, 0.64, 0.52, primary, 0, 0.66, 0);
        addBoxPart(group, 0.30, 0.42, 0.14, secondary, 0, 0.64, 0.22);
        headContainer.position.set(0, 1.16, 0.12);

        addBoxPart(group, 0.11, 0.26, 0.16, primary, -0.24, 0.82, 0.24);
        addBoxPart(group, 0.11, 0.26, 0.16, primary, 0.24, 0.82, 0.24);

        const ll = new THREE.Group(); ll.position.set(-0.22, 0.38, 0);
        addBoxPart(ll, 0.16, 0.34, 0.22, primary, 0, -0.16, 0);
        addBoxPart(ll, 0.16, 0.08, 0.38, secondary, 0, -0.34, 0.10);
        const rl = new THREE.Group(); rl.position.set(0.22, 0.38, 0);
        addBoxPart(rl, 0.16, 0.34, 0.22, primary, 0, -0.16, 0);
        addBoxPart(rl, 0.16, 0.08, 0.38, secondary, 0, -0.34, 0.10);
        group.add(ll, rl);
        joints.leftLeg = ll; joints.rightLeg = rl;

        const tail = new THREE.Group(); tail.position.set(0, 0.40, -0.26);
        addBoxPart(tail, 0.18, 0.18, 0.78, secondary, 0, -0.08, -0.36);
        group.add(tail);
        joints.tailPivot = tail;
    } else if (archetype === 'flyer') {
        addBoxPart(group, 0.46, 0.42, 0.72, primary, 0, 0.55, 0);
        addBoxPart(group, 0.34, 0.24, 0.42, secondary, 0, 0.46, 0.10);
        headContainer.position.set(0, 0.84, 0.38);

        const lw = new THREE.Group(); lw.position.set(-0.23, 0.68, 0);
        addBoxPart(lw, 0.88, 0.08, 0.44, secondary, -0.44, 0, 0);
        const rw = new THREE.Group(); rw.position.set(0.23, 0.68, 0);
        addBoxPart(rw, 0.88, 0.08, 0.44, secondary, 0.44, 0, 0);
        group.add(lw, rw);
        joints.leftWing = lw; joints.rightWing = rw;

        const tail = new THREE.Group(); tail.position.set(0, 0.54, -0.36);
        addBoxPart(tail, 0.28, 0.08, 0.52, secondary, 0, 0, -0.24);
        group.add(tail);
        joints.tailPivot = tail;
    } else {
        addBoxPart(group, 0.58, 0.70, 0.32, primary, 0, 0.96, 0);
        addBoxPart(group, 0.16, 0.44, 0.05, secondary, 0, 0.98, 0.17);
        headContainer.position.set(0, 1.56, 0);

        const la = new THREE.Group(); la.position.set(-0.39, 1.24, 0);
        addBoxPart(la, 0.18, 0.58, 0.20, primary, 0, -0.26, 0);
        const ra = new THREE.Group(); ra.position.set(0.39, 1.24, 0);
        addBoxPart(ra, 0.18, 0.58, 0.20, primary, 0, -0.26, 0);
        group.add(la, ra);
        joints.leftArm = la; joints.rightArm = ra;

        const ll = new THREE.Group(); ll.position.set(-0.16, 0.62, 0);
        addBoxPart(ll, 0.22, 0.56, 0.24, secondary, 0, -0.28, 0);
        const rl = new THREE.Group(); rl.position.set(0.16, 0.62, 0);
        addBoxPart(rl, 0.22, 0.56, 0.24, secondary, 0, -0.28, 0);
        group.add(ll, rl);
        joints.leftLeg = ll; joints.rightLeg = rl;
    }

    const sideMat = new THREE.MeshLambertMaterial({ color: primary });
    const frontMat = new THREE.MeshLambertMaterial({
        map: createPixelFaceTexture(spec.facePixels, primary, eyeCol)
    });
    const headMats = [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat];
    const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.46), headMats);
    headContainer.add(headBox);

    if (headStyle === 'dog') {
        addBoxPart(headContainer, 0.24, 0.18, 0.24, secondary, 0, -0.08, 0.30);
        addBoxPart(headContainer, 0.09, 0.24, 0.16, secondary, -0.27, -0.02, 0.02);
        addBoxPart(headContainer, 0.09, 0.24, 0.16, secondary, 0.27, -0.02, 0.02);
    } else if (headStyle === 'fox') {
        addBoxPart(headContainer, 0.22, 0.16, 0.28, secondary, 0, -0.08, 0.32);
        addBoxPart(headContainer, 0.12, 0.22, 0.10, secondary, -0.15, 0.32, 0.02);
        addBoxPart(headContainer, 0.12, 0.22, 0.10, secondary, 0.15, 0.32, 0.02);
    } else if (headStyle === 'kangaroo') {
        addBoxPart(headContainer, 0.20, 0.16, 0.24, secondary, 0, -0.08, 0.30);
        addBoxPart(headContainer, 0.09, 0.32, 0.09, primary, -0.12, 0.36, -0.02);
        addBoxPart(headContainer, 0.09, 0.32, 0.09, primary, 0.12, 0.36, -0.02);
    } else if (headStyle === 'bird') {
        addBoxPart(headContainer, 0.14, 0.12, 0.24, '#f59e0b', 0, -0.04, 0.32);
        addBoxPart(headContainer, 0.08, 0.24, 0.22, secondary, 0, 0.32, 0.02);
    } else if (headStyle === 'dragon') {
        addBoxPart(headContainer, 0.30, 0.20, 0.32, primary, 0, -0.06, 0.34);
        addBoxPart(headContainer, 0.09, 0.26, 0.10, secondary, -0.15, 0.32, -0.08);
        addBoxPart(headContainer, 0.09, 0.26, 0.10, secondary, 0.15, 0.32, -0.08);
    } else if (headStyle === 'robot') {
        addBoxPart(headContainer, 0.52, 0.14, 0.08, '#38bdf8', 0, 0.04, 0.24);
        addBoxPart(headContainer, 0.06, 0.24, 0.06, secondary, 0, 0.34, 0);
    } else {
        addBoxPart(headContainer, 0.51, 0.14, 0.50, secondary, 0, 0.24, -0.01);
    }
    group.add(headContainer);

    if (accessory === 'crown') {
        addBoxPart(headContainer, 0.44, 0.14, 0.44, '#facc15', 0, 0.30, 0);
        addBoxPart(headContainer, 0.10, 0.10, 0.10, '#ef4444', 0, 0.38, 0.18);
    } else if (accessory === 'wizard_hat') {
        addBoxPart(headContainer, 0.68, 0.06, 0.68, '#6d28d9', 0, 0.26, 0);
        addBoxPart(headContainer, 0.42, 0.24, 0.42, '#7c3aed', 0, 0.40, 0);
        addBoxPart(headContainer, 0.24, 0.24, 0.24, '#8b5cf6', 0, 0.62, 0);
    } else if (accessory === 'jetpack') {
        addBoxPart(group, 0.36, 0.48, 0.22, '#94a3b8', 0, 0.96, -0.26);
        addBoxPart(group, 0.12, 0.16, 0.12, '#ef4444', -0.10, 0.66, -0.26);
        addBoxPart(group, 0.12, 0.16, 0.12, '#ef4444', 0.10, 0.66, -0.26);
    } else if (accessory === 'baton' && joints.rightArm) {
        addBoxPart(joints.rightArm, 0.04, 0.04, 0.48, '#ffffff', 0, -0.50, 0.22);
    } else if (accessory === 'guitar' && joints.rightArm) {
        addBoxPart(joints.rightArm, 0.12, 0.36, 0.44, '#d97706', 0.08, -0.44, 0.22);
        addBoxPart(joints.rightArm, 0.06, 0.08, 0.56, '#78350f', 0.08, -0.34, 0.56);
    }

    if (includeBadge) {
        const subText = spec.ownerName ? `Built by ${spec.ownerName}` : 'Custom Companion';
        const badgeTex = createFloatingLabelTexture(spec.name || 'Campus Companion', '#f472b6', '#ffffff', subText);
        const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true });
        const badge = new THREE.Sprite(badgeMat);
        badge.position.set(0, archetype === 'biped' ? 2.35 : 1.75, 0);
        badge.scale.set(2.3, 0.60, 1);
        group.add(badge);
    }

    return { group, joints };
}

// ==========================================
// CAMPUS CHARACTERS, ANIMALS, CROCODILES & DRAGON
// ==========================================
function buildCampusNpcGroup(npc) {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshLambertMaterial({ color: npc.skinColor || 0xf1c27d });
    const shirtMat = new THREE.MeshLambertMaterial({ color: npc.shirtColor || 0x1d4ed8 });
    const pantsMat = new THREE.MeshLambertMaterial({ color: npc.pantsColor || 0x1e293b });
    const hairMat = new THREE.MeshLambertMaterial({ color: npc.hairColor || 0x3f2305 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
    const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const shoeMat = new THREE.MeshLambertMaterial({ color: 0x111827 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.30), shirtMat);
    torso.position.set(0, 0.96, 0);
    group.add(torso);

    const tie = new THREE.Mesh(
        new THREE.BoxGeometry(0.10, 0.42, 0.04),
        new THREE.MeshLambertMaterial({ color: npc.accentColor || 0xfacc15 })
    );
    tie.position.set(0, 0.98, 0.16);
    group.add(tie);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), skinMat);
    head.position.set(0, 1.56, 0);
    group.add(head);

    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.52), hairMat);
    hairTop.position.set(0, 1.78, 0);
    group.add(hairTop);

    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.12), hairMat);
    hairBack.position.set(0, 1.60, -0.22);
    group.add(hairBack);

    const leftEyeW = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.03), eyeWhiteMat);
    leftEyeW.position.set(-0.11, 1.57, 0.245);
    const leftPupil = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.04), eyeMat);
    leftPupil.position.set(-0.11, 1.57, 0.25);

    const rightEyeW = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.08, 0.03), eyeWhiteMat);
    rightEyeW.position.set(0.11, 1.57, 0.245);
    const rightPupil = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.04), eyeMat);
    rightPupil.position.set(0.11, 1.57, 0.25);
    group.add(leftEyeW, leftPupil, rightEyeW, rightPupil);

    const leftArmPivot = new THREE.Group();
    leftArmPivot.position.set(-0.38, 1.24, 0);
    const leftSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.20), shirtMat);
    leftSleeve.position.set(0, -0.14, 0);
    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.18), skinMat);
    leftHand.position.set(0, -0.42, 0);
    leftArmPivot.add(leftSleeve, leftHand);
    group.add(leftArmPivot);

    const rightArmPivot = new THREE.Group();
    rightArmPivot.position.set(0.38, 1.24, 0);
    const rightSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.32, 0.20), shirtMat);
    rightSleeve.position.set(0, -0.14, 0);
    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.18), skinMat);
    rightHand.position.set(0, -0.42, 0);
    rightArmPivot.add(rightSleeve, rightHand);

    if (npc.prop === 'baton') {
        const baton = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.45), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        baton.position.set(0, -0.52, 0.22);
        rightArmPivot.add(baton);
    } else if (npc.prop === 'guitar') {
        const guitarBody = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 0.44), new THREE.MeshLambertMaterial({ color: 0xd97706 }));
        guitarBody.position.set(0.08, -0.45, 0.22);
        const guitarNeck = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.55), new THREE.MeshLambertMaterial({ color: 0x78350f }));
        guitarNeck.position.set(0.08, -0.35, 0.56);
        rightArmPivot.add(guitarBody, guitarNeck);
    }
    group.add(rightArmPivot);

    const leftLegPivot = new THREE.Group();
    leftLegPivot.position.set(-0.15, 0.62, 0);
    const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.52, 0.24), pantsMat);
    leftLeg.position.set(0, -0.26, 0);
    const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.12, 0.30), shoeMat);
    leftShoe.position.set(0, -0.56, 0.03);
    leftLegPivot.add(leftLeg, leftShoe);
    group.add(leftLegPivot);

    const rightLegPivot = new THREE.Group();
    rightLegPivot.position.set(0.15, 0.62, 0);
    const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.52, 0.24), pantsMat);
    rightLeg.position.set(0, -0.26, 0);
    const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.12, 0.30), shoeMat);
    rightShoe.position.set(0, -0.56, 0.03);
    rightLegPivot.add(rightLeg, rightShoe);
    group.add(rightLegPivot);

    const badgeTex = createFloatingLabelTexture(npc.name, '#facc15', '#ffffff', npc.role);
    const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true });
    const badge = new THREE.Sprite(badgeMat);
    badge.position.set(0, 2.25, 0);
    badge.scale.set(2.2, 0.58, 1);
    group.add(badge);

    return { group, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot };
}

function buildAnimalGroup(animal) {
    const group = new THREE.Group();
    const species = animal.species || 'dog';

    if (species === 'cockatoo') {
        addBoxPart(group, 0.30, 0.34, 0.42, 0xf8fafc, 0, 0.35, 0);
        addBoxPart(group, 0.24, 0.24, 0.24, 0xffffff, 0, 0.58, 0.16);
        addBoxPart(group, 0.08, 0.22, 0.20, 0xfacc15, 0, 0.74, 0.10);
        addBoxPart(group, 0.08, 0.10, 0.12, 0x1e293b, 0, 0.54, 0.31);
        addBoxPart(group, 0.04, 0.04, 0.04, 0x0f172a, -0.12, 0.60, 0.20);
        addBoxPart(group, 0.04, 0.04, 0.04, 0x0f172a, 0.12, 0.60, 0.20);
        addBoxPart(group, 0.18, 0.06, 0.34, 0xfef08a, 0, 0.26, -0.34);

        const leftWing = new THREE.Group();
        leftWing.position.set(-0.16, 0.44, 0);
        addBoxPart(leftWing, 0.56, 0.05, 0.28, 0xf1f5f9, -0.28, 0, 0);
        group.add(leftWing);

        const rightWing = new THREE.Group();
        rightWing.position.set(0.16, 0.44, 0);
        addBoxPart(rightWing, 0.56, 0.05, 0.28, 0xf1f5f9, 0.28, 0, 0);
        group.add(rightWing);

        return { group, species, leftWing, rightWing };
    }

    if (species === 'kangaroo') {
        addBoxPart(group, 0.44, 0.62, 0.50, 0x9ca3af, 0, 0.66, 0);
        addBoxPart(group, 0.28, 0.24, 0.34, 0xd1d5db, 0, 0.60, 0.12);
        addBoxPart(group, 0.30, 0.32, 0.36, 0x9ca3af, 0, 1.12, 0.16);
        addBoxPart(group, 0.18, 0.16, 0.20, 0x6b7280, 0, 1.06, 0.38);
        addBoxPart(group, 0.08, 0.28, 0.08, 0x9ca3af, -0.10, 1.38, 0.12);
        addBoxPart(group, 0.08, 0.28, 0.08, 0x9ca3af, 0.10, 1.38, 0.12);
        addBoxPart(group, 0.05, 0.05, 0.05, 0x0f172a, -0.15, 1.15, 0.24);
        addBoxPart(group, 0.05, 0.05, 0.05, 0x0f172a, 0.15, 1.15, 0.24);
        addBoxPart(group, 0.10, 0.24, 0.14, 0x6b7280, -0.22, 0.82, 0.26);
        addBoxPart(group, 0.10, 0.24, 0.14, 0x6b7280, 0.22, 0.82, 0.26);
        addBoxPart(group, 0.16, 0.38, 0.22, 0x6b7280, -0.22, 0.24, -0.02);
        addBoxPart(group, 0.16, 0.38, 0.22, 0x6b7280, 0.22, 0.24, -0.02);
        addBoxPart(group, 0.16, 0.08, 0.38, 0x4b5563, -0.22, 0.04, 0.12);
        addBoxPart(group, 0.16, 0.08, 0.38, 0x4b5563, 0.22, 0.04, 0.12);

        const tailPivot = new THREE.Group();
        tailPivot.position.set(0, 0.38, -0.24);
        addBoxPart(tailPivot, 0.18, 0.18, 0.78, 0x6b7280, 0, -0.10, -0.38);
        group.add(tailPivot);

        return { group, species, tailPivot };
    }

    const isFox = species === 'fox';
    const bodyCol = isFox ? 0xea580c : 0xf59e0b;
    const chestCol = isFox ? 0xf8fafc : 0xfde68a;
    const earCol = isFox ? 0x1e293b : 0xb45309;

    addBoxPart(group, 0.44, 0.38, 0.78, bodyCol, 0, 0.44, 0);
    addBoxPart(group, 0.38, 0.26, 0.30, chestCol, 0, 0.40, 0.30);
    addBoxPart(group, 0.38, 0.34, 0.36, bodyCol, 0, 0.68, 0.46);
    addBoxPart(group, 0.22, 0.18, 0.24, chestCol, 0, 0.60, 0.68);
    addBoxPart(group, 0.08, 0.07, 0.06, 0x0f172a, 0, 0.65, 0.80);
    addBoxPart(group, 0.05, 0.05, 0.04, 0x0f172a, -0.14, 0.72, 0.64);
    addBoxPart(group, 0.05, 0.05, 0.04, 0x0f172a, 0.14, 0.72, 0.64);

    if (isFox) {
        addBoxPart(group, 0.10, 0.18, 0.08, earCol, -0.13, 0.92, 0.42);
        addBoxPart(group, 0.10, 0.18, 0.08, earCol, 0.13, 0.92, 0.42);
    } else {
        addBoxPart(group, 0.08, 0.22, 0.14, earCol, -0.22, 0.66, 0.44);
        addBoxPart(group, 0.08, 0.22, 0.14, earCol, 0.22, 0.66, 0.44);
    }

    const flLeg = new THREE.Group(); flLeg.position.set(-0.14, 0.30, 0.26);
    addBoxPart(flLeg, 0.12, 0.30, 0.12, bodyCol, 0, -0.15, 0);
    const frLeg = new THREE.Group(); frLeg.position.set(0.14, 0.30, 0.26);
    addBoxPart(frLeg, 0.12, 0.30, 0.12, bodyCol, 0, -0.15, 0);
    const blLeg = new THREE.Group(); blLeg.position.set(-0.14, 0.30, -0.26);
    addBoxPart(blLeg, 0.12, 0.30, 0.12, bodyCol, 0, -0.15, 0);
    const brLeg = new THREE.Group(); brLeg.position.set(0.14, 0.30, -0.26);
    addBoxPart(brLeg, 0.12, 0.30, 0.12, bodyCol, 0, -0.15, 0);
    group.add(flLeg, frLeg, blLeg, brLeg);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.54, -0.38);
    addBoxPart(tailPivot, 0.14, 0.14, 0.44, bodyCol, 0, 0.06, -0.20);
    if (isFox) addBoxPart(tailPivot, 0.15, 0.15, 0.16, 0xffffff, 0, 0.08, -0.44);
    group.add(tailPivot);

    return { group, species, flLeg, frLeg, blLeg, brLeg, tailPivot };
}

function buildCrocodileGroup(croc) {
    const group = new THREE.Group();
    const mainGreen = 0x15803d;
    const darkArmor = 0x14532d;
    const bellyTan = 0xa3e635;

    addBoxPart(group, 0.72, 0.30, 1.35, mainGreen, 0, 0.24, 0);
    addBoxPart(group, 0.62, 0.10, 1.25, bellyTan, 0, 0.09, 0);

    for (let z = -0.48; z <= 0.48; z += 0.24) {
        addBoxPart(group, 0.14, 0.10, 0.14, darkArmor, -0.16, 0.42, z);
        addBoxPart(group, 0.14, 0.10, 0.14, darkArmor, 0.16, 0.42, z);
    }

    addBoxPart(group, 0.56, 0.28, 0.48, mainGreen, 0, 0.28, 0.82);
    addBoxPart(group, 0.12, 0.12, 0.12, 0xfacc15, -0.22, 0.44, 0.76);
    addBoxPart(group, 0.12, 0.12, 0.12, 0xfacc15, 0.22, 0.44, 0.76);
    addBoxPart(group, 0.05, 0.09, 0.05, 0x0f172a, -0.24, 0.44, 0.80);
    addBoxPart(group, 0.05, 0.09, 0.05, 0x0f172a, 0.24, 0.44, 0.80);

    const upperJaw = new THREE.Group();
    upperJaw.position.set(0, 0.26, 1.04);
    addBoxPart(upperJaw, 0.42, 0.14, 0.78, mainGreen, 0, 0.04, 0.38);
    addBoxPart(upperJaw, 0.07, 0.05, 0.07, darkArmor, -0.11, 0.12, 0.68);
    addBoxPart(upperJaw, 0.07, 0.05, 0.07, darkArmor, 0.11, 0.12, 0.68);
    for (let tz = 0.12; tz <= 0.68; tz += 0.18) {
        addBoxPart(upperJaw, 0.05, 0.07, 0.05, 0xffffff, -0.18, -0.05, tz);
        addBoxPart(upperJaw, 0.05, 0.07, 0.05, 0xffffff, 0.18, -0.05, tz);
    }
    group.add(upperJaw);
    addBoxPart(group, 0.38, 0.10, 0.74, bellyTan, 0, 0.14, 1.40);

    const flLeg = addBoxPart(group, 0.34, 0.14, 0.22, darkArmor, -0.48, 0.14, 0.42);
    const frLeg = addBoxPart(group, 0.34, 0.14, 0.22, darkArmor, 0.48, 0.14, 0.42);
    const blLeg = addBoxPart(group, 0.34, 0.14, 0.22, darkArmor, -0.48, 0.14, -0.42);
    const brLeg = addBoxPart(group, 0.34, 0.14, 0.22, darkArmor, 0.48, 0.14, -0.42);

    const tailBase = new THREE.Group();
    tailBase.position.set(0, 0.22, -0.68);
    addBoxPart(tailBase, 0.50, 0.24, 0.75, mainGreen, 0, 0, -0.36);
    addBoxPart(tailBase, 0.12, 0.10, 0.14, darkArmor, 0, 0.15, -0.36);

    const tailTip = new THREE.Group();
    tailTip.position.set(0, 0, -0.74);
    addBoxPart(tailTip, 0.30, 0.18, 0.80, darkArmor, 0, -0.02, -0.38);
    tailBase.add(tailTip);
    group.add(tailBase);

    const badgeTex = createFloatingLabelTexture(croc.name || 'River Crocodile', '#22c55e', '#bef264');
    const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true });
    const badge = new THREE.Sprite(badgeMat);
    badge.position.set(0, 1.05, 0);
    badge.scale.set(1.9, 0.42, 1);
    group.add(badge);

    return { group, upperJaw, tailBase, tailTip, flLeg, frLeg, blLeg, brLeg };
}

function buildDragonGroup(name) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xb91c1c });
    const wingMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 1.8), bodyMat);
    torso.position.set(0, 0.4, 0);
    group.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 0.85), bodyMat);
    head.position.set(0, 0.85, 1.15);
    group.add(head);

    const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.9), wingMat);
    leftWing.position.set(-1.15, 0.65, 0.1);
    group.add(leftWing);

    const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.9), wingMat);
    rightWing.position.set(1.15, 0.65, 0.1);
    group.add(rightWing);

    const badgeTex = createFloatingLabelTexture(`🐉 ${name || 'Dragon'}`, '#f97316', '#facc15');
    const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true });
    const badge = new THREE.Sprite(badgeMat);
    badge.position.set(0, 1.65, 0);
    badge.scale.set(2.2, 0.55, 1);
    group.add(badge);

    return { group, leftWing, rightWing };
}

export function initAvatarSprites(scene) {
    disposeAvatarSprites(scene);
}

export function updateAvatarSprites(scene, dt = 0.016) {
    if (!scene) return;
    void dt;

    // 1. Remote Student Builders
    const activeIds = new Set(Object.keys(ncState.remotePlayers || {}));
    for (const [pid, entry] of avatarMeshes.entries()) {
        if (!activeIds.has(pid)) {
            disposeGroupResources(scene, entry.group);
            avatarMeshes.delete(pid);
        }
    }

    for (const [pid, pData] of Object.entries(ncState.remotePlayers || {})) {
        const cleanName = String(pData.name || 'Builder').slice(0, 14);
        const cleanAvatar = pData.avatar || '🏃';

        let entry = avatarMeshes.get(pid);
        if (!entry) {
            const group = new THREE.Group();
            const bodyGeo = new THREE.BoxGeometry(0.6, 1.4, 0.6);
            const bodyMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
            const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
            bodyMesh.position.y = 0.7;
            group.add(bodyMesh);

            const spriteMat = new THREE.SpriteMaterial({
                map: createAvatarBadgeTexture(cleanName, cleanAvatar),
                transparent: true
            });
            const sprite = new THREE.Sprite(spriteMat);
            sprite.position.set(0, 2.05, 0);
            sprite.scale.set(1.8, 0.9, 1);
            group.add(sprite);

            scene.add(group);
            entry = { group, spriteMat, name: cleanName, avatar: cleanAvatar };
            avatarMeshes.set(pid, entry);
        } else if (entry.name !== cleanName || entry.avatar !== cleanAvatar) {
            entry.spriteMat.map?.dispose();
            entry.spriteMat.map = createAvatarBadgeTexture(cleanName, cleanAvatar);
            entry.spriteMat.needsUpdate = true;
            entry.name = cleanName;
            entry.avatar = cleanAvatar;
        }

        entry.group.position.set(Number(pData.x || 0), Number(pData.y || 1), Number(pData.z || 0));
        entry.group.rotation.y = Number(pData.yaw || 0);
    }

    // 2. Dragons
    const list = Array.isArray(ncState.creatures) ? ncState.creatures : [];
    const activeCreatureIds = new Set(list.map(c => c.id));
    for (const [cid, cEntry] of creatureMeshes.entries()) {
        if (!activeCreatureIds.has(cid)) {
            disposeGroupResources(scene, cEntry.group);
            creatureMeshes.delete(cid);
        }
    }

    for (const c of list) {
        let cEntry = creatureMeshes.get(c.id);
        if (!cEntry) {
            cEntry = buildDragonGroup(c.name);
            scene.add(cEntry.group);
            creatureMeshes.set(c.id, cEntry);
        }
        cEntry.group.position.set(c.x, c.y, c.z);
        cEntry.group.rotation.y = c.yaw;
        const flap = Math.sin((c.phase || 0) * 3.0) * 0.45;
        cEntry.leftWing.rotation.z = flap;
        cEntry.rightWing.rotation.z = -flap;
    }

    // 3. Roaming Campus Characters (NPCs)
    const npcs = Array.isArray(ncState.npcs) ? ncState.npcs : [];
    const activeNpcIds = new Set(npcs.map(n => n.id));
    for (const [nid, nEntry] of npcMeshes.entries()) {
        if (!activeNpcIds.has(nid)) {
            disposeGroupResources(scene, nEntry.group);
            npcMeshes.delete(nid);
        }
    }

    for (const npc of npcs) {
        let nEntry = npcMeshes.get(npc.id);
        if (!nEntry) {
            nEntry = buildCampusNpcGroup(npc);
            scene.add(nEntry.group);
            npcMeshes.set(npc.id, nEntry);
        }
        nEntry.group.position.set(npc.x, npc.y, npc.z);
        nEntry.group.rotation.y = npc.yaw;

        const stride = Math.sin(npc.walkPhase || 0) * 0.55;
        nEntry.leftLegPivot.rotation.x = stride;
        nEntry.rightLegPivot.rotation.x = -stride;
        nEntry.leftArmPivot.rotation.x = -stride * 0.8;
        nEntry.rightArmPivot.rotation.x = stride * 0.8;
    }

    // 4. Roaming Campus Animals
    const animals = Array.isArray(ncState.animals) ? ncState.animals : [];
    const activeAnimalIds = new Set(animals.map(a => a.id));
    for (const [aid, aEntry] of animalMeshes.entries()) {
        if (!activeAnimalIds.has(aid)) {
            disposeGroupResources(scene, aEntry.group);
            animalMeshes.delete(aid);
        }
    }

    for (const animal of animals) {
        let aEntry = animalMeshes.get(animal.id);
        if (!aEntry) {
            aEntry = buildAnimalGroup(animal);
            scene.add(aEntry.group);
            animalMeshes.set(animal.id, aEntry);
        }
        aEntry.group.position.set(animal.x, animal.y, animal.z);
        aEntry.group.rotation.y = animal.yaw;

        const p = animal.walkPhase || 0;
        if (aEntry.species === 'cockatoo') {
            const flap = Math.sin(p * 2.6) * 0.65;
            aEntry.leftWing.rotation.z = flap;
            aEntry.rightWing.rotation.z = -flap;
        } else if (aEntry.species === 'kangaroo') {
            aEntry.tailPivot.rotation.x = Math.sin(p) * 0.18;
        } else {
            const trot = Math.sin(p) * 0.55;
            aEntry.flLeg.rotation.x = trot;
            aEntry.brLeg.rotation.x = trot;
            aEntry.frLeg.rotation.x = -trot;
            aEntry.blLeg.rotation.x = -trot;
            aEntry.tailPivot.rotation.y = Math.sin(p * 2.2) * 0.55;
        }
    }

    // 5. River Crocodiles
    const crocs = Array.isArray(ncState.crocodiles) ? ncState.crocodiles : [];
    const activeCrocIds = new Set(crocs.map(cr => cr.id));
    for (const [crId, crEntry] of crocodileMeshes.entries()) {
        if (!activeCrocIds.has(crId)) {
            disposeGroupResources(scene, crEntry.group);
            crocodileMeshes.delete(crId);
        }
    }

    for (const croc of crocs) {
        let crEntry = crocodileMeshes.get(croc.id);
        if (!crEntry) {
            crEntry = buildCrocodileGroup(croc);
            scene.add(crEntry.group);
            crocodileMeshes.set(croc.id, crEntry);
        }
        crEntry.group.position.set(croc.x, croc.y, croc.z);
        crEntry.group.rotation.y = croc.yaw;

        const swim = croc.swimPhase || 0;
        crEntry.tailBase.rotation.y = Math.sin(swim) * 0.35;
        crEntry.tailTip.rotation.y = Math.sin(swim - 0.8) * 0.45;
        crEntry.flLeg.rotation.y = Math.sin(swim) * 0.3;
        crEntry.frLeg.rotation.y = -Math.sin(swim) * 0.3;
        crEntry.blLeg.rotation.y = -Math.sin(swim) * 0.3;
        crEntry.brLeg.rotation.y = Math.sin(swim) * 0.3;

        const jawOpen = Math.max(0, Math.sin(swim * 0.45)) * 0.28;
        crEntry.upperJaw.rotation.x = -jawOpen;
    }

    // 6. Custom Student-Built Roaming Characters & Animals
    const customMap = ncState.customSprites || {};
    const activeCustomIds = new Set(Object.keys(customMap));
    for (const [csId, csEntry] of customSpriteMeshes.entries()) {
        if (!activeCustomIds.has(csId)) {
            disposeGroupResources(scene, csEntry.group);
            customSpriteMeshes.delete(csId);
        }
    }

    for (const [csId, spec] of Object.entries(customMap)) {
        if (!spec) continue;
        let csEntry = customSpriteMeshes.get(csId);
        if (!csEntry) {
            csEntry = buildCustomSpriteGroup(spec, true);
            scene.add(csEntry.group);
            customSpriteMeshes.set(csId, csEntry);
        }

        csEntry.group.position.set(Number(spec.x || 12), Number(spec.y || 2), Number(spec.z || 2));
        csEntry.group.rotation.y = Number(spec.yaw || 0);

        const wp = spec.walkPhase || 0;
        const j = csEntry.joints;
        if (j.archetype === 'quadruped') {
            const trot = Math.sin(wp) * 0.55;
            if (j.flLeg) j.flLeg.rotation.x = trot;
            if (j.brLeg) j.brLeg.rotation.x = trot;
            if (j.frLeg) j.frLeg.rotation.x = -trot;
            if (j.blLeg) j.blLeg.rotation.x = -trot;
            if (j.tailPivot) j.tailPivot.rotation.y = Math.sin(wp * 2.2) * 0.55;
        } else if (j.archetype === 'hopper') {
            if (j.tailPivot) j.tailPivot.rotation.x = Math.sin(wp) * 0.20;
        } else if (j.archetype === 'flyer') {
            const flap = Math.sin(wp * 2.4) * 0.65;
            if (j.leftWing) j.leftWing.rotation.z = flap;
            if (j.rightWing) j.rightWing.rotation.z = -flap;
            if (j.tailPivot) j.tailPivot.rotation.x = Math.sin(wp) * 0.15;
        } else {
            const stride = Math.sin(wp) * 0.55;
            if (j.leftLeg) j.leftLeg.rotation.x = stride;
            if (j.rightLeg) j.rightLeg.rotation.x = -stride;
            if (j.leftArm) j.leftArm.rotation.x = -stride * 0.8;
            if (j.rightArm) j.rightArm.rotation.x = stride * 0.8;
        }
    }

    // 7. Tier 2: Villager Music Traders
    const traders = Array.isArray(ncState.villagerTraders) ? ncState.villagerTraders : [];
    const activeTraderIds = new Set(traders.map(t => t.id));
    for (const [tid, tEntry] of villagerTraderMeshes.entries()) {
        if (!activeTraderIds.has(tid)) {
            disposeGroupResources(scene, tEntry.group);
            villagerTraderMeshes.delete(tid);
        }
    }
    for (const tr of traders) {
        let tEntry = villagerTraderMeshes.get(tr.id);
        if (!tEntry) {
            tEntry = buildVillagerTraderGroup(tr);
            scene.add(tEntry.group);
            villagerTraderMeshes.set(tr.id, tEntry);
        }
        tEntry.group.position.set(tr.x, tr.y || 2, tr.z);
        tEntry.group.rotation.y = tr.yaw || 0;
    }

    // 8. Tier 2: Hostile Night Raid Monsters
    const monsters = Array.isArray(ncState.raidMonsters) ? ncState.raidMonsters : [];
    const activeMonsterIds = new Set(monsters.map(m => m.id));
    for (const [mid, mEntry] of raidMonsterMeshes.entries()) {
        if (!activeMonsterIds.has(mid)) {
            disposeGroupResources(scene, mEntry.group);
            raidMonsterMeshes.delete(mid);
        }
    }
    for (const m of monsters) {
        let mEntry = raidMonsterMeshes.get(m.id);
        if (!mEntry) {
            mEntry = buildRaidMonsterGroup(m);
            scene.add(mEntry.group);
            raidMonsterMeshes.set(m.id, mEntry);
        }
        mEntry.group.position.set(m.x, m.y || 2, m.z);
        mEntry.group.rotation.y = m.yaw || 0;
        const stride = Math.sin(m.walkPhase || 0) * 0.55;
        mEntry.leftLeg.rotation.x = stride;
        mEntry.rightLeg.rotation.x = -stride;
    }
}

export function disposeAvatarSprites(scene) {
    for (const entry of avatarMeshes.values()) disposeGroupResources(scene, entry.group);
    avatarMeshes.clear();

    for (const cEntry of creatureMeshes.values()) disposeGroupResources(scene, cEntry.group);
    creatureMeshes.clear();

    for (const nEntry of npcMeshes.values()) disposeGroupResources(scene, nEntry.group);
    npcMeshes.clear();

    for (const aEntry of animalMeshes.values()) disposeGroupResources(scene, aEntry.group);
    animalMeshes.clear();

    for (const crEntry of crocodileMeshes.values()) disposeGroupResources(scene, crEntry.group);
    crocodileMeshes.clear();

    for (const csEntry of customSpriteMeshes.values()) disposeGroupResources(scene, csEntry.group);
    customSpriteMeshes.clear();

    for (const tEntry of villagerTraderMeshes.values()) disposeGroupResources(scene, tEntry.group);
    villagerTraderMeshes.clear();

    for (const mEntry of raidMonsterMeshes.values()) disposeGroupResources(scene, mEntry.group);
    raidMonsterMeshes.clear();
}
