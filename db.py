"""SHASHKA ARENA — SQLite ma'lumotlar bazasi, do'kon katalogi va yutuqlar."""

from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from .config import DB_PATH

# O'zbekiston vaqti (UTC+5)
UZ_TZ = timezone(timedelta(hours=5))

# ---------------------------------------------------------------------------
# Do'kon va tashqi ko'rinish katalogi (narxlar faqat serverdan olinadi!)
# ---------------------------------------------------------------------------
CATALOG: List[Dict[str, Any]] = [
    # Avatarlar
    {"id": "avatar_knight", "category": "avatar", "name": "Shox Ritsari", "description": "Jasur klassik o'yinchi", "price": 0, "rarity": "oddiy"},
    {"id": "avatar_crown", "category": "avatar", "name": "Oltin Toj", "description": "Arena qirolining ramzi", "price": 0, "rarity": "oddiy"},
    {"id": "avatar_eagle", "category": "avatar", "name": "Qora Burgut", "description": "O'tkir nigohli strateg", "price": 0, "rarity": "oddiy"},
    {"id": "avatar_lotus", "category": "avatar", "name": "Zumrad Nilufar", "description": "Tinch va dono o'yinchi", "price": 0, "rarity": "oddiy"},
    {"id": "avatar_shield", "category": "avatar", "name": "Po'lat Qalqon", "description": "Mustahkam himoya ustasi", "price": 0, "rarity": "oddiy"},
    {"id": "avatar_star", "category": "avatar", "name": "Shimol Yulduzi", "description": "Yorqin debyut ishtirokchisi", "price": 0, "rarity": "oddiy"},
    {"id": "avatar_panther", "category": "avatar", "name": "Qora Pantera", "description": "Tezkor va xavfli raqib", "price": 120, "rarity": "nodir"},
    {"id": "avatar_phoenix", "category": "avatar", "name": "Olovli Feniks", "description": "Yengilmas g'alaba ruhi", "price": 180, "rarity": "epik"},
    {"id": "avatar_cyber", "category": "avatar", "name": "Kiber Strateg", "description": "Kelajak shashka ustasi", "price": 150, "rarity": "nodir"},
    {"id": "avatar_samurai", "category": "avatar", "name": "Oltin Samuray", "description": "Sharqona aniqlik va jasorat", "price": 220, "rarity": "epik"},
    {"id": "avatar_queen", "category": "avatar", "name": "Olmos Malika", "description": "Shohona nufuz belgisi", "price": 260, "rarity": "afsonaviy"},
    {"id": "avatar_dragon", "category": "avatar", "name": "Imperator Ajdaho", "description": "Arenaning eng oliy ramzi", "price": 350, "rarity": "afsonaviy"},

    # Doska dizaynlari
    {"id": "classic-wood", "category": "board", "name": "Klassik yog'och", "description": "Issiq yong'oq va zarang yog'ochi", "price": 0, "rarity": "oddiy"},
    {"id": "classic-green", "category": "board", "name": "Yashil klassik", "description": "Musobaqa uslubidagi zumrad doska", "price": 80, "rarity": "oddiy"},
    {"id": "blue-white", "category": "board", "name": "Ko'k va oq", "description": "Salqin sapfir va marvarid uyg'unligi", "price": 90, "rarity": "nodir"},
    {"id": "black-gold", "category": "board", "name": "Qora va oltin", "description": "Hashamatli obsidian va oltin bezak", "price": 120, "rarity": "epik"},
    {"id": "premium-marble", "category": "board", "name": "Premium dizayn", "description": "Qirollik marmar va oltin chiziqlar", "price": 220, "rarity": "afsonaviy"},

    # Dona dizaynlari
    {"id": "classic", "category": "piece", "name": "Klassik", "description": "An'anaviy silliqlangan donalar", "price": 0, "rarity": "oddiy"},
    {"id": "marble", "category": "piece", "name": "Marmar", "description": "Yaltiroq oq marvarid va qora oniks", "price": 140, "rarity": "nodir"},
    {"id": "royal-gold", "category": "piece", "name": "Qirollik oltini", "description": "Oltin halqali shohona donalar", "price": 150, "rarity": "epik"},
    {"id": "neon-cyber", "category": "piece", "name": "Kiber neon", "description": "Zamonaviy porlab turuvchi donalar", "price": 180, "rarity": "epik"},
    {"id": "crystal", "category": "piece", "name": "Kristall", "description": "Shaffof va yorqin qimmatbaho toshlar", "price": 200, "rarity": "afsonaviy"},

    # Profil ramkalari
    {"id": "none", "category": "frame", "name": "Oddiy", "description": "Toza minimal ramka", "price": 0, "rarity": "oddiy"},
    {"id": "bronze", "category": "frame", "name": "Bronza", "description": "Jangchi bronza halqasi", "price": 60, "rarity": "oddiy"},
    {"id": "silver", "category": "frame", "name": "Kumush", "description": "Sovuq kumush jilosi", "price": 100, "rarity": "nodir"},
    {"id": "gold", "category": "frame", "name": "Oltin", "description": "Chempionlar oltin ramkasi", "price": 160, "rarity": "epik"},
    {"id": "diamond", "category": "frame", "name": "Olmos", "description": "Yaltiroq moviy olmos nurlari", "price": 240, "rarity": "afsonaviy"},
    {"id": "inferno", "category": "frame", "name": "Alanga", "description": "Olovli harakatlanuvchi ramka", "price": 280, "rarity": "afsonaviy"},

    # Maxsus fonlar
    {"id": "obsidian", "category": "background", "name": "Tungi arena", "description": "Chuqur qora va to'q ko'k muhit", "price": 0, "rarity": "oddiy"},
    {"id": "royal-navy", "category": "background", "name": "Qirollik ko'k", "description": "Nafis sapfir gradient fon", "price": 90, "rarity": "nodir"},
    {"id": "emerald-hall", "category": "background", "name": "Zumrad zal", "description": "Tinch va hashamatli yashil zal", "price": 110, "rarity": "nodir"},
    {"id": "crimson-gold", "category": "background", "name": "Oltin saroy", "description": "Issiq oltin-qahrabo arena foni", "price": 150, "rarity": "epik"},

    # Maxsus effektlar
    {"id": "classic-spark", "category": "effect", "name": "Oddiy nur", "description": "Yengil va yoqimli uchqunlar", "price": 0, "rarity": "oddiy"},
    {"id": "gold-dust", "category": "effect", "name": "Oltin zarralar", "description": "Urib olganda oltin yog'dusi", "price": 130, "rarity": "nodir"},
    {"id": "lightning", "category": "effect", "name": "Chaqmoq", "description": "Tezkor ko'k elektr uchqunlari", "price": 170, "rarity": "epik"},
    {"id": "fire-burst", "category": "effect", "name": "Olov to'lqini", "description": "Kuchli olovli portlash effekti", "price": 200, "rarity": "afsonaviy"},
]

