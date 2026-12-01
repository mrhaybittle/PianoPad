import { state } from './state.js';
import { ONE_BAR_PATTERNS, generate16BarPattern } from './patterns.js';
import { getCanvasSlotAndPos, drawSheetMusic } from './canvas.js';
import { updateGhostElement, hideGhostElement, updateExportButtonsVisibility } from './ui.js';

const canvas = document.getElementById('sheet-canvas');
const statusEl = document.getElementById('status');

export function applyCustomHitsToTimeline() {
    const subs = state.composeSubdivisions || 16;
    const stepMs = 2000 / subs; // 125ms for 16th notes, 62.5ms for 32nd notes
    ONE_BAR_PATTERNS["Custom Composed Beat"].hits = state.customComposedHits.map(h => [h.slot * stepMs, h.drumId]);
    state.activeSongKey = "Custom Composed Beat";
    state.activeConfig = ONE_BAR_PATTERNS["Custom Composed Beat"];
    state.activeSongTimeline = generate16BarPattern(state.activeConfig, state.isFillZoneMode);
    updateExportButtonsVisibility();
    drawSheetMusic(0);
}

// Bridge so the Record button in index.html can push 32nd-note hits into the app state
window.loadRecorded32ndHitsIntoApp = function(hitsArray) {
    state.composeSubdivisions = 32;
    state.customComposedHits = hitsArray; // Array of { slot: 0..31, drumId: 'snare' }
    applyCustomHitsToTimeline();
};

export function initComposerEvents() {
    canvas.addEventListener('mousemove', (e) => {
        if (!state.isComposeMode) return;
        const { slot } = getCanvasSlotAndPos(e);
        state.hoverSlot = slot;
        if (state.dragSource) {
            updateGhostElement(state.dragSource.drumId, e.pageX, e.pageY);
        }
        drawSheetMusic(0);
    });

    canvas.addEventListener('mouseleave', () => {
        if (!state.isComposeMode) return;
        state.hoverSlot = -1;
        drawSheetMusic(0);
    });

    canvas.addEventListener('mousedown', (e) => {
        if (!state.isComposeMode) return;
        const { mouseX, mouseY, slotWidth, startX } = getCanvasSlotAndPos(e);

        const foundIdx = state.customComposedHits.findIndex(hit => {
            const noteX = startX + hit.slot * slotWidth + slotWidth / 2;
            return Math.abs(mouseX - noteX) < slotWidth / 2;
        });

        if (foundIdx !== -1) {
            const clickedHit = state.customComposedHits[foundIdx];
            state.dragSource = { type: 'canvas', drumId: clickedHit.drumId, index: foundIdx, startY: mouseY };
            updateGhostElement(clickedHit.drumId, e.pageX, e.pageY);
            e.preventDefault();
        }
    });

    window.addEventListener('mousemove', (e) => {
        if (state.isComposeMode && state.dragSource) {
            updateGhostElement(state.dragSource.drumId, e.pageX, e.pageY);
        }
    });

    window.addEventListener('mouseup', (e) => {
        if (!state.isComposeMode || !state.dragSource) return;

        hideGhostElement();
        const { rect, slot, mouseY } = getCanvasSlotAndPos(e);

        if (state.dragSource.type === 'canvas' && (e.clientY > rect.bottom || (mouseY - state.dragSource.startY) > 50)) {
            state.customComposedHits.splice(state.dragSource.index, 1);
            statusEl.textContent = "Note deleted! Click and Drag DRUM parts to compose.";
            applyCustomHitsToTimeline();
        } else if (e.clientY >= rect.top && e.clientY <= rect.bottom) {
            if (state.dragSource.type === 'pad') {
                state.customComposedHits = state.customComposedHits.filter(h => !(h.slot === slot && h.drumId === state.dragSource.drumId));
                state.customComposedHits.push({ slot: slot, drumId: state.dragSource.drumId });
            } else if (state.dragSource.type === 'canvas') {
                state.customComposedHits[state.dragSource.index].slot = slot;
            }
            applyCustomHitsToTimeline();
        }

        state.dragSource = null;
    });
}
