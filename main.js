'use strict';

// Mölkky Flow
// - PixiJS for rendering (procedural vector graphics)
// - Matter.js for physics
// - Web Audio API synth SFX (no assets)

// Used by index.html to show helpful boot errors (especially for file:// module restrictions).
window.__MOLKKY_BOOT_STATUS__ = 'loaded';

const { Engine, World, Bodies, Body, Events, Sleeping } = window.Matter;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const nowMs = () => performance.now();
const $id = (id) => document.getElementById(id);

const DEFAULT_SETTINGS = Object.freeze({
  particles: true,
  music: true,
  bouncyWalls: false,
  powerScalar: 1.0,
});

// 10-level campaign. Each level keeps core Mölkky scoring but adds constraints/tuning.
const LEVELS = Object.freeze([
  {
    id: 1,
    name: 'Warm‑Up',
    throwLimit: null,
    requireBank: false,
    requireNoOvershoot: false,
    wallRestitution: 0.22,
    pinRestitution: 0.18,
    skittleRestitution: 0.10,
    maxSpeed: 30,
    description: 'No limits. Get a feel for aiming and scoring.',
    objectives: ['Reach exactly 50.'],
    formation: ({ width, height }) => {
      const gapX = 44;
      const gapY = 50;
      const apexX = width * 0.5;
      const apexY = height * 0.24;
      const rows = [
        [1],
        [2, 3],
        [4, 5, 6],
        [7, 8, 9, 10],
        [11, 12],
      ];
      const out = [];
      let y = apexY;
      for (const row of rows) {
        const totalW = (row.length - 1) * gapX;
        for (let c = 0; c < row.length; c++) out.push({ id: row[c], x: apexX + (c * gapX - totalW / 2), y });
        y += gapY;
      }
      return out;
    },
    theme: { tint: 0xffffff, accent: 0x7cf7c0 },
  },
  {
    id: 2,
    name: 'Clean Hits',
    throwLimit: 18,
    requireBank: false,
    requireNoOvershoot: false,
    wallRestitution: 0.24,
    pinRestitution: 0.20,
    skittleRestitution: 0.10,
    maxSpeed: 30,
    description: 'Reach 50 within 18 throws.',
    objectives: ['Reach exactly 50.', 'Do it within 18 throws.'],
    formation: ({ width, height }) => {
      // Diamond-ish pack
      const cx = width * 0.5;
      const cy = height * 0.30;
      const gx = 42;
      const gy = 42;
      const pts = [
        [1, 0, -2],
        [2, -1, -1],
        [3, 1, -1],
        [4, -2, 0],
        [5, 0, 0],
        [6, 2, 0],
        [7, -1, 1],
        [8, 1, 1],
        [9, 0, 2],
        [10, -3, 1],
        [11, 3, 1],
        [12, 0, -1],
      ];
      return pts.map(([id, ix, iy]) => ({ id, x: cx + ix * gx, y: cy + iy * gy }));
    },
    theme: { tint: 0xeef6ff, accent: 0x58b4ff },
  },
  {
    id: 3,
    name: 'Tight Pack',
    throwLimit: 16,
    requireBank: false,
    requireNoOvershoot: false,
    wallRestitution: 0.24,
    pinRestitution: 0.20,
    skittleRestitution: 0.11,
    maxSpeed: 29,
    description: 'Tighter formation. Reach 50 within 16 throws.',
    objectives: ['Reach exactly 50.', 'Do it within 16 throws.'],
    formation: ({ width, height }) => {
      // Very tight triangle
      const gapX = 38;
      const gapY = 44;
      const apexX = width * 0.5;
      const apexY = height * 0.23;
      const rows = [
        [1],
        [2, 3],
        [4, 5, 6],
        [7, 8, 9, 10],
        [11, 12],
      ];
      const out = [];
      let y = apexY;
      for (const row of rows) {
        const totalW = (row.length - 1) * gapX;
        for (let c = 0; c < row.length; c++) out.push({ id: row[c], x: apexX + (c * gapX - totalW / 2), y });
        y += gapY;
      }
      return out;
    },
    theme: { tint: 0xfff7ee, accent: 0xffd27a },
  },
  {
    id: 4,
    name: 'Bank Shot',
    throwLimit: 16,
    requireBank: true,
    requireNoOvershoot: false,
    wallRestitution: 0.28,
    pinRestitution: 0.22,
    skittleRestitution: 0.11,
    maxSpeed: 29,
    description: 'You must score after at least one wall-bank throw.',
    objectives: ['Reach exactly 50.', 'Score after a bank shot (pin touches wall).', 'Within 16 throws.'],
    formation: ({ width, height }) => {
      // Offset rows (encourage angles)
      const cx = width * 0.5;
      const y0 = height * 0.22;
      const gx = 44;
      const gy = 48;
      const rows = [
        [1, 0],
        [2, -1],
        [3, 1],
        [4, -2],
        [5, 0],
        [6, 2],
        [7, -3],
        [8, -1],
        [9, 1],
        [10, 3],
        [11, -1],
        [12, 1],
      ];
      return rows.map(([id, ix], idx) => ({ id, x: cx + ix * gx, y: y0 + idx * (gy * 0.46) }));
    },
    theme: { tint: 0xf1fff6, accent: 0x7cf7c0 },
  },
  {
    id: 5,
    name: 'Low Power',
    throwLimit: 15,
    requireBank: false,
    requireNoOvershoot: false,
    wallRestitution: 0.24,
    pinRestitution: 0.20,
    skittleRestitution: 0.10,
    maxSpeed: 24,
    description: 'Lower max throw power. Reach 50 within 15 throws.',
    objectives: ['Reach exactly 50.', 'Lower max power.', 'Within 15 throws.'],
    formation: ({ width, height }) => {
      // Two clusters
      const leftX = width * 0.43;
      const rightX = width * 0.57;
      const y = height * 0.28;
      const g = 42;
      const idsL = [1, 2, 4, 7, 11, 5];
      const idsR = [3, 6, 10, 12, 9, 8];
      const out = [];
      for (let i = 0; i < idsL.length; i++) out.push({ id: idsL[i], x: leftX + ((i % 2) * g - g * 0.5), y: y + Math.floor(i / 2) * g });
      for (let i = 0; i < idsR.length; i++) out.push({ id: idsR[i], x: rightX + ((i % 2) * g - g * 0.5), y: y + Math.floor(i / 2) * g });
      return out;
    },
    theme: { tint: 0xf7f3ff, accent: 0xc9a6ff },
  },
  {
    id: 6,
    name: 'Bouncy Walls',
    throwLimit: 15,
    requireBank: true,
    requireNoOvershoot: false,
    wallRestitution: 0.36,
    pinRestitution: 0.28,
    skittleRestitution: 0.12,
    maxSpeed: 28,
    description: 'Walls are bouncier. A bank shot is required.',
    objectives: ['Reach exactly 50.', 'Must include a bank-shot score.', 'Within 15 throws.'],
    formation: ({ width, height }) => {
      // Ring around center (encourages ricochets)
      const cx = width * 0.5;
      const cy = height * 0.30;
      const rad = 92;
      const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
      const out = [];
      for (let i = 0; i < ids.length; i++) {
        const a = (i / ids.length) * Math.PI * 2;
        out.push({ id: ids[i], x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * (rad * 0.72) });
      }
      return out;
    },
    theme: { tint: 0xeaffff, accent: 0x4ef0ff },
  },
  {
    id: 7,
    name: 'Precision',
    throwLimit: 14,
    requireBank: false,
    requireNoOvershoot: true,
    wallRestitution: 0.24,
    pinRestitution: 0.20,
    skittleRestitution: 0.11,
    maxSpeed: 28,
    description: 'No overshoots allowed (don’t trigger 25). Reach 50 in 14 throws.',
    objectives: ['Reach exactly 50.', 'Overshoot is not allowed.', 'Within 14 throws.'],
    formation: ({ width, height }) => {
      // Wide spread (precision required)
      const cx = width * 0.5;
      const cy = height * 0.30;
      const pts = [
        [1, -2, -1],
        [2, 0, -1],
        [3, 2, -1],
        [4, -3, 0],
        [5, -1, 0],
        [6, 1, 0],
        [7, 3, 0],
        [8, -2, 1],
        [9, 0, 1],
        [10, 2, 1],
        [11, -1, 2],
        [12, 1, 2],
      ];
      return pts.map(([id, ix, iy]) => ({ id, x: cx + ix * 58, y: cy + iy * 54 }));
    },
    theme: { tint: 0xfff0f3, accent: 0xff6b6b },
  },
  {
    id: 8,
    name: 'Crowded',
    throwLimit: 13,
    requireBank: false,
    requireNoOvershoot: true,
    wallRestitution: 0.26,
    pinRestitution: 0.22,
    skittleRestitution: 0.12,
    maxSpeed: 27,
    description: 'Very tight formation. No overshoots. 13 throws.',
    objectives: ['Reach exactly 50.', 'Overshoot not allowed.', 'Within 13 throws.'],
    formation: ({ width, height }) => {
      // Compact hex-ish
      const cx = width * 0.5;
      const cy = height * 0.29;
      const g = 36;
      const pts = [
        [1, 0, -2],
        [2, -1, -1],
        [3, 1, -1],
        [4, -2, 0],
        [5, 0, 0],
        [6, 2, 0],
        [7, -1, 1],
        [8, 1, 1],
        [9, 0, 2],
        [10, -3, 0],
        [11, 3, 0],
        [12, 0, -1],
      ];
      return pts.map(([id, ix, iy]) => ({ id, x: cx + ix * g, y: cy + iy * g }));
    },
    theme: { tint: 0xf6fff1, accent: 0x9bff7a },
  },
  {
    id: 9,
    name: 'One‑Touch Bank',
    throwLimit: 12,
    requireBank: true,
    requireNoOvershoot: true,
    wallRestitution: 0.34,
    pinRestitution: 0.26,
    skittleRestitution: 0.12,
    maxSpeed: 27,
    description: 'Bank shot required, no overshoots, 12 throws.',
    objectives: ['Reach exactly 50.', 'Must include a bank-shot score.', 'Overshoot not allowed.', 'Within 12 throws.'],
    formation: ({ width, height }) => {
      // Diagonal line (bank angles)
      const x0 = width * 0.40;
      const y0 = height * 0.20;
      const dx = 26;
      const dy = 26;
      const ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
      return ids.map((id, i) => ({ id, x: x0 + i * dx, y: y0 + i * dy }));
    },
    theme: { tint: 0xeef1ff, accent: 0x8aa2ff },
  },
  {
    id: 10,
    name: 'Final Flow',
    throwLimit: 11,
    requireBank: true,
    requireNoOvershoot: true,
    wallRestitution: 0.38,
    pinRestitution: 0.30,
    skittleRestitution: 0.13,
    maxSpeed: 26,
    description: 'Toughest: bouncy banks + precision. 11 throws.',
    objectives: ['Reach exactly 50.', 'Bank-shot score required.', 'Overshoot not allowed.', 'Within 11 throws.'],
    formation: ({ width, height }) => {
      // “Crown” formation: arc + inner points
      const cx = width * 0.5;
      const cy = height * 0.30;
      const arcIds = [1, 2, 3, 4, 5, 6, 7];
      const innerIds = [8, 9, 10, 11, 12];
      const out = [];
      const rad = 120;
      for (let i = 0; i < arcIds.length; i++) {
        const a = lerp(-Math.PI * 0.92, -Math.PI * 0.08, i / (arcIds.length - 1));
        out.push({ id: arcIds[i], x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * (rad * 0.55) });
      }
      const g = 50;
      const inner = [
        [innerIds[0], -1, 0.35],
        [innerIds[1], 0, 0.55],
        [innerIds[2], 1, 0.35],
        [innerIds[3], -0.5, 1.1],
        [innerIds[4], 0.5, 1.1],
      ];
      for (const [id, ix, iy] of inner) out.push({ id, x: cx + ix * g, y: cy + iy * g });
      return out;
    },
    theme: { tint: 0xffffff, accent: 0x7cf7c0 },
  },
]);

