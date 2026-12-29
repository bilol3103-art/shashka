// SHASHKA ARENA — GitHub Pages / statik hosting uchun to'liq localStorage backend
// (server/db.py va server/economy.py bilan bir xil ma'lumotlar tuzilmasi va qoidalar)

import {
  applyMove,
  boardHash,
  checkGameStatus,
  chooseAiMove,
  createInitialBoard,
  findMatchingLegalMove,
  formatMoveNotation,
  getLegalMoves,
  isKing,
  opponent,
} from './local_engine.js';

const STORAGE_KEY = 'shashka_arena_local_db_v1';

export const CATALOG = [
  { id: 'avatar_knight', category: 'avatar', name: 'Shox Ritsari', description: "Jasur klassik o'yinchi", price: 0, rarity: 'oddiy' },
  { id: 'avatar_crown', category: 'avatar', name: 'Oltin Toj', description: 'Arena qirolining ramzi', price: 0, rarity: 'oddiy' },
  { id: 'avatar_eagle', category: 'avatar', name: 'Qora Burgut', description: "O'tkir nigohli strateg", price: 0, rarity: 'oddiy' },
  { id: 'avatar_lotus', category: 'avatar', name: 'Zumrad Nilufar', description: "Tinch va dono o'yinchi", price: 0, rarity: 'oddiy' },
  { id: 'avatar_shield', category: 'avatar', name: "Po'lat Qalqon", description: 'Mustahkam himoya ustasi', price: 0, rarity: 'oddiy' },
  { id: 'avatar_star', category: 'avatar', name: 'Shimol Yulduzi', description: 'Yorqin debyut ishtirokchisi', price: 0, rarity: 'oddiy' },
  { id: 'avatar_panther', category: 'avatar', name: 'Qora Pantera', description: 'Tezkor va xavfli raqib', price: 120, rarity: 'nodir' },
  { id: 'avatar_phoenix', category: 'avatar', name: 'Olovli Feniks', description: "Yengilmas g'alaba ruhi", price: 180, rarity: 'epik' },
  { id: 'avatar_cyber', category: 'avatar', name: 'Kiber Strateg', description: 'Kelajak shashka ustasi', price: 150, rarity: 'nodir' },
  { id: 'avatar_samurai', category: 'avatar', name: 'Oltin Samuray', description: 'Sharqona aniqlik va jasorat', price: 220, rarity: 'epik' },
  { id: 'avatar_queen', category: 'avatar', name: 'Olmos Malika', description: 'Shohona nufuz belgisi', price: 260, rarity: 'afsonaviy' },
  { id: 'avatar_dragon', category: 'avatar', name: 'Imperator Ajdaho', description: 'Arenaning eng oliy ramzi', price: 350, rarity: 'afsonaviy' },

  { id: 'classic-wood', category: 'board', name: "Klassik yog'och", description: "Issiq yong'oq va zarang yog'ochi", price: 0, rarity: 'oddiy' },
  { id: 'classic-green', category: 'board', name: 'Yashil klassik', description: 'Musobaqa uslubidagi zumrad doska', price: 80, rarity: 'oddiy' },
  { id: 'blue-white', category: 'board', name: "Ko'k va oq", description: "Salqin sapfir va marvarid uyg'unligi", price: 90, rarity: 'nodir' },
  { id: 'black-gold', category: 'board', name: 'Qora va oltin', description: 'Hashamatli obsidian va oltin bezak', price: 120, rarity: 'epik' },
  { id: 'premium-marble', category: 'board', name: 'Premium dizayn', description: 'Qirollik marmar va oltin chiziqlar', price: 220, rarity: 'afsonaviy' },

  { id: 'classic', category: 'piece', name: 'Klassik', description: "An'anaviy silliqlangan donalar", price: 0, rarity: 'oddiy' },
  { id: 'marble', category: 'piece', name: 'Marmar', description: 'Yaltiroq oq marvarid va qora oniks', price: 140, rarity: 'nodir' },
  { id: 'royal-gold', category: 'piece', name: 'Qirollik oltini', description: 'Oltin halqali shohona donalar', price: 150, rarity: 'epik' },
  { id: 'neon-cyber', category: 'piece', name: 'Kiber neon', description: 'Zamonaviy porlab turuvchi donalar', price: 180, rarity: 'epik' },
  { id: 'crystal', category: 'piece', name: 'Kristall', description: 'Shaffof va yorqin qimmatbaho toshlar', price: 200, rarity: 'afsonaviy' },

  { id: 'none', category: 'frame', name: 'Oddiy', description: 'Toza minimal ramka', price: 0, rarity: 'oddiy' },
  { id: 'bronze', category: 'frame', name: 'Bronza', description: 'Jangchi bronza halqasi', price: 60, rarity: 'oddiy' },
  { id: 'silver', category: 'frame', name: 'Kumush', description: 'Sovuq kumush jilosi', price: 100, rarity: 'nodir' },
  { id: 'gold', category: 'frame', name: 'Oltin', description: 'Chempionlar oltin ramkasi', price: 160, rarity: 'epik' },
  { id: 'diamond', category: 'frame', name: 'Olmos', description: 'Yaltiroq moviy olmos nurlari', price: 240, rarity: 'afsonaviy' },
  { id: 'inferno', category: 'frame', name: 'Alanga', description: 'Olovli harakatlanuvchi ramka', price: 280, rarity: 'afsonaviy' },

  { id: 'obsidian', category: 'background', name: 'Tungi arena', description: "Chuqur qora va to'q ko'k muhit", price: 0, rarity: 'oddiy' },
  { id: 'royal-navy', category: 'background', name: "Qirollik ko'k", description: 'Nafis sapfir gradient fon', price: 90, rarity: 'nodir' },
  { id: 'emerald-hall', category: 'background', name: 'Zumrad zal', description: 'Tinch va hashamatli yashil zal', price: 110, rarity: 'nodir' },
  { id: 'crimson-gold', category: 'background', name: 'Oltin saroy', description: 'Issiq oltin-qahrabo arena foni', price: 150, rarity: 'epik' },

  { id: 'classic-spark', category: 'effect', name: 'Oddiy nur', description: 'Yengil va yoqimli uchqunlar', price: 0, rarity: 'oddiy' },
  { id: 'gold-dust', category: 'effect', name: 'Oltin zarralar', description: "Urib olganda oltin yog'dusi", price: 130, rarity: 'nodir' },
  { id: 'lightning', category: 'effect', name: 'Chaqmoq', description: "Tezkor ko'k elektr uchqunlari", price: 170, rarity: 'epik' },
  { id: 'fire-burst', category: 'effect', name: "Olov to'lqini", description: 'Kuchli olovli portlash effekti', price: 200, rarity: 'afsonaviy' },
];

