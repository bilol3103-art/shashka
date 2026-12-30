// SHASHKA ARENA — Asosiy SPA kontrolleri

import { api, detectBackendMode, getCustomServerUrl, getMode, getToken, setCustomServerUrl, setToken } from './api.js';
import { audio } from './audio.js';
import { BoardController, animateMoveOnBoard, countBoardPieces, spawnCaptureParticles } from './board.js';
import {
  applyMove,
  boardHash,
  checkGameStatus,
  createInitialBoard,
  findMatchingLegalMove,
  formatMoveNotation,
  getLegalMoves,
  isKing,
  opponent,
} from './local_engine.js';
import {
  renderBottomNav,
  renderGameArena,
  renderHome,
  renderLeaderboard,
  renderLogin,
  renderModal,
  renderProfile,
  renderPvPLobby,
  renderRewards,
  renderRobotSetup,
  renderSettings,
  renderShop,
  renderTopbar,
} from './views.js';
import { PvPClient } from './ws.js';

const appEl = document.getElementById('app');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');

// Read room invite from URL (?room=CODE or /join/CODE)
function detectInviteCode() {
  try {
    const params = new URLSearchParams(location.search);
    const qRoom = params.get('room');
    if (qRoom) return qRoom.trim().toUpperCase();
    const m = location.pathname.match(/^\/join\/([A-Za-z0-9]{4,10})/);
    if (m) return m[1].toUpperCase();
  } catch {
    // ignore
  }
  return '';
}

function loadSavedLocalP2() {
  try {
    const raw = localStorage.getItem('shashka_local_p2');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        name: typeof parsed?.name === 'string' ? parsed.name.slice(0, 22) : '',
        avatar: typeof parsed?.avatar === 'string' ? parsed.avatar : 'avatar_eagle',
      };
    }
  } catch {
    // ignore
  }
  return { name: '', avatar: 'avatar_eagle' };
}

function saveLocalP2(name, avatar) {
  try {
    localStorage.setItem('shashka_local_p2', JSON.stringify({ name, avatar }));
  } catch {
    // ignore
  }
}

const savedLocalP2 = loadSavedLocalP2();

const state = {
  profile: null,
  catalog: [],
  rewards: null,
  leaderboard: null,
  lbSort: 'level',
  matchHistory: [],
  activeRobotMatch: null,
  currentMatch: null,
  localPvpMatch: null,
  localPvpP2Name: savedLocalP2.name,
  localPvpP2Avatar: savedLocalP2.avatar,
  pvpRoom: null,
  backendMode: 'local',
  customServerUrl: getCustomServerUrl(),
  view: 'login',
  loginName: '',
  loginAvatar: 'avatar_knight',
  robotDiff: 'medium',
  robotColor: 'w',
  shopTab: 'all',
  paused: false,
  submittingMove: false,
  loading: false,
  modal: null,
  floatingReaction: null,
  pendingRoomCode: detectInviteCode(),
  rematchPending: false,
  pulseOppLast: false,
  displayBoardOverride: null,
  lastMoveOverride: null,
  lastRenderedView: null,
};

const pvp = new PvPClient();
const boardCtrl = new BoardController({
  onCommitMove: (move) => commitMove(move),
});

function toast(message, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  toastRoot.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateX(20px)';
    el.style.transition = 'all .22s ease';
    setTimeout(() => el.remove(), 250);
  }, 3200);
}

function launchConfetti() {
  if (state.profile?.settings?.animations === false) return;
  const colors = ['#f4c452', '#fde047', '#38bdf8', '#34d399', '#f472b6', '#ffffff'];
  for (let i = 0; i < 48; i++) {
    const c = document.createElement('div');
    c.className = 'confetti-piece';
    c.style.left = `${Math.random() * 100}vw`;
    c.style.background = colors[i % colors.length];
    c.style.animationDelay = `${Math.random() * 0.55}s`;
    c.style.animationDuration = `${2 + Math.random() * 1.4}s`;
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 3800);
  }
}

function applyAppearance() {
  const p = state.profile;
  if (!p) {
    document.body.dataset.theme = 'light';
    document.body.dataset.bg = 'obsidian';
    document.body.classList.remove('no-anim');
    return;
  }
  const s = p.settings || {};
  document.body.dataset.theme = s.theme === 'dark' ? 'dark' : 'light';
  document.body.dataset.bg = p.background || 'obsidian';
  document.body.classList.toggle('no-anim', s.animations === false);
  audio.applySettings(s);
}

function activeMatchObj() {
  if (state.view === 'game-pvp') return state.pvpRoom;
  if (state.view === 'game-local-pvp') return state.localPvpMatch;
  return state.currentMatch;
}

function renderMoveHistoryRows(moves) {
  if (!moves?.length) {
    return `<div style="text-align:center;color:var(--text-dim);font-size:.82rem;padding:18px 0">Hozircha yurishlar yo'q</div>`;
  }
  let html = '';
  for (let i = 0; i < moves.length; i += 2) {
    const m1 = moves[i];
    const m2 = moves[i + 1];
    const c1 = m1 ? (m1.captures?.length ? 'capture' : m1.promoted ? 'promo' : '') : '';
    const c2 = m2 ? (m2.captures?.length ? 'capture' : m2.promoted ? 'promo' : '') : '';
    html += `
      <div class="move-row">
        <span class="move-num">${i / 2 + 1}.</span>
        <span class="move-cell ${c1}">${m1 ? m1.notation : ''}</span>
        <span class="move-cell ${c2}">${m2 ? m2.notation : ''}</span>
      </div>`;
  }
  return html;
}

