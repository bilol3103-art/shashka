"""SHASHKA ARENA — Server tarafidagi coin, XP, level, seriya, kundalik mukofot va anti-cheat."""

from __future__ import annotations

from datetime import timedelta
from typing import Any, Dict, List, Optional

from .db import (
    DAILY_QUEST_TEMPLATES,
    DAILY_REWARDS,
    Database,
    compute_level_info,
    now_iso,
    now_uz,
    today_uz_str,
)

MIN_MOVES_FOR_LOSS_REWARD = 3


def calculate_base_reward(mode: str, difficulty: Optional[str], outcome: str) -> Dict[str, int]:
    if outcome == "draw":
        return {"coins": 25, "xp": 25}
    if outcome == "loss":
        return {"coins": 15, "xp": 15}
    # outcome == "win"
    if mode == "pvp":
        return {"coins": 80, "xp": 75}
    diff = (difficulty or "medium").lower()
    if diff == "easy":
        return {"coins": 50, "xp": 40}
    if diff == "hard":
        return {"coins": 100, "xp": 90}
    return {"coins": 70, "xp": 60}


def grant_match_reward(
    db: Database,
    match_id: str,
    user_id: str,
    color: str,  # 'w' or 'b'
    outcome: str,  # 'win' | 'loss' | 'draw'
    mode: str,
    difficulty: Optional[str],
    player_moves: int,
    captures: int,
    promotions: int,
) -> Dict[str, Any]:
    """Atomically award coins, XP, streak bonus, quests, and achievements EXACTLY ONCE per match."""
    claim_col = "white_reward_claimed" if color == "w" else "black_reward_claimed"

    with db._lock:
        m_row = db.conn.execute(
            f"SELECT id, status, {claim_col} AS claimed FROM matches WHERE id = ?",
            (match_id,),
        ).fetchone()
        if not m_row or m_row["status"] != "finished":
            return {"granted": False, "reason": "match_not_finished"}
        if m_row["claimed"]:
            return {"granted": False, "reason": "already_claimed"}

        u_row = db.conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not u_row:
            return {"granted": False, "reason": "user_not_found"}

        # Mark claimed FIRST to prevent double farming
        db.conn.execute(
            f"UPDATE matches SET {claim_col} = 1 WHERE id = ?",
            (match_id,),
        )

        # Anti-cheat: instant resign/abandon does not grant free loss coins
        if outcome == "loss" and player_moves < MIN_MOVES_FOR_LOSS_REWARD:
            coins_earned = 0
            xp_earned = 0
            streak_bonus_coins = 0
            streak_bonus_xp = 0
            base = {"coins": 0, "xp": 0}
            anti_cheat_note = "O'yin juda erta tugatilgani uchun mukofot berilmadi"
        else:
            base = calculate_base_reward(mode, difficulty, outcome)
            coins_earned = base["coins"]
            xp_earned = base["xp"]
            streak_bonus_coins = 0
            streak_bonus_xp = 0
            anti_cheat_note = None

        old_level_info = compute_level_info(u_row["xp"])
        old_level = old_level_info["level"]

        wins = u_row["wins"] + (1 if outcome == "win" else 0)
        losses = u_row["losses"] + (1 if outcome == "loss" else 0)
        draws = u_row["draws"] + (1 if outcome == "draw" else 0)
        total_games = u_row["total_games"] + 1
        hard_wins = u_row["hard_wins"] + (
            1 if (outcome == "win" and mode == "robot" and (difficulty or "").lower() == "hard") else 0
        )
        pvp_wins = u_row["pvp_wins"] + (1 if (outcome == "win" and mode == "pvp") else 0)
        total_captures = u_row["total_captures"] + max(0, captures)

        if outcome == "win":
            current_streak = u_row["current_streak"] + 1
            best_streak = max(u_row["best_streak"], current_streak)
            if current_streak > 0 and current_streak % 3 == 0:
                streak_bonus_coins = 40
                streak_bonus_xp = 30
                coins_earned += streak_bonus_coins
                xp_earned += streak_bonus_xp
        else:
            current_streak = 0
            best_streak = u_row["best_streak"]

        new_coins = u_row["coins"] + coins_earned
        new_xp = u_row["xp"] + xp_earned
        new_level = compute_level_info(new_xp)["level"]

        db.conn.execute(
            """
            UPDATE users
            SET coins = ?, xp = ?, level = ?,
                total_games = ?, wins = ?, losses = ?, draws = ?,
                current_streak = ?, best_streak = ?,
                hard_wins = ?, pvp_wins = ?, total_captures = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (
                new_coins,
                new_xp,
                new_level,
                total_games,
                wins,
                losses,
                draws,
                current_streak,
                best_streak,
                hard_wins,
                pvp_wins,
                total_captures,
                now_iso(),
                user_id,
            ),
        )

        # Update daily quests
        today = today_uz_str()
        db._ensure_daily_quests_locked(user_id, today)
        if player_moves >= 1:
            for q in DAILY_QUEST_TEMPLATES:
                inc = 0
                if q["metric"] == "games" and (outcome != "loss" or player_moves >= MIN_MOVES_FOR_LOSS_REWARD):
                    inc = 1
                elif q["metric"] == "wins" and outcome == "win":
                    inc = 1
                elif q["metric"] == "captures":
                    inc = max(0, captures)
                if inc > 0:
                    db.conn.execute(
                        """
                        UPDATE daily_quests
                        SET progress = MIN(target, progress + ?)
                        WHERE user_id = ? AND quest_date = ? AND quest_id = ?
                        """,
                        (inc, user_id, today, q["id"]),
                    )

        # Check achievements
        new_achievements: List[Dict[str, Any]] = []
        checks = [
            ("first_win", wins >= 1),
            ("wins_5", wins >= 5),
            ("wins_20", wins >= 20),
            ("streak_3", best_streak >= 3),
            ("streak_5", best_streak >= 5),
            ("hard_slayer", hard_wins >= 1),
            ("pvp_win", pvp_wins >= 1),
            ("king_maker", promotions >= 2),
            ("level_5", new_level >= 5),
            ("level_10", new_level >= 10),
            ("rich_500", new_coins >= 500),
        ]
        for ach_id, cond in checks:
            if cond:
                ach = db._try_unlock_achievement_locked(user_id, ach_id)
                if ach:
                    new_achievements.append(ach)

        db.conn.commit()

        # Re-read updated level & coins after achievements
        after = db.conn.execute("SELECT coins, xp, level FROM users WHERE id = ?", (user_id,)).fetchone()
        final_level_info = compute_level_info(after["xp"])
        ach_coins = sum(a["reward_coins"] for a in new_achievements)
        ach_xp = sum(a["reward_xp"] for a in new_achievements)

        return {
            "granted": True,
            "outcome": outcome,
            "base_coins": base["coins"],
            "base_xp": base["xp"],
            "streak_bonus_coins": streak_bonus_coins,
            "streak_bonus_xp": streak_bonus_xp,
            "achievement_coins": ach_coins,
            "achievement_xp": ach_xp,
            "total_coins": coins_earned + ach_coins,
            "total_xp": xp_earned + ach_xp,
            "current_streak": current_streak,
            "leveled_up": final_level_info["level"] > old_level,
            "old_level": old_level,
            "new_level": final_level_info["level"],
            "coins_after": after["coins"],
            "level_info": final_level_info,
            "new_achievements": new_achievements,
            "anti_cheat_note": anti_cheat_note,
        }


def claim_daily_reward(db: Database, user_id: str) -> Dict[str, Any]:
    today = today_uz_str()
    yesterday = (now_uz() - timedelta(days=1)).strftime("%Y-%m-%d")

    with db._lock:
        row = db.conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        if not row:
            raise ValueError("Foydalanuvchi topilmadi")
        if row["last_daily_claim"] == today:
            raise ValueError("Bugungi kundalik mukofot allaqachon olingan")

        old_level = compute_level_info(row["xp"])["level"]
        if row["last_daily_claim"] == yesterday:
            day_num = (row["daily_streak"] % 7) + 1
        else:
            day_num = 1
        reward = DAILY_REWARDS[day_num - 1]
        new_xp = row["xp"] + reward["xp"]
        new_coins = row["coins"] + reward["coins"]
        new_level = compute_level_info(new_xp)["level"]

        db.conn.execute(
            """
            UPDATE users
            SET coins = ?, xp = ?, level = ?, daily_streak = ?, last_daily_claim = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_coins, new_xp, new_level, day_num, today, now_iso(), user_id),
        )
        new_achievements = []
        if new_coins >= 500:
            ach = db._try_unlock_achievement_locked(user_id, "rich_500")
            if ach:
                new_achievements.append(ach)
        if new_level >= 5:
            ach = db._try_unlock_achievement_locked(user_id, "level_5")
            if ach:
                new_achievements.append(ach)
        if new_level >= 10:
            ach = db._try_unlock_achievement_locked(user_id, "level_10")
            if ach:
                new_achievements.append(ach)
        db.conn.commit()

    return {
        "day": day_num,
        "coins": reward["coins"],
        "xp": reward["xp"],
        "leveled_up": new_level > old_level,
        "new_level": new_level,
        "new_achievements": new_achievements,
        "profile": db.get_full_profile(user_id),
        "rewards": db.get_rewards_state(user_id),
    }