class SoundManager {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ready = false;
    this._lastKnockAt = 0;

    this._bgm = {
      playing: false,
      tempo: 108,
      nextAt: 0,
      timer: null,
      parts: [],
      seed: (Math.random() * 1e9) | 0,
    };
    this._musicEnabled = true;
  }

  _ensure() {
    if (this.ready) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.6;
    this.master.connect(this.ctx.destination);
    this.ready = true;
  }

  resumeFromGesture() {
    this._ensure();
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().then(() => {
        if (this._musicEnabled) this.startBgm();
      });
    } else if (this._musicEnabled) {
      this.startBgm();
    }
  }

  _noiseBuffer(duration = 0.08) {
    const sr = this.ctx.sampleRate;
    const len = Math.max(1, Math.floor(sr * duration));
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    return buf;
  }

  playThrow(power01) {
    this._ensure();
    const t0 = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer(0.07);

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(900, t0);

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1800, t0);
    bp.Q.setValueAtTime(1.2, t0);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.32 * (0.55 + power01 * 0.6), t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);

    src.connect(hp);
    hp.connect(bp);
    bp.connect(g);
    g.connect(this.master);

    src.start(t0);
    src.stop(t0 + 0.11);
  }

  playKnock(intensity01) {
    this._ensure();
    const t0 = this.ctx.currentTime;
    const minGap = 0.018;
    if (t0 - this._lastKnockAt < minGap) return;
    this._lastKnockAt = t0;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc2.type = 'sine';
    const base = lerp(130, 280, intensity01);
    osc1.frequency.setValueAtTime(base, t0);
    osc2.frequency.setValueAtTime(base * 1.82, t0);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.22 * (0.25 + intensity01), t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08);

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1200, t0);

    osc1.connect(g);
    osc2.connect(g);
    g.connect(lp);
    lp.connect(this.master);

    osc1.start(t0);
    osc2.start(t0);
    osc1.stop(t0 + 0.09);
    osc2.stop(t0 + 0.09);
  }

  playWin() {
    this._ensure();
    const t0 = this.ctx.currentTime;

    const notes = [0, 4, 7, 12, 16, 19, 24]; // major-ish arpeggio degrees
    const root = 220;
    const step = 0.07;

    for (let i = 0; i < notes.length; i++) {
      const t = t0 + i * step;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(root * Math.pow(2, notes[i] / 12), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + 0.22);
    }
  }

  setMusicEnabled(enabled) {
    this._musicEnabled = !!enabled;
    if (!enabled) this.stopBgm();
    else if (this.ready && this.ctx.state === 'running') this.startBgm();
  }

  startBgm() {
    this._ensure();
    if (this._bgm.playing) return;
    if (this.ctx.state !== 'running') return;
    this._bgm.playing = true;
    this._bgm.tempo = 108;
    this._bgm.nextAt = this.ctx.currentTime + 0.05;

    // A small “one-of-a-kind” generative loop:
    // - Pentatonic-ish scale
    // - Deterministic pseudo-random melody per session seed
    // - Soft pad + pluck + sub pulse
    this._bgm.parts = [
      this._makeBgmPad(),
      this._makeBgmPluck(),
      this._makeBgmSub(),
    ];

    const tick = () => {
      if (!this._bgm.playing) return;
      const lookahead = 0.25;
      const step = (60 / this._bgm.tempo) / 2; // 8th-notes
      const tNow = this.ctx.currentTime;
      while (this._bgm.nextAt < tNow + lookahead) {
        for (const p of this._bgm.parts) p.schedule(this._bgm.nextAt, this._bgm);
        this._bgm.nextAt += step;
      }
      this._bgm.timer = window.setTimeout(tick, 50);
    };
    tick();
  }

  stopBgm() {
    if (!this._bgm.playing) return;
    this._bgm.playing = false;
    if (this._bgm.timer) window.clearTimeout(this._bgm.timer);
    this._bgm.timer = null;
    for (const p of this._bgm.parts) p.dispose?.();
    this._bgm.parts = [];
  }

  _rand(bgm) {
    // xorshift32
    let x = bgm.seed | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    bgm.seed = x | 0;
    return ((x >>> 0) % 1_000_000) / 1_000_000;
  }

  _makeBgmPad() {
    // One continuous pad with slow filter movement.
    const oscA = this.ctx.createOscillator();
    const oscB = this.ctx.createOscillator();
    oscA.type = 'sawtooth';
    oscB.type = 'triangle';
    const g = this.ctx.createGain();
    g.gain.value = 0.0;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 680;
    lp.Q.value = 0.6;
    oscA.connect(lp);
    oscB.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    oscA.start();
    oscB.start();

    const base = 110;
    oscA.frequency.value = base;
    oscB.frequency.value = base * 0.5;

    // Fade in quickly, then stay subtle.
    const t0 = this.ctx.currentTime;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.07, t0 + 0.6);

    return {
      schedule: (t, bgm) => {
        // Gentle filter wobble
        const wob = 520 + 240 * Math.sin(t * 0.9) + 80 * Math.sin(t * 0.37);
        lp.frequency.setValueAtTime(wob, t);
        const det = 1 + (Math.sin(t * 0.21) * 0.003);
        oscA.frequency.setValueAtTime(base * det, t);
        oscB.frequency.setValueAtTime(base * 0.5 * (2 - det), t);
        void bgm;
      },
      dispose: () => {
        const tn = this.ctx.currentTime;
        g.gain.cancelScheduledValues(tn);
        g.gain.setTargetAtTime(0.0001, tn, 0.08);
        window.setTimeout(() => {
          try { oscA.stop(); oscB.stop(); } catch {}
          oscA.disconnect(); oscB.disconnect(); lp.disconnect(); g.disconnect();
        }, 250);
      },
    };
  }

  _makeBgmPluck() {
    const g = this.ctx.createGain();
    g.gain.value = 0.0;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 220;
    hp.connect(g);
    g.connect(this.master);

    const scale = [0, 3, 5, 7, 10, 12, 15]; // minor pentatonic-ish
    const root = 220;
    let stepIndex = 0;

    return {
      schedule: (t, bgm) => {
        stepIndex++;
        // rhythmic gating: not every 8th note
        const r = this._rand(bgm);
        if (r < 0.55) return;

        const osc = this.ctx.createOscillator();
        osc.type = r > 0.88 ? 'square' : 'triangle';
        const note = scale[(Math.floor(this._rand(bgm) * scale.length) + stepIndex) % scale.length];
        const oct = this._rand(bgm) > 0.8 ? 2 : 1;
        const f = root * Math.pow(2, (note / 12) + (oct - 1));
        osc.frequency.setValueAtTime(f, t);

        const eg = this.ctx.createGain();
        eg.gain.setValueAtTime(0.0001, t);
        eg.gain.exponentialRampToValueAtTime(0.06 + this._rand(bgm) * 0.04, t + 0.01);
        eg.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);

        osc.connect(eg);
        eg.connect(hp);
        osc.start(t);
        osc.stop(t + 0.2);

        window.setTimeout(() => {
          osc.disconnect();
          eg.disconnect();
        }, 350);
      },
      dispose: () => {
        // shared nodes
        hp.disconnect();
        g.disconnect();
      },
    };
  }

  _makeBgmSub() {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const g = this.ctx.createGain();
    g.gain.value = 0.0;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 180;
    osc.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    osc.start();

    const root = 55;
    osc.frequency.value = root;
    let i = 0;

    return {
      schedule: (t, bgm) => {
        i++;
        // downbeat pulse every 4 8ths
        if (i % 4 !== 0) return;
        const drift = 1 + (this._rand(bgm) - 0.5) * 0.02;
        osc.frequency.setValueAtTime(root * drift, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.08, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      },
      dispose: () => {
        const tn = this.ctx.currentTime;
        g.gain.cancelScheduledValues(tn);
        g.gain.setTargetAtTime(0.0001, tn, 0.06);
        window.setTimeout(() => {
          try { osc.stop(); } catch {}
          osc.disconnect(); lp.disconnect(); g.disconnect();
        }, 220);
      },
    };
  }
}