const FREE_IDS = CATALOG.filter((i) => i.price === 0).map((i) => i.id);
const CATALOG_MAP = Object.fromEntries(CATALOG.map((i) => [i.id, i]));

const ACHIEVEMENTS = [
  { id: 'first_win', name: "Ilk g'alaba", description: "Birinchi marta o'yinda g'alaba qozoning", icon: 'trophy', reward_coins: 40, reward_xp: 30 },
  { id: 'wins_5', name: "O'sish yo'lida", description: "5 ta g'alaba qozoning", icon: 'medal', reward_coins: 75, reward_xp: 50 },
  { id: 'wins_20', name: 'Shashka ustasi', description: "20 ta g'alaba qozoning", icon: 'crown', reward_coins: 180, reward_xp: 120 },
  { id: 'streak_3', name: 'Uchlik seriya', description: "Ketma-ket 3 ta g'alaba qozoning", icon: 'flame', reward_coins: 60, reward_xp: 45 },
  { id: 'streak_5', name: 'Yengilmas kuch', description: "Ketma-ket 5 ta g'alaba qozoning", icon: 'zap', reward_coins: 120, reward_xp: 90 },
  { id: 'hard_slayer', name: 'Aql jangchisi', description: "Qiyin robotni mag'lub eting", icon: 'shield', reward_coins: 100, reward_xp: 80 },
  { id: 'pvp_win', name: 'Arena raqibi', description: "Do'stga qarshi o'yinda yuting", icon: 'swords', reward_coins: 80, reward_xp: 60 },
  { id: 'collector_5', name: 'Kolleksioner', description: "Do'kondan 3 ta buyum sotib oling", icon: 'gem', reward_coins: 90, reward_xp: 55 },
  { id: 'level_5', name: '5-level qahramoni', description: '5-levelga yetib boring', icon: 'star', reward_coins: 100, reward_xp: 60 },
  { id: 'level_10', name: 'Arena afsonasi', description: '10-levelga yetib boring', icon: 'crown', reward_coins: 250, reward_xp: 150 },
  { id: 'king_maker', name: 'Shoh yasovchi', description: "Bir o'yinda kamida 2 ta dona shohga aylansin", icon: 'crown', reward_coins: 55, reward_xp: 40 },
  { id: 'rich_500', name: 'Oltin xazina', description: "Hisobda 500+ coin jamg'aring", icon: 'coins', reward_coins: 50, reward_xp: 40 },
];

