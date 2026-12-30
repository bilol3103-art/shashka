// SHASHKA ARENA — Barcha sahifalar va modallar (100% O'zbek tilida)

import {
  bgPreviewStyle,
  boardSwatchColors,
  diffLabel,
  effectColor,
  escapeHtml,
  formatNum,
  icon,
  rarityLabel,
  reasonLabel,
  renderAvatar,
} from './assets.js';
import { countBoardPieces } from './board.js';

export function renderTopbar(state) {
  const p = state.profile;
  if (!p) return '';
  const hasDaily = state.rewards?.can_claim_daily;
  const hasQuest = state.rewards?.quests?.some((q) => q.completed && !q.claimed);
  const rewardDot = hasDaily || hasQuest;
  const cur = state.view;

  const navItems = [
    ['home', 'Asosiy', 'home'],
    ['robot', 'Robot', 'bot'],
    ['pvp', "Do'st", 'swords'],
    ['leaderboard', 'Reyting', 'trophy'],
    ['shop', "Do'kon", 'shop'],
    ['rewards', 'Mukofot', 'gift', rewardDot],
  ];

  return `
    <header class="topbar">
      <div class="topbar-brand" data-nav="home">
        <div class="brand-logo gold-text">${icon('crown')}</div>
        <div>
          <div class="brand-title brand-font gold-text">SHASHKA ARENA</div>
          <div class="brand-sub">Qirollik shashka klubi</div>
        </div>
      </div>

      <nav class="topbar-nav">
        ${navItems
          .map(
            ([id, label, ic, dot]) => `
            <button class="nav-pill ${cur === id ? 'active' : ''}" data-nav="${id}">
              ${icon(ic)} <span>${label}</span>
              ${dot ? '<span class="nav-dot"></span>' : ''}
            </button>`
          )
          .join('')}
      </nav>

      <div class="topbar-stats">
        <div class="stat-pill coin" title="Coinlar">
          ${icon('coin')} <span id="topbar-coins">${formatNum(p.coins)}</span>
        </div>
        <div class="stat-pill level-pill" title="Level">
          ${icon('star')} <span>LVL ${p.level}</span>
        </div>
        <button class="icon-btn" data-nav="settings" title="Sozlamalar">${icon('settings')}</button>
        <div class="profile-chip" data-nav="profile" title="Profilim">
          ${renderAvatar(p.avatar, p.frame, 'sm')}
          <div>
            <div class="profile-chip-name">${escapeHtml(p.name)}</div>
            <div class="profile-chip-lvl">Level ${p.level}</div>
          </div>
        </div>
      </div>
    </header>
  `;
}

export function renderBottomNav(state) {
  if (!state.profile) return '';
  const hasDaily = state.rewards?.can_claim_daily;
  const hasQuest = state.rewards?.quests?.some((q) => q.completed && !q.claimed);
  const cur = state.view;
  const items = [
    ['home', 'Asosiy', 'home'],
    ['robot', 'Robot', 'bot'],
    ['pvp', 'PvP', 'swords'],
    ['shop', "Do'kon", 'shop'],
    ['rewards', 'Bonus', 'gift', hasDaily || hasQuest],
    ['profile', 'Profil', 'user'],
  ];
  return `
    <nav class="bottom-nav">
      ${items
        .map(
          ([id, label, ic, dot]) => `
          <button class="bnav-btn ${cur === id ? 'active' : ''}" data-nav="${id}">
            ${icon(ic)}<span>${label}</span>
            ${dot ? '<span class="nav-dot" style="top:3px;right:18%"></span>' : ''}
          </button>`
        )
        .join('')}
    </nav>
  `;
}

export function renderLogin(state) {
  const freeAvatars = (state.catalog || []).filter((i) => i.category === 'avatar' && i.price === 0);
  const selAvatar = state.loginAvatar || 'avatar_knight';
  const inviteCode = state.pendingRoomCode;

  return `
    <div class="login-page view-enter">
      <div class="login-grid">
        <div class="glass-card login-hero">
          <div>
            <div class="chip chip-gold">${icon('crown')} 100% O'zbek tilidagi platforma</div>
            <h1 class="brand-font gold-text">SHASHKA ARENA</h1>
            <p>Do'stlar bilan real vaqtda bellashing yoki 3 xil qiyinlikdagi aqlli robotga qarshi mahoratingizni sinang. Coin to'plang, level ko'taring va eng zo'r dizaynlarni oching!</p>
            <div class="hero-features">
              <div class="hero-feat">${icon('swords')} Real-time onlayn PvP</div>
              <div class="hero-feat">${icon('bot')} Aqlli Robot (3 daraja)</div>
              <div class="hero-feat">${icon('trophy')} Reyting va yutuqlar</div>
              <div class="hero-feat">${icon('gift')} 7 kunlik bonuslar</div>
            </div>
          </div>
          <div style="margin-top:24px;display:flex;gap:10px;flex-wrap:wrap;">
            <span class="chip chip-emerald">8×8 Rus shashkasi</span>
            <span class="chip chip-blue">Majburiy urish va Shoh</span>
          </div>
        </div>

        <form class="glass-card login-card" id="login-form">
          <div>
            <h2>Arenaga xush kelibsiz!</h2>
            <p class="sub">Ismingizni kiriting va profilingiz uchun avatar tanlang</p>
          </div>

          ${
            inviteCode
              ? `<div class="invite-banner">${icon('swords')} Sizni <b>${escapeHtml(inviteCode)}</b> kodli o'yin xonasiga taklif qilishdi! Kirish bilan darhol qo'shilasiz.</div>`
              : ''
          }

          <div>
            <label style="display:block;font-size:.82rem;font-weight:700;color:var(--text-muted);margin-bottom:7px">O'yinchi ismi</label>
            <input
              type="text"
              class="input"
              id="login-name"
              placeholder="Masalan: Sardorbek"
              maxlength="22"
              minlength="2"
              required
              value="${escapeHtml(state.loginName || '')}"
              autocomplete="nickname"
            />
          </div>

          <div>
            <label style="display:block;font-size:.82rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">Avatar tanlang</label>
            <div class="avatar-picker">
              ${freeAvatars
                .map(
                  (av) => `
                  <button type="button" class="avatar-option ${selAvatar === av.id ? 'selected' : ''}" data-pick-avatar="${av.id}">
                    ${renderAvatar(av.id, 'gold', 'md')}
                    <span>${escapeHtml(av.name)}</span>
                  </button>`
                )
                .join('')}
            </div>
          </div>

          <button type="submit" class="btn btn-gold btn-lg btn-block" id="login-submit">
            ${icon('play')} O'yinga kirish
          </button>
          <p style="margin:0;text-align:center;font-size:.78rem;color:var(--text-dim)">
            Ro'yxatdan o'tishda <b>+100 Coin</b> boshlang'ich sovg'a beriladi
          </p>
        </form>
      </div>
    </div>
  `;
}

