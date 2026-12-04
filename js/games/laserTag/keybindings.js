
// js/games/laserTag/keybindings.js

const STORAGE_KEY = 'pianopad_lasertag_keybindings_v1';

// Maps KeyboardEvent.code -> single note OR array of notes (chord)
export const DEFAULT_LASERTAG_BINDINGS = {
    // Movement (C = Turn Left, C# = Forward, D = Turn Right)
    moveLeft:   { label: 'Turn Left (C)',        code: 'KeyA',       notes: ['C4'] },
    moveFwd:    { label: 'Thrust Forward (C#)',  code: 'KeyW',       notes: ['C#4'] },
    moveRight:  { label: 'Turn Right (D)',       code: 'KeyD',       notes: ['D4'] },
    flip180:    { label: '180° Rear Flip (C2+C4)', code: 'KeyS',     notes: ['C2', 'C4'] },

    // Speed Gears (Chords)
    gearLock:   { label: 'Gear: Locked 0x (C)',    code: 'Digit1',     notes: ['C4', 'E4', 'G4'] },
    gearSneak:  { label: 'Gear: Sneaky 0.35x (Dm)', code: 'Digit2',  notes: ['D4', 'F4', 'A4'] },
    gearNormal: { label: 'Gear: Normal 1.0x (F)',  code: 'Digit3',     notes: ['F4', 'A4', 'C4'] },
    gearBrisk:  { label: 'Gear: Brisk 1.35x (G)',  code: 'Digit4',     notes: ['G4', 'B4', 'D4'] },
    gearDash:   { label: 'Gear: Dash 1.68x (Am)',  code: 'Digit5',     notes: ['A4', 'C4', 'E4'] },
    gearSprint: { label: 'Gear: Sprint 2.0x (Bdim)', code: 'Digit6',   notes: ['B4', 'D4', 'F4'] },

    // Special Abilities & Gadgets
    abilitySniper:     { label: '2x Sniper Optic (Csus4)', code: 'KeyQ',     notes: ['C4', 'F4', 'G4'] },
    abilityOvercharge: { label: 'Overcharge Blast (Cmaj7)', code: 'KeyE',    notes: ['C4', 'E4', 'G4', 'B4'] },
    abilityEmp:        { label: 'EMP Shockwave (Bdim7)',   code: 'KeyR',     notes: ['B4', 'D4', 'F4', 'G#4'] },
    abilityDecoy:      { label: 'Holo-Decoy (Dm7)',        code: 'KeyF',     notes: ['D4', 'F4', 'A4', 'C4'] },
    abilityMine:       { label: 'Drop Floor Mine (G7)',    code: 'Space',    notes: ['G4', 'B4', 'D4', 'F4'] }
};

let cachedBindings = null;

export function getLaserTagBindings() {
    if (cachedBindings) return cachedBindings;
    const base = JSON.parse(JSON.stringify(DEFAULT_LASERTAG_BINDINGS));
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
        for (const [actionId, code] of Object.entries(saved)) {
            if (base[actionId] && typeof code === 'string') {
                base[actionId].code = code;
            }
        }
    } catch (e) {}
    cachedBindings = base;
    return cachedBindings;
}