const DAILY_REWARDS = [
  { day: 1, coins: 30, xp: 15 },
  { day: 2, coins: 45, xp: 20 },
  { day: 3, coins: 60, xp: 30 },
  { day: 4, coins: 80, xp: 40 },
  { day: 5, coins: 100, xp: 50 },
  { day: 6, coins: 130, xp: 65 },
  { day: 7, coins: 200, xp: 100 },
];

const QUEST_TEMPLATES = [
  { id: 'play_2', title: "2 ta o'yin o'ynang", description: "Har qanday rejimda 2 ta to'liq o'yinni yakunlang", metric: 'games', target: 2, reward_coins: 35, reward_xp: 25 },
  { id: 'win_1', title: "1 ta g'alaba qozoning", description: "Robot yoki do'stga qarshi yuting", metric: 'wins', target: 1, reward_coins: 45, reward_xp: 35 },
  { id: 'capture_6', title: '6 ta dona urib oling', description: "O'yinlar davomida jami 6 ta raqib donasini oling", metric: 'captures', target: 6, reward_coins: 40, reward_xp: 30 },
];

const SEED_PLAYERS = [
  { id: 'seed_amir', name: 'Amirbek', avatar: 'avatar_dragon', frame: 'inferno', coins: 2450, xp: 1680, wins: 48, losses: 9, draws: 5, best_streak: 11 },
  { id: 'seed_malika', name: 'Malika', avatar: 'avatar_queen', frame: 'diamond', coins: 1980, xp: 1420, wins: 41, losses: 11, draws: 4, best_streak: 8 },
  { id: 'seed_sardor', name: 'Sardorbek', avatar: 'avatar_samurai', frame: 'gold', coins: 1560, xp: 1140, wins: 34, losses: 12, draws: 3, best_streak: 7 },
  { id: 'seed_jasur', name: 'Jasur', avatar: 'avatar_phoenix', frame: 'gold', coins: 1210, xp: 880, wins: 27, losses: 14, draws: 2, best_streak: 6 },
  { id: 'seed_zilola', name: 'Zilola', avatar: 'avatar_cyber', frame: 'silver', coins: 980, xp: 690, wins: 22, losses: 13, draws: 4, best_streak: 5 },
  { id: 'seed_bekzod', name: 'Bekzod', avatar: 'avatar_panther', frame: 'silver', coins: 740, xp: 510, wins: 17, losses: 11, draws: 2, best_streak: 4 },
  { id: 'seed_sevara', name: 'Sevara', avatar: 'avatar_lotus', frame: 'bronze', coins: 520, xp: 340, wins: 12, losses: 9, draws: 2, best_streak: 3 },
  { id: 'seed_ulugbek', name: "Ulug'bek", avatar: 'avatar_eagle', frame: 'bronze', coins: 360, xp: 210, wins: 8, losses: 7, draws: 1, best_streak: 2 },
];

function uzDate(offsetDays = 0) {
  const d = new Date(Date.now() + offsetDays * 86400000);
  // UTC+5 (O'zbekiston)
  const uz = new Date(d.getTime() + 5 * 3600000);
  return uz.toISOString().slice(0, 10);
}

function xpForNext(level) { return 100 + Math.max(0, level - 1) * 55; }

