// js/games/ercRugby.js
import { initAudio, playTone, playErrorClackSound } from '../audio.js';
import { getNoteFrequency } from '../musicTheory.js';
import { TEAMS, WOLFHUND_FACES, PIANO_FREQS, LANES, LANE_NOTES, NOTE_TO_INDEX, getWolfhoundFaceCanvas } from './rugby/rugbyDataAndSprites.js';
import {
  TEAM_ROSTERS,
  injectLoginPlayerIntoRoster,
  pickDefaultSquadForTeam,
  getSquadPlayerName
} from './rugby/rugbyRosters.js';
import {
  ensureSportsFonts,
  playPassSound,
  playTryFanfare,
  playConversionKickSound,
  playRefWhistle,
  playKickSound,
  playTackleHitSound,
  buildRugbyMarkup
} from './rugby/rugbyAudioAndUi.js';
import { renderRugbyCanvas } from './rugby/rugbyRenderer.js';

let animFrameId = null;
let containerEl = null;
let bridgeRef = null;
let activeController = null;

const MIDI_PITCH_NAMES = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
const FLAT_TO_SHARP = { db: 'c#', eb: 'd#', gb: 'f#', ab: 'g#', bb: 'a#' };

function midiNumberToNoteNames(num) {
  const n = Number(num);
  if (!Number.isFinite(n) || n < 0 || n > 127) return { c4: '', c3: '' };
  const pitch = MIDI_PITCH_NAMES[n % 12];
  const octC4 = Math.floor(n / 12) - 1;
  const octC3 = Math.floor(n / 12) - 2;
  return { c4: `${pitch}${octC4}`, c3: `${pitch}${octC3}` };
}