export function renderHome(state) {
  const p = state.profile;
  const lvl = p.level_info || { current_xp: 0, needed_xp: 100, progress_pct: 0 };
  const hasDaily = state.rewards?.can_claim_daily;
  const hasQuest = state.rewards?.quests?.some((q) => q.completed && !q.claimed);
  const badgeCount = (hasDaily ? 1 : 0) + (state.rewards?.quests?.filter((q) => q.completed && !q.claimed).length || 0);

  return `
    <div class="view-enter">
      ${
        state.activeRobotMatch
          ? `<div class="glass-card resume-strip">
               <div>
                 <b style="color:#34d399">Tugallanmagan o'yin mavjud!</b>
                 <div style="font-size:.82rem;color:var(--text-muted)">Robot (${diffLabel(state.activeRobotMatch.difficulty)}) — ${state.activeRobotMatch.moves.length} ta yurish bajarilgan</div>
               </div>
               <div style="display:flex;gap:8px;flex-wrap:wrap">
                 <button class="btn btn-emerald btn-sm" data-action="resume-saved-match">${icon('play')} Davom ettirish</button>
                 <button class="btn btn-ghost btn-sm" data-action="discard-saved-match">Bekor qilish</button>
               </div>
             </div>`
          : ''
      }

      <div class="home-hero">
        <div class="glass-card welcome-banner">
          <div>
            <span class="chip chip-gold">${icon('flame')} Seriya: ${p.current_streak} ta g'alaba</span>
            <h1>Salom, <span class="gold-text">${escapeHtml(p.name)}</span>!</h1>
            <p>Bugun qanday g'alabaga tayyorsiz? Aqlli robotni sinang yoki taklif havolasi orqali do'stingizni onlayn bellashuvga chorlang.</p>
          </div>
          <div class="hero-cta-row">
            <button class="btn btn-gold btn-lg" data-action="quick-play">${icon('play')} O'yinni boshlash</button>
            <button class="btn btn-primary btn-lg" data-nav="pvp">${icon('swords')} Do'st bilan o'ynash</button>
          </div>
        </div>

        <div class="glass-card profile-summary-card">
          <div class="ps-head">
            ${renderAvatar(p.avatar, p.frame, 'lg')}
            <div style="min-width:0;flex:1">
              <div class="ps-name">${escapeHtml(p.name)}</div>
              <div class="ps-meta">Level ${p.level} • ${formatNum(p.coins)} Coin</div>
              <div class="xp-bar-wrap" style="margin-top:8px">
                <div class="xp-bar-label">
                  <span>XP taraqqiyoti</span>
                  <span>${lvl.current_xp} / ${lvl.needed_xp}</span>
                </div>
                <div class="xp-bar"><div class="xp-bar-fill" style="width:${lvl.progress_pct}%"></div></div>
              </div>
            </div>
          </div>
          <div class="mini-stats-row">
            <div class="mini-stat"><b>${p.wins}</b><span>G'alaba</span></div>
            <div class="mini-stat"><b>${p.win_rate}%</b><span>Natija</span></div>
            <div class="mini-stat"><b>${p.best_streak}</b><span>Eng uzun seriya</span></div>
          </div>
        </div>
      </div>

      <div class="menu-grid">
        <button class="menu-card highlight" data-action="quick-play">
          <div class="menu-icon">${icon('play')}</div>
          <h3>O'yinni boshlash</h3>
          <p>Tezkor o'yin — darhol doskaga tushib g'alaba qozoning</p>
        </button>

        <button class="menu-card" data-nav="robot">
          <div class="menu-icon blue">${icon('bot')}</div>
          <h3>Robot bilan o'ynash</h3>
          <p>Oson, O'rtacha va Qiyin darajadagi aqlli raqib</p>
        </button>

        <button class="menu-card" data-nav="pvp">
          <div class="menu-icon emerald">${icon('swords')}</div>
          <h3>Do'st bilan o'ynash</h3>
          <p>Xona yarating va havolani Telegramga yuboring</p>
        </button>

        <button class="menu-card" data-nav="rewards">
          ${badgeCount > 0 ? `<span class="menu-badge">${badgeCount} yangi</span>` : ''}
          <div class="menu-icon">${icon('gift')}</div>
          <h3>Kundalik mukofot</h3>
          <p>7 kunlik kirish bonusi va kunlik topshiriqlar</p>
        </button>

        <button class="menu-card" data-nav="profile">
          <div class="menu-icon violet">${icon('user')}</div>
          <h3>Profilim</h3>
          <p>Statistika, g'alabalar tarixi va medallar</p>
        </button>

        <button class="menu-card" data-nav="leaderboard">
          <div class="menu-icon">${icon('trophy')}</div>
          <h3>Reyting jadvali</h3>
          <p>Arenaning eng kuchli shashka ustalari</p>
        </button>

        <button class="menu-card" data-nav="shop">
          <div class="menu-icon blue">${icon('shop')}</div>
          <h3>Do'kon</h3>
          <p>Avatar, doska, dona, ramka va maxsus effektlar</p>
        </button>

        <button class="menu-card" data-nav="settings">
          <div class="menu-icon">${icon('settings')}</div>
          <h3>Sozlamalar</h3>
          <p>Ovoz, musiqa, rejim, animatsiya va ismni o'zgartirish</p>
        </button>
      </div>
    </div>
  `;
}

export function renderRobotSetup(state) {
  const diff = state.robotDiff || 'medium';
  const color = state.robotColor || 'w';

  const diffs = [
    ['easy', 'Oson', "Yangi boshlovchilar uchun mos. Robot qoidalarga amal qiladi va xatolaringizdan foydalanadi.", '+50 Coin', '+40 XP', 'chip-emerald'],
    ['medium', "O'rtacha", "Yaxshi o'ynaydiganlar uchun. Markaz nazorati va taktik zarbalarni yaxshi ko'radi.", '+70 Coin', '+60 XP', 'chip-blue'],
    ['hard', 'Qiyin', "Kuchli raqib! Chuqur tahlil qiladi, shoh va ketma-ket urishlarga tayyor.", '+100 Coin', '+90 XP', 'chip-danger'],
  ];

  return `
    <div class="view-enter">
      <div class="section-head">
        <div>
          <h2>Robot bilan o'ynash</h2>
          <p>Qiyinlik darajasi va dona rangingizni tanlang</p>
        </div>
        <button class="btn btn-ghost btn-sm" data-nav="home">${icon('arrowLeft')} Orqaga</button>
      </div>

      <div class="diff-grid">
        ${diffs
          .map(
            ([id, title, desc, cTxt, xTxt, badgeCls]) => `
            <div class="diff-card ${diff === id ? 'selected' : ''}" data-pick-diff="${id}">
              <div style="display:flex;align-items:center;justify-content:space-between">
                <h3>${title}</h3>
                <span class="chip ${badgeCls}">${diff === id ? 'Tanlangan' : 'Daraja'}</span>
              </div>
              <p>${desc}</p>
              <div class="diff-reward">
                <span class="chip chip-gold">${cTxt}</span>
                <span class="chip chip-blue">${xTxt}</span>
              </div>
            </div>`
          )
          .join('')}
      </div>

      <div class="glass-card" style="padding:22px;margin-bottom:20px">
        <h3 style="margin:0 0 12px;font-size:1rem">Qaysi dona bilan o'ynaysiz?</h3>
        <div class="color-pick-row">
          <button type="button" class="color-pick ${color === 'w' ? 'selected' : ''}" data-pick-color="w">
            <span class="piece-dot w"></span>
            <div style="text-align:left">
              <b>Oq donalar</b>
              <div style="font-size:.78rem;color:var(--text-muted)">Birinchi bo'lib yurasiz</div>
            </div>
          </button>
          <button type="button" class="color-pick ${color === 'b' ? 'selected' : ''}" data-pick-color="b">
            <span class="piece-dot b"></span>
            <div style="text-align:left">
              <b>Qora donalar</b>
              <div style="font-size:.78rem;color:var(--text-muted)">Robot birinchi yuradi</div>
            </div>
          </button>
        </div>
      </div>

      <div style="display:flex;gap:12px;flex-wrap:wrap">
        <button class="btn btn-gold btn-lg" data-action="start-robot-match" ${state.loading ? 'disabled' : ''}>
          ${icon('play')} ${state.loading ? 'Boshlanmoqda...' : "O'yinni boshlash"}
        </button>
      </div>
    </div>
  `;
}

