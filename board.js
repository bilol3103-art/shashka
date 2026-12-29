// SHASHKA ARENA — Realistic Interaktiv 8x8 doska komponenti (smooth slide/hop animatsiya, zero flicker)

import { effectColor, icon } from './assets.js';
import { audio } from './audio.js';

const FILES = 'abcdefgh';

export function countBoardPieces(board) {
  let w = 0, b = 0, wK = 0, bK = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board?.[r]?.[c];
      if (p === 'w') w++;
      else if (p === 'W') { w++; wK++; }
      else if (p === 'b') b++;
      else if (p === 'B') { b++; bK++; }
    }
  }
  return { w, b, wK, bK };
}

function pieceHtml(p, extraClasses = '') {
  const col = p.toLowerCase();
  const king = p === p.toUpperCase();
  const pClasses = ['piece', `p-${col}`];
  if (king) pClasses.push('king-crown');
  if (extraClasses) pClasses.push(extraClasses);
  return `<div class="${pClasses.join(' ')}"><div class="piece-inner-ring"></div>${king ? icon('crown') : ''}</div>`;
}

export class BoardController {
  constructor(opts = {}) {
    this.onCommitMove = opts.onCommitMove || (() => {});
    this.selected = null;
    this.pathSoFar = [];
    this.capturedSoFar = [];
    this.lockedMulti = false;
  }

  resetSelection() {
    this.selected = null;
    this.pathSoFar = [];
    this.capturedSoFar = [];
    this.lockedMulti = false;
  }

  buildDisplayBoard(baseBoard) {
    const b = baseBoard.map((row) => row.slice());
    if (this.lockedMulti && this.pathSoFar.length >= 2) {
      const [sr, sc] = this.pathSoFar[0];
      const [er, ec] = this.pathSoFar[this.pathSoFar.length - 1];
      let piece = b[sr][sc];
      if (piece) {
        for (const [pr] of this.pathSoFar.slice(1)) {
          if (piece === 'w' && pr === 0) piece = 'W';
          if (piece === 'b' && pr === 7) piece = 'B';
        }
        b[sr][sc] = null;
        b[er][ec] = piece;
      }
    }
    return b;
  }

  getCandidateMoves(legalMoves) {
    if (!this.selected || !legalMoves?.length) return [];
    const prefix = this.pathSoFar;
    return legalMoves.filter((mv) => {
      if (mv.path.length < prefix.length) return false;
      for (let i = 0; i < prefix.length; i++) {
        if (mv.path[i][0] !== prefix[i][0] || mv.path[i][1] !== prefix[i][1]) return false;
      }
      return true;
    });
  }

  getNextStepMap(legalMoves) {
    const candidates = this.getCandidateMoves(legalMoves);
    const stepIdx = this.pathSoFar.length;
    const map = new Map();
    for (const mv of candidates) {
      if (mv.path.length > stepIdx) {
        const [nr, nc] = mv.path[stepIdx];
        const key = `${nr},${nc}`;
        if (!map.has(key)) {
          map.set(key, { r: nr, c: nc, isCapture: mv.captures.length > 0, sampleMove: mv });
        }
      }
    }
    return map;
  }

  handleSquareClick(r, c, state, rerender) {
    if (!state.canMove) return;
    const legalMoves = state.legalMoves || [];
    if (!legalMoves.length) return;

    const baseBoard = state.board;
    const piece = baseBoard[r][c];
    const myColor = state.myColor;

    if (this.selected) {
      const nextMap = this.getNextStepMap(legalMoves);
      const hit = nextMap.get(`${r},${c}`);
      if (hit) {
        const newPath = [...this.pathSoFar, [r, c]];
        const matching = legalMoves.filter((mv) => {
          if (mv.path.length < newPath.length) return false;
          for (let i = 0; i < newPath.length; i++) {
            if (mv.path[i][0] !== newPath[i][0] || mv.path[i][1] !== newPath[i][1]) return false;
          }
          return true;
        });

        const exactDone = matching.find((mv) => mv.path.length === newPath.length);
        const hasFurther = matching.some((mv) => mv.path.length > newPath.length);

        if (exactDone && !hasFurther) {
          this.resetSelection();
          this.onCommitMove({ from: exactDone.from, to: exactDone.to, path: exactDone.path });
          return;
        }

        this.pathSoFar = newPath;
        this.lockedMulti = true;
        const capIdx = newPath.length - 2;
        if (hit.sampleMove?.captures?.[capIdx]) {
          this.capturedSoFar = [...this.capturedSoFar, hit.sampleMove.captures[capIdx]];
        }
        audio.capture();
        rerender();
        return;
      }
    }

    if (piece && piece.toLowerCase() === myColor) {
      const startsHere = legalMoves.some((mv) => mv.from[0] === r && mv.from[1] === c);
      if (this.lockedMulti && this.pathSoFar[0][0] === r && this.pathSoFar[0][1] === c) {
        this.resetSelection();
        audio.click();
        rerender();
        return;
      }
      if (!startsHere) {
        if (state.mustCapture) {
          audio.error();
          state.onHint?.("Urib olish majburiy! Qizil halqali donani tanlang.");
        }
        return;
      }
      this.selected = [r, c];
      this.pathSoFar = [[r, c]];
      this.capturedSoFar = [];
      this.lockedMulti = false;
      audio.select();
      rerender();
      return;
    }

    if (this.selected) {
      this.resetSelection();
      rerender();
    }
  }