class PhysicsWorld {
  constructor({ width, height, level, settings }) {
    this.level = level;
    this.settings = settings;
    this.engine = Engine.create({
      enableSleeping: true,
    });
    this.engine.positionIterations = 7;
    this.engine.velocityIterations = 5;
    this.world = this.engine.world;
    this.world.gravity.y = 0; // Top-down-ish view; "fallen" is represented by rotation, not gravity.

    // Top-down tuned "wood-ish" material. Level config overrides restitution.
    this.material = {
      friction: 0.35,
      frictionStatic: 0.12,
      frictionAir: 0.010,
      restitution: 0.08,
      density: 0.0055,
    };

    this.collision = {
      PIN: 0x0001,
      SKITTLE: 0x0002,
      WALL: 0x0004,
    };

    this.bounds = { width, height };
    this._walls = [];

    this.pin = null;
    this.skittles = [];
    this._startPose = null;

    this._buildBounds();
    this._buildBodies();
  }

  _buildBounds() {
    const { width, height } = this.bounds;
    const t = 80; // thickness outside viewport
    const bounce = clamp(
      (this.level?.wallRestitution ?? 0.24) * (this.settings?.bouncyWalls ? 1.25 : 1.0),
      0.05,
      0.55
    );
    const wallOpts = {
      isStatic: true,
      render: { visible: false },
      label: 'wall',
      restitution: bounce,
      friction: 0.06,
      frictionStatic: 0.0,
      collisionFilter: { category: this.collision.WALL, mask: this.collision.PIN | this.collision.SKITTLE },
    };
    const walls = [
      Bodies.rectangle(width / 2, -t / 2, width + t * 2, t, wallOpts),
      Bodies.rectangle(width / 2, height + t / 2, width + t * 2, t, wallOpts),
      Bodies.rectangle(-t / 2, height / 2, t, height + t * 2, wallOpts),
      Bodies.rectangle(width + t / 2, height / 2, t, height + t * 2, wallOpts),
    ];
    this._walls = walls;
    World.add(this.world, walls);
  }

  _buildBodies() {
    const { width, height } = this.bounds;
    const level = this.level || LEVELS[0];

    // Thrower: circular "ball" (requested wall reflection/bounce feel).
    const ballR = 18;
    this.pin = Bodies.circle(width * 0.5, height * 0.82, ballR, {
      ...this.material,
      friction: 0.12,
      frictionStatic: 0.04,
      frictionAir: 0.004,
      density: 0.0080,
      restitution: level.pinRestitution ?? 0.20,
      label: 'pin',
      collisionFilter: {
        category: this.collision.PIN,
        mask: this.collision.SKITTLE | this.collision.WALL,
      },
    });
    World.add(this.world, this.pin);

    // Skittles: 12 circular "pins" (requested) with numeric ids.
    // Formation can vary per level via level.formation().
    const skR = 18;
    const formation =
      (typeof level.formation === 'function' ? level.formation({ width, height }) : null) || this._defaultFormation({ width, height });

    const bodies = [];
    for (const p of formation) {
      const body = Bodies.circle(p.x, p.y, skR, {
        ...this.material,
        restitution: level.skittleRestitution ?? 0.10,
        friction: 0.40,
        frictionStatic: 0.14,
        label: 'skittle',
        collisionFilter: {
          category: this.collision.SKITTLE,
          mask: this.collision.PIN | this.collision.SKITTLE | this.collision.WALL,
        },
      });
      body.skittleId = p.id;
      bodies.push(body);
    }

    this.skittles = bodies;
    World.add(this.world, bodies);

    this._captureStartPose();
  }

  _captureStartPose() {
    this._startPose = {
      pin: {
        x: this.pin.position.x,
        y: this.pin.position.y,
        angle: this.pin.angle,
      },
      skittles: this.skittles.map((b) => ({
        id: b.skittleId,
        x: b.position.x,
        y: b.position.y,
        angle: b.angle,
      })),
    };
  }

  resize({ width, height }) {
    // Rebuild bounds only (bodies remain in virtual space; renderer scales).
    // Keeping physics in a fixed virtual resolution avoids recalculating formations.
    this.bounds = { width, height };
  }

  resetBodies() {
    // Reset pin and skittles to original positions & sleep them.
    const pose = this._startPose;
    Body.setPosition(this.pin, { x: pose.pin.x, y: pose.pin.y });
    Body.setAngle(this.pin, pose.pin.angle);
    Body.setVelocity(this.pin, { x: 0, y: 0 });
    Body.setAngularVelocity(this.pin, 0);
    Sleeping.set(this.pin, false);

    for (const p of pose.skittles) {
      const b = this.skittles.find((s) => s.skittleId === p.id);
      Body.setPosition(b, { x: p.x, y: p.y });
      Body.setAngle(b, p.angle);
      Body.setVelocity(b, { x: 0, y: 0 });
      Body.setAngularVelocity(b, 0);
      Sleeping.set(b, false);
    }
  }

  throwPin(velVec) {
    // For a responsive "throw" we set velocity directly (impulse-like).
    Sleeping.set(this.pin, false);
    Body.setVelocity(this.pin, { x: velVec.x, y: velVec.y });
    Body.setAngularVelocity(this.pin, 0);
  }

  update(dtMs) {
    Engine.update(this.engine, dtMs);
  }

  getAllBodiesSleeping() {
    const bodies = [this.pin, ...this.skittles];
    for (const b of bodies) if (!b.isSleeping) return false;
    return true;
  }

  getFallenSkittles() {
    // With circular skittles, treat "fallen" as being displaced from the start pose.
    const pose = this._startPose;
    const fallen = [];
    for (const b of this.skittles) {
      const start = pose.skittles.find((p) => p.id === b.skittleId);
      const dx = b.position.x - start.x;
      const dy = b.position.y - start.y;
      const dist = Math.hypot(dx, dy);
      const displaced = dist > 22;
      if (displaced) fallen.push(b);
    }
    return fallen;
  }

  _defaultFormation({ width, height }) {
    const gapX = 44;
    const gapY = 50;
    const apexX = width * 0.5;
    const apexY = height * 0.24;
    const rows = [
      [1],
      [2, 3],
      [4, 5, 6],
      [7, 8, 9, 10],
      [11, 12],
    ];
    const out = [];
    let y = apexY;
    for (const row of rows) {
      const totalW = (row.length - 1) * gapX;
      for (let c = 0; c < row.length; c++) out.push({ id: row[c], x: apexX + (c * gapX - totalW / 2), y });
      y += gapY;
    }
    return out;
  }

  destroy() {
    // Clear Matter world/engine to avoid leaking bodies across levels.
    World.clear(this.world, false);
    Engine.clear(this.engine);
  }
}

class ParticleSystem {
  constructor(app, parent) {
    this.app = app;
    this.parent = parent;
    this.enabled = true;
    this._pool = [];
    this._active = [];
    this._tex = this._makeDotTexture(10);
    this._ringTex = this._makeRingTexture(64);
    this._ringPool = [];
    this._rings = [];

    const max = 140;
    for (let i = 0; i < max; i++) {
      const s = new window.PIXI.Sprite(this._tex);
      s.anchor.set(0.5);
      s.visible = false;
      s.alpha = 0;
      parent.addChild(s);
      this._pool.push(s);
    }

    const ringMax = 36;
    for (let i = 0; i < ringMax; i++) {
      const r = new window.PIXI.Sprite(this._ringTex);
      r.anchor.set(0.5);
      r.visible = false;
      r.alpha = 0;
      parent.addChild(r);
      this._ringPool.push(r);
    }
  }

  _makeDotTexture(size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const r = size / 2;
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(r, r, r, 0, Math.PI * 2);
    ctx.fill();
    return window.PIXI.Texture.from(c);
  }

  _makeRingTexture(size) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const r = size / 2;
    ctx.strokeStyle = 'rgba(124,247,192,0.85)';
    ctx.lineWidth = Math.max(2, Math.floor(size * 0.06));
    ctx.beginPath();
    ctx.arc(r, r, r * 0.36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = Math.max(1, Math.floor(size * 0.03));
    ctx.beginPath();
    ctx.arc(r, r, r * 0.50, 0, Math.PI * 2);
    ctx.stroke();
    return window.PIXI.Texture.from(c);
  }

  setEnabled(v) {
    this.enabled = !!v;
    if (!this.enabled) {
      for (const a of this._active) {
        a.sprite.visible = false;
      }
      this._active.length = 0;
      for (const r of this._rings) r.sprite.visible = false;
      this._rings.length = 0;
    }
  }