CATALOG_BY_ID: Dict[str, Dict[str, Any]] = {item["id"]: item for item in CATALOG}
FREE_ITEM_IDS = [item["id"] for item in CATALOG if item["price"] == 0]

# Yutuqlar va medallar
ACHIEVEMENTS: List[Dict[str, Any]] = [
    {"id": "first_win", "name": "Ilk g'alaba", "description": "Birinchi marta o'yinda g'alaba qozoning", "icon": "trophy", "reward_coins": 40, "reward_xp": 30},
    {"id": "wins_5", "name": "O'sish yo'lida", "description": "5 ta g'alaba qozoning", "icon": "medal", "reward_coins": 75, "reward_xp": 50},
    {"id": "wins_20", "name": "Shashka ustasi", "description": "20 ta g'alaba qozoning", "icon": "crown", "reward_coins": 180, "reward_xp": 120},
    {"id": "streak_3", "name": "Uchlik seriya", "description": "Ketma-ket 3 ta g'alaba qozoning", "icon": "flame", "reward_coins": 60, "reward_xp": 45},
    {"id": "streak_5", "name": "Yengilmas kuch", "description": "Ketma-ket 5 ta g'alaba qozoning", "icon": "zap", "reward_coins": 120, "reward_xp": 90},
    {"id": "hard_slayer", "name": "Aql jangchisi", "description": "Qiyin robotni mag'lub eting", "icon": "shield", "reward_coins": 100, "reward_xp": 80},
    {"id": "pvp_win", "name": "Arena raqibi", "description": "Do'stga qarshi onlayn o'yinda yuting", "icon": "swords", "reward_coins": 80, "reward_xp": 60},
    {"id": "collector_5", "name": "Kolleksioner", "description": "Do'kondan 3 ta buyum sotib oling", "icon": "gem", "reward_coins": 90, "reward_xp": 55},
    {"id": "level_5", "name": "5-level qahramoni", "description": "5-levelga yetib boring", "icon": "star", "reward_coins": 100, "reward_xp": 60},
    {"id": "level_10", "name": "Arena afsonasi", "description": "10-levelga yetib boring", "icon": "crown", "reward_coins": 250, "reward_xp": 150},
    {"id": "king_maker", "name": "Shoh yasovchi", "description": "Bir o'yinda kamida 2 ta dona shohga aylansin", "icon": "crown", "reward_coins": 55, "reward_xp": 40},
    {"id": "rich_500", "name": "Oltin xazina", "description": "Hisobda 500+ coin jamg'aring", "icon": "coins", "reward_coins": 50, "reward_xp": 40},
]

