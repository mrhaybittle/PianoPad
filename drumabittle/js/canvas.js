import { state } from './state.js';
import { DRUM_KIT } from './constants.js';

const canvas = document.getElementById('sheet-canvas');
const ctx = canvas.getContext('2d');

// Preload Composer Head Cutout (checks images/composer-head.png first, falls back to root composer-head.png)
const composerHeadImg = new Image();
composerHeadImg.src = 'images/composer-head.png';
composerHeadImg.onload = () => {
    if (state.isComposeMode) drawSheetMusic(0);
};
composerHeadImg.onerror = () => {
    if (!composerHeadImg.dataset.retried) {
        composerHeadImg.dataset.retried = 'true';
        composerHeadImg.src = 'composer-head.png';
    }
};

export function resizeCanvas() {
    canvas.width = canvas.parentElement.clientWidth;
    canvas.height = canvas.parentElement.clientHeight;
}

function drawNotationHead(context, x, y, headType, color) {
    context.save();
    context.fillStyle = color;
    context.strokeStyle = color;
    context.lineWidth = 2.5;

    if (headType === 'note') {
        context.beginPath();
        context.ellipse(x, y, 6.5, 5, -0.2, 0, Math.PI * 2);
        context.fill();
    } else if (headType === 'diamond') {
        context.beginPath();
        context.moveTo(x, y - 6);
        context.lineTo(x + 7, y);
        context.lineTo(x, y + 6);
        context.lineTo(x - 7, y);
        context.closePath();
        context.fill();
    } else if (headType === 'cross' || headType === 'crossStem') {
        context.beginPath();
        context.moveTo(x - 5, y - 5);
        context.lineTo(x + 5, y + 5);
        context.moveTo(x + 5, y - 5);
        context.lineTo(x - 5, y + 5);
        context.stroke();
    } else if (headType === 'circleCross') {
        context.beginPath();
        context.arc(x, y, 6, 0, Math.PI * 2);
        context.stroke();
        context.beginPath();
        context.moveTo(x - 4, y - 4);
        context.lineTo(x + 4, y + 4);
        context.moveTo(x + 4, y - 4);
        context.lineTo(x - 4, y + 4);
        context.stroke();
    }
    context.restore();
}

function drawSubdivisionFlags(context, stemX, stemTopY, step32, color) {
    // 0 flags = quarter note, 1 = 8th, 2 = 16th, 3 = 32nd note
    const flagCount = (step32 % 8 === 0) ? 0 : (step32 % 4 === 0) ? 1 : (step32 % 2 === 0) ? 2 : 3;
    if (flagCount === 0) return;

    context.save();
    context.strokeStyle = color;
    context.lineWidth = 1.8;
    for (let f = 0; f < flagCount; f++) {
        const fy = stemTopY + f * 4.5;
        context.beginPath();
        context.moveTo(stemX, fy);
        context.quadraticCurveTo(stemX + 8, fy + 2, stemX + 6, fy + 7);
        context.stroke();
    }
    context.restore();
}

