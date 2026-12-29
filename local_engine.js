// SHASHKA ARENA — Brauzer uchun 8x8 Rus Shashkasi dvigateli va aqlli Minimax AI
// (server/engine.py va server/ai.py bilan 100% bir xil qoidalar)

export const BOARD_SIZE = 8;
const FILES = 'abcdefgh';
const ALL_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
export const DRAW_HALF_MOVE_LIMIT = 30;
const INF = 1_000_000;

export function pieceColor(p) { return p ? p.toLowerCase() : null; }
export function isKing(p) { return Boolean(p) && p === p.toUpperCase(); }
export function opponent(c) { return c === 'w' ? 'b' : 'w'; }
export function inBounds(r, c) { return r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE; }
export function promoteIfNeeded(p, r) {
  if (p === 'w' && r === 0) return 'W';
  if (p === 'b' && r === BOARD_SIZE - 1) return 'B';
  return p;
}

export function createInitialBoard() {
  const b = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if ((r + c) % 2 === 1) {
        if (r < 3) b[r][c] = 'b';
        else if (r > 4) b[r][c] = 'w';
      }
    }
  }
  return b;
}

export function cloneBoard(b) { return b.map((row) => row.slice()); }
export function coordToNotation(r, c) { return `${FILES[c]}${BOARD_SIZE - r}`; }
export function boardHash(b, turn) {
  return `${turn}|` + b.map((row) => row.map((c) => c || '.').join('')).join('/');
}

function findPieceCaptureSteps(board, r, c, piece, alreadyCaptured) {
  const color = pieceColor(piece);
  const opp = opponent(color);
  const steps = [];

  if (!isKing(piece)) {
    for (const [dr, dc] of ALL_DIRS) {
      const mr = r + dr, mc = c + dc;
      const lr = r + 2 * dr, lc = c + 2 * dc;
      if (!inBounds(mr, mc) || !inBounds(lr, lc)) continue;
      const mid = board[mr][mc];
      if (!mid || pieceColor(mid) !== opp) continue;
      if (alreadyCaptured.has(`${mr},${mc}`)) continue;
      if (board[lr][lc] !== null) continue;
      steps.push({ lr, lc, cap: [mr, mc], nextPiece: promoteIfNeeded(piece, lr) });
    }
  } else {
    for (const [dr, dc] of ALL_DIRS) {
      let step = 1;
      let enemy = null;
      while (true) {
        const nr = r + dr * step, nc = c + dc * step;
        if (!inBounds(nr, nc)) break;
        const cell = board[nr][nc];
        if (!enemy) {
          if (cell === null) { step++; continue; }
          if (pieceColor(cell) === color || alreadyCaptured.has(`${nr},${nc}`)) break;
          enemy = [nr, nc];
          step++;
        } else {
          if (cell !== null) break;
          steps.push({ lr: nr, lc: nc, cap: enemy, nextPiece: piece });
          step++;
        }
      }
    }
  }
  return steps;
}

function findCaptureSequences(board, r, c, piece, capturedSet, path, captures, out, startedAsKing) {
  const steps = findPieceCaptureSteps(board, r, c, piece, capturedSet);
  if (!steps.length) {
    if (captures.length) {
      out.push({
        from: path[0],
        to: path[path.length - 1],
        path: path.map((p) => [p[0], p[1]]),
        captures: captures.map((cp) => [cp[0], cp[1]]),
        promoted: !startedAsKing && isKing(piece),
      });
    }
    return;
  }

  const orig = board[r][c];
  board[r][c] = null;
  try {
    for (const st of steps) {
      const nextCap = new Set(capturedSet);
      nextCap.add(`${st.cap[0]},${st.cap[1]}`);
      const saved = board[st.lr][st.lc];
      board[st.lr][st.lc] = st.nextPiece;
      findCaptureSequences(
        board,
        st.lr,
        st.lc,
        st.nextPiece,
        nextCap,
        [...path, [st.lr, st.lc]],
        [...captures, st.cap],
        out,
        startedAsKing
      );
      board[st.lr][st.lc] = saved;
    }
  } finally {
    board[r][c] = orig;
  }
}

