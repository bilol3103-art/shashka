"""SHASHKA ARENA — Konfiguratsiya moduli."""

import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv(env_path: Path) -> None:
    if not env_path.is_file():
        return
    try:
        for raw in env_path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = val
    except OSError:
        pass


_load_dotenv(BASE_DIR / ".env")

HOST: str = os.environ.get("HOST", "127.0.0.1")
PORT: int = int(os.environ.get("PORT", "8080"))

_db_path_raw = os.environ.get("DB_PATH", "data/shashka_arena.db")
DB_PATH: Path = Path(_db_path_raw) if os.path.isabs(_db_path_raw) else BASE_DIR / _db_path_raw

PUBLIC_DIR: Path = BASE_DIR / "public"
PUBLIC_URL: str = os.environ.get("PUBLIC_URL", "").rstrip("/")
CORS_ORIGIN: str = os.environ.get("CORS_ORIGIN", "*")

PVP_RECONNECT_TIMEOUT_SECONDS: int = int(
    os.environ.get("PVP_RECONNECT_TIMEOUT_SECONDS", "90")
)

def _load_or_create_secret() -> str:
    env_secret = os.environ.get("SESSION_SECRET")
    if env_secret:
        return env_secret
    secret_file = DB_PATH.parent / ".session_secret"
    try:
        secret_file.parent.mkdir(parents=True, exist_ok=True)
        if secret_file.is_file():
            existing = secret_file.read_text(encoding="utf-8").strip()
            if len(existing) >= 32:
                return existing
        generated = secrets.token_hex(32)
        secret_file.write_text(generated, encoding="utf-8")
        try:
            os.chmod(secret_file, 0o600)
        except OSError:
            pass
        return generated
    except OSError:
        return secrets.token_hex(32)


SESSION_SECRET: str = _load_or_create_secret()