// Surgical in-place update inside the game arena -> ZERO screen flicker!
function updateArenaInPlace() {
  const gridEl = document.getElementById('arena-board-grid');
  const match = activeMatchObj();
  if (!gridEl || !match || !state.profile) {
    render();
    return;
  }

  const isPvP = state.view === 'game-pvp';
  const isLocalPvP = state.view === 'game-local-pvp';
  const myColor = isLocalPvP ? 'w' : isPvP ? match.my_color || 'w' : match.player_color || 'w';
  const oppColor = myColor === 'w' ? 'b' : 'w';
  const boardToShow = state.displayBoardOverride || match.board;
  const isMyTurn = match.status === 'playing' && (isLocalPvP || match.turn === myColor);
  const canMove = isMyTurn && !state.paused && !state.submittingMove && !state.displayBoardOverride;
  const lastMove = state.lastMoveOverride || (match.moves?.length ? match.moves[match.moves.length - 1] : null);

  gridEl.innerHTML = boardCtrl.renderSquaresHTML({
    board: boardToShow,
    myColor,
    legalMoves: match.legal_moves || [],
    mustCapture: match.must_capture,
    canMove,
    lastMove,
    pulseOppLast: state.pulseOppLast,
  });

  // Update player bars, counters, status banner & move history in place
  const counts = countBoardPieces(boardToShow);
  const myPieces = myColor === 'w' ? counts.w : counts.b;
  const oppPieces = oppColor === 'w' ? counts.w : counts.b;
  const myKings = myColor === 'w' ? counts.wK : counts.bK;
  const oppKings = oppColor === 'w' ? counts.wK : counts.bK;

  const oppBar = document.getElementById('opp-player-bar');
  const meBar = document.getElementById('me-player-bar');
  const oppRight = document.getElementById('opp-pb-right');
  const meRight = document.getElementById('me-pb-right');
  if (oppBar) oppBar.classList.toggle('active-turn', match.status === 'playing' && match.turn === oppColor);
  if (meBar) meBar.classList.toggle('active-turn', match.status === 'playing' && match.turn === myColor);
  if (oppRight) {
    oppRight.innerHTML = `${match.status === 'playing' && match.turn === oppColor ? '<span class="turn-tag">Navbat</span>' : ''}<span class="piece-counter">${oppPieces}${oppKings ? ` <small style="color:var(--gold)">(${oppKings}👑)</small>` : ''}</span>`;
  }
  if (meRight) {
    const meTurnTag = isLocalPvP
      ? (match.status === 'playing' && match.turn === myColor ? '<span class="turn-tag">Navbat</span>' : '')
      : (isMyTurn ? '<span class="turn-tag">Sizning navbat</span>' : '');
    meRight.innerHTML = `${meTurnTag}<span class="piece-counter">${myPieces}${myKings ? ` <small style="color:var(--gold)">(${myKings}👑)</small>` : ''}</span>`;
  }

  const statusEl = document.getElementById('arena-status-banner');
  if (statusEl) {
    let cls = 'status-banner';
    let txt = '';
    const localTurnName = match.turn === 'w'
      ? (match.player1?.name || "1-o'yinchi")
      : (match.player2?.name || "2-o'yinchi");
    const localTurnColor = match.turn === 'w' ? 'Oq' : 'Qora';
    if (match.status === 'finished') {
      txt = "O'yin yakunlandi";
    } else if (state.submittingMove && !isPvP) {
      cls += ' warn';
      txt = "Raqib yurmoqda...";
    } else if (isPvP && match.disconnected_colors?.includes(oppColor)) {
      cls += ' warn';
      txt = "Raqib aloqadan uzildi — qayta ulanishi kutilmoqda...";
    } else if (isLocalPvP && match.must_capture) {
      cls += ' alert';
      txt = `${localTurnName} (${localTurnColor}) majburiy urishi kerak!`;
    } else if (isLocalPvP) {
      cls += ' your-turn';
      txt = `Navbat: ${localTurnName} (${localTurnColor})`;
    } else if (isMyTurn && match.must_capture) {
      cls += ' alert';
      txt = "Majburiy urish! Qizil halqali donani tanlang";
    } else if (isMyTurn) {
      cls += ' your-turn';
      txt = "Sizning navbatingiz!";
    } else {
      txt = isPvP ? "Raqibning navbati..." : "Robot yurmoqda...";
    }
    statusEl.className = cls;
    statusEl.textContent = txt;
  }

  const moveCountEl = document.getElementById('move-count-label');
  if (moveCountEl) moveCountEl.textContent = `${(match.moves || []).length} yurish`;

  const histEl = document.getElementById('move-history');
  if (histEl) {
    histEl.innerHTML = renderMoveHistoryRows(match.moves || []);
    histEl.scrollTop = histEl.scrollHeight;
  }

  const topCoins = document.getElementById('topbar-coins');
  if (topCoins) topCoins.textContent = Number(state.profile.coins || 0).toLocaleString('uz-UZ');

  modalRoot.innerHTML = renderModal(state.modal);
}