function computeLevelInfo(totalXp) {
  let left = Math.max(0, Math.floor(totalXp || 0));
  let level = 1;
  while (left >= xpForNext(level)) {
    left -= xpForNext(level);
    level++;
  }
  const needed = xpForNext(level);
  return {
    level,
    total_xp: Math.max(0, Math.floor(totalXp || 0)),
    current_xp: left,
    needed_xp: needed,
    progress_pct: Math.round((left / needed) * 1000) / 10,
  };
}

function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { user: null, matches: [], activeMatch: null, quests: {} };
}

function saveStore(store) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch { /* ignore */ }
}

function ensureQuests(store, dateStr) {
  if (!store.quests[dateStr]) {
    store.quests[dateStr] = {};
    for (const q of QUEST_TEMPLATES) {
      store.quests[dateStr][q.id] = { progress: 0, target: q.target, claimed: false };
    }
  }
}

function buildProfile(store) {
  const u = store.user;
  if (!u) return null;
  const lvl = computeLevelInfo(u.xp);
  const owned = new Set([...(u.inventory || []), ...FREE_IDS]);
  const unlocked = u.unlocked_achievements || {};
  const total = u.total_games || 0;
  return {
    ...u,
    level: lvl.level,
    level_info: lvl,
    win_rate: total ? Math.round((u.wins / total) * 1000) / 10 : 0,
    inventory: Array.from(owned),
    achievements: ACHIEVEMENTS.map((a) => ({ ...a, unlocked: Boolean(unlocked[a.id]), unlocked_at: unlocked[a.id] || null })),
  };
}

function tryUnlock(store, id) {
  const u = store.user;
  if (!u) return null;
  u.unlocked_achievements = u.unlocked_achievements || {};
  if (u.unlocked_achievements[id]) return null;
  const ach = ACHIEVEMENTS.find((a) => a.id === id);
  if (!ach) return null;
  u.unlocked_achievements[id] = new Date().toISOString();
  u.coins += ach.reward_coins;
  u.xp += ach.reward_xp;
  u.level = computeLevelInfo(u.xp).level;
  return ach;
}

function buildRewardsState(store) {
  const today = uzDate(0);
  const yesterday = uzDate(-1);
  ensureQuests(store, today);
  const u = store.user;
  const last = u.last_daily_claim;
  const canClaim = last !== today;
  const curStreak = u.daily_streak || 0;
  let nextDay = 1;
  if (last === today) nextDay = Math.max(1, curStreak);
  else if (last === yesterday) nextDay = (curStreak % 7) + 1;

  return {
    today,
    daily_streak: curStreak,
    last_daily_claim: last,
    can_claim_daily: canClaim,
    next_reward_day: nextDay,
    days: DAILY_REWARDS.map((d) => ({
      ...d,
      claimed: (last === today && d.day <= nextDay) || (last === yesterday && d.day < nextDay),
      is_today: canClaim && d.day === nextDay,
    })),
    quests: QUEST_TEMPLATES.map((qt) => {
      const qs = store.quests[today][qt.id] || { progress: 0, target: qt.target, claimed: false };
      return {
        ...qt,
        progress: Math.min(qs.progress, qt.target),
        completed: qs.progress >= qt.target,
        claimed: Boolean(qs.claimed),
      };
    }),
  };
}