  emit(x, y, intensity01) {
    if (!this.enabled) return;
    const count = Math.floor(4 + intensity01 * 10);
    const speed = lerp(30, 150, intensity01);
    for (let i = 0; i < count; i++) {
      const sprite = this._pool.pop();
      if (!sprite) break;
      const ang = Math.random() * Math.PI * 2;
      const sp = speed * (0.35 + Math.random() * 0.75);
      const vx = Math.cos(ang) * sp;
      const vy = Math.sin(ang) * sp;
      const ttl = lerp(180, 420, Math.random());
      sprite.position.set(x, y);
      sprite.alpha = 0.75;
      sprite.scale.set(lerp(0.22, 0.6, Math.random()) * (0.6 + intensity01 * 0.6));
      sprite.visible = true;
      this._active.push({ sprite, vx, vy, age: 0, ttl });
    }

    if (intensity01 >= 0.22) {
      const ring = this._ringPool.pop();
      if (ring) {
        ring.position.set(x, y);
        ring.rotation = Math.random() * Math.PI * 2;
        ring.alpha = 0.65;
        ring.scale.set(lerp(0.35, 0.65, intensity01));
        ring.visible = true;
        this._rings.push({ sprite: ring, age: 0, ttl: lerp(180, 360, intensity01) });
      }
    }
  }

  update(dtMs) {
    if (!this.enabled) return;
    for (let i = this._active.length - 1; i >= 0; i--) {
      const p = this._active[i];
      p.age += dtMs;
      const t = p.age / p.ttl;
      p.sprite.x += (p.vx * dtMs) / 1000;
      p.sprite.y += (p.vy * dtMs) / 1000;
      p.vx *= Math.pow(0.001, dtMs / 1000); // heavy damping
      p.vy *= Math.pow(0.001, dtMs / 1000);
      p.sprite.alpha = (1 - t) * 0.65;
      if (t >= 1) {
        p.sprite.visible = false;
        this._pool.push(p.sprite);
        this._active.splice(i, 1);
      }
    }

    for (let i = this._rings.length - 1; i >= 0; i--) {
      const r = this._rings[i];
      r.age += dtMs;
      const t = r.age / r.ttl;
      r.sprite.alpha = (1 - t) * 0.55;
      r.sprite.scale.set(r.sprite.scale.x + dtMs * 0.0009, r.sprite.scale.y + dtMs * 0.0009);
      if (t >= 1) {
        r.sprite.visible = false;
        this._ringPool.push(r.sprite);
        this._rings.splice(i, 1);
      }
    }
  }
}

class Renderer {
  constructor({ mountEl, width, height }) {
    this.mountEl = mountEl;
    this.virtual = { width, height };

    this.app = new window.PIXI.Application({
      width,
      height,
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      backgroundAlpha: 0,
      powerPreference: 'high-performance',
    });
    this.app.ticker.maxFPS = 60;
    this.app.ticker.minFPS = 60;

    this.mountEl.appendChild(this.app.view);

    this.stage = this.app.stage;
    this.worldLayer = new window.PIXI.Container();
    this.fxLayer = new window.PIXI.Container();
    this.uiLayer = new window.PIXI.Container();
    this.stage.addChild(this.worldLayer, this.fxLayer, this.uiLayer);

    this._buildCourt();
    this._buildAimGizmos();
    this._buildWallFlash();

    this.pinGfx = null;
    this.skittleGfx = new Map(); // skittleId -> {g, text}

    this.particles = new ParticleSystem(this.app, this.fxLayer);

    this._courtTint = 0xffffff;
    this._pulses = [];
    this._banner = this._buildBanner();
  }

  _colorForId(id) {
    // Slight hue variation per skittle for a more polished "set" look.
    // Returns [fill, accent] as hex numbers.
    const t = (id - 1) / 11;
    const hue = lerp(140, 185, t);
    const toHex = (h, s, l) => {
      // HSL to RGB (0..1) then to hex.
      const c = (1 - Math.abs(2 * l - 1)) * s;
      const hp = h / 60;
      const x = c * (1 - Math.abs((hp % 2) - 1));
      let r = 0, g = 0, b = 0;
      if (hp >= 0 && hp < 1) [r, g, b] = [c, x, 0];
      else if (hp < 2) [r, g, b] = [x, c, 0];
      else if (hp < 3) [r, g, b] = [0, c, x];
      else if (hp < 4) [r, g, b] = [0, x, c];
      else if (hp < 5) [r, g, b] = [x, 0, c];
      else [r, g, b] = [c, 0, x];
      const m = l - c / 2;
      r = r + m; g = g + m; b = b + m;
      const R = Math.round(clamp(r, 0, 1) * 255);
      const G = Math.round(clamp(g, 0, 1) * 255);
      const B = Math.round(clamp(b, 0, 1) * 255);
      return (R << 16) | (G << 8) | B;
    };
    const fill = toHex(hue, 0.65, 0.60);
    const accent = toHex(hue, 0.80, 0.72);
    return [fill, accent];
  }

  _buildCourt() {
    const { width, height } = this.virtual;
    this.court = new window.PIXI.Sprite(this._makeCourtTexture(420, 240));
    this.court.width = width;
    this.court.height = height;
    this.court.alpha = 0.98;
    this.worldLayer.addChild(this.court);

    const vignette = new window.PIXI.Graphics();
    vignette.beginFill(0x000000, 0.18);
    vignette.drawRect(0, 0, width, height);
    vignette.endFill();
    vignette.blendMode = window.PIXI.BLEND_MODES.MULTIPLY;
    this.worldLayer.addChild(vignette);

    const border = new window.PIXI.Graphics();
    border.lineStyle(2, 0xffffff, 0.12, 0.5);
    border.drawRoundedRect(12, 12, width - 24, height - 24, 18);
    this.worldLayer.addChild(border);

    // Inner rail highlight (helps read wall bounces)
    const rails = new window.PIXI.Graphics();
    rails.lineStyle(10, 0x000000, 0.18, 0.5);
    rails.drawRoundedRect(22, 22, width - 44, height - 44, 14);
    rails.lineStyle(2, 0x7cf7c0, 0.08, 0.5);
    rails.drawRoundedRect(22, 22, width - 44, height - 44, 14);
    this.worldLayer.addChild(rails);

    // Subtle direction marker
    const marker = new window.PIXI.Graphics();
    marker.beginFill(0x58b4ff, 0.06);
    marker.drawRoundedRect(width / 2 - 86, height * 0.72, 172, 34, 12);
    marker.endFill();
    marker.lineStyle(2, 0x58b4ff, 0.10, 0.5);
    marker.moveTo(width / 2 - 58, height * 0.72 + 17);
    marker.lineTo(width / 2 + 58, height * 0.72 + 17);
    marker.moveTo(width / 2 + 58, height * 0.72 + 17);
    marker.lineTo(width / 2 + 44, height * 0.72 + 9);
    marker.moveTo(width / 2 + 58, height * 0.72 + 17);
    marker.lineTo(width / 2 + 44, height * 0.72 + 25);
    this.worldLayer.addChild(marker);
  }

  _makeCourtTexture(w, h) {
    // Small procedural wood-ish canvas: noisy horizontal bands + subtle vignette.
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { alpha: true });

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#2b2a25');
    grad.addColorStop(0.55, '#1e1d1a');
    grad.addColorStop(1, '#171614');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Grain
    for (let y = 0; y < h; y++) {
      const a = 0.10 + Math.random() * 0.06;
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillRect(0, y, w, 1);
      // darker streaks
      if (Math.random() < 0.08) {
        ctx.fillStyle = `rgba(0,0,0,${0.10 + Math.random() * 0.10})`;
        ctx.fillRect(0, y, w, 1);
      }
      // occasional lighter plank highlight
      if (Math.random() < 0.02) {
        ctx.fillStyle = `rgba(124,247,192,${0.02 + Math.random() * 0.03})`;
        ctx.fillRect(0, y, w, 2);
      }
    }

    // Plank separators
    const plankCount = 7;
    for (let i = 1; i < plankCount; i++) {
      const x = Math.floor((i * w) / plankCount + (Math.random() * 6 - 3));
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(x, 0, 1, h);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.fillRect(x + 1, 0, 1, h);
    }

    // Subtle diagonal lighting
    const g2 = ctx.createLinearGradient(0, 0, w, h);
    g2.addColorStop(0, 'rgba(88,180,255,0.06)');
    g2.addColorStop(1, 'rgba(0,0,0,0.10)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    return window.PIXI.Texture.from(c);
  }

  _buildAimGizmos() {
    this.aimLine = new window.PIXI.Graphics();
    this.aimLine.visible = false;
    this.uiLayer.addChild(this.aimLine);

    this.powerRing = new window.PIXI.Graphics();
    this.powerRing.visible = false;
    this.uiLayer.addChild(this.powerRing);
  }

  _buildWallFlash() {
    this.wallFlash = new window.PIXI.Graphics();
    this.wallFlash.visible = false;
    this.uiLayer.addChild(this.wallFlash);
    this._wallFlashT = 0;
  }

  _buildBanner() {
    const c = new window.PIXI.Container();
    c.visible = false;
    c.alpha = 0;
    const bg = new window.PIXI.Graphics();
    bg.beginFill(0x000000, 0.35);
    bg.drawRoundedRect(-220, -26, 440, 52, 16);
    bg.endFill();
    bg.lineStyle(2, 0x7cf7c0, 0.18, 0.5);
    bg.drawRoundedRect(-220, -26, 440, 52, 16);
    const t = new window.PIXI.Text('Level', {
      fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial',
      fontSize: 16,
      fill: 0xffffff,
      fontWeight: '800',
    });
    t.anchor.set(0.5);
    c.addChild(bg, t);
    c._bg = bg;
    c._text = t;
    c.position.set(this.virtual.width / 2, 60);
    this.uiLayer.addChild(c);
    return c;
  }

  showBanner(text) {
    const b = this._banner;
    if (!b) return;
    b._text.text = text;
    b.visible = true;
    b.alpha = 0;
    b.scale.set(0.96);
    this._pulses.push({ type: 'banner', t: 0 });
  }

  pulseDisplay(displayObject, intensity01) {
    if (!displayObject) return;
    this._pulses.push({ type: 'pulse', obj: displayObject, t: 0, amp: lerp(0.03, 0.12, intensity01) });
  }