function drawComposerMaestro(context, centerX, centerY) {
    context.save();

    // 1. Back Layer of Classical Powdered Wig (Rolled side curls behind ears)
    context.fillStyle = '#f1f5f9';
    context.strokeStyle = '#64748b';
    context.lineWidth = 1.6;

    [-25, 25].forEach(sideX => {
        [-4, 7, 18].forEach((offsetY, idx) => {
            context.beginPath();
            context.ellipse(
                centerX + sideX,
                centerY + offsetY,
                8.5 - idx * 0.5,
                6.5,
                sideX < 0 ? -0.2 : 0.2,
                0,
                Math.PI * 2
            );
            context.fill();
            context.stroke();
        });
    });

    // Black Velvet Wig Ribbon Tie at Bottom
    context.fillStyle = '#0f172a';
    context.beginPath();
    context.moveTo(centerX, centerY + 30);
    context.lineTo(centerX - 12, centerY + 39);
    context.lineTo(centerX - 8, centerY + 43);
    context.closePath();
    context.fill();

    context.beginPath();
    context.moveTo(centerX, centerY + 30);
    context.lineTo(centerX + 12, centerY + 39);
    context.lineTo(centerX + 8, centerY + 43);
    context.closePath();
    context.fill();

    // Classical White Ruffled Cravat / Collar
    context.fillStyle = '#ffffff';
    context.strokeStyle = '#94a3b8';
    context.lineWidth = 1.4;
    context.beginPath();
    context.moveTo(centerX - 14, centerY + 31);
    context.lineTo(centerX + 14, centerY + 31);
    context.lineTo(centerX + 18, centerY + 46);
    context.lineTo(centerX - 18, centerY + 46);
    context.closePath();
    context.fill();
    context.stroke();

    // 2. High-Resolution Cutout Photo of Your Head
    if (composerHeadImg.complete && composerHeadImg.naturalWidth > 0) {
        const aspect = composerHeadImg.naturalWidth / composerHeadImg.naturalHeight;
        const drawH = 56;
        const drawW = Math.min(54, drawH * aspect);
        context.drawImage(
            composerHeadImg,
            centerX - drawW / 2,
            centerY - drawH / 2 + 2,
            drawW,
            drawH
        );
    } else {
        // Fallback placeholder if image is still loading
        context.fillStyle = '#eab696';
        context.beginPath();
        context.ellipse(centerX, centerY + 2, 18, 24, 0, 0, Math.PI * 2);
        context.fill();
    }

    // 3. Top Front Pompadour / Powdered Wig Hairline (Sits naturally across top of forehead)
    context.fillStyle = '#f8fafc';
    context.strokeStyle = '#64748b';
    context.lineWidth = 1.6;
    context.beginPath();
    context.moveTo(centerX - 19, centerY - 8);
    context.quadraticCurveTo(centerX - 24, centerY - 26, centerX - 10, centerY - 30);
    context.quadraticCurveTo(centerX, centerY - 35, centerX + 10, centerY - 30);
    context.quadraticCurveTo(centerX + 24, centerY - 26, centerX + 19, centerY - 8);
    context.quadraticCurveTo(centerX + 12, centerY - 17, centerX, centerY - 15);
    context.quadraticCurveTo(centerX - 12, centerY - 17, centerX - 19, centerY - 8);
    context.closePath();
    context.fill();
    context.stroke();

    // Subtle Wig Curl Lines
    context.strokeStyle = '#cbd5e1';
    context.lineWidth = 1.2;
    context.beginPath();
    context.arc(centerX - 7, centerY - 22, 5, Math.PI, 0);
    context.arc(centerX + 7, centerY - 22, 5, Math.PI, 0);
    context.stroke();

    // "COMPOSER" Label Below Portrait
    context.fillStyle = '#d97706';
    context.font = '900 9px sans-serif';
    context.textAlign = 'center';
    context.fillText('COMPOSER', centerX, centerY + 56);

    context.restore();
}

