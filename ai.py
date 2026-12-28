"""SHASHKA ARENA — Aqlli Shashka AI (Oson, O'rtacha, Qiyin).

Minimax + Alpha-Beta qirqish + pozitsion baholash:
- Oson (easy): sayoz qidiruv (depth 1-2), raqibga imkon beradi, lekin tasodifiy yurmaydi va urishlarni to'g'ri bajaradi.
- O'rtacha (medium): depth 3-4, kuchli taktik va pozitsion baholash (markaz nazorati, orqa qator himoyasi, shoh yaratish).
- Qiyin (hard): depth 5-6 (vaqt chegarasi bilan), chuqur qidiruv + capturing ustuvorligi + mobility baholash.
"""

from __future__ import annotations

import random
import time
from typing import Any, Dict, List, Optional, Tuple

from .engine import (
    BOARD_SIZE,
    Board,
    apply_move,
    get_legal_moves,
    is_king,
    opponent,
    piece_color,
)

INF = 1_000_000


def evaluate_board(board: Board, perspective: str) -> float:
    """Evaluate board from `perspective` ('w' or 'b') viewpoint."""
    score = 0.0
    w_count = 0
    b_count = 0
    w_kings = 0
    b_kings = 0

    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE):
            p = board[r][c]
            if not p:
                continue
            color = piece_color(p)
            king = is_king(p)
            val = 0.0
            if king:
                val = 340.0
                # Center & long diagonal control for kings
                if 2 <= r <= 5 and 2 <= c <= 5:
                    val += 18.0
                if r == c or r + c == BOARD_SIZE - 1:
                    val += 12.0
            else:
                val = 100.0
                advance = (BOARD_SIZE - 1 - r) if color == "w" else r
                val += advance * 7.5
                # Center column preference
                if 2 <= c <= 5:
                    val += 9.0
                if 2 <= r <= 5 and 2 <= c <= 5:
                    val += 7.0
                # Protect own back rank
                if (color == "w" and r == 7) or (color == "b" and r == 0):
                    val += 12.0
                # Edge penalty slightly
                if c == 0 or c == 7:
                    val -= 4.0

                # Bonus if almost promoted
                if advance == 5:
                    val += 15.0
                elif advance == 6:
                    val += 28.0

            if color == "w":
                w_count += 1
                if king:
                    w_kings += 1
                score += val
            else:
                b_count += 1
                if king:
                    b_kings += 1
                score -= val

    # Mobility bonus (lightweight)
    w_moves = len(get_legal_moves(board, "w"))
    b_moves = len(get_legal_moves(board, "b"))
    if w_count == 0 or w_moves == 0:
        score = -INF + 500
    elif b_count == 0 or b_moves == 0:
        score = INF - 500
    else:
        score += (w_moves - b_moves) * 3.2
        if w_kings > b_kings and w_count + b_count <= 8:
            score += (w_kings - b_kings) * 25.0
        elif b_kings > w_kings and w_count + b_count <= 8:
            score -= (b_kings - w_kings) * 25.0

    return score if perspective == "w" else -score


def _order_moves(moves: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    def key(m: Dict[str, Any]) -> Tuple[int, int, int]:
        cap = len(m["captures"])
        promo = 1 if m.get("promoted") else 0
        tr, tc = m["to"]
        center = -abs(3.5 - tc) - abs(3.5 - tr)
        return (cap, promo, int(center * 10))

    return sorted(moves, key=key, reverse=True)


def _minimax(
    board: Board,
    depth: int,
    alpha: float,
    beta: float,
    turn: str,
    perspective: str,
    deadline: float,
    ply: int,
) -> float:
    if time.monotonic() > deadline:
        return evaluate_board(board, perspective)

    moves = get_legal_moves(board, turn)
    if not moves:
        return (-INF + ply * 10) if turn == perspective else (INF - ply * 10)

    if depth <= 0:
        # Light quiescence on forced captures (max 2 extra plies)
        if moves[0]["captures"] and ply < 10:
            depth = 1
        else:
            return evaluate_board(board, perspective)

    ordered = _order_moves(moves)
    maximizing = turn == perspective

    if maximizing:
        best = -INF - 1
        for mv in ordered:
            nb, _ = apply_move(board, mv)
            val = _minimax(nb, depth - 1, alpha, beta, opponent(turn), perspective, deadline, ply + 1)
            if val > best:
                best = val
            if best > alpha:
                alpha = best
            if alpha >= beta:
                break
        return best
    else:
        best = INF + 1
        for mv in ordered:
            nb, _ = apply_move(board, mv)
            val = _minimax(nb, depth - 1, alpha, beta, opponent(turn), perspective, deadline, ply + 1)
            if val < best:
                best = val
            if best < beta:
                beta = best
            if alpha >= beta:
                break
        return best


def choose_ai_move(
    board: Board,
    turn: str,
    difficulty: str = "medium",
    time_limit_s: float = 0.85,
) -> Optional[Dict[str, Any]]:
    """Choose the best legal move for `turn` according to `difficulty` ('easy'|'medium'|'hard')."""
    moves = get_legal_moves(board, turn)
    if not moves:
        return None
    if len(moves) == 1:
        return moves[0]

    ordered = _order_moves(moves)
    diff = (difficulty or "medium").lower()

    if diff == "easy":
        # Depth 1 tactical evaluation with slight controlled jitter among good moves
        scored: List[Tuple[float, Dict[str, Any]]] = []
        for mv in ordered:
            nb, _ = apply_move(board, mv)
            val = evaluate_board(nb, turn)
            # Small bonus for captures & promotions so it still plays smartly
            val += len(mv["captures"]) * 18.0 + (22.0 if mv.get("promoted") else 0.0)
            scored.append((val + random.uniform(-14.0, 14.0), mv))
        scored.sort(key=lambda x: x[0], reverse=True)
        # Pick from top 2-3 moves
        top_n = min(3, len(scored))
        weights = [0.60, 0.28, 0.12][:top_n]
        pick = random.choices([s[1] for s in scored[:top_n]], weights=weights, k=1)[0]
        return pick

    if diff == "medium":
        max_depth = 3
        jitter = 4.0
        limit = min(time_limit_s, 0.6)
    else:  # hard
        max_depth = 5
        jitter = 0.5
        limit = min(time_limit_s, 1.1)

    deadline = time.monotonic() + limit
    best_move = ordered[0]
    best_score = -INF - 1

    # Iterative deepening for hard/medium
    start_depth = 2 if max_depth >= 3 else 1
    for depth in range(start_depth, max_depth + 1):
        if time.monotonic() > deadline:
            break
        cur_best_mv = None
        cur_best_val = -INF - 1
        alpha = -INF - 1
        beta = INF + 1
        scored_moves: List[Tuple[float, Dict[str, Any]]] = []

        for mv in ordered:
            if time.monotonic() > deadline and cur_best_mv is not None:
                break
            nb, _ = apply_move(board, mv)
            val = _minimax(nb, depth - 1, alpha, beta, opponent(turn), turn, deadline, 1)
            scored_moves.append((val, mv))
            if val > cur_best_val:
                cur_best_val = val
                cur_best_mv = mv
            if cur_best_val > alpha:
                alpha = cur_best_val

        if cur_best_mv is not None and (time.monotonic() <= deadline or depth == start_depth):
            scored_moves.sort(key=lambda x: x[0], reverse=True)
            ordered = [m for _, m in scored_moves]
            best_score = scored_moves[0][0]
            # Slight variety among nearly equal top moves
            near_best = [m for v, m in scored_moves if best_score - v <= jitter]
            best_move = random.choice(near_best) if near_best else cur_best_mv

    return best_move
