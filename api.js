// SHASHKA ARENA — Ikki rejimli API klienti (Python server yoki GitHub Pages localStorage)

import { localApi } from './local_backend.js';

const TOKEN_KEY = 'shashka_arena_token_v1';
const SERVER_URL_KEY = 'shashka_arena_server_url_v1';

let _mode = 'local'; // 'server' | 'local'
let _apiBase = '';

export function getMode() { return _mode; }
export function getServerBase() { return _apiBase; }

export function setCustomServerUrl(url) {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  try {
    if (clean) localStorage.setItem(SERVER_URL_KEY, clean);
    else localStorage.removeItem(SERVER_URL_KEY);
  } catch { /* ignore */ }
  _apiBase = clean;
}

export function getCustomServerUrl() {
  try {
    const q = new URLSearchParams(location.search).get('server');
    if (q) {
      const clean = q.trim().replace(/\/+$/, '');
      localStorage.setItem(SERVER_URL_KEY, clean);
      return clean;
    }
    return localStorage.getItem(SERVER_URL_KEY) || '';
  } catch {
    return '';
  }
}

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* ignore */ }
}

export async function detectBackendMode() {
  const custom = getCustomServerUrl();
  if (custom) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 3500);
      const r = await fetch(`${custom}/api/health`, { signal: ctl.signal });
      clearTimeout(t);
      if (r.ok) {
        _mode = 'server';
        _apiBase = custom;
        return _mode;
      }
    } catch { /* fall through */ }
  }

  // On GitHub Pages static host without custom server URL -> instant local mode (no 404 in console!)
  if (location.hostname.endsWith('.github.io')) {
    _mode = 'local';
    _apiBase = '';
    return _mode;
  }

  // Probe same-origin Python server (localhost / Render / Railway)
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 2000);
    const r = await fetch('/api/health', { signal: ctl.signal });
    clearTimeout(t);
    if (r.ok) {
      const d = await r.json();
      if (d && d.ok) {
        _mode = 'server';
        _apiBase = '';
        return _mode;
      }
    }
  } catch { /* static fallback */ }

  _mode = 'local';
  _apiBase = '';
  return _mode;
}

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${_apiBase}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let data = {};
  try { data = await res.json(); } catch { data = {}; }
  if (!res.ok) {
    const err = new Error(data.error || `Server xatosi (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  catalog: () => (_mode === 'server' ? apiRequest('/api/catalog') : localApi.catalog()),
  login: (name, avatar) =>
    _mode === 'server'
      ? apiRequest('/api/auth/login', { method: 'POST', body: { name, avatar } })
      : localApi.login(name, avatar),
  profile: () => (_mode === 'server' ? apiRequest('/api/profile') : localApi.profile()),
  updateProfile: (payload) =>
    _mode === 'server'
      ? apiRequest('/api/profile', { method: 'PATCH', body: payload })
      : localApi.updateProfile(payload),
  buyItem: (item_id) =>
    _mode === 'server'
      ? apiRequest('/api/shop/buy', { method: 'POST', body: { item_id } })
      : localApi.buyItem(item_id),
  equipItem: (item_id) =>
    _mode === 'server'
      ? apiRequest('/api/shop/equip', { method: 'POST', body: { item_id } })
      : localApi.equipItem(item_id),
  leaderboard: (sort = 'level') =>
    _mode === 'server'
      ? apiRequest(`/api/leaderboard?sort=${encodeURIComponent(sort)}`)
      : localApi.leaderboard(sort),
  rewards: () => (_mode === 'server' ? apiRequest('/api/rewards') : localApi.rewards()),
  claimDaily: () =>
    _mode === 'server' ? apiRequest('/api/rewards/daily/claim', { method: 'POST' }) : localApi.claimDaily(),
  claimQuest: (quest_id) =>
    _mode === 'server'
      ? apiRequest('/api/rewards/quests/claim', { method: 'POST', body: { quest_id } })
      : localApi.claimQuest(quest_id),
  matchHistory: () => (_mode === 'server' ? apiRequest('/api/matches/history') : localApi.matchHistory()),
  activeMatch: () => (_mode === 'server' ? apiRequest('/api/matches/active') : localApi.activeMatch()),
  startMatch: (difficulty, player_color) =>
    _mode === 'server'
      ? apiRequest('/api/matches/start', { method: 'POST', body: { difficulty, player_color } })
      : localApi.startMatch(difficulty, player_color),
  sendMove: (matchId, move) =>
    _mode === 'server'
      ? apiRequest(`/api/matches/${encodeURIComponent(matchId)}/move`, { method: 'POST', body: { move } })
      : localApi.sendMove(matchId, move),
  finishMatch: (matchId, action) =>
    _mode === 'server'
      ? apiRequest(`/api/matches/${encodeURIComponent(matchId)}/finish`, { method: 'POST', body: { action } })
      : localApi.finishMatch(matchId, action),
  previewRoom: (code) => apiRequest(`/api/pvp/rooms/${encodeURIComponent(code)}`),
};
