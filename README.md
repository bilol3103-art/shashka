# SHASHKA ARENA — Onlayn Shashka Platformasi

Zamonaviy, 100% o'zbek tilidagi to'liq ishlaydigan **SHASHKA ARENA** o'yini:
- 8×8 Rus shashkasi qoidalari (majburiy urish, ketma-ket urish, shoh — flying king)
- 3 darajali aqlli Robot AI (Oson, O'rtacha, Qiyin — Minimax + Alpha-Beta)
- Haqiqiy real-time **WebSocket PvP** (xona kodi, taklif havolasi, qayta ulanish, durang/revansh taklifi)
- Coin, XP, level, g'alabalar seriyasi, 7 kunlik kirish mukofotlari, kundalik topshiriqlar va yutuqlar
- Do'kon (avatarlar, doskalar, donalar, profil ramkalari, fonlar, effektlar) va reyting jadvali
- Server tarafidagi qoidalar tekshiruvi va anti-cheat

## Mahalliy ishga tushirish

Tashqi kutubxonalar shart emas (Python 3.9+ standart kutubxonasi yetarli):

```bash
python3 run.py
```

Brauzerda oching: `http://127.0.0.1:8080`

## Serverga joylash (Render / Railway)

> **Muhim:** GitHub Pages Python server va WebSocket ni ishga tushira olmaydi. Shuning uchun loyihani **Render** yoki **Railway** ga joylang.

### Render.com (bepul, 2 daqiqada):
1. Loyihaning barcha fayllarini (`run.py`, `server/`, `public/`, `render.yaml`, `Procfile`, `requirements.txt`) GitHub repoga yuklang.
2. [render.com](https://render.com) ga kiring → **New +** → **Blueprint** (yoki **Web Service**) → GitHub repongizni tanlang.
3. `render.yaml` avtomatik sozlamalarni oladi (`python3 run.py`, `HOST=0.0.0.0`, `/api/health`).
4. **Deploy** tugmasini bosing — tayyor havola (HTTPS + WSS bilan) beriladi!

### Railway.app:
1. GitHub repongizni Railway ga ulang.
2. `railway.json` va `Procfile` orqali avtomatik ishga tushadi.
3. Environment variable qo'shing: `HOST=0.0.0.0` (ixtiyoriy: `SESSION_SECRET`).

## Loyiha tuzilmasi

```
run.py              — Serverni ishga tushirish nuqtasi
server/
  app.py            — HTTP, REST API va static fayllar serveri
  ws_server.py      — RFC 6455 WebSocket va real-time PvP xonalar
  engine.py         — 8x8 Rus shashkasi qoidalari dvigateli
  ai.py             — Minimax + Alpha-Beta AI
  db.py             — SQLite baza, do'kon katalogi va yutuqlar
  economy.py        — Coin, XP, level, kundalik mukofot va anti-cheat
  auth.py           — HMAC imzolangan sessiya tokenlari
  config.py         — Muhit sozlamalari
public/
  index.html        — Asosiy SPA sahifa
  styles.css        — Premium gaming UI dizayni (dark/light, 5 doska, 5 dona, ramkalar)
  js/
    app.js          — Asosiy controller va router
    api.js          — REST API klient
    ws.js           — Avto qayta ulanuvchi WebSocket klient
    assets.js       — SVG avatarlar, ikonkalar, ramkalar va yordamchi ranglar
    audio.js        — Web Audio API ovoz effektlari va fon musiqasi
    board.js        — Interaktiv 8x8 doska, animatsiyalar, zarracha effektlari
    views.js        — Barcha sahifalar va modallar (Login, Menyu, Do'kon, Profil, Reyting...)
```