function render(forceFull = false) {
  applyAppearance();
  if (!state.profile) {
    state.lastRenderedView = 'login';
    appEl.innerHTML = renderLogin(state);
    modalRoot.innerHTML = '';
    return;
  }

  // If already inside an arena view and not forcing a full mount -> update in place (NO flicker!)
  const isArena = state.view === 'game-robot' || state.view === 'game-pvp' || state.view === 'game-local-pvp';
  if (!forceFull && isArena && state.lastRenderedView === state.view && document.getElementById('arena-board-grid')) {
    updateArenaInPlace();
    return;
  }

  const viewChanged = state.lastRenderedView !== state.view;
  state.lastRenderedView = state.view;

  let bodyHtml = '';
  switch (state.view) {
    case 'home': bodyHtml = renderHome(state); break;
    case 'robot': bodyHtml = renderRobotSetup(state); break;
    case 'pvp': bodyHtml = renderPvPLobby(state); break;
    case 'game-robot':
    case 'game-local-pvp':
    case 'game-pvp': bodyHtml = renderGameArena(state, boardCtrl); break;
    case 'profile': bodyHtml = renderProfile(state); break;
    case 'leaderboard': bodyHtml = renderLeaderboard(state); break;
    case 'shop': bodyHtml = renderShop(state); break;
    case 'rewards': bodyHtml = renderRewards(state); break;
    case 'settings': bodyHtml = renderSettings(state); break;
    default: bodyHtml = renderHome(state);
  }

  appEl.innerHTML = `
    ${renderTopbar(state)}
    <main class="main-content ${viewChanged ? 'view-enter' : ''}">${bodyHtml}</main>
    ${renderBottomNav(state)}
  `;
  modalRoot.innerHTML = renderModal(state.modal);

  const histEl = document.getElementById('move-history');
  if (histEl) histEl.scrollTop = histEl.scrollHeight;
}

async function refreshProfile() {
  try {
    const res = await api.profile();
    state.profile = res.profile;
  } catch (e) {
    if (e.status === 401) {
      setToken('');
      state.profile = null;
      state.view = 'login';
    }
  }
}

async function loadExtrasForView(view) {
  try {
    if (view === 'home' || view === 'rewards') {
      state.rewards = await api.rewards();
    }
    if (view === 'home') {
      const act = await api.activeMatch();
      state.activeRobotMatch = act.match;
    }
    if (view === 'leaderboard') {
      state.leaderboard = await api.leaderboard(state.lbSort);
    }
    if (view === 'profile') {
      await refreshProfile();
      const hist = await api.matchHistory();
      state.matchHistory = hist.matches || [];
    }
  } catch {
    // non-fatal background load
  }
  render();
}

function navigate(view) {
  if (state.view === view) return;
  audio.click();
  state.paused = false;
  boardCtrl.resetSelection();
  state.view = view;
  render();
  loadExtrasForView(view);
}

function openLocalPvpSetup() {
  audio.click();
  const freeAvatars = (state.catalog || []).filter((i) => i.category === 'avatar' && i.price === 0);
  if (freeAvatars.length && !freeAvatars.some((a) => a.id === state.localPvpP2Avatar)) {
    const diff = freeAvatars.find((a) => a.id !== state.profile?.avatar);
    state.localPvpP2Avatar = (diff || freeAvatars[0]).id;
  } else if (!state.localPvpP2Avatar) {
    state.localPvpP2Avatar = 'avatar_eagle';
  }
  state.modal = {
    type: 'local_pvp_setup',
    catalog: state.catalog,
    p1: state.profile,
    p2Name: state.localPvpP2Name,
    p2Avatar: state.localPvpP2Avatar,
  };
  modalRoot.innerHTML = renderModal(state.modal);
  setTimeout(() => document.getElementById('local-p2-name')?.focus(), 40);
}

function startLocalPvpGame(p2Name, p2Avatar) {
  const board = createInitialBoard();
  const legal = getLegalMoves(board, 'w');
  const p = state.profile;
  const cleanName = String(p2Name || '').trim().replace(/\s+/g, ' ').slice(0, 22);
  const avatarId = p2Avatar || 'avatar_eagle';
  state.localPvpP2Name = cleanName;
  state.localPvpP2Avatar = avatarId;
  saveLocalP2(cleanName, avatarId);
  state.localPvpMatch = {
    board,
    turn: 'w',
    half_move_clock: 0,
    position_counts: { [boardHash(board, 'w')]: 1 },
    moves: [],
    legal_moves: legal,
    must_capture: false,
    status: 'playing',
    winner: null,
    reason: null,
    player1: { name: p.name, avatar: p.avatar, frame: p.frame || 'none', level: p.level },
    player2: { name: cleanName, avatar: avatarId, frame: 'bronze', level: 1 },
  };
  state.modal = null;
  state.paused = false;
  boardCtrl.resetSelection();
  state.view = 'game-local-pvp';
  audio.move();
  toast(`${p.name} vs ${cleanName} — o'yin boshlandi! Oqlar yuradi.`, 'gold');
  render(true);
}

async function startRobotMatch(difficulty, color) {
  if (state.loading) return;
  state.loading = true;
  render();
  try {
    const res = await api.startMatch(difficulty, color);
    state.currentMatch = res.match;
    state.activeRobotMatch = res.match;
    state.paused = false;
    state.modal = null;
    boardCtrl.resetSelection();
    state.view = 'game-robot';
    audio.move();
    toast(`Robot (${difficulty === 'easy' ? 'Oson' : difficulty === 'hard' ? 'Qiyin' : "O'rtacha"}) bilan o'yin boshlandi!`, 'gold');
  } catch (e) {
    toast(e.message, 'error');
    audio.error();
  } finally {
    state.loading = false;
    render();
  }
}

