"""SHASHKA ARENA — Yagona Asyncio HTTP + REST API + WebSocket serveri."""

from __future__ import annotations

import asyncio
import json
import mimetypes
import re
import uuid
from pathlib import Path
from typing import Any, Dict, Optional, Tuple
from urllib.parse import parse_qs, unquote, urlparse

from .ai import choose_ai_move
from .auth import create_session_token, verify_session_token
from .config import CORS_ORIGIN, HOST, PORT, PUBLIC_DIR
from .db import ACHIEVEMENTS, CATALOG, DAILY_REWARDS, Database, now_iso
from .economy import claim_daily_quest, claim_daily_reward, grant_match_reward
from .engine import (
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
from .ws_server import RoomManager, compute_accept_key

MIME_OVERRIDES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}

STATUS_TEXT = {
    200: "OK",
    201: "Created",
    204: "No Content",
    400: "Bad Request",
    401: "Unauthorized",
    403: "Forbidden",
    404: "Not Found",
    405: "Method Not Allowed",
    500: "Internal Server Error",
}


class ShashkaServer:
    def __init__(self, db: Optional[Database] = None) -> None:
        self.db = db or Database()
        self.rooms = RoomManager(self.db)
        self.public_root = PUBLIC_DIR.resolve()

    async def handle_client(self, reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        try:
            header_bytes = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), timeout=15)
        except (asyncio.IncompleteReadError, asyncio.TimeoutError, ConnectionError, asyncio.LimitOverrunError):
            writer.close()
            return

        header_text = header_bytes.decode("latin-1")
        lines = header_text.split("\r\n")
        if not lines:
            writer.close()
            return

        request_line = lines[0].split(" ")
        if len(request_line) < 2:
            writer.close()
            return
        method = request_line[0].upper()
        raw_target = request_line[1]
        parsed = urlparse(raw_target)
        path = unquote(parsed.path)
        query = parse_qs(parsed.query)

        headers: Dict[str, str] = {}
        for line in lines[1:]:
            if ":" in line:
                k, v = line.split(":", 1)
                headers[k.strip().lower()] = v.strip()

        # WebSocket Upgrade check
        if path == "/ws" and headers.get("upgrade", "").lower() == "websocket":
            ws_key = headers.get("sec-websocket-key")
            if not ws_key:
                await self._send_json(writer, 400, {"error": "Sec-WebSocket-Key yetishmayapti"})
                return
            accept = compute_accept_key(ws_key)
            response = (
                "HTTP/1.1 101 Switching Protocols\r\n"
                "Upgrade: websocket\r\n"
                "Connection: Upgrade\r\n"
                f"Sec-WebSocket-Accept: {accept}\r\n"
                "\r\n"
            )
            writer.write(response.encode("ascii"))
            await writer.drain()
            await self.rooms.handle_connection(reader, writer)
            return

        if method == "OPTIONS":
            await self._send_raw(writer, 204, b"", "text/plain")
            return

        content_length = 0
        try:
            content_length = int(headers.get("content-length", "0"))
        except ValueError:
            content_length = 0
        if content_length > 2 * 1024 * 1024:
            await self._send_json(writer, 400, {"error": "So'rov hajmi juda katta"})
            return

        body_bytes = b""
        if content_length > 0:
            try:
                body_bytes = await asyncio.wait_for(reader.readexactly(content_length), timeout=15)
            except Exception:
                writer.close()
                return

        try:
            if path.startswith("/api/"):
                await self._route_api(writer, method, path, query, headers, body_bytes)
            else:
                await self._serve_static(writer, method, path)
        except ValueError as exc:
            await self._send_json(writer, 400, {"error": str(exc)})
        except Exception as exc:
            print(f"[SHASHKA ARENA ERROR] {method} {path}: {exc}")
            await self._send_json(writer, 500, {"error": "Server ichki xatosi yuz berdi"})

    def _extract_user_id(self, headers: Dict[str, str]) -> Optional[str]:
        auth_header = headers.get("authorization", "")
        token = None
        if auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()
        if not token:
            token = headers.get("x-session-token")
        uid = verify_session_token(token)
        if uid and self.db.get_user_row(uid):
            return uid
        return None

    def _parse_json_body(self, body_bytes: bytes) -> Dict[str, Any]:
        if not body_bytes:
            return {}
        try:
            data = json.loads(body_bytes.decode("utf-8"))
            return data if isinstance(data, dict) else {}
        except Exception:
            raise ValueError("JSON formati noto'g'ri")

    async def _route_api(
        self,
        writer: asyncio.StreamWriter,
        method: str,
        path: str,
        query: Dict[str, list[str]],
        headers: Dict[str, str],
        body_bytes: bytes,
    ) -> None:
        if path == "/api/health" and method == "GET":
            await self._send_json(writer, 200, {"ok": True, "app": "SHASHKA ARENA", "time": now_iso()})
            return

        if path == "/api/catalog" and method == "GET":
            await self._send_json(
                writer,
                200,
                {
                    "items": CATALOG,
                    "achievements": ACHIEVEMENTS,
                    "daily_rewards": DAILY_REWARDS,
                },
            )
            return

        if path == "/api/auth/login" and method == "POST":
            body = self._parse_json_body(body_bytes)
            existing_uid = self._extract_user_id(headers)
            name = str(body.get("name") or "")
            avatar = str(body.get("avatar") or "avatar_knight")
            if existing_uid:
                profile = self.db.update_profile(existing_uid, name=name)
                if avatar in {i["id"] for i in CATALOG if i["category"] == "avatar" and i["price"] == 0}:
                    profile = self.db.equip_item(existing_uid, avatar)
                token = create_session_token(existing_uid)
                await self._send_json(writer, 200, {"token": token, "profile": profile})
                return
            profile = self.db.create_user(name=name, avatar=avatar)
            token = create_session_token(profile["id"])
            await self._send_json(writer, 201, {"token": token, "profile": profile})
            return

        # Public room preview for invite links
        m_room = re.fullmatch(r"/api/pvp/rooms/([A-Za-z0-9]{4,10})", path)
        if m_room and method == "GET":
            preview = self.rooms.preview_room(m_room.group(1))
            if not preview:
                await self._send_json(writer, 404, {"error": "Xona topilmadi"})
                return
            await self._send_json(writer, 200, preview)
            return

        # Public leaderboard (optional auth to highlight self)
        if path == "/api/leaderboard" and method == "GET":
            uid = self._extract_user_id(headers)
            sort_by = (query.get("sort", ["level"])[0] or "level").lower()
            await self._send_json(writer, 200, self.db.get_leaderboard(uid, sort_by))
            return

        # Authenticated endpoints below
        uid = self._extract_user_id(headers)
        if not uid:
            await self._send_json(writer, 401, {"error": "Avtorizatsiya talab qilinadi"})
            return

        if path == "/api/profile" and method == "GET":
            profile = self.db.get_full_profile(uid)
            await self._send_json(writer, 200, {"profile": profile})
            return

        if path == "/api/profile" and method == "PATCH":
            body = self._parse_json_body(body_bytes)
            profile = self.db.update_profile(
                uid,
                name=body.get("name"),
                settings=body.get("settings"),
            )
            await self._send_json(writer, 200, {"profile": profile})
            return

        if path == "/api/shop/buy" and method == "POST":
            body = self._parse_json_body(body_bytes)
            res = self.db.buy_item(uid, str(body.get("item_id") or ""))
            await self._send_json(writer, 200, res)
            return

        if path == "/api/shop/equip" and method == "POST":
            body = self._parse_json_body(body_bytes)
            profile = self.db.equip_item(uid, str(body.get("item_id") or ""))
            await self._send_json(writer, 200, {"profile": profile})
            return

        if path == "/api/rewards" and method == "GET":
            await self._send_json(writer, 200, self.db.get_rewards_state(uid))
            return

        if path == "/api/rewards/daily/claim" and method == "POST":
            res = claim_daily_reward(self.db, uid)
            await self._send_json(writer, 200, res)
            return

        if path == "/api/rewards/quests/claim" and method == "POST":
            body = self._parse_json_body(body_bytes)
            res = claim_daily_quest(self.db, uid, str(body.get("quest_id") or ""))
            await self._send_json(writer, 200, res)
            return

        if path == "/api/matches/history" and method == "GET":
            matches = self.db.get_recent_matches(uid, limit=15)
            await self._send_json(writer, 200, {"matches": matches})
            return

        if path == "/api/matches/active" and method == "GET":
            active = self._get_active_robot_match(uid)
            await self._send_json(writer, 200, {"match": active})
            return

        if path == "/api/matches/start" and method == "POST":
            body = self._parse_json_body(body_bytes)
            difficulty = str(body.get("difficulty") or "medium").lower()
            if difficulty not in ("easy", "medium", "hard"):
                difficulty = "medium"
            player_color = str(body.get("player_color") or "w").lower()
            if player_color not in ("w", "b"):
                player_color = "w"
            match = await self._start_robot_match(uid, difficulty, player_color)
            await self._send_json(writer, 201, {"match": match})
            return

        m_move = re.fullmatch(r"/api/matches/(m_[a-f0-9]+)/move", path)
        if m_move and method == "POST":
            body = self._parse_json_body(body_bytes)
            res = await self._play_robot_move(uid, m_move.group(1), body.get("move") or {})
            await self._send_json(writer, 200, res)
            return

        m_finish = re.fullmatch(r"/api/matches/(m_[a-f0-9]+)/finish", path)
        if m_finish and method == "POST":
            body = self._parse_json_body(body_bytes)
            action = str(body.get("action") or "resign")
            res = self._finish_robot_match(uid, m_finish.group(1), action)
            await self._send_json(writer, 200, res)
            return

        if path == "/api/pvp/rooms" and method == "POST":
            room = self.rooms.create_room(uid)
            await self._send_json(writer, 201, {"code": room.code, "room": self.rooms.preview_room(room.code)})
            return

        await self._send_json(writer, 404, {"error": "API manzili topilmadi"})

    def _serialize_match_row(self, row: Any) -> Dict[str, Any]:
        board = json.loads(row["board_json"])
        moves = json.loads(row["moves_json"] or "[]")
        turn = row["turn"]
        p_color = row["player_color"]
        legal = get_legal_moves(board, turn) if row["status"] == "playing" else []
        return {
            "id": row["id"],
            "mode": row["mode"],
            "difficulty": row["difficulty"],
            "player_color": p_color,
            "board": board,
            "turn": turn,
            "moves": moves,
            "legal_moves": legal if turn == p_color else [],
            "must_capture": bool(legal and legal[0]["captures"]),
            "status": row["status"],
            "winner": row["winner"],
            "reason": row["reason"],
            "half_move_clock": row["half_move_clock"],
            "player_captures": row["white_captures"] if p_color == "w" else row["black_captures"],
            "opponent_captures": row["black_captures"] if p_color == "w" else row["white_captures"],
            "started_at": row["started_at"],
            "finished_at": row["finished_at"],
        }

    def _get_active_robot_match(self, user_id: str) -> Optional[Dict[str, Any]]:
        with self.db._lock:
            row = self.db.conn.execute(
                """
                SELECT * FROM matches
                WHERE mode = 'robot' AND status = 'playing'
                  AND (white_user_id = ? OR black_user_id = ?)
                ORDER BY started_at DESC
                LIMIT 1
                """,
                (user_id, user_id),
            ).fetchone()
        return self._serialize_match_row(row) if row else None

    async def _start_robot_match(self, user_id: str, difficulty: str, player_color: str) -> Dict[str, Any]:
        match_id = f"m_{uuid.uuid4().hex}"
        board = create_initial_board()
        turn = "w"
        pos_counts = {board_hash(board, turn): 1}
        moves = []
        w_uid = user_id if player_color == "w" else None
        b_uid = user_id if player_color == "b" else None
        b_caps = 0
        b_proms = 0

        # Close any previous unfinished robot matches for this user (no free coins!)
        with self.db._lock:
            self.db.conn.execute(
                """
                UPDATE matches
                SET status = 'abandoned', finished_at = ?
                WHERE mode = 'robot' AND status = 'playing'
                  AND (white_user_id = ? OR black_user_id = ?)
                """,
                (now_iso(), user_id, user_id),
            )

        # If player chose black, let AI make opening move immediately
        if player_color == "b":
            loop = asyncio.get_running_loop()
            ai_mv = await loop.run_in_executor(None, choose_ai_move, board, "w", difficulty, 0.7)
            if ai_mv:
                board, promoted = apply_move(board, ai_mv)
                moves.append(
                    {
                        "color": "w",
                        "notation": format_move_notation(ai_mv),
                        "from": ai_mv["from"],
                        "to": ai_mv["to"],
                        "path": ai_mv["path"],
                        "captures": ai_mv["captures"],
                        "promoted": promoted,
                    }
                )
                turn = "b"
                pos_counts[board_hash(board, turn)] = 1

        with self.db._lock:
            self.db.conn.execute(
                """
                INSERT INTO matches (
                    id, mode, difficulty, white_user_id, black_user_id,
                    player_color, board_json, turn, half_move_clock, position_counts_json,
                    moves_json, status, black_captures, black_promotions, started_at
                ) VALUES (?, 'robot', ?, ?, ?, ?, ?, ?, 0, ?, ?, 'playing', ?, ?, ?)
                """,
                (
                    match_id,
                    difficulty,
                    w_uid,
                    b_uid,
                    player_color,
                    json.dumps(board),
                    turn,
                    json.dumps(pos_counts),
                    json.dumps(moves, ensure_ascii=False),
                    b_caps,
                    b_proms,
                    now_iso(),
                ),
            )
            self.db.conn.commit()
            row = self.db.conn.execute("SELECT * FROM matches WHERE id = ?", (match_id,)).fetchone()

        return self._serialize_match_row(row)

    async def _play_robot_move(self, user_id: str, match_id: str, candidate: Dict[str, Any]) -> Dict[str, Any]:
        with self.db._lock:
            row = self.db.conn.execute("SELECT * FROM matches WHERE id = ?", (match_id,)).fetchone()
            if not row or row["mode"] != "robot":
                raise ValueError("O'yin topilmadi")
            p_color = row["player_color"]
            owner_id = row["white_user_id"] if p_color == "w" else row["black_user_id"]
            if owner_id != user_id:
                raise ValueError("Bu o'yin sizga tegishli emas")
            if row["status"] != "playing":
                raise ValueError("Bu o'yin allaqachon yakunlangan")
            if row["turn"] != p_color:
                raise ValueError("Hozir sizning navbatingiz emas")

            board = json.loads(row["board_json"])
            moves = json.loads(row["moves_json"] or "[]")
            pos_counts = json.loads(row["position_counts_json"] or "{}")
            half_clock = row["half_move_clock"]
            difficulty = row["difficulty"] or "medium"
            w_caps = row["white_captures"]
            b_caps = row["black_captures"]
            w_proms = row["white_promotions"]
            b_proms = row["black_promotions"]

        # 1. Validate & apply player move
        canonical = find_matching_legal_move(board, p_color, candidate)
        if canonical is None:
            raise ValueError("Bu yurish shashka qoidalariga zid")

        moving_piece = board[canonical["from"][0]][canonical["from"][1]]
        board, became_king = apply_move(board, canonical)
        is_reset = bool(canonical["captures"]) or (moving_piece is not None and not is_king(moving_piece))
        half_clock = 0 if is_reset else (half_clock + 1)

        if p_color == "w":
            w_caps += len(canonical["captures"])
            if became_king:
                w_proms += 1
        else:
            b_caps += len(canonical["captures"])
            if became_king:
                b_proms += 1

        player_move_rec = {
            "color": p_color,
            "notation": format_move_notation(canonical),
            "from": canonical["from"],
            "to": canonical["to"],
            "path": canonical["path"],
            "captures": canonical["captures"],
            "promoted": became_king,
        }
        moves.append(player_move_rec)
        turn = opponent(p_color)
        h = board_hash(board, turn)
        pos_counts[h] = pos_counts.get(h, 0) + 1

        status_info = check_game_status(board, turn, half_clock, pos_counts)
        ai_move_rec = None

        # 2. If game continues, compute smart AI move
        if status_info["status"] == "playing":
            loop = asyncio.get_running_loop()
            ai_mv = await loop.run_in_executor(None, choose_ai_move, board, turn, difficulty, 0.85)
            if ai_mv is not None:
                ai_piece = board[ai_mv["from"][0]][ai_mv["from"][1]]
                board, ai_king = apply_move(board, ai_mv)
                ai_reset = bool(ai_mv["captures"]) or (ai_piece is not None and not is_king(ai_piece))
                half_clock = 0 if ai_reset else (half_clock + 1)
                if turn == "w":
                    w_caps += len(ai_mv["captures"])
                    if ai_king:
                        w_proms += 1
                else:
                    b_caps += len(ai_mv["captures"])
                    if ai_king:
                        b_proms += 1
                ai_move_rec = {
                    "color": turn,
                    "notation": format_move_notation(ai_mv),
                    "from": ai_mv["from"],
                    "to": ai_mv["to"],
                    "path": ai_mv["path"],
                    "captures": ai_mv["captures"],
                    "promoted": ai_king,
                }
                moves.append(ai_move_rec)
                turn = opponent(turn)
                h2 = board_hash(board, turn)
                pos_counts[h2] = pos_counts.get(h2, 0) + 1
                status_info = check_game_status(board, turn, half_clock, pos_counts)

        winner = status_info["winner"]
        reason = status_info["reason"]
        final_status = status_info["status"]

        with self.db._lock:
            self.db.conn.execute(
                """
                UPDATE matches
                SET board_json = ?, turn = ?, half_move_clock = ?, position_counts_json = ?,
                    moves_json = ?, status = ?, winner = ?, reason = ?,
                    white_captures = ?, black_captures = ?, white_promotions = ?, black_promotions = ?,
                    finished_at = ?
                WHERE id = ?
                """,
                (
                    json.dumps(board),
                    turn,
                    half_clock,
                    json.dumps(pos_counts),
                    json.dumps(moves, ensure_ascii=False),
                    final_status,
                    winner,
                    reason,
                    w_caps,
                    b_caps,
                    w_proms,
                    b_proms,
                    now_iso() if final_status == "finished" else None,
                    match_id,
                ),
            )
            self.db.conn.commit()
            updated_row = self.db.conn.execute("SELECT * FROM matches WHERE id = ?", (match_id,)).fetchone()

        reward = None
        if final_status == "finished":
            outcome = "draw" if winner == "draw" else ("win" if winner == p_color else "loss")
            p_moves = sum(1 for m in moves if m["color"] == p_color)
            p_caps = w_caps if p_color == "w" else b_caps
            p_proms = w_proms if p_color == "w" else b_proms
            reward = grant_match_reward(
                self.db, match_id, user_id, p_color, outcome, "robot", difficulty, p_moves, p_caps, p_proms
            )

        return {
            "match": self._serialize_match_row(updated_row),
            "player_move": player_move_rec,
            "ai_move": ai_move_rec,
            "reward": reward,
            "profile": self.db.get_full_profile(user_id) if reward else None,
        }

    def _finish_robot_match(self, user_id: str, match_id: str, action: str) -> Dict[str, Any]:
        with self.db._lock:
            row = self.db.conn.execute("SELECT * FROM matches WHERE id = ?", (match_id,)).fetchone()
            if not row or row["mode"] != "robot":
                raise ValueError("O'yin topilmadi")
            p_color = row["player_color"]
            owner_id = row["white_user_id"] if p_color == "w" else row["black_user_id"]
            if owner_id != user_id:
                raise ValueError("Bu o'yin sizga tegishli emas")
            if row["status"] != "playing":
                return {
                    "match": self._serialize_match_row(row),
                    "reward": None,
                    "profile": self.db.get_full_profile(user_id),
                }

            moves = json.loads(row["moves_json"] or "[]")
            p_moves = sum(1 for m in moves if m["color"] == p_color)
            p_caps = row["white_captures"] if p_color == "w" else row["black_captures"]
            p_proms = row["white_promotions"] if p_color == "w" else row["black_promotions"]

            if action == "abandon":
                self.db.conn.execute(
                    "UPDATE matches SET status = 'abandoned', finished_at = ? WHERE id = ?",
                    (now_iso(), match_id),
                )
                self.db.conn.commit()
                updated = self.db.conn.execute("SELECT * FROM matches WHERE id = ?", (match_id,)).fetchone()
                return {
                    "match": self._serialize_match_row(updated),
                    "reward": None,
                    "profile": self.db.get_full_profile(user_id),
                }

            winner = opponent(p_color)
            self.db.conn.execute(
                """
                UPDATE matches SET status = 'finished', winner = ?, reason = 'resign', finished_at = ?
                WHERE id = ?
                """,
                (winner, now_iso(), match_id),
            )
            self.db.conn.commit()
            updated = self.db.conn.execute("SELECT * FROM matches WHERE id = ?", (match_id,)).fetchone()

        reward = grant_match_reward(
            self.db,
            match_id,
            user_id,
            p_color,
            "loss",
            "robot",
            row["difficulty"],
            p_moves,
            p_caps,
            p_proms,
        )
        return {
            "match": self._serialize_match_row(updated),
            "reward": reward,
            "profile": self.db.get_full_profile(user_id),
        }

    async def _serve_static(self, writer: asyncio.StreamWriter, method: str, path: str) -> None:
        if method not in ("GET", "HEAD"):
            await self._send_json(writer, 405, {"error": "Metod qo'llab-quvvatlanmaydi"})
            return

        rel = path.lstrip("/")
        if not rel or rel.endswith("/"):
            rel = "index.html"

        candidate = (self.public_root / rel).resolve()
        try:
            candidate.relative_to(self.public_root)
        except ValueError:
            await self._send_json(writer, 403, {"error": "Ruxsat berilmagan"})
            return

        if not candidate.is_file():
            # SPA fallback for routes without file extension
            if "." not in Path(rel).name:
                candidate = self.public_root / "index.html"
            else:
                await self._send_json(writer, 404, {"error": "Fayl topilmadi"})
                return

        ext = candidate.suffix.lower()
        ctype = MIME_OVERRIDES.get(ext) or mimetypes.guess_type(str(candidate))[0] or "application/octet-stream"
        data = candidate.read_bytes()
        extra_headers = {}
        if ext in (".css", ".js", ".html"):
            extra_headers["Cache-Control"] = "no-cache"
        else:
            extra_headers["Cache-Control"] = "public, max-age=86400"
        await self._send_raw(writer, 200, b"" if method == "HEAD" else data, ctype, extra_headers, len(data))

    async def _send_json(self, writer: asyncio.StreamWriter, status: int, data: Any) -> None:
        payload = json.dumps(data, ensure_ascii=False).encode("utf-8")
        await self._send_raw(writer, status, payload, "application/json; charset=utf-8")

    async def _send_raw(
        self,
        writer: asyncio.StreamWriter,
        status: int,
        payload: bytes,
        content_type: str,
        extra_headers: Optional[Dict[str, str]] = None,
        content_length: Optional[int] = None,
    ) -> None:
        reason = STATUS_TEXT.get(status, "OK")
        length = len(payload) if content_length is None else content_length
        headers = [
            f"HTTP/1.1 {status} {reason}",
            f"Content-Type: {content_type}",
            f"Content-Length: {length}",
            "Connection: close",
            "X-Content-Type-Options: nosniff",
            f"Access-Control-Allow-Origin: {CORS_ORIGIN}",
            "Access-Control-Allow-Methods: GET, POST, PATCH, OPTIONS",
            "Access-Control-Allow-Headers: Content-Type, Authorization, X-Session-Token",
        ]
        if extra_headers:
            for k, v in extra_headers.items():
                headers.append(f"{k}: {v}")
        head = ("\r\n".join(headers) + "\r\n\r\n").encode("latin-1")
        try:
            writer.write(head + payload)
            await writer.drain()
        except Exception:
            pass
        finally:
            try:
                writer.close()
                await writer.wait_closed()
            except Exception:
                pass


async def serve(host: str = HOST, port: int = PORT) -> None:
    app = ShashkaServer()
    server = await asyncio.start_server(app.handle_client, host, port, reuse_address=True)
    addrs = ", ".join(str(s.getsockname()) for s in (server.sockets or []))
    print(f"SHASHKA ARENA server ishga tushdi: http://{host}:{port} ({addrs})")
    print(f"WebSocket manzili: ws://{host}:{port}/ws")
    async with server:
        await server.serve_forever()