export function getLegalMoves(board, turn) {
  const captures = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = board[r][c];
      if (!p || pieceColor(p) !== turn) continue;
      findCaptureSequences(board, r, c, p, new Set(), [[r, c]], [], captures, isKing(p));
    }
  }
  if (captures.length) {
    const seen = new Set();
    return captures.filter((mv) => {
      const k = mv.path.map((p) => p.join(',')).join('>') + '|' + mv.captures.map((p) => p.join(',')).join(';');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  const quiet = [];
  const fdr = turn === 'w' ? -1 : 1;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const p = board[r][c];
      if (!p || pieceColor(p) !== turn) continue;
      if (!isKing(p)) {
        for (const dc of [-1, 1]) {
          const nr = r + fdr, nc = c + dc;
          if (inBounds(nr, nc) && board[nr][nc] === null) {
            quiet.push({
              from: [r, c],
              to: [nr, nc],
              path: [[r, c], [nr, nc]],
              captures: [],
              promoted: isKing(promoteIfNeeded(p, nr)),
            });
          }
        }
      } else {
        for (const [dr, dc] of ALL_DIRS) {
          let step = 1;
          while (true) {
            const nr = r + dr * step, nc = c + dc * step;
            if (!inBounds(nr, nc) || board[nr][nc] !== null) break;
            quiet.push({ from: [r, c], to: [nr, nc], path: [[r, c], [nr, nc]], captures: [], promoted: false });
            step++;
          }
        }
      }
    }
  }
  return quiet;
}

export function formatMoveNotation(move) {
  const sep = move.captures.length ? '×' : '→';
  return move.path.map(([r, c]) => coordToNotation(r, c)).join(sep);
}

export function applyMove(board, move) {
  const nb = cloneBoard(board);
  const [fr, fc] = move.from;
  const piece = nb[fr][fc];
  if (!piece) throw new Error("Boshlang'ich katakda dona topilmadi");
  const wasKing = isKing(piece);
  nb[fr][fc] = null;
  let cur = piece;
  for (const [r] of move.path.slice(1)) cur = promoteIfNeeded(cur, r);
  for (const [cr, cc] of move.captures) nb[cr][cc] = null;
  const [tr, tc] = move.to;
  nb[tr][tc] = cur;
  return { board: nb, promoted: !wasKing && isKing(cur) };
}

export function findMatchingLegalMove(board, turn, candidate) {
  const legal = getLegalMoves(board, turn);
  if (!legal.length || !candidate) return null;
  if (Array.isArray(candidate.path) && candidate.path.length >= 2) {
    const sig = candidate.path.map((p) => `${Number(p[0])},${Number(p[1])}`).join('>');
    const exact = legal.find((mv) => mv.path.map((p) => `${p[0]},${p[1]}`).join('>') === sig);
    if (exact) return exact;
  }
  if (candidate.from && candidate.to) {
    const matches = legal.filter(
      (mv) => mv.from[0] === Number(candidate.from[0]) && mv.from[1] === Number(candidate.from[1])
        && mv.to[0] === Number(candidate.to[0]) && mv.to[1] === Number(candidate.to[1])
    );
    if (matches.length) {
      matches.sort((a, b) => b.captures.length - a.captures.length);
      return matches[0];
    }
  }
  return null;
}

export function checkGameStatus(board, nextTurn, halfMoveClock = 0, positionCounts = null) {
  let wTotal = 0, bTotal = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (pieceColor(p) === 'w') wTotal++;
      else bTotal++;
    }
  }
  if (wTotal === 0) return { status: 'finished', winner: 'b', reason: 'no_pieces' };
  if (bTotal === 0) return { status: 'finished', winner: 'w', reason: 'no_pieces' };
  if (!getLegalMoves(board, nextTurn).length) {
    return { status: 'finished', winner: opponent(nextTurn), reason: 'no_moves' };
  }
  if (halfMoveClock >= DRAW_HALF_MOVE_LIMIT) {
    return { status: 'finished', winner: 'draw', reason: 'move_limit' };
  }
  if (positionCounts) {
    const h = boardHash(board, nextTurn);
    if ((positionCounts[h] || 0) >= 3) {
      return { status: 'finished', winner: 'draw', reason: 'repetition' };
    }
  }
  return { status: 'playing', winner: null, reason: null };
}