async function commitMove(move) {
  if (state.view === 'game-pvp') {
    if (!state.pvpRoom || state.pvpRoom.status !== 'playing') return;
    pvp.send({ type: 'move', move });
    return;
  }

  if (state.view === 'game-local-pvp') {
    const m = state.localPvpMatch;
    if (!m || m.status !== 'playing' || state.submittingMove) return;
    const canonical = findMatchingLegalMove(m.board, m.turn, move);
    if (!canonical) {
      toast("Bu yurish shashka qoidalariga zid", 'error');
      audio.error();
      return;
    }
    state.submittingMove = true;
    const animEnabled = state.profile?.settings?.animations !== false;
    const boardBefore = m.board.map((r) => r.slice());
    const movingP = boardBefore[canonical.from[0]][canonical.from[1]];
    await animateMoveOnBoard(document.getElementById('arena-board'), canonical, movingP, 'w', canonical.captures.length > 0, animEnabled);

    const applied = applyMove(m.board, canonical);
    m.board = applied.board;
    m.half_move_clock = (canonical.captures.length || (movingP && !isKing(movingP))) ? 0 : m.half_move_clock + 1;
    m.moves.push({ color: m.turn, notation: formatMoveNotation(canonical), ...canonical, promoted: applied.promoted });
    m.turn = opponent(m.turn);
    const h = boardHash(m.board, m.turn);
    m.position_counts[h] = (m.position_counts[h] || 0) + 1;
    if (applied.promoted) audio.promote();
    else if (canonical.captures.length) audio.capture();
    else audio.move();

    const st = checkGameStatus(m.board, m.turn, m.half_move_clock, m.position_counts);
    m.legal_moves = st.status === 'playing' ? getLegalMoves(m.board, m.turn) : [];
    m.must_capture = m.legal_moves.length > 0 && m.legal_moves[0].captures.length > 0;
    state.submittingMove = false;
    state.pulseOppLast = true;
    updateArenaInPlace();
    setTimeout(() => { state.pulseOppLast = false; }, 1400);
    if (canonical.captures.length) {
      spawnCaptureParticles(document.getElementById('arena-board'), canonical.captures, 'w', state.profile?.effect_style, animEnabled);
    }
    if (st.status === 'finished') {
      m.status = 'finished';
      m.winner = st.winner;
      m.reason = st.reason;
      audio.win();
      launchConfetti();
      state.modal = {
        type: 'game_over',
        outcome: st.winner === 'draw' ? 'draw' : 'win',
        winnerLabel: st.winner === 'w'
          ? `${m.player1?.name || "1-o'yinchi"} (Oq)`
          : `${m.player2?.name || "2-o'yinchi"} (Qora)`,
        reason: st.reason,
        reward: null,
        isPvP: false,
        isLocalPvP: true,
      };
      modalRoot.innerHTML = renderModal(state.modal);
    }
    return;
  }

  if (!state.currentMatch || state.submittingMove) return;
  const animEnabled = state.profile?.settings?.animations !== false;
  const prevBoard = state.currentMatch.board.map((row) => row.slice());
  const myColor = state.currentMatch.player_color || 'w';
  state.submittingMove = true;
  state.pulseOppLast = false;

  try {
    const res = await api.sendMove(state.currentMatch.id, move);
    const pm = res.player_move;
    const am = res.ai_move;

    // STEP 1: Animate player's own move smoothly on the board!
    if (pm) {
      const pPiece = prevBoard[pm.from[0]]?.[pm.from[1]];
      state.displayBoardOverride = prevBoard;
      await animateMoveOnBoard(document.getElementById('arena-board'), pm, pPiece, myColor, (pm.captures || []).length > 0, animEnabled);

      // Compute intermediate board (after player move, before AI move!)
      const afterPlayer = applyMove(prevBoard, pm).board;
      state.displayBoardOverride = afterPlayer;
      state.lastMoveOverride = pm;
      if (pm.promoted) audio.promote();
      else if (pm.captures?.length) audio.capture();
      else audio.move();
      updateArenaInPlace();
      if (pm.captures?.length) {
        spawnCaptureParticles(document.getElementById('arena-board'), pm.captures, myColor, state.profile.effect_style, animEnabled);
      }

      // STEP 2: Brief pause so the player clearly sees their move settled & opponent taking turn
      if (am) {
        await new Promise((r) => setTimeout(r, 420));
        const aiPiece = afterPlayer[am.from[0]]?.[am.from[1]];
        await animateMoveOnBoard(document.getElementById('arena-board'), am, aiPiece, myColor, (am.captures || []).length > 0, animEnabled);
      }
    }

    // STEP 3: Commit final board with golden pulse highlight on opponent's move!
    state.displayBoardOverride = null;
    state.lastMoveOverride = null;
    state.currentMatch = res.match;
    state.activeRobotMatch = res.match.status === 'playing' ? res.match : null;
    if (res.profile) state.profile = res.profile;
    state.pulseOppLast = Boolean(am);
    state.submittingMove = false;
    updateArenaInPlace();

    if (am) {
      if (am.promoted) audio.promote();
      else if (am.captures?.length) audio.capture();
      else audio.move();
      if (am.captures?.length) {
        spawnCaptureParticles(document.getElementById('arena-board'), am.captures, myColor, state.profile.effect_style, animEnabled);
      }
      setTimeout(() => { state.pulseOppLast = false; }, 1800);
    }

    if (res.match.status === 'finished') {
      const pColor = res.match.player_color;
      const outcome = res.match.winner === 'draw' ? 'draw' : res.match.winner === pColor ? 'win' : 'loss';
      if (outcome === 'win') { audio.win(); launchConfetti(); }
      else if (outcome === 'loss') audio.loss();
      if (res.reward?.leveled_up) {
        setTimeout(() => audio.levelUp(), 450);
        launchConfetti();
      }
      state.modal = {
        type: 'game_over',
        outcome,
        reason: res.match.reason,
        reward: res.reward,
        isPvP: false,
      };
      modalRoot.innerHTML = renderModal(state.modal);
    }
  } catch (e) {
    state.displayBoardOverride = null;
    state.lastMoveOverride = null;
    state.submittingMove = false;
    toast(e.message, 'error');
    audio.error();
    updateArenaInPlace();
  }
}