function awardMatch(store, match, outcome, playerMoves, captures, promotions) {
  if (match.reward_claimed) return { granted: false, reason: 'already_claimed' };
  match.reward_claimed = true;
  const u = store.user;
  const oldLvl = computeLevelInfo(u.xp).level;

  let baseCoins = 0, baseXp = 0, streakBonusCoins = 0, streakBonusXp = 0, antiCheatNote = null;
  if (outcome === 'loss' && playerMoves < 3) {
    antiCheatNote = "O'yin juda erta tugatilgani uchun mukofot berilmadi";
  } else if (outcome === 'draw') {
    baseCoins = 25; baseXp = 25;
  } else if (outcome === 'loss') {
    baseCoins = 15; baseXp = 15;
  } else {
    if (match.difficulty === 'easy') { baseCoins = 50; baseXp = 40; }
    else if (match.difficulty === 'hard') { baseCoins = 100; baseXp = 90; }
    else { baseCoins = 70; baseXp = 60; }
  }

  let coinsEarned = baseCoins, xpEarned = baseXp;
  u.total_games = (u.total_games || 0) + 1;
  if (outcome === 'win') {
    u.wins = (u.wins || 0) + 1;
    if (match.difficulty === 'hard') u.hard_wins = (u.hard_wins || 0) + 1;
    u.current_streak = (u.current_streak || 0) + 1;
    u.best_streak = Math.max(u.best_streak || 0, u.current_streak);
    if (u.current_streak % 3 === 0) {
      streakBonusCoins = 40;
      streakBonusXp = 30;
      coinsEarned += 40;
      xpEarned += 30;
    }
  } else if (outcome === 'loss') {
    u.losses = (u.losses || 0) + 1;
    u.current_streak = 0;
  } else {
    u.draws = (u.draws || 0) + 1;
    u.current_streak = 0;
  }

  u.coins += coinsEarned;
  u.xp += xpEarned;
  u.level = computeLevelInfo(u.xp).level;

  const today = uzDate(0);
  ensureQuests(store, today);
  if (playerMoves >= 1) {
    if (outcome !== 'loss' || playerMoves >= 3) {
      store.quests[today].play_2.progress = Math.min(2, store.quests[today].play_2.progress + 1);
    }
    if (outcome === 'win') {
      store.quests[today].win_1.progress = Math.min(1, store.quests[today].win_1.progress + 1);
    }
    if (captures > 0) {
      store.quests[today].capture_6.progress = Math.min(6, store.quests[today].capture_6.progress + captures);
    }
  }

  const newAchievements = [];
  const checks = [
    ['first_win', u.wins >= 1],
    ['wins_5', u.wins >= 5],
    ['wins_20', u.wins >= 20],
    ['streak_3', u.best_streak >= 3],
    ['streak_5', u.best_streak >= 5],
    ['hard_slayer', (u.hard_wins || 0) >= 1],
    ['king_maker', promotions >= 2],
    ['level_5', u.level >= 5],
    ['level_10', u.level >= 10],
    ['rich_500', u.coins >= 500],
  ];
  for (const [id, ok] of checks) {
    if (ok) {
      const a = tryUnlock(store, id);
      if (a) newAchievements.push(a);
    }
  }
  const achCoins = newAchievements.reduce((s, a) => s + a.reward_coins, 0);
  const achXp = newAchievements.reduce((s, a) => s + a.reward_xp, 0);
  const finalLvl = computeLevelInfo(u.xp);

  // Record history
  store.matches = [
    {
      id: match.id,
      mode: match.mode || 'robot',
      difficulty: match.difficulty,
      opponent_name: match.difficulty === 'easy' ? 'Robot (Oson)' : match.difficulty === 'hard' ? 'Robot (Qiyin)' : "Robot (O'rtacha)",
      outcome,
      reason: match.reason,
      move_count: match.moves.length,
      finished_at: new Date().toISOString(),
    },
    ...(store.matches || []),
  ].slice(0, 30);

  return {
    granted: true,
    outcome,
    base_coins: baseCoins,
    base_xp: baseXp,
    streak_bonus_coins: streakBonusCoins,
    streak_bonus_xp: streakBonusXp,
    achievement_coins: achCoins,
    achievement_xp: achXp,
    total_coins: coinsEarned + achCoins,
    total_xp: xpEarned + achXp,
    leveled_up: finalLvl.level > oldLvl,
    old_level: oldLvl,
    new_level: finalLvl.level,
    new_achievements: newAchievements,
    anti_cheat_note: antiCheatNote,
  };
}

function serializeMatch(m) {
  if (!m) return null;
  const legal = m.status === 'playing' ? getLegalMoves(m.board, m.turn) : [];
  return {
    ...m,
    legal_moves: m.turn === m.player_color ? legal : [],
    must_capture: legal.length > 0 && legal[0].captures.length > 0,
  };
}