  updateFx(dtMs) {
    for (let i = this._pulses.length - 1; i >= 0; i--) {
      const p = this._pulses[i];
      p.t += dtMs;
      if (p.type === 'pulse') {
        const t = p.t / 220;
        const k = Math.sin(Math.min(1, t) * Math.PI);
        const s = 1 + p.amp * k;
        p.obj.scale.set(s);
        if (t >= 1) {
          p.obj.scale.set(1);
          this._pulses.splice(i, 1);
        }
      } else if (p.type === 'banner') {
        const t = p.t;
        // 0-250ms in, 900ms hold, 300ms out
        const inT = clamp(t / 250, 0, 1);
        const outT = clamp((t - 1150) / 300, 0, 1);
        const a = (inT * (1 - outT)) * 1.0;
        this._banner.alpha = a;
        this._banner.scale.set(lerp(0.96, 1.0, inT));
        if (t >= 1450) {
          this._banner.visible = false;
          this._pulses.splice(i, 1);
        }
      }
    }
  }

  ensureBodies(physics) {
    if (!this.pinGfx) this.pinGfx = this._createPinGfx();
    if (!this.worldLayer.children.includes(this.pinGfx)) this.worldLayer.addChild(this.pinGfx);

    for (const b of physics.skittles) {
      if (!this.skittleGfx.has(b.skittleId)) {
        const node = this._createSkittleGfx(b.skittleId);
        this.skittleGfx.set(b.skittleId, node);
        this.worldLayer.addChild(node.container);
      }
    }
  }

  _createPinGfx() {
    const g = new window.PIXI.Graphics();
    // Shadow under ball
    const shadow = new window.PIXI.Graphics();
    shadow.beginFill(0x000000, 0.18);
    shadow.drawEllipse(2, 18, 18, 9);
    shadow.endFill();
    shadow.zIndex = -1;
    g.addChild(shadow);

    // Body (circular)
    g.lineStyle(2, 0xffffff, 0.28, 0.5);
    g.beginFill(0x58b4ff, 1);
    g.drawCircle(0, 0, 18);
    g.endFill();

    // Highlights
    const capTop = new window.PIXI.Graphics();
    capTop.beginFill(0xffffff, 0.12);
    capTop.drawEllipse(-3, -7, 10, 6);
    capTop.endFill();
    g.addChild(capTop);
    const capBot = new window.PIXI.Graphics();
    capBot.beginFill(0x0b1020, 0.14);
    capBot.drawEllipse(4, 8, 10, 6);
    capBot.endFill();
    g.addChild(capBot);

    const stripe = new window.PIXI.Graphics();
    stripe.beginFill(0x0b1020, 0.22);
    stripe.drawRoundedRect(-5, -12, 10, 24, 6);
    stripe.endFill();
    g.addChild(stripe);

    // Edge highlight
    const edge = new window.PIXI.Graphics();
    edge.beginFill(0xffffff, 0.10);
    edge.drawEllipse(-6, 0, 4, 14);
    edge.endFill();
    g.addChild(edge);

    return g;
  }

  _createSkittleGfx(id) {
    const container = new window.PIXI.Container();
    container.sortableChildren = true;

    // Shadow (under the skittle)
    const shadow = new window.PIXI.Graphics();
    shadow.beginFill(0x000000, 0.18);
    shadow.drawEllipse(2, 20, 18, 10);
    shadow.endFill();
    shadow.zIndex = 0;
    container.addChild(shadow);

    const g = new window.PIXI.Graphics();
    const [fill, accent] = this._colorForId(id);
    // Circular pin style
    g.lineStyle(2, 0xffffff, 0.22, 0.5);
    g.beginFill(fill, 0.95);
    g.drawCircle(0, 0, 18);
    g.endFill();
    g.zIndex = 1;

    // Inner badge
    const badge = new window.PIXI.Graphics();
    badge.beginFill(0x0b1020, 0.32);
    badge.drawCircle(0, 0, 12);
    badge.endFill();
    g.addChild(badge);

    // Highlight strip for a more "glossy" feel
    const highlight = new window.PIXI.Graphics();
    highlight.beginFill(0xffffff, 0.10);
    highlight.drawRoundedRect(-10, -13, 7, 26, 6);
    highlight.endFill();
    g.addChild(highlight);

    // Rim glow
    const cap = new window.PIXI.Graphics();
    cap.beginFill(accent, 0.20);
    cap.drawCircle(0, 0, 18);
    cap.endFill();
    g.addChild(cap);

    const text = new window.PIXI.Text(String(id), {
      fontFamily: 'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Arial',
      fontSize: 14,
      fill: 0xffffff,
      fontWeight: '700',
    });
    text.anchor.set(0.5);
    text.y = 0.5;
    text.zIndex = 2;
    container.addChild(g, text);
    return { container, g, text };
  }

  syncFromPhysics(physics) {
    // Pin
    this.pinGfx.position.set(physics.pin.position.x, physics.pin.position.y);
    this.pinGfx.rotation = physics.pin.angle;

    // Skittles
    for (const b of physics.skittles) {
      const node = this.skittleGfx.get(b.skittleId);
      if (!node) continue;
      node.container.position.set(b.position.x, b.position.y);
      node.container.rotation = b.angle;

      // Visual feedback: dim when sleeping
      const sleepAlpha = b.isSleeping ? 0.70 : 0.92;
      node.g.alpha = sleepAlpha;
      node.text.alpha = b.isSleeping ? 0.9 : 1;
    }
  }

  emitImpact({ x, y, intensity01 }) {
    this.particles.emit(x, y, intensity01);
  }

  setAimGizmo({ visible, from, to, power01 }) {
    this.aimLine.visible = visible;
    this.powerRing.visible = visible;
    if (!visible) return;

    // Aim prediction with one wall reflection:
    // we intersect the ray with the inner play rect and reflect once.
    const pad = 28;
    const rect = { minX: pad, minY: pad, maxX: this.virtual.width - pad, maxY: this.virtual.height - pad };
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const len = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / len;
    const uy = dy / len;

    const first = this._rayToRect(from.x, from.y, ux, uy, rect);
    const maxDist = 320 + power01 * 260;

    let p1x = from.x + ux * Math.min(maxDist, first?.t ?? maxDist);
    let p1y = from.y + uy * Math.min(maxDist, first?.t ?? maxDist);
    let p2x = null;
    let p2y = null;

    if (first && first.t < maxDist - 20) {
      // reflect direction
      const nx = first.nx;
      const ny = first.ny;
      const dot = ux * nx + uy * ny;
      const rx = ux - 2 * dot * nx;
      const ry = uy - 2 * dot * ny;
      const rem = maxDist - first.t;
      p1x = first.x;
      p1y = first.y;
      p2x = p1x + rx * rem;
      p2y = p1y + ry * rem;
    }

    this.aimLine.clear();
    this.aimLine.lineStyle(3, 0xffffff, 0.10 + power01 * 0.55, 0.5, true);
    this.aimLine.moveTo(from.x, from.y);
    this.aimLine.lineTo(p1x, p1y);
    if (p2x != null) {
      this.aimLine.lineStyle(3, 0x7cf7c0, 0.10 + power01 * 0.40, 0.5, true);
      this.aimLine.lineTo(p2x, p2y);
    }

    // Aiming arrow head
    const head = 10 + power01 * 10;
    const px = -uy;
    const py = ux;
    const hx = p1x;
    const hy = p1y;
    const ax = hx - ux * head + px * (head * 0.55);
    const ay = hy - uy * head + py * (head * 0.55);
    const bx = hx - ux * head - px * (head * 0.55);
    const by = hy - uy * head - py * (head * 0.55);
    this.aimLine.beginFill(0x7cf7c0, 0.22 + power01 * 0.35);
    this.aimLine.drawPolygon([hx, hy, ax, ay, bx, by]);
    this.aimLine.endFill();

    this.powerRing.clear();
    this.powerRing.lineStyle(2, 0x7cf7c0, 0.22 + power01 * 0.5, 0.5, true);
    this.powerRing.drawCircle(from.x, from.y, 16 + power01 * 16);
  }

  _rayToRect(ox, oy, dx, dy, rect) {
    // Returns earliest intersection with axis-aligned rect bounds in direction (dx,dy),
    // along with an outward normal for reflection.
    let bestT = Infinity;
    let hit = null;
    const eps = 1e-6;
    if (Math.abs(dx) > eps) {
      const tx1 = (rect.minX - ox) / dx;
      const y1 = oy + dy * tx1;
      if (tx1 > 0 && y1 >= rect.minY && y1 <= rect.maxY && tx1 < bestT) {
        bestT = tx1;
        hit = { t: tx1, x: rect.minX, y: y1, nx: -1, ny: 0 };
      }
      const tx2 = (rect.maxX - ox) / dx;
      const y2 = oy + dy * tx2;
      if (tx2 > 0 && y2 >= rect.minY && y2 <= rect.maxY && tx2 < bestT) {
        bestT = tx2;
        hit = { t: tx2, x: rect.maxX, y: y2, nx: 1, ny: 0 };
      }
    }
    if (Math.abs(dy) > eps) {
      const ty1 = (rect.minY - oy) / dy;
      const x1 = ox + dx * ty1;
      if (ty1 > 0 && x1 >= rect.minX && x1 <= rect.maxX && ty1 < bestT) {
        bestT = ty1;
        hit = { t: ty1, x: x1, y: rect.minY, nx: 0, ny: -1 };
      }
      const ty2 = (rect.maxY - oy) / dy;
      const x2 = ox + dx * ty2;
      if (ty2 > 0 && x2 >= rect.minX && x2 <= rect.maxX && ty2 < bestT) {
        bestT = ty2;
        hit = { t: ty2, x: x2, y: rect.maxY, nx: 0, ny: 1 };
      }
    }
    return hit;
  }