export function renderPvPLobby(state) {
  const room = state.pvpRoom;
  const isOnline = state.backendMode === 'server';
  const basePage = `${location.origin}${location.pathname}`;
  const inviteUrl = room ? `${basePage}?room=${room.code}` : '';
  const tgUrl = room
    ? `https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent(`SHASHKA ARENA da menga qarshi o'yna! Xona kodi: ${room.code}`)}`
    : '';

  if (room && room.status === 'waiting') {
    return `
      <div class="view-enter">
        <div class="section-head">
          <div>
            <h2>Do'stingizni kutmoqdamiz...</h2>
            <p>Taklif havolasini yoki xona kodini do'stingizga yuboring</p>
          </div>
          <button class="btn btn-danger btn-sm" data-action="pvp-leave">${icon('arrowLeft')} Xonadan chiqish</button>
        </div>

        <div class="glass-card" style="padding:32px;max-width:580px;margin:0 auto;text-align:center;display:flex;flex-direction:column;gap:18px">
          <div class="waiting-pulse" style="justify-content:center">
            <span class="pulse-dot"></span> Ikkinchi o'yinchi qo'shilishi kutilmoqda
          </div>

          <div class="room-code-box">
            <div style="font-size:.78rem;color:var(--text-muted);font-weight:700;text-transform:uppercase;margin-bottom:6px">Xona kodi</div>
            <div class="room-code-value">${escapeHtml(room.code)}</div>
          </div>

          <div style="display:flex;gap:8px;align-items:center">
            <input class="input" readonly value="${escapeHtml(inviteUrl)}" id="invite-url-input" style="font-size:.86rem" />
            <button class="btn btn-gold" data-action="copy-invite" title="Havolani nusxalash">${icon('copy')} Nusxa</button>
          </div>

          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button class="btn btn-ghost" data-action="copy-code">${icon('copy')} Kodni nusxalash</button>
            <a class="btn btn-primary" href="${tgUrl}" target="_blank" rel="noopener">${icon('telegram')} Telegramda yuborish</a>
          </div>

          <p style="margin:0;font-size:.82rem;color:var(--text-muted)">
            Do'stingiz havolani ochgan zahoti o'yin avtomatik ravishda real vaqtda boshlanadi!
          </p>
        </div>
      </div>
    `;
  }

  return `
    <div class="view-enter">
      <div class="section-head">
        <div>
          <h2>Do'st bilan o'ynash</h2>
          <p>${isOnline ? 'Real-time onlayn PvP yoki bitta qurilmada o‘ynang' : 'Bitta qurilmada 2 o‘yinchi yoki onlayn server ulash'}</p>
        </div>
        <button class="btn btn-ghost btn-sm" data-nav="home">${icon('arrowLeft')} Orqaga</button>
      </div>

      <div class="glass-card" style="padding:22px;margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;border-color:rgba(16,185,129,0.38)">
        <div style="max-width:560px">
          <span class="chip chip-emerald" style="margin-bottom:8px">${icon('swords')} Bitta qurilmada (GitHub Pages'da tayyor)</span>
          <h3 style="margin:4px 0 6px;font-size:1.2rem">Bir telefon yoki kompyuterda 2 kishi</h3>
          <p style="margin:0;color:var(--text-muted);font-size:.88rem">Do'stingiz bilan navbatma-navbat bitta ekranda o'ynang. Barcha shashka qoidalari (majburiy urish, ketma-ket urish, shoh) to'liq ishlaydi.</p>
        </div>
        <button class="btn btn-emerald btn-lg" data-action="open-local-pvp-setup">${icon('play')} Boshlash</button>
      </div>

      ${
        isOnline
          ? `<div class="pvp-grid">
              <div class="glass-card pvp-card">
                <div class="menu-icon emerald">${icon('swords')}</div>
                <h3 style="margin:0;font-size:1.25rem">Onlayn xona yaratish</h3>
                <p style="margin:0;color:var(--text-muted);font-size:.9rem;line-height:1.55">
                  Maxsus xona kodi va taklif havolasi yaratiladi. Do'stingiz Telegram yoki brauzer orqali kirib darhol sizga qarshi o'ynaydi.
                </p>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <span class="chip chip-gold">G'alaba: +80 Coin</span>
                  <span class="chip chip-blue">+75 XP</span>
                </div>
                <button class="btn btn-gold btn-lg btn-block" data-action="pvp-create" style="margin-top:auto">
                  ${icon('play')} Xona yaratish
                </button>
              </div>

              <form class="glass-card pvp-card" id="pvp-join-form">
                <div class="menu-icon blue">${icon('share')}</div>
                <h3 style="margin:0;font-size:1.25rem">Xona kodi orqali qo'shilish</h3>
                <p style="margin:0;color:var(--text-muted);font-size:.9rem;line-height:1.55">
                  Do'stingiz yuborgan 6 belgili xona kodini kiriting va o'yinga ulaning.
                </p>
                <input
                  class="input"
                  id="pvp-join-code"
                  placeholder="Masalan: AB7K9P"
                  maxlength="10"
                  value="${escapeHtml(state.pendingRoomCode || '')}"
                  style="text-transform:uppercase;letter-spacing:.18em;text-align:center;font-size:1.15rem"
                  required
                />
                <button type="submit" class="btn btn-primary btn-lg btn-block" style="margin-top:auto">
                  ${icon('swords')} Xonaga qo'shilish
                </button>
              </form>
            </div>`
          : `<form class="glass-card pvp-card" id="connect-server-form" style="max-width:680px">
              <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <span class="chip chip-gold">Internet orqali onlayn PvP</span>
                <span style="font-size:.82rem;color:var(--text-muted)">Hozir GitHub Pages (statik) rejimidasiz</span>
              </div>
              <p style="margin:0;color:var(--text-muted);font-size:.9rem;line-height:1.55">
                Har xil telefonlardan real vaqtda o'ynash uchun GitHub Pages'ning o'zi WebSocket server ishlata olmaydi. Agar keyinroq ushbu loyihaning Python serverini Render/Railway ga qo'ysangiz, manzilini shu yerga kiritib onlayn PvP ni yoqishingiz mumkin:
              </p>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <input class="input" id="custom-server-url" placeholder="https://shashka-arena.onrender.com" value="${escapeHtml(state.customServerUrl || '')}" style="flex:1;min-width:220px" />
                <button type="submit" class="btn btn-gold">Ulash</button>
              </div>
            </form>`
      }
    </div>
  `;
}