export function saveLaserTagBindings(bindings) {
    cachedBindings = bindings;
    const toSave = {};
    for (const [actionId, cfg] of Object.entries(bindings)) {
        toSave[actionId] = cfg.code;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
}

export function resetLaserTagBindings() {
    localStorage.removeItem(STORAGE_KEY);
    cachedBindings = null;
    return getLaserTagBindings();
}

export function findActionForKeyCode(code) {
    if (!code) return null;
    const bindings = getLaserTagBindings();
    for (const [actionId, cfg] of Object.entries(bindings)) {
        if (cfg.code === code) {
            return { actionId, ...cfg };
        }
    }
    return null;
}

export function formatKeyCode(code) {
    if (!code) return 'UNBOUND';
    return code
        .replace(/^Key/, '')
        .replace(/^Digit/, '')
        .replace(/^Arrow/, '↑↓←→ '.includes(code) ? code : '')
        .replace('ArrowLeft', '⬅️ Left')
        .replace('ArrowRight', '➡️ Right')
        .replace('ArrowUp', '⬆️ Up')
        .replace('ArrowDown', '⬇️ Down')
        .replace('Space', '␣ Space')
        .replace('ShiftLeft', '⇧ L-Shift')
        .replace('ShiftRight', '⇧ R-Shift');
}

/**
 * Opens an interactive keybinding modal before playing Laser Tag.
 * Returns a Promise that resolves once the player clicks "Save & Continue".
 */
export function openLaserTagKeybindModal(onDone = null) {
    return new Promise((resolve) => {
        const existing = document.getElementById('lt-keybind-modal');
        if (existing) existing.remove();

        const bindings = getLaserTagBindings();
        let listeningActionId = null;

        const modal = document.createElement('div');
        modal.id = 'lt-keybind-modal';
        modal.className = 'modal-overlay open';
        modal.style.zIndex = '420';
        modal.innerHTML = `
            <div class="modal" style="max-width: 680px; width: 95%; max-height: 88vh; overflow-y: auto; background: #090d16; border: 2px solid #38bdf8; box-shadow: 0 0 36px rgba(56,189,248,0.35);">
                <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #1e293b; padding-bottom:10px;">
                    <div>
                        <h2 style="margin:0; color:#38bdf8; font-size:1.2rem;">⌨️ Laser Tag Keybindings</h2>
                        <div style="font-size:0.78rem; color:#94a3b8; margin-top:2px;">Click any action below and press a keyboard key to bind it (MIDI piano always works too)</div>
                    </div>
                    <button type="button" id="btn-lt-kb-reset" style="background:#1e293b; color:#facc15; border:1px solid #facc15; border-radius:6px; padding:6px 10px; font-size:0.76rem; font-weight:800; cursor:pointer;">
                        ↺ Reset Defaults
                    </button>
                </div>

                <div id="lt-kb-list" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(290px, 1fr)); gap:8px; margin:14px 0;"></div>

                <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid #1e293b; padding-top:12px;">
                    <span id="lt-kb-hint" style="font-size:0.78rem; color:#94a3b8;">Tip: Target pitches (D#–B) still fire with your piano keys!</span>
                    <button type="button" id="btn-lt-kb-done" class="btn-success" style="background:#22c55e; color:#000; font-weight:900; padding:9px 20px; border-radius:8px; cursor:pointer;">
                        ✅ Save & Ready
                    </button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const listEl = document.getElementById('lt-kb-list');
        const hintEl = document.getElementById('lt-kb-hint');

        const renderRows = () => {
            listEl.innerHTML = Object.entries(bindings).map(([actionId, cfg]) => {
                const isListening = listeningActionId === actionId;
                return `
                    <div style="display:flex; justify-content:space-between; align-items:center; background:#0f172a; border:1px solid ${isListening ? '#facc15' : '#1e293b'}; border-radius:8px; padding:8px 10px;">
                        <div>
                            <div style="font-size:0.82rem; font-weight:800; color:#f8fafc;">${cfg.label}</div>
                            <div style="font-size:0.68rem; color:#64748b;">Plays: ${cfg.notes.join(' + ')}</div>
                        </div>
                        <button type="button" data-action-id="${actionId}" class="lt-kb-bind-btn" style="
                            min-width:92px;
                            background:${isListening ? '#facc15' : '#1e293b'};
                            color:${isListening ? '#000' : '#38bdf8'};
                            border:1px solid ${isListening ? '#fef08a' : '#38bdf8'};
                            border-radius:6px;
                            padding:6px 10px;
                            font-weight:900;
                            font-size:0.78rem;
                            cursor:pointer;
                        ">
                            ${isListening ? 'Press Key...' : formatKeyCode(cfg.code)}
                        </button>
                    </div>
                `;
            }).join('');

            listEl.querySelectorAll('.lt-kb-bind-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    listeningActionId = btn.getAttribute('data-action-id');
                    hintEl.innerHTML = `<span style="color:#facc15; font-weight:800;">Press any key on your keyboard now (Esc to clear)...</span>`;
                    renderRows();
                });
            });
        };

        const onKeyCapture = (e) => {
            if (!listeningActionId) return;
            e.preventDefault();
            e.stopPropagation();

            if (e.code === 'Escape') {
                bindings[listeningActionId].code = '';
            } else {
                // Prevent duplicate bindings on another action
                for (const [id, cfg] of Object.entries(bindings)) {
                    if (id !== listeningActionId && cfg.code === e.code) {
                        cfg.code = '';
                    }
                }
                bindings[listeningActionId].code = e.code;
            }

            listeningActionId = null;
            hintEl.textContent = 'Keybinding updated!';
            saveLaserTagBindings(bindings);
            renderRows();
        };

        window.addEventListener('keydown', onKeyCapture, true);

        document.getElementById('btn-lt-kb-reset').addEventListener('click', () => {
            const fresh = resetLaserTagBindings();
            Object.assign(bindings, fresh);
            listeningActionId = null;
            hintEl.textContent = 'Restored default keybindings.';
            renderRows();
        });

        document.getElementById('btn-lt-kb-done').addEventListener('click', () => {
            window.removeEventListener('keydown', onKeyCapture, true);
            modal.remove();
            if (typeof onDone === 'function') onDone(bindings);
            resolve(bindings);
        });

        renderRows();
    });
}