ACHIEVEMENTS_BY_ID: Dict[str, Dict[str, Any]] = {a["id"]: a for a in ACHIEVEMENTS}

# 7 kunlik kirish mukofotlari
DAILY_REWARDS: List[Dict[str, Any]] = [
    {"day": 1, "coins": 30, "xp": 15},
    {"day": 2, "coins": 45, "xp": 20},
    {"day": 3, "coins": 60, "xp": 30},
    {"day": 4, "coins": 80, "xp": 40},
    {"day": 5, "coins": 100, "xp": 50},
    {"day": 6, "coins": 130, "xp": 65},
    {"day": 7, "coins": 200, "xp": 100},
]

# Kundalik topshiriqlar shabloni
DAILY_QUEST_TEMPLATES: List[Dict[str, Any]] = [
    {"id": "play_2", "title": "2 ta o'yin o'ynang", "description": "Har qanday rejimda 2 ta to'liq o'yinni yakunlang", "metric": "games", "target": 2, "reward_coins": 35, "reward_xp": 25},
    {"id": "win_1", "title": "1 ta g'alaba qozoning", "description": "Robot yoki do'stga qarshi yuting", "metric": "wins", "target": 1, "reward_coins": 45, "reward_xp": 35},
    {"id": "capture_6", "title": "6 ta dona urib oling", "description": "O'yinlar davomida jami 6 ta raqib donasini oling", "metric": "captures", "target": 6, "reward_coins": 40, "reward_xp": 30},
]


def now_uz() -> datetime:
    return datetime.now(UZ_TZ)


def today_uz_str() -> str:
    return now_uz().strftime("%Y-%m-%d")


def now_iso() -> str:
    return now_uz().isoformat(timespec="seconds")


def xp_for_next_level(level: int) -> int:
    return 100 + max(0, level - 1) * 55


def compute_level_info(total_xp: int) -> Dict[str, Any]:
    xp_left = max(0, int(total_xp))
    level = 1
    while True:
        needed = xp_for_next_level(level)
        if xp_left >= needed:
            xp_left -= needed
            level += 1
        else:
            break
    needed = xp_for_next_level(level)
    pct = round((xp_left / needed) * 100, 1) if needed else 100.0
    return {
        "level": level,
        "total_xp": max(0, int(total_xp)),
        "current_xp": xp_left,
        "needed_xp": needed,
        "progress_pct": pct,
    }


SEED_PLAYERS = [
    ("seed_amir", "Amirbek", "avatar_dragon", "inferno", 2450, 1680, 48, 9, 5, 11),
    ("seed_malika", "Malika", "avatar_queen", "diamond", 1980, 1420, 41, 11, 4, 8),
    ("seed_sardor", "Sardorbek", "avatar_samurai", "gold", 1560, 1140, 34, 12, 3, 7),
    ("seed_jasur", "Jasur", "avatar_phoenix", "gold", 1210, 880, 27, 14, 2, 6),
    ("seed_zilola", "Zilola", "avatar_cyber", "silver", 980, 690, 22, 13, 4, 5),
    ("seed_bekzod", "Bekzod", "avatar_panther", "silver", 740, 510, 17, 11, 2, 4),
    ("seed_sevara", "Sevara", "avatar_lotus", "bronze", 520, 340, 12, 9, 2, 3),
    ("seed_ulugbek", "Ulug'bek", "avatar_eagle", "bronze", 360, 210, 8, 7, 1, 2),
]


