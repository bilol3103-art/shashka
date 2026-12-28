"""SHASHKA ARENA — Sof Python RFC 6455 WebSocket server va real-time PvP xonalar boshqaruvi."""

from __future__ import annotations

import asyncio
import base64
import hashlib
import json
import secrets
import struct
import time
import uuid
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Set

from .auth import verify_session_token
from .config import PVP_RECONNECT_TIMEOUT_SECONDS
from .db import Database, now_iso
from .economy import grant_match_reward
from .engine import (
    Board,
    apply_move,
    board_hash,
    check_game_status,
    create_initial_board,
    find_matching_legal_move,
    format_move_notation,
    get_legal_moves,
    is_king,
    opponent,
)

WS_MAGIC_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
QUICK_REACTIONS = {
    "luck": "Omad!",
    "nice": "Ajoyib yurish!",
    "gg": "Yaxshi o'yin!",
    "thanks": "Rahmat!",
    "wow": "Zo'r kombinatsiya!",
    "thinking": "O'ylab olay...",
}


def compute_accept_key(ws_key: str) -> str:
    digest = hashlib.sha1((ws_key.strip() + WS_MAGIC_GUID).encode("ascii")).digest()
    return base64.b64encode(digest).decode("ascii")


class WebSocketClient:
    def __init__(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        self.reader = reader
        self.writer = writer
        self.write_lock = asyncio.Lock()
        self.closed = False
        self.user_id: Optional[str] = None
        self.room_code: Optional[str] = None
        self.last_pong = time.monotonic()

    async def send_frame(self, opcode: int, payload: bytes = b"") -> bool:
        if self.closed:
            return False
        length = len(payload)
        header = bytearray()
        header.append(0x80 | (opcode & 0x0F))
        if length < 126:
            header.append(length)
        elif length < 65536:
            header.append(126)
            header.extend(struct.pack("!H", length))
        else:
            header.append(127)
            header.extend(struct.pack("!Q", length))
        try:
            async with self.write_lock:
                if self.closed:
                    return False
                self.writer.write(bytes(header) + payload)
                await self.writer.drain()
            return True
        except Exception:
            self.closed = True
            return False

    async def send_json(self, data: Dict[str, Any]) -> bool:
        encoded = json.dumps(data, ensure_ascii=False).encode("utf-8")
        return await self.send_frame(0x1, encoded)

    async def close(self, code: int = 1000) -> None:
        if self.closed:
            return
        self.closed = True
        try:
            payload = struct.pack("!H", code)
            async with self.write_lock:
                self.writer.write(bytes([0x88, len(payload)]) + payload)
                await self.writer.drain()
        except Exception:
            pass
        try:
            self.writer.close()
            await self.writer.wait_closed()
        except Exception:
            pass

    async def read_message(self) -> Optional[str]:
        fragments: List[bytes] = []
        reading_text = False
        while not self.closed:
            try:
                head = await self.reader.readexactly(2)
            except (asyncio.IncompleteReadError, ConnectionError, OSError):
                return None

            fin = (head[0] & 0x80) != 0
            opcode = head[0] & 0x0F
            masked = (head[1] & 0x80) != 0
            length = head[1] & 0x7F

            try:
                if length == 126:
                    ext = await self.reader.readexactly(2)
                    length = struct.unpack("!H", ext)[0]
                elif length == 127:
                    ext = await self.reader.readexactly(8)
                    length = struct.unpack("!Q", ext)[0]
                if length > 2 * 1024 * 1024:
                    await self.close(1009)
                    return None
                mask_key = await self.reader.readexactly(4) if masked else b""
                data = await self.reader.readexactly(length) if length else b""
            except (asyncio.IncompleteReadError, ConnectionError, OSError):
                return None

            if masked:
                data = bytes(b ^ mask_key[i & 3] for i, b in enumerate(data))

            if opcode == 0x8:  # Close
                await self.close(1000)
                return None
            if opcode == 0x9:  # Ping
                await self.send_frame(0xA, data)
                continue
            if opcode == 0xA:  # Pong
                self.last_pong = time.monotonic()
                continue
            if opcode == 0x1:  # Text
                fragments = [data]
                reading_text = True
                if fin:
                    try:
                        return data.decode("utf-8")
                    except UnicodeDecodeError:
                        return None
            elif opcode == 0x0 and reading_text:  # Continuation
                fragments.append(data)
                if fin:
                    try:
                        return b"".join(fragments).decode("utf-8")
                    except UnicodeDecodeError:
                        return None
        return None


@dataclass
class PvPRoom:
    code: str
    creator_id: str
    white_user_id: str
    black_user_id: Optional[str] = None
    status: str = "waiting"  # waiting | playing | finished
    match_id: Optional[str] = None
    board: Board = field(default_factory=create_initial_board)
    turn: str = "w"
    half_move_clock: int = 0
    position_counts: Dict[str, int] = field(default_factory=dict)
    moves: List[Dict[str, Any]] = field(default_factory=list)
    winner: Optional[str] = None
    reason: Optional[str] = None
    white_moves: int = 0
    black_moves: int = 0
    white_captures: int = 0
    black_captures: int = 0
    white_promotions: int = 0
    black_promotions: int = 0
    draw_offer_from: Optional[str] = None  # user_id
    rematch_offer_from: Optional[str] = None  # user_id
    clients: Dict[str, WebSocketClient] = field(default_factory=dict)  # user_id -> client
    disconnected_at: Dict[str, float] = field(default_factory=dict)  # user_id -> mono time
    forfeit_tasks: Dict[str, asyncio.Task[None]] = field(default_factory=dict)
    last_rewards: Dict[str, Dict[str, Any]] = field(default_factory=dict)
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)

    def seat_of(self, user_id: str) -> Optional[str]:
        if user_id == self.white_user_id:
            return "w"
        if user_id == self.black_user_id:
            return "b"
        return None

    def opponent_of(self, user_id: str) -> Optional[str]:
        if user_id == self.white_user_id:
            return self.black_user_id
        if user_id == self.black_user_id:
            return self.white_user_id
        return None