  flashWallImpact({ x, y, nx, ny, intensity01 }) {
    // Draw a short reflective streak on the wall when the pin bounces.
    this._wallFlashT = 1.0;
    const len = 52 + intensity01 * 70;
    const tx = -ny;
    const ty = nx;
    const x1 = x - tx * len * 0.5;
    const y1 = y - ty * len * 0.5;
    const x2 = x + tx * len * 0.5;
    const y2 = y + ty * len * 0.5;
    this.wallFlash.clear();
    this.wallFlash.lineStyle(10, 0xffffff, 0.10 + intensity01 * 0.22, 0.5, true);
    this.wallFlash.moveTo(x1, y1);
    this.wallFlash.lineTo(x2, y2);
    this.wallFlash.lineStyle(3, 0x7cf7c0, 0.12 + intensity01 * 0.30, 0.5, true);
    this.wallFlash.moveTo(x1, y1);
    this.wallFlash.lineTo(x2, y2);
    this.wallFlash.visible = true;
  }

  setTheme(level) {
    const tint = level?.theme?.tint ?? 0xffffff;
    this._courtTint = tint;
    if (this.court) this.court.tint = tint;
  }

  resizeToFit() {
    // Maintain virtual aspect ratio by resizing renderer to match mount size,
    // then scaling stage to fit (letterbox).
    const { width: vw, height: vh } = this.virtual;
    const rect = this.mountEl.getBoundingClientRect();
    const w = Math.max(2, Math.floor(rect.width));
    const h = Math.max(2, Math.floor(rect.height));
    this.app.renderer.resize(w, h);
    const s = Math.min(w / vw, h / vh);
    this.stage.scale.set(s);
    this.stage.position.set((w - vw * s) / 2, (h - vh * s) / 2);
  }
}

class InputHandler {
  constructor({ renderer, physics, sound, onThrow, canDrag, getTuning }) {
    this.renderer = renderer;
    this.physics = physics;
    this.sound = sound;
    this.onThrow = onThrow;
    this.canDrag = canDrag;
    this.getTuning = getTuning;

    this.dragging = false;
    this.pointerId = null;
    this.dragFrom = { x: 0, y: 0 };
    this.dragTo = { x: 0, y: 0 };

    // Max force tuned to avoid instability in Matter.js (force units are small).
    // Drag distance controls speed directly (more intuitive than raw force).
    this.maxDragPx = 260;
    this.baseMaxSpeed = 26; // fallback, overridden by level tuning

    this._onDown = (e) => this._handleDown(e);
    this._onMove = (e) => this._handleMove(e);
    this._onUp = (e) => this._handleUp(e);
  }

  attach() {
    const canvas = this.renderer.app.view;
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', this._onDown);
    window.addEventListener('pointermove', this._onMove, { passive: false });
    window.addEventListener('pointerup', this._onUp);
    window.addEventListener('pointercancel', this._onUp);
  }

  detach() {
    const canvas = this.renderer.app.view;
    canvas.removeEventListener('pointerdown', this._onDown);
    window.removeEventListener('pointermove', this._onMove);
    window.removeEventListener('pointerup', this._onUp);
    window.removeEventListener('pointercancel', this._onUp);
  }

  setPhysics(physics) {
    this.physics = physics;
  }

  _eventToWorld(e) {
    const rect = this.renderer.app.view.getBoundingClientRect();
    const x = (e.clientX - rect.left);
    const y = (e.clientY - rect.top);
    // inverse stage transform
    const s = this.renderer.stage.scale.x || 1;
    const wx = (x - this.renderer.stage.position.x) / s;
    const wy = (y - this.renderer.stage.position.y) / s;
    return { x: wx, y: wy };
  }

  _handleDown(e) {
    // Resume audio context on any interaction (browser policy).
    this.sound.resumeFromGesture();
    if (!this.canDrag()) return;
    if (this.dragging) return;
    const p = this._eventToWorld(e);

    // Only allow aiming when grabbing near the pin (so it feels like "controlling" the thrower).
    const px = this.physics.pin.position.x;
    const py = this.physics.pin.position.y;
    if (Math.hypot(p.x - px, p.y - py) > 120) return;

    this.dragging = true;
    this.pointerId = e.pointerId;
    this.dragFrom = { x: this.physics.pin.position.x, y: this.physics.pin.position.y };
    this.dragTo = p;
    this._updateGizmo();
  }

  _handleMove(e) {
    if (!this.dragging) return;
    if (this.pointerId !== e.pointerId) return;
    e.preventDefault();
    this.dragTo = this._eventToWorld(e);
    this._updateGizmo();
  }

  _handleUp(e) {
    if (!this.dragging) return;
    if (this.pointerId !== e.pointerId) return;
    this.dragging = false;
    this.pointerId = null;
    const { vel, power01 } = this._computeThrow();
    this.renderer.setAimGizmo({ visible: false, from: this.dragFrom, to: this.dragTo, power01 });
    if (power01 > 0.02) {
      this.sound.playThrow(power01);
      this.onThrow(vel, power01);
    }
  }

  _computeThrow() {
    // Drag-to-aim:
    // - vector from pin -> pointer indicates aim direction
    // - release applies velocity towards pointer with magnitude based on drag length
    const dx = this.dragTo.x - this.dragFrom.x;
    const dy = this.dragTo.y - this.dragFrom.y;
    const d = Math.hypot(dx, dy);
    const clamped = clamp(d, 0, this.maxDragPx);
    const power01 = clamped / this.maxDragPx;

    const len = Math.max(1e-6, d);
    const ux = dx / len;
    const uy = dy / len;

    // A tiny base speed helps "tap throws" still move.
    const tuning = this.getTuning ? this.getTuning() : null;
    const maxSpeed = tuning?.maxSpeed ?? this.baseMaxSpeed;
    const powerScalar = clamp(tuning?.powerScalar ?? 1.0, 0.5, 1.6);
    const speed = lerp(2.0, maxSpeed, power01) * powerScalar;
    const vel = { x: ux * speed, y: uy * speed };
    return { vel, power01 };
  }

  _updateGizmo() {
    const dx = this.dragTo.x - this.dragFrom.x;
    const dy = this.dragTo.y - this.dragFrom.y;
    const d = Math.hypot(dx, dy);
    const power01 = clamp(d / this.maxDragPx, 0, 1);
    this.renderer.setAimGizmo({ visible: true, from: this.dragFrom, to: this.dragTo, power01 });
  }
}

class Game {
  constructor() {
    if (!window.PIXI || !window.Matter) throw new Error('Missing PixiJS or Matter.js (CDN failed to load).');

    this.ui = {
      // HUD
      scoreValue: $id('scoreValue'),
      lastValue: $id('lastValue'),
      levelValue: $id('levelValue'),
      throwsValue: $id('throwsValue'),
      modeSubtitle: $id('modeSubtitle'),
      resetBtn: $id('resetBtn'),
      menuBtn: $id('menuBtn'),
      hintText: $id('hintText'),

      // Start
      startModal: $id('startModal'),
      freePlayBtn: $id('freePlayBtn'),
      campaignBtn: $id('campaignBtn'),
      closeStartBtn: $id('closeStartBtn'),

      // Win/Fail
      winModal: $id('winModal'),
      winTitle: $id('winTitle'),
      winBody: $id('winBody'),
      winMenuBtn: $id('winMenuBtn'),
      primaryWinBtn: $id('primaryWinBtn'),
      failModal: $id('failModal'),
      failTitle: $id('failTitle'),
      failBody: $id('failBody'),
      failMenuBtn: $id('failMenuBtn'),
      retryBtn: $id('retryBtn'),

      // Menu
      menuModal: $id('menuModal'),
      closeMenuBtn: $id('closeMenuBtn'),
      tabRules: $id('tabRules'),
      tabLevels: $id('tabLevels'),
      tabSettings: $id('tabSettings'),
      paneRules: $id('paneRules'),
      paneLevels: $id('paneLevels'),
      paneSettings: $id('paneSettings'),
      levelSelect: $id('levelSelect'),
      levelDetail: $id('levelDetail'),
      startLevelBtn: $id('startLevelBtn'),
      particlesToggle: $id('particlesToggle'),
      musicToggle: $id('musicToggle'),
      bouncyWallsToggle: $id('bouncyWallsToggle'),
      powerSlider: $id('powerSlider'),
    };

    this.virtual = { width: 960, height: 540 };
    this.sound = new SoundManager();
    this.renderer = new Renderer({ mountEl: $id('canvasWrap'), ...this.virtual });
    this.renderer.resizeToFit();

    this.settings = this._loadSettings();
    this.renderer.particles.setEnabled(this.settings.particles);
    this.sound.setMusicEnabled(this.settings.music);
    // Music will start after first user interaction resumes audio context.

    // Game mode
    this.mode = 'none'; // 'free' | 'campaign'
    this.level = LEVELS[0];
    this.levelIndex = 0;

    // Per-level progression
    this.score = 0;
    this.lastAward = null;
    this.throwsUsed = 0;
    this.bankSatisfied = false;
    this.lastThrowHadWallHit = false;
    this.overshootTriggered = false;

    this.phase = 'menu'; // menu/aim/sim/score
    this.paused = true;
    this._simStartAt = 0;
    this._sleepStableFrames = 0;
    this._accumMs = 0;

    this.physics = null;
    this._collisionHandler = null;

    this._rebuildPhysicsForLevel(this.level);

    this.input = new InputHandler({
      renderer: this.renderer,
      physics: this.physics,
      sound: this.sound,
      onThrow: (vel) => this._startThrow(vel),
      canDrag: () => this.phase === 'aim' && !this.paused,
      getTuning: () => ({ maxSpeed: this.level.maxSpeed, powerScalar: this.settings.powerScalar }),
    });
    this.input.attach();

    this._onResize = () => this.renderer.resizeToFit();
    window.addEventListener('resize', this._onResize);

    this._wireUI();
    this._populateLevelsUI();
    this._syncUI();
    this._startLoop();

    // Start screen first (professional onboarding + rules/disclaimer).
    this._showStart();
  }