export function renderGameArena(state, boardCtrl) {
  const isPvP = state.view === 'game-pvp';
  const isLocalPvP = state.view === 'game-local-pvp';
  const match = isPvP ? state.pvpRoom : isLocalPvP ? state.localPvpMatch : state.currentMatch;
  if (!match) {
    return `<div class="glass-card" style="padding:40px;text-align:center"><p>Faol o'yin topilmadi.</p><button class="btn btn-gold" data-nav="home">Asosiy menyu</button></div>`;
  }

  const p = state.profile;
  const myColor = isLocalPvP ? 'w' : isPvP ? match.my_color || 'w' : match.player_color || 'w';
  const oppColor = myColor === 'w' ? 'b' : 'w';
  const isMyTurn = match.status === 'playing' && (isLocalPvP || match.turn === myColor);
  const canMove = isMyTurn && !state.paused && !state.submittingMove;
  const counts = countBoardPieces(match.board);

  const mePlayer = isLocalPvP
    ? (match.player1 || { name: p.name, avatar: p.avatar, frame: p.frame, level: p.level })
    : isPvP
      ? (myColor === 'w' ? match.white : match.black) || p
      : p;
  const oppPlayer = isLocalPvP
    ? (match.player2 || { name: "2-o'yinchi", avatar: 'avatar_samurai', frame: 'bronze', level: 1 })
    : isPvP
      ? (myColor === 'w' ? match.black : match.white) || { name: "Do'st", avatar: 'avatar_eagle', frame: 'none', level: 1, connected: false }
      : { name: `Robot (${diffLabel(match.difficulty)})`, avatar: 'robot_bot', frame: 'silver', level: match.difficulty === 'hard' ? 10 : match.difficulty === 'medium' ? 5 : 2 };

  const myPieces = myColor === 'w' ? counts.w : counts.b;
  const oppPieces = oppColor === 'w' ? counts.w : counts.b;
  const myKings = myColor === 'w' ? counts.wK : counts.bK;
  const oppKings = oppColor === 'w' ? counts.wK : counts.bK;

  const lastMove = match.moves?.length ? match.moves[match.moves.length - 1] : null;
  const boardHtml = boardCtrl.renderHTML({
    board: match.board,
    myColor,
    legalMoves: match.legal_moves || [],
    mustCapture: match.must_capture,
    canMove,
    lastMove,
    boardFinish: p.board_finish || 'classic-wood',
    pieceStyle: p.piece_style || 'classic',
    paused: state.paused,
  });

  // Status banner
  let bannerCls = '';
  let bannerText = '';
  if (match.status === 'finished') {
    bannerText = "O'yin yakunlandi";
  } else if (state.submittingMove && !isPvP) {
    bannerCls = 'warn';
    bannerText = "Robot o'ylamoqda...";
  } else if (isPvP && match.disconnected_colors?.includes(oppColor)) {
    bannerCls = 'warn';
    bannerText = "Raqib aloqadan uzildi — qayta ulanishi kutilmoqda...";
  } else if (isLocalPvP && match.must_capture) {
    bannerCls = 'alert';
    const turnName = match.turn === 'w' ? mePlayer.name : oppPlayer.name;
    bannerText = `${escapeHtml(turnName)} (${match.turn === 'w' ? 'Oq' : 'Qora'}) majburiy urishi kerak!`;
  } else if (isLocalPvP) {
    bannerCls = 'your-turn';
    const turnName = match.turn === 'w' ? mePlayer.name : oppPlayer.name;
    bannerText = `Navbat: ${escapeHtml(turnName)} (${match.turn === 'w' ? 'Oq' : 'Qora'})`;
  } else if (isMyTurn && match.must_capture) {
    bannerCls = 'alert';
    bannerText = "Majburiy urish! Qizil ramkali donani tanlang";
  } else if (isMyTurn) {
    bannerCls = 'your-turn';
    bannerText = "Sizning navbatingiz!";
  } else {
    bannerText = isPvP ? "Raqibning navbati..." : "Robot yurmoqda...";
  }

  // Move history pairs
  const moves = match.moves || [];
  let historyHtml = '';
  if (!moves.length) {
    historyHtml = `<div style="text-align:center;color:var(--text-dim);font-size:.82rem;padding:18px 0">Hozircha yurishlar yo'q</div>`;
  } else {
    for (let i = 0; i < moves.length; i += 2) {
      const m1 = moves[i];
      const m2 = moves[i + 1];
      const c1 = m1 ? (m1.captures?.length ? 'capture' : m1.promoted ? 'promo' : '') : '';
      const c2 = m2 ? (m2.captures?.length ? 'capture' : m2.promoted ? 'promo' : '') : '';
      historyHtml += `
        <div class="move-row">
          <span class="move-num">${i / 2 + 1}.</span>
          <span class="move-cell ${c1}">${m1 ? escapeHtml(m1.notation) : ''}</span>
          <span class="move-cell ${c2}">${m2 ? escapeHtml(m2.notation) : ''}</span>
        </div>`;
    }
  }

  const reactionItems = [
    ['luck', 'Omad!'],
    ['nice', 'Ajoyib!'],
    ['wow', "Zo'r!"],
    ['thinking', 'O‘ylab olay'],
    ['thanks', 'Rahmat!'],
    ['gg', "Yaxshi o'yin"],
  ];

  return `
    <div class="arena-layout" id="arena-layout">
      <div class="board-column">
        <div class="player-bar ${match.status === 'playing' && match.turn === oppColor ? 'active-turn' : ''}" id="opp-player-bar">
          <div class="pb-left">
            ${renderAvatar(oppPlayer.avatar, oppPlayer.frame || 'none', 'sm')}
            <div style="min-width:0">
              <div class="pb-name">${escapeHtml(oppPlayer.name)}</div>
              <div class="pb-sub">
                <span class="piece-dot ${oppColor}" style="width:12px;height:12px"></span>
                ${oppColor === 'w' ? 'Oq' : 'Qora'} • ${isLocalPvP ? "2-o'yinchi" : `Level ${oppPlayer.level || 1}`}
                ${isPvP ? (oppPlayer.connected === false ? '• <span style="color:#a93226">Oflayn</span>' : '• <span style="color:#1f6f52">Onlayn</span>') : ''}
              </div>
            </div>
          </div>
          <div class="pb-right" id="opp-pb-right">
            ${match.status === 'playing' && match.turn === oppColor ? '<span class="turn-tag">Navbat</span>' : ''}
            <span class="piece-counter">${oppPieces}${oppKings ? ` <small style="color:var(--gold)">(${oppKings}👑)</small>` : ''}</span>
          </div>
        </div>

        <div style="position:relative;width:100%;max-width:580px">
          ${boardHtml}
          ${state.floatingReaction ? `<div class="reaction-toast">${escapeHtml(state.floatingReaction)}</div>` : ''}
        </div>

        <div class="player-bar ${match.status === 'playing' && match.turn === myColor ? 'active-turn' : ''}" id="me-player-bar">
          <div class="pb-left">
            ${renderAvatar(mePlayer.avatar, mePlayer.frame || 'none', 'sm')}
            <div style="min-width:0">
              <div class="pb-name">${escapeHtml(mePlayer.name)}${isLocalPvP ? '' : ' (Siz)'}</div>
              <div class="pb-sub">
                <span class="piece-dot ${myColor}" style="width:12px;height:12px"></span>
                ${myColor === 'w' ? 'Oq' : 'Qora'} • ${isLocalPvP ? "1-o'yinchi" : `Level ${mePlayer.level || p.level}`}
              </div>
            </div>
          </div>
          <div class="pb-right" id="me-pb-right">
            ${match.status === 'playing' && match.turn === myColor ? `<span class="turn-tag">${isLocalPvP ? 'Navbat' : 'Sizning navbat'}</span>` : ''}
            <span class="piece-counter">${myPieces}${myKings ? ` <small style="color:var(--gold)">(${myKings}👑)</small>` : ''}</span>
          </div>
        </div>
      </div>

      <aside class="arena-side">
        <div class="glass-card side-card">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px">
            <span class="chip ${isPvP || isLocalPvP ? 'chip-emerald' : 'chip-blue'}">${isLocalPvP ? "2 o'yinchi (Lokal)" : isPvP ? `Xona: ${match.code}` : `Robot • ${diffLabel(match.difficulty)}`}</span>
            <span style="font-size:.78rem;color:var(--text-muted);font-weight:700" id="move-count-label">${moves.length} yurish</span>
          </div>
          <div class="status-banner ${bannerCls}" id="arena-status-banner">${bannerText}</div>
        </div>

        <div class="glass-card side-card">
          <h4>Boshqaruv</h4>
          <div class="controls-grid">
            ${
              isLocalPvP
                ? `<button class="btn btn-ghost btn-sm" data-action="pause-game">${icon('pause')} ${state.paused ? 'Davom' : "To'xtatish"}</button>
                   <button class="btn btn-ghost btn-sm" data-action="start-local-pvp">${icon('refresh')} Qayta</button>`
                : !isPvP
                ? `<button class="btn btn-ghost btn-sm" data-action="pause-game">${icon('pause')} ${state.paused ? 'Davom' : "To'xtatish"}</button>
                   <button class="btn btn-ghost btn-sm" data-action="restart-robot">${icon('refresh')} Qayta</button>`
                : `<button class="btn btn-ghost btn-sm" data-action="pvp-draw-offer" ${match.status !== 'playing' ? 'disabled' : ''}>${icon('handshake')} Durang</button>
                   <button class="btn btn-ghost btn-sm" data-action="pvp-copy-code">${icon('copy')} Kod</button>`
            }
            <button class="btn btn-danger btn-sm" data-action="resign-game" ${match.status !== 'playing' ? 'disabled' : ''}>${icon('flag')} Taslim</button>
            <button class="btn btn-ghost btn-sm" data-action="exit-game">${icon('home')} Menyu</button>
          </div>
        </div>

        ${
          isPvP
            ? `<div class="glass-card side-card">
                 <h4>Tezkor xabar</h4>
                 <div class="reactions-row">
                   ${reactionItems
                     .map(([id, txt]) => `<button class="react-btn" data-action="pvp-react" data-react="${id}">${txt}</button>`)
                     .join('')}
                 </div>
               </div>`
            : ''
        }

        <div class="glass-card side-card">
          <h4>Yurishlar tarixi</h4>
          <div class="move-history" id="move-history">${historyHtml}</div>
        </div>
      </aside>
    </div>
  `;
}