// WebSocket message handler for real-time PvP
pvp.onMessage(async (msg) => {
  if (msg.type === 'auth_ok') {
    if (state.pendingRoomCode && state.profile) {
      const code = state.pendingRoomCode;
      state.pendingRoomCode = '';
      try { history.replaceState({}, '', '/'); } catch { /* ignore */ }
      pvp.send({ type: 'join_room', code });
    }
    return;
  }

  if (msg.type === 'room_created') {
    state.pvpRoom = msg.room;
    state.view = 'pvp';
    toast(`Xona yaratildi: ${msg.room.code}`, 'gold');
    render();
    return;
  }

  if (msg.type === 'room_state') {
    state.pvpRoom = msg.room;
    if (msg.room.status === 'playing' || msg.room.status === 'finished') {
      state.view = 'game-pvp';
    } else {
      state.view = 'pvp';
    }
    render();
    return;
  }

  if (msg.type === 'game_started' || msg.type === 'rematch_started') {
    state.pvpRoom = msg.room;
    state.modal = null;
    state.rematchPending = false;
    state.paused = false;
    boardCtrl.resetSelection();
    state.view = 'game-pvp';
    audio.promote();
    toast(msg.type === 'rematch_started' ? "Yangi partiya boshlandi! Ranglar almashdi." : "Do'stingiz qo'shildi! O'yin boshlandi!", 'success');
    render();
    return;
  }

  if (msg.type === 'move_made') {
    const prevBoard = state.pvpRoom?.board ? state.pvpRoom.board.map((r) => r.slice()) : null;
    const lm = msg.last_move;
    const myColor = msg.room.my_color || 'w';
    const animEnabled = state.profile?.settings?.animations !== false;
    const isOpp = lm && lm.color !== myColor;

    if (prevBoard && lm && document.getElementById('arena-board')) {
      const movingP = prevBoard[lm.from[0]]?.[lm.from[1]];
      await animateMoveOnBoard(document.getElementById('arena-board'), lm, movingP, myColor, (lm.captures || []).length > 0, animEnabled);
    }

    state.pvpRoom = msg.room;
    state.pulseOppLast = Boolean(isOpp);
    if (lm?.promoted) audio.promote();
    else if (lm?.captures?.length) audio.capture();
    else audio.move();
    updateArenaInPlace();
    if (isOpp) setTimeout(() => { state.pulseOppLast = false; }, 1800);
    if (lm?.captures?.length) {
      spawnCaptureParticles(document.getElementById('arena-board'), lm.captures, myColor, state.profile?.effect_style, animEnabled);
    }
    return;
  }

  if (msg.type === 'game_over') {
    state.pvpRoom = msg.room;
    state.rematchPending = false;
    const myColor = msg.room.my_color;
    const outcome = msg.room.winner === 'draw' ? 'draw' : msg.room.winner === myColor ? 'win' : 'loss';
    if (outcome === 'win') { audio.win(); launchConfetti(); }
    else if (outcome === 'loss') audio.loss();
    if (msg.room.my_reward?.leveled_up) {
      setTimeout(() => audio.levelUp(), 450);
      launchConfetti();
    }
    await refreshProfile();
    state.modal = {
      type: 'game_over',
      outcome,
      reason: msg.room.reason,
      reward: msg.room.my_reward,
      isPvP: true,
    };
    render();
    return;
  }

  if (msg.type === 'player_disconnected') {
    state.pvpRoom = msg.room;
    toast("Raqib aloqadan uzildi. Qayta ulanishi kutilmoqda...", 'error');
    render();
    return;
  }

  if (msg.type === 'player_reconnected') {
    state.pvpRoom = msg.room;
    toast("Raqib qayta ulandi!", 'success');
    render();
    return;
  }

  if (msg.type === 'draw_offered') {
    state.pvpRoom = msg.room;
    if (msg.from_color !== msg.room.my_color) {
      state.modal = { type: 'draw_offer' };
      render();
    } else {
      toast("Durang taklifi yuborildi", 'gold');
    }
    return;
  }

  if (msg.type === 'draw_declined') {
    toast("Durang taklifi rad etildi");
    return;
  }

  if (msg.type === 'rematch_offered') {
    state.pvpRoom = msg.room;
    if (msg.from_color !== msg.room.my_color) {
      state.modal = { type: 'rematch_offer' };
      render();
    }
    return;
  }

  if (msg.type === 'rematch_declined') {
    state.rematchPending = false;
    toast("Qayta o'ynash taklifi rad etildi");
    render();
    return;
  }

  if (msg.type === 'reaction') {
    const label = msg.from_color === msg.room?.my_color ? `Siz: ${msg.text}` : `Raqib: ${msg.text}`;
    state.floatingReaction = label;
    audio.click();
    render();
    clearTimeout(state._reactTimer);
    state._reactTimer = setTimeout(() => {
      state.floatingReaction = null;
      render();
    }, 2200);
    return;
  }

  if (msg.type === 'left_room') {
    state.pvpRoom = null;
    if (state.view === 'game-pvp' || state.view === 'pvp') {
      state.view = 'home';
      render();
    }
    return;
  }

  if (msg.type === 'error') {
    toast(msg.message || 'Xatolik yuz berdi', 'error');
    audio.error();
  }
});

