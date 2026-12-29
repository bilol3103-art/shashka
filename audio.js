// SHASHKA ARENA — Web Audio API ovoz effektlari va yumshoq fon musiqasi

class AudioManager {
  constructor() {
    this.ctx = null;
    this.soundOn = true;
    this.musicOn = false;
    this.musicTimer = null;
    this.musicStep = 0;
  }

  ensureCtx() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  applySettings(settings = {}) {
    this.soundOn = settings.sound !== false;
    const wantMusic = Boolean(settings.music);
    if (wantMusic !== this.musicOn) {
      this.musicOn = wantMusic;
      if (wantMusic) this.startMusic();
      else this.stopMusic();
    }
  }

  tone(freq, dur = 0.12, type = 'sine', vol = 0.08, delay = 0) {
    if (!this.soundOn) return;
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  click() { this.tone(620, 0.055, 'triangle', 0.045); }
  select() { this.tone(520, 0.07, 'sine', 0.05); }
  move() { this.tone(290, 0.09, 'triangle', 0.09); this.tone(180, 0.07, 'sine', 0.06, 0.03); }
  capture() {
    this.tone(420, 0.08, 'sawtooth', 0.05);
    this.tone(210, 0.14, 'triangle', 0.11, 0.04);
    this.tone(660, 0.09, 'sine', 0.05, 0.06);
  }
  promote() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.08, i * 0.07));
  }
  win() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.085, i * 0.085));
  }
  loss() {
    [392, 349, 311, 261].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.07, i * 0.11));
  }
  coin() {
    this.tone(988, 0.09, 'sine', 0.06);
    this.tone(1319, 0.16, 'sine', 0.065, 0.07);
  }
  levelUp() {
    [440, 554, 659, 880, 1108].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.09, i * 0.075));
  }
  error() {
    this.tone(210, 0.14, 'sawtooth', 0.05);
  }

  startMusic() {
    if (this.musicTimer) return;
    const notes = [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 392.0];
    this.musicTimer = setInterval(() => {
      if (!this.musicOn) return;
      const ctx = this.ensureCtx();
      if (!ctx || ctx.state !== 'running') return;
      const freq = notes[this.musicStep % notes.length];
      this.musicStep += 1;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.018, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.35);
    }, 1150);
  }

  stopMusic() {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const audio = new AudioManager();