def claim_daily_quest(db: Database, user_id: str, quest_id: str) -> Dict[str, Any]:
    today = today_uz_str()
    tpl = next((q for q in DAILY_QUEST_TEMPLATES if q["id"] == quest_id), None)
    if not tpl:
        raise ValueError("Topshiriq topilmadi")

    with db._lock:
        db._ensure_daily_quests_locked(user_id, today)
        qr = db.conn.execute(
            """
            SELECT progress, target, claimed FROM daily_quests
            WHERE user_id = ? AND quest_date = ? AND quest_id = ?
            """,
            (user_id, today, quest_id),
        ).fetchone()
        if not qr:
            raise ValueError("Topshiriq topilmadi")
        if qr["claimed"]:
            raise ValueError("Bu topshiriq mukofoti allaqachon olingan")
        if qr["progress"] < qr["target"]:
            raise ValueError("Topshiriq hali bajarilmagan")

        db.conn.execute(
            """
            UPDATE daily_quests SET claimed = 1
            WHERE user_id = ? AND quest_date = ? AND quest_id = ?
            """,
            (user_id, today, quest_id),
        )
        u_row = db.conn.execute("SELECT coins, xp FROM users WHERE id = ?", (user_id,)).fetchone()
        old_level = compute_level_info(u_row["xp"])["level"]
        new_xp = u_row["xp"] + tpl["reward_xp"]
        new_coins = u_row["coins"] + tpl["reward_coins"]
        new_level = compute_level_info(new_xp)["level"]
        db.conn.execute(
            "UPDATE users SET coins = ?, xp = ?, level = ?, updated_at = ? WHERE id = ?",
            (new_coins, new_xp, new_level, now_iso(), user_id),
        )
        db.conn.commit()

    return {
        "quest_id": quest_id,
        "coins": tpl["reward_coins"],
        "xp": tpl["reward_xp"],
        "leveled_up": new_level > old_level,
        "new_level": new_level,
        "profile": db.get_full_profile(user_id),
        "rewards": db.get_rewards_state(user_id),
    }
