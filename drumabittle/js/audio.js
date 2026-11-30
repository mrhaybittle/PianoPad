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

export function triggerBackingRiffStep(stepIndex, barNumber) {
    initAudio();
    const now = state.audioCtx.currentTime;

    // 4-bar rock/funk progression: E2 -> G2 -> A2 -> B2 (or D2)
    const barChordRoots = [82.41, 98.00, 110.00, 73.42];
    const rootFreq = barChordRoots[(barNumber - 1) % barChordRoots.length];

    // Bass pulse on quarter/eighth steps
    const bassOsc = state.audioCtx.createOscillator();
    const bassFilter = state.audioCtx.createBiquadFilter();
    const bassGain = state.audioCtx.createGain();

    const noteMultiplier = (stepIndex % 4 === 3) ? 1.5 : 1.0; // Fifth turnaround on last beat
    bassOsc.type = 'sawtooth';
    bassOsc.frequency.setValueAtTime(rootFreq * noteMultiplier, now);

    bassFilter.type = 'lowpass';
    bassFilter.frequency.setValueAtTime(420, now);
    bassFilter.frequency.exponentialRampToValueAtTime(140, now + 0.18);

    bassGain.gain.setValueAtTime(0.18, now);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    bassOsc.connect(bassFilter);
    bassFilter.connect(bassGain);
    bassGain.connect(state.audioCtx.destination);
    bassOsc.start(now);
    bassOsc.stop(now + 0.22);

    // Power chord stab on Beat 1 of each bar
    if (stepIndex === 0) {
        [rootFreq * 2, rootFreq * 3].forEach(chordFreq => {
            const chordOsc = state.audioCtx.createOscillator();
            const chordGain = state.audioCtx.createGain();
            chordOsc.type = 'triangle';
            chordOsc.frequency.setValueAtTime(chordFreq, now);
            chordGain.gain.setValueAtTime(0.09, now);
            chordGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
            chordOsc.connect(chordGain);
            chordGain.connect(state.audioCtx.destination);
            chordOsc.start(now);
            chordOsc.stop(now + 0.45);
        });
    }
}

export function triggerDrumSound(drumId, targetTime = null, customCtx = null) {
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
    } else if (state.equippedKitSound === 'metal') {
        if (drumId === 'kick') {
            // Clicky sub-heavy metal double-kick
            const osc = activeCtx.createOscillator();
            const clickOsc = activeCtx.createOscillator();
            const gain = activeCtx.createGain();
            osc.frequency.setValueAtTime(150, now);
            osc.frequency.exponentialRampToValueAtTime(32, now + 0.14);
            clickOsc.type = 'square';
            clickOsc.frequency.setValueAtTime(2400, now);
            clickOsc.frequency.exponentialRampToValueAtTime(400, now + 0.02);
            gain.gain.setValueAtTime(1.0, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
            osc.connect(gain);
            clickOsc.connect(gain);
            gain.connect(activeCtx.destination);
            osc.start(now); osc.stop(now + 0.16);
            clickOsc.start(now); clickOsc.stop(now + 0.03);
        } else if (drumId === 'snare') {
            const bufferSize = activeCtx.sampleRate * 0.22;
            const buffer = activeCtx.createBuffer(1, bufferSize, activeCtx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
            const noise = activeCtx.createBufferSource();
            noise.buffer = buffer;
            const filter = activeCtx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.value = 1800;
            const gain = activeCtx.createGain();
            gain.gain.setValueAtTime(0.95, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
            noise.connect(filter); filter.connect(gain); gain.connect(activeCtx.destination);
            noise.start(now);
        } else {
            // Fall back to punchy acoustic cymbals/toms
            triggerAcousticFallback(drumId, now, activeCtx);
        }
    } else if (state.equippedKitSound === 'lofi') {
        const osc = activeCtx.createOscillator();
        const filter = activeCtx.createBiquadFilter();
        const gain = activeCtx.createGain();
        filter.type = 'lowpass';
        filter.frequency.value = 1100;
        const freqMap = { kick: 95, snare: 185, tom1: 150, tom2: 120, floorTom: 85, ride: 480, crash: 520, closedHiHat: 650, openHiHat: 580 };
        osc.type = drumId === 'kick' ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freqMap[drumId] || 180, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        gain.gain.setValueAtTime(0.65, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(filter); filter.connect(gain); gain.connect(activeCtx.destination);
        osc.start(now); osc.stop(now + 0.16);
    } else if (state.equippedKitSound === 'taiko') {
        const osc = activeCtx.createOscillator();
        const gain = activeCtx.createGain();
        const pitchMap = { kick: 65, floorTom: 75, tom2: 95, tom1: 115, snare: 160, crash: 320, ride: 290, closedHiHat: 420, openHiHat: 390 };
        const base = pitchMap[drumId] || 100;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base * 1.6, now);
        osc.frequency.exponentialRampToValueAtTime(base * 0.65, now + 0.35);
        gain.gain.setValueAtTime(1.0, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
        osc.connect(gain); gain.connect(activeCtx.destination);
        osc.start(now); osc.stop(now + 0.38);
    } else {
        triggerAcousticFallback(drumId, now, activeCtx);
    }
}

function triggerAcousticFallback(drumId, now, activeCtx) {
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
