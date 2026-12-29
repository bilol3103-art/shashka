// SHASHKA ARENA — Avtomatik qayta ulanuvchi WebSocket klienti (faqat backend mavjud bo'lganda ulanadi)

import { getMode, getServerBase, getToken } from './api.js';

export class PvPClient {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.authenticated = false;
    this.listeners = new Set();
    this.pendingQueue = [];
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.desiredRoom = null;
    this.manualClose = false;
  }

  onMessage(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(msg) {
    for (const fn of this.listeners) {
      try { fn(msg); } catch (e) { console.error(e); }
    }
  }

  getWsUrl() {
    const base = getServerBase();
    if (base) {
      return base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:') + '/ws';
    }
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }

  connect() {
    if (getMode() !== 'server') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.manualClose = false;
    const ws = new WebSocket(this.getWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      this.authenticated = false;
      const token = getToken();
      if (token) ws.send(JSON.stringify({ type: 'auth', token }));
      this.startPing();
      this.emit({ type: '_ws_open' });
    };

    ws.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.type === 'auth_ok') {
        this.authenticated = true;
        const q = this.pendingQueue.splice(0, this.pendingQueue.length);
        for (const item of q) this.send(item);
        if (this.desiredRoom) this.send({ type: 'join_room', code: this.desiredRoom });
      }
      this.emit(msg);
    };

    ws.onclose = () => {
      this.connected = false;
      this.authenticated = false;
      this.stopPing();
      this.emit({ type: '_ws_close' });
      if (!this.manualClose && getMode() === 'server') {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = setTimeout(() => this.connect(), 2500);
      }
    };

    ws.onerror = () => {};
  }

  startPing() {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, 20000);
  }

  stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  send(payload) {
    if (getMode() !== 'server') {
      this.emit({ type: 'error', message: 'Onlayn PvP uchun WebSocket server ulanmagan' });
      return false;
    }
    if (payload.type === 'join_room' && payload.code) {
      this.desiredRoom = String(payload.code).toUpperCase();
    } else if (payload.type === 'leave_room') {
      this.desiredRoom = null;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN && (this.authenticated || payload.type === 'auth' || payload.type === 'ping')) {
      this.ws.send(JSON.stringify(payload));
      return true;
    }
    this.pendingQueue.push(payload);
    this.connect();
    return false;
  }

  disconnect() {
    this.manualClose = true;
    this.desiredRoom = null;
    this.stopPing();
    clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
  }
}
