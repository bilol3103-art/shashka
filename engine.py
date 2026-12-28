"""SHASHKA ARENA — 8x8 Rus Shashkasi (Russian Checkers) o'yin dvigateli.

Qoidalar (butun loyiha bo'yicha yagona va serverda ham tekshiriladi):
- 8x8 doska, faqat qora kataklarda o'ynaladi ((r + c) % 2 == 1).
- Oq ("w") donalar pastdan (5..7 qatorlar) yuqoriga (0-qatorga) yuradi.
- Qora ("b") donalar yuqoridan (0..2 qatorlar) pastga (7-qatorga) yuradi.
- Oddiy dona: faqat oldinga 1 katak diagonal yuradi.
- Oddiy dona urib olishi: oldinga ham, orqaga ham 1 ta raqib donasidan sakrab o'tadi.
- Majburiy urib olish: agar biror dona ura olsa, faqat urib olish yurishlariga ruxsat.
- Ketma-ket urish: urib bo'lgach shu dona yana ura olsa, navbat tugamasdan urishni davom ettiradi.
  Urilib bo'lingan dona shu yurish ketma-ketligida qayta sakrab o'tilmaydi va yurish oxirida olinadi.
- Shohga aylanish: 0-qatorga (oq) yoki 7-qatorga (qora) yetgan dona darhol Shoh bo'ladi
  (hatto ketma-ket urish o'rtasida ham darhol Shoh sifatida davom etadi).
- Shoh (flying king): diagonal bo'yicha oldinga va orqaga istalgancha bo'sh katakka yuradi va
  istalgan masofadan raqib donasini urib, orqasidagi istalgan bo'sh katakka qo'nadi.
- G'alaba: raqibning donasi qolmasa yoki qonuniy yurishi bo'lmasa.
- Durang: 30 yarim-yurish (urishsiz va oddiy dona yurishisiz) yoki kelishuv orqali.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

BOARD_SIZE = 8
FILES = "abcdefgh"
ALL_DIRS: Tuple[Tuple[int, int], ...] = ((-1, -1), (-1, 1), (1, -1), (1, 1))
DRAW_HALF_MOVE_LIMIT = 30

# Piece encoding: None | "w" | "W" | "b" | "B"
Board = List[List[Optional[str]]]
Pos = Tuple[int, int]


def piece_color(piece: Optional[str]) -> Optional[str]:
    if not piece:
        return None
    return piece.lower()


def is_king(piece: Optional[str]) -> bool:
    return bool(piece) and piece.isupper()


def promote_if_needed(piece: str, row: int) -> str:
    if piece == "w" and row == 0:
        return "W"
    if piece == "b" and row == BOARD_SIZE - 1:
        return "B"
    return piece


def opponent(color: str) -> str:
    return "b" if color == "w" else "w"


def in_bounds(r: int, c: int) -> bool:
    return 0 <= r < BOARD_SIZE and 0 <= c < BOARD_SIZE


def create_initial_board() -> Board:
    board: Board = [[None for _ in range(BOARD_SIZE)] for _ in range(BOARD_SIZE)]
    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE):
            if (r + c) % 2 == 1:
                if r < 3:
                    board[r][c] = "b"
                elif r > 4:
                    board[r][c] = "w"
    return board


def clone_board(board: Board) -> Board:
    return [row[:] for row in board]


def coord_to_notation(r: int, c: int) -> str:
    return f"{FILES[c]}{BOARD_SIZE - r}"


def board_hash(board: Board, turn: str) -> str:
    rows = ["".join(cell or "." for cell in row) for row in board]
    return f"{turn}|" + "/".join(rows)


def _find_piece_capture_steps(
    board: Board,
    r: int,
    c: int,
    piece: str,
    already_captured: frozenset[Pos],
) -> List[Tuple[int, int, Pos, str]]:
    """Return list of (landing_r, landing_c, captured_pos, promoted_piece) for a single jump."""
    color = piece_color(piece)
    opp = opponent(color)  # type: ignore[arg-type]
    steps: List[Tuple[int, int, Pos, str]] = []

    if not is_king(piece):
        for dr, dc in ALL_DIRS:
            mr, mc = r + dr, c + dc
            lr, lc = r + 2 * dr, c + 2 * dc
            if not (in_bounds(mr, mc) and in_bounds(lr, lc)):
                continue
            mid = board[mr][mc]
            if mid is None or piece_color(mid) != opp:
                continue
            if (mr, mc) in already_captured:
                continue
            if board[lr][lc] is not None:
                continue
            new_piece = promote_if_needed(piece, lr)
            steps.append((lr, lc, (mr, mc), new_piece))
    else:
        for dr, dc in ALL_DIRS:
            step = 1
            enemy_pos: Optional[Pos] = None
            while True:
                nr, nc = r + dr * step, c + dc * step
                if not in_bounds(nr, nc):
                    break
                cell = board[nr][nc]
                if enemy_pos is None:
                    if cell is None:
                        step += 1
                        continue
                    if piece_color(cell) == color or (nr, nc) in already_captured:
                        break
                    enemy_pos = (nr, nc)
                    step += 1
                    continue
                else:
                    if cell is not None:
                        break
                    steps.append((nr, nc, enemy_pos, piece))
                    step += 1
    return steps


def _find_capture_sequences_for_piece(
    board: Board,
    r: int,
    c: int,
    piece: str,
    already_captured: frozenset[Pos],
    path: List[List[int]],
    captures: List[List[int]],
    out: List[Dict[str, Any]],
) -> None:
    steps = _find_piece_capture_steps(board, r, c, piece, already_captured)
    if not steps:
        if captures:
            out.append(
                {
                    "from": path[0],
                    "to": path[-1],
                    "path": [p[:] for p in path],
                    "captures": [cap[:] for cap in captures],
                    "promoted": (not is_king(board[path[0][0]][path[0][1]])) and is_king(piece),
                }
            )
        return

    # Save moving piece temporarily removed from origin (empty square can be revisited after loop)
    orig_piece = board[r][c]
    board[r][c] = None
    try:
        for lr, lc, cap_pos, next_piece in steps:
            if not captures:
                # Only remove the starting square once at root
                pass
            next_captured = already_captured | {cap_pos}
            # Temporarily place piece at landing to check continuations correctly
            saved_land = board[lr][lc]
            board[lr][lc] = next_piece
            _find_capture_sequences_for_piece(
                board,
                lr,
                lc,
                next_piece,
                next_captured,
                path + [[lr, lc]],
                captures + [[cap_pos[0], cap_pos[1]]],
                out,
            )
            board[lr][lc] = saved_land
    finally:
        board[r][c] = orig_piece


def get_legal_step_moves(
    board: Board,
    turn: str,
    forced_pos: Optional[Pos] = None,
) -> Tuple[List[Dict[str, Any]], bool]:
    """Return single-step legal moves (for interactive step-by-step UI) and whether capture is mandatory.

    Note: for flying kings in Russian shashka, every capture landing square that leads to a valid
    completion is allowed. Because we only block empty squares by already-captured pieces, any step
    returned by _find_piece_capture_steps is valid.
    """
    if forced_pos is not None:
        fr, fc = forced_pos
        piece = board[fr][fc]
        if not piece or piece_color(piece) != turn:
            return [], True
        raw_steps = _find_piece_capture_steps(board, fr, fc, piece, frozenset())
        moves = [
            {
                "from": [fr, fc],
                "to": [lr, lc],
                "path": [[fr, fc], [lr, lc]],
                "captures": [[cap[0], cap[1]]],
                "promoted": (not is_king(piece)) and is_king(np),
            }
            for lr, lc, cap, np in raw_steps
        ]
        return moves, True

    capture_moves = get_legal_moves(board, turn)
    if capture_moves and capture_moves[0]["captures"]:
        return capture_moves, True
    return capture_moves, False


def get_legal_moves(board: Board, turn: str) -> List[Dict[str, Any]]:
    """Return ALL full legal moves (multi-captures collapsed into full sequences) for `turn`."""
    captures: List[Dict[str, Any]] = []
    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE):
            piece = board[r][c]
            if not piece or piece_color(piece) != turn:
                continue
            _find_capture_sequences_for_piece(
                board, r, c, piece, frozenset(), [[r, c]], [], captures
            )

    if captures:
        # Deduplicate identical path/capture tuples
        seen = set()
        unique: List[Dict[str, Any]] = []
        for mv in captures:
            key = (
                tuple(tuple(p) for p in mv["path"]),
                tuple(tuple(cp) for cp in mv["captures"]),
            )
            if key not in seen:
                seen.add(key)
                unique.append(mv)
        return unique

    quiet: List[Dict[str, Any]] = []
    forward_dr = -1 if turn == "w" else 1
    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE):
            piece = board[r][c]
            if not piece or piece_color(piece) != turn:
                continue
            if not is_king(piece):
                for dc in (-1, 1):
                    nr, nc = r + forward_dr, c + dc
                    if in_bounds(nr, nc) and board[nr][nc] is None:
                        quiet.append(
                            {
                                "from": [r, c],
                                "to": [nr, nc],
                                "path": [[r, c], [nr, nc]],
                                "captures": [],
                                "promoted": is_king(promote_if_needed(piece, nr)),
                            }
                        )
            else:
                for dr, dc in ALL_DIRS:
                    step = 1
                    while True:
                        nr, nc = r + dr * step, c + dc * step
                        if not in_bounds(nr, nc) or board[nr][nc] is not None:
                            break
                        quiet.append(
                            {
                                "from": [r, c],
                                "to": [nr, nc],
                                "path": [[r, c], [nr, nc]],
                                "captures": [],
                                "promoted": False,
                            }
                        )
                        step += 1
    return quiet


def format_move_notation(move: Dict[str, Any]) -> str:
    sep = "×" if move["captures"] else "→"
    return sep.join(coord_to_notation(p[0], p[1]) for p in move["path"])


def apply_move(board: Board, move: Dict[str, Any]) -> Tuple[Board, bool]:
    """Apply a verified full move onto a cloned board. Returns (new_board, became_king)."""
    new_board = clone_board(board)
    fr, fc = move["from"]
    piece = new_board[fr][fc]
    if piece is None:
        raise ValueError("Boshlang'ich katakda dona topilmadi")

    was_king = is_king(piece)
    new_board[fr][fc] = None

    current_piece = piece
    for r, c in move["path"][1:]:
        current_piece = promote_if_needed(current_piece, r)

    for cr, cc in move["captures"]:
        new_board[cr][cc] = None

    tr, tc = move["to"]
    new_board[tr][tc] = current_piece
    became_king = (not was_king) and is_king(current_piece)
    return new_board, became_king


def find_matching_legal_move(
    board: Board,
    turn: str,
    candidate: Dict[str, Any],
) -> Optional[Dict[str, Any]]:
    """Validate a client-submitted move against all legal moves. Returns the canonical move or None."""
    legal = get_legal_moves(board, turn)
    if not legal:
        return None

    cand_path = candidate.get("path")
    cand_from = candidate.get("from")
    cand_to = candidate.get("to")

    if cand_path and isinstance(cand_path, list) and len(cand_path) >= 2:
        norm_path = [[int(p[0]), int(p[1])] for p in cand_path]
        for mv in legal:
            if mv["path"] == norm_path:
                return mv

    if cand_from and cand_to:
        nf = [int(cand_from[0]), int(cand_from[1])]
        nt = [int(cand_to[0]), int(cand_to[1])]
        matches = [mv for mv in legal if mv["from"] == nf and mv["to"] == nt]
        if len(matches) == 1:
            return matches[0]
        if matches:
            # Prefer highest capture count if ambiguous
            matches.sort(key=lambda m: len(m["captures"]), reverse=True)
            return matches[0]

    return None


def count_pieces(board: Board) -> Dict[str, int]:
    w_men = w_kings = b_men = b_kings = 0
    for row in board:
        for cell in row:
            if cell == "w":
                w_men += 1
            elif cell == "W":
                w_kings += 1
            elif cell == "b":
                b_men += 1
            elif cell == "B":
                b_kings += 1
    return {
        "w_men": w_men,
        "w_kings": w_kings,
        "w_total": w_men + w_kings,
        "b_men": b_men,
        "b_kings": b_kings,
        "b_total": b_men + b_kings,
    }


def check_game_status(
    board: Board,
    next_turn: str,
    half_move_clock: int = 0,
    position_counts: Optional[Dict[str, int]] = None,
) -> Dict[str, Any]:
    """Check whether the game has ended after a move, with `next_turn` to play."""
    counts = count_pieces(board)
    if counts["w_total"] == 0:
        return {"status": "finished", "winner": "b", "reason": "no_pieces", "counts": counts}
    if counts["b_total"] == 0:
        return {"status": "finished", "winner": "w", "reason": "no_pieces", "counts": counts}

    legal = get_legal_moves(board, next_turn)
    if not legal:
        return {
            "status": "finished",
            "winner": opponent(next_turn),
            "reason": "no_moves",
            "counts": counts,
        }

    if half_move_clock >= DRAW_HALF_MOVE_LIMIT:
        return {"status": "finished", "winner": "draw", "reason": "move_limit", "counts": counts}

    if position_counts is not None:
        h = board_hash(board, next_turn)
        if position_counts.get(h, 0) >= 3:
            return {"status": "finished", "winner": "draw", "reason": "repetition", "counts": counts}

    return {"status": "playing", "winner": None, "reason": None, "counts": counts}


def replay_and_verify_match(
    moves_payload: List[Dict[str, Any]],
    player_color: str,
) -> Dict[str, Any]:
    """Replay a full move sequence from initial position to anti-cheat verify a robot match."""
    board = create_initial_board()
    turn = "w"
    half_move_clock = 0
    pos_counts: Dict[str, int] = {board_hash(board, turn): 1}
    canonical_moves: List[Dict[str, Any]] = []
    player_moves = 0
    player_captures = 0
    player_promotions = 0

    for idx, raw_mv in enumerate(moves_payload):
        mv = find_matching_legal_move(board, turn, raw_mv)
        if mv is None:
            return {"valid": False, "error": f"{idx + 1}-yurish qoidalarga zid"}
        moving_piece = board[mv["from"][0]][mv["from"][1]]
        new_board, became_king = apply_move(board, mv)
        is_reset = bool(mv["captures"]) or (moving_piece is not None and not is_king(moving_piece))
        half_move_clock = 0 if is_reset else (half_move_clock + 1)

        if turn == player_color:
            player_moves += 1
            player_captures += len(mv["captures"])
            if became_king:
                player_promotions += 1

        canonical_moves.append(
            {
                "color": turn,
                "notation": format_move_notation(mv),
                "from": mv["from"],
                "to": mv["to"],
                "path": mv["path"],
                "captures": mv["captures"],
                "promoted": became_king,
            }
        )
        board = new_board
        turn = opponent(turn)
        h = board_hash(board, turn)
        pos_counts[h] = pos_counts.get(h, 0) + 1

    status = check_game_status(board, turn, half_move_clock, pos_counts)
    return {
        "valid": True,
        "board": board,
        "turn": turn,
        "status": status["status"],
        "winner": status["winner"],
        "reason": status["reason"],
        "player_moves": player_moves,
        "player_captures": player_captures,
        "player_promotions": player_promotions,
        "moves": canonical_moves,
        "counts": status["counts"],
    }
