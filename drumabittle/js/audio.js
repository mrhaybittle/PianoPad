import { state } from './state.js';

let cachedNoiseBuffer = null;

function getNoiseBuffer(ctx) {
    if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
        return cachedNoiseBuffer;
    }
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    cachedNoiseBuffer = buffer;
    return buffer;
}

function createSaturationCurve(amount = 20) {
    const samples = 44100;
    const curve = new Float32Array(samples);
    const deg = Math.PI / 180;
    for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
}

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
    const noise = state.audioCtx.createBufferSource();
    noise.buffer = getNoiseBuffer(state.audioCtx);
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

    const barChordRoots = [82.41, 98.00, 110.00, 73.42];
    const rootFreq = barChordRoots[(barNumber - 1) % barChordRoots.length];

    const bassOsc = state.audioCtx.createOscillator();
    const bassFilter = state.audioCtx.createBiquadFilter();
    const bassGain = state.audioCtx.createGain();

    const noteMultiplier = (stepIndex % 4 === 3) ? 1.5 : 1.0;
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

function playMetallicCymbal(ctx, now, { baseFreq, duration, filterFreq, filterType = 'highpass', volume = 0.45, bellFreq = null }) {
    const ratios = [1.0, 1.34, 1.51, 1.87, 2.23, 2.79];
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(volume, now);
    masterGain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(1.2, now);

    ratios.forEach((ratio) => {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(baseFreq * ratio, now);
        osc.connect(filter);
        osc.start(now);
        osc.stop(now + duration);
    });

    // Subtle air shimmer layer
    const noise = ctx.createBufferSource();
    noise.buffer = getNoiseBuffer(ctx);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(volume * 0.55, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + duration * 0.85);
    noise.connect(filter);
    noise.start(now);
    noise.stop(now + duration);

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    if (bellFreq) {
        const bellOsc = ctx.createOscillator();
        const bellGain = ctx.createGain();
        bellOsc.type = 'sine';
        bellOsc.frequency.setValueAtTime(bellFreq, now);
        bellGain.gain.setValueAtTime(volume * 0.45, now);
        bellGain.gain.exponentialRampToValueAtTime(0.0008, now + Math.min(0.35, duration));
        bellOsc.connect(bellGain);
        bellGain.connect(ctx.destination);
        bellOsc.start(now);
        bellOsc.stop(now + Math.min(0.35, duration));
    }
}