// Event Delegation (Click)
document.addEventListener('click', async (ev) => {
  const sq = ev.target.closest('.sq[data-r][data-c]');
  if (sq && (state.view === 'game-robot' || state.view === 'game-pvp' || state.view === 'game-local-pvp')) {
    const isPvP = state.view === 'game-pvp';
    const isLocalPvP = state.view === 'game-local-pvp';
    const match = isPvP ? state.pvpRoom : isLocalPvP ? state.localPvpMatch : state.currentMatch;
    if (!match) return;
    const myColor = isLocalPvP ? match.turn : isPvP ? match.my_color || 'w' : match.player_color || 'w';
    const canMove = match.status === 'playing' && match.turn === myColor && !state.paused && !state.submittingMove;
    boardCtrl.handleSquareClick(
      Number(sq.dataset.r),
      Number(sq.dataset.c),
      {
        board: match.board,
        myColor,
        legalMoves: match.legal_moves || [],
        mustCapture: match.must_capture,
        canMove,
        onHint: (txt) => toast(txt, 'error'),
      },
      render
    );
    return;
  }

  const navBtn = ev.target.closest('[data-nav]');
  if (navBtn) {
    navigate(navBtn.dataset.nav);
    return;
  }

  const avBtn = ev.target.closest('[data-pick-avatar]');
  if (avBtn) {
    state.loginAvatar = avBtn.dataset.pickAvatar;
    audio.select();
    render();
    return;
  }

  const p2AvBtn = ev.target.closest('[data-pick-p2-avatar]');
  if (p2AvBtn) {
    state.localPvpP2Avatar = p2AvBtn.dataset.pickP2Avatar;
    if (state.modal?.type === 'local_pvp_setup') {
      state.modal.p2Avatar = state.localPvpP2Avatar;
    }
    audio.select();
    const picker = modalRoot.querySelector('.local-pvp-avatar-picker');
    if (picker) {
      picker.querySelectorAll('[data-pick-p2-avatar]').forEach((el) => {
        el.classList.toggle('selected', el.dataset.pickP2Avatar === state.localPvpP2Avatar);
      });
    } else {
      render();
    }
    return;
  }

  const diffBtn = ev.target.closest('[data-pick-diff]');
  if (diffBtn) {
    state.robotDiff = diffBtn.dataset.pickDiff;
    audio.select();
    render();
    return;
  }

  const colBtn = ev.target.closest('[data-pick-color]');
  if (colBtn) {
    state.robotColor = colBtn.dataset.pickColor;
    audio.select();
    render();
    return;
  }

  const shopTab = ev.target.closest('[data-shop-tab]');
  if (shopTab) {
    state.shopTab = shopTab.dataset.shopTab;
    audio.click();
    render();
    return;
  }

  const lbSort = ev.target.closest('[data-lb-sort]');
  if (lbSort) {
    state.lbSort = lbSort.dataset.lbSort;
    audio.click();
    try {
      state.leaderboard = await api.leaderboard(state.lbSort);
    } catch { /* ignore */ }
    render();
    return;
  }

  const toggleBtn = ev.target.closest('[data-toggle]');
  if (toggleBtn) {
    const key = toggleBtn.dataset.toggle;
    const cur = state.profile?.settings?.[key];
    const nextVal = key === 'music' ? !cur : cur === false;
    try {
      const res = await api.updateProfile({ settings: { [key]: nextVal } });
      state.profile = res.profile;
      applyAppearance();
      audio.click();
      render();
    } catch (e) {
      toast(e.message, 'error');
    }
    return;
  }

  const actionEl = ev.target.closest('[data-action]');
  if (!actionEl) return;
  const action = actionEl.dataset.action;

  switch (action) {
    case 'quick-play':
      if (state.activeRobotMatch) {
        state.currentMatch = state.activeRobotMatch;
        boardCtrl.resetSelection();
        state.view = 'game-robot';
        render();
      } else {
        await startRobotMatch(state.robotDiff || 'medium', state.robotColor || 'w');
      }
      break;

    case 'resume-saved-match':
      if (state.activeRobotMatch) {
        state.currentMatch = state.activeRobotMatch;
        boardCtrl.resetSelection();
        state.paused = false;
        state.view = 'game-robot';
        render();
      }
      break;

    case 'discard-saved-match':
      if (state.activeRobotMatch) {
        try {
          await api.finishMatch(state.activeRobotMatch.id, 'abandon');
          state.activeRobotMatch = null;
          toast("Saqlangan o'yin bekor qilindi");
        } catch (e) {
          toast(e.message, 'error');
        }
        render();
      }
      break;

    case 'start-robot-match':
      await startRobotMatch(state.robotDiff, state.robotColor);
      break;

    case 'restart-robot':
      state.modal = null;
      await startRobotMatch(state.currentMatch?.difficulty || state.robotDiff || 'medium', state.currentMatch?.player_color || state.robotColor || 'w');
      break;

    case 'pause-game':
      state.paused = !state.paused;
      audio.click();
      render(true);
      break;

    case 'resume-game':
      state.paused = false;
      audio.click();
      render(true);
      break;

    case 'resign-game':
      state.modal = { type: 'confirm_resign' };
      render();
      break;

    case 'confirm-resign-yes':
      state.modal = null;
      if (state.view === 'game-local-pvp' && state.localPvpMatch) {
        const loser = state.localPvpMatch.turn;
        const winner = opponent(loser);
        state.localPvpMatch.status = 'finished';
        state.localPvpMatch.winner = winner;
        state.modal = {
          type: 'game_over',
          outcome: 'win',
          winnerLabel: winner === 'w'
            ? `${state.localPvpMatch.player1?.name || "1-o'yinchi"} (Oq)`
            : `${state.localPvpMatch.player2?.name || "2-o'yinchi"} (Qora)`,
          reason: 'resign',
          reward: null,
          isPvP: false,
          isLocalPvP: true,
        };
        render();
      } else if (state.view === 'game-pvp') {
        pvp.send({ type: 'resign' });
      } else if (state.currentMatch) {
        try {
          const res = await api.finishMatch(state.currentMatch.id, 'resign');
          state.currentMatch = res.match;
          state.activeRobotMatch = null;
          if (res.profile) state.profile = res.profile;
          audio.loss();
          state.modal = {
            type: 'game_over',
            outcome: 'loss',
            reason: 'resign',
            reward: res.reward,
            isPvP: false,
          };
        } catch (e) {
          toast(e.message, 'error');
        }
        render();
      }
      break;

    case 'exit-game':
    case 'modal-go-home':
      state.modal = null;
      state.paused = false;
      boardCtrl.resetSelection();
      if (state.view === 'game-pvp' && state.pvpRoom?.status === 'finished') {
        pvp.send({ type: 'leave_room' });
      }
      state.view = 'home';
      render();
      loadExtrasForView('home');
      break;

    case 'close-modal':
      state.modal = null;
      render();
      break;

    case 'open-local-pvp-setup':
      openLocalPvpSetup();
      break;

    case 'start-local-pvp': {
      const existingP2 = state.localPvpMatch?.player2;
      if (existingP2?.name) {
        startLocalPvpGame(existingP2.name, existingP2.avatar);
      } else {
        openLocalPvpSetup();
      }
      break;
    }

    case 'pvp-create':
      audio.click();
      pvp.connect();
      pvp.send({ type: 'create_room' });
      break;

    case 'pvp-leave':
      pvp.send({ type: 'leave_room' });
      state.pvpRoom = null;
      state.view = 'pvp';
      render();
      break;

    case 'copy-invite': {
      const url = `${location.origin}${location.pathname}?room=${state.pvpRoom?.code || ''}`;
      try {
        await navigator.clipboard.writeText(url);
        toast("Taklif havolasi nusxalandi!", 'success');
      } catch {
        toast("Havolani qo'lda nusxalang: " + url);
      }
      break;
    }

    case 'copy-code':
    case 'pvp-copy-code': {
      const code = state.pvpRoom?.code || '';
      try {
        await navigator.clipboard.writeText(code);
        toast(`Xona kodi nusxalandi: ${code}`, 'success');
      } catch {
        toast(`Kod: ${code}`);
      }
      break;
    }

    case 'pvp-draw-offer':
      pvp.send({ type: 'draw_offer' });
      break;

    case 'pvp-draw-accept':
      state.modal = null;
      pvp.send({ type: 'draw_respond', accept: true });
      render();
      break;

    case 'pvp-draw-decline':
      state.modal = null;
      pvp.send({ type: 'draw_respond', accept: false });
      render();
      break;

    case 'pvp-rematch-offer':
      state.rematchPending = true;
      pvp.send({ type: 'rematch_offer' });
      toast("Qayta o'ynash taklifi yuborildi", 'gold');
      render();
      break;

    case 'pvp-rematch-accept':
      state.modal = null;
      pvp.send({ type: 'rematch_respond', accept: true });
      render();
      break;

    case 'pvp-rematch-decline':
      state.modal = null;
      pvp.send({ type: 'rematch_respond', accept: false });
      render();
      break;

    case 'pvp-react':
      pvp.send({ type: 'reaction', id: actionEl.dataset.react });
      break;

    case 'buy-item':
      try {
        const res = await api.buyItem(actionEl.dataset.item);
        state.profile = res.profile;
        audio.coin();
        toast(`«${res.item.name}» sotib olindi!`, 'gold');
        if (res.new_achievements?.length) {
          toast(`Yangi yutuq: ${res.new_achievements[0].name}`, 'success');
        }
        render();
      } catch (e) {
        toast(e.message, 'error');
        audio.error();
      }
      break;

    case 'equip-item':
      try {
        const res = await api.equipItem(actionEl.dataset.item);
        state.profile = res.profile;
        audio.select();
        toast("Yangi ko'rinish qo'llandi!", 'success');
        render();
      } catch (e) {
        toast(e.message, 'error');
      }
      break;

    case 'claim-daily':
      try {
        const res = await api.claimDaily();
        state.profile = res.profile;
        state.rewards = res.rewards;
        audio.coin();
        launchConfetti();
        toast(`${res.day}-kun bonusi: +${res.coins} Coin, +${res.xp} XP!`, 'gold');
        if (res.leveled_up) {
          audio.levelUp();
          state.modal = { type: 'level_up', level: res.new_level };
        }
        render();
      } catch (e) {
        toast(e.message, 'error');
      }
      break;

    case 'claim-quest':
      try {
        const res = await api.claimQuest(actionEl.dataset.quest);
        state.profile = res.profile;
        state.rewards = res.rewards;
        audio.coin();
        toast(`Topshiriq mukofoti: +${res.coins} Coin, +${res.xp} XP!`, 'gold');
        if (res.leveled_up) {
          audio.levelUp();
          launchConfetti();
          state.modal = { type: 'level_up', level: res.new_level };
        }
        render();
      } catch (e) {
        toast(e.message, 'error');
      }
      break;

    case 'toggle-theme': {
      const curTheme = state.profile?.settings?.theme === 'light' ? 'dark' : 'light';
      try {
        const res = await api.updateProfile({ settings: { theme: curTheme } });
        state.profile = res.profile;
        audio.click();
        render();
      } catch (e) {
        toast(e.message, 'error');
      }
      break;
    }
  }
});

