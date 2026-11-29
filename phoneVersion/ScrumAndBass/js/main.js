import { startErcRugby } from './ercRugby.js';
import { initFirebaseRoomBridge } from './firebaseRoomClient.js';

initFirebaseRoomBridge();

function createStandaloneBridge() {
  const gameStats = { perfect: 0, good: 0, missed: 0, combo: 0, maxCombo: 0 };
  let activeMiniGame = null;
  let lastFinishConfig = null;

  function ensureOverlay() {
    let overlay = document.getElementById('scrum-bass-finish-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'scrum-bass-finish-overlay';
      overlay.style.cssText = `
        position: fixed; inset: 0; z-index: 60; display: none;
        align-items: center; justify-content: center;
        padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
        background: rgba(2, 6, 23, 0.88); backdrop-filter: blur(8px);
      `;
      overlay.innerHTML = `
        <div style="width:100%; max-width:440px; border-radius:16px; background:#0f172a; border:1px solid rgba(255,255,255,0.18); padding:20px; text-align:center; box-shadow:0 20px 45px rgba(0,0,0,0.65);">
          <div style="font-family:'Chakra Petch',sans-serif; font-style:italic; font-weight:800; font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#fde047;">SCRUM AND BASS</div>
          <h2 id="sb-finish-title" style="margin:4px 0 10px; font-family:'Chakra Petch',sans-serif; font-weight:800; font-size:24px; color:#ffffff;">Full Time</h2>
          <div id="sb-finish-summary" style="font-size:14px; line-height:1.5; color:#e2e8f0; margin-bottom:14px;"></div>
          <div id="sb-finish-points" style="font-family:'Chakra Petch',sans-serif; font-weight:800; font-size:16px; color:#67e8f9; margin-bottom:18px;"></div>
          <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
            <button id="sb-play-again-btn" type="button" style="border:none; border-radius:10px; padding:10px 18px; font-family:'Chakra Petch',sans-serif; font-weight:800; font-size:13px; text-transform:uppercase; background:linear-gradient(90deg,#dc2626,#ef4444,#2563eb); color:#ffffff; cursor:pointer;">Play Again</button>
            <button id="sb-menu-btn" type="button" style="border:1px solid rgba(255,255,255,0.22); border-radius:10px; padding:10px 18px; font-family:'Chakra Petch',sans-serif; font-weight:800; font-size:13px; text-transform:uppercase; background:#1e293b; color:#f8fafc; cursor:pointer;">Team &amp; Room Setup</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      overlay.querySelector('#sb-play-again-btn')?.addEventListener('click', () => {
        overlay.style.display = 'none';
        if (lastFinishConfig && typeof lastFinishConfig.onReplay === 'function') {
          lastFinishConfig.onReplay();
        } else {
          startErcRugby(bridge, true);
        }
      });

      overlay.querySelector('#sb-menu-btn')?.addEventListener('click', () => {
        overlay.style.display = 'none';
        startErcRugby(bridge, false);
      });
    }
    return overlay;
  }

  const bridge = {
    exitActiveMiniGame() {
      activeMiniGame = null;
    },
    setActiveMiniGame(name) {
      activeMiniGame = name;
    },
    resetGameStats() {
      gameStats.perfect = 0;
      gameStats.good = 0;
      gameStats.missed = 0;
      gameStats.combo = 0;
      gameStats.maxCombo = 0;
    },
    getState() {
      return {
        gameStats,
        activeMiniGame,
        localStudentId: getOrCreateLocalPlayerId(),
        sessionStudentName: getOrCreateLocalPlayerName()
      };
    },
    highlightKey() {},
    spawnConfetti() {},
    finishCustomMiniGame(gameTitle, points, summaryHtml, onReplay) {
      lastFinishConfig = { gameTitle, points, summaryHtml, onReplay };
      const overlay = ensureOverlay();
      const titleEl = overlay.querySelector('#sb-finish-title');
      const sumEl = overlay.querySelector('#sb-finish-summary');
      const ptsEl = overlay.querySelector('#sb-finish-points');
      if (titleEl) titleEl.textContent = `${gameTitle || 'Scrum and Bass'} — Full Time`;
      if (sumEl) sumEl.innerHTML = summaryHtml || '';
      if (ptsEl) ptsEl.textContent = `Match Rating Points: ${points}`;
      overlay.style.display = 'flex';
    }
  };

  return bridge;
}

function getOrCreateLocalPlayerId() {
  try {
    let id = localStorage.getItem('scrum_and_bass_player_id');
    if (!id) {
      id = 'sb_' + Math.random().toString(36).slice(2, 9);
      localStorage.setItem('scrum_and_bass_player_id', id);
    }
    return id;
  } catch (e) {
    return 'sb_' + Math.random().toString(36).slice(2, 9);
  }
}

function getOrCreateLocalPlayerName() {
  try {
    let name = localStorage.getItem('scrum_and_bass_player_name');
    if (!name) {
      name = 'Player ' + Math.floor(100 + Math.random() * 900);
      localStorage.setItem('scrum_and_bass_player_name', name);
    }
    return name;
  } catch (e) {
    return 'Player';
  }
}

const bridge = createStandaloneBridge();
startErcRugby(bridge, false);