function normalizeMidiNote(noteStr) {
  if (noteStr === null || noteStr === undefined) return '';
  if (typeof noteStr === 'number') {
    return midiNumberToNoteNames(noteStr).c4;
  }
  if (typeof noteStr === 'object') {
    if (noteStr.velocity === 0) return '';
    if (typeof noteStr.note === 'string' && noteStr.note.trim()) return normalizeMidiNote(noteStr.note);
    if (typeof noteStr.name === 'string' && noteStr.name.trim()) return normalizeMidiNote(noteStr.name);
    if (typeof noteStr.midi === 'number') return midiNumberToNoteNames(noteStr.midi).c4;
    if (typeof noteStr.noteNumber === 'number') return midiNumberToNoteNames(noteStr.noteNumber).c4;
    return normalizeMidiNote(noteStr.midi ?? noteStr.key ?? '');
  }
  const s = String(noteStr).trim().toLowerCase();
  if (!s) return '';
  if (/^\d+$/.test(s)) {
    return midiNumberToNoteNames(parseInt(s, 10)).c4;
  }
  const match = s.match(/^([a-g])([#b]?)(-?\d+)?$/);
  if (match) {
    let pitch = match[1] + (match[2] || '');
    if (FLAT_TO_SHARP[pitch]) pitch = FLAT_TO_SHARP[pitch];
    const oct = match[3] !== undefined ? match[3] : '';
    return `${pitch}${oct}`;
  }
  return s;
}

function doesMidiMatchBind(bindObj, incomingClean) {
  if (!bindObj || !incomingClean) return false;
  const target = normalizeMidiNote(bindObj.midi);
  if (!target) return false;
  if (target === incomingClean) return true;

  if (bindObj.isDefault) {
    const tMatch = target.match(/^([a-g]#?)(-?\d+)$/);
    const iMatch = incomingClean.match(/^([a-g]#?)(-?\d+)$/);
    if (tMatch && iMatch && tMatch[1] === iMatch[1]) {
      const octDiff = Math.abs(parseInt(tMatch[2], 10) - parseInt(iMatch[2], 10));
      if (octDiff === 1) return true;
    }
  }
  return false;
}

function applyScrumAndBassBranding(rootEl) {
  if (!rootEl) return;
  const modalEl = rootEl.querySelector('#erc-start-modal');
  if (!modalEl) return;

  if (!modalEl.querySelector('#erc-sports-logo-badge')) {
    const headerAnchor =
      modalEl.querySelector('h1, h2, .erc-modal-header, .erc-brand-header') ||
      modalEl.firstElementChild;

    const logoBadge = document.createElement('div');
    logoBadge.id = 'erc-sports-logo-badge';
    logoBadge.style.cssText = `
      display: inline-flex; align-items: center; gap: 6px;
      padding: 4px 10px; margin-bottom: 8px; border-radius: 999px;
      background: rgba(15, 23, 42, 0.85); border: 1px solid rgba(125, 211, 252, 0.45);
      font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase;
      color: #7dd3fc;
    `;
    logoBadge.innerHTML = `<span style="color:#fbbf24;">🏉</span><span>ERC SPORTS</span>`;

    if (headerAnchor && headerAnchor.parentNode) {
      headerAnchor.parentNode.insertBefore(logoBadge, headerAnchor);
    } else {
      modalEl.prepend(logoBadge);
    }
  }

  const titleEl =
    modalEl.querySelector('#erc-game-title, #erc-splash-title, h1, h2') ||
    Array.from(modalEl.querySelectorAll('div, span, p')).find((el) => {
      const txt = (el.textContent || '').trim().toLowerCase();
      return el.children.length === 0 && (txt.includes('rugby') || txt.includes('erc sports'));
    });

  if (titleEl && titleEl.id !== 'erc-sports-logo-badge') {
    titleEl.textContent = 'Scrum & Bass';
  }
}

export function stopErcRugby() {
  if (animFrameId !== null) {
    cancelAnimationFrame(animFrameId);
    animFrameId = null;
  }
  if (activeController && activeController.cleanup) {
    activeController.cleanup();
  }
  activeController = null;
  if (containerEl) {
    containerEl.remove();
    containerEl = null;
  }
}

export function handleErcRugbyInput(noteStr, bridge) {
  if (noteStr && typeof noteStr === 'object' && (noteStr.velocity === 0 || noteStr.type === 'noteoff' || noteStr.released === true)) {
    if (activeController && activeController.onPianoNoteUp) {
      activeController.onPianoNoteUp(noteStr.note ?? noteStr.name ?? noteStr.midi ?? noteStr.noteNumber ?? noteStr.key);
    }
    return;
  }
  if (activeController && activeController.onPianoNoteDown) {
    activeController.onPianoNoteDown(noteStr, bridge);
  }
}

export function handleErcRugbyRelease(noteStr) {
  if (activeController && activeController.onPianoNoteUp) {
    activeController.onPianoNoteUp(noteStr);
  }
}

export function startErcRugby(bridge, autoStart = false) {
  initAudio();
  ensureSportsFonts();
  stopErcRugby();
  bridgeRef = bridge;

  bridge.exitActiveMiniGame();
  document.getElementById('game-results-modal')?.classList.remove('open');
  document.getElementById('arcade-hub')?.classList.remove('open');

  bridge.setActiveMiniGame('ercRugby');
  bridge.resetGameStats();

  const statusEl = document.getElementById('status');
  if (statusEl) {
    statusEl.textContent = '🏉 Scrum & Bass (ERC Sports) Ready! Play MIDI notes to pass (C–G), steer, and kick (Bomb, Grubber & Chip)!';
  }

  const wrapperParent = document.getElementById('visualizer-wrapper');
  containerEl = document.createElement('div');
  containerEl.id = 'erc-rugby-container';
  containerEl.style.cssText = `
    position: absolute; inset: 0; width: 100%; height: 100%; z-index: 25;
    overflow: hidden; background-color: #07131d;
    font-family: 'Inter', system-ui, -apple-system, sans-serif; color: #f8fafc;
    user-select: none; -webkit-user-select: none;
  `;
  containerEl.innerHTML = buildRugbyMarkup();
  applyScrumAndBassBranding(containerEl);

  if (wrapperParent) {
    wrapperParent.style.position = 'relative';
    wrapperParent.appendChild(containerEl);
  } else {
    document.body.appendChild(containerEl);
  }

  const canvas = containerEl.querySelector('#erc-game-canvas');
  const hudEl = containerEl.querySelector('#erc-gameplay-hud');
  const legendEl = containerEl.querySelector('#erc-key-legend');
  const pianoStripEl = containerEl.querySelector('#erc-piano-strip');
  const startModalEl = containerEl.querySelector('#erc-start-modal');
  const teamSelectEl = containerEl.querySelector('#erc-team-select');

  const defaultBinds = {
    moveLeft:  { midi: 'f#1', label: '🎹 F#1', isDefault: true },
    moveRight: { midi: 'g#1', label: '🎹 G#1', isDefault: true },
    bomb:      { midi: 'b1',  label: '🎹 B1',  isDefault: true },
    grubber:   { midi: 'c2',  label: '🎹 C2',  isDefault: true },
    chipKick:  { midi: 'd2',  label: '🎹 D2',  isDefault: true }
  };

  const resolvedBinds = (() => {
    const merged = {};
    let parsed = null;
    try {
      parsed = JSON.parse(localStorage.getItem('erc_rugby_midi_binds_v5') || 'null');
    } catch (e) {
      parsed = null;
    }
    for (const key of Object.keys(defaultBinds)) {
      const candidate = parsed && parsed[key];
      const validMidi = candidate && typeof candidate.midi === 'string' ? normalizeMidiNote(candidate.midi) : '';
      if (validMidi && /^[a-g]#?-?\d+$/.test(validMidi)) {
        merged[key] = {
          midi: validMidi,
          label: candidate.label || `🎹 ${validMidi.toUpperCase()}`,
          isDefault: Boolean(candidate.isDefault)
        };
      } else {
        merged[key] = { ...defaultBinds[key] };
      }
    }
    return merged;
  })();

  const sessionInfo = bridgeRef && bridgeRef.getState ? bridgeRef.getState() : {};
  const localPlayerId = sessionInfo.localStudentId || ('rugby_' + Math.random().toString(36).slice(2, 8));
  const localPlayerName = (
    sessionInfo.sessionStudentName ||
    window.pianoPadUser?.name ||
    window.pianoPadUser?.displayName ||
    window.pianoPadUser?.generatedName ||
    'Player'
  ).trim();
  const localUserProfile = { id: localPlayerId, name: localPlayerName };

  // Default to Bulldogs (TEAMS[1]) vs Broncos (TEAMS[2]) so ERC WolfHounds is not default
  const defaultHomeTeam = TEAMS[1] || TEAMS[0];
  const defaultAwayTeam = TEAMS[2] || TEAMS[1];

  const state = {
    phase: 'menu',
    possession: 'home',
    playState: 'waitingForPlay',
    tackleCount: 0,
    maxTackles: 6,
    homeTeam: defaultHomeTeam,
    awayTeam: defaultAwayTeam,
    homeSquad: pickDefaultSquadForTeam(defaultHomeTeam.id, 5, localUserProfile),
    awaySquad: pickDefaultSquadForTeam(defaultAwayTeam.id, 5),
    openSquadPickerSlot: null,
    homeScore: 0,
    awayScore: 0,
    matchTime: 120,

    multiplayer: {
      mode: 'solo',          // 'solo' | 'host' | 'join'
      matchFormat: '1v1',    // '1v1' | '5v5'
      role: 'home',          // 'home' | 'away'
      myLaneIdx: 2,          // 0..4 in 5v5 mode
      roomCode: '',
      connected: false,
      guestJoined: false,
      hostStarted: false,
      homeSlots: [null, null, null, null, null],
      awaySlots: [null, null, null, null, null],
      slotInputs: {},        // { [playerId]: { leftHeld, rightHeld } }
      unsubscribe: null,
      lastSnapshotPush: 0,
      lastProcessedInputSeq: 0
    },

    coinToss: {
      active: false,
      choice: 'heads',
      outcome: null,
      playerWon: null,
      flipTimer: 0,
      flipDuration: 1.1,
      resolved: false,
      kickoffBy: 'away',
      receiverSide: 'home'
    },

    kick3D: {
      active: false,
      aiming: false,
      landed: false,
      kind: 'kickoff',
      kickingSide: 'home',
      receiverSide: 'away',
      holdMidi: null,
      aimStartedAt: 0,
      aimElapsed: 0,
      hasReceivedNoteOff: false,
      power: 0.5,
      powerDir: 1,
      powerSpeed: 1.55,
      aimCurve: 0,
      startX: 0.5,
      startY: 0.84,
      x: 0.5,
      y: 0.84,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      curveAccelX: 0,
      flightProgress: 0,
      flightDuration: 1.15,
      bounceCount: 0,
      aiChargeTimer: 0.85,
      flightElapsed: 0
    },

    pokie: {
      spinning: false, timer: 0, duration: 1.25, tickAccum: 0, index: 2, targetId: defaultAwayTeam.id
    },

    actionBinds: resolvedBinds,
    listeningAction: null,
    moveInput: { leftHeld: false, rightHeld: false, leftTapTimer: 0, rightTapTimer: 0 },

    homePlayers: [],
    awayPlayers: [],
    carrierIndex: 2,
    selectedDefenderIdx: 2,
    aiPlayTimer: 0,
    aiPassCooldown: 1.15,
    aiLastPassFrom: -1,
    aiWeaveDir: 1,
    aiWeaveTimer: 1.05,
    aiLastTrackedLane: 2,

    defSwitchChallenge: {
      active: false,
      targetLane: 2,
      requiredDefIdx: 2,
      timer: 0,
      windowSec: 0.98,
      failedBreak: false
    },

    passState: {
      active: false, fromIdx: 2, toIdx: 2,
      startX: 0.5, startY: 0.82, x: 0.5, y: 0.82,
      progress: 0, duration: 0.22, isForwardPass: false,
      elapsed: 0
    },

    kickBall: {
      active: false, kind: null, x: 0.5, y: 0.82, z: 0,
      vx: 0, vy: 0, vz: 0, bounceCount: 0, defenderFavored: true
    },

    tryCelebration: {
      active: false, timer: 0, duration: 2.0,
      scoringSide: 'home', scorerLabel: 'E', teamName: '', confetti: []
    },

    conversion: {
      active: false, isHomeKick: true, kickerNote: 'E', teeX: 0, aimOffset: 0,
      sliderPos: 0, sliderDir: 1, sliderSpeed: 3.2, kicked: false, kickTimer: 0,
      ballX: 0, ballY: 0.4, ballZ: -16, ballVx: 0, ballVy: 0, ballVz: 0, resultText: ''
    },

    callouts: [],
    tacklePause: { timer: 0, retreatDuration: 1.3, markY: 0.82, onsideY: 0.68 },
    turnoverTimer: 0,
    nextPossession: 'home',
    nextPossessionAfterConversion: 'away',
    nextStartY: 0.82,
    screenShake: { timer: 0, duration: 0.32, intensity: 13 }
  };

  function saveActionBinds() {
    try {
      localStorage.setItem('erc_rugby_midi_binds_v5', JSON.stringify(state.actionBinds));
    } catch (e) {}
  }

  function resetAllBallFlightFlags() {
    state.passState.active = false;
    state.passState.progress = 0;
    state.passState.elapsed = 0;

    state.kickBall.active = false;
    state.kickBall.z = 0;
    state.kickBall.vx = 0;
    state.kickBall.vy = 0;
    state.kickBall.vz = 0;

    state.kick3D.active = false;
    state.kick3D.aiming = false;
    state.kick3D.landed = false;
    state.kick3D.holdMidi = null;
    state.kick3D.aimStartedAt = 0;
    state.kick3D.aimElapsed = 0;
    state.kick3D.flightProgress = 0;
    state.kick3D.flightElapsed = 0;
    state.kick3D.z = 0;
    state.kick3D.vx = 0;
    state.kick3D.vy = 0;
    state.kick3D.vz = 0;
    state.kick3D.curveAccelX = 0;
  }

  function is5v5Mode() {
    return state.multiplayer.matchFormat === '5v5' && state.multiplayer.mode !== 'solo';
  }

  function isSlotHuman(side, laneIdx) {
    if (state.multiplayer.mode === 'solo') {
      return side === 'home';
    }
    if (state.multiplayer.matchFormat === '1v1') {
      if (side === 'home') return true;
      return state.multiplayer.guestJoined;
    }
    const slots = side === 'home' ? state.multiplayer.homeSlots : state.multiplayer.awaySlots;
    return Boolean(Array.isArray(slots) && slots[laneIdx] && slots[laneIdx].id);
  }

  function getHumanLaneIndices(side) {
    const slots = side === 'home' ? state.multiplayer.homeSlots : state.multiplayer.awaySlots;
    if (!Array.isArray(slots)) return [];
    const out = [];
    for (let i = 0; i < 5; i++) {
      if (slots[i] && slots[i].id) out.push(i);
    }
    return out;
  }

  function getSteerForPlayerSlot(side, laneIdx, fallbackLocalSteer) {
    if (!is5v5Mode()) {
      if (side === 'home' && state.multiplayer.role === 'home') return fallbackLocalSteer;
      return 0;
    }
    const slots = side === 'home' ? state.multiplayer.homeSlots : state.multiplayer.awaySlots;
    const occupant = slots?.[laneIdx];
    if (!occupant) return 0;
    if (occupant.id === localPlayerId) return fallbackLocalSteer;
    const remote = state.multiplayer.slotInputs[occupant.id];
    if (!remote) return 0;
    return (remote.rightHeld ? 1 : 0) - (remote.leftHeld ? 1 : 0);
  }

  function claimFirstOpenSlot(slotsArray, playerObj, preferredLane = -1) {
    const next = Array.isArray(slotsArray) && slotsArray.length === 5
      ? [...slotsArray]
      : [null, null, null, null, null];
    const existingIdx = next.findIndex((s) => s && s.id === playerObj.id);
    if (existingIdx !== -1) {
      if (preferredLane >= 0 && preferredLane < 5 && !next[preferredLane]) {
        next[existingIdx] = null;
        next[preferredLane] = playerObj;
        return { slots: next, laneIdx: preferredLane };
      }
      next[existingIdx] = playerObj;
      return { slots: next, laneIdx: existingIdx };
    }
    if (preferredLane >= 0 && preferredLane < 5 && !next[preferredLane]) {
      next[preferredLane] = playerObj;
      return { slots: next, laneIdx: preferredLane };
    }
    const order = [2, 1, 3, 0, 4];
    for (const idx of order) {
      if (!next[idx]) {
        next[idx] = playerObj;
        return { slots: next, laneIdx: idx };
      }
    }
    return { slots: next, laneIdx: -1 };
  }

  function syncSquadNamesWithSlots() {
    const applySlotsToSquad = (slots, squad, teamId) => {
      const base = Array.isArray(squad) && squad.length === 5
        ? [...squad]
        : pickDefaultSquadForTeam(teamId, 5);
      if (!Array.isArray(slots)) return base;
      for (let i = 0; i < 5; i++) {
        const occ = slots[i];
        if (occ && occ.name) {
          base[i] = {
            id: `HUMAN-${occ.id}`,
            name: occ.id === localPlayerId ? `${occ.name} (You)` : occ.name,
            rawName: occ.name,
            positionCode: base[i]?.positionCode || 'HB',
            positionFull: 'Live Player',
            roleGroup: 'Halves',
            squadTier: 'Live Squad',
            isLocalUser: occ.id === localPlayerId
          };
        }
      }
      return base;
    };

    if (is5v5Mode()) {
      state.homeSquad = applySlotsToSquad(state.multiplayer.homeSlots, state.homeSquad, state.homeTeam.id);
      state.awaySquad = applySlotsToSquad(state.multiplayer.awaySlots, state.awaySquad, state.awayTeam.id);
    }
  }

  async function switch5v5SideOrLane(targetSide, targetLane = -1) {
    const mp = state.multiplayer;
    mp.matchFormat = '5v5';
    mp.role = targetSide;
    if (targetLane >= 0 && targetLane < 5) {
      mp.myLaneIdx = targetLane;
    }

    if (mp.mode === 'solo') {
      mp.mode = 'join';
    }

    const codeInput = containerEl?.querySelector('#erc-mp-code-input');
    const code = (codeInput?.value || mp.roomCode || '').trim().toUpperCase();

    if (!mp.connected && mp.mode === 'join') {
      updateMultiplayerUi();
      syncTeamSelectionToUi();
      if (code.length >= 3) {
        await linkMultiplayerRoom('join', targetSide, targetLane);
      } else {
        const statusEl = containerEl?.querySelector('#erc-mp-status');
        if (statusEl) {
          statusEl.textContent = `Selected ${targetSide.toUpperCase()} (${state[targetSide === 'home' ? 'homeTeam' : 'awayTeam'].name}) — type Room CODE above & click JOIN MATCH!`;
        }
      }
      return;
    }

    if (mp.connected && mp.roomCode) {
      const playerRecord = { id: localPlayerId, name: localPlayerName };
      const cleanedHome = (mp.homeSlots || [null, null, null, null, null]).map((s) =>
        s && s.id === localPlayerId ? null : s
      );
      const cleanedAway = (mp.awaySlots || [null, null, null, null, null]).map((s) =>
        s && s.id === localPlayerId ? null : s
      );

      let chosenLane = targetLane;
      if (targetSide === 'home') {
        const res = claimFirstOpenSlot(cleanedHome, playerRecord, targetLane);
        if (res.laneIdx === -1) return;
        mp.homeSlots = res.slots;
        mp.awaySlots = cleanedAway;
        chosenLane = res.laneIdx;
      } else {
        const res = claimFirstOpenSlot(cleanedAway, playerRecord, targetLane);
        if (res.laneIdx === -1) return;
        mp.awaySlots = res.slots;
        mp.homeSlots = cleanedHome;
        chosenLane = res.laneIdx;
      }
      mp.myLaneIdx = chosenLane;
      syncSquadNamesWithSlots();

      try {
        await writeRoomPatch(mp.roomCode, {
          homeSlots: mp.homeSlots,
          awaySlots: mp.awaySlots,
          homeSquad: state.homeSquad,
          awaySquad: state.awaySquad,
          updatedAt: Date.now()
        });
      } catch (e) {
        console.warn('[Scrum & Bass] Side/lane switch failed:', e);
      }
    }

    updateMultiplayerUi();
    syncTeamSelectionToUi();
  }

  function render5v5ArenaCards() {
    if (!containerEl) return;
    const arenaGrid = containerEl.querySelector('#erc-5v5-arena-grid');
    const oppPanel = containerEl.querySelector('#erc-opponent-panel');
    const homeCard = containerEl.querySelector('#erc-5v5-home-card');
    const awayCard = containerEl.querySelector('#erc-5v5-away-card');
    const joinHomeBtn = containerEl.querySelector('#erc-5v5-join-home-btn');
    const joinAwayBtn = containerEl.querySelector('#erc-5v5-join-away-btn');
    const homeCountEl = containerEl.querySelector('#erc-5v5-home-count');
    const awayCountEl = containerEl.querySelector('#erc-5v5-away-count');
    const homeSlotsEl = containerEl.querySelector('#erc-5v5-home-slots');
    const awaySlotsEl = containerEl.querySelector('#erc-5v5-away-slots');

    const show5v5 = state.multiplayer.matchFormat === '5v5' && state.multiplayer.mode !== 'solo';
    if (arenaGrid) arenaGrid.style.display = show5v5 ? 'grid' : 'none';
    if (oppPanel) oppPanel.style.display = show5v5 ? 'none' : 'block';
    if (!show5v5) return;

    const mp = state.multiplayer;
    homeCard?.classList.toggle('active-my-side', mp.role === 'home');
    awayCard?.classList.toggle('active-my-side', mp.role === 'away');

    if (joinHomeBtn) {
      joinHomeBtn.style.background = `linear-gradient(135deg, ${state.homeTeam.primary}, #0f172a)`;
      joinHomeBtn.style.borderColor = state.homeTeam.secondary;
      joinHomeBtn.textContent = mp.role === 'home' && mp.connected
        ? `✅ ON ${state.homeTeam.name.toUpperCase()} (HOME)`
        : `JOIN ${state.homeTeam.name.toUpperCase()} (HOME)`;
    }
    if (joinAwayBtn) {
      joinAwayBtn.style.background = `linear-gradient(135deg, ${state.awayTeam.primary}, #0f172a)`;
      joinAwayBtn.style.borderColor = state.awayTeam.secondary;
      joinAwayBtn.textContent = mp.role === 'away' && mp.connected
        ? `✅ ON ${state.awayTeam.name.toUpperCase()} (AWAY)`
        : `JOIN ${state.awayTeam.name.toUpperCase()} (AWAY)`;
    }

    const homeHumans = (mp.homeSlots || []).filter(Boolean).length;
    const awayHumans = (mp.awaySlots || []).filter(Boolean).length;
    if (homeCountEl) homeCountEl.textContent = `${homeHumans} Human${homeHumans === 1 ? '' : 's'} • ${5 - homeHumans} CPU`;
    if (awayCountEl) awayCountEl.textContent = `${awayHumans} Human${awayHumans === 1 ? '' : 's'} • ${5 - awayHumans} CPU`;

    const buildLaneButtons = (targetEl, side, slots) => {
      if (!targetEl) return;
      targetEl.innerHTML = '';
      for (let i = 0; i < 5; i++) {
        const occ = Array.isArray(slots) ? slots[i] : null;
        const isMe = occ && occ.id === localPlayerId;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'erc-lane-claim-btn ' + (isMe ? 'human-me' : occ ? 'human-taken' : 'cpu-open');

        const noteBadge = document.createElement('span');
        noteBadge.className = 'font-sports';
        noteBadge.style.cssText = 'font-size:11px; font-weight:900; color:#fde047;';
        noteBadge.textContent = LANE_NOTES[i];

        const nameSpan = document.createElement('span');
        nameSpan.style.cssText = 'font-size:9.5px; line-height:1.15; word-break:break-word;';
        if (isMe) {
          nameSpan.textContent = `⭐ ${occ.name}`;
        } else if (occ) {
          nameSpan.textContent = `🔒 ${occ.name}`;
        } else {
          nameSpan.textContent = '🤖 CPU\n(Click)';
        }

        btn.appendChild(noteBadge);
        btn.appendChild(nameSpan);

        if (!occ) {
          btn.title = `Click to join ${side.toUpperCase()} in lane ${LANE_NOTES[i]}`;
          btn.addEventListener('click', () => switch5v5SideOrLane(side, i));
        }
        targetEl.appendChild(btn);
      }
    };

    buildLaneButtons(homeSlotsEl, 'home', mp.homeSlots);
    buildLaneButtons(awaySlotsEl, 'away', mp.awaySlots);
  }

  function getRugbyRoomRef(roomCode) {
    if (!window.firebaseDb || !window.firebaseRef || !roomCode) return null;
    return window.firebaseRef(window.firebaseDb, `pianopad_tournaments/${roomCode}/rugby`);
  }

  async function writeRoomPatch(roomCode, patch) {
    const roomRef = getRugbyRoomRef(roomCode);
    if (!roomRef) throw new Error('Invalid room ref');
    if (window.firebaseUpdate) {
      await window.firebaseUpdate(roomRef, patch);
    } else if (window.firebaseGet && window.firebaseSet) {
      const snap = await window.firebaseGet(roomRef);
      const cur = (snap && snap.exists && snap.exists()) ? snap.val() : {};
      await window.firebaseSet(roomRef, Object.assign({}, cur, patch));
    } else {
      throw new Error('window.firebaseUpdate is missing');
    }
  }

  function detachMultiplayerRoom() {
    if (state.multiplayer.unsubscribe) {
      try { state.multiplayer.unsubscribe(); } catch (e) {}
      state.multiplayer.unsubscribe = null;
    }
    state.multiplayer.connected = false;
    state.multiplayer.guestJoined = false;
    state.multiplayer.hostStarted = false;
    state.multiplayer.homeSlots = [null, null, null, null, null];
    state.multiplayer.awaySlots = [null, null, null, null, null];
    state.multiplayer.slotInputs = {};
    state.multiplayer.lastProcessedInputSeq = 0;
  }

  function updateMultiplayerUi() {
    if (!containerEl) return;
    const mp = state.multiplayer;
    const soloBtn = containerEl.querySelector('#erc-mp-solo-btn');
    const mode1v1Btn = containerEl.querySelector('#erc-mp-1v1-btn');
    const mode5v5Btn = containerEl.querySelector('#erc-mp-5v5-btn');
    const hostBtn = containerEl.querySelector('#erc-mp-host-btn');
    const joinBtn = containerEl.querySelector('#erc-mp-join-btn');
    const codeInput = containerEl.querySelector('#erc-mp-code-input');
    const statusEl = containerEl.querySelector('#erc-mp-status');
    const countPillEl = containerEl.querySelector('#erc-lobby-count-pill');
    const teamLabel = containerEl.querySelector('#erc-team-select-label');
    const oppTitle = containerEl.querySelector('#erc-opponent-panel-title');
    const oppHint = containerEl.querySelector('#erc-opponent-reel-hint');
    const respinBtn = containerEl.querySelector('#erc-respin-btn');

    soloBtn?.classList.toggle('active-mp', mp.mode === 'solo');
    mode1v1Btn?.classList.toggle('active-mp', mp.mode !== 'solo' && mp.matchFormat === '1v1');
    mode5v5Btn?.classList.toggle('active-mp', mp.mode !== 'solo' && mp.matchFormat === '5v5');
    hostBtn?.classList.toggle('active-role', mp.mode === 'host');
    joinBtn?.classList.toggle('active-role', mp.mode === 'join');

    if (codeInput && mp.roomCode) {
      codeInput.value = mp.roomCode;
    }

    const totalHumans =
      (mp.homeSlots || []).filter(Boolean).length + (mp.awaySlots || []).filter(Boolean).length;
    const cpuFillCount = Math.max(0, 10 - totalHumans);

    if (countPillEl) {
      if (mp.matchFormat === '5v5' && mp.mode !== 'solo') {
        countPillEl.style.display = 'inline-block';
        countPillEl.textContent = `${totalHumans} / 10 Humans • ${cpuFillCount} Auto-CPU`;
      } else {
        countPillEl.style.display = 'none';
      }
    }

    if (statusEl) {
      if (mp.mode === 'solo') {
        statusEl.style.background = 'rgba(15, 23, 42, 0.75)';
        statusEl.style.border = '1px solid rgba(148, 163, 184, 0.35)';
        statusEl.style.color = '#e2e8f0';
      } else if (mp.connected) {
        statusEl.style.background = 'rgba(16, 185, 129, 0.22)';
        statusEl.style.border = '1.5px solid #34d399';
        statusEl.style.color = '#6ee7b7';
      } else {
        statusEl.style.background = 'rgba(251, 191, 36, 0.18)';
        statusEl.style.border = '1.5px solid #fbbf24';
        statusEl.style.color = '#fde68a';
      }
    }

    if (mp.mode === 'solo') {
      if (teamLabel) teamLabel.textContent = 'Your Team (Home)';
      if (oppTitle) oppTitle.textContent = 'Computer Opponent (Pokie Reel)';
      if (oppHint) oppHint.textContent = 'Spins when team changes';
      if (respinBtn) respinBtn.style.display = 'inline-block';
      if (statusEl) statusEl.textContent = `Mode: 1P vs Computer • Playing as ${localPlayerName}`;
    } else if (mp.mode === 'host') {
      const fmtLabel = mp.matchFormat === '5v5'
        ? `5v5 (${totalHumans}/10 Humans • ${cpuFillCount} Auto-CPU)`
        : '1v1';
      if (teamLabel) teamLabel.textContent = `Edit NRL Club (${mp.role === 'home' ? 'Home' : 'Away'})`;
      if (oppTitle) oppTitle.textContent = 'Player 2 Team (Away)';
      if (oppHint) oppHint.textContent = mp.connected ? `🟢 Room ${mp.roomCode} Live` : 'Click HOST MATCH to open room';
      if (respinBtn) respinBtn.style.display = 'none';
      if (statusEl) {
        statusEl.textContent = mp.connected
          ? `🟢 HOSTING ${fmtLabel} • CODE: ${mp.roomCode} • You are ${mp.role.toUpperCase()} (${LANE_NOTES[mp.myLaneIdx]})`
          : `Click HOST MATCH to create a Room CODE`;
      }
    } else {
      const fmtLabel = mp.matchFormat === '5v5'
        ? `5v5 (${totalHumans}/10 Humans • ${cpuFillCount} Auto-CPU)`
        : '1v1';
      if (teamLabel) teamLabel.textContent = `Edit NRL Club (${mp.role === 'away' ? 'Away' : 'Home'})`;
      if (oppTitle) oppTitle.textContent = 'Home Team (Host)';
      if (oppHint) oppHint.textContent = mp.connected ? '🟢 Synced with Host!' : 'Enter CODE & click JOIN MATCH';
      if (respinBtn) respinBtn.style.display = 'none';
      if (statusEl) {
        statusEl.textContent = mp.connected
          ? `🟠 JOINED ${fmtLabel} • CODE: ${mp.roomCode} • You are ${mp.role.toUpperCase()} (${LANE_NOTES[mp.myLaneIdx]})`
          : 'Enter Room CODE above, then click JOIN MATCH (or click a team card below)';
      }
    }

    render5v5ArenaCards();
  }

  function ensureSquadsPopulated() {
    if (!Array.isArray(state.homeSquad) || state.homeSquad.length !== 5) {
      state.homeSquad = pickDefaultSquadForTeam(
        state.homeTeam.id,
        5,
        state.multiplayer.role === 'home' ? localUserProfile : null
      );
    }
    if (!Array.isArray(state.awaySquad) || state.awaySquad.length !== 5) {
      state.awaySquad = pickDefaultSquadForTeam(
        state.awayTeam.id,
        5,
        state.multiplayer.role === 'away' ? localUserProfile : null
      );
    }
    syncSquadNamesWithSlots();
  }

  function getActiveEditableSquad() {
    ensureSquadsPopulated();
    return state.multiplayer.role === 'away' ? state.awaySquad : state.homeSquad;
  }

  function getActiveEditableTeam() {
    return state.multiplayer.role === 'away' ? state.awayTeam : state.homeTeam;
  }

  function setActiveEditableSquad(nextSquad) {
    ensureSquadsPopulated();
    if (state.multiplayer.role === 'away') {
      state.awaySquad = nextSquad;
    } else {
      state.homeSquad = nextSquad;
    }
  }

  function renderSquadSelectorUi() {
    if (!containerEl) return;
    const cardsContainer = containerEl.querySelector('#erc-squad-cards');
    if (!cardsContainer) return;

    ensureSquadsPopulated();
    const activeTeam = getActiveEditableTeam();
    const activeSquad = getActiveEditableSquad();
    const rosterPool = injectLoginPlayerIntoRoster(activeTeam.id, localPlayerName, localPlayerId);

    cardsContainer.innerHTML = '';

    for (let idx = 0; idx < 5; idx++) {
      const note = LANE_NOTES[idx];
      const playerObj = activeSquad[idx] || {
        id: `SLOT-${idx}`,
        name: `Player ${note}`,
        positionCode: 'UTL'
      };
      const isPickerOpen = state.openSquadPickerSlot === idx;

      const card = document.createElement('div');
      card.className = 'erc-squad-slot-card' + (playerObj.isLocalUser ? ' is-me-slot' : '');

      const header = document.createElement('div');
      header.className = 'erc-squad-slot-header';

      const pill = document.createElement('span');
      pill.className = 'erc-squad-note-pill font-sports';
      pill.textContent = note;

      const posTag = document.createElement('span');
      posTag.className = 'erc-squad-pos-tag';
      posTag.textContent = playerObj.isLocalUser ? 'YOU' : (playerObj.positionCode || 'NRL');

      header.appendChild(pill);
      header.appendChild(posTag);

      const nameEl = document.createElement('div');
      nameEl.className = 'erc-squad-player-name';
      nameEl.title = `${playerObj.name} (${playerObj.positionFull || playerObj.positionCode || 'Squad'})`;
      nameEl.textContent = playerObj.name;

      const changeBtn = document.createElement('button');
      changeBtn.type = 'button';
      changeBtn.className = 'sports-btn erc-change-player-btn font-sports';
      changeBtn.setAttribute('data-squad-slot', String(idx));
      changeBtn.textContent = isPickerOpen ? 'Close List' : 'Change Player';

      changeBtn.addEventListener('click', () => {
        state.openSquadPickerSlot = state.openSquadPickerSlot === idx ? null : idx;
        renderSquadSelectorUi();
      });

      card.appendChild(header);
      card.appendChild(nameEl);
      card.appendChild(changeBtn);

      if (isPickerOpen) {
        const selectEl = document.createElement('select');
        selectEl.className = 'erc-player-picker-select';
        selectEl.setAttribute('aria-label', `Select player for lane ${note}`);

        const currentOption = document.createElement('option');
        currentOption.value = playerObj.id;
        currentOption.textContent = `Current: ${playerObj.name} (${playerObj.positionCode || 'NRL'})`;
        selectEl.appendChild(currentOption);

        const usedIds = new Set(
          activeSquad
            .filter((_, sIdx) => sIdx !== idx)
            .map((p) => p.id)
        );

        rosterPool.forEach((cand) => {
          if (cand.id === playerObj.id) return;
          const opt = document.createElement('option');
          opt.value = cand.id;
          const dupMark = usedIds.has(cand.id) ? ' [In Squad]' : '';
          opt.textContent = `${cand.name} (${cand.positionCode || 'NRL'})${dupMark}`;
          selectEl.appendChild(opt);
        });

        selectEl.value = playerObj.id;
        selectEl.addEventListener('change', async (ev) => {
          const pickedId = ev.target.value;
          const chosen = rosterPool.find((p) => p.id === pickedId);
          if (chosen) {
            const updatedSquad = [...activeSquad];
            updatedSquad[idx] = { ...chosen };
            setActiveEditableSquad(updatedSquad);
            state.openSquadPickerSlot = null;
            renderSquadSelectorUi();
            syncHudAndLegend();

            if (state.multiplayer.mode === 'join') {
              await sendGuestInputToHost({
                type: 'squadUpdate',
                side: state.multiplayer.role,
                squad: state.multiplayer.role === 'away' ? state.awaySquad : state.homeSquad
              });
              if (state.multiplayer.connected && state.multiplayer.roomCode) {
                try {
                  const patchKey = state.multiplayer.role === 'away' ? 'awaySquad' : 'homeSquad';
                  await writeRoomPatch(state.multiplayer.roomCode, { [patchKey]: updatedSquad });
                } catch (err) {}
              }
            } else if (state.multiplayer.mode === 'host' && state.multiplayer.connected && state.multiplayer.roomCode) {
              try {
                await writeRoomPatch(state.multiplayer.roomCode, {
                  homeSquad: state.homeSquad,
                  awaySquad: state.awaySquad
                });
              } catch (err) {}
            }
          }
        });

        card.appendChild(selectEl);
      }

      cardsContainer.appendChild(card);
    }
  }

  function syncTeamSelectionToUi() {
    if (!containerEl || !teamSelectEl) return;
    const myTeam = state.multiplayer.role === 'away' ? state.awayTeam : state.homeTeam;
    teamSelectEl.value = myTeam.id;
    containerEl.querySelector('#erc-player-swatch').style.background =
      `linear-gradient(135deg, ${myTeam.primary} 55%, ${myTeam.secondary} 55%)`;
    containerEl.querySelector('#erc-player-title').textContent = myTeam.name;
    containerEl.querySelector('#erc-player-chant').textContent = myTeam.chant;

    const oppTeam = state.multiplayer.role === 'away' ? state.homeTeam : state.awayTeam;
    containerEl.querySelector('#erc-pokie-name').textContent = oppTeam.name;
    containerEl.querySelector('#erc-pokie-sub').textContent = oppTeam.chant;
    const modeTag = state.multiplayer.matchFormat === '5v5' && state.multiplayer.mode !== 'solo'
      ? '5v5 (Auto-CPU Fill)'
      : '5-Player Squads (C–G)';
    containerEl.querySelector('#erc-matchup-summary').textContent =
      `${state.homeTeam.name} (Home) vs ${state.awayTeam.name} (Away) • ${modeTag}`;
    renderSquadSelectorUi();
    render5v5ArenaCards();

    const squadEl = containerEl.querySelector('#erc-wolfhound-squad');
    const facesRowEl = containerEl.querySelector('#erc-wolfhound-faces');
    if (squadEl && facesRowEl) {
      if (myTeam.isWolfHounds) {
        squadEl.style.display = 'block';
        facesRowEl.innerHTML = '';
        LANE_NOTES.forEach((note) => {
          const meta = WOLFHUND_FACES[note] || { title: note };
          const card = document.createElement('div');
          card.className = 'wolfhound-face-card';

          const faceCanvas = getWolfhoundFaceCanvas(note, myTeam);
          const displayCanvas = document.createElement('canvas');
          displayCanvas.width = faceCanvas.width;
          displayCanvas.height = faceCanvas.height;
          const dctx = displayCanvas.getContext('2d');
          dctx.imageSmoothingEnabled = false;
          dctx.drawImage(faceCanvas, 0, 0);

          const noteTag = document.createElement('span');
          noteTag.className = 'font-sports';
          noteTag.style.cssText = 'font-size:9.5px; font-weight:800; color:#fde047; line-height:1;';
          noteTag.textContent = `${note} • ${meta.title.split(' ')[0]}`;

          card.appendChild(displayCanvas);
          card.appendChild(noteTag);
          facesRowEl.appendChild(card);
        });
      } else {
        squadEl.style.display = 'none';
      }
    }
  }

  async function sendGuestInputToHost(inputPayload) {
    const mp = state.multiplayer;
    if (mp.mode !== 'join' || !mp.connected || !mp.roomCode) return;
    const seq = Date.now() + Math.floor(Math.random() * 100);
    try {
      await writeRoomPatch(mp.roomCode, {
        guestInput: {
          seq,
          fromId: localPlayerId,
          fromName: localPlayerName,
          side: mp.role,
          laneIdx: mp.myLaneIdx,
          ...inputPayload
        }
      });
    } catch (e) {
      console.warn('[Scrum & Bass] Guest input send failed:', e);
    }
  }

  function applyGuestInputOnHost(inp) {
    if (!inp || !inp.seq || inp.seq <= state.multiplayer.lastProcessedInputSeq) return;
    state.multiplayer.lastProcessedInputSeq = inp.seq;

    const senderSide = inp.side === 'home' ? 'home' : 'away';
    const senderLane = typeof inp.laneIdx === 'number' ? inp.laneIdx : 2;

    if (inp.type === 'squadUpdate' && Array.isArray(inp.squad) && inp.squad.length === 5) {
      if (senderSide === 'home') state.homeSquad = inp.squad;
      else state.awaySquad = inp.squad;
      renderSquadSelectorUi();
      return;
    }

    if (inp.type === 'teamSelect' && inp.teamId) {
      const picked = TEAMS.find((t) => t.id === inp.teamId);
      if (picked) {
        if (senderSide === 'away') {
          state.awayTeam = picked.id === state.homeTeam.id
            ? (TEAMS.find((t) => t.id !== state.homeTeam.id) || TEAMS[1])
            : picked;
          state.awaySquad = pickDefaultSquadForTeam(state.awayTeam.id, 5);
        } else {
          state.homeTeam = picked;
          state.homeSquad = pickDefaultSquadForTeam(state.homeTeam.id, 5, localUserProfile);
        }
        syncSquadNamesWithSlots();
        state.openSquadPickerSlot = null;
        syncTeamSelectionToUi();
        syncHudAndLegend();
      }
      return;
    }

    if (inp.type === 'coinChoice' && (inp.choice === 'heads' || inp.choice === 'tails')) {
      state.coinToss.choice = inp.choice;
      updateCoinTossUi();
      return;
    }

    if (inp.type === 'tossProceed' && state.coinToss.resolved) {
      beginKickoffSequence();
      return;
    }

    if (inp.type === 'steer') {
      if (is5v5Mode() && inp.fromId) {
        if (!state.multiplayer.slotInputs[inp.fromId]) {
          state.multiplayer.slotInputs[inp.fromId] = { leftHeld: false, rightHeld: false };
        }
        if (inp.dir === 'leftDown') state.multiplayer.slotInputs[inp.fromId].leftHeld = true;
        else if (inp.dir === 'leftUp') state.multiplayer.slotInputs[inp.fromId].leftHeld = false;
        else if (inp.dir === 'rightDown') state.multiplayer.slotInputs[inp.fromId].rightHeld = true;
        else if (inp.dir === 'rightUp') state.multiplayer.slotInputs[inp.fromId].rightHeld = false;
        return;
      }

      if (inp.dir === 'leftDown') {
        state.moveInput.leftHeld = true;
        state.moveInput.leftTapTimer = 0.22;
      } else if (inp.dir === 'leftUp') {
        state.moveInput.leftHeld = false;
      } else if (inp.dir === 'rightDown') {
        state.moveInput.rightHeld = true;
        state.moveInput.rightTapTimer = 0.22;
      } else if (inp.dir === 'rightUp') {
        state.moveInput.rightHeld = false;
      }
      return;
    }

    if (inp.type === 'noteDown' && inp.note) {
      if (state.playState === 'conversionKick') {
        const canKickConv = (state.conversion.isHomeKick && senderSide === 'home') || (!state.conversion.isHomeKick && senderSide === 'away');
        if (canKickConv) submitConversionStrike();
        return;
      }

      if (state.kick3D.active && state.kick3D.aiming && state.kick3D.kickingSide === senderSide) {
        if (performance.now() - (state.kick3D.aimStartedAt || 0) > 85) {
          release3DKickStrike();
        }
        return;
      }

      const clean = normalizeMidiNote(inp.note);
      if (state.playState === 'kickoff3D' && state.kick3D.kickingSide === senderSide && !state.kick3D.aiming) {
        state.kick3D.aiming = true;
        state.kick3D.holdMidi = clean;
        state.kick3D.aimStartedAt = performance.now();
        state.kick3D.aimElapsed = 0;
        state.kick3D.power = 0.35;
        state.kick3D.powerDir = 1;
        return;
      }

      const activeRoster = senderSide === 'home' ? state.homePlayers : state.awayPlayers;

      if (state.possession === senderSide && !state.kick3D.active && !state.kickBall.active && !state.passState.active) {
        if (is5v5Mode() && state.carrierIndex !== senderLane) {
          return;
        }

        if (inp.kickKind) {
          if (state.playState === 'retreating') return;
          if (!releasePlayTheBall()) return;
          const kicker = activeRoster[state.carrierIndex];
          if (kicker) {
            state.kick3D.active = true;
            state.kick3D.aiming = true;
            state.kick3D.landed = false;
            state.kick3D.kind = inp.kickKind;
            state.kick3D.kickingSide = senderSide;
            state.kick3D.receiverSide = senderSide === 'home' ? 'away' : 'home';
            state.kick3D.holdMidi = clean;
            state.kick3D.aimStartedAt = performance.now();
            state.kick3D.aimElapsed = 0;
            state.kick3D.power = 0.35;
            state.kick3D.powerDir = 1;
            state.kick3D.aimCurve = 0;
            state.kick3D.startX = kicker.x;
            state.kick3D.startY = kicker.y;
            state.kick3D.x = kicker.x;
            state.kick3D.y = kicker.y;
            state.kick3D.z = 0.03;
            state.kick3D.flightProgress = 0;
            state.kick3D.flightElapsed = 0;
            activeRoster.forEach((att, idx) => {
              att.offsideOnKick = senderSide === 'home'
                ? (idx !== state.carrierIndex && att.y < kicker.y)
                : (idx !== state.carrierIndex && att.y > kicker.y);
            });
          }
          return;
        }

        const m = clean.toUpperCase().match(/^([A-G])(#?)/);
        if (m && m[2] !== '#' && NOTE_TO_INDEX[m[1]] !== undefined) {
          const targetIdx = NOTE_TO_INDEX[m[1]];
          if (state.playState === 'retreating') return;
          if (!releasePlayTheBall()) return;
          const passer = activeRoster[state.carrierIndex];
          if (targetIdx === state.carrierIndex && passer) {
            passer.vy = senderSide === 'home' ? -0.22 : 0.22;
          } else if (passer) {
            const receiver = activeRoster[targetIdx];
            playPassSound();
            state.passState.active = true;
            state.passState.fromIdx = state.carrierIndex;
            state.passState.toIdx = targetIdx;
            state.passState.startX = passer.x;
            state.passState.startY = passer.y;
            state.passState.x = passer.x;
            state.passState.y = passer.y;
            state.passState.progress = 0;
            state.passState.elapsed = 0;
            state.passState.duration = 0.14 + Math.abs(targetIdx - state.carrierIndex) * 0.05;
            state.passState.isForwardPass = senderSide === 'home'
              ? (receiver.y < passer.y - 0.006)
              : false;
          }
        }
      } else if (state.possession !== senderSide) {
        if (is5v5Mode()) {
          const def = activeRoster[senderLane];
          if (def) def.pursuitTimer = 0.85;
        } else {
          const m = clean.toUpperCase().match(/^([A-G])(#?)/);
          if (m && m[2] !== '#' && NOTE_TO_INDEX[m[1]] !== undefined) {
            state.selectedDefenderIdx = NOTE_TO_INDEX[m[1]];
          }
        }
      }
      return;
    }

    if (inp.type === 'noteUp') {
      if (state.kick3D.active && state.kick3D.aiming && state.kick3D.kickingSide === senderSide) {
        release3DKickStrike();
      }
    }
  }

  function serializeCompactPlayers(arr) {
    return (arr || []).map((p) => ({
      x: Number((p.x || 0.5).toFixed(3)),
      y: Number((p.y || 0.5).toFixed(3)),
      vx: Number((p.vx || 0).toFixed(3)),
      vy: Number((p.vy || 0).toFixed(3)),
      animSpeedX: Number((p.animSpeedX || 0).toFixed(3)),
      animSpeedY: Number((p.animSpeedY || 0).toFixed(3)),
      strideTimer: Number((p.strideTimer || 0).toFixed(2)),
      overrun: Boolean(p.overrun),
      isScorer: Boolean(p.isScorer)
    }));
  }

  async function pushHostSnapshot(force = false) {
    const mp = state.multiplayer;
    if (mp.mode !== 'host' || !mp.connected || !mp.roomCode) return;
    const now = performance.now();
    if (!force && now - mp.lastSnapshotPush < 65) return;
    mp.lastSnapshotPush = now;

    const snapshot = {
      phase: state.phase,
      playState: state.playState,
      possession: state.possession,
      tackleCount: state.tackleCount,
      matchFormat: mp.matchFormat,
      homeSlots: mp.homeSlots,
      awaySlots: mp.awaySlots,
      homeTeamId: state.homeTeam.id,
      awayTeamId: state.awayTeam.id,
      homeSquad: state.homeSquad,
      awaySquad: state.awaySquad,
      homeScore: state.homeScore,
      awayScore: state.awayScore,
      matchTime: Number(state.matchTime.toFixed(1)),
      carrierIndex: state.carrierIndex,
      selectedDefenderIdx: state.selectedDefenderIdx,
      homePlayers: serializeCompactPlayers(state.homePlayers),
      awayPlayers: serializeCompactPlayers(state.awayPlayers),
      passState: { ...state.passState },
      kick3D: { ...state.kick3D, holdMidi: null },
      coinToss: { ...state.coinToss },
      tacklePause: { ...state.tacklePause },
      tryCelebration: {
        ...state.tryCelebration,
        confetti: []
      },
      conversion: { ...state.conversion },
      callouts: state.callouts.slice(-4),
      updatedAt: Date.now()
    };

    try {
      await writeRoomPatch(mp.roomCode, { snapshot });
    } catch (e) {
      console.warn('[Scrum & Bass] Snapshot push failed:', e);
    }
  }

  function enterActiveGameplayChrome() {
    if (startModalEl) startModalEl.style.display = 'none';
    if (hudEl) hudEl.style.display = 'flex';
    if (legendEl) legendEl.style.display = 'block';
    if (pianoStripEl) pianoStripEl.style.display = 'flex';
  }

  function applyHostSnapshotOnGuest(snap) {
    if (!snap || state.multiplayer.mode !== 'join') return;

    if (snap.matchFormat) state.multiplayer.matchFormat = snap.matchFormat;
    if (Array.isArray(snap.homeSlots) && snap.homeSlots.length === 5) {
      state.multiplayer.homeSlots = snap.homeSlots;
      const myHomeIdx = snap.homeSlots.findIndex((s) => s && s.id === localPlayerId);
      if (myHomeIdx !== -1) {
        state.multiplayer.role = 'home';
        state.multiplayer.myLaneIdx = myHomeIdx;
      }
    }
    if (Array.isArray(snap.awaySlots) && snap.awaySlots.length === 5) {
      state.multiplayer.awaySlots = snap.awaySlots;
      const myAwayIdx = snap.awaySlots.findIndex((s) => s && s.id === localPlayerId);
      if (myAwayIdx !== -1) {
        state.multiplayer.role = 'away';
        state.multiplayer.myLaneIdx = myAwayIdx;
      }
    }

    if (snap.homeTeamId) {
      state.homeTeam = TEAMS.find((t) => t.id === snap.homeTeamId) || state.homeTeam;
    }
    if (Array.isArray(snap.homeSquad) && snap.homeSquad.length === 5) {
      state.homeSquad = snap.homeSquad;
    }
    if (snap.awayTeamId) {
      state.awayTeam = TEAMS.find((t) => t.id === snap.awayTeamId) || state.awayTeam;
    }
    if (Array.isArray(snap.awaySquad) && snap.awaySquad.length === 5) {
      state.awaySquad = snap.awaySquad;
    }

    state.phase = snap.phase || state.phase;
    state.playState = snap.playState || state.playState;
    state.possession = snap.possession || state.possession;
    state.tackleCount = snap.tackleCount ?? state.tackleCount;
    state.homeScore = snap.homeScore ?? state.homeScore;
    state.awayScore = snap.awayScore ?? state.awayScore;
    if (typeof snap.matchTime === 'number') state.matchTime = snap.matchTime;
    if (typeof snap.carrierIndex === 'number') state.carrierIndex = snap.carrierIndex;
    if (typeof snap.selectedDefenderIdx === 'number') state.selectedDefenderIdx = snap.selectedDefenderIdx;

    if (Array.isArray(snap.homePlayers) && snap.homePlayers.length === 5) {
      state.homePlayers = snap.homePlayers.map((p, i) => Object.assign(makePlayerEntity(i, p.x, p.y), p));
    }
    if (Array.isArray(snap.awayPlayers) && snap.awayPlayers.length === 5) {
      state.awayPlayers = snap.awayPlayers.map((p, i) => Object.assign(makePlayerEntity(i, p.x, p.y), p));
    }
    if (snap.passState) state.passState = Object.assign({}, state.passState, snap.passState);
    if (snap.kick3D) state.kick3D = Object.assign({}, state.kick3D, snap.kick3D);
    if (snap.coinToss) state.coinToss = Object.assign({}, state.coinToss, snap.coinToss);
    if (snap.tacklePause) state.tacklePause = Object.assign({}, state.tacklePause, snap.tacklePause);
    if (snap.tryCelebration) {
      const wasActive = state.tryCelebration.active;
      state.tryCelebration = Object.assign({}, state.tryCelebration, snap.tryCelebration);
      if (snap.tryCelebration.active && !wasActive) {
        const team = snap.tryCelebration.scoringSide === 'home' ? state.homeTeam : state.awayTeam;
        const colors = ['#ef4444', '#ffffff', '#facc15', team.primary, team.secondary, '#38bdf8'];
        state.tryCelebration.confetti = Array.from({ length: 60 }, () => ({
          x: Math.random(), y: -0.05 - Math.random() * 0.35,
          vx: (Math.random() - 0.5) * 0.35, vy: 0.28 + Math.random() * 0.42,
          size: 5 + Math.random() * 7, rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 10, color: colors[Math.floor(Math.random() * colors.length)]
        }));
      }
    }
    if (snap.conversion) state.conversion = Object.assign({}, state.conversion, snap.conversion);
    if (Array.isArray(snap.callouts)) state.callouts = snap.callouts;

    if (state.phase === 'coinToss' || state.phase === 'playing') {
      enterActiveGameplayChrome();
      updateCoinTossUi();
    }

    syncTeamSelectionToUi();
    syncHudAndLegend();
  }

  async function linkMultiplayerRoom(mode, overrideSide = null, overrideLane = -1) {
    const statusEl = containerEl?.querySelector('#erc-mp-status');
    if (!window.firebaseDb || !window.firebaseRef || !window.firebaseSet) {
      if (statusEl) {
        statusEl.textContent = 'Firebase not ready yet — check window.firebaseDb exports.';
      }
      return;
    }

    const codeInput = containerEl?.querySelector('#erc-mp-code-input');
    const rawCode = (codeInput?.value || '').trim().toUpperCase();

    if (mode === 'solo') {
      detachMultiplayerRoom();
      state.multiplayer.mode = 'solo';
      state.multiplayer.role = 'home';
      state.multiplayer.myLaneIdx = 2;
      state.multiplayer.roomCode = '';
      state.homeSquad = pickDefaultSquadForTeam(state.homeTeam.id, 5, localUserProfile);
      updateMultiplayerUi();
      syncTeamSelectionToUi();
      return;
    }

    const preservedFormat = state.multiplayer.matchFormat || '1v1';
    const preferredJoinSide = overrideSide || state.multiplayer.role || 'away';
    detachMultiplayerRoom();
    state.multiplayer.matchFormat = preservedFormat;

    try {
      if (mode === 'host') {
        const code = rawCode || String(Math.floor(100 + Math.random() * 900));
        if (state.awayTeam.id === state.homeTeam.id) {
          state.awayTeam = TEAMS.find((t) => t.id !== state.homeTeam.id) || TEAMS[1];
        }
        state.multiplayer.mode = 'host';
        state.multiplayer.role = 'home';
        state.multiplayer.myLaneIdx = 2;
        state.multiplayer.roomCode = code;
        if (codeInput) codeInput.value = code;

        const initHomeSlots = [null, null, { id: localPlayerId, name: localPlayerName }, null, null];
        const initAwaySlots = [null, null, null, null, null];
        state.multiplayer.homeSlots = initHomeSlots;
        state.multiplayer.awaySlots = initAwaySlots;
        syncSquadNamesWithSlots();

        const roomRef = getRugbyRoomRef(code);
        await window.firebaseSet(roomRef, {
          roomCode: code,
          matchFormat: state.multiplayer.matchFormat,
          hostId: localPlayerId,
          hostName: localPlayerName,
          homeTeamId: state.homeTeam.id,
          awayTeamId: state.awayTeam.id,
          homeSquad: state.homeSquad,
          awaySquad: state.awaySquad,
          homeSlots: initHomeSlots,
          awaySlots: initAwaySlots,
          guestJoined: false,
          started: false,
          guestInput: null,
          snapshot: null,
          updatedAt: Date.now()
        });
        if (window.firebaseOnDisconnect) {
          window.firebaseOnDisconnect(roomRef).remove();
        }

        if (window.firebaseOnValue) {
          state.multiplayer.unsubscribe = window.firebaseOnValue(roomRef, (snap) => {
            const val = snap.val();
            if (!val) return;
            const justLinked = !state.multiplayer.guestJoined && Boolean(val.guestJoined);
            state.multiplayer.connected = true;
            state.multiplayer.guestJoined = Boolean(val.guestJoined);
            if (Array.isArray(val.homeSlots) && val.homeSlots.length === 5) {
              state.multiplayer.homeSlots = val.homeSlots;
            }
            if (Array.isArray(val.awaySlots) && val.awaySlots.length === 5) {
              state.multiplayer.awaySlots = val.awaySlots;
            }
            syncSquadNamesWithSlots();

            if (justLinked) {
              const guestLabel = val.guestName ? val.guestName : 'Player 2';
              addCallout(`🟢 LINKED WITH ${String(guestLabel).toUpperCase()}!`, 0.5, 0.35, '#34d399');
            }
            if (val.awayTeamId) {
              state.awayTeam = TEAMS.find((t) => t.id === val.awayTeamId) || state.awayTeam;
            }
            if (val.guestInput) {
              applyGuestInputOnHost(val.guestInput);
            }
            updateMultiplayerUi();
            syncTeamSelectionToUi();
          }, (err) => {
            console.error('[Scrum & Bass] Host listener error:', err);
            if (statusEl) statusEl.textContent = `Sync error: ${err.message || err.code}`;
          });
        }

        state.multiplayer.connected = true;
        updateMultiplayerUi();
        syncTeamSelectionToUi();
        return;
      }

      if (mode === 'join') {
        if (!rawCode) {
          if (statusEl) {
            statusEl.textContent = 'Enter the Host Room CODE in the yellow box first!';
          }
          codeInput?.focus();
          return;
        }

        const roomRef = getRugbyRoomRef(rawCode);
        let assignedSide = preferredJoinSide;
        let assignedLane = overrideLane >= 0 ? overrideLane : 2;
        let updatedHomeSlots = [null, null, null, null, null];
        let updatedAwaySlots = [null, null, null, null, null];

        if (window.firebaseGet) {
          const checkSnap = await window.firebaseGet(roomRef);
          const existing = checkSnap && checkSnap.val ? checkSnap.val() : null;
          if (!existing || !existing.hostId) {
            if (statusEl) {
              statusEl.textContent = `Room ${rawCode} not found — make sure Host clicked HOST MATCH first.`;
            }
            return;
          }
          state.multiplayer.matchFormat = existing.matchFormat || state.multiplayer.matchFormat;
          if (existing.homeTeamId) {
            state.homeTeam = TEAMS.find((t) => t.id === existing.homeTeamId) || state.homeTeam;
            if (state.awayTeam.id === state.homeTeam.id) {
              state.awayTeam = TEAMS.find((t) => t.id !== state.homeTeam.id) || TEAMS[1];
            }
          }
          if (Array.isArray(existing.homeSquad) && existing.homeSquad.length === 5) {
            state.homeSquad = existing.homeSquad;
          }
          if (Array.isArray(existing.awaySquad) && existing.awaySquad.length === 5) {
            state.awaySquad = existing.awaySquad;
          }

          updatedHomeSlots = Array.isArray(existing.homeSlots) && existing.homeSlots.length === 5
            ? [...existing.homeSlots]
            : [null, null, null, null, null];
          updatedAwaySlots = Array.isArray(existing.awaySlots) && existing.awaySlots.length === 5
            ? [...existing.awaySlots]
            : [null, null, null, null, null];

          const playerRecord = { id: localPlayerId, name: localPlayerName };

          if (state.multiplayer.matchFormat === '5v5') {
            if (assignedSide === 'home') {
              const res = claimFirstOpenSlot(updatedHomeSlots, playerRecord, overrideLane);
              if (res.laneIdx !== -1) {
                updatedHomeSlots = res.slots;
                assignedLane = res.laneIdx;
              } else {
                const fallback = claimFirstOpenSlot(updatedAwaySlots, playerRecord, overrideLane);
                updatedAwaySlots = fallback.slots;
                assignedSide = 'away';
                assignedLane = fallback.laneIdx !== -1 ? fallback.laneIdx : 2;
              }
            } else {
              const res = claimFirstOpenSlot(updatedAwaySlots, playerRecord, overrideLane);
              if (res.laneIdx !== -1) {
                updatedAwaySlots = res.slots;
                assignedLane = res.laneIdx;
              } else {
                const fallback = claimFirstOpenSlot(updatedHomeSlots, playerRecord, overrideLane);
                updatedHomeSlots = fallback.slots;
                assignedSide = 'home';
                assignedLane = fallback.laneIdx !== -1 ? fallback.laneIdx : 2;
              }
            }
          } else {
            assignedSide = 'away';
            assignedLane = 2;
            updatedAwaySlots[2] = playerRecord;
          }
        }

        state.multiplayer.mode = 'join';
        state.multiplayer.role = assignedSide;
        state.multiplayer.myLaneIdx = assignedLane;
        state.multiplayer.homeSlots = updatedHomeSlots;
        state.multiplayer.awaySlots = updatedAwaySlots;
        state.multiplayer.roomCode = rawCode;
        syncSquadNamesWithSlots();

        await writeRoomPatch(rawCode, {
          guestJoined: true,
          guestId: localPlayerId,
          guestName: localPlayerName,
          homeSlots: updatedHomeSlots,
          awaySlots: updatedAwaySlots,
          homeSquad: state.homeSquad,
          awaySquad: state.awaySquad,
          awayTeamId: state.awayTeam.id,
          updatedAt: Date.now()
        });

        if (window.firebaseOnValue) {
          state.multiplayer.unsubscribe = window.firebaseOnValue(roomRef, (snap) => {
            const val = snap.val();
            if (!val || !val.hostId) {
              if (statusEl) statusEl.textContent = `Host closed Room ${rawCode}.`;
              detachMultiplayerRoom();
              return;
            }
            state.multiplayer.connected = true;
            state.multiplayer.hostStarted = Boolean(val.started);
            if (val.matchFormat) state.multiplayer.matchFormat = val.matchFormat;
            if (Array.isArray(val.homeSlots) && val.homeSlots.length === 5) {
              state.multiplayer.homeSlots = val.homeSlots;
            }
            if (Array.isArray(val.awaySlots) && val.awaySlots.length === 5) {
              state.multiplayer.awaySlots = val.awaySlots;
            }
            if (val.homeTeamId) {
              state.homeTeam = TEAMS.find((t) => t.id === val.homeTeamId) || state.homeTeam;
              if (state.awayTeam.id === state.homeTeam.id) {
                state.awayTeam = TEAMS.find((t) => t.id !== state.homeTeam.id) || TEAMS[1];
              }
            }
            if (val.snapshot) {
              applyHostSnapshotOnGuest(val.snapshot);
            } else if (val.started && state.phase === 'menu') {
              state.phase = 'playing';
              state.playState = 'waitingForPlay';
              enterActiveGameplayChrome();
            }
            updateMultiplayerUi();
            syncTeamSelectionToUi();
          }, (err) => {
            console.error('[Scrum & Bass] Guest listener error:', err);
            if (statusEl) statusEl.textContent = `Sync error: ${err.message || err.code}`;
          });
        }

        state.multiplayer.connected = true;
        updateMultiplayerUi();
        syncTeamSelectionToUi();
      }
    } catch (err) {
      console.error('[Scrum & Bass] Multiplayer link failed:', err);
      if (statusEl) {
        statusEl.textContent = `Connection failed: ${err.message || 'Check Firebase rules/exports'}`;
      }
    }
  }

  function addCallout(text, x, y, color = '#fef08a') {
    state.callouts.push({ text, x, y, color, life: 1.2 });
  }

  function updateCoinTossUi() {
    if (!containerEl) return;
    const headsBtn = containerEl.querySelector('#erc-toss-heads-btn');
    const tailsBtn = containerEl.querySelector('#erc-toss-tails-btn');
    const statusText = containerEl.querySelector('#erc-toss-status');
    const proceedBtn = containerEl.querySelector('#erc-toss-proceed-btn');

    if (headsBtn) headsBtn.classList.toggle('active-choice', state.coinToss.choice === 'heads');
    if (tailsBtn) tailsBtn.classList.toggle('active-choice', state.coinToss.choice === 'tails');

    if (statusText) {
      if (!state.coinToss.active && !state.coinToss.resolved) {
        statusText.textContent = `Called ${state.coinToss.choice.toUpperCase()}. Flipping coin...`;
      } else if (state.coinToss.active) {
        statusText.textContent = `Coin spinning in the air... Called ${state.coinToss.choice.toUpperCase()}!`;
      } else if (state.coinToss.resolved) {
        statusText.textContent = state.coinToss.playerWon
          ? `WON TOSS (${state.coinToss.outcome.toUpperCase()})! ${state.awayTeam.name} kicks off — Home/P1 receives!`
          : `LOST TOSS (${state.coinToss.outcome.toUpperCase()})! Home/P1 kicks off — ${state.awayTeam.name} receives!`;
      }
    }

    if (proceedBtn) {
      proceedBtn.disabled = !state.coinToss.resolved;
      proceedBtn.style.opacity = state.coinToss.resolved ? '1' : '0.45';
    }
  }

  function setCoinChoice(choice) {
    const normalized = choice === 'tails' ? 'tails' : 'heads';
    state.coinToss.choice = normalized;
    updateCoinTossUi();
    if (state.multiplayer.mode === 'join') {
      sendGuestInputToHost({ type: 'coinChoice', choice: normalized });
    }
  }

  function triggerCoinFlip() {
    resetAllBallFlightFlags();
    state.phase = 'coinToss';
    state.playState = 'coinToss';
    state.coinToss.active = true;
    state.coinToss.resolved = false;
    state.coinToss.playerWon = null;
    state.coinToss.outcome = null;
    state.coinToss.flipTimer = 0;
    state.coinToss.flipDuration = 1.1;

    enterActiveGameplayChrome();
    syncHudAndLegend();
    updateCoinTossUi();
    playRefWhistle('short');
  }

  function resolveCoinFlip() {
    const landed = Math.random() < 0.5 ? 'heads' : 'tails';
    const won = landed === state.coinToss.choice;
    state.coinToss.active = false;
    state.coinToss.resolved = true;
    state.coinToss.outcome = landed;
    state.coinToss.playerWon = won;

    if (won) {
      state.coinToss.kickoffBy = 'away';
      state.coinToss.receiverSide = 'home';
    } else {
      state.coinToss.kickoffBy = 'home';
      state.coinToss.receiverSide = 'away';
    }

    updateCoinTossUi();
    addCallout(
      won
        ? `${landed.toUpperCase()}! TOSS WON — RECEIVE KICKOFF!`
        : `${landed.toUpperCase()}! TOSS LOST — KICK OFF!`,
      0.5,
      0.48,
      won ? '#4ade80' : '#fda4af'
    );
    pushHostSnapshot(true);
  }

  function beginKickoffSequence() {
    resetAllBallFlightFlags();
    const kickerSide = state.coinToss.kickoffBy || 'away';
    const receiverSide = state.coinToss.receiverSide || (kickerSide === 'away' ? 'home' : 'away');

    state.phase = 'playing';
    state.possession = receiverSide;
    state.playState = 'kickoff3D';
    state.tackleCount = 0;

    const kickerStartY = kickerSide === 'home' ? 0.84 : 0.16;
    const receiverStartY = receiverSide === 'home' ? 0.62 : 0.38;

    state.homePlayers = [];
    state.awayPlayers = [];
    for (let i = 0; i < 5; i++) {
      const hy = kickerSide === 'home' ? (i === 2 ? kickerStartY : 0.72) : receiverStartY;
      const ay = kickerSide === 'away' ? (i === 2 ? kickerStartY : 0.28) : receiverStartY;
      state.homePlayers.push(makePlayerEntity(i, LANES[i], hy));
      state.awayPlayers.push(makePlayerEntity(i, LANES[i], ay));
    }
    state.carrierIndex = 2;
    state.selectedDefenderIdx = 2;

    const kickerObj = kickerSide === 'home' ? state.homePlayers[2] : state.awayPlayers[2];
    state.kick3D.active = true;
    state.kick3D.aiming = true;
    state.kick3D.landed = false;
    state.kick3D.kind = 'kickoff';
    state.kick3D.kickingSide = kickerSide;
    state.kick3D.receiverSide = receiverSide;
    state.kick3D.holdMidi = null;
    state.kick3D.aimStartedAt = performance.now();
    state.kick3D.aimElapsed = 0;
    state.kick3D.power = 0.45;
    state.kick3D.powerDir = 1;
    state.kick3D.powerSpeed = 1.55;
    state.kick3D.aimCurve = 0;
    state.kick3D.startX = kickerObj ? kickerObj.x : 0.5;
    state.kick3D.startY = kickerObj ? kickerObj.y : kickerStartY;
    state.kick3D.x = state.kick3D.startX;
    state.kick3D.y = state.kick3D.startY;
    state.kick3D.z = 0.04;
    state.kick3D.vx = 0;
    state.kick3D.vy = 0;
    state.kick3D.vz = 0;
    state.kick3D.curveAccelX = 0;
    state.kick3D.flightProgress = 0;
    state.kick3D.flightElapsed = 0;
    state.kick3D.flightDuration = 1.15;
    state.kick3D.bounceCount = 0;
    state.kick3D.aiChargeTimer = 0.85;

    syncHudAndLegend();
    playRefWhistle('long');

    if (kickerSide === 'home') {
      addCallout('PRESS OR RELEASE KICK KEY TO KICK OFF! STEER FOR CURVE!', 0.5, 0.74, '#fde047');
    } else {
      addCallout(`${state.awayTeam.name.toUpperCase()} AIMING KICKOFF — GET READY TO RECEIVE!`, 0.5, 0.45, '#67e8f9');
    }
    pushHostSnapshot(true);
  }

  function start3DKickAimOrCharge(kind, midiKey = null) {
    if (state.phase !== 'playing') return;
    if (state.playState === 'tryCelebration' || state.playState === 'conversionKick' || state.playState === 'turnoverPause') return;

    if (state.playState === 'kickoff3D') {
      if (!state.kick3D.active || state.kick3D.kickingSide !== 'home') return;
      state.kick3D.aiming = true;
      state.kick3D.landed = false;
      state.kick3D.holdMidi = normalizeMidiNote(midiKey);
      state.kick3D.aimStartedAt = performance.now();
      state.kick3D.aimElapsed = 0;
      state.kick3D.power = 0.35;
      state.kick3D.powerDir = 1;
      return;
    }

    if (state.possession !== 'home' || state.kick3D.active || state.kickBall.active || state.passState.active) return;
    if (is5v5Mode() && state.carrierIndex !== state.multiplayer.myLaneIdx) return;
    if (state.playState === 'retreating') {
      const c = state.homePlayers[state.carrierIndex];
      if (c) addCallout('WAIT FOR DEFENSE TO GET ONSIDE!', c.x, c.y - 0.04, '#fcd34d');
      return;
    }
    if (!releasePlayTheBall()) return;

    const kicker = state.homePlayers[state.carrierIndex];
    if (!kicker) return;

    state.kick3D.active = true;
    state.kick3D.aiming = true;
    state.kick3D.landed = false;
    state.kick3D.kind = kind;
    state.kick3D.kickingSide = 'home';
    state.kick3D.receiverSide = 'away';
    state.kick3D.holdMidi = normalizeMidiNote(midiKey);
    state.kick3D.aimStartedAt = performance.now();
    state.kick3D.aimElapsed = 0;
    state.kick3D.power = 0.38;
    state.kick3D.powerDir = 1;
    state.kick3D.powerSpeed = kind === 'chip' ? 1.85 : 1.55;
    state.kick3D.aimCurve = 0;
    state.kick3D.startX = kicker.x;
    state.kick3D.startY = kicker.y;
    state.kick3D.x = kicker.x;
    state.kick3D.y = kicker.y;
    state.kick3D.z = 0.03;
    state.kick3D.flightProgress = 0;
    state.kick3D.flightElapsed = 0;
    state.kick3D.bounceCount = 0;

    state.homePlayers.forEach((att, idx) => {
      att.offsideOnKick = idx !== state.carrierIndex && att.y < kicker.y;
    });

    const labelMap = { bomb: '3D BOMB AIM', grubber: '3D GRUBBER AIM', chip: '3D CHIP KICK AIM' };
    addCallout(`${labelMap[kind] || '3D KICK'} — RELEASE OR TAP AGAIN TO STRIKE!`, kicker.x, kicker.y - 0.05, '#fde047');
  }

  function release3DKickStrike() {
    const k3 = state.kick3D;
    if (!k3.active || !k3.aiming) return;
    k3.aiming = false;
    k3.landed = false;
    k3.holdMidi = null;
    k3.aimStartedAt = 0;
    k3.aimElapsed = 0;

    if (k3.kind !== 'kickoff') {
      const roster = k3.kickingSide === 'home' ? state.homePlayers : state.awayPlayers;
      const kicker = roster[state.carrierIndex];
      if (kicker) {
        k3.startX = kicker.x;
        k3.startY = kicker.y;
        k3.x = kicker.x;
        k3.y = kicker.y;
      }
    }

    const dirSign = k3.kickingSide === 'home' ? -1 : 1;
    const p = Math.max(0.15, Math.min(1.0, k3.power));

    let distanceY = 0.42;
    let peakZ = 0.42;
    let duration = 1.05;

    if (k3.kind === 'kickoff') {
      distanceY = 0.24 + p * 0.28;
      peakZ = 0.26 + p * 0.32;
      duration = 0.95 + p * 0.35;
    } else if (k3.kind === 'bomb') {
      distanceY = 0.25 + p * 0.36;
      peakZ = 0.35 + p * 0.48;
      duration = 1.0 + p * 0.45;
    } else if (k3.kind === 'grubber') {
      distanceY = 0.16 + p * 0.28;
      peakZ = 0.04 + p * 0.05;
      duration = 0.65 + p * 0.30;
    } else if (k3.kind === 'chip') {
      distanceY = 0.11 + p * 0.18;
      peakZ = 0.16 + p * 0.16;
      duration = 0.58 + p * 0.24;
    }

    const targetY = Math.min(0.89, Math.max(0.11, k3.startY + dirSign * distanceY));
    const curveLateral = k3.aimCurve * (0.14 + p * 0.18);
    const targetX = Math.min(0.94, Math.max(0.06, k3.startX + curveLateral));

    k3.flightDuration = Math.max(0.25, duration);
    k3.flightProgress = 0;
    k3.flightElapsed = 0;
    k3.vx = (targetX - k3.startX) / k3.flightDuration;
    k3.vy = (targetY - k3.startY) / k3.flightDuration;
    k3.curveAccelX = k3.aimCurve * 0.26 * dirSign;
    k3.vz = (4 * peakZ) / k3.flightDuration;

    playKickSound(k3.kind === 'grubber' ? 'grubber' : 'bomb');
    addCallout(
      `${k3.kind.toUpperCase()} (${Math.round(p * 100)}% POWER)!`,
      k3.startX,
      Math.max(0.14, k3.startY - 0.05),
      '#7dd3fc'
    );
  }

  function getClosestDefenderIdxToCarrier() {
    const carrier = state.awayPlayers[state.carrierIndex];
    if (!carrier || state.homePlayers.length === 0) return state.selectedDefenderIdx;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < state.homePlayers.length; i++) {
      const d = Math.hypot(state.homePlayers[i].x - carrier.x, (state.homePlayers[i].y - carrier.y) * 0.75);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  function getNearestLaneToX(xVal) {
    let bestLane = 2;
    let bestDiff = Infinity;
    for (let i = 0; i < LANES.length; i++) {
      const diff = Math.abs(LANES[i] - xVal);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestLane = i;
      }
    }
    return bestLane;
  }

  function armDefenderReactionWindow(carrierObj, reasonPrefix = '') {
    if (is5v5Mode()) return;
    const laneIdx = getNearestLaneToX(carrierObj.x);
    const closestDef = getClosestDefenderIdxToCarrier();
    state.defSwitchChallenge.active = true;
    state.defSwitchChallenge.targetLane = laneIdx;
    state.defSwitchChallenge.requiredDefIdx = closestDef;
    state.defSwitchChallenge.timer = 0;
    state.defSwitchChallenge.windowSec = laneIdx === 0 || laneIdx === 4 ? 0.92 : 1.12;
    state.defSwitchChallenge.failedBreak = false;
    state.aiLastTrackedLane = laneIdx;

    if (reasonPrefix) {
      addCallout(
        `${reasonPrefix} PRESS ${LANE_NOTES[closestDef]} FAST!`,
        carrierObj.x,
        Math.min(0.82, Math.max(0.16, carrierObj.y - 0.03)),
        '#fde047'
      );
    }
  }

  function initTeamSelectors() {
    teamSelectEl.innerHTML = '';
    TEAMS.forEach((t) => {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.name;
      teamSelectEl.appendChild(opt);
    });
    teamSelectEl.value = state.homeTeam.id;
    syncTeamSelectionToUi();
  }

  function startPokieSpin() {
    if (!containerEl || state.multiplayer.mode !== 'solo') return;
    const candidates = TEAMS.filter((t) => t.id !== state.homeTeam.id);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || TEAMS[2];
    state.pokie.spinning = true;
    state.pokie.timer = 0;
    state.pokie.duration = 1.2;
    state.pokie.tickAccum = 0;
    state.pokie.targetId = chosen.id;
    const badge = containerEl.querySelector('#erc-reel-badge');
    badge.textContent = 'SPINNING';
    badge.style.background = '#fbbf24';
    badge.style.color = '#020617';
  }

  function stepPokieReel(dt) {
    if (!state.pokie.spinning || !containerEl) return;
    state.pokie.timer += dt;
    state.pokie.tickAccum += dt;
    const progress = Math.min(1, state.pokie.timer / state.pokie.duration);
    const interval = 0.05 + progress * 0.15;

    if (state.pokie.tickAccum >= interval) {
      state.pokie.tickAccum = 0;
      state.pokie.index = (state.pokie.index + 1) % TEAMS.length;
      const shown = TEAMS[state.pokie.index];
      containerEl.querySelector('#erc-pokie-name').textContent = shown.name;
      containerEl.querySelector('#erc-pokie-sub').textContent = shown.chant;
    }

    if (progress >= 1) {
      state.pokie.spinning = false;
      const landed = TEAMS.find((t) => t.id === state.pokie.targetId) || TEAMS[2];
      state.awayTeam = landed;
      state.awaySquad = pickDefaultSquadForTeam(state.awayTeam.id, 5);
      containerEl.querySelector('#erc-pokie-name').textContent = landed.name;
      containerEl.querySelector('#erc-pokie-sub').textContent = landed.chant;
      const badge = containerEl.querySelector('#erc-reel-badge');
      badge.textContent = 'LOCKED';
      badge.style.background = 'rgba(16, 185, 129, 0.2)';
      badge.style.color = '#a7f3d0';
      syncTeamSelectionToUi();
      syncHudAndLegend();
    }
  }

  function refreshKeybindButtons() {
    if (!containerEl) return;
    containerEl.querySelectorAll('.erc-key-btn').forEach((btn) => {
      const action = btn.getAttribute('data-bind-action');
      const bind = state.actionBinds[action];
      if (!bind) return;
      const listening = state.listeningAction === action;
      btn.textContent = listening ? 'PLAY MIDI KEY...' : bind.label;
      btn.classList.toggle('listening', listening);
    });
    syncHudAndLegend();
  }

  function syncHudAndLegend() {
    if (!containerEl) return;
    containerEl.querySelector('#erc-hud-home-name').textContent = state.homeTeam.name;
    containerEl.querySelector('#erc-hud-away-name').textContent = state.awayTeam.name;
    containerEl.querySelector('#erc-hud-home-score').textContent = String(state.homeScore);
    containerEl.querySelector('#erc-hud-away-score').textContent = String(state.awayScore);

    const isAwayView = state.multiplayer.role === 'away';
    const hasAttack = isAwayView ? state.possession === 'away' : state.possession === 'home';
    const posEl = containerEl.querySelector('#erc-hud-possession');
    const slotTag = is5v5Mode() ? ` • YOU: ${LANE_NOTES[state.multiplayer.myLaneIdx]}` : '';
    posEl.textContent = hasAttack
      ? `ATTACK • T ${state.tackleCount}/${state.maxTackles - 1}${slotTag}`
      : `DEFENSE • T ${state.tackleCount}/${state.maxTackles - 1}${slotTag}`;
    posEl.style.color = hasAttack ? '#fde047' : '#fda4af';

    const mins = Math.floor(Math.max(0, state.matchTime) / 60);
    const secs = Math.floor(Math.max(0, state.matchTime) % 60);
    containerEl.querySelector('#erc-hud-clock').textContent =
      `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    containerEl.querySelector('#erc-leg-left').textContent = state.actionBinds.moveLeft.label;
    containerEl.querySelector('#erc-leg-right').textContent = state.actionBinds.moveRight.label;
    containerEl.querySelector('#erc-leg-bomb').textContent = state.actionBinds.bomb.label;
    containerEl.querySelector('#erc-leg-grubber').textContent = state.actionBinds.grubber.label;
    const chipLeg = containerEl.querySelector('#erc-leg-chip');
    if (chipLeg && state.actionBinds.chipKick) chipLeg.textContent = state.actionBinds.chipKick.label;
  }

  function startConversionKick(isHomeKick, scorerNote = 'E', scorerLaneX = 0.5) {
    resetAllBallFlightFlags();
    state.playState = 'conversionKick';
    state.conversion.active = true;
    state.conversion.isHomeKick = isHomeKick;
    state.conversion.kickerNote = scorerNote || 'E';
    state.conversion.teeX = (scorerLaneX - 0.5) * 1.4;
    state.conversion.aimOffset = 0;
    state.conversion.sliderPos = -0.9;
    state.conversion.sliderDir = 1;
    state.conversion.sliderSpeed = isHomeKick ? 3.2 : 2.8;
    state.conversion.kicked = false;
    state.conversion.kickTimer = 0;
    state.conversion.ballX = state.conversion.teeX * 4;
    state.conversion.ballY = 0.4;
    state.conversion.ballZ = -16;
    state.conversion.ballVx = 0;
    state.conversion.ballVy = 0;
    state.conversion.ballVz = 0;
    state.conversion.resultText = '';
  }

  function submitConversionStrike() {
    const conv = state.conversion;
    if (!conv.active || conv.kicked) return;
    conv.kicked = true;
    conv.kickTimer = 0;

    const effectiveAim = conv.sliderPos * 0.75 + conv.aimOffset * 1.35;
    const targetPostX = conv.ballX + effectiveAim * 4.4;
    const onTarget = Math.abs(targetPostX) <= 2.65;

    playConversionKickSound(onTarget);

    if (onTarget) {
      if (conv.isHomeKick) {
        state.homeScore += 2;
        if (bridgeRef && bridgeRef.getState().gameStats) {
          bridgeRef.getState().gameStats.perfect += 2;
        }
      } else {
        state.awayScore += 2;
      }
      conv.resultText = 'CONVERSION GOAL! +2 PTS!';
      conv.ballVx = (targetPostX - conv.ballX) * 0.95;
      conv.ballVy = 6.2;
      conv.ballVz = 38;
      syncHudAndLegend();
    } else {
      conv.resultText = targetPostX < 0 ? 'WIDE LEFT! NO GOAL' : 'WIDE RIGHT! NO GOAL';
      conv.ballVx = (targetPostX - conv.ballX) * 0.95;
      conv.ballVy = 3.5;
      conv.ballVz = 24;
    }
  }

  function triggerTryCelebration(scoringSide, scorerLabel = '', scorerIdx = 2) {
    const team = scoringSide === 'home' ? state.homeTeam : state.awayTeam;
    const squad = scoringSide === 'home' ? state.homeSquad : state.awaySquad;
    const scorerFullName = getSquadPlayerName(team, squad, scorerIdx, scorerLabel);
    const roster = scoringSide === 'home' ? state.homePlayers : state.awayPlayers;
    roster.forEach((p, idx) => { p.isScorer = idx === scorerIdx; });

    state.nextPossessionAfterConversion = scoringSide === 'home' ? 'away' : 'home';

    resetAllBallFlightFlags();
    state.playState = 'tryCelebration';
    state.defSwitchChallenge.active = false;

    state.tryCelebration.active = true;
    state.tryCelebration.timer = 0;
    state.tryCelebration.duration = 2.0;
    state.tryCelebration.scoringSide = scoringSide;
    state.tryCelebration.scorerLabel = scorerLabel;
    state.tryCelebration.scorerFullName = scorerFullName;
    state.tryCelebration.teamName = team.name;

    const colors = ['#ef4444', '#ffffff', '#facc15', team.primary, team.secondary, '#38bdf8'];
    state.tryCelebration.confetti = Array.from({ length: 95 }, () => ({
      x: Math.random(), y: -0.05 - Math.random() * 0.35,
      vx: (Math.random() - 0.5) * 0.35, vy: 0.28 + Math.random() * 0.42,
      size: 5 + Math.random() * 7, rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 10, color: colors[Math.floor(Math.random() * colors.length)]
    }));

    state.screenShake.timer = 0.38;
    state.screenShake.intensity = 16;
    playTryFanfare(scoringSide === 'home');
    syncHudAndLegend();
  }

  function rollSupportAlignment(playerObj, idx, carrierIdx, allowOverrun = true) {
    if (idx === carrierIdx) {
      playerObj.overrun = false; playerObj.depthJitter = 0; playerObj.lateralJitter = 0;
      return;
    }
    const dist = Math.abs(idx - carrierIdx);
    const willOverrun = allowOverrun && Math.random() < 0.05;
    playerObj.overrun = willOverrun;
    playerObj.overrunLead = willOverrun ? 0.025 + Math.random() * 0.02 : 0;
    playerObj.depthJitter = (Math.random() - 0.35) * 0.016 * dist;
    playerObj.lateralJitter = (Math.random() - 0.5) * 0.018;
    playerObj.nextRollTimer = 1.6 + Math.random() * 1.8;
  }

  function getDesiredSupportPos(playerObj, idx, carrier, attackDir) {
    if (idx === state.carrierIndex) return { x: playerObj.x, y: playerObj.y };
    const laneSteps = Math.abs(idx - state.carrierIndex);
    const echelonDepth = laneSteps * 0.052 + playerObj.depthJitter;
    const desiredX = Math.min(0.93, Math.max(0.07, LANES[idx] + playerObj.lateralJitter));

    let desiredY = playerObj.overrun
      ? carrier.y + attackDir * playerObj.overrunLead
      : carrier.y - attackDir * Math.max(0.025, echelonDepth);
    desiredY = Math.min(0.93, Math.max(0.13, desiredY));
    return { x: desiredX, y: desiredY };
  }

  function makePlayerEntity(i, x, y) {
    return {
      laneIndex: i, baseX: LANES[i], x, y, prevX: x, prevY: y,
      vx: 0, vy: 0, animSpeedX: 0, animSpeedY: 0,
      strideTimer: i * 0.18, overrun: false, overrunLead: 0,
      depthJitter: 0, lateralJitter: 0, nextRollTimer: 1.6 + Math.random() * 1.5,
      role: 'line', speedFactor: 1, slideFactor: 0.22, linePaceMult: 1,
      isScorer: false, missedTackleTimer: 0, pursuitTimer: 0
    };
  }

  function rollDefenderPhaseQuirks() {
    const defenders = state.possession === 'home' ? state.awayPlayers : state.homePlayers;
    defenders.forEach((d) => {
      const sluggishRoll = Math.random();
      if (sluggishRoll < 0.25) {
        d.speedFactor = 0.72 + Math.random() * 0.14;
      } else if (sluggishRoll < 0.35) {
        d.speedFactor = 1.08;
      } else {
        d.speedFactor = 1.0;
      }

      d.slideFactor = Math.random() < 0.32
        ? 0.14 + Math.random() * 0.06
        : 0.22 + Math.random() * 0.06;

      d.linePaceMult = Math.random() < 0.34
        ? 0.65 + Math.random() * 0.22
        : 1.0;
    });
  }

  function setupSetOfSix(possession, startY, carrierIdx = 2, preservePositions = false) {
    resetAllBallFlightFlags();
    state.possession = possession;
    state.carrierIndex = carrierIdx;
    state.selectedDefenderIdx = carrierIdx;
    state.tackleCount = 0;
    state.tryCelebration.active = false;
    state.conversion.active = false;
    state.defSwitchChallenge.active = false;
    state.defSwitchChallenge.failedBreak = false;
    state.aiWeaveDir = Math.random() < 0.5 ? -1 : 1;
    state.aiWeaveTimer = 1.0 + Math.random() * 0.8;
    state.aiLastTrackedLane = carrierIdx;
    state.playState = 'waitingForPlay';
    state.aiPlayTimer = 0.55;
    state.aiPassCooldown = 0.95 + Math.random() * 0.55;
    state.aiLastPassFrom = -1;

    const attackDir = possession === 'home' ? -1 : 1;
    const catcher = (possession === 'home' ? state.homePlayers : state.awayPlayers)[carrierIdx];
    const anchorY = preservePositions && catcher ? catcher.y : startY;
    const onsideY = Math.min(0.86, Math.max(0.14, anchorY + attackDir * 0.16));
    state.tacklePause.markY = anchorY;
    state.tacklePause.onsideY = onsideY;

    const prevHome = preservePositions && state.homePlayers.length === 5 ? state.homePlayers : null;
    const prevAway = preservePositions && state.awayPlayers.length === 5 ? state.awayPlayers : null;

    state.homePlayers = [];
    state.awayPlayers = [];

    for (let i = 0; i < 5; i++) {
      if (possession === 'home') {
        const hx = prevHome ? prevHome[i].x : LANES[i];
        const hy = prevHome
          ? (i === carrierIdx ? anchorY : Math.max(anchorY + 0.02, prevHome[i].y))
          : (i === carrierIdx ? anchorY : Math.min(0.91, anchorY + 0.045 + Math.abs(i - carrierIdx) * 0.025));
        const hp = makePlayerEntity(i, hx, hy);
        hp.prevX = prevHome ? prevHome[i].prevX : hx;
        hp.prevY = prevHome ? prevHome[i].prevY : hy;
        rollSupportAlignment(hp, i, carrierIdx, false);
        state.homePlayers.push(hp);

        const ax = prevAway ? prevAway[i].x : LANES[i];
        const ay = prevAway ? Math.min(anchorY - 0.05, prevAway[i].y) : onsideY;
        const ap = makePlayerEntity(i, ax, ay);
        ap.prevX = prevAway ? prevAway[i].prevX : ax;
        ap.prevY = prevAway ? prevAway[i].prevY : ay;
        state.awayPlayers.push(ap);
      } else {
        const ax = prevAway ? prevAway[i].x : LANES[i];
        const ay = prevAway
          ? (i === carrierIdx ? anchorY : Math.min(anchorY - 0.02, prevAway[i].y))
          : (i === carrierIdx ? anchorY : Math.max(0.14, anchorY - 0.045 - Math.abs(i - carrierIdx) * 0.025));
        const ap = makePlayerEntity(i, ax, ay);
        ap.prevX = prevAway ? prevAway[i].prevX : ax;
        ap.prevY = prevAway ? prevAway[i].prevY : ay;
        rollSupportAlignment(ap, i, carrierIdx, false);
        state.awayPlayers.push(ap);

        const hx = prevHome ? prevHome[i].x : LANES[i];
        const hy = prevHome ? Math.max(anchorY + 0.05, prevHome[i].y) : onsideY;
        const hp = makePlayerEntity(i, hx, hy);
        hp.prevX = prevHome ? prevHome[i].prevX : hx;
        hp.prevY = prevHome ? prevHome[i].prevY : hy;
        state.homePlayers.push(hp);
      }
    }

    rollDefenderPhaseQuirks();
    syncHudAndLegend();
  }

  function assignAiDefenderChasers() {
    const defenders = state.possession === 'home' ? state.awayPlayers : state.homePlayers;
    const chaserA = Math.floor(Math.random() * 5);
    const useSecondChaser = Math.random() < 0.72;
    const chaserB = useSecondChaser ? (chaserA + 2) % 5 : -1;
    defenders.forEach((d, idx) => { d.role = idx === chaserA || idx === chaserB ? 'chaser' : 'line'; });
    rollDefenderPhaseQuirks();
  }

  function tryTriggerAiPassForSide(side, forceDummyHalfPass = false) {
    if (state.possession !== side || state.passState.active || state.kickBall.active || state.kick3D.active) {
      return false;
    }
    const fromIdx = state.carrierIndex;
    if (isSlotHuman(side, fromIdx)) return false;

    const myRoster = side === 'home' ? state.homePlayers : state.awayPlayers;
    const oppRoster = side === 'home' ? state.awayPlayers : state.homePlayers;
    const passer = myRoster[fromIdx];
    if (!passer) return false;

    const humanTeammates = getHumanLaneIndices(side).filter((idx) => idx !== fromIdx);
    const allCandidates = [0, 1, 2, 3, 4].filter((idx) => {
      if (idx === fromIdx) return false;
      const isOnside = side === 'home'
        ? myRoster[idx].y >= passer.y - 0.015
        : myRoster[idx].y >= passer.y - 0.035;
      return isOnside;
    });

    const preferredPool = humanTeammates.filter((idx) => allCandidates.includes(idx));
    const candidates = preferredPool.length > 0
      ? preferredPool
      : allCandidates.filter((idx) => {
          if (Math.abs(idx - fromIdx) > 2) return false;
          if (!forceDummyHalfPass && idx === state.aiLastPassFrom && Math.random() < 0.65) return false;
          return true;
        });

    if (candidates.length === 0) return false;

    let bestIdx = candidates[0];
    let bestScore = -Infinity;
    for (const idx of candidates) {
      const rec = myRoster[idx];
      let minDefDist = Infinity;
      for (const def of oppRoster) {
        const d = Math.hypot(def.x - rec.x, (def.y - rec.y) * 1.15);
        if (d < minDefDist) minDefDist = d;
      }
      const humanBonus = isSlotHuman(side, idx) ? 0.55 : 0;
      const score = minDefDist + humanBonus + (Math.random() - 0.5) * 0.04;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = idx;
      }
    }

    const receiver = myRoster[bestIdx];
    const laneDist = Math.abs(bestIdx - fromIdx);
    const thrownForward = side === 'home' && receiver.y < passer.y - 0.006;
    if (thrownForward) return false;

    playPassSound();
    state.aiLastPassFrom = fromIdx;
    state.passState.active = true;
    state.passState.fromIdx = fromIdx;
    state.passState.toIdx = bestIdx;
    state.passState.startX = passer.x;
    state.passState.startY = passer.y;
    state.passState.x = passer.x;
    state.passState.y = passer.y;
    state.passState.progress = 0;
    state.passState.elapsed = 0;
    state.passState.duration = 0.15 + laneDist * 0.05;
    state.passState.isForwardPass = false;

    const recName = getSquadPlayerName(
      side === 'home' ? state.homeTeam : state.awayTeam,
      side === 'home' ? state.homeSquad : state.awaySquad,
      bestIdx,
      LANE_NOTES[bestIdx]
    );
    addCallout(
      `PASS → ${recName.toUpperCase()} (${LANE_NOTES[bestIdx]})!`,
      (passer.x + receiver.x) * 0.5,
      Math.max(0.16, Math.min(passer.y, receiver.y) - 0.025),
      side === 'home' ? '#67e8f9' : '#fda4af'
    );
    return true;
  }

  function triggerHandover(reasonText, nextPossession, nextStartY, color = '#fb7185', whistleStyle = 'long') {
    playRefWhistle(whistleStyle);
    resetAllBallFlightFlags();
    state.defSwitchChallenge.active = false;
    state.playState = 'turnoverPause';
    state.turnoverTimer = 1.25;
    state.nextPossession = nextPossession;
    state.nextStartY = nextStartY;

    const attackers = state.possession === 'home' ? state.homePlayers : state.awayPlayers;
    const c = attackers[state.carrierIndex] || { x: 0.5, y: 0.5 };
    addCallout(reasonText, c.x, Math.min(0.82, Math.max(0.18, c.y)), color);
    syncHudAndLegend();
  }

  function beginTackleAndRetreat() {
    resetAllBallFlightFlags();
    const attackers = state.possession === 'home' ? state.homePlayers : state.awayPlayers;
    const carrier = attackers[state.carrierIndex];

    state.tackleCount += 1;
    state.defSwitchChallenge.active = false;
    state.defSwitchChallenge.failedBreak = false;
    carrier.vy = 0; carrier.vx = 0;

    state.screenShake.timer = state.screenShake.duration;
    state.screenShake.intensity = 14;
    playTackleHitSound();
    playRefWhistle('short');

    const attackDir = state.possession === 'home' ? -1 : 1;

    if (state.tackleCount >= state.maxTackles) {
      const nextPos = state.possession === 'home' ? 'away' : 'home';
      const clampedY = Math.min(0.78, Math.max(0.22, carrier.y));
      triggerHandover(
        nextPos === 'away' ? '6TH TACKLE HANDOVER! DEFEND NOW!' : 'TURNOVER WON! YOUR BALL!',
        nextPos, clampedY, nextPos === 'away' ? '#fb7185' : '#4ade80', 'long'
      );
      return;
    }

    state.playState = 'retreating';
    state.tacklePause.timer = 0;
    state.tacklePause.markY = carrier.y;
    state.tacklePause.onsideY = Math.min(0.87, Math.max(0.13, carrier.y + attackDir * 0.16));

    attackers.forEach((att, idx) => rollSupportAlignment(att, idx, state.carrierIndex, state.possession === 'home'));
    syncHudAndLegend();
    addCallout(
      `TACKLE ${state.tackleCount}! ALL 5 DEFENDERS BACK 10m`,
      carrier.x, Math.min(0.85, Math.max(0.16, carrier.y - 0.04)), '#fde047'
    );
  }

  function releasePlayTheBall() {
    if (
      state.playState === 'retreating' ||
      state.playState === 'turnoverPause' ||
      state.playState === 'tryCelebration' ||
      state.playState === 'conversionKick' ||
      state.playState === 'kickoff3D'
    ) {
      return false;
    }
    if (state.playState === 'waitingForPlay') {
      state.playState = 'running';
      assignAiDefenderChasers();
      if (state.possession === 'away' && !isSlotHuman('away', state.carrierIndex) && state.awayPlayers[state.carrierIndex]) {
        armDefenderReactionWindow(state.awayPlayers[state.carrierIndex], 'PLAY ON!');
      }
    }
    return true;
  }

  function handleNoteCDEFG(targetIdx) {
    if (state.multiplayer.mode === 'join') {
      sendGuestInputToHost({ type: 'noteDown', note: LANE_NOTES[targetIdx] });
      return;
    }

    if (state.phase === 'coinToss' && !state.coinToss.resolved && !state.coinToss.active) {
      setCoinChoice(targetIdx % 2 === 0 ? 'heads' : 'tails');
      return;
    }
    if (state.phase !== 'playing') return;
    if (state.playState === 'conversionKick') { submitConversionStrike(); return; }
    if (state.playState === 'tryCelebration') return;

    if (state.kick3D.active && state.kick3D.aiming && state.kick3D.kickingSide === 'home') {
      if (performance.now() - (state.kick3D.aimStartedAt || 0) > 85) {
        release3DKickStrike();
      }
      return;
    }
    if (state.playState === 'kickoff3D') return;

    if (state.possession === 'away') {
      if (is5v5Mode()) {
        const myDef = state.homePlayers[state.multiplayer.myLaneIdx];
        if (myDef) {
          myDef.pursuitTimer = 0.85;
          addCallout(`${LANE_NOTES[state.multiplayer.myLaneIdx]} CHARGES AT BALL!`, myDef.x, myDef.y + 0.05, '#4ade80');
        }
        return;
      }
      state.selectedDefenderIdx = targetIdx;
      const def = state.homePlayers[targetIdx];
      if (def) {
        const closestDef = getClosestDefenderIdxToCarrier();
        if (targetIdx === closestDef || !state.defSwitchChallenge.active) {
          state.defSwitchChallenge.active = false;
          def.pursuitTimer = 0.85;
          addCallout(`${LANE_NOTES[targetIdx]} CHARGES AT BALL!`, def.x, def.y + 0.05, '#4ade80');
        } else {
          addCallout(`CLOSEST IS ${LANE_NOTES[closestDef]}!`, def.x, def.y + 0.05, '#fde047');
        }
      }
      return;
    }

    if (state.playState === 'retreating' || state.playState === 'turnoverPause') {
      const c = state.homePlayers[state.carrierIndex];
      if (c) addCallout('WAIT FOR DEFENSE TO GET ONSIDE!', c.x, c.y - 0.04, '#fcd34d');
      return;
    }
    if (state.passState.active || state.kickBall.active || state.kick3D.active) return;

    if (is5v5Mode() && state.carrierIndex !== state.multiplayer.myLaneIdx) {
      return;
    }

    const fromIdx = state.carrierIndex;
    const passer = state.homePlayers[fromIdx];
    if (!passer) return;

    if (targetIdx === fromIdx) {
      releasePlayTheBall();
      passer.vy = -0.22;
      addCallout(`${LANE_NOTES[targetIdx]} SCOOTS!`, passer.x, passer.y - 0.04, '#bae6fd');
      return;
    }

    const receiver = state.homePlayers[targetIdx];
    releasePlayTheBall();
    playPassSound();

    const thrownForward = receiver.y < passer.y - 0.006;
    const laneDist = Math.abs(targetIdx - fromIdx);

    state.passState.active = true;
    state.passState.fromIdx = fromIdx;
    state.passState.toIdx = targetIdx;
    state.passState.startX = passer.x; state.passState.startY = passer.y;
    state.passState.x = passer.x; state.passState.y = passer.y;
    state.passState.progress = 0;
    state.passState.elapsed = 0;
    state.passState.duration = 0.14 + laneDist * 0.05;
    state.passState.isForwardPass = thrownForward;
  }

  function highlightKickStripButton(kind) {
    if (!containerEl) return;
    const btn = containerEl.querySelector(`.kick-strip-btn[data-kick="${kind}"]`);
    if (btn) {
      btn.classList.add('active-note');
      setTimeout(() => btn.classList.remove('active-note'), 180);
    }
  }

  function launchKick(kind, midiKey = null) {
    highlightKickStripButton(kind);
    if (state.multiplayer.mode === 'join') {
      sendGuestInputToHost({ type: 'noteDown', note: midiKey || kind, kickKind: kind });
      return;
    }
    if (state.phase !== 'playing') return;
    if (state.playState === 'conversionKick') { submitConversionStrike(); return; }
    if (state.playState === 'tryCelebration') return;

    if (state.kick3D.active && state.kick3D.aiming && state.kick3D.kickingSide === 'home') {
      if (performance.now() - (state.kick3D.aimStartedAt || 0) > 85) {
        release3DKickStrike();
      }
      return;
    }
    if (state.playState === 'kickoff3D') {
      if (state.kick3D.kickingSide === 'home' && !state.kick3D.aiming) {
        start3DKickAimOrCharge('kickoff', midiKey);
      }
      return;
    }

    if (state.possession !== 'home') {
      const def = state.homePlayers[state.selectedDefenderIdx];
      if (def) addCallout('WIN POSSESSION FIRST TO KICK!', def.x, def.y - 0.04, '#fda4af');
      return;
    }
    if (state.kickBall.active || state.kick3D.active || state.passState.active) return;
    start3DKickAimOrCharge(kind, midiKey);
  }

  function highlightStripButton(letter) {
    if (!containerEl) return;
    const btn = containerEl.querySelector(`.piano-key-btn[data-note="${letter}"]`);
    if (btn) {
      btn.classList.add('active-note');
      setTimeout(() => btn.classList.remove('active-note'), 160);
    }
  }

  function matchBoundAction(clean) {
    if (doesMidiMatchBind(state.actionBinds.bomb, clean)) return 'bomb';
    if (doesMidiMatchBind(state.actionBinds.grubber, clean)) return 'grubber';
    if (doesMidiMatchBind(state.actionBinds.chipKick, clean)) return 'chip';
    if (doesMidiMatchBind(state.actionBinds.moveLeft, clean)) return 'moveLeft';
    if (doesMidiMatchBind(state.actionBinds.moveRight, clean)) return 'moveRight';
    return null;
  }

  function isKickBindMidi(clean) {
    return (
      doesMidiMatchBind(state.actionBinds.bomb, clean) ||
      doesMidiMatchBind(state.actionBinds.grubber, clean) ||
      doesMidiMatchBind(state.actionBinds.chipKick, clean)
    );
  }

  function onPianoNoteDown(noteStr) {
    const clean = normalizeMidiNote(noteStr);
    if (!clean) return;

    const freq = getNoteFrequency(clean);
    if (freq) playTone(freq, 0.22, 0.8);
    if (bridgeRef) bridgeRef.highlightKey(noteStr, 200, '#fde047');

    if (state.listeningAction) {
      const action = state.listeningAction;
      const upperNote = clean.toUpperCase();
      state.actionBinds[action] = {
        midi: clean,
        label: `🎹 ${upperNote}`,
        isDefault: false
      };
      state.listeningAction = null;
      saveActionBinds();
      if (containerEl) {
        containerEl.querySelector('#erc-keybind-notice').textContent =
          `✅ ${action.toUpperCase()} bound to MIDI note ${upperNote}!`;
      }
      refreshKeybindButtons();
      return;
    }

    const boundAction = matchBoundAction(clean);

    if (state.multiplayer.mode === 'join') {
      if (boundAction === 'moveLeft') {
        state.moveInput.leftHeld = true;
        sendGuestInputToHost({ type: 'steer', dir: 'leftDown' });
        return;
      }
      if (boundAction === 'moveRight') {
        state.moveInput.rightHeld = true;
        sendGuestInputToHost({ type: 'steer', dir: 'rightDown' });
        return;
      }
      if (boundAction === 'bomb' || boundAction === 'grubber' || boundAction === 'chip') {
        highlightKickStripButton(boundAction);
        sendGuestInputToHost({ type: 'noteDown', note: clean, kickKind: boundAction });
        return;
      }
      const m = clean.toUpperCase().match(/^([A-G])(#?)/);
      if (m && m[2] !== '#' && NOTE_TO_INDEX[m[1]] !== undefined) {
        highlightStripButton(m[1]);
        sendGuestInputToHost({ type: 'noteDown', note: clean });
      }
      return;
    }

    if (state.phase === 'coinToss' && !state.coinToss.resolved && !state.coinToss.active) {
      const mToss = clean.toUpperCase().match(/^([A-G])(#?)/);
      if (mToss && mToss[2] !== '#' && NOTE_TO_INDEX[mToss[1]] !== undefined) {
        setCoinChoice(NOTE_TO_INDEX[mToss[1]] % 2 === 0 ? 'heads' : 'tails');
      }
      return;
    }

    if (state.phase !== 'playing') return;

    if (state.playState === 'conversionKick') {
      if (boundAction === 'moveLeft') {
        state.moveInput.leftHeld = true; state.moveInput.leftTapTimer = 0.22; return;
      }
      if (boundAction === 'moveRight') {
        state.moveInput.rightHeld = true; state.moveInput.rightTapTimer = 0.22; return;
      }
      submitConversionStrike();
      return;
    }

    if (state.playState === 'tryCelebration') return;

    if (boundAction === 'moveLeft') {
      if (state.possession === 'home' && state.playState !== 'kickoff3D') {
        if (!is5v5Mode() || state.carrierIndex === state.multiplayer.myLaneIdx) releasePlayTheBall();
      }
      state.moveInput.leftHeld = true; state.moveInput.leftTapTimer = 0.22; state.moveInput.rightTapTimer = 0;
      return;
    }
    if (boundAction === 'moveRight') {
      if (state.possession === 'home' && state.playState !== 'kickoff3D') {
        if (!is5v5Mode() || state.carrierIndex === state.multiplayer.myLaneIdx) releasePlayTheBall();
      }
      state.moveInput.rightHeld = true; state.moveInput.rightTapTimer = 0.22; state.moveInput.leftTapTimer = 0;
      return;
    }

    if (state.playState === 'kickoff3D') {
      if (state.kick3D.kickingSide === 'home') {
        if (!state.kick3D.aiming) {
          start3DKickAimOrCharge('kickoff', clean);
        } else if (performance.now() - (state.kick3D.aimStartedAt || 0) > 85) {
          release3DKickStrike();
        }
      }
      return;
    }

    if (boundAction === 'bomb' || boundAction === 'grubber' || boundAction === 'chip') {
      launchKick(boundAction, clean);
      return;
    }

    if (state.kick3D.active && state.kick3D.aiming && state.kick3D.kickingSide === 'home') {
      if (performance.now() - (state.kick3D.aimStartedAt || 0) > 85) {
        release3DKickStrike();
      }
      return;
    }

    const m = clean.toUpperCase().match(/^([A-G])(#?)/);
    if (!m || m[2] === '#') return;
    const letter = m[1];
    if (NOTE_TO_INDEX[letter] !== undefined) {
      highlightStripButton(letter);
      handleNoteCDEFG(NOTE_TO_INDEX[letter]);
    }
  }

  function onPianoNoteUp(noteStr) {
    const clean = normalizeMidiNote(noteStr);
    if (!clean) return;
    state.kick3D.hasReceivedNoteOff = true;

    const boundAction = matchBoundAction(clean);

    if (state.multiplayer.mode === 'join') {
      if (boundAction === 'moveLeft') {
        state.moveInput.leftHeld = false;
        sendGuestInputToHost({ type: 'steer', dir: 'leftUp' });
      }
      if (boundAction === 'moveRight') {
        state.moveInput.rightHeld = false;
        sendGuestInputToHost({ type: 'steer', dir: 'rightUp' });
      }
      if (isKickBindMidi(clean) || boundAction === 'bomb' || boundAction === 'grubber' || boundAction === 'chip') {
        sendGuestInputToHost({ type: 'noteUp', note: clean });
      }
      return;
    }

    if (boundAction === 'moveLeft') state.moveInput.leftHeld = false;
    if (boundAction === 'moveRight') state.moveInput.rightHeld = false;

    if (state.kick3D.active && state.kick3D.aiming && state.kick3D.kickingSide === 'home') {
      const heldKey = normalizeMidiNote(state.kick3D.holdMidi);
      if (!heldKey || heldKey === clean || isKickBindMidi(clean) || state.kick3D.kind === 'kickoff') {
        if (performance.now() - (state.kick3D.aimStartedAt || 0) > 45) {
          release3DKickStrike();
        }
      }
    }
  }

  const midiOffUnsubscribers = [];
  if (typeof navigator !== 'undefined' && navigator.requestMIDIAccess) {
    navigator.requestMIDIAccess().then((midiAccess) => {
      if (!containerEl) return;
      const attachInput = (input) => {
        const handler = (ev) => {
          if (!ev || !ev.data || ev.data.length < 2) return;
          const cmd = ev.data[0] & 0xf0;
          const noteNum = ev.data[1];
          const vel = ev.data.length > 2 ? ev.data[2] : 0;
          if (cmd === 0x80 || (cmd === 0x90 && vel === 0)) {
            const names = midiNumberToNoteNames(noteNum);
            if (names.c4) onPianoNoteUp(names.c4);
            if (names.c3 && names.c3 !== names.c4) onPianoNoteUp(names.c3);
          }
        };
        input.addEventListener('midimessage', handler);
        midiOffUnsubscribers.push(() => {
          try { input.removeEventListener('midimessage', handler); } catch (e) {}
        });
      };
      midiAccess.inputs.forEach((inp) => attachInput(inp));
    }).catch(() => {});
  }

  async function startMatch() {
    if (state.multiplayer.mode === 'join') return;
    state.listeningAction = null;
    if (state.pokie.spinning) {
      state.pokie.spinning = false;
      state.awayTeam = TEAMS.find((t) => t.id === state.pokie.targetId) || TEAMS[2];
    }
    if (state.multiplayer.mode === 'host' && state.awayTeam.id === state.homeTeam.id) {
      state.awayTeam = TEAMS.find((t) => t.id !== state.homeTeam.id) || TEAMS[2];
    }
    syncSquadNamesWithSlots();
    state.homeScore = 0;
    state.awayScore = 0;
    state.matchTime = 120;

    if (state.multiplayer.mode === 'host' && state.multiplayer.connected && state.multiplayer.roomCode) {
      try {
        await writeRoomPatch(state.multiplayer.roomCode, {
          started: true,
          matchFormat: state.multiplayer.matchFormat,
          homeTeamId: state.homeTeam.id,
          awayTeamId: state.awayTeam.id,
          homeSquad: state.homeSquad,
          awaySquad: state.awaySquad
        });
      } catch (e) {
        console.warn('[Scrum & Bass] Failed to mark room started:', e);
      }
    }

    triggerCoinFlip();
  }

  function finishMatch() {
    if (state.phase === 'gameover') return;
    state.phase = 'gameover';
    playRefWhistle('long');

    const myScore = state.multiplayer.role === 'away' ? state.awayScore : state.homeScore;
    const oppScore = state.multiplayer.role === 'away' ? state.homeScore : state.awayScore;

    const outcome =
      state.homeScore > state.awayScore
        ? `🏆 ${state.homeTeam.name} Win!`
        : state.awayScore > state.homeScore
        ? `${state.awayTeam.name} Win!`
        : '🤝 Draw Match!';

    const summaryHtml =
      `<strong>${outcome}</strong><br>` +
      `<span style="color:#67e8f9;">${state.homeTeam.name}</span> <b>${state.homeScore}</b> – <b>${state.awayScore}</b> <span style="color:#fda4af;">${state.awayTeam.name}</span>`;

    const finalPoints = Math.max(0, myScore * 100 - oppScore * 25);

    stopErcRugby();
    bridgeRef.finishCustomMiniGame('Scrum & Bass', finalPoints, summaryHtml, () => startErcRugby(bridgeRef, true));
  }

  function recordPlayerVelocities(dt) {
    const all = [...state.homePlayers, ...state.awayPlayers];
    for (const p of all) {
      const dx = (p.x - p.prevX) / Math.max(0.001, dt);
      const dy = (p.y - p.prevY) / Math.max(0.001, dt);
      p.animSpeedX += (dx - p.animSpeedX) * Math.min(1, dt * 14);
      p.animSpeedY += (dy - p.animSpeedY) * Math.min(1, dt * 14);
      p.prevX = p.x; p.prevY = p.y;

      const totalSpeed = Math.hypot(p.animSpeedX, p.animSpeedY);
      if (totalSpeed > 0.018 && state.playState !== 'waitingForPlay' && state.playState !== 'turnoverPause' && state.playState !== 'tryCelebration') {
        p.strideTimer += dt * (4.8 + totalSpeed * 28);
      }
    }
  }

  function step3DKickSimulation(dt, userSteerX) {
    const k3 = state.kick3D;
    if (!k3.active) return false;

    if (k3.aiming) {
      k3.aimElapsed = (k3.aimElapsed || 0) + dt;

      if (k3.kind !== 'kickoff') {
        const roster = k3.kickingSide === 'home' ? state.homePlayers : state.awayPlayers;
        const kicker = roster[state.carrierIndex];
        if (kicker) {
          k3.startX = kicker.x;
          k3.startY = kicker.y;
          k3.x = kicker.x;
          k3.y = kicker.y;
        }
      }

      if (k3.kickingSide === 'home') {
        if (userSteerX !== 0) {
          k3.aimCurve = Math.max(-1, Math.min(1, k3.aimCurve + userSteerX * 1.45 * dt));
        }
        k3.power += k3.powerDir * k3.powerSpeed * dt;
        if (k3.power >= 1) { k3.power = 1; k3.powerDir = -1; }
        else if (k3.power <= 0.15) { k3.power = 0.15; k3.powerDir = 1; }

        if (k3.kind !== 'kickoff' && !k3.hasReceivedNoteOff && k3.aimElapsed >= 0.55) {
          release3DKickStrike();
        }
      } else if (state.multiplayer.mode === 'host' && (state.multiplayer.guestJoined || is5v5Mode())) {
        if (userSteerX !== 0) {
          k3.aimCurve = Math.max(-1, Math.min(1, k3.aimCurve - userSteerX * 1.45 * dt));
        }
        k3.power += k3.powerDir * k3.powerSpeed * dt;
        if (k3.power >= 1) { k3.power = 1; k3.powerDir = -1; }
        else if (k3.power <= 0.15) { k3.power = 0.15; k3.powerDir = 1; }

        if (k3.kind !== 'kickoff' && k3.aimElapsed >= 0.75) {
          release3DKickStrike();
        }
      } else {
        k3.aiChargeTimer -= dt;
        k3.power = Math.min(0.85, k3.power + 0.65 * dt);
        if (k3.aiChargeTimer <= 0) {
          k3.aimCurve = (Math.random() - 0.5) * 0.7;
          release3DKickStrike();
        }
      }
      recordPlayerVelocities(dt);
      return true;
    }

    const safeDur = Math.max(0.25, k3.flightDuration || 1.15);
    k3.flightElapsed = (k3.flightElapsed || 0) + dt;
    k3.flightProgress = Math.min(1, k3.flightElapsed / safeDur);
    const t = k3.flightProgress;

    if (!k3.landed) {
      k3.vx += k3.curveAccelX * dt;
      k3.x = Math.min(0.94, Math.max(0.06, k3.x + k3.vx * dt));
      k3.y = Math.min(0.89, Math.max(0.11, k3.y + k3.vy * dt));
      k3.z = Math.max(0, Math.sin(t * Math.PI) * (k3.kind === 'grubber' ? 0.07 : 0.48) * (0.45 + k3.power * 0.65));
    }

    const chaserRoster = k3.kickingSide === 'home' ? state.homePlayers : state.awayPlayers;
    const receiverRoster = k3.receiverSide === 'home' ? state.homePlayers : state.awayPlayers;

    for (let i = 0; i < receiverRoster.length; i++) {
      const rec = receiverRoster[i];
      const targetX = k3.landed
        ? Math.min(0.93, Math.max(0.07, k3.x + (i - 2) * 0.035))
        : Math.min(0.93, Math.max(0.07, k3.x + (i - 2) * 0.065));
      const targetY = k3.landed
        ? Math.min(0.89, Math.max(0.11, k3.y + (i - 2) * 0.015))
        : Math.min(0.89, Math.max(0.11, k3.y + (k3.receiverSide === 'home' ? 0.03 : -0.03)));
      const dx = targetX - rec.x;
      const dy = targetY - rec.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.002) {
        const speed = k3.landed ? 0.25 : 0.22;
        rec.x += (dx / dist) * Math.min(dist, speed * dt);
        rec.y += (dy / dist) * Math.min(dist, speed * dt);
      }
    }

    if (k3.kind !== 'kickoff') {
      const chaseDir = k3.kickingSide === 'home' ? -1 : 1;
      for (let i = 0; i < chaserRoster.length; i++) {
        const ch = chaserRoster[i];
        if (ch.offsideOnKick) continue;
        const dx = k3.x - ch.x;
        const dy = k3.y - ch.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.002) {
          ch.x += (dx / dist) * Math.min(dist, 0.22 * dt);
          ch.y = Math.min(0.89, Math.max(0.11, ch.y + (k3.landed ? (dy / dist) * 0.22 * dt : chaseDir * 0.17 * dt)));
        }
      }
    }

    if (!k3.landed && (t >= 1 || k3.flightElapsed >= safeDur + 0.1)) {
      k3.z = 0;
      k3.vx = 0;
      k3.vy = 0;
      k3.vz = 0;
      k3.landed = true;
    }

    if (k3.kind !== 'kickoff' && (k3.landed || (t > 0.35 && k3.z < 0.09))) {
      for (let i = 0; i < chaserRoster.length; i++) {
        const att = chaserRoster[i];
        if (att.offsideOnKick) continue;
        const pickupRadius = k3.landed ? 0.055 : 0.042;
        if (Math.hypot(att.x - k3.x, att.y - k3.y) < pickupRadius) {
          const regatherSide = k3.kickingSide;
          att.x = k3.x;
          att.y = k3.y;
          resetAllBallFlightFlags();
          setupSetOfSix(regatherSide, k3.y, i, true);
          state.playState = 'running';
          assignAiDefenderChasers();
          addCallout(`${LANE_NOTES[i]} REGATHERS KICK! SIX AGAIN!`, att.x, Math.max(0.14, att.y - 0.05), '#fde047');
          recordPlayerVelocities(dt);
          return true;
        }
      }
    }

    if (k3.landed || (t > 0.65 && k3.z < 0.08)) {
      let bestIdx = -1;
      let bestDist = k3.landed ? 0.065 : 0.045;
      for (let i = 0; i < receiverRoster.length; i++) {
        const d = Math.hypot(receiverRoster[i].x - k3.x, receiverRoster[i].y - k3.y);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }

      if (bestIdx !== -1) {
        const wasKickoff = k3.kind === 'kickoff';
        const nextPos = k3.receiverSide;
        receiverRoster[bestIdx].x = k3.x;
        receiverRoster[bestIdx].y = k3.y;

        resetAllBallFlightFlags();
        setupSetOfSix(nextPos, k3.y, bestIdx, true);
        state.playState = 'running';
        assignAiDefenderChasers();
        if (nextPos === 'away' && !isSlotHuman('away', bestIdx) && state.awayPlayers[bestIdx]) {
          armDefenderReactionWindow(state.awayPlayers[bestIdx], wasKickoff ? 'KICKOFF RETURN!' : 'FIELDED!');
        } else {
          addCallout(wasKickoff ? 'KICKOFF RECEIVED! RUN & PASS!' : 'KICK FIELDED! NEW SET!', k3.x, Math.max(0.16, k3.y - 0.05), '#4ade80');
        }
      }
    }

    recordPlayerVelocities(dt);
    return true;
  }

  function updateSimulation(dt) {
    if (state.multiplayer.mode === 'join') {
      return;
    }

    if (state.phase === 'coinToss') {
      if (state.coinToss.active) {
        state.coinToss.flipTimer += dt;
        if (state.coinToss.flipTimer >= state.coinToss.flipDuration) {
          resolveCoinFlip();
        }
      }
      pushHostSnapshot(false);
      return;
    }

    if (state.phase !== 'playing') return;

    if (state.screenShake.timer > 0) state.screenShake.timer = Math.max(0, state.screenShake.timer - dt);
    if (state.moveInput.leftTapTimer > 0) state.moveInput.leftTapTimer = Math.max(0, state.moveInput.leftTapTimer - dt);
    if (state.moveInput.rightTapTimer > 0) state.moveInput.rightTapTimer = Math.max(0, state.moveInput.rightTapTimer - dt);

    for (const hp of state.homePlayers) {
      if (hp.missedTackleTimer > 0) hp.missedTackleTimer = Math.max(0, hp.missedTackleTimer - dt);
      if (hp.pursuitTimer > 0) hp.pursuitTimer = Math.max(0, hp.pursuitTimer - dt);
    }
    for (const ap of state.awayPlayers) {
      if (ap.missedTackleTimer > 0) ap.missedTackleTimer = Math.max(0, ap.missedTackleTimer - dt);
      if (ap.pursuitTimer > 0) ap.pursuitTimer = Math.max(0, ap.pursuitTimer - dt);
    }

    for (let i = state.callouts.length - 1; i >= 0; i--) {
      state.callouts[i].life -= dt * 1.05;
      state.callouts[i].y -= dt * 0.04;
      if (state.callouts[i].life <= 0) state.callouts.splice(i, 1);
    }

    if (state.playState === 'tryCelebration' && state.tryCelebration.active) {
      state.tryCelebration.timer += dt;
      for (const p of state.tryCelebration.confetti) {
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vrot * dt;
      }
      if (state.tryCelebration.timer >= state.tryCelebration.duration) {
        state.tryCelebration.active = false;
        const isHomeTry = state.tryCelebration.scoringSide === 'home';
        const scorerNote = state.tryCelebration.scorerLabel || 'E';
        const scorerObj = isHomeTry ? state.homePlayers[state.carrierIndex] : state.awayPlayers[state.carrierIndex];
        startConversionKick(isHomeTry, scorerNote, scorerObj ? scorerObj.x : 0.5);
      }
      pushHostSnapshot(false);
      return;
    }

    if (state.playState === 'conversionKick' && state.conversion.active) {
      const conv = state.conversion;
      const kickingSide = conv.isHomeKick ? 'home' : 'away';
      const kickingSideHasHuman = getHumanLaneIndices(kickingSide).length > 0 || (kickingSide === 'away' && state.multiplayer.guestJoined);
      let aimSteer = 0;
      if (state.moveInput.leftHeld || state.moveInput.leftTapTimer > 0) aimSteer -= 1;
      if (state.moveInput.rightHeld || state.moveInput.rightTapTimer > 0) aimSteer += 1;

      if (!conv.kicked) {
        if (aimSteer !== 0) {
          conv.aimOffset = Math.max(-0.65, Math.min(0.65, conv.aimOffset + aimSteer * 1.15 * dt));
        }
        conv.sliderPos += conv.sliderDir * conv.sliderSpeed * dt;
        if (conv.sliderPos >= 1) { conv.sliderPos = 1; conv.sliderDir = -1; }
        else if (conv.sliderPos <= -1) { conv.sliderPos = -1; conv.sliderDir = 1; }

        if (!kickingSideHasHuman && Math.abs(conv.sliderPos) < 0.14 && Math.random() < dt * 9) {
          conv.aimOffset = -conv.teeX * 0.45;
          submitConversionStrike();
        }
      } else {
        conv.kickTimer += dt;
        conv.ballX += conv.ballVx * dt; conv.ballY += conv.ballVy * dt; conv.ballZ += conv.ballVz * dt;
        conv.ballVy -= 4.5 * dt;

        if (conv.kickTimer >= 1.35) {
          conv.active = false;
          const losingSide = state.nextPossessionAfterConversion === 'away' ? 'away' : 'home';
          const restartY = losingSide === 'away' ? 0.24 : 0.76;
          setupSetOfSix(losingSide, restartY, 2, false);
          addCallout(
            losingSide === 'away' ? `${state.awayTeam.name.toUpperCase()} BALL! RESTART!` : 'YOUR BALL! RESTART!',
            0.5,
            losingSide === 'away' ? 0.28 : 0.74,
            '#fde047'
          );
        }
      }
      pushHostSnapshot(false);
      return;
    }

    state.matchTime -= dt;
    if (state.matchTime <= 0) {
      state.matchTime = 0; syncHudAndLegend(); finishMatch(); return;
    }
    syncHudAndLegend();

    let userSteerX = 0;
    if (state.moveInput.leftHeld || state.moveInput.leftTapTimer > 0) userSteerX -= 1;
    if (state.moveInput.rightHeld || state.moveInput.rightTapTimer > 0) userSteerX += 1;

    if (state.kick3D.active) {
      step3DKickSimulation(dt, userSteerX);
      pushHostSnapshot(false);
      return;
    }

    if (state.playState === 'turnoverPause') {
      state.turnoverTimer -= dt; recordPlayerVelocities(dt);
      if (state.turnoverTimer <= 0) setupSetOfSix(state.nextPossession, state.nextStartY, 2, true);
      pushHostSnapshot(false);
      return;
    }

    const activeSide = state.possession;
    const attackers = activeSide === 'home' ? state.homePlayers : state.awayPlayers;
    const defenders = activeSide === 'home' ? state.awayPlayers : state.homePlayers;
    const attackDir = activeSide === 'home' ? -1 : 1;
    const carrier = attackers[state.carrierIndex];
    const p2HumanActive = state.multiplayer.mode === 'host' && state.multiplayer.guestJoined;

    if (state.playState === 'retreating') {
      state.tacklePause.timer += dt;
      const targetOnsideY = state.tacklePause.onsideY;

      carrier.y = state.tacklePause.markY;
      for (let i = 0; i < 5; i++) {
        if (i === state.carrierIndex) continue;
        const att = attackers[i];
        const desired = getDesiredSupportPos(att, i, carrier, attackDir);
        const dx = desired.x - att.x;
        const dy = desired.y - att.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.002) {
          att.x += (dx / dist) * Math.min(dist, 0.24 * dt);
          att.y += (dy / dist) * Math.min(dist, 0.24 * dt);
        }
      }

      let allOnside = true;
      for (let i = 0; i < 5; i++) {
        const d = defenders[i]; const laneX = LANES[i];
        const dx = laneX - d.x;
        const dy = targetOnsideY - d.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.002) {
          const sprintSpeed = 0.26;
          d.x += (dx / dist) * Math.min(dist, sprintSpeed * dt);
          d.y += (dy / dist) * Math.min(dist, sprintSpeed * dt);
        }
        if (Math.abs(d.y - targetOnsideY) > 0.010 || Math.abs(d.x - laneX) > 0.014) allOnside = false;
      }

      recordPlayerVelocities(dt);

      if (state.tacklePause.timer >= state.tacklePause.retreatDuration && allOnside) {
        for (let i = 0; i < 5; i++) { defenders[i].x = LANES[i]; defenders[i].y = targetOnsideY; }
        state.playState = 'waitingForPlay'; state.aiPlayTimer = 0.55; state.aiPassCooldown = 1.05; state.aiLastPassFrom = -1;
        addCallout(
          activeSide === 'home' ? 'ONSIDE! PASS (C–G), KICK, OR RUN' : 'DEFENSE SET! SWITCH WITH C–G',
          carrier.x, Math.min(0.85, Math.max(0.16, carrier.y - 0.04)), '#fde047'
        );
      }
      pushHostSnapshot(false);
      return;
    }

    if (state.playState === 'waitingForPlay') {
      for (let i = 0; i < 5; i++) {
        if (i === state.carrierIndex) continue;
        const att = attackers[i];
        const desired = getDesiredSupportPos(att, i, carrier, attackDir);
        const dx = desired.x - att.x;
        const dy = desired.y - att.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.002) {
          att.x += (dx / dist) * Math.min(dist, 0.22 * dt);
          att.y += (dy / dist) * Math.min(dist, 0.22 * dt);
        }
      }

      if (activeSide === 'away' && userSteerX !== 0) {
        const selDef = state.homePlayers[is5v5Mode() ? state.multiplayer.myLaneIdx : state.selectedDefenderIdx];
        if (selDef) selDef.x = Math.min(0.94, Math.max(0.06, selDef.x + userSteerX * 0.26 * dt));
      }

      if (!isSlotHuman(activeSide, state.carrierIndex)) {
        state.aiPlayTimer -= dt;
        if (state.aiPlayTimer <= 0) {
          releasePlayTheBall();
          const hasHumanTeammates = getHumanLaneIndices(activeSide).length > 0;
          if (hasHumanTeammates || Math.random() < 0.45) {
            tryTriggerAiPassForSide(activeSide, true);
            state.aiPassCooldown = 1.15 + Math.random() * 0.65;
          } else {
            state.aiPassCooldown = 1.1 + Math.random() * 0.6;
          }
        }
      }

      recordPlayerVelocities(dt);
      pushHostSnapshot(false);
      return;
    }

    if (state.passState.active) {
      const safePassDur = Math.max(0.08, state.passState.duration || 0.2);
      state.passState.elapsed = (state.passState.elapsed || 0) + dt;
      state.passState.progress = Math.min(1, state.passState.elapsed / safePassDur);
      const receiver = attackers[state.passState.toIdx];
      const t = state.passState.progress;

      if (!receiver) {
        state.passState.active = false;
        state.passState.progress = 0;
        state.passState.elapsed = 0;
      } else {
        state.passState.x = state.passState.startX + (receiver.x - state.passState.startX) * t;
        state.passState.y = state.passState.startY + (receiver.y - state.passState.startY) * t;

        if (t >= 1) {
          state.passState.active = false;
          state.passState.progress = 0;
          state.passState.elapsed = 0;
          const landedForward = activeSide === 'home' && (state.passState.isForwardPass || receiver.y < state.passState.startY - 0.008);

          if (landedForward) {
            playErrorClackSound();
            triggerHandover('FORWARD PASS! HANDOVER TO OPPONENT', 'away', Math.max(0.24, receiver.y), '#fb7185', 'long');
            recordPlayerVelocities(dt);
            pushHostSnapshot(true);
            return;
          }

          state.carrierIndex = state.passState.toIdx;
          if (activeSide === 'home' && bridgeRef && bridgeRef.getState().gameStats) bridgeRef.getState().gameStats.perfect += 1;
          attackers.forEach((att, idx) => rollSupportAlignment(att, idx, state.carrierIndex, activeSide === 'home'));

          if (activeSide === 'away' && !isSlotHuman('away', state.carrierIndex)) {
            armDefenderReactionWindow(attackers[state.carrierIndex], 'CAUGHT!');
          }
        }
      }
    }

    const activeCarrier = attackers[state.carrierIndex];
    const carrierIsHuman = isSlotHuman(activeSide, state.carrierIndex);
    const carrierSteerX = getSteerForPlayerSlot(activeSide, state.carrierIndex, userSteerX);

    if (carrierIsHuman) {
      if (activeSide === 'home') {
        const baseUpSpeed = state.passState.active ? -0.10 : -0.15;
        activeCarrier.vy += (baseUpSpeed - activeCarrier.vy) * Math.min(1, dt * 11);
        activeCarrier.y += activeCarrier.vy * dt;

        if (carrierSteerX !== 0) {
          activeCarrier.x = Math.min(0.93, Math.max(0.07, activeCarrier.x + carrierSteerX * 0.30 * dt));
        }
      } else {
        const p2DownSpeed = state.passState.active ? 0.065 : 0.13;
        activeCarrier.y = Math.min(0.90, activeCarrier.y + p2DownSpeed * dt);
        if (carrierSteerX !== 0) {
          activeCarrier.x = Math.min(0.93, Math.max(0.07, activeCarrier.x - carrierSteerX * 0.27 * dt));
        }
      }
    } else {
      state.aiPassCooldown -= dt;
      if (!state.passState.active) {
        let nearestDefDist = Infinity;
        for (const def of defenders) {
          const d = Math.hypot(def.x - activeCarrier.x, def.y - activeCarrier.y);
          if (d < nearestDefDist) nearestDefDist = d;
        }
        const underTacklePressure = nearestDefDist < 0.115;
        const humanOnTeam = getHumanLaneIndices(activeSide).length > 0;
        const scheduledShiftReady = state.aiPassCooldown <= 0;

        if ((humanOnTeam && state.aiPassCooldown <= 0.45) || (underTacklePressure && Math.random() < dt * 4.5) || (scheduledShiftReady && Math.random() < 0.72)) {
          const passed = tryTriggerAiPassForSide(activeSide, false);
          state.aiPassCooldown = passed ? (1.2 + Math.random() * 0.7) : (0.7 + Math.random() * 0.45);
        } else if (scheduledShiftReady) {
          state.aiPassCooldown = 0.8 + Math.random() * 0.5;
        }
      }

      const breakSpeedMult = activeSide === 'away' && state.defSwitchChallenge.failedBreak ? 1.25 : 1.0;
      const runDir = activeSide === 'home' ? -1 : 1;
      const aiRunSpeed = (state.passState.active ? 0.052 : 0.10) * breakSpeedMult;
      activeCarrier.y += runDir * aiRunSpeed * dt;

      state.aiWeaveTimer -= dt;
      if (state.aiWeaveTimer <= 0) {
        state.aiWeaveTimer = 1.0 + Math.random() * 0.8;
        const selDef = defenders[state.selectedDefenderIdx];
        if (selDef && Math.abs(selDef.x - activeCarrier.x) < 0.16) {
          state.aiWeaveDir = activeCarrier.x < selDef.x ? -1 : 1;
        } else {
          state.aiWeaveDir = [-1, 0, 1][Math.floor(Math.random() * 3)];
        }
      }

      if (activeCarrier.x <= 0.09) state.aiWeaveDir = 1;
      else if (activeCarrier.x >= 0.91) state.aiWeaveDir = -1;

      const weaveSpeed = activeSide === 'away' && state.defSwitchChallenge.failedBreak ? 0.155 : 0.108;
      activeCarrier.x = Math.min(0.91, Math.max(0.09, activeCarrier.x + state.aiWeaveDir * weaveSpeed * dt));

      if (activeSide === 'away' && !is5v5Mode()) {
        const curLane = getNearestLaneToX(activeCarrier.x);
        if (!state.passState.active && !state.defSwitchChallenge.active && curLane !== state.aiLastTrackedLane) {
          armDefenderReactionWindow(activeCarrier, '');
        }
      }
    }

    if (activeSide === 'away' && !p2HumanActive && !is5v5Mode() && state.defSwitchChallenge.active) {
      state.defSwitchChallenge.timer += dt;
      const idealDefIdx = getClosestDefenderIdxToCarrier();
      if (state.selectedDefenderIdx === idealDefIdx) {
        state.defSwitchChallenge.active = false;
        state.homePlayers[idealDefIdx].pursuitTimer = 0.85;
      } else if (state.defSwitchChallenge.timer >= state.defSwitchChallenge.windowSec) {
        state.defSwitchChallenge.active = false;
        state.defSwitchChallenge.failedBreak = true;
        const slowDef = state.homePlayers[state.selectedDefenderIdx];
        if (slowDef) {
          slowDef.missedTackleTimer = 0.45;
          slowDef.y = Math.min(0.92, activeCarrier.y + 0.045);
        }
        playErrorClackSound();
        addCallout(
          `TOO SLOW! HIT ${LANE_NOTES[idealDefIdx]}! BREAK THROUGH!`,
          activeCarrier.x,
          Math.min(0.82, Math.max(0.18, activeCarrier.y - 0.03)),
          '#fb7185'
        );
      }
    }

    for (let i = 0; i < 5; i++) {
      if (i === state.carrierIndex) continue;
      const att = attackers[i];
      att.nextRollTimer -= dt;
      if (att.nextRollTimer <= 0 && !state.passState.active && !state.kickBall.active) {
        rollSupportAlignment(att, i, state.carrierIndex, activeSide === 'home');
      }

      const supportHumanSteer = is5v5Mode() && isSlotHuman(activeSide, i)
        ? getSteerForPlayerSlot(activeSide, i, userSteerX)
        : 0;

      if (activeSide === 'home' && state.kickBall.active) {
        if (!att.offsideOnKick) {
          att.y = Math.max(0.13, att.y - 0.13 * dt);
        } else if (activeCarrier.y <= att.y) {
          att.offsideOnKick = false;
        }
      } else {
        const desired = getDesiredSupportPos(att, i, activeCarrier, attackDir);
        const dx = desired.x - att.x;
        const dy = desired.y - att.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.002) {
          if (supportHumanSteer === 0) {
            att.x += (dx / dist) * Math.min(dist, 0.24 * dt);
          }
          att.y += (dy / dist) * Math.min(dist, 0.24 * dt);
        }
        if (supportHumanSteer !== 0) {
          const sign = activeSide === 'home' ? 1 : -1;
          att.x = Math.min(0.93, Math.max(0.07, att.x + sign * supportHumanSteer * 0.26 * dt));
        }
      }
    }

    if (!state.passState.active && !state.kickBall.active) {
      if (activeSide === 'home' && activeCarrier.y <= 0.135) {
        state.homeScore += 4;
        if (bridgeRef && bridgeRef.getState().gameStats) bridgeRef.getState().gameStats.perfect += 4;
        if (bridgeRef && bridgeRef.spawnConfetti) {
          const rect = canvas.getBoundingClientRect();
          bridgeRef.spawnConfetti(rect.width * 0.5, rect.height * 0.35, '#ef4444');
        }
        const homeScorerName = getSquadPlayerName(state.homeTeam, state.homeSquad, state.carrierIndex, LANE_NOTES[state.carrierIndex]);
        addCallout(`TRY BY ${homeScorerName.toUpperCase()}!`, activeCarrier.x, Math.max(0.14, activeCarrier.y - 0.04), '#fde047');
        triggerTryCelebration('home', LANE_NOTES[state.carrierIndex], state.carrierIndex);
        recordPlayerVelocities(dt);
        pushHostSnapshot(true);
        return;
      }
      if (activeSide === 'away' && activeCarrier.y >= 0.88) {
        state.awayScore += 4;
        if (!p2HumanActive && !is5v5Mode()) playErrorClackSound();
        const awayScorerName = getSquadPlayerName(state.awayTeam, state.awaySquad, state.carrierIndex, LANE_NOTES[state.carrierIndex]);
        addCallout(`TRY BY ${awayScorerName.toUpperCase()}!`, activeCarrier.x, Math.min(0.84, activeCarrier.y + 0.04), '#fda4af');
        triggerTryCelebration('away', LANE_NOTES[state.carrierIndex], state.carrierIndex);
        recordPlayerVelocities(dt);
        pushHostSnapshot(true);
        return;
      }
    }

    const defSide = activeSide === 'home' ? 'away' : 'home';
    const paceMult = activeSide === 'home'
      ? Math.min(...defenders.map((d) => d.linePaceMult || 1))
      : 1;
    state.tacklePause.onsideY += -attackDir * 0.055 * paceMult * dt;

    for (let i = 0; i < 5; i++) {
      const d = defenders[i];

      if (activeSide === 'away' && !p2HumanActive && !is5v5Mode() && d.missedTackleTimer > 0) {
        d.y = Math.min(0.92, d.y + 0.14 * dt);
        continue;
      }

      const defHumanSteer = is5v5Mode() && isSlotHuman(defSide, i)
        ? getSteerForPlayerSlot(defSide, i, userSteerX)
        : 0;

      if (d.pursuitTimer > 0) {
        const toX = activeCarrier.x - d.x;
        const toY = activeCarrier.y - d.y;
        const dist = Math.max(0.001, Math.hypot(toX, toY));
        const chargeSpeed = 0.26;
        d.x = Math.min(0.94, Math.max(0.06, d.x + (toX / dist) * chargeSpeed * dt));
        d.y = Math.min(0.92, Math.max(0.12, d.y + (toY / dist) * chargeSpeed * dt));
      } else if (defHumanSteer !== 0) {
        const sign = defSide === 'home' ? 1 : -1;
        d.x = Math.min(0.94, Math.max(0.06, d.x + sign * defHumanSteer * 0.27 * dt));
        const dy = state.tacklePause.onsideY - d.y;
        if (Math.abs(dy) > 0.002) d.y += Math.sign(dy) * Math.min(Math.abs(dy), 0.16 * dt);
      } else if (activeSide === 'away' && !is5v5Mode() && i === state.selectedDefenderIdx) {
        d.y = Math.max(0.12, d.y - 0.095 * dt);
        if (userSteerX !== 0) {
          d.x = Math.min(0.94, Math.max(0.06, d.x + userSteerX * 0.27 * dt));
        }
      } else if (d.role === 'chaser') {
        const toX = activeCarrier.x - d.x; const toY = activeCarrier.y - d.y;
        const dist = Math.max(0.001, Math.hypot(toX, toY));
        const chaserMult = d.speedFactor || 1;
        d.x += (toX / dist) * 0.14 * chaserMult * dt;
        d.y += (toY / dist) * 0.118 * chaserMult * dt;
      } else {
        const slideFactor = d.slideFactor || 0.22;
        const slideShift = (activeCarrier.x - 0.5) * slideFactor;
        const targetX = Math.min(0.93, Math.max(0.07, LANES[i] + slideShift));
        const dx = targetX - d.x;
        const dy = state.tacklePause.onsideY - d.y;
        const dist = Math.hypot(dx, dy);
        const runPace = 0.18 * (d.speedFactor || 1);
        if (dist > 0.002) {
          d.x += (dx / dist) * Math.min(dist, runPace * dt);
          d.y += (dy / dist) * Math.min(dist, runPace * dt);
        }
      }

      if (!state.passState.active && !state.kickBall.active) {
        const hitDist = Math.hypot(d.x - activeCarrier.x, d.y - activeCarrier.y);
        const tackleRadius = activeSide === 'away' && d.pursuitTimer > 0 ? 0.042 : 0.033;
        if (hitDist < tackleRadius) {
          if (activeSide === 'away' && !p2HumanActive && !is5v5Mode() && state.defSwitchChallenge.active) {
            const idealIdx = getClosestDefenderIdxToCarrier();
            if (state.selectedDefenderIdx !== idealIdx) {
              d.missedTackleTimer = 0.45;
              d.y = Math.min(0.92, activeCarrier.y + 0.045);
              playErrorClackSound();
              addCallout(`SLIPPED! PLAY ${LANE_NOTES[idealIdx]}!`, activeCarrier.x, activeCarrier.y - 0.03, '#fb7185');
              continue;
            }
          }
          if (activeSide === 'home' && Math.random() < 0.20) {
            d.missedTackleTimer = 0.65;
            d.y = Math.min(0.92, activeCarrier.y + 0.045);
            playErrorClackSound();
            addCallout('FENDED OFF! GAP OPEN!', activeCarrier.x, activeCarrier.y - 0.035, '#4ade80');
            continue;
          }
          beginTackleAndRetreat();
          recordPlayerVelocities(dt);
          pushHostSnapshot(true);
          return;
        }
      }
    }

    recordPlayerVelocities(dt);
    pushHostSnapshot(false);
  }

  teamSelectEl.addEventListener('change', async (e) => {
    const picked = TEAMS.find((t) => t.id === e.target.value) || TEAMS[1];
    if (state.multiplayer.mode === 'join') {
      if (state.multiplayer.role === 'away') {
        state.awayTeam = picked.id === state.homeTeam.id
          ? (TEAMS.find((t) => t.id !== state.homeTeam.id) || TEAMS[2])
          : picked;
        state.awaySquad = pickDefaultSquadForTeam(state.awayTeam.id, 5, localUserProfile);
      } else {
        state.homeTeam = picked;
        state.homeSquad = pickDefaultSquadForTeam(state.homeTeam.id, 5, localUserProfile);
      }
      syncSquadNamesWithSlots();
      state.openSquadPickerSlot = null;
      syncTeamSelectionToUi();
      await sendGuestInputToHost({
        type: 'teamSelect',
        side: state.multiplayer.role,
        teamId: state.multiplayer.role === 'away' ? state.awayTeam.id : state.homeTeam.id
      });
      if (state.multiplayer.connected && state.multiplayer.roomCode) {
        try {
          const key = state.multiplayer.role === 'away' ? 'awayTeamId' : 'homeTeamId';
          await writeRoomPatch(state.multiplayer.roomCode, {
            [key]: state.multiplayer.role === 'away' ? state.awayTeam.id : state.homeTeam.id
          });
        } catch (err) {
          console.warn('[Scrum & Bass] Team sync failed:', err);
        }
      }
      return;
    }

    state.homeTeam = picked;
    state.homeSquad = pickDefaultSquadForTeam(state.homeTeam.id, 5, localUserProfile);
    if (state.multiplayer.mode === 'host' && state.awayTeam.id === state.homeTeam.id) {
      state.awayTeam = TEAMS.find((t) => t.id !== state.homeTeam.id) || TEAMS[2];
      state.awaySquad = pickDefaultSquadForTeam(state.awayTeam.id, 5);
    }
    syncSquadNamesWithSlots();
    state.openSquadPickerSlot = null;
    syncTeamSelectionToUi();
    if (state.multiplayer.mode === 'host' && state.multiplayer.connected && state.multiplayer.roomCode) {
      try {
        await writeRoomPatch(state.multiplayer.roomCode, {
          homeTeamId: state.homeTeam.id,
          awayTeamId: state.awayTeam.id,
          homeSquad: state.homeSquad,
          awaySquad: state.awaySquad
        });
      } catch (err) {
        console.warn('[Scrum & Bass] Team sync failed:', err);
      }
    } else {
      startPokieSpin();
    }
  });

  containerEl.querySelector('#erc-mp-solo-btn')?.addEventListener('click', () => {
    state.multiplayer.matchFormat = '1v1';
    linkMultiplayerRoom('solo');
  });
  containerEl.querySelector('#erc-mp-1v1-btn')?.addEventListener('click', () => {
    state.multiplayer.matchFormat = '1v1';
    if (state.multiplayer.mode === 'solo') state.multiplayer.mode = 'host';
    updateMultiplayerUi();
    syncTeamSelectionToUi();
  });
  containerEl.querySelector('#erc-mp-5v5-btn')?.addEventListener('click', () => {
    state.multiplayer.matchFormat = '5v5';
    if (state.multiplayer.mode === 'solo') state.multiplayer.mode = 'host';
    updateMultiplayerUi();
    syncTeamSelectionToUi();
  });
  containerEl.querySelector('#erc-5v5-join-home-btn')?.addEventListener('click', () => {
    switch5v5SideOrLane('home', -1);
  });
  containerEl.querySelector('#erc-5v5-join-away-btn')?.addEventListener('click', () => {
    switch5v5SideOrLane('away', -1);
  });

  containerEl.querySelector('#erc-mp-host-btn')?.addEventListener('click', () => {
    const codeInput = containerEl.querySelector('#erc-mp-code-input');
    if (codeInput && !codeInput.value.trim()) {
      codeInput.value = String(Math.floor(100 + Math.random() * 900));
    }
    linkMultiplayerRoom('host');
  });
  let joinCodeDebounceTimer = null;

  containerEl.querySelector('#erc-mp-join-btn')?.addEventListener('click', () => {
    state.multiplayer.mode = 'join';
    if (state.multiplayer.matchFormat !== '5v5') {
      state.multiplayer.role = 'away';
    }
    updateMultiplayerUi();
    syncTeamSelectionToUi();
    const codeInput = containerEl.querySelector('#erc-mp-code-input');
    codeInput?.focus();
    const existingCode = (codeInput?.value || '').trim().toUpperCase();
    if (existingCode.length >= 3) {
      linkMultiplayerRoom('join');
    }
  });

  const mpCodeInput = containerEl.querySelector('#erc-mp-code-input');
  mpCodeInput?.addEventListener('input', (e) => {
    if (state.multiplayer.mode !== 'join') return;
    const cleaned = (e.target.value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    e.target.value = cleaned;
    clearTimeout(joinCodeDebounceTimer);
    if (cleaned.length >= 3) {
      joinCodeDebounceTimer = setTimeout(() => {
        linkMultiplayerRoom('join');
      }, 300);
    }
  });

  mpCodeInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && state.multiplayer.mode === 'join') {
      e.preventDefault();
      clearTimeout(joinCodeDebounceTimer);
      linkMultiplayerRoom('join');
    }
  });

  containerEl.querySelector('#erc-respin-btn')?.addEventListener('click', startPokieSpin);

  containerEl.querySelector('#erc-toss-heads-btn')?.addEventListener('click', () => setCoinChoice('heads'));
  containerEl.querySelector('#erc-toss-tails-btn')?.addEventListener('click', () => setCoinChoice('tails'));
  containerEl.querySelector('#erc-toss-proceed-btn')?.addEventListener('click', () => {
    if (!state.coinToss.resolved) return;
    if (state.multiplayer.mode === 'join') {
      sendGuestInputToHost({ type: 'tossProceed' });
    } else {
      beginKickoffSequence();
    }
  });

  containerEl.querySelectorAll('.erc-key-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.listeningAction = btn.getAttribute('data-bind-action');
      containerEl.querySelector('#erc-keybind-notice').textContent =
        `🎹 Listening for ${state.listeningAction.toUpperCase()}... play ANY MIDI piano key (Esc to cancel).`;
      refreshKeybindButtons(); btn.blur();
    });
  });

  containerEl.querySelectorAll('.piano-key-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.kick3D.active && state.kick3D.aiming) {
        release3DKickStrike();
        return;
      }
      const note = btn.getAttribute('data-note');
      highlightStripButton(note);
      if (PIANO_FREQS[note]) playTone(PIANO_FREQS[note], 0.22, 0.8);
      handleNoteCDEFG(NOTE_TO_INDEX[note]);
    });
  });

  containerEl.querySelectorAll('.kick-strip-btn').forEach((btn) => {
    const kind = btn.getAttribute('data-kick');
    if (!kind) return;

    const releaseHandler = () => {
      if (state.multiplayer.mode === 'join') {
        sendGuestInputToHost({ type: 'noteUp', note: kind });
      } else if (state.kick3D.active && state.kick3D.aiming && state.kick3D.kickingSide === 'home') {
        if (performance.now() - (state.kick3D.aimStartedAt || 0) > 65) {
          release3DKickStrike();
        }
      }
    };

    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      state.kick3D.hasReceivedNoteOff = true;
      launchKick(kind, kind);
    });
    btn.addEventListener('pointerup', releaseHandler);
    btn.addEventListener('pointercancel', releaseHandler);
  });

  canvas?.addEventListener('pointerdown', () => {
    if (state.kick3D.active && state.kick3D.aiming && state.kick3D.kickingSide === 'home') {
      release3DKickStrike();
    }
  });

  containerEl.querySelector('#erc-start-match-btn').addEventListener('click', startMatch);

  const onKeyDown = (e) => {
    if (state.listeningAction && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      state.listeningAction = null;
      containerEl.querySelector('#erc-keybind-notice').textContent = 'Binding cancelled.';
      refreshKeybindButtons();
      return;
    }

    if (state.phase === 'playing' && state.playState === 'conversionKick') {
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        submitConversionStrike();
      }
    }
  };

  const onKeyUp = () => {};

  window.addEventListener('keydown', onKeyDown, { capture: true });
  window.addEventListener('keyup', onKeyUp, { capture: true });

  initTeamSelectors();
  refreshKeybindButtons();
  updateCoinTossUi();
  updateMultiplayerUi();
  setupSetOfSix('home', 0.82, 2);
  startPokieSpin();

  activeController = {
    onPianoNoteDown,
    onPianoNoteUp,
    cleanup: () => {
      detachMultiplayerRoom();
      midiOffUnsubscribers.forEach((fn) => fn());
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      window.removeEventListener('keyup', onKeyUp, { capture: true });
    }
  };

  if (autoStart) {
    startMatch();
    resolveCoinFlip();
    beginKickoffSequence();
  }

  let lastTimestamp = performance.now();
  function frame(now) {
    if (!containerEl) return;
    animFrameId = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
    lastTimestamp = now;
    stepPokieReel(dt);
    updateSimulation(dt);
    renderRugbyCanvas(canvas, containerEl, state, now / 1000);
  }
  animFrameId = requestAnimationFrame(frame);
}