// Form submissions
document.addEventListener('submit', async (ev) => {
  if (ev.target.id === 'login-form') {
    ev.preventDefault();
    const nameInput = document.getElementById('login-name');
    const name = (nameInput?.value || '').trim();
    if (name.length < 2) {
      toast("Ism kamida 2 ta harfdan iborat bo'lsin", 'error');
      return;
    }
    state.loginName = name;
    try {
      const res = await api.login(name, state.loginAvatar);
      setToken(res.token);
      state.profile = res.profile;
      // One-time migration to Light theme default
      if (!localStorage.getItem('shashka_theme_v2_light')) {
        try {
          const upd = await api.updateProfile({ settings: { theme: 'light' } });
          state.profile = upd.profile;
          localStorage.setItem('shashka_theme_v2_light', '1');
        } catch { /* ignore */ }
      }
      state.view = 'home';
      audio.win();
      toast(`Xush kelibsiz, ${state.profile.name}!`, 'gold');
      await loadExtrasForView('home');
      pvp.connect();
    } catch (e) {
      toast(e.message, 'error');
      audio.error();
    }
    return;
  }

  if (ev.target.id === 'pvp-join-form') {
    ev.preventDefault();
    const code = (document.getElementById('pvp-join-code')?.value || '').trim().toUpperCase();
    if (!code) return;
    audio.click();
    pvp.connect();
    pvp.send({ type: 'join_room', code });
    return;
  }

  if (ev.target.id === 'connect-server-form') {
    ev.preventDefault();
    const url = (document.getElementById('custom-server-url')?.value || '').trim();
    setCustomServerUrl(url);
    state.customServerUrl = url;
    const mode = await detectBackendMode();
    state.backendMode = mode;
    if (mode === 'server') {
      toast("Onlayn server muvaffaqiyatli ulandi!", 'success');
      pvp.connect();
    } else {
      toast("Bu manzilda SHASHKA ARENA serveri topilmadi", 'error');
    }
    render();
    return;
  }

  if (ev.target.id === 'local-pvp-setup-form') {
    ev.preventDefault();
    const nameInput = document.getElementById('local-p2-name');
    const name = (nameInput?.value || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2) {
      toast("2-o'yinchi ismi kamida 2 ta harfdan iborat bo'lsin", 'error');
      audio.error();
      nameInput?.focus();
      return;
    }
    startLocalPvpGame(name, state.localPvpP2Avatar);
    return;
  }

  if (ev.target.id === 'rename-form') {
    ev.preventDefault();
    const name = (document.getElementById('settings-name')?.value || '').trim();
    try {
      const res = await api.updateProfile({ name });
      state.profile = res.profile;
      audio.select();
      toast("Ismingiz muvaffaqiyatli saqlandi!", 'success');
      render();
    } catch (e) {
      toast(e.message, 'error');
    }
  }
});

// Keep input value synced while picking avatar on login screen and local PvP setup
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'login-name') {
    state.loginName = ev.target.value;
  }
  if (ev.target.id === 'local-p2-name') {
    state.localPvpP2Name = ev.target.value;
    if (state.modal?.type === 'local_pvp_setup') {
      state.modal.p2Name = ev.target.value;
    }
  }
});

// Boot
async function boot() {
  state.backendMode = await detectBackendMode();
  try {
    const cat = await api.catalog();
    state.catalog = cat.items || [];
  } catch {
    state.catalog = [];
  }

  if (getToken() || state.backendMode === 'local') {
    try {
      const res = await api.profile();
      state.profile = res.profile;
      // One-time migration to Light theme default
      if (!localStorage.getItem('shashka_theme_v2_light')) {
        try {
          const upd = await api.updateProfile({ settings: { theme: 'light' } });
          state.profile = upd.profile;
          localStorage.setItem('shashka_theme_v2_light', '1');
        } catch { /* ignore */ }
      }
      state.view = 'home';
      await loadExtrasForView('home');
      if (state.backendMode === 'server') pvp.connect();
      return;
    } catch {
      if (state.backendMode === 'server') setToken('');
    }
  }
  state.view = 'login';
  render();
}

boot();