export function drawSheetMusic(elapsedMs) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const centerY = canvas.height / 2;
    const lineSpacing = 14;

    if (state.isComposeMode) {
        const subs = state.composeSubdivisions || 16;
        const startX = 140;
        const endX = canvas.width - 60;
        const slotWidth = (endX - startX) / subs;

        // 5 Staff Lines
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        for (let i = -2; i <= 2; i++) {
            const y = centerY + i * lineSpacing;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }

        // Subdivision Grid Lines (16th or 32nd note columns)
        const beatStep = subs / 4;
        for (let s = 1; s < subs; s++) {
            const gx = startX + s * slotWidth;
            const isBeat = (s % beatStep === 0);
            const isSixteenth = (subs === 32 && s % 2 === 0);
            ctx.strokeStyle = isBeat ? '#cbd5e1' : (isSixteenth ? '#e2e8f0' : '#f1f5f9');
            ctx.lineWidth = isBeat ? 1.4 : 0.8;
            ctx.beginPath();
            ctx.moveTo(gx, centerY - 2.3 * lineSpacing);
            ctx.lineTo(gx, centerY + 2.3 * lineSpacing);
            ctx.stroke();
        }

        // Left & Right Barlines
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(startX, centerY - 2.5 * lineSpacing);
        ctx.lineTo(startX, centerY + 2.5 * lineSpacing);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(endX, centerY - 2.5 * lineSpacing);
        ctx.lineTo(endX, centerY + 2.5 * lineSpacing);
        ctx.stroke();

        // Percussion Clef
        ctx.fillStyle = '#334155';
        ctx.fillRect(34, centerY - 2 * lineSpacing, 4, lineSpacing * 4);
        ctx.fillRect(42, centerY - 2 * lineSpacing, 4, lineSpacing * 4);

        // Composer Portrait (You in a classical Mozart wig!) just before Bar 1
        drawComposerMaestro(ctx, 94, centerY);

        // Subdivision Mode Badge
        ctx.fillStyle = subs === 32 ? '#dc2626' : '#64748b';
        ctx.font = '800 11px sans-serif';
        ctx.fillText(
            subs === 32 ? 'GRID: 32ND-NOTE RESOLUTION (32 STEPS/BAR)' : 'GRID: 16TH-NOTE RESOLUTION (16 STEPS/BAR)',
            startX,
            centerY - 3.0 * lineSpacing
        );

        // Hover Slot Highlight
        if (state.hoverSlot >= 0 && state.hoverSlot < subs) {
            const hX = startX + state.hoverSlot * slotWidth;
            ctx.fillStyle = 'rgba(59, 130, 246, 0.15)';
            ctx.fillRect(hX, centerY - 3.5 * lineSpacing, slotWidth, lineSpacing * 7);
            ctx.strokeStyle = '#3b82f6';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(hX, centerY - 3.5 * lineSpacing, slotWidth, lineSpacing * 7);
        }

        // Composed / Recorded Hits
        state.customComposedHits.forEach((hit) => {
            const drum = DRUM_KIT.find(d => d.id === hit.drumId);
            if (!drum) return;

            const noteX = startX + hit.slot * slotWidth + slotWidth / 2;
            let noteY = centerY - (drum.lineIndex - 2.0) * lineSpacing;
            if (drum.lineIndex === -1) noteY = centerY + 3 * lineSpacing;

            const stemX = noteX + 5;
            const stemTopY = noteY - 28;

            ctx.strokeStyle = drum.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(stemX, noteY);
            ctx.lineTo(stemX, stemTopY);
            ctx.stroke();

            const step32 = subs === 32 ? hit.slot : hit.slot * 2;
            drawSubdivisionFlags(ctx, stemX, stemTopY, step32, drum.color);

            drawNotationHead(ctx, noteX, noteY, drum.head, drum.color);
        });
    } else {
        const hitLineX = 140;
        const pixelsPerMs = 0.35 * state.speedFactor;
        const barMs = state.activeConfig.barDurationMs;
        const barOffsetLeadMs = 120;

        // Highlight Fill Zones on Bars 4, 8, 12, 16
        if (state.isFillZoneMode) {
            for (let bar = 1; bar <= 16; bar++) {
                if (bar % 4 === 0) {
                    const startMs = ((bar - 1) * barMs) - barOffsetLeadMs;
                    const endMs = (bar * barMs) - barOffsetLeadMs;
                    const x1 = hitLineX + (startMs / state.speedFactor - elapsedMs) * pixelsPerMs;
                    const x2 = hitLineX + (endMs / state.speedFactor - elapsedMs) * pixelsPerMs;

                    if (x2 > 30 && x1 < canvas.width + 50) {
                        ctx.fillStyle = 'rgba(168, 85, 247, 0.12)';
                        ctx.fillRect(x1, centerY - 3.2 * lineSpacing, x2 - x1, lineSpacing * 6.4);

                        ctx.fillStyle = '#7e22ce';
                        ctx.font = '800 12px sans-serif';
                        ctx.fillText(`🔥 FREESTYLE FILL ZONE (BAR ${bar}) - GO CRAZY ON SNARE & TOMS!`, Math.max(hitLineX + 12, x1 + 12), centerY - 2.7 * lineSpacing);
                    }
                }
            }
        }

        // 5 Staff Lines
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        for (let i = -2; i <= 2; i++) {
            const y = centerY + i * lineSpacing;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }

        // Barlines
        ctx.strokeStyle = '#334155';
        for (let bar = 0; bar <= 16; bar++) {
            const barTimeMs = (bar * barMs) - barOffsetLeadMs;
            const barX = hitLineX + (barTimeMs / state.speedFactor - elapsedMs) * pixelsPerMs;

            if (barX > 30 && barX < canvas.width + 50) {
                if (bar === 16) {
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    ctx.moveTo(barX - 6, centerY - 2.5 * lineSpacing);
                    ctx.lineTo(barX - 6, centerY + 2.5 * lineSpacing);
                    ctx.stroke();

                    ctx.lineWidth = 5.0;
                    ctx.beginPath();
                    ctx.moveTo(barX, centerY - 2.5 * lineSpacing);
                    ctx.lineTo(barX, centerY + 2.5 * lineSpacing);
                    ctx.stroke();
                } else {
                    ctx.lineWidth = 3.5;
                    ctx.beginPath();
                    ctx.moveTo(barX, centerY - 2.5 * lineSpacing);
                    ctx.lineTo(barX, centerY + 2.5 * lineSpacing);
                    ctx.stroke();
                }
            }
        }

        // Percussion Clef
        ctx.fillStyle = '#334155';
        ctx.fillRect(40, centerY - 2 * lineSpacing, 4, lineSpacing * 4);
        ctx.fillRect(48, centerY - 2 * lineSpacing, 4, lineSpacing * 4);

        // Hit Line (glows during Fever Combo streaks)
        ctx.save();
        if (state.comboMultiplier >= 4) {
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 5;
            ctx.shadowColor = '#ef4444';
            ctx.shadowBlur = 14;
        } else if (state.comboMultiplier === 3) {
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 4;
            ctx.shadowColor = '#f59e0b';
            ctx.shadowBlur = 10;
        } else if (state.comboMultiplier === 2) {
            ctx.strokeStyle = '#3b82f6';
            ctx.lineWidth = 4;
            ctx.shadowColor = '#3b82f6';
            ctx.shadowBlur = 8;
        } else {
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 3;
        }
        ctx.beginPath();
        ctx.moveTo(hitLineX, centerY - 3.5 * lineSpacing);
        ctx.lineTo(hitLineX, centerY + 3.5 * lineSpacing);
        ctx.stroke();
        ctx.restore();

        // Active Timeline Notes
        const thirtySecondBaseMs = barMs / 32;
        state.activeSongTimeline.forEach(note => {
            const drum = DRUM_KIT.find(d => d.id === note.drumId);
            if (!drum) return;

            const timeDelta = note.timeMs / state.speedFactor - elapsedMs;
            const noteX = hitLineX + timeDelta * pixelsPerMs;

            if (noteX > 30 && noteX < canvas.width + 20) {
                let noteY = centerY - (drum.lineIndex - 2.0) * lineSpacing;
                if (drum.lineIndex === -1) noteY = centerY + 3 * lineSpacing;

                let noteColor = drum.color;
                if (state.isGameMode || state.isBossMode || state.isSurvivalMode) {
                    if (note.gameStatus === 'perfect') noteColor = '#22c55e';
                    else if (note.gameStatus === 'earlyLate') noteColor = '#f97316';
                    else if (note.gameStatus === 'miss') noteColor = '#ef4444';
                }

                const stemX = noteX + 5;
                const stemTopY = noteY - 28;

                ctx.strokeStyle = noteColor;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(stemX, noteY);
                ctx.lineTo(stemX, stemTopY);
                ctx.stroke();

                const step32 = Math.round((note.timeMs % barMs) / thirtySecondBaseMs);
                if (step32 % 2 === 1) {
                    drawSubdivisionFlags(ctx, stemX, stemTopY, step32, noteColor);
                }

                drawNotationHead(ctx, noteX, noteY, drum.head, noteColor);
            }
        });
    }
}

export function getCanvasSlotAndPos(e) {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const subs = state.composeSubdivisions || 16;
    const startX = 140;
    const endX = canvas.width - 60;
    const slotWidth = (endX - startX) / subs;

    let slot = Math.floor((mouseX - startX) / slotWidth);
    slot = Math.max(0, Math.min(subs - 1, slot));

    return { rect, mouseX, mouseY, slot, slotWidth, startX };
}
