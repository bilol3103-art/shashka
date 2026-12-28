"""SHASHKA ARENA — HMAC imzolangan sessiya tokenlari."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
from typing import Optional

from .config import SESSION_SECRET


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    padding = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(text + padding)


def create_session_token(user_id: str) -> str:
    payload = {"uid": user_id, "iat": int(time.time())}
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    p_enc = _b64url_encode(raw)
    sig = hmac.new(SESSION_SECRET.encode("utf-8"), p_enc.encode("ascii"), hashlib.sha256).digest()
    return f"{p_enc}.{_b64url_encode(sig)}"


def verify_session_token(token: Optional[str]) -> Optional[str]:
    if not token or "." not in token:
        return None
    parts = token.split(".", 1)
    if len(parts) != 2:
        return None
    p_enc, sig_enc = parts
    expected = hmac.new(
        SESSION_SECRET.encode("utf-8"), p_enc.encode("ascii"), hashlib.sha256
    ).digest()
    try:
        given = _b64url_decode(sig_enc)
    except Exception:
        return None
    if not hmac.compare_digest(expected, given):
        return None
    try:
        payload = json.loads(_b64url_decode(p_enc).decode("utf-8"))
        uid = payload.get("uid")
        if isinstance(uid, str) and len(uid) >= 8:
            return uid
    except Exception:
        return None
    return None