function playStudioAcoustic(drumId, now, ctx) {
    if (drumId === 'kick') {
        // Punchy sub body + beater transient click
        const bodyOsc = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        bodyOsc.type = 'sine';
        bodyOsc.frequency.setValueAtTime(145, now);
        bodyOsc.frequency.exponentialRampToValueAtTime(48, now + 0.06);
        bodyOsc.frequency.exponentialRampToValueAtTime(34, now + 0.24);

        bodyGain.gain.setValueAtTime(1.0, now);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

        bodyOsc.connect(bodyGain);
        bodyGain.connect(ctx.destination);
        bodyOsc.start(now);
        bodyOsc.stop(now + 0.26);

        // Beater transient
        const clickOsc = ctx.createOscillator();
        const clickGain = ctx.createGain();
        clickOsc.type = 'triangle';
        clickOsc.frequency.setValueAtTime(1600, now);
        clickOsc.frequency.exponentialRampToValueAtTime(180, now + 0.025);
        clickGain.gain.setValueAtTime(0.45, now);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
        clickOsc.connect(clickGain);
        clickGain.connect(ctx.destination);
        clickOsc.start(now);
        clickOsc.stop(now + 0.03);

    } else if (drumId === 'snare') {
        // Dual-tone snare shell + crisp snare-wire noise
        const shell1 = ctx.createOscillator();
        const shell2 = ctx.createOscillator();
        const shellGain = ctx.createGain();
        shell1.type = 'triangle';
        shell2.type = 'sine';
        shell1.frequency.setValueAtTime(215, now);
        shell1.frequency.exponentialRampToValueAtTime(135, now + 0.11);
        shell2.frequency.setValueAtTime(330, now);
        shell2.frequency.exponentialRampToValueAtTime(185, now + 0.09);

        shellGain.gain.setValueAtTime(0.65, now);
        shellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        shell1.connect(shellGain);
        shell2.connect(shellGain);
        shellGain.connect(ctx.destination);
        shell1.start(now); shell1.stop(now + 0.14);
        shell2.start(now); shell2.stop(now + 0.14);

        const noise = ctx.createBufferSource();
        noise.buffer = getNoiseBuffer(ctx);
        const hpFilter = ctx.createBiquadFilter();
        hpFilter.type = 'highpass';
        hpFilter.frequency.setValueAtTime(950, now);
        const peakFilter = ctx.createBiquadFilter();
        peakFilter.type = 'peaking';
        peakFilter.frequency.setValueAtTime(2400, now);
        peakFilter.gain.setValueAtTime(6, now);

        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(0.8, now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

        noise.connect(hpFilter);
        hpFilter.connect(peakFilter);
        peakFilter.connect(noiseGain);
        noiseGain.connect(ctx.destination);
        noise.start(now);
        noise.stop(now + 0.21);

    } else if (drumId === 'tom1' || drumId === 'tom2' || drumId === 'floorTom') {
        const pitchMap = { tom1: 185, tom2: 142, floorTom: 96 };
        const baseFreq = pitchMap[drumId] || 130;

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.setValueAtTime(baseFreq * 1.65, now);
        osc1.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.07);
        osc1.frequency.exponentialRampToValueAtTime(baseFreq * 0.82, now + 0.34);

        osc2.frequency.setValueAtTime(baseFreq * 1.5, now);
        osc2.frequency.exponentialRampToValueAtTime(baseFreq * 0.9, now + 0.25);

        gain.gain.setValueAtTime(0.9, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);
        osc1.start(now); osc1.stop(now + 0.36);
        osc2.start(now); osc2.stop(now + 0.36);

    } else if (drumId === 'ride') {
        playMetallicCymbal(ctx, now, {
            baseFreq: 340,
            duration: 0.75,
            filterFreq: 4200,
            volume: 0.34,
            bellFreq: 1480
        });
    } else if (drumId === 'crash') {
        playMetallicCymbal(ctx, now, {
            baseFreq: 295,
            duration: 1.05,
            filterFreq: 3200,
            volume: 0.48
        });
    } else if (drumId === 'openHiHat') {
        playMetallicCymbal(ctx, now, {
            baseFreq: 410,
            duration: 0.42,
            filterFreq: 5800,
            volume: 0.36
        });
    } else if (drumId === 'hiHatPedal') {
        playMetallicCymbal(ctx, now, {
            baseFreq: 430,
            duration: 0.065,
            filterFreq: 4800,
            volume: 0.32
        });
    } else {
        // closedHiHat
        playMetallicCymbal(ctx, now, {
            baseFreq: 420,
            duration: 0.075,
            filterFreq: 6800,
            volume: 0.36
        });
    }
}

function play808Trap(drumId, now, ctx) {
    if (drumId === 'kick') {
        const osc = ctx.createOscillator();
        const shaper = ctx.createWaveShaper();
        shaper.curve = createSaturationCurve(14);
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(155, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.07);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.55);

        gain.gain.setValueAtTime(1.0, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

        osc.connect(shaper);
        shaper.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.58);
    } else if (drumId === 'snare') {
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.exponentialRampToValueAtTime(130, now + 0.09);
        oscGain.gain.setValueAtTime(0.75, now);
        oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.connect(oscGain);
        oscGain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);

        const noise = ctx.createBufferSource();
        noise.buffer = getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1900, now);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.75, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        noise.connect(bp);
        bp.connect(nGain);
        nGain.connect(ctx.destination);
        noise.start(now);
        noise.stop(now + 0.18);
    } else if (drumId === 'tom1' || drumId === 'tom2' || drumId === 'floorTom') {
        const pitchMap = { tom1: 190, tom2: 145, floorTom: 95 };
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(pitchMap[drumId] * 1.4, now);
        osc.frequency.exponentialRampToValueAtTime(pitchMap[drumId] * 0.75, now + 0.26);
        gain.gain.setValueAtTime(0.85, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.28);
    } else {
        const dur = drumId === 'crash' ? 0.65 : (drumId === 'openHiHat' || drumId === 'ride' ? 0.28 : 0.055);
        playMetallicCymbal(ctx, now, {
            baseFreq: 520,
            duration: dur,
            filterFreq: 7500,
            volume: 0.34
        });
    }
}