class Database:
    def __init__(self, path: Path = DB_PATH) -> None:
        self.path = path
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self.conn = sqlite3.connect(str(self.path), check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        with self._lock:
            self.conn.execute("PRAGMA journal_mode=WAL;")
            self.conn.execute("PRAGMA foreign_keys=ON;")
            self._init_schema()
            self._seed_leaderboard()

    def _init_schema(self) -> None:
        self.conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                avatar TEXT NOT NULL DEFAULT 'avatar_knight',
                frame TEXT NOT NULL DEFAULT 'none',
                background TEXT NOT NULL DEFAULT 'obsidian',
                board_finish TEXT NOT NULL DEFAULT 'classic-wood',
                piece_style TEXT NOT NULL DEFAULT 'classic',
                effect_style TEXT NOT NULL DEFAULT 'classic-spark',
                coins INTEGER NOT NULL DEFAULT 100,
                xp INTEGER NOT NULL DEFAULT 0,
                level INTEGER NOT NULL DEFAULT 1,
                total_games INTEGER NOT NULL DEFAULT 0,
                wins INTEGER NOT NULL DEFAULT 0,
                losses INTEGER NOT NULL DEFAULT 0,
                draws INTEGER NOT NULL DEFAULT 0,
                current_streak INTEGER NOT NULL DEFAULT 0,
                best_streak INTEGER NOT NULL DEFAULT 0,
                daily_streak INTEGER NOT NULL DEFAULT 0,
                last_daily_claim TEXT,
                hard_wins INTEGER NOT NULL DEFAULT 0,
                pvp_wins INTEGER NOT NULL DEFAULT 0,
                total_captures INTEGER NOT NULL DEFAULT 0,
                settings_json TEXT NOT NULL DEFAULT '{}',
                is_seed INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS inventory (
                user_id TEXT NOT NULL,
                item_id TEXT NOT NULL,
                purchased_at TEXT NOT NULL,
                PRIMARY KEY (user_id, item_id),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS achievements (
                user_id TEXT NOT NULL,
                achievement_id TEXT NOT NULL,
                unlocked_at TEXT NOT NULL,
                PRIMARY KEY (user_id, achievement_id),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS daily_quests (
                user_id TEXT NOT NULL,
                quest_date TEXT NOT NULL,
                quest_id TEXT NOT NULL,
                progress INTEGER NOT NULL DEFAULT 0,
                target INTEGER NOT NULL,
                claimed INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (user_id, quest_date, quest_id),
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS matches (
                id TEXT PRIMARY KEY,
                mode TEXT NOT NULL,
                difficulty TEXT,
                room_code TEXT,
                white_user_id TEXT,
                black_user_id TEXT,
                player_color TEXT NOT NULL DEFAULT 'w',
                board_json TEXT NOT NULL,
                turn TEXT NOT NULL DEFAULT 'w',
                half_move_clock INTEGER NOT NULL DEFAULT 0,
                position_counts_json TEXT NOT NULL DEFAULT '{}',
                moves_json TEXT NOT NULL DEFAULT '[]',
                status TEXT NOT NULL DEFAULT 'playing',
                winner TEXT,
                reason TEXT,
                white_captures INTEGER NOT NULL DEFAULT 0,
                black_captures INTEGER NOT NULL DEFAULT 0,
                white_promotions INTEGER NOT NULL DEFAULT 0,
                black_promotions INTEGER NOT NULL DEFAULT 0,
                white_reward_claimed INTEGER NOT NULL DEFAULT 0,
                black_reward_claimed INTEGER NOT NULL DEFAULT 0,
                started_at TEXT NOT NULL,
                finished_at TEXT,
                FOREIGN KEY (white_user_id) REFERENCES users(id) ON DELETE SET NULL,
                FOREIGN KEY (black_user_id) REFERENCES users(id) ON DELETE SET NULL
            );

            CREATE INDEX IF NOT EXISTS idx_matches_white ON matches(white_user_id, status);
            CREATE INDEX IF NOT EXISTS idx_matches_black ON matches(black_user_id, status);
            CREATE INDEX IF NOT EXISTS idx_users_level ON users(level DESC, xp DESC);
            CREATE INDEX IF NOT EXISTS idx_users_wins ON users(wins DESC);
            CREATE INDEX IF NOT EXISTS idx_users_coins ON users(coins DESC);
            """
        )
        self.conn.commit()

    def _seed_leaderboard(self) -> None:
        now = now_iso()
        for uid, name, avatar, frame, coins, xp, wins, losses, draws, best_streak in SEED_PLAYERS:
            exists = self.conn.execute("SELECT 1 FROM users WHERE id = ?", (uid,)).fetchone()
            if exists:
                continue
            lvl = compute_level_info(xp)["level"]
            total = wins + losses + draws
            self.conn.execute(
                """
                INSERT INTO users (
                    id, name, avatar, frame, coins, xp, level,
                    total_games, wins, losses, draws, current_streak, best_streak,
                    is_seed, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1, ?, ?)
                """,
                (uid, name, avatar, frame, coins, xp, lvl, total, wins, losses, draws, best_streak, now, now),
            )
        self.conn.commit()

    def default_settings(self) -> Dict[str, Any]:
        return {
            "sound": True,
            "music": False,
            "theme": "dark",
            "animations": True,
            "language": "uz",
        }

    def create_user(self, name: str, avatar: str = "avatar_knight") -> Dict[str, Any]:
        clean_name = " ".join(name.strip().split())[:22]
        if len(clean_name) < 2:
            raise ValueError("Ism kamida 2 ta belgidan iborat bo'lishi kerak")
        if avatar not in CATALOG_BY_ID or CATALOG_BY_ID[avatar]["category"] != "avatar":
            avatar = "avatar_knight"
        if CATALOG_BY_ID[avatar]["price"] > 0:
            avatar = "avatar_knight"

        uid = f"u_{uuid.uuid4().hex}"
        now = now_iso()
        with self._lock:
            self.conn.execute(
                """
                INSERT INTO users (
                    id, name, avatar, frame, background, board_finish, piece_style, effect_style,
                    coins, xp, level, settings_json, created_at, updated_at
                ) VALUES (?, ?, ?, 'none', 'obsidian', 'classic-wood', 'classic', 'classic-spark',
                          100, 0, 1, ?, ?, ?)
                """,
                (uid, clean_name, avatar, json.dumps(self.default_settings()), now, now),
            )
            for item_id in FREE_ITEM_IDS:
                self.conn.execute(
                    "INSERT OR IGNORE INTO inventory (user_id, item_id, purchased_at) VALUES (?, ?, ?)",
                    (uid, item_id, now),
                )
            self._ensure_daily_quests_locked(uid, today_uz_str())
            self.conn.commit()
        return self.get_full_profile(uid)  # type: ignore[return-value]

    def _ensure_daily_quests_locked(self, user_id: str, date_str: str) -> None:
        for q in DAILY_QUEST_TEMPLATES:
            self.conn.execute(
                """
                INSERT OR IGNORE INTO daily_quests (user_id, quest_date, quest_id, progress, target, claimed)
                VALUES (?, ?, ?, 0, ?, 0)
                """,
                (user_id, date_str, q["id"], q["target"]),
            )

    def get_user_row(self, user_id: str) -> Optional[sqlite3.Row]:
        with self._lock:
            return self.conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()

    def get_public_player(self, user_id: str) -> Optional[Dict[str, Any]]:
        row = self.get_user_row(user_id)
        if not row:
            return None
        lvl = compute_level_info(row["xp"])
        total = row["total_games"]
        win_rate = round((row["wins"] / total) * 100, 1) if total > 0 else 0.0
        return {
            "id": row["id"],
            "name": row["name"],
            "avatar": row["avatar"],
            "frame": row["frame"],
            "background": row["background"],
            "board_finish": row["board_finish"],
            "piece_style": row["piece_style"],
            "effect_style": row["effect_style"],
            "level": lvl["level"],
            "wins": row["wins"],
            "losses": row["losses"],
            "draws": row["draws"],
            "total_games": total,
            "win_rate": win_rate,
            "best_streak": row["best_streak"],
        }

    def get_full_profile(self, user_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            row = self.conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            if not row:
                return None
            # Keep free items ensured
            inv_rows = self.conn.execute(
                "SELECT item_id FROM inventory WHERE user_id = ?", (user_id,)
            ).fetchall()
            owned = {r["item_id"] for r in inv_rows} | set(FREE_ITEM_IDS)

            ach_rows = self.conn.execute(
                "SELECT achievement_id, unlocked_at FROM achievements WHERE user_id = ?",
                (user_id,),
            ).fetchall()
            unlocked = {r["achievement_id"]: r["unlocked_at"] for r in ach_rows}

            today = today_uz_str()
            self._ensure_daily_quests_locked(user_id, today)
            self.conn.commit()

            lvl = compute_level_info(row["xp"])
            total = row["total_games"]
            win_rate = round((row["wins"] / total) * 100, 1) if total > 0 else 0.0

            try:
                settings = {**self.default_settings(), **json.loads(row["settings_json"] or "{}")}
            except Exception:
                settings = self.default_settings()

            return {
                "id": row["id"],
                "name": row["name"],
                "avatar": row["avatar"],
                "frame": row["frame"],
                "background": row["background"],
                "board_finish": row["board_finish"],
                "piece_style": row["piece_style"],
                "effect_style": row["effect_style"],
                "coins": row["coins"],
                "xp": row["xp"],
                "level": lvl["level"],
                "level_info": lvl,
                "total_games": total,
                "wins": row["wins"],
                "losses": row["losses"],
                "draws": row["draws"],
                "win_rate": win_rate,
                "current_streak": row["current_streak"],
                "best_streak": row["best_streak"],
                "daily_streak": row["daily_streak"],
                "last_daily_claim": row["last_daily_claim"],
                "hard_wins": row["hard_wins"],
                "pvp_wins": row["pvp_wins"],
                "total_captures": row["total_captures"],
                "settings": settings,
                "inventory": sorted(owned),
                "achievements": [
                    {
                        **a,
                        "unlocked": a["id"] in unlocked,
                        "unlocked_at": unlocked.get(a["id"]),
                    }
                    for a in ACHIEVEMENTS
                ],
                "created_at": row["created_at"],
            }

    def update_profile(
        self,
        user_id: str,
        name: Optional[str] = None,
        settings: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            row = self.conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            if not row:
                raise ValueError("Foydalanuvchi topilmadi")
            new_name = row["name"]
            if name is not None:
                cleaned = " ".join(str(name).strip().split())[:22]
                if len(cleaned) < 2:
                    raise ValueError("Ism kamida 2 ta belgidan iborat bo'lishi kerak")
                new_name = cleaned

            try:
                cur_settings = {**self.default_settings(), **json.loads(row["settings_json"] or "{}")}
            except Exception:
                cur_settings = self.default_settings()

            if isinstance(settings, dict):
                if "sound" in settings:
                    cur_settings["sound"] = bool(settings["sound"])
                if "music" in settings:
                    cur_settings["music"] = bool(settings["music"])
                if "animations" in settings:
                    cur_settings["animations"] = bool(settings["animations"])
                if settings.get("theme") in ("dark", "light"):
                    cur_settings["theme"] = settings["theme"]
                cur_settings["language"] = "uz"

            self.conn.execute(
                "UPDATE users SET name = ?, settings_json = ?, updated_at = ? WHERE id = ?",
                (new_name, json.dumps(cur_settings), now_iso(), user_id),
            )
            self.conn.commit()
        return self.get_full_profile(user_id)  # type: ignore[return-value]

    def buy_item(self, user_id: str, item_id: str) -> Dict[str, Any]:
        item = CATALOG_BY_ID.get(item_id)
        if not item:
            raise ValueError("Bunday buyum topilmadi")
        with self._lock:
            row = self.conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            if not row:
                raise ValueError("Foydalanuvchi topilmadi")
            inv = self.conn.execute(
                "SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?", (user_id, item_id)
            ).fetchone()
            if inv or item["price"] == 0:
                raise ValueError("Bu buyum allaqachon sizda bor")
            if row["coins"] < item["price"]:
                raise ValueError("Coin yetarli emas")

            now = now_iso()
            self.conn.execute(
                "UPDATE users SET coins = coins - ?, updated_at = ? WHERE id = ?",
                (item["price"], now, user_id),
            )
            self.conn.execute(
                "INSERT INTO inventory (user_id, item_id, purchased_at) VALUES (?, ?, ?)",
                (user_id, item_id, now),
            )
            self.conn.commit()
            # Check collector achievement
            paid_owned = self.conn.execute(
                """
                SELECT COUNT(*) AS cnt FROM inventory WHERE user_id = ?
                """,
                (user_id,),
            ).fetchone()["cnt"]
            unlocked = []
            if paid_owned - len(FREE_ITEM_IDS) >= 3:
                ach = self._try_unlock_achievement_locked(user_id, "collector_5")
                if ach:
                    unlocked.append(ach)
            self.conn.commit()
        return {"profile": self.get_full_profile(user_id), "item": item, "new_achievements": unlocked}

    def equip_item(self, user_id: str, item_id: str) -> Dict[str, Any]:
        item = CATALOG_BY_ID.get(item_id)
        if not item:
            raise ValueError("Bunday buyum topilmadi")
        col_map = {
            "avatar": "avatar",
            "board": "board_finish",
            "piece": "piece_style",
            "frame": "frame",
            "background": "background",
            "effect": "effect_style",
        }
        col = col_map.get(item["category"])
        if not col:
            raise ValueError("Buyum toifasi noto'g'ri")

        with self._lock:
            inv = self.conn.execute(
                "SELECT 1 FROM inventory WHERE user_id = ? AND item_id = ?", (user_id, item_id)
            ).fetchone()
            if not inv and item["price"] > 0:
                raise ValueError("Avval bu buyumni do'kondan sotib oling")
            self.conn.execute(
                f"UPDATE users SET {col} = ?, updated_at = ? WHERE id = ?",
                (item_id, now_iso(), user_id),
            )
            self.conn.commit()
        return self.get_full_profile(user_id)  # type: ignore[return-value]

    def _try_unlock_achievement_locked(self, user_id: str, ach_id: str) -> Optional[Dict[str, Any]]:
        ach = ACHIEVEMENTS_BY_ID.get(ach_id)
        if not ach:
            return None
        exists = self.conn.execute(
            "SELECT 1 FROM achievements WHERE user_id = ? AND achievement_id = ?",
            (user_id, ach_id),
        ).fetchone()
        if exists:
            return None
        now = now_iso()
        self.conn.execute(
            "INSERT INTO achievements (user_id, achievement_id, unlocked_at) VALUES (?, ?, ?)",
            (user_id, ach_id, now),
        )
        row = self.conn.execute("SELECT xp FROM users WHERE id = ?", (user_id,)).fetchone()
        new_xp = (row["xp"] if row else 0) + ach["reward_xp"]
        new_lvl = compute_level_info(new_xp)["level"]
        self.conn.execute(
            "UPDATE users SET coins = coins + ?, xp = ?, level = ?, updated_at = ? WHERE id = ?",
            (ach["reward_coins"], new_xp, new_lvl, now, user_id),
        )
        return ach

    def get_leaderboard(self, user_id: Optional[str], sort_by: str = "level") -> Dict[str, Any]:
        order_sql = {
            "level": "level DESC, xp DESC, wins DESC",
            "wins": "wins DESC, level DESC, coins DESC",
            "coins": "coins DESC, level DESC, wins DESC",
        }.get(sort_by, "level DESC, xp DESC, wins DESC")

        with self._lock:
            rows = self.conn.execute(
                f"""
                SELECT id, name, avatar, frame, level, xp, coins, wins, losses, draws, total_games, best_streak, is_seed
                FROM users
                ORDER BY {order_sql}
                LIMIT 50
                """
            ).fetchall()

            entries = []
            my_rank = None
            for idx, r in enumerate(rows, start=1):
                total = r["total_games"]
                wr = round((r["wins"] / total) * 100, 1) if total > 0 else 0.0
                entry = {
                    "rank": idx,
                    "id": r["id"],
                    "name": r["name"],
                    "avatar": r["avatar"],
                    "frame": r["frame"],
                    "level": r["level"],
                    "xp": r["xp"],
                    "coins": r["coins"],
                    "wins": r["wins"],
                    "losses": r["losses"],
                    "draws": r["draws"],
                    "total_games": total,
                    "win_rate": wr,
                    "best_streak": r["best_streak"],
                    "is_me": (user_id is not None and r["id"] == user_id),
                }
                if entry["is_me"]:
                    my_rank = entry
                entries.append(entry)

            # If user wasn't in top 50, calculate exact rank
            if user_id and my_rank is None:
                me = self.conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
                if me:
                    all_ids = self.conn.execute(f"SELECT id FROM users ORDER BY {order_sql}").fetchall()
                    rank = next((i for i, row in enumerate(all_ids, 1) if row["id"] == user_id), len(all_ids))
                    total = me["total_games"]
                    my_rank = {
                        "rank": rank,
                        "id": me["id"],
                        "name": me["name"],
                        "avatar": me["avatar"],
                        "frame": me["frame"],
                        "level": me["level"],
                        "xp": me["xp"],
                        "coins": me["coins"],
                        "wins": me["wins"],
                        "losses": me["losses"],
                        "draws": me["draws"],
                        "total_games": total,
                        "win_rate": round((me["wins"] / total) * 100, 1) if total > 0 else 0.0,
                        "best_streak": me["best_streak"],
                        "is_me": True,
                    }

        return {"sort": sort_by, "entries": entries, "me": my_rank}

    def get_rewards_state(self, user_id: str) -> Dict[str, Any]:
        today = today_uz_str()
        yesterday = (now_uz() - timedelta(days=1)).strftime("%Y-%m-%d")
        with self._lock:
            row = self.conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            if not row:
                raise ValueError("Foydalanuvchi topilmadi")
            self._ensure_daily_quests_locked(user_id, today)
            self.conn.commit()

            q_rows = self.conn.execute(
                "SELECT quest_id, progress, target, claimed FROM daily_quests WHERE user_id = ? AND quest_date = ?",
                (user_id, today),
            ).fetchall()
            q_map = {r["quest_id"]: r for r in q_rows}

            last_claim = row["last_daily_claim"]
            can_claim = last_claim != today
            cur_streak = row["daily_streak"]
            if last_claim == today:
                next_day = max(1, cur_streak)
            elif last_claim == yesterday:
                next_day = (cur_streak % 7) + 1
            else:
                next_day = 1

            quests = []
            for qt in DAILY_QUEST_TEMPLATES:
                qr = q_map.get(qt["id"])
                prog = qr["progress"] if qr else 0
                claimed = bool(qr["claimed"]) if qr else False
                quests.append(
                    {
                        **qt,
                        "progress": min(prog, qt["target"]),
                        "completed": prog >= qt["target"],
                        "claimed": claimed,
                    }
                )

            return {
                "today": today,
                "daily_streak": cur_streak,
                "last_daily_claim": last_claim,
                "can_claim_daily": can_claim,
                "next_reward_day": next_day,
                "days": [
                    {
                        **d,
                        "claimed": (
                            (last_claim == today and d["day"] <= next_day)
                            or (last_claim == yesterday and d["day"] < next_day)
                        ),
                        "is_today": can_claim and d["day"] == next_day,
                    }
                    for d in DAILY_REWARDS
                ],
                "quests": quests,
            }

    def get_recent_matches(self, user_id: str, limit: int = 12) -> List[Dict[str, Any]]:
        with self._lock:
            rows = self.conn.execute(
                """
                SELECT m.id, m.mode, m.difficulty, m.room_code, m.white_user_id, m.black_user_id,
                       m.player_color, m.winner, m.reason, m.moves_json, m.started_at, m.finished_at,
                       wu.name AS white_name, bu.name AS black_name
                FROM matches m
                LEFT JOIN users wu ON wu.id = m.white_user_id
                LEFT JOIN users bu ON bu.id = m.black_user_id
                WHERE (m.white_user_id = ? OR m.black_user_id = ?) AND m.status = 'finished'
                ORDER BY m.finished_at DESC
                LIMIT ?
                """,
                (user_id, user_id, limit),
            ).fetchall()

        results = []
        for r in rows:
            my_color = "w" if r["white_user_id"] == user_id else "b"
            if r["winner"] == "draw":
                outcome = "draw"
            elif r["winner"] == my_color:
                outcome = "win"
            else:
                outcome = "loss"
            try:
                move_count = len(json.loads(r["moves_json"] or "[]"))
            except Exception:
                move_count = 0
            opponent_name = (
                (r["black_name"] if my_color == "w" else r["white_name"])
                if r["mode"] == "pvp"
                else {
                    "easy": "Robot (Oson)",
                    "medium": "Robot (O'rtacha)",
                    "hard": "Robot (Qiyin)",
                }.get(r["difficulty"] or "medium", "Robot")
            )
            results.append(
                {
                    "id": r["id"],
                    "mode": r["mode"],
                    "difficulty": r["difficulty"],
                    "opponent_name": opponent_name or "Raqib",
                    "outcome": outcome,
                    "reason": r["reason"],
                    "move_count": move_count,
                    "finished_at": r["finished_at"],
                }
            )
        return results
