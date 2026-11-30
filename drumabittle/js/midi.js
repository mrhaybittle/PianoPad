import { state } from './state.js';
import { DRUM_KIT } from './constants.js';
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
        document.getElementById('calib-modal').classList.remove('open');
        statusEl.textContent = "Kit Calibration Complete! All drum parts mapped successfully.";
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
        });
    }
}