export function renderProfile(state) {
  const p = state.profile;
  const lvl = p.level_info || { current_xp: 0, needed_xp: 100, progress_pct: 0 };
  const unlockedCount = (p.achievements || []).filter((a) => a.unlocked).length;
  const history = state.matchHistory || [];

  return `
    <div class="view-enter">
      <div class="glass-card profile-hero">
        ${renderAvatar(p.avatar, p.frame, 'xl')}
        <div style="width:100%">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <h2 style="margin:0;font-size:1.6rem">${escapeHtml(p.name)}</h2>
            <span class="chip chip-gold">Level ${p.level}</span>
            <span class="chip chip-emerald">${unlockedCount}/${(p.achievements || []).length} yutuq</span>
          </div>
          <div class="xp-bar-wrap" style="margin-top:12px;max-width:440px">
            <div class="xp-bar-label">
              <span>Keyingi levelga (${p.level + 1})</span>
              <span>${lvl.current_xp} / ${lvl.needed_xp} XP (${lvl.progress_pct}%)</span>
            </div>
            <div class="xp-bar"><div class="xp-bar-fill" style="width:${lvl.progress_pct}%"></div></div>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-gold btn-sm" data-nav="shop">${icon('shop')} Bezatish</button>
          <button class="btn btn-ghost btn-sm" data-nav="settings">${icon('settings')} Sozlamalar</button>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="label">Coinlar</div><div class="val gold-text">${formatNum(p.coins)}</div></div>
        <div class="stat-card"><div class="label">Jami o'yinlar</div><div class="val">${p.total_games}</div></div>
        <div class="stat-card"><div class="label">G'alabalar</div><div class="val" style="color:#34d399">${p.wins}</div></div>
        <div class="stat-card"><div class="label">G'alaba foizi</div><div class="val" style="color:#60a5fa">${p.win_rate}%</div></div>
        <div class="stat-card"><div class="label">Mag'lubiyatlar</div><div class="val" style="color:#f87171">${p.losses}</div></div>
        <div class="stat-card"><div class="label">Duranglar</div><div class="val">${p.draws}</div></div>
        <div class="stat-card"><div class="label">Joriy seriya</div><div class="val" style="color:var(--gold)">${p.current_streak}</div></div>
        <div class="stat-card"><div class="label">Eng uzun seriya</div><div class="val" style="color:var(--gold)">${p.best_streak}</div></div>
      </div>

      <div class="section-head" style="margin-top:24px">
        <div><h2>Yutuqlar va medallar</h2><p>Maqsadlarga erishib qo'shimcha Coin va XP yuting</p></div>
      </div>
      <div class="ach-grid">
        ${(p.achievements || [])
          .map(
            (a) => `
            <div class="ach-card ${a.unlocked ? 'unlocked' : ''}">
              <div class="ach-icon">${icon(a.icon || 'trophy')}</div>
              <div style="min-width:0">
                <h4>${escapeHtml(a.name)}</h4>
                <p>${escapeHtml(a.description)}</p>
                <div style="margin-top:5px;font-size:.72rem;font-weight:700;color:${a.unlocked ? '#34d399' : 'var(--gold)'}">
                  ${a.unlocked ? '✓ Olingan' : `+${a.reward_coins} Coin • +${a.reward_xp} XP`}
                </div>
              </div>
            </div>`
          )
          .join('')}
      </div>

      <div class="section-head" style="margin-top:28px">
        <div><h2>Oxirgi o'yinlar</h2><p>Saqlangan natijalar tarixi</p></div>
      </div>
      <div class="glass-card" style="padding:16px">
        ${
          history.length
            ? `<div class="history-list">
                ${history
                  .map(
                    (m) => `
                    <div class="history-row">
                      <div>
                        <b>${escapeHtml(m.opponent_name)}</b>
                        <div style="font-size:.76rem;color:var(--text-muted)">${m.mode === 'pvp' ? 'Onlayn PvP' : 'Robot'} • ${m.move_count} yurish</div>
                      </div>
                      <span class="chip ${m.outcome === 'win' ? 'chip-emerald' : m.outcome === 'loss' ? 'chip-danger' : 'chip-blue'}">
                        ${m.outcome === 'win' ? "G'alaba" : m.outcome === 'loss' ? "Mag'lubiyat" : 'Durang'}
                      </span>
                    </div>`
                  )
                  .join('')}
               </div>`
            : `<div style="text-align:center;color:var(--text-muted);padding:20px">Hali yakunlangan o'yinlar yo'q. Birinchi o'yinni boshlang!</div>`
        }
      </div>
    </div>
  `;
}

export function renderLeaderboard(state) {
  const sort = state.lbSort || 'level';
  const data = state.leaderboard || { entries: [], me: null };
  const tabs = [
    ['level', "Level bo'yicha"],
    ['wins', "G'alabalar bo'yicha"],
    ['coins', "Coinlar bo'yicha"],
  ];

  return `
    <div class="view-enter">
      <div class="section-head">
        <div>
          <h2>Reyting jadvali</h2>
          <p>Arenaning eng kuchli o'yinchilari va sizning o'rningiz</p>
        </div>
        ${
          data.me
            ? `<div class="chip chip-gold">${icon('trophy')} Sizning o'rningiz: #${data.me.rank}</div>`
            : ''
        }
      </div>

      <div class="tabs">
        ${tabs
          .map(
            ([id, label]) => `<button class="tab-btn ${sort === id ? 'active' : ''}" data-lb-sort="${id}">${label}</button>`
          )
          .join('')}
      </div>

      <div class="glass-card" style="padding:14px;overflow-x:auto">
        <table class="lb-table">
          <tbody>
            ${data.entries
              .map(
                (e) => `
                <tr class="lb-row ${e.is_me ? 'is-me' : ''}">
                  <td><span class="rank-badge ${e.rank <= 3 ? `rank-${e.rank}` : ''}">${e.rank}</span></td>
                  <td>
                    <div style="display:flex;align-items:center;gap:10px">
                      ${renderAvatar(e.avatar, e.frame, 'sm')}
                      <div>
                        <b>${escapeHtml(e.name)} ${e.is_me ? '<span style="color:var(--gold);font-size:.76rem">(Siz)</span>' : ''}</b>
                        <div style="font-size:.76rem;color:var(--text-muted)">Level ${e.level}</div>
                      </div>
                    </div>
                  </td>
                  <td class="hide-sm" style="color:#34d399;font-weight:700">${e.wins} g'alaba</td>
                  <td class="hide-sm" style="color:var(--text-muted)">${e.win_rate}%</td>
                  <td style="text-align:right;font-weight:800;color:var(--gold)">
                    ${sort === 'coins' ? `${formatNum(e.coins)} Coin` : sort === 'wins' ? `${e.wins} ta` : `LVL ${e.level}`}
                  </td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

export function renderShop(state) {
  const p = state.profile;
  const tab = state.shopTab || 'all';
  const tabs = [
    ['all', 'Hammasi'],
    ['avatar', 'Avatarlar'],
    ['board', 'Doskalar'],
    ['piece', 'Donalar'],
    ['frame', 'Ramkalar'],
    ['background', 'Fonlar'],
    ['effect', 'Effektlar'],
  ];

  const items = (state.catalog || []).filter((i) => tab === 'all' || i.category === tab);
  const ownedSet = new Set(p.inventory || []);
  const equippedMap = {
    avatar: p.avatar,
    board: p.board_finish,
    piece: p.piece_style,
    frame: p.frame,
    background: p.background,
    effect: p.effect_style,
  };

  function previewHtml(item) {
    if (item.category === 'avatar') return renderAvatar(item.id, 'gold', 'lg');
    if (item.category === 'frame') return renderAvatar(p.avatar, item.id, 'lg');
    if (item.category === 'board') {
      const [light, dark] = boardSwatchColors(item.id);
      let cells = '';
      for (let i = 0; i < 16; i++) {
        const isD = (Math.floor(i / 4) + (i % 4)) % 2 === 1;
        cells += `<div style="background:${isD ? dark : light}"></div>`;
      }
      return `<div class="mini-board">${cells}</div>`;
    }
    if (item.category === 'piece') {
      return `<div class="style-${item.id}" style="display:flex;gap:14px;align-items:center">
        <div class="piece p-w" style="width:46px;height:46px"><div class="piece-inner-ring"></div></div>
        <div class="piece p-b king-crown" style="width:46px;height:46px"><div class="piece-inner-ring"></div>${icon('crown')}</div>
      </div>`;
    }
    if (item.category === 'background') {
      return `<div style="width:100%;height:100%;background:${bgPreviewStyle(item.id)};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:.82rem;color:#f4c452">ARENA</div>`;
    }
    const ec = effectColor(item.id);
    return `<div style="width:52px;height:52px;border-radius:50%;background:radial-gradient(circle,#fff 0%,${ec} 45%,transparent 75%);box-shadow:0 0 28px ${ec}"></div>`;
  }

  return `
    <div class="view-enter">
      <div class="section-head">
        <div>
          <h2>Do'kon va tashqi ko'rinish</h2>
          <p>Coinlaringiz bilan avatar, doska, dona, ramka va effektlar sotib oling</p>
        </div>
        <div class="chip chip-gold" style="font-size:.98rem;padding:8px 16px">${icon('coin')} ${formatNum(p.coins)} Coin</div>
      </div>

      <div class="tabs">
        ${tabs.map(([id, label]) => `<button class="tab-btn ${tab === id ? 'active' : ''}" data-shop-tab="${id}">${label}</button>`).join('')}
      </div>

      <div class="shop-grid">
        ${items
          .map((item) => {
            const owned = ownedSet.has(item.id) || item.price === 0;
            const equipped = equippedMap[item.category] === item.id;
            const canAfford = p.coins >= item.price;
            return `
              <div class="shop-card ${equipped ? 'equipped' : ''}">
                <div class="shop-preview">${previewHtml(item)}</div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <h4>${escapeHtml(item.name)}</h4>
                  <span class="rarity-${item.rarity}" style="font-size:.7rem;font-weight:800">${rarityLabel(item.rarity)}</span>
                </div>
                <p>${escapeHtml(item.description)}</p>
                <div class="shop-foot">
                  ${
                    equipped
                      ? `<span class="chip chip-emerald" style="width:100%;justify-content:center">${icon('check')} Tanlangan</span>`
                      : owned
                        ? `<button class="btn btn-primary btn-sm btn-block" data-action="equip-item" data-item="${item.id}">Tanlash</button>`
                        : `<button class="btn btn-gold btn-sm btn-block" data-action="buy-item" data-item="${item.id}" ${!canAfford ? 'disabled' : ''}>
                             ${icon('coin')} ${formatNum(item.price)}
                           </button>`
                  }
                </div>
              </div>`;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function renderRewards(state) {
  const r = state.rewards;
  if (!r) {
    return `<div class="glass-card" style="padding:32px;text-align:center">Yuklanmoqda...</div>`;
  }

  return `
    <div class="view-enter">
      <div class="section-head">
        <div>
          <h2>Kundalik mukofotlar</h2>
          <p>Har kuni kiring, 7 kunlik bonuslarni va topshiriq mukofotlarini yig'ing</p>
        </div>
        ${
          r.can_claim_daily
            ? `<button class="btn btn-gold" data-action="claim-daily">${icon('gift')} Bugungi bonusni olish</button>`
            : `<span class="chip chip-emerald">${icon('check')} Bugungi bonus olingan</span>`
        }
      </div>

      <div class="daily-grid">
        ${r.days
          .map(
            (d) => `
            <div class="day-card ${d.claimed ? 'claimed' : ''} ${d.is_today ? 'today' : ''}">
              <div class="day-num">${d.day}-kun</div>
              <div style="color:${d.claimed ? '#34d399' : 'var(--gold)'}">${icon(d.claimed ? 'check' : 'gift')}</div>
              <div class="day-coin">+${d.coins}</div>
              <div class="day-xp">+${d.xp} XP</div>
            </div>`
          )
          .join('')}
      </div>

      <div class="section-head">
        <div><h2>Kundalik topshiriqlar</h2><p>O'yin o'ynab qo'shimcha mukofotlarni oching</p></div>
      </div>
      <div class="quest-list">
        ${r.quests
          .map((q) => {
            const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
            return `
              <div class="quest-card">
                <div class="quest-info">
                  <h4>${escapeHtml(q.title)}</h4>
                  <p>${escapeHtml(q.description)}</p>
                  <div class="xp-bar-label" style="margin-bottom:5px">
                    <span>${q.progress} / ${q.target}</span>
                    <span style="color:var(--gold)">+${q.reward_coins} Coin • +${q.reward_xp} XP</span>
                  </div>
                  <div class="xp-bar"><div class="xp-bar-fill" style="width:${pct}%"></div></div>
                </div>
                <div>
                  ${
                    q.claimed
                      ? `<span class="chip chip-emerald">${icon('check')} Olingan</span>`
                      : q.completed
                        ? `<button class="btn btn-gold btn-sm" data-action="claim-quest" data-quest="${q.id}">Olish</button>`
                        : `<span class="chip">Jarayonda</span>`
                  }
                </div>
              </div>`;
          })
          .join('')}
      </div>
    </div>
  `;
}

export function renderSettings(state) {
  const p = state.profile;
  const s = p.settings || {};

  return `
    <div class="view-enter">
      <div class="section-head">
        <div><h2>Sozlamalar</h2><p>O'yin tajribasini o'zingizga moslashtiring</p></div>
      </div>

      <div class="settings-list">
        <form class="setting-row" id="rename-form" style="flex-wrap:wrap">
          <div style="flex:1;min-width:220px">
            <h4>Profil nomi</h4>
            <p>Reyting va PvP xonalarida ko'rinadigan ismingiz</p>
          </div>
          <div style="display:flex;gap:8px;width:100%;max-width:300px">
            <input class="input" id="settings-name" value="${escapeHtml(p.name)}" maxlength="22" minlength="2" required style="padding:9px 12px" />
            <button type="submit" class="btn btn-gold btn-sm">Saqlash</button>
          </div>
        </form>

        <div class="setting-row">
          <div><h4>Ovoz effektlari</h4><p>Yurish, urish, shohga aylanish va g'alaba ovozlari</p></div>
          <button class="toggle ${s.sound !== false ? 'on' : ''}" data-toggle="sound" aria-label="Ovoz"></button>
        </div>

        <div class="setting-row">
          <div><h4>Fon musiqasi</h4><p>O'yin paytidagi yengil tinchlantiruvchi musiqa</p></div>
          <button class="toggle ${s.music ? 'on' : ''}" data-toggle="music" aria-label="Musiqa"></button>
        </div>

        <div class="setting-row">
          <div><h4>Yorug' / Qorong'i rejim</h4><p>Hozirgi rejim: <b>${s.theme === 'light' ? "Yorug'" : "Qorong'i"}</b></p></div>
          <button class="btn btn-ghost btn-sm" data-action="toggle-theme">
            ${s.theme === 'light' ? "Qorong'i rejimga o'tish" : "Yorug' rejimga o'tish"}
          </button>
        </div>

        <div class="setting-row">
          <div><h4>Animatsiyalar</h4><p>Zarracha effektlari va silliq o'tishlarni yoqish/o'chirish</p></div>
          <button class="toggle ${s.animations !== false ? 'on' : ''}" data-toggle="animations" aria-label="Animatsiyalar"></button>
        </div>

        <div class="setting-row">
          <div><h4>O'yin tili</h4><p>Barcha menyular va xabarlar o'zbek tilida</p></div>
          <span class="chip chip-gold">O'zbek tili</span>
        </div>
      </div>
    </div>
  `;
}

export function renderModal(modal) {
  if (!modal) return '';

  if (modal.type === 'local_pvp_setup') {
    const freeAvatars = (modal.catalog || []).filter((i) => i.category === 'avatar' && i.price === 0);
    const selAvatar = modal.p2Avatar || 'avatar_eagle';
    const p1 = modal.p1;
    return `
      <div class="modal-backdrop">
        <form class="modal-card local-pvp-modal" id="local-pvp-setup-form">
          <div class="modal-icon" style="background:var(--emerald-soft);border-color:rgba(31,111,82,0.35);color:var(--emerald)">${icon('swords')}</div>
          <h2 style="margin:0 0 6px;font-size:1.4rem">2-o'yinchi ma'lumotlari</h2>
          <p style="margin:0 0 14px;color:var(--text-muted);font-size:.88rem">O'yin boshlanishidan oldin ikkinchi o'yinchi ham ismini yozib, avatarini tanlasin</p>

          ${
            p1
              ? `<div class="pvp-p1-strip">
                   ${renderAvatar(p1.avatar, p1.frame || 'none', 'sm')}
                   <div style="text-align:left;min-width:0;flex:1">
                     <div style="font-size:.73rem;color:var(--text-muted);font-weight:700">1-o'yinchi (Oq donalar)</div>
                     <div style="font-weight:800;font-size:.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(p1.name)}</div>
                   </div>
                   <span class="chip chip-gold" style="font-size:.72rem">VS</span>
                 </div>`
              : ''
          }

          <div style="text-align:left;margin-bottom:14px">
            <label for="local-p2-name" style="display:block;font-size:.82rem;font-weight:700;color:var(--text-muted);margin-bottom:7px">2-o'yinchi ismi (Qora donalar)</label>
            <input
              type="text"
              class="input"
              id="local-p2-name"
              placeholder="Masalan: Javohir"
              maxlength="22"
              minlength="2"
              required
              value="${escapeHtml(modal.p2Name || '')}"
              autocomplete="off"
            />
          </div>

          <div style="text-align:left;margin-bottom:18px">
            <label style="display:block;font-size:.82rem;font-weight:700;color:var(--text-muted);margin-bottom:8px">Rasm / avatar tanlang</label>
            <div class="avatar-picker local-pvp-avatar-picker">
              ${freeAvatars
                .map(
                  (av) => `
                  <button type="button" class="avatar-option ${selAvatar === av.id ? 'selected' : ''}" data-pick-p2-avatar="${av.id}">
                    ${renderAvatar(av.id, 'bronze', 'md')}
                    <span>${escapeHtml(av.name)}</span>
                  </button>`
                )
                .join('')}
            </div>
          </div>

          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost" data-action="close-modal">Bekor qilish</button>
            <button type="submit" class="btn btn-emerald" id="local-pvp-start-submit">${icon('play')} O'yinni boshlash</button>
          </div>
        </form>
      </div>
    `;
  }

  if (modal.type === 'game_over') {
    const { outcome, reason, reward, isPvP, isLocalPvP, rematchPending, winnerLabel } = modal;
    const title = isLocalPvP
      ? (outcome === 'draw' ? 'Durang!' : `${winnerLabel} g'olib bo'ldi!`)
      : (outcome === 'win' ? "Tabriklaymiz! G'alaba!" : outcome === 'draw' ? "Durang!" : "Mag'lubiyat");
    const ic = outcome === 'win' ? 'trophy' : outcome === 'draw' ? 'handshake' : 'flag';
    const icCls = outcome === 'win' ? '' : outcome === 'draw' ? 'draw' : 'loss';

    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-icon ${icCls}">${icon(ic)}</div>
          <h2 style="margin:0 0 6px;font-size:1.65rem" class="${outcome === 'win' ? 'gold-text' : ''}">${title}</h2>
          <p style="margin:0;color:#98a6c4;font-size:.92rem">${escapeHtml(reasonLabel(reason))}</p>

          ${
            reward && reward.granted
              ? `<div class="reward-pills">
                   <div class="reward-pill">+${reward.total_coins} Coin</div>
                   <div class="reward-pill xp">+${reward.total_xp} XP</div>
                 </div>
                 ${reward.streak_bonus_coins ? `<div class="chip chip-gold" style="margin-bottom:8px">${icon('flame')} 3x g'alaba bonusi: +${reward.streak_bonus_coins} Coin!</div>` : ''}
                 ${reward.anti_cheat_note ? `<p style="font-size:.78rem;color:#fca5a5;margin:6px 0">${escapeHtml(reward.anti_cheat_note)}</p>` : ''}
                 ${reward.leveled_up ? `<div class="level-up-banner">🎉 Tabriklaymiz! Yangi level: <b>Level ${reward.new_level}</b>!</div>` : ''}
                 ${(reward.new_achievements || []).length
                   ? `<div style="margin:10px 0;font-size:.82rem;color:#fde047">Yangi yutuq: ${reward.new_achievements.map((a) => escapeHtml(a.name)).join(', ')}</div>`
                   : ''}`
              : ''
          }

          <div style="display:flex;gap:10px;margin-top:20px;justify-content:center;flex-wrap:wrap">
            ${
              isLocalPvP
                ? `<button class="btn btn-gold" data-action="start-local-pvp">${icon('refresh')} Yana o'ynash</button>
                   <button class="btn btn-ghost" data-action="open-local-pvp-setup">${icon('user')} 2-o'yinchi</button>`
                : isPvP
                ? `<button class="btn btn-gold" data-action="pvp-rematch-offer" ${rematchPending ? 'disabled' : ''}>${icon('refresh')} ${rematchPending ? 'Kutilmoqda...' : 'Qayta o‘ynash'}</button>`
                : `<button class="btn btn-gold" data-action="restart-robot">${icon('refresh')} Qayta boshlash</button>`
            }
            <button class="btn btn-ghost" data-action="modal-go-home">${icon('home')} Asosiy menyu</button>
          </div>
        </div>
      </div>
    `;
  }

  if (modal.type === 'draw_offer') {
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-icon draw">${icon('handshake')}</div>
          <h2 style="margin:0 0 8px">Durang taklifi</h2>
          <p style="margin:0 0 20px;color:#98a6c4">Raqibingiz o'yinni durang bilan yakunlashni taklif qildi. Rozimisiz?</p>
          <div style="display:flex;gap:10px;justify-content:center">
            <button class="btn btn-emerald" data-action="pvp-draw-accept">Ha, roziman</button>
            <button class="btn btn-danger" data-action="pvp-draw-decline">Rad etish</button>
          </div>
        </div>
      </div>
    `;
  }

  if (modal.type === 'rematch_offer') {
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-icon">${icon('swords')}</div>
          <h2 style="margin:0 0 8px">Qayta o'ynash taklifi</h2>
          <p style="margin:0 0 20px;color:#98a6c4">Raqibingiz yangi partiya (ranglar almashgan holda) taklif qildi!</p>
          <div style="display:flex;gap:10px;justify-content:center">
            <button class="btn btn-gold" data-action="pvp-rematch-accept">Qabul qilish</button>
            <button class="btn btn-ghost" data-action="pvp-rematch-decline">Rad etish</button>
          </div>
        </div>
      </div>
    `;
  }

  if (modal.type === 'confirm_resign') {
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-icon loss">${icon('flag')}</div>
          <h2 style="margin:0 0 8px">Taslim bo'lasizmi?</h2>
          <p style="margin:0 0 20px;color:#98a6c4">Taslim bo'lsangiz, bu o'yin mag'lubiyat sifatida saqlanadi.</p>
          <div style="display:flex;gap:10px;justify-content:center">
            <button class="btn btn-danger" data-action="confirm-resign-yes">Ha, taslimman</button>
            <button class="btn btn-ghost" data-action="close-modal">Bekor qilish</button>
          </div>
        </div>
      </div>
    `;
  }

  if (modal.type === 'level_up') {
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div class="modal-icon">${icon('star')}</div>
          <h2 class="gold-text" style="margin:0 0 8px;font-size:1.7rem">Yangi Level!</h2>
          <p style="margin:0 0 18px;color:#98a6c4">Tabriklaymiz! Siz <b style="color:#f4c452">Level ${modal.level}</b> ga ko'tarildingiz!</p>
          <button class="btn btn-gold btn-lg" data-action="close-modal">Ajoyib!</button>
        </div>
      </div>
    `;
  }

  return '';
}
