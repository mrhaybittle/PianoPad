import { state } from './state.js';
import { DRUM_KIT } from './constants.js';
import { initAudio, triggerDrumSound } from './audio.js';

function bufferToWav(buffer) {
    const numChannels = buffer.numberOfChannels;
    const sampleRate = buffer.sampleRate;
    const format = 1;
    const bitDepth = 16;
    const bytesPerSample = bitDepth / 8;
    const blockAlign = numChannels * bytesPerSample;
    const dataLength = buffer.length * blockAlign;
    const bufferLength = 44 + dataLength;

    const arrayBuffer = new ArrayBuffer(bufferLength);
    const view = new DataView(arrayBuffer);

    function writeString(offset, string) {
        for (let i = 0; i < string.length; i++) {
            view.setUint8(offset + i, string.charCodeAt(i));
        }
    }

    writeString(0, 'RIFF');
    view.setUint32(4, 36 + dataLength, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, format, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitDepth, true);
    writeString(36, 'data');
    view.setUint32(40, dataLength, true);

    const channels = [];
    for (let i = 0; i < numChannels; i++) {
        channels.push(buffer.getChannelData(i));
    }

    let offset = 44;
    for (let i = 0; i < buffer.length; i++) {
        for (let channel = 0; channel < numChannels; channel++) {
            let sample = Math.max(-1, Math.min(1, channels[channel][i]));
            sample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
            view.setInt16(offset, sample, true);
            offset += 2;
        }
    }

    return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export function exportComposedBeatWav(statusEl) {
    if (state.customComposedHits.length === 0) return;

    initAudio();
    const subs = state.composeSubdivisions || 16;
    const barDurationSec = (60 / state.currentBPM) * 4;
    const sampleRate = state.audioCtx.sampleRate;
    const offlineCtx = new OfflineAudioContext(2, sampleRate * barDurationSec, sampleRate);

    state.customComposedHits.forEach(hit => {
        const hitTimeSec = hit.slot * (barDurationSec / subs);
        triggerDrumSound(hit.drumId, hitTimeSec, offlineCtx);
    });

    offlineCtx.startRendering().then(renderedBuffer => {
        const wavBlob = bufferToWav(renderedBuffer);
        const url = URL.createObjectURL(wavBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Composed_Drumbeat - ${state.currentBPM}BPM.wav`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        if (statusEl) statusEl.textContent = `Exported: Composed_Drumbeat - ${state.currentBPM}BPM.wav`;
    });
}

export function exportComposedBeatMidi(statusEl) {
    if (state.customComposedHits.length === 0) return;

    const midi = new window.Midi();
    midi.header.setTempo(state.currentBPM);

    const track = midi.addTrack();
    track.channel = 9;
    track.name = "Drums";

    const subs = state.composeSubdivisions || 16;
    const barDurationSec = (60 / state.currentBPM) * 4;
    const slotDurationSec = barDurationSec / subs;

    state.customComposedHits.forEach(hit => {
        const drumObj = DRUM_KIT.find(d => d.id === hit.drumId);
        if (!drumObj) return;

        const noteTime = hit.slot * slotDurationSec;
        track.addNote({
            midi: drumObj.midi,
            time: noteTime,
            duration: 0.1,
            velocity: 0.8
        });
    });

    const midiArray = midi.toArray();
    const midiBlob = new Blob([midiArray], { type: 'audio/midi' });
    const url = URL.createObjectURL(midiBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Composed_Drumbeat - ${state.currentBPM}BPM.mid`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (statusEl) statusEl.textContent = `Exported: Composed_Drumbeat - ${state.currentBPM}BPM.mid`;
}

export function encodeBeatCode() {
    const payload = {
        bpm: state.currentBPM,
        subs: state.composeSubdivisions || 16,
        hits: state.customComposedHits.map(h => [h.slot, h.drumId])
    };
    return 'DB1:' + btoa(JSON.stringify(payload));
}

export function decodeBeatCode(rawCode) {
    const cleaned = rawCode.trim().replace(/^#/, '');
    const token = cleaned.startsWith('DB1:') ? cleaned.slice(4) : cleaned;
    const parsed = JSON.parse(atob(token));
    if (!parsed || !Array.isArray(parsed.hits)) {
        throw new Error('Invalid beat code format');
    }
    state.composeSubdivisions = parsed.subs || 16;
    return {
        bpm: parsed.bpm || 100,
        subs: parsed.subs || 16,
        hits: parsed.hits.map(item => ({ slot: item[0], drumId: item[1] }))
    };
}
