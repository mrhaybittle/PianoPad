import { state, saveRecords } from './state.js';
import { DRUM_KIT } from './constants.js';
import { ONE_BAR_PATTERNS, generate16BarPattern } from './patterns.js';
import { triggerDrumSound } from './audio.js';

const statusEl = document.getElementById('status');

export function updateCalibStepUI() {
    const drum = DRUM_KIT[state.calibIndex];
    document.getElementById('calib-target-name').textContent = drum.name;
    document.getElementById('calib-target-name').style.color = drum.color;
    document.getElementById('calib-icon-wrapper').innerHTML = `
        <svg viewBox="0 0 32 32" style="width:64px; height:64px; stroke:${drum.color}; fill:none; stroke-width:2;">${drum.svg}</svg>
    `;
    document.getElementById('calib-progress').textContent = `Part ${state.calibIndex + 1} of ${DRUM_KIT.length}`;
}

export function startCalibration() {
    state.isCalibrating = true;
    state.calibIndex = 0;
    document.getElementById('calib-modal').classList.add('open');
    updateCalibStepUI();
}

function processCalibrationMIDI(rawMidiNote) {
    const currentDrum = DRUM_KIT[state.calibIndex];
    state.midiMapping[rawMidiNote] = currentDrum.id;
    triggerDrumSound(currentDrum.id);

    state.calibIndex++;
    if (state.calibIndex < DRUM_KIT.length) {
        updateCalibStepUI();
    } else {
        state.isCalibrating = false;
        state.isKitCalibrated = true;
        localStorage.setItem('drumabittle_calibrated', 'true');
        saveRecords();
        document.getElementById('calib-modal').classList.remove('open');
        statusEl.textContent = "Kit Calibration Complete! All drum parts mapped & Recording unlocked.";
        if (typeof window.onCalibrationFinishedForRecord === 'function') {
            window.onCalibrationFinishedForRecord();
        }
    }
}

export function initMIDI(onPadHitCallback) {
    if (navigator.requestMIDIAccess) {
        navigator.requestMIDIAccess().then(access => {
            for (let input of access.inputs.values()) {
                input.onmidimessage = (e) => {
                    const status = e.data[0];
                    const command = status & 0xF0;
                    const note = e.data[1];
                    const velocity = e.data.length > 2 ? e.data[2] : 0;

                    if (command === 144 && velocity > 0) {
                        if (state.isCalibrating) {
                            processCalibrationMIDI(note);
                        } else {
                            const mappedDrumId = state.midiMapping[note];
                            if (mappedDrumId) onPadHitCallback(mappedDrumId);
                        }
                    }
                };
            }
        }).catch(() => {});
    }
}

export async function importMidiFile(file, onImportedCallback) {
    if (!file || !window.Midi) return;
    try {
        const arrayBuffer = await file.arrayBuffer();
        const midi = new window.Midi(arrayBuffer);
        const tempo = (midi.header.tempos && midi.header.tempos.length > 0)
            ? Math.round(midi.header.tempos[0].bpm)
            : 100;

        const barDurationMs = (60 / tempo) * 4 * 1000;
        const importedHits = [];

        midi.tracks.forEach(track => {
            track.notes.forEach(note => {
                const timeMs = Math.round(note.time * 1000);
                if (timeMs < barDurationMs) {
                    const drumId = state.midiMapping[note.midi];
                    if (drumId) {
                        importedHits.push([timeMs, drumId]);
                    }
                }
            });
        });

        if (importedHits.length === 0) {
            statusEl.textContent = "No mapped drum notes found in the first bar of that MIDI file.";
            return;
        }

        importedHits.sort((a, b) => a[0] - b[0]);
        ONE_BAR_PATTERNS["Custom Composed Beat"] = {
            barDurationMs: 2000,
            beatsPerBar: 4,
            countInBeats: 4,
            hits: importedHits.map(([t, d]) => [Math.round((t / barDurationMs) * 2000), d])
        };

        state.currentBPM = Math.max(40, Math.min(500, tempo));
        state.speedFactor = state.currentBPM / 100;
        state.activeSongKey = "Custom Composed Beat";
        state.activeConfig = ONE_BAR_PATTERNS["Custom Composed Beat"];
        state.activeSongTimeline = generate16BarPattern(state.activeConfig, state.isFillZoneMode);

        statusEl.textContent = `Imported "${file.name}" (${importedHits.length} notes at ${state.currentBPM} BPM)!`;
        if (onImportedCallback) onImportedCallback();
    } catch (err) {
        statusEl.textContent = "Failed to parse MIDI file. Please verify it is a valid .mid file.";
    }
}