class RoomManager:
    def __init__(self, db: Database) -> None:
        self.db = db
        self.rooms: Dict[str, PvPRoom] = {}
        self.user_rooms: Dict[str, str] = {}
        self.all_clients: Set[WebSocketClient] = set()

    def _generate_code(self) -> str:
        for _ in range(100):
            code = "".join(secrets.choice(ROOM_ALPHABET) for _ in range(6))
            if code not in self.rooms:
                return code
        return secrets.token_hex(3).upper()

    def create_room(self, user_id: str) -> PvPRoom:
        # Leave any waiting room created by same user previously
        code = self._generate_code()
        room = PvPRoom(code=code, creator_id=user_id, white_user_id=user_id)
        room.position_counts = {board_hash(room.board, "w"): 1}
        self.rooms[code] = room
        self.user_rooms[user_id] = code
        return room

    def get_room(self, code: str) -> Optional[PvPRoom]:
        return self.rooms.get((code or "").strip().upper())

    def preview_room(self, code: str) -> Optional[Dict[str, Any]]:
        room = self.get_room(code)
        if not room:
            return None
        return {
            "code": room.code,
            "status": room.status,
            "white": self.db.get_public_player(room.white_user_id),
            "black": self.db.get_public_player(room.black_user_id) if room.black_user_id else None,
            "full": room.black_user_id is not None,
        }

    def _serialize_room(self, room: PvPRoom, viewer_id: str) -> Dict[str, Any]:
        my_color = room.seat_of(viewer_id)
        white_player = self.db.get_public_player(room.white_user_id)
        black_player = self.db.get_public_player(room.black_user_id) if room.black_user_id else None

        if white_player:
            white_player["connected"] = room.white_user_id in room.clients
        if black_player and room.black_user_id:
            black_player["connected"] = room.black_user_id in room.clients

        legal = get_legal_moves(room.board, room.turn) if room.status == "playing" else []
        return {
            "code": room.code,
            "status": room.status,
            "match_id": room.match_id,
            "my_color": my_color,
            "white": white_player,
            "black": black_player,
            "board": room.board,
            "turn": room.turn,
            "moves": room.moves,
            "legal_moves": legal if my_color == room.turn else [],
            "must_capture": bool(legal and legal[0]["captures"]),
            "winner": room.winner,
            "reason": room.reason,
            "half_move_clock": room.half_move_clock,
            "draw_offer_from": room.draw_offer_from,
            "rematch_offer_from": room.rematch_offer_from,
            "my_reward": room.last_rewards.get(viewer_id),
            "reconnect_timeout": PVP_RECONNECT_TIMEOUT_SECONDS,
            "disconnected_colors": [
                c
                for c, uid in (("w", room.white_user_id), ("b", room.black_user_id))
                if uid and uid in room.disconnected_at
            ],
        }

    async def broadcast_room(self, room: PvPRoom, event: str = "room_state", extra: Optional[Dict[str, Any]] = None) -> None:
        stale: List[str] = []
        for uid, client in list(room.clients.items()):
            payload = {"type": event, "room": self._serialize_room(room, uid)}
            if extra:
                payload.update(extra)
            ok = await client.send_json(payload)
            if not ok:
                stale.append(uid)
        for uid in stale:
            room.clients.pop(uid, None)

    def _start_new_db_match(self, room: PvPRoom) -> None:
        room.match_id = f"m_{uuid.uuid4().hex}"
        room.board = create_initial_board()
        room.turn = "w"
        room.half_move_clock = 0
        room.position_counts = {board_hash(room.board, "w"): 1}
        room.moves = []
        room.status = "playing"
        room.winner = None
        room.reason = None
        room.white_moves = 0
        room.black_moves = 0
        room.white_captures = 0
        room.black_captures = 0
        room.white_promotions = 0
        room.black_promotions = 0
        room.draw_offer_from = None
        room.rematch_offer_from = None
        room.last_rewards = {}
        room.updated_at = time.time()

        with self.db._lock:
            self.db.conn.execute(
                """
                INSERT INTO matches (
                    id, mode, difficulty, room_code, white_user_id, black_user_id,
                    player_color, board_json, turn, half_move_clock, position_counts_json,
                    moves_json, status, started_at
                ) VALUES (?, 'pvp', NULL, ?, ?, ?, 'w', ?, 'w', 0, ?, '[]', 'playing', ?)
                """,
                (
                    room.match_id,
                    room.code,
                    room.white_user_id,
                    room.black_user_id,
                    json.dumps(room.board),
                    json.dumps(room.position_counts),
                    now_iso(),
                ),
            )
            self.db.conn.commit()

    def _persist_room_move(self, room: PvPRoom) -> None:
        if not room.match_id:
            return
        with self.db._lock:
            self.db.conn.execute(
                """
                UPDATE matches
                SET board_json = ?, turn = ?, half_move_clock = ?, position_counts_json = ?,
                    moves_json = ?, white_captures = ?, black_captures = ?,
                    white_promotions = ?, black_promotions = ?
                WHERE id = ?
                """,
                (
                    json.dumps(room.board),
                    room.turn,
                    room.half_move_clock,
                    json.dumps(room.position_counts),
                    json.dumps(room.moves, ensure_ascii=False),
                    room.white_captures,
                    room.black_captures,
                    room.white_promotions,
                    room.black_promotions,
                    room.match_id,
                ),
            )
            self.db.conn.commit()

    async def _finish_room_match(self, room: PvPRoom, winner: str, reason: str) -> None:
        if room.status == "finished":
            return
        room.status = "finished"
        room.winner = winner
        room.reason = reason
        room.draw_offer_from = None
        room.updated_at = time.time()

        # Cancel any pending forfeit timers
        for task in list(room.forfeit_tasks.values()):
            task.cancel()
        room.forfeit_tasks.clear()

        if room.match_id:
            with self.db._lock:
                self.db.conn.execute(
                    """
                    UPDATE matches
                    SET status = 'finished', winner = ?, reason = ?,
                        board_json = ?, moves_json = ?, finished_at = ?
                    WHERE id = ?
                    """,
                    (
                        winner,
                        reason,
                        json.dumps(room.board),
                        json.dumps(room.moves, ensure_ascii=False),
                        now_iso(),
                        room.match_id,
                    ),
                )
                self.db.conn.commit()

            # Distribute authoritative rewards to BOTH players
            for uid, color in ((room.white_user_id, "w"), (room.black_user_id, "b")):
                if not uid:
                    continue
                outcome = "draw" if winner == "draw" else ("win" if winner == color else "loss")
                moves_cnt = room.white_moves if color == "w" else room.black_moves
                caps_cnt = room.white_captures if color == "w" else room.black_captures
                proms_cnt = room.white_promotions if color == "w" else room.black_promotions
                reward = grant_match_reward(
                    self.db,
                    room.match_id,
                    uid,
                    color,
                    outcome,
                    "pvp",
                    None,
                    moves_cnt,
                    caps_cnt,
                    proms_cnt,
                )
                room.last_rewards[uid] = reward

        await self.broadcast_room(room, "game_over")

    async def _forfeit_after_timeout(self, room_code: str, absent_uid: str) -> None:
        try:
            await asyncio.sleep(PVP_RECONNECT_TIMEOUT_SECONDS)
            room = self.rooms.get(room_code)
            if not room or room.status != "playing":
                return
            if absent_uid in room.clients:
                return
            seat = room.seat_of(absent_uid)
            if not seat:
                return
            await self._finish_room_match(room, opponent(seat), "disconnect")
        except asyncio.CancelledError:
            return

    def _attach_client(self, room: PvPRoom, user_id: str, client: WebSocketClient) -> None:
        room.clients[user_id] = client
        client.room_code = room.code
        self.user_rooms[user_id] = room.code
        room.disconnected_at.pop(user_id, None)
        old_task = room.forfeit_tasks.pop(user_id, None)
        if old_task:
            old_task.cancel()

    async def handle_connection(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        client = WebSocketClient(reader, writer)
        self.all_clients.add(client)
        ping_task = asyncio.create_task(self._heartbeat(client))
        try:
            while not client.closed:
                raw = await client.read_message()
                if raw is None:
                    break
                try:
                    msg = json.loads(raw)
                except json.JSONDecodeError:
                    await client.send_json({"type": "error", "message": "Noto'g'ri xabar formati"})
                    continue
                if not isinstance(msg, dict):
                    continue
                await self._dispatch(client, msg)
        finally:
            ping_task.cancel()
            self.all_clients.discard(client)
            await self._handle_disconnect(client)
            await client.close()

    async def _heartbeat(self, client: WebSocketClient) -> None:
        try:
            while not client.closed:
                await asyncio.sleep(25)
                if client.closed:
                    break
                await client.send_frame(0x9, b"hb")
        except asyncio.CancelledError:
            return

    async def _handle_disconnect(self, client: WebSocketClient) -> None:
        uid = client.user_id
        code = client.room_code
        if not uid or not code:
            return
        room = self.rooms.get(code)
        if not room:
            return
        if room.clients.get(uid) is client:
            room.clients.pop(uid, None)
            if room.status == "playing":
                room.disconnected_at[uid] = time.monotonic()
                await self.broadcast_room(
                    room,
                    "player_disconnected",
                    {"disconnected_color": room.seat_of(uid)},
                )
                task = asyncio.create_task(self._forfeit_after_timeout(code, uid))
                room.forfeit_tasks[uid] = task

    async def _dispatch(self, client: WebSocketClient, msg: Dict[str, Any]) -> None:
        mtype = msg.get("type")

        if mtype == "auth":
            token = msg.get("token")
            uid = verify_session_token(token)
            if not uid or not self.db.get_user_row(uid):
                await client.send_json({"type": "auth_error", "message": "Avtorizatsiya xatosi"})
                return
            client.user_id = uid
            active_code = self.user_rooms.get(uid)
            active_room = self.rooms.get(active_code) if active_code else None
            await client.send_json(
                {
                    "type": "auth_ok",
                    "user_id": uid,
                    "active_room_code": active_room.code if active_room and active_room.status != "finished" else None,
                }
            )
            return

        if mtype == "ping":
            await client.send_json({"type": "pong", "ts": time.time()})
            return

        if not client.user_id:
            await client.send_json({"type": "error", "message": "Avval tizimga kiring"})
            return

        uid = client.user_id

        if mtype == "create_room":
            room = self.create_room(uid)
            self._attach_client(room, uid, client)
            await client.send_json({"type": "room_created", "room": self._serialize_room(room, uid)})
            return

        if mtype == "join_room":
            code = str(msg.get("code") or "").strip().upper()
            room = self.get_room(code)
            if not room:
                await client.send_json({"type": "error", "message": f"«{code}» kodli xona topilmadi"})
                return

            # Already seated (reconnect / refresh)
            if room.seat_of(uid) is not None:
                was_disconnected = uid in room.disconnected_at
                self._attach_client(room, uid, client)
                if was_disconnected:
                    await self.broadcast_room(room, "player_reconnected", {"reconnected_color": room.seat_of(uid)})
                else:
                    await client.send_json({"type": "room_state", "room": self._serialize_room(room, uid)})
                return

            # Seat available
            if room.black_user_id is None and room.status == "waiting":
                room.black_user_id = uid
                self._attach_client(room, uid, client)
                self._start_new_db_match(room)
                await self.broadcast_room(room, "game_started")
                return

            await client.send_json({"type": "error", "message": "Bu xona allaqachon to'lgan"})
            return

        code = client.room_code or str(msg.get("code") or "").strip().upper()
        room = self.get_room(code)
        if not room:
            await client.send_json({"type": "error", "message": "Faol xona topilmadi"})
            return
        seat = room.seat_of(uid)
        if not seat:
            await client.send_json({"type": "error", "message": "Siz bu xona ishtirokchisi emassiz"})
            return

        if mtype == "move":
            if room.status != "playing":
                await client.send_json({"type": "error", "message": "O'yin hozir faol emas"})
                return
            if room.turn != seat:
                await client.send_json({"type": "error", "message": "Hozir raqibingizning navbati"})
                return

            canonical = find_matching_legal_move(room.board, seat, msg.get("move") or {})
            if canonical is None:
                await client.send_json({"type": "error", "message": "Bu yurish shashka qoidalariga zid"})
                return

            moving_piece = room.board[canonical["from"][0]][canonical["from"][1]]
            new_board, became_king = apply_move(room.board, canonical)
            is_reset = bool(canonical["captures"]) or (moving_piece is not None and not is_king(moving_piece))
            room.half_move_clock = 0 if is_reset else (room.half_move_clock + 1)

            if seat == "w":
                room.white_moves += 1
                room.white_captures += len(canonical["captures"])
                if became_king:
                    room.white_promotions += 1
            else:
                room.black_moves += 1
                room.black_captures += len(canonical["captures"])
                if became_king:
                    room.black_promotions += 1

            move_record = {
                "color": seat,
                "notation": format_move_notation(canonical),
                "from": canonical["from"],
                "to": canonical["to"],
                "path": canonical["path"],
                "captures": canonical["captures"],
                "promoted": became_king,
            }
            room.moves.append(move_record)
            room.board = new_board
            room.turn = opponent(seat)
            room.draw_offer_from = None
            h = board_hash(room.board, room.turn)
            room.position_counts[h] = room.position_counts.get(h, 0) + 1
            room.updated_at = time.time()
            self._persist_room_move(room)

            status = check_game_status(room.board, room.turn, room.half_move_clock, room.position_counts)
            if status["status"] == "finished":
                await self.broadcast_room(room, "move_made", {"last_move": move_record})
                await self._finish_room_match(room, status["winner"], status["reason"])
            else:
                await self.broadcast_room(room, "move_made", {"last_move": move_record})
            return

        if mtype == "draw_offer":
            if room.status != "playing":
                return
            room.draw_offer_from = uid
            await self.broadcast_room(room, "draw_offered", {"from_color": seat})
            return

        if mtype == "draw_respond":
            accept = bool(msg.get("accept"))
            if room.status != "playing" or not room.draw_offer_from or room.draw_offer_from == uid:
                return
            room.draw_offer_from = None
            if accept:
                await self._finish_room_match(room, "draw", "agreement")
            else:
                await self.broadcast_room(room, "draw_declined", {"by_color": seat})
            return

        if mtype == "resign":
            if room.status != "playing":
                return
            await self._finish_room_match(room, opponent(seat), "resign")
            return

        if mtype == "rematch_offer":
            if room.status != "finished" or not room.black_user_id:
                return
            room.rematch_offer_from = uid
            await self.broadcast_room(room, "rematch_offered", {"from_color": seat})
            return

        if mtype == "rematch_respond":
            accept = bool(msg.get("accept"))
            if room.status != "finished" or not room.rematch_offer_from or room.rematch_offer_from == uid:
                return
            room.rematch_offer_from = None
            if accept and room.black_user_id:
                # Swap colors for fairness!
                room.white_user_id, room.black_user_id = room.black_user_id, room.white_user_id
                self._start_new_db_match(room)
                await self.broadcast_room(room, "rematch_started")
            else:
                await self.broadcast_room(room, "rematch_declined", {"by_color": seat})
            return

        if mtype == "reaction":
            rid = str(msg.get("id") or "")
            text = QUICK_REACTIONS.get(rid)
            if not text:
                return
            await self.broadcast_room(room, "reaction", {"from_color": seat, "reaction_id": rid, "text": text})
            return

        if mtype == "leave_room":
            if room.clients.get(uid) is client:
                room.clients.pop(uid, None)
            client.room_code = None
            if self.user_rooms.get(uid) == room.code:
                self.user_rooms.pop(uid, None)
            if room.status == "waiting" and room.creator_id == uid:
                self.rooms.pop(room.code, None)
            elif room.status == "playing":
                room.disconnected_at[uid] = time.monotonic()
                await self.broadcast_room(room, "player_disconnected", {"disconnected_color": seat})
                task = asyncio.create_task(self._forfeit_after_timeout(room.code, uid))
                room.forfeit_tasks[uid] = task
            await client.send_json({"type": "left_room"})
            return

    def cleanup_stale_rooms(self, max_age_seconds: int = 7200) -> None:
        now = time.time()
        to_remove = [
            code
            for code, r in self.rooms.items()
            if not r.clients and (now - r.updated_at) > max_age_seconds
        ]
        for code in to_remove:
            self.rooms.pop(code, None)