function playChiptune8Bit(drumId, now, ctx) {
    if (drumId === 'kick' || drumId === 'tom1' || drumId === 'tom2' || drumId === 'floorTom') {
        const startMap = { kick: 170, floorTom: 140, tom2: 195, tom1: 250 };
        const endMap = { kick: 38, floorTom: 65, tom2: 95, tom1: 130 };
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(startMap[drumId], now);
        osc.frequency.exponentialRampToValueAtTime(endMap[drumId], now + 0.14);
        gain.gain.setValueAtTime(0.75, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.15);
    } else {
        const durMap = { snare: 0.14, closedHiHat: 0.045, hiHatPedal: 0.04, openHiHat: 0.22, crash: 0.45, ride: 0.26 };
        const freqMap = { snare: 1200, closedHiHat: 5500, hiHatPedal: 4800, openHiHat: 4600, crash: 3200, ride: 6200 };
        const dur = durMap[drumId] || 0.12;
        const noise = ctx.createBufferSource();
        noise.buffer = getNoiseBuffer(ctx);
        const filter = ctx.createBiquadFilter();
        filter.type = drumId === 'snare' ? 'bandpass' : 'highpass';
        filter.frequency.setValueAtTime(freqMap[drumId] || 2000, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.45, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start(now);
        noise.stop(now + dur);
    }
}

function playHeavyMetalArena(drumId, now, ctx) {
    if (drumId === 'kick') {
        const osc = ctx.createOscillator();
        const clickOsc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(165, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);

        clickOsc.type = 'square';
        clickOsc.frequency.setValueAtTime(2800, now);
        clickOsc.frequency.exponentialRampToValueAtTime(420, now + 0.025);

        gain.gain.setValueAtTime(1.0, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(gain);
        clickOsc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.18);
        clickOsc.start(now); clickOsc.stop(now + 0.03);
    } else if (drumId === 'snare') {
        // Huge gated arena snare crack
        const body = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(235, now);
        body.frequency.exponentialRampToValueAtTime(140, now + 0.12);
        bodyGain.gain.setValueAtTime(0.75, now);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        body.connect(bodyGain);
        bodyGain.connect(ctx.destination);
        body.start(now); body.stop(now + 0.16);

        const noise = ctx.createBufferSource();
        noise.buffer = getNoiseBuffer(ctx);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1750, now);
        filter.Q.setValueAtTime(0.8, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.95, now);
        gain.gain.setValueAtTime(0.75, now + 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start(now);
        noise.stop(now + 0.32);
    } else {
        playStudioAcoustic(drumId, now, ctx);
    }
}

function playLoFiVinyl(drumId, now, ctx) {
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1350, now);
    filter.connect(ctx.destination);

    if (drumId === 'kick' || drumId === 'tom1' || drumId === 'tom2' || drumId === 'floorTom') {
        const pitchMap = { kick: 105, floorTom: 84, tom2: 118, tom1: 148 };
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(pitchMap[drumId] * 1.35, now);
        osc.frequency.exponentialRampToValueAtTime(pitchMap[drumId] * 0.45, now + 0.18);
        gain.gain.setValueAtTime(0.85, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
        osc.connect(gain);
        gain.connect(filter);
        osc.start(now);
        osc.stop(now + 0.21);
    } else {
        const dur = drumId === 'crash' ? 0.55 : (drumId === 'snare' ? 0.17 : (drumId === 'openHiHat' ? 0.26 : 0.065));
        const noise = ctx.createBufferSource();
        noise.buffer = getNoiseBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = drumId === 'snare' ? 'bandpass' : 'highpass';
        bp.frequency.setValueAtTime(drumId === 'snare' ? 950 : 2800, now);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.55, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        noise.connect(bp);
        bp.connect(gain);
        gain.connect(filter);
        noise.start(now);
        noise.stop(now + dur);
    }
}

function playTaikoWarDrums(drumId, now, ctx) {
    const pitchMap = {
        kick: 62,
        floorTom: 74,
        tom2: 92,
        tom1: 112,
        snare: 155,
        crash: 310,
        ride: 275,
        closedHiHat: 420,
        openHiHat: 380,
        hiHatPedal: 450
    };
    const base = pitchMap[drumId] || 100;
    const isRimHit = ['snare', 'closedHiHat', 'openHiHat', 'hiHatPedal'].includes(drumId);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isRimHit ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(base * 1.7, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.65, now + (isRimHit ? 0.14 : 0.42));

    gain.gain.setValueAtTime(0.95, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isRimHit ? 0.16 : 0.46));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isRimHit ? 0.16 : 0.46));
}