  _wireUI() {
    this.ui.resetBtn.addEventListener('click', () => this.resetMatch());
    this.ui.menuBtn.addEventListener('click', () => this.openMenu('rules'));

    this.ui.freePlayBtn.addEventListener('click', () => {
      this.startFreePlay();
      this._hideStart();
    });
    this.ui.campaignBtn.addEventListener('click', () => {
      this.startCampaign(1);
      this._hideStart();
    });
    this.ui.closeStartBtn.addEventListener('click', () => {
      // Default to Free Play if user closes.
      this.startFreePlay();
      this._hideStart();
    });

    this.ui.winMenuBtn.addEventListener('click', () => {
      this._hideWin();
      this.openMenu('levels');
    });
    this.ui.primaryWinBtn.addEventListener('click', () => this._handlePrimaryWin());

    this.ui.failMenuBtn.addEventListener('click', () => {
      this._hideFail();
      this.openMenu('levels');
    });
    this.ui.retryBtn.addEventListener('click', () => {
      this._hideFail();
      if (this.mode === 'campaign') this.startCampaign(this.level.id);
      else this.startFreePlay();
    });

    this.ui.closeMenuBtn.addEventListener('click', () => this.closeMenu());
    this.ui.tabRules.addEventListener('click', () => this._setMenuTab('rules'));
    this.ui.tabLevels.addEventListener('click', () => this._setMenuTab('levels'));
    this.ui.tabSettings.addEventListener('click', () => this._setMenuTab('settings'));

    this.ui.levelSelect.addEventListener('change', () => this._renderLevelDetail());
    this.ui.startLevelBtn.addEventListener('click', () => {
      const id = Number(this.ui.levelSelect.value || 1);
      this.startCampaign(id);
      this.closeMenu();
    });

    this.ui.particlesToggle.addEventListener('change', () => {
      this.settings.particles = !!this.ui.particlesToggle.checked;
      this.renderer.particles.setEnabled(this.settings.particles);
      this._saveSettings();
    });
    this.ui.musicToggle.addEventListener('change', () => {
      this.settings.music = !!this.ui.musicToggle.checked;
      this.sound.setMusicEnabled(this.settings.music);
      this._saveSettings();
    });
    this.ui.bouncyWallsToggle.addEventListener('change', () => {
      this.settings.bouncyWalls = !!this.ui.bouncyWallsToggle.checked;
      this._saveSettings();
      // Apply immediately by rebuilding physics for the current level.
      this._rebuildPhysicsForLevel(this.level);
      this.resetMatch();
    });
    this.ui.powerSlider.addEventListener('input', () => {
      this.settings.powerScalar = Number(this.ui.powerSlider.value || 1.0);
      this._saveSettings();
    });
  }

  _populateLevelsUI() {
    this.ui.levelSelect.innerHTML = '';
    for (const lvl of LEVELS) {
      const opt = document.createElement('option');
      opt.value = String(lvl.id);
      opt.textContent = `Level ${lvl.id} — ${lvl.name}`;
      this.ui.levelSelect.appendChild(opt);
    }
    this.ui.levelSelect.value = '1';
    this._renderLevelDetail();

    this.ui.particlesToggle.checked = !!this.settings.particles;
    this.ui.musicToggle.checked = !!this.settings.music;
    this.ui.bouncyWallsToggle.checked = !!this.settings.bouncyWalls;
    this.ui.powerSlider.value = String(this.settings.powerScalar);
  }

  _renderLevelDetail() {
    const id = Number(this.ui.levelSelect.value || 1);
    const lvl = LEVELS.find((l) => l.id === id) || LEVELS[0];
    const parts = [];
    parts.push(`<div><strong>Level ${lvl.id}:</strong> ${lvl.name}</div>`);
    parts.push(`<div style="margin-top:6px;opacity:.9">${lvl.description}</div>`);
    if (Array.isArray(lvl.objectives) && lvl.objectives.length) {
      parts.push(
        `<div style="margin-top:10px"><strong>Objectives</strong></div>` +
          `<div style="margin-top:6px">${lvl.objectives.map((o) => `<div>• ${o}</div>`).join('')}</div>`
      );
    }
    const rules = [];
    if (lvl.throwLimit != null) rules.push(`Throw limit: <strong>${lvl.throwLimit}</strong>`);
    if (lvl.requireBank) rules.push(`Requires: <strong>bank-shot score</strong>`);
    if (lvl.requireNoOvershoot) rules.push(`Rule: <strong>no overshoots</strong>`);
    rules.push(`Max throw power: <strong>${lvl.maxSpeed}</strong>`);
    this.ui.levelDetail.innerHTML =
      `<div>${parts.join('')}</div>` +
      `<div style="margin-top:10px">${rules.map((r) => `<div>• ${r}</div>`).join('')}</div>`;
  }

  _startLoop() {
    let last = nowMs();
    this.renderer.app.ticker.add(() => {
      const t = nowMs();
      const dt = clamp(t - last, 0, 33.5); // clamp to keep physics stable if tab hiccups
      last = t;
      this._tick(dt);
    });
  }

  _tick(dtMs) {
    if (!this.physics) return;

    // Fixed-step physics loop (stable at 60fps). Pauses when modals are open.
    if (!this.paused) {
      const step = 1000 / 60;
      this._accumMs = clamp(this._accumMs + dtMs, 0, step * 3);
      let steps = 0;
      while (this._accumMs >= step && steps < 2) {
        this.physics.update(step);
        this._accumMs -= step;
        steps++;
      }
    }
    this.renderer.syncFromPhysics(this.physics);
    this.renderer.particles.update(dtMs);
    this.renderer.updateFx(dtMs);
    // Fade wall reflection streak.
    if (this.renderer.wallFlash && this.renderer.wallFlash.visible) {
      this.renderer._wallFlashT = Math.max(0, (this.renderer._wallFlashT ?? 0) - dtMs / 220);
      const t = this.renderer._wallFlashT;
      if (t <= 0) this.renderer.wallFlash.visible = false;
      else this.renderer.wallFlash.alpha = t;
    }

    if (this.phase === 'sim') {
      const allSleeping = this.physics.getAllBodiesSleeping();
      if (allSleeping) this._sleepStableFrames++;
      else this._sleepStableFrames = 0;

      const simTime = nowMs() - this._simStartAt;
      const settled = this._sleepStableFrames >= 18; // ~0.3s of stable sleep at 60fps
      const timeout = simTime >= 2600;
      if (settled || timeout) {
        this._scoreAndResetThrow();
      }
    }
  }

  _startThrow(vel) {
    if (this.phase !== 'aim') return;
    this.phase = 'sim';
    this._simStartAt = nowMs();
    this._sleepStableFrames = 0;
    this.lastThrowHadWallHit = false;
    this.throwsUsed++;

    // Nudge pin awake and apply force.
    this.physics.throwPin(vel);

    // Encourage skittles to wake if slightly touched (helps visual response).
    for (const s of this.physics.skittles) Sleeping.set(s, false);
    this.ui.hintText.style.opacity = '0';
    this._syncUI();
  }

  _scoreAndResetThrow() {
    if (this.phase !== 'sim') return;
    this.phase = 'score';

    const fallen = this.physics.getFallenSkittles();
    let award = 0;
    if (fallen.length === 1) {
      award = fallen[0].skittleId;
    } else if (fallen.length >= 2) {
      award = fallen.length;
    } else {
      award = 0;
    }

    this.lastAward = award;
    this.score += award;

    // Loss aversion hook: exceeding 50 immediately resets to 25.
    if (this.score > 50) {
      this.score = 25;
      this.overshootTriggered = true;
    }

    // Campaign rule: bank shot means "you scored on a throw where the pin touched a wall".
    if (this.mode === 'campaign' && this.level.requireBank && award > 0 && this.lastThrowHadWallHit) {
      this.bankSatisfied = true;
    }

    this._syncUI();

    if (this.mode === 'campaign') {
      // Level validation
      if (this.level.requireNoOvershoot && this.overshootTriggered) {
        this._failLevel('Overshoot triggered (score reset to 25). Precision levels disallow this.');
        return;
      }
      if (this.score === 50) {
        if (this.level.requireBank && !this.bankSatisfied) {
          this._failLevel('Reached 50, but this level requires scoring after a bank shot (pin must hit a wall).');
          return;
        }
        this._winLevel();
        return;
      }
      if (this.level.throwLimit != null && this.throwsUsed >= this.level.throwLimit) {
        this._failLevel(`Throw limit reached (${this.level.throwLimit}).`);
        return;
      }
    } else {
      if (this.score === 50) {
        this._showWin('Victory!', 'You reached exactly <strong>50</strong>.', 'Play again');
        this.sound.playWin();
      }
    }

    // Reset mechanic: after every throw, return all bodies to formation.
    // Small delay so the last impacts can be seen.
    setTimeout(() => {
      this.physics.resetBodies();
      this.phase = 'aim';
      this.ui.hintText.style.opacity = '1';
    }, 520);
  }

  _syncUI() {
    this.ui.scoreValue.textContent = String(this.score);
    this.ui.lastValue.textContent = this.lastAward === null ? '—' : String(this.lastAward);
    this.ui.lastValue.style.color = this.lastAward === 0 ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.92)';
    this.ui.levelValue.textContent = this.mode === 'campaign' ? String(this.level.id) : '—';
    if (this.mode === 'campaign') {
      const lim = this.level.throwLimit;
      this.ui.throwsValue.textContent = lim == null ? String(this.throwsUsed) : `${this.throwsUsed}/${lim}`;
    } else {
      this.ui.throwsValue.textContent = this.throwsUsed ? String(this.throwsUsed) : '—';
    }