  renderSquaresHTML(opts) {
    const {
      board,
      myColor = 'w',
      legalMoves = [],
      mustCapture = false,
      canMove = false,
      lastMove = null,
      pulseOppLast = false,
      hiddenSquares = null,
    } = opts;

    const flipped = myColor === 'b';
    const displayBoard = this.buildDisplayBoard(board);
    const nextMap = canMove && this.selected ? this.getNextStepMap(legalMoves) : new Map();

    const captureOrigins = new Set();
    if (canMove && mustCapture && !this.lockedMulti) {
      for (const mv of legalMoves) captureOrigins.add(`${mv.from[0]},${mv.from[1]}`);
    }

    const activeSel = this.lockedMulti && this.pathSoFar.length
      ? this.pathSoFar[this.pathSoFar.length - 1]
      : this.selected;

    const capturedPreviewSet = new Set(this.capturedSoFar.map(([cr, cc]) => `${cr},${cc}`));
    const lastFrom = lastMove?.from ? `${lastMove.from[0]},${lastMove.from[1]}` : null;
    const lastTo = lastMove?.to ? `${lastMove.to[0]},${lastMove.to[1]}` : null;

    let squaresHtml = '';
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = flipped ? 7 - vr : vr;
        const c = flipped ? 7 - vc : vc;
        const isDark = (r + c) % 2 === 1;
        const key = `${r},${c}`;
        const classes = ['sq', isDark ? 'dark' : 'light'];

        if (lastFrom === key) classes.push('last-from');
        if (lastTo === key) {
          classes.push('last-to');
          if (pulseOppLast) classes.push('opp-last-pulse');
        }
        if (activeSel && activeSel[0] === r && activeSel[1] === c) classes.push('selected');
        if (captureOrigins.has(key)) classes.push('must-capture-sq');

        const targetInfo = nextMap.get(key);
        if (targetInfo) {
          classes.push('target-move');
          if (targetInfo.isCapture) classes.push('target-capture');
        }

        let inner = '';
        const p = displayBoard[r][c];
        if (p && !(hiddenSquares && hiddenSquares.has(key))) {
          const extra = [
            activeSel && activeSel[0] === r && activeSel[1] === c ? 'selected-piece' : '',
            capturedPreviewSet.has(key) ? 'captured-preview' : '',
          ].filter(Boolean).join(' ');
          inner = pieceHtml(p, extra);
        }

        let coords = '';
        if (vr === 7) coords += `<span class="sq-coord-file">${FILES[c]}</span>`;
        if (vc === 0) coords += `<span class="sq-coord-rank">${8 - r}</span>`;

        squaresHtml += `<div class="${classes.join(' ')}" data-r="${r}" data-c="${c}">${inner}${coords}</div>`;
      }
    }
    return squaresHtml;
  }

  renderHTML(opts) {
    const {
      boardFinish = 'classic-wood',
      pieceStyle = 'classic',
      paused = false,
    } = opts;

    const pauseHtml = paused
      ? `<div class="pause-overlay">
           <div class="modal-icon" style="margin-bottom:4px">${icon('pause')}</div>
           <h3 style="margin:0;font-size:1.25rem">O'yin vaqtincha to'xtatildi</h3>
           <p style="margin:0;color:var(--text-muted);font-size:.88rem">Tayyor bo'lgach davom ettirishingiz mumkin</p>
           <button class="btn btn-gold btn-lg" data-action="resume-game">${icon('play')} Davom ettirish</button>
         </div>`
      : '';

    return `
      <div class="board-outer finish-${boardFinish} style-${pieceStyle}" id="arena-board">
        <div class="board-grid" id="arena-board-grid">${this.renderSquaresHTML(opts)}</div>
        <div class="anim-layer" id="anim-layer"></div>
        <div class="particle-layer" id="particle-layer"></div>
        ${pauseHtml}
      </div>
    `;
  }
}

