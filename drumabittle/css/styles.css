
import { state } from './state.js';

export function initAudio() {
    if (!state.audioCtx) {
        state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (state.audioCtx.state === 'suspended') {
        state.audioCtx.resume();
    }
}

export function triggerMetronomeClick(isAccent = false) {
    initAudio();
    const now = state.audioCtx.currentTime;
    const osc = state.audioCtx.createOscillator();
    const gain = state.audioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isAccent ? 1200 : 800, now);
    osc.frequency.exponentialRampToValueAtTime(100, now + 0.03);

    gain.gain.setValueAtTime(0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(gain);
    gain.connect(state.audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.03);
}

export function playErrorClackSound() {
    initAudio();
    const now = state.audioCtx.currentTime;
    const bufferSize = state.audioCtx.sampleRate * 0.04;
    const buffer = state.audioCtx.createBuffer(1, bufferSize, state.audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = state.audioCtx.createBufferSource();
    noise.buffer = buffer;
    const filter = state.audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, now);
    const gain = state.audioCtx.createGain();
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(state.audioCtx.destination);
    noise.start(now);
    noise.stop(now + 0.04);
}

export function triggerDrumSound(drumId, targetTime = null, customCtx = null) {
    const ctx = customCtx || state.audioCtx;
    if (!customCtx) initAudio();
    const activeCtx = customCtx || state.audioCtx;
    const now = targetTime !== null ? targetTime : activeCtx.currentTime;

    if (state.equippedKitSound === '808') {
        if (drumId === 'kick') {
            const osc = activeCtx.createOscillator();
            const gain = activeCtx.createGain();
            osc.frequency.setValueAtTime(160, now);
            osc.frequency.exponentialRampToValueAtTime(40, now + 0.3);
            gain.gain.setValueAtTime(1.0, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
            osc.connect(gain);
            gain.connect(activeCtx.destination);
            osc.start(now);
            osc.stop(now + 0.35);
        } else if (drumId === 'snare') {
            const osc = activeCtx.createOscillator();
            const gain = activeCtx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(220, now);
            gain.gain.setValueAtTime(0.8, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
            osc.connect(gain);
            gain.connect(activeCtx.destination);
            osc.start(now);
            osc.stop(now + 0.18);
        } else {
            const bufferSize = activeCtx.sampleRate * 0.08;
            const buffer = activeCtx.createBuffer(1, bufferSize, activeCtx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
            const noise = activeCtx.createBufferSource();
            noise.buffer = buffer;
            const gain = activeCtx.createGain();
            gain.gain.setValueAtTime(0.4, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
            noise.connect(gain);
            gain.connect(activeCtx.destination);
            noise.start(now);
        }
    } else if (state.equippedKitSound === 'chiptune') {
        const osc = activeCtx.createOscillator();
        const gain = activeCtx.createGain();
        osc.type = 'square';
        const freqMap = {
            kick: 80, snare: 240, tom1: 300, tom2: 220,
            floorTom: 150, ride: 600, crash: 800, closedHiHat: 900, openHiHat: 700
        };
        osc.frequency.setValueAtTime(freqMap[drumId] || 200, now);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

        osc.connect(gain);
        gain.connect(activeCtx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
    } else {
        if (drumId === 'kick') {
            const osc = activeCtx.createOscillator();
            const gain = activeCtx.createGain();
            osc.frequency.setValueAtTime(130, now);
            osc.frequency.exponentialRampToValueAtTime(35, now + 0.12);
            gain.gain.setValueAtTime(1.0, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
            osc.connect(gain);
            gain.connect(activeCtx.destination);
            osc.start(now);
            osc.stop(now + 0.14);
        } else if (drumId === 'snare') {
            const bufferSize = activeCtx.sampleRate * 0.15;
            const buffer = activeCtx.createBuffer(1, bufferSize, activeCtx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
            const noise = activeCtx.createBufferSource();
            noise.buffer = buffer;
            const gain = activeCtx.createGain();
            gain.gain.setValueAtTime(0.7, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.15);
            noise.connect(gain);
            gain.connect(activeCtx.destination);
            noise.start(now);
        } else if (drumId === 'tom1' || drumId === 'tom2' || drumId === 'floorTom') {
            const pitchMap = { tom1: 175, tom2: 135, floorTom: 95 };
            const baseFreq = pitchMap[drumId] || 120;

            const osc1 = activeCtx.createOscillator();
            const osc2 = activeCtx.createOscillator();
            const gain = activeCtx.createGain();

            osc1.type = 'sine';
            osc2.type = 'triangle';
            osc1.frequency.setValueAtTime(baseFreq * 1.5, now);
            osc1.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.08);

            osc2.frequency.setValueAtTime(baseFreq * 1.4, now);
            osc2.frequency.exponentialRampToValueAtTime(baseFreq * 0.85, now + 0.18);

            gain.gain.setValueAtTime(0.9, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

            osc1.connect(gain);
            osc2.connect(gain);
            gain.connect(activeCtx.destination);
            osc1.start(now);
            osc1.stop(now + 0.28);
            osc2.start(now);
            osc2.stop(now + 0.28);
        } else if (drumId === 'ride') {
            const bellFreqs = [820, 1240, 1680, 2450];
            const masterGain = activeCtx.createGain();
            masterGain.gain.setValueAtTime(0.7, now);
            masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

            bellFreqs.forEach((freq, idx) => {
                const osc = activeCtx.createOscillator();
                const gain = activeCtx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now);
                const vol = 0.35 / (idx + 1);
                gain.gain.setValueAtTime(vol, now);
                gain.gain.exponentialRampToValueAtTime(0.001, now + (0.08 + idx * 0.01));
                osc.connect(gain);
                gain.connect(masterGain);
                osc.start(now);
                osc.stop(now + 0.25);
            });
            masterGain.connect(activeCtx.destination);
        } else if (drumId === 'crash') {
            const bufferSize = activeCtx.sampleRate * 0.45;
            const buffer = activeCtx.createBuffer(1, bufferSize, activeCtx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

            const noise = activeCtx.createBufferSource();
            noise.buffer = buffer;
            const filter = activeCtx.createBiquadFilter();
            filter.type = 'highpass';
            filter.frequency.value = 4500;
            const gain = activeCtx.createGain();
            gain.gain.setValueAtTime(0.8, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
            noise.connect(filter);
            filter.connect(gain);
            gain.connect(activeCtx.destination);
            noise.start(now);
        } else {
            const bufferSize = activeCtx.sampleRate * (drumId === 'openHiHat' ? 0.35 : 0.08);
            const buffer = activeCtx.createBuffer(1, bufferSize, activeCtx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
            const noise = activeCtx.createBufferSource();
            noise.buffer = buffer;
            const filter = activeCtx.createBiquadFilter();
            filter.type = 'highpass';
            filter.frequency.value = 6500;
            const gain = activeCtx.createGain();
            gain.gain.setValueAtTime(0.5, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + bufferSize / activeCtx.sampleRate);
            noise.connect(filter);
            filter.connect(gain);
            gain.connect(activeCtx.destination);
            noise.start(now);
        }
    }
}