const SAMPLE_DRUM_IDS = [
    'kick', 'snare', 'closedHiHat', 'openHiHat', 'hiHatPedal',
    'tom1', 'tom2', 'floorTom', 'crash', 'ride'
];

const kitSampleBuffers = { kit1: {} };
const kitRawArrayBuffers = { kit1: {} };
let kit1LoadStarted = false;
let activeOpenHiHatSource = null;

export async function preloadKitSamples(kitId = 'kit1') {
    if (kitId !== 'kit1') return;
    if (!kit1LoadStarted) {
        kit1LoadStarted = true;
        await Promise.all(SAMPLE_DRUM_IDS.map(async (drumId) => {
            try {
                const res = await fetch(`sounds/${kitId}/${drumId}.wav`);
                if (!res.ok) return;
                const arrayBuf = await res.arrayBuffer();
                kitRawArrayBuffers[kitId][drumId] = arrayBuf;
                if (state.audioCtx) {
                    const decoded = await state.audioCtx.decodeAudioData(arrayBuf.slice(0));
                    kitSampleBuffers[kitId][drumId] = decoded;
                }
            } catch (err) {
                console.warn(`Sample load fallback for ${kitId}/${drumId}.wav:`, err);
            }
        }));
    } else if (state.audioCtx) {
        // Decode any already-fetched raw buffers if AudioContext was just created
        await Promise.all(SAMPLE_DRUM_IDS.map(async (drumId) => {
            const raw = kitRawArrayBuffers[kitId][drumId];
            if (raw && !kitSampleBuffers[kitId][drumId]) {
                try {
                    kitSampleBuffers[kitId][drumId] = await state.audioCtx.decodeAudioData(raw.slice(0));
                } catch (e) {}
            }
        }));
    }
}

function playSampleKit1(drumId, now, ctx) {
    const isOffline = (typeof OfflineAudioContext !== 'undefined') && (ctx instanceof OfflineAudioContext);

    if (!isOffline && ctx === state.audioCtx) {
        // Trigger decode if raw arrayBuffers arrived before first click
        if (Object.keys(kitSampleBuffers.kit1).length < SAMPLE_DRUM_IDS.length) {
            preloadKitSamples('kit1');
        }
    }

    const buffer = kitSampleBuffers.kit1[drumId];
    if (!buffer) {
        // Seamless fallback to acoustic synth if still downloading/decoding or in offline WAV render
        playStudioAcoustic(drumId, now, ctx);
        return;
    }

    // Hi-Hat Choke Group: closing hi-hat stops ringing open hi-hat
    if (!isOffline && (drumId === 'closedHiHat' || drumId === 'hiHatPedal') && activeOpenHiHatSource) {
        try {
            activeOpenHiHatSource.gain.gain.setTargetAtTime(0.0001, now, 0.015);
            activeOpenHiHatSource.source.stop(now + 0.06);
        } catch (e) {}
        activeOpenHiHatSource = null;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    // Subtle +/- 1.5% pitch humanization on live hits to prevent robotic repetition
    if (!isOffline) {
        source.playbackRate.setValueAtTime(0.985 + Math.random() * 0.03, now);
    }

    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0.95, now);

    source.connect(gainNode);
    gainNode.connect(ctx.destination);
    source.start(now);

    if (!isOffline && drumId === 'openHiHat') {
        activeOpenHiHatSource = { source, gain: gainNode };
    }
}

export function triggerDrumSound(drumId, targetTime = null, customCtx = null) {
    if (!customCtx) initAudio();
    const activeCtx = customCtx || state.audioCtx;
    const now = targetTime !== null ? targetTime : activeCtx.currentTime;

    switch (state.equippedKitSound) {
        case 'kit1':
            playSampleKit1(drumId, now, activeCtx);
            break;
        case '808':
            play808Trap(drumId, now, activeCtx);
            break;
        case 'chiptune':
            playChiptune8Bit(drumId, now, activeCtx);
            break;
        case 'metal':
            playHeavyMetalArena(drumId, now, activeCtx);
            break;
        case 'lofi':
            playLoFiVinyl(drumId, now, activeCtx);
            break;
        case 'taiko':
            playTaikoWarDrums(drumId, now, activeCtx);
            break;
        case 'acoustic':
        default:
            playStudioAcoustic(drumId, now, activeCtx);
            break;
    }
}