function sleep(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

/**
 * Smoothly slides / hops a piece clone along `move.path` right over the real board
 * so both player and opponent moves are clearly visible!
 */
export async function animateMoveOnBoard(boardEl, move, movingPiece, myColor, isCapture, animationsEnabled) {
  if (!animationsEnabled || !boardEl || !move?.path || move.path.length < 2 || !movingPiece) return;
  const layer = boardEl.querySelector('#anim-layer');
  if (!layer) return;

  const flipped = myColor === 'b';
  const cellPct = 12.5; // 100% / 8
  const toScreen = ([r, c]) => ({
    x: (flipped ? 7 - c : c) * cellPct,
    y: (flipped ? 7 - r : r) * cellPct,
  });

  // Hide the piece on its origin square while flying
  const [sr, sc] = move.path[0];
  const origSqPiece = boardEl.querySelector(`.sq[data-r="${sr}"][data-c="${sc}"] .piece`);
  if (origSqPiece) origSqPiece.style.visibility = 'hidden';

  const clone = document.createElement('div');
  clone.className = 'moving-piece-clone';
  clone.style.width = `${cellPct}%`;
  clone.style.height = `${cellPct}%`;
  let curPiece = movingPiece;
  clone.innerHTML = pieceHtml(curPiece);

  const start = toScreen(move.path[0]);
  clone.style.left = `${start.x}%`;
  clone.style.top = `${start.y}%`;
  clone.style.transform = 'scale(1.06)';
  layer.appendChild(clone);

  // Force layout
  clone.getBoundingClientRect();

  const hopMs = isCapture ? 340 : 280;
  for (let i = 1; i < move.path.length; i++) {
    const dest = toScreen(move.path[i]);
    clone.style.transition = `left ${hopMs}ms cubic-bezier(0.22, 1, 0.36, 1), top ${hopMs}ms cubic-bezier(0.22, 1, 0.36, 1), transform ${hopMs}ms ease`;
    clone.style.left = `${dest.x}%`;
    clone.style.top = `${dest.y}%`;
    clone.style.transform = isCapture ? 'scale(1.14) translateY(-6px)' : 'scale(1.04)';
    await sleep(hopMs * 0.55);

    // Fade out captured piece mid-hop
    if (move.captures && move.captures[i - 1]) {
      const [cr, cc] = move.captures[i - 1];
      const capPiece = boardEl.querySelector(`.sq[data-r="${cr}"][data-c="${cc}"] .piece`);
      if (capPiece) {
        capPiece.style.transition = 'opacity 180ms ease, transform 180ms ease';
        capPiece.style.opacity = '0';
        capPiece.style.transform = 'scale(0.6)';
      }
    }

    await sleep(hopMs * 0.45);
    clone.style.transform = 'scale(1)';

    // Promote visually mid-sequence if reaching king row
    if (curPiece === 'w' && move.path[i][0] === 0) {
      curPiece = 'W';
      clone.innerHTML = pieceHtml(curPiece);
    } else if (curPiece === 'b' && move.path[i][0] === 7) {
      curPiece = 'B';
      clone.innerHTML = pieceHtml(curPiece);
    }
    if (i < move.path.length - 1) await sleep(80);
  }

  clone.remove();
}

export function spawnCaptureParticles(boardEl, captures, myColor, effectStyle, animationsEnabled) {
  if (!animationsEnabled || !boardEl || !captures?.length) return;
  const layer = boardEl.querySelector('#particle-layer');
  if (!layer) return;
  const flipped = myColor === 'b';
  const color = effectColor(effectStyle);

  for (const [r, c] of captures) {
    const vr = flipped ? 7 - r : r;
    const vc = flipped ? 7 - c : c;
    const cx = ((vc + 0.5) / 8) * 100;
    const cy = ((vr + 0.5) / 8) * 100;
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * 2 * i) / 10 + Math.random() * 0.35;
      const dist = 22 + Math.random() * 34;
      const dot = document.createElement('div');
      dot.className = 'particle';
      dot.style.left = `${cx}%`;
      dot.style.top = `${cy}%`;
      dot.style.background = i % 2 === 0 ? color : '#fff8e6';
      dot.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
      dot.style.setProperty('--dy', `${Math.sin(ang) * dist}px`);
      layer.appendChild(dot);
      setTimeout(() => dot.remove(), 580);
    }
  }
}