    // Subtitle / mode hint
    if (this.mode === 'campaign') {
      const parts = [];
      parts.push(`Level ${this.level.id}: ${this.level.name}`);
      if (this.level.throwLimit != null) parts.push(`${this.level.throwLimit} throws`);
      if (this.level.requireBank) parts.push('bank required');
      if (this.level.requireNoOvershoot) parts.push('no overshoot');
      this.ui.modeSubtitle.textContent = parts.join(' · ');
    } else {
      this.ui.modeSubtitle.textContent = 'Free Play · Reach exactly 50. Over 50 → back to 25.';
    }

    if (this.score > 45 && this.score < 50) {
      this.ui.scoreValue.style.color = 'var(--accent)';
    } else if (this.score === 25 && this.lastAward !== null && this.lastAward > 0) {
      this.ui.scoreValue.style.color = 'var(--danger)';
    } else {
      this.ui.scoreValue.style.color = 'rgba(255,255,255,0.92)';
    }
  }

  _showStart() {
    this.ui.startModal.hidden = false;
    this.paused = true;
    this.phase = 'menu';
  }

  _hideStart() {
    this.ui.startModal.hidden = true;
    this.paused = false;
    this.phase = 'aim';
  }

  openMenu(tab = 'rules') {
    this._setMenuTab(tab);
    this.ui.menuModal.hidden = false;
    this.paused = true;
    this.phase = 'menu';
  }

  closeMenu() {
    this.ui.menuModal.hidden = true;
    if (this.mode !== 'none') {
      this.paused = false;
      this.phase = 'aim';
    }
  }

  _setMenuTab(which) {
    const set = (btn, pane, on) => {
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      pane.classList.toggle('is-active', on);
    };
    set(this.ui.tabRules, this.ui.paneRules, which === 'rules');
    set(this.ui.tabLevels, this.ui.paneLevels, which === 'levels');
    set(this.ui.tabSettings, this.ui.paneSettings, which === 'settings');
  }

  _showWin(title, bodyHtml, primaryLabel) {
    this.ui.winTitle.textContent = title;
    this.ui.winBody.innerHTML = bodyHtml;
    this.ui.primaryWinBtn.textContent = primaryLabel;
    this.ui.winModal.hidden = false;
    this.paused = true;
    this.phase = 'menu';
  }

  _hideWin() {
    this.ui.winModal.hidden = true;
  }

  _showFail(title, bodyHtml) {
    this.ui.failTitle.textContent = title;
    this.ui.failBody.innerHTML = bodyHtml;
    this.ui.failModal.hidden = false;
    this.paused = true;
    this.phase = 'menu';
  }

  _hideFail() {
    this.ui.failModal.hidden = true;
  }

  resetMatch() {
    if (this.mode === 'campaign') {
      this.startCampaign(this.level.id);
      return;
    }
    this.startFreePlay();
  }

  startFreePlay() {
    this.mode = 'free';
    this.level = LEVELS[0];
    this.levelIndex = 0;
    this.renderer.setTheme(this.level);
    this._rebuildPhysicsForLevel(this.level);
    this.score = 0;
    this.lastAward = null;
    this.throwsUsed = 0;
    this.bankSatisfied = false;
    this.lastThrowHadWallHit = false;
    this.overshootTriggered = false;
    this.phase = 'aim';
    this.paused = false;
    this.ui.hintText.style.opacity = '1';
    this.renderer.showBanner('Free Play');
    this._syncUI();
  }

  startCampaign(levelId = 1) {
    this.mode = 'campaign';
    this.levelIndex = clamp(levelId - 1, 0, LEVELS.length - 1);
    this.level = LEVELS[this.levelIndex];
    this.renderer.setTheme(this.level);
    this._rebuildPhysicsForLevel(this.level);
    this.score = 0;
    this.lastAward = null;
    this.throwsUsed = 0;
    this.bankSatisfied = false;
    this.lastThrowHadWallHit = false;
    this.overshootTriggered = false;
    this.phase = 'aim';
    this.paused = false;
    this.ui.hintText.style.opacity = '1';
    this.renderer.showBanner(`Level ${this.level.id} — ${this.level.name}`);
    this._syncUI();
  }

  _handlePrimaryWin() {
    this._hideWin();
    if (this.mode === 'campaign') {
      if (this.level.id < LEVELS.length) this.startCampaign(this.level.id + 1);
      else this.startCampaign(1);
    } else {
      this.startFreePlay();
    }
  }

  _winLevel() {
    this.sound.playWin();
    const isLast = this.level.id === LEVELS.length;
    this._showWin(
      `Level ${this.level.id} complete`,
      `You reached exactly <strong>50</strong>.<br/><span style="opacity:.75">Throws used: <strong>${this.throwsUsed}</strong>${
        this.level.throwLimit != null ? ` / ${this.level.throwLimit}` : ''
      }.</span>`,
      isLast ? 'Restart campaign' : 'Next level'
    );
  }

  _failLevel(reason) {
    this._showFail(`Level ${this.level.id} failed`, `${reason}<br/><span style="opacity:.75">Score: ${this.score}. Throws: ${this.throwsUsed}.</span>`);
  }

  _rebuildPhysicsForLevel(level) {
    // Detach collision listener from old engine
    if (this.physics && this._collisionHandler) {
      Events.off(this.physics.engine, 'collisionStart', this._collisionHandler);
    }
    if (this.physics) this.physics.destroy();

    this.physics = new PhysicsWorld({ ...this.virtual, level, settings: this.settings });
    this.renderer.setTheme(level);
    this.renderer.ensureBodies(this.physics);
    if (this.input) this.input.setPhysics(this.physics);

    this._collisionHandler = (ev) => this._onCollisionStart(ev);
    Events.on(this.physics.engine, 'collisionStart', this._collisionHandler);
  }

  _onCollisionStart(ev) {
    for (const pair of ev.pairs) {
      const a = pair.bodyA;
      const b = pair.bodyB;

      const va = a.velocity;
      const vb = b.velocity;
      const rvx = va.x - vb.x;
      const rvy = va.y - vb.y;
      const speed = Math.hypot(rvx, rvy);
      const intensity01 = clamp(speed / 10.0, 0, 1);

      const labels = `${a.label}|${b.label}`;
      const isPinWall = labels === 'pin|wall' || labels === 'wall|pin';
      const isSkittleHit =
        (a.label === 'skittle' && b.label === 'skittle') ||
        (a.label === 'pin' && b.label === 'skittle') ||
        (a.label === 'skittle' && b.label === 'pin');

      if (isPinWall && this.phase === 'sim') {
        this.lastThrowHadWallHit = true;
      }

      if (intensity01 >= 0.06 && (isSkittleHit || isPinWall)) {
        this.sound.playKnock(intensity01);

        const p = pair.collision?.supports?.[0];
        const x = p?.x ?? (a.position.x + b.position.x) / 2;
        const y = p?.y ?? (a.position.y + b.position.y) / 2;
        if (this.settings.particles) {
          this.renderer.emitImpact({ x, y, intensity01 });
        }

        if (isSkittleHit && intensity01 >= 0.10) {
          // Pulse impacted skittle(s) for feedback.
          const sk = a.label === 'skittle' ? a : b.label === 'skittle' ? b : null;
          if (sk) {
            const node = this.renderer.skittleGfx.get(sk.skittleId);
            if (node) this.renderer.pulseDisplay(node.container, intensity01);
          }
          this.renderer.pulseDisplay(this.renderer.pinGfx, intensity01 * 0.8);
        }

        if (isPinWall && intensity01 >= 0.12) {
          // approximate wall normal from bodies + collision point
          const wall = a.label === 'wall' ? a : b;
          const cx = wall.position.x;
          const cy = wall.position.y;
          const dx = x - cx;
          const dy = y - cy;
          let nx = 0;
          let ny = 0;
          // Determine which side by comparing to world center (since walls are axis-aligned)
          if (Math.abs(dx) > Math.abs(dy)) nx = Math.sign(dx);
          else ny = Math.sign(dy);
          this.renderer.flashWallImpact({ x, y, nx, ny, intensity01 });
        }
      }
    }
  }

  _loadSettings() {
    try {
      const raw = localStorage.getItem('molkkyflow_settings');
      if (!raw) return { ...DEFAULT_SETTINGS };
      const obj = JSON.parse(raw);
      return {
        particles: obj?.particles ?? DEFAULT_SETTINGS.particles,
        music: obj?.music ?? DEFAULT_SETTINGS.music,
        bouncyWalls: obj?.bouncyWalls ?? DEFAULT_SETTINGS.bouncyWalls,
        powerScalar: typeof obj?.powerScalar === 'number' ? obj.powerScalar : DEFAULT_SETTINGS.powerScalar,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }

  _saveSettings() {
    try {
      localStorage.setItem('molkkyflow_settings', JSON.stringify(this.settings));
    } catch {
      // ignore
    }
  }

  destroy() {
    // Not used by default, but ensures no leaks if embedded elsewhere.
    this.input.detach();
    window.removeEventListener('resize', this._onResize);
    if (this.physics && this._collisionHandler) Events.off(this.physics.engine, 'collisionStart', this._collisionHandler);
    if (this.physics) this.physics.destroy();
    this.renderer.app.destroy(true, { children: true, texture: true, baseTexture: true });
  }
}

// Boot
try {
  new Game();
  window.__MOLKKY_BOOT_STATUS__ = 'running';
} catch (err) {
  window.__MOLKKY_BOOT_STATUS__ = 'error';
  // Let the global error handler in index.html display details.
  throw err;
}
