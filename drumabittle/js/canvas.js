import { state } from './state.js';
import { DRUM_KIT } from './constants.js';

const canvas = document.getElementById('sheet-canvas');
const ctx = canvas.getContext('2d');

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

export function drawSheetMusic(elapsedMs) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const centerY = canvas.height / 2;
    const lineSpacing = 14;

    if (state.isComposeMode) {
        const startX = 140;
        const endX = canvas.width - 60;
        const slotWidth = (endX - startX) / 16;

        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        for (let i = -2; i <= 2; i++) {
            const y = centerY + i * lineSpacing;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }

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

        ctx.fillStyle = '#334155';
        ctx.fillRect(40, centerY - 2 * lineSpacing, 4, lineSpacing * 4);
        ctx.fillRect(48, centerY - 2 * lineSpacing, 4, lineSpacing * 4);

        if (state.hoverSlot >= 0 && state.hoverSlot < 16) {
            const hX = startX + state.hoverSlot * slotWidth;
            ctx.fillStyle = 'rgba(59, 130, 246, 0.15)';
            ctx.fillRect(hX, centerY - 3.5 * lineSpacing, slotWidth, lineSpacing * 7);
            ctx.strokeStyle = '#3b82f6';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(hX, centerY - 3.5 * lineSpacing, slotWidth, lineSpacing * 7);
        }

        state.customComposedHits.forEach((hit) => {
            const drum = DRUM_KIT.find(d => d.id === hit.drumId);
            if (!drum) return;

            const noteX = startX + hit.slot * slotWidth + slotWidth / 2;
            let noteY = centerY - (drum.lineIndex - 2.0) * lineSpacing;
            if (drum.lineIndex === -1) noteY = centerY + 3 * lineSpacing;

            ctx.strokeStyle = drum.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(noteX + 5, noteY);
            ctx.lineTo(noteX + 5, noteY - 28);
            ctx.stroke();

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

        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        for (let i = -2; i <= 2; i++) {
            const y = centerY + i * lineSpacing;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(canvas.width, y);
            ctx.stroke();
        }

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

                ctx.strokeStyle = noteColor;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(noteX + 5, noteY);
                ctx.lineTo(noteX + 5, noteY - 28);
                ctx.stroke();

                drawNotationHead(ctx, noteX, noteY, drum.head, noteColor);
            }
        });
    }
}

export function getCanvasSlotAndPos(e) {
    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    const startX = 140;
    const endX = canvas.width - 60;
    const slotWidth = (endX - startX) / 16;

    let slot = Math.floor((mouseX - startX) / slotWidth);
    slot = Math.max(0, Math.min(15, slot));

    return { rect, mouseX, mouseY, slot, slotWidth, startX };
}