export const localApi = {
  catalog: async () => ({ items: CATALOG, achievements: ACHIEVEMENTS, daily_rewards: DAILY_REWARDS }),

  login: async (name, avatar) => {
    const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 22);
    if (clean.length < 2) throw new Error("Ism kamida 2 ta belgidan iborat bo'lishi kerak");
    const store = loadStore();
    const validAv = CATALOG_MAP[avatar] && CATALOG_MAP[avatar].category === 'avatar' && CATALOG_MAP[avatar].price === 0
      ? avatar
      : 'avatar_knight';
    if (!store.user) {
      store.user = {
        id: 'local_' + Math.random().toString(36).slice(2, 12),
        name: clean,
        avatar: validAv,
        frame: 'none',
        background: 'obsidian',
        board_finish: 'classic-wood',
        piece_style: 'classic',
        effect_style: 'classic-spark',
        coins: 100,
        xp: 0,
        level: 1,
        total_games: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        current_streak: 0,
        best_streak: 0,
        daily_streak: 0,
        last_daily_claim: null,
        hard_wins: 0,
        pvp_wins: 0,
        settings: { sound: true, music: false, theme: 'light', animations: true, language: 'uz' },
        inventory: [...FREE_IDS],
        unlocked_achievements: {},
        created_at: new Date().toISOString(),
      };
    } else {
      store.user.name = clean;
      store.user.avatar = validAv;
    }
    ensureQuests(store, uzDate(0));
    saveStore(store);
    return { token: 'local-mode-token', profile: buildProfile(store) };
  },

  profile: async () => {
    const store = loadStore();
    if (!store.user) {
      const err = new Error('Avtorizatsiya talab qilinadi');
      err.status = 401;
      throw err;
    }
    return { profile: buildProfile(store) };
  },

  updateProfile: async (payload) => {
    const store = loadStore();
    if (!store.user) throw new Error('Foydalanuvchi topilmadi');
    if (payload.name !== undefined) {
      const clean = String(payload.name || '').trim().replace(/\s+/g, ' ').slice(0, 22);
      if (clean.length < 2) throw new Error("Ism kamida 2 ta belgidan iborat bo'lishi kerak");
      store.user.name = clean;
    }
    if (payload.settings && typeof payload.settings === 'object') {
      store.user.settings = { ...store.user.settings, ...payload.settings, language: 'uz' };
    }
    saveStore(store);
    return { profile: buildProfile(store) };
  },

  buyItem: async (item_id) => {
    const item = CATALOG_MAP[item_id];
    if (!item) throw new Error('Bunday buyum topilmadi');
    const store = loadStore();
    const u = store.user;
    if (!u) throw new Error('Foydalanuvchi topilmadi');
    u.inventory = u.inventory || [...FREE_IDS];
    if (u.inventory.includes(item_id) || item.price === 0) throw new Error('Bu buyum allaqachon sizda bor');
    if (u.coins < item.price) throw new Error('Coin yetarli emas');
    u.coins -= item.price;
    u.inventory.push(item_id);
    const paidCount = u.inventory.filter((id) => !FREE_IDS.includes(id)).length;
    const newAchievements = [];
    if (paidCount >= 3) {
      const a = tryUnlock(store, 'collector_5');
      if (a) newAchievements.push(a);
    }
    saveStore(store);
    return { profile: buildProfile(store), item, new_achievements: newAchievements };
  },

  equipItem: async (item_id) => {
    const item = CATALOG_MAP[item_id];
    if (!item) throw new Error('Bunday buyum topilmadi');
    const store = loadStore();
    const u = store.user;
    if (!u) throw new Error('Foydalanuvchi topilmadi');
    if (item.price > 0 && !(u.inventory || []).includes(item_id)) {
      throw new Error("Avval bu buyumni do'kondan sotib oling");
    }
    const map = { avatar: 'avatar', board: 'board_finish', piece: 'piece_style', frame: 'frame', background: 'background', effect: 'effect_style' };
    u[map[item.category]] = item_id;
    saveStore(store);
    return { profile: buildProfile(store) };
  },

  leaderboard: async (sort = 'level') => {
    const store = loadStore();
    const list = SEED_PLAYERS.map((s) => {
      const total = s.wins + s.losses + s.draws;
      return {
        ...s,
        level: computeLevelInfo(s.xp).level,
        total_games: total,
        win_rate: total ? Math.round((s.wins / total) * 1000) / 10 : 0,
        is_me: false,
      };
    });
    if (store.user) {
      const p = buildProfile(store);
      list.push({
        id: p.id, name: p.name, avatar: p.avatar, frame: p.frame, coins: p.coins, xp: p.xp,
        level: p.level, wins: p.wins, losses: p.losses, draws: p.draws, total_games: p.total_games,
        win_rate: p.win_rate, best_streak: p.best_streak, is_me: true,
      });
    }
    list.sort((a, b) => {
      if (sort === 'wins') return (b.wins - a.wins) || (b.level - a.level);
      if (sort === 'coins') return (b.coins - a.coins) || (b.level - a.level);
      return (b.level - a.level) || (b.xp - a.xp) || (b.wins - a.wins);
    });
    const entries = list.map((e, i) => ({ ...e, rank: i + 1 }));
    return { sort, entries, me: entries.find((e) => e.is_me) || null };
  },

  rewards: async () => {
    const store = loadStore();
    const r = buildRewardsState(store);
    saveStore(store);
    return r;
  },

  claimDaily: async () => {
    const store = loadStore();
    const u = store.user;
    const today = uzDate(0);
    const yesterday = uzDate(-1);
    if (u.last_daily_claim === today) throw new Error('Bugungi kundalik mukofot allaqachon olingan');
    const oldLvl = computeLevelInfo(u.xp).level;
    const dayNum = u.last_daily_claim === yesterday ? ((u.daily_streak || 0) % 7) + 1 : 1;
    const rw = DAILY_REWARDS[dayNum - 1];
    u.coins += rw.coins;
    u.xp += rw.xp;
    u.level = computeLevelInfo(u.xp).level;
    u.daily_streak = dayNum;
    u.last_daily_claim = today;
    const newAchievements = [];
    if (u.coins >= 500) { const a = tryUnlock(store, 'rich_500'); if (a) newAchievements.push(a); }
    if (u.level >= 5) { const a = tryUnlock(store, 'level_5'); if (a) newAchievements.push(a); }
    if (u.level >= 10) { const a = tryUnlock(store, 'level_10'); if (a) newAchievements.push(a); }
    saveStore(store);
    return { day: dayNum, coins: rw.coins, xp: rw.xp, leveled_up: u.level > oldLvl, new_level: u.level, new_achievements: newAchievements, profile: buildProfile(store), rewards: buildRewardsState(store) };
  },

  claimQuest: async (quest_id) => {
    const store = loadStore();
    const today = uzDate(0);
    ensureQuests(store, today);
    const tpl = QUEST_TEMPLATES.find((q) => q.id === quest_id);
    if (!tpl) throw new Error('Topshiriq topilmadi');
    const qs = store.quests[today][quest_id];
    if (qs.claimed) throw new Error('Bu topshiriq mukofoti allaqachon olingan');
    if (qs.progress < qs.target) throw new Error('Topshiriq hali bajarilmagan');
    qs.claimed = true;
    const u = store.user;
    const oldLvl = computeLevelInfo(u.xp).level;
    u.coins += tpl.reward_coins;
    u.xp += tpl.reward_xp;
    u.level = computeLevelInfo(u.xp).level;
    saveStore(store);
    return { quest_id, coins: tpl.reward_coins, xp: tpl.reward_xp, leveled_up: u.level > oldLvl, new_level: u.level, profile: buildProfile(store), rewards: buildRewardsState(store) };
  },

  matchHistory: async () => ({ matches: loadStore().matches || [] }),
  activeMatch: async () => ({ match: serializeMatch(loadStore().activeMatch) }),

  startMatch: async (difficulty = 'medium', player_color = 'w') => {
    const store = loadStore();
    let board = createInitialBoard();
    let turn = 'w';
    const posCounts = { [boardHash(board, turn)]: 1 };
    const moves = [];
    if (player_color === 'b') {
      const aiMv = chooseAiMove(board, 'w', difficulty);
      if (aiMv) {
        const res = applyMove(board, aiMv);
        board = res.board;
        moves.push({ color: 'w', notation: formatMoveNotation(aiMv), ...aiMv, promoted: res.promoted });
        turn = 'b';
        posCounts[boardHash(board, turn)] = 1;
      }
    }
    const match = {
      id: 'lm_' + Math.random().toString(36).slice(2, 12),
      mode: 'robot',
      difficulty,
      player_color,
      board,
      turn,
      half_move_clock: 0,
      position_counts: posCounts,
      moves,
      status: 'playing',
      winner: null,
      reason: null,
      player_captures: 0,
      player_promotions: 0,
      reward_claimed: false,
    };
    store.activeMatch = match;
    saveStore(store);
    return { match: serializeMatch(match) };
  },

  sendMove: async (matchId, candidate) => {
    const store = loadStore();
    const m = store.activeMatch;
    if (!m || m.id !== matchId || m.status !== 'playing') throw new Error("O'yin faol emas");
    if (m.turn !== m.player_color) throw new Error('Hozir sizning navbatingiz emas');

    const canonical = findMatchingLegalMove(m.board, m.player_color, candidate);
    if (!canonical) throw new Error('Bu yurish shashka qoidalariga zid');

    const movingP = m.board[canonical.from[0]][canonical.from[1]];
    let applied = applyMove(m.board, canonical);
    m.board = applied.board;
    m.half_move_clock = (canonical.captures.length || (movingP && !isKing(movingP))) ? 0 : m.half_move_clock + 1;
    m.player_captures += canonical.captures.length;
    if (applied.promoted) m.player_promotions += 1;
    const playerMoveRec = { color: m.player_color, notation: formatMoveNotation(canonical), ...canonical, promoted: applied.promoted };
    m.moves.push(playerMoveRec);
    m.turn = opponent(m.player_color);
    const h1 = boardHash(m.board, m.turn);
    m.position_counts[h1] = (m.position_counts[h1] || 0) + 1;

    let st = checkGameStatus(m.board, m.turn, m.half_move_clock, m.position_counts);
    let aiMoveRec = null;

    if (st.status === 'playing') {
      const aiMv = chooseAiMove(m.board, m.turn, m.difficulty);
      if (aiMv) {
        const aiP = m.board[aiMv.from[0]][aiMv.from[1]];
        const aiApp = applyMove(m.board, aiMv);
        m.board = aiApp.board;
        m.half_move_clock = (aiMv.captures.length || (aiP && !isKing(aiP))) ? 0 : m.half_move_clock + 1;
        aiMoveRec = { color: m.turn, notation: formatMoveNotation(aiMv), ...aiMv, promoted: aiApp.promoted };
        m.moves.push(aiMoveRec);
        m.turn = opponent(m.turn);
        const h2 = boardHash(m.board, m.turn);
        m.position_counts[h2] = (m.position_counts[h2] || 0) + 1;
        st = checkGameStatus(m.board, m.turn, m.half_move_clock, m.position_counts);
      }
    }

    let reward = null;
    if (st.status === 'finished') {
      m.status = 'finished';
      m.winner = st.winner;
      m.reason = st.reason;
      const outcome = st.winner === 'draw' ? 'draw' : st.winner === m.player_color ? 'win' : 'loss';
      const pMoves = m.moves.filter((mv) => mv.color === m.player_color).length;
      reward = awardMatch(store, m, outcome, pMoves, m.player_captures, m.player_promotions);
      store.activeMatch = null;
    }
    saveStore(store);
    return {
      match: serializeMatch(m),
      player_move: playerMoveRec,
      ai_move: aiMoveRec,
      reward,
      profile: reward ? buildProfile(store) : null,
    };
  },

  finishMatch: async (matchId, action) => {
    const store = loadStore();
    const m = store.activeMatch;
    if (!m || m.id !== matchId) return { match: null, reward: null, profile: buildProfile(store) };
    if (action === 'abandon') {
      store.activeMatch = null;
      saveStore(store);
      return { match: null, reward: null, profile: buildProfile(store) };
    }
    m.status = 'finished';
    m.winner = opponent(m.player_color);
    m.reason = 'resign';
    const pMoves = m.moves.filter((mv) => mv.color === m.player_color).length;
    const reward = awardMatch(store, m, 'loss', pMoves, m.player_captures, m.player_promotions);
    store.activeMatch = null;
    saveStore(store);
    return { match: serializeMatch(m), reward, profile: buildProfile(store) };
  },
};