// ---------- Aqlli Minimax + Alpha-Beta AI ----------
function evaluateBoard(board, perspective) {
  let score = 0, wCnt = 0, bCnt = 0, wK = 0, bK = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const col = pieceColor(p);
      const king = isKing(p);
      let val = 0;
      if (king) {
        val = 340;
        if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 18;
        if (r === c || r + c === 7) val += 12;
      } else {
        val = 100;
        const adv = col === 'w' ? 7 - r : r;
        val += adv * 7.5;
        if (c >= 2 && c <= 5) val += 9;
        if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 7;
        if ((col === 'w' && r === 7) || (col === 'b' && r === 0)) val += 12;
        if (c === 0 || c === 7) val -= 4;
        if (adv === 5) val += 15;
        else if (adv === 6) val += 28;
      }
      if (col === 'w') { wCnt++; if (king) wK++; score += val; }
      else { bCnt++; if (king) bK++; score -= val; }
    }
  }
  const wm = getLegalMoves(board, 'w').length;
  const bm = getLegalMoves(board, 'b').length;
  if (wCnt === 0 || wm === 0) score = -INF + 500;
  else if (bCnt === 0 || bm === 0) score = INF - 500;
  else {
    score += (wm - bm) * 3.2;
    if (wCnt + bCnt <= 8) score += (wK - bK) * 25;
  }
  return perspective === 'w' ? score : -score;
}

function orderMoves(moves) {
  return moves.slice().sort((a, b) => {
    const dCap = b.captures.length - a.captures.length;
    if (dCap) return dCap;
    const dPromo = (b.promoted ? 1 : 0) - (a.promoted ? 1 : 0);
    if (dPromo) return dPromo;
    const ca = -Math.abs(3.5 - a.to[1]) - Math.abs(3.5 - a.to[0]);
    const cb = -Math.abs(3.5 - b.to[1]) - Math.abs(3.5 - b.to[0]);
    return cb - ca;
  });
}

function minimax(board, depth, alpha, beta, turn, perspective, deadline, ply) {
  if (performance.now() > deadline) return evaluateBoard(board, perspective);
  const moves = getLegalMoves(board, turn);
  if (!moves.length) return turn === perspective ? -INF + ply * 10 : INF - ply * 10;
  if (depth <= 0) {
    if (moves[0].captures.length && ply < 9) depth = 1;
    else return evaluateBoard(board, perspective);
  }
  const ordered = orderMoves(moves);
  if (turn === perspective) {
    let best = -INF - 1;
    for (const mv of ordered) {
      const { board: nb } = applyMove(board, mv);
      const val = minimax(nb, depth - 1, alpha, beta, opponent(turn), perspective, deadline, ply + 1);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
    }
    return best;
  } else {
    let best = INF + 1;
    for (const mv of ordered) {
      const { board: nb } = applyMove(board, mv);
      const val = minimax(nb, depth - 1, alpha, beta, opponent(turn), perspective, deadline, ply + 1);
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (alpha >= beta) break;
    }
    return best;
  }
}

export function chooseAiMove(board, turn, difficulty = 'medium') {
  const moves = getLegalMoves(board, turn);
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0];
  let ordered = orderMoves(moves);
  const diff = (difficulty || 'medium').toLowerCase();

  if (diff === 'easy') {
    const scored = ordered.map((mv) => {
      const { board: nb } = applyMove(board, mv);
      let val = evaluateBoard(nb, turn) + mv.captures.length * 18 + (mv.promoted ? 22 : 0);
      val += (Math.random() - 0.5) * 28;
      return { val, mv };
    }).sort((a, b) => b.val - a.val);
    const pool = scored.slice(0, Math.min(3, scored.length));
    const r = Math.random();
    if (pool.length === 1 || r < 0.6) return pool[0].mv;
    if (pool.length === 2 || r < 0.88) return pool[1].mv;
    return pool[2].mv;
  }

  const maxDepth = diff === 'hard' ? 5 : 3;
  const jitter = diff === 'hard' ? 0.5 : 4;
  const limitMs = diff === 'hard' ? 750 : 420;
  const deadline = performance.now() + limitMs;
  let bestMove = ordered[0];

  for (let depth = 2; depth <= maxDepth; depth++) {
    if (performance.now() > deadline) break;
    let curBest = null, curVal = -INF - 1, alpha = -INF - 1, beta = INF + 1;
    const scored = [];
    for (const mv of ordered) {
      if (performance.now() > deadline && curBest) break;
      const { board: nb } = applyMove(board, mv);
      const val = minimax(nb, depth - 1, alpha, beta, opponent(turn), turn, deadline, 1);
      scored.push({ val, mv });
      if (val > curVal) { curVal = val; curBest = mv; }
      if (curVal > alpha) alpha = curVal;
    }
    if (curBest && (performance.now() <= deadline || depth === 2)) {
      scored.sort((a, b) => b.val - a.val);
      ordered = scored.map((s) => s.mv);
      const bestVal = scored[0].val;
      const near = scored.filter((s) => bestVal - s.val <= jitter).map((s) => s.mv);
      bestMove = near[Math.floor(Math.random() * near.length)] || curBest;
    }
  }
  return bestMove;
}
