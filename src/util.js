// Shared helpers: math, seeded random, drawing, audio, save data.
'use strict';

const W = 540, H = 960;

const U = {
  clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp: (a, b, t) => a + (b - a) * t,
  ease: t => 1 - Math.pow(1 - t, 3),
  easeInOut: t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  dist: (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by),

  // Mulberry32 seeded generator.
  rng(seed) {
    let a = seed >>> 0;
    const f = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
    f.pick = arr => arr[Math.floor(f() * arr.length)];
    return f;
  },

  fmt(n) {
    n = Math.floor(n);
    if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 1) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + 'M';
    if (n >= 1e4) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K';
    return String(n);
  },
};

// ---------- drawing ----------
const D = {
  rr(ctx, x, y, w, h, r) {
    // Negative sizes (very thin pieces) would give a negative radius, which makes arcTo throw.
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },
  text(ctx, str, x, y, size, color = '#fff', align = 'center', outline = '#1b1440', weight = 900) {
    ctx.font = `${weight} ${size}px "Trebuchet MS", "Arial Rounded MT Bold", Arial, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    if (outline) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(3, size / 6);
      ctx.strokeStyle = outline;
      ctx.strokeText(str, x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  },
  // Chunky "mobile game" button. Returns rect for hit testing.
  button(ctx, b, t = 0) {
    const press = b.pressed ? 4 : 0;
    const pulse = b.pulse ? 1 + Math.sin(t * 6) * 0.04 : 1;
    ctx.save();
    ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
    ctx.scale(pulse, pulse);
    const x = -b.w / 2, y = -b.h / 2;
    const col = b.disabled ? '#8a8aa0' : b.color || '#34c759';
    const dark = b.disabled ? '#5c5c70' : b.dark || '#1f8a3b';
    D.rr(ctx, x, y + 6, b.w, b.h, 18);
    ctx.fillStyle = dark;
    ctx.fill();
    D.rr(ctx, x, y + press, b.w, b.h, 18);
    ctx.fillStyle = col;
    ctx.fill();
    D.rr(ctx, x + 6, y + press + 5, b.w - 12, b.h * 0.38, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fill();
    D.text(ctx, b.label, 0, press + 2, b.size || 30, '#fff');
    ctx.restore();
  },
  hit(b, x, y) {
    return b && !b.hidden && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  },
  coin(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#e8a20c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y - r * 0.08, r * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
    D.text(ctx, '$', x, y, r * 1.1, '#e8a20c', 'center', null);
  },
  // The hero: a round little guy with a hat in the chosen skin.
  hero(ctx, x, y, s, skin, opts = {}) {
    const sk = skin || SKINS[0];
    const bob = opts.bob || 0;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(s, s);
    if (opts.flip) ctx.scale(-1, 1);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // legs
    ctx.strokeStyle = '#2b2b45';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    const lw = opts.walk ? Math.sin(opts.walk) * 6 : 0;
    ctx.beginPath();
    ctx.moveTo(-7, -18); ctx.lineTo(-7 + lw, -3);
    ctx.moveTo(7, -18); ctx.lineTo(7 - lw, -3);
    ctx.stroke();
    // body
    D.rr(ctx, -16, -46, 32, 32, 12);
    ctx.fillStyle = sk.body;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.stroke();
    // head
    ctx.beginPath();
    ctx.arc(0, -58, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd7b0';
    ctx.fill();
    ctx.stroke();
    // eyes
    ctx.fillStyle = '#222';
    if (opts.dead) {
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#222';
      for (const ex of [-5, 5]) {
        ctx.beginPath();
        ctx.moveTo(ex - 3, -62); ctx.lineTo(ex + 3, -56);
        ctx.moveTo(ex + 3, -62); ctx.lineTo(ex - 3, -56);
        ctx.stroke();
      }
    } else {
      ctx.beginPath(); ctx.arc(-5, -59, 2.6, 0, 7); ctx.arc(5, -59, 2.6, 0, 7); ctx.fill();
      if (opts.happy) {
        ctx.beginPath(); ctx.arc(0, -54, 5, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.lineWidth = 2.5; ctx.strokeStyle = '#222'; ctx.stroke();
      } else if (opts.scared) {
        ctx.beginPath(); ctx.ellipse(0, -51, 3, 4, 0, 0, 7); ctx.fill();
      }
    }
    // hat
    ctx.fillStyle = sk.hat;
    if (sk.hatType === 'crown') {
      ctx.beginPath();
      ctx.moveTo(-12, -68); ctx.lineTo(-12, -82); ctx.lineTo(-6, -75); ctx.lineTo(0, -85);
      ctx.lineTo(6, -75); ctx.lineTo(12, -82); ctx.lineTo(12, -68); ctx.closePath();
      ctx.fill();
    } else if (sk.hatType === 'wizard') {
      ctx.beginPath();
      ctx.moveTo(-17, -68); ctx.lineTo(4, -100); ctx.lineTo(17, -68); ctx.closePath();
      ctx.fill();
    } else if (sk.hatType === 'helmet') {
      ctx.beginPath(); ctx.arc(0, -62, 16, Math.PI, 0); ctx.fill();
      ctx.fillRect(-2, -86, 4, 10);
    } else if (sk.hatType === 'cap') {
      ctx.beginPath(); ctx.arc(0, -64, 14, Math.PI, 0); ctx.fill();
      ctx.fillRect(0, -66, 20, 5);
    } else if (sk.hatType === 'bunny') {
      ctx.beginPath(); ctx.ellipse(-6, -82, 4.5, 14, -0.15, 0, 7); ctx.ellipse(6, -82, 4.5, 14, 0.15, 0, 7); ctx.fill();
      ctx.fillStyle = '#f9a8d4';
      ctx.beginPath(); ctx.ellipse(-6, -82, 2, 9, -0.15, 0, 7); ctx.ellipse(6, -82, 2, 9, 0.15, 0, 7); ctx.fill();
    } else if (sk.hatType === 'pirate') {
      ctx.beginPath(); ctx.moveTo(-20, -68); ctx.quadraticCurveTo(0, -96, 20, -68); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -76, 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(5, -59, 4.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-13, -66); ctx.lineTo(13, -55); ctx.stroke();
    } else if (sk.hatType === 'cowboy') {
      ctx.beginPath(); ctx.ellipse(0, -69, 24, 5, 0, 0, 7); ctx.fill();
      D.rr(ctx, -11, -86, 22, 18, 6); ctx.fill();
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(-11, -73, 22, 3);
    } else if (sk.hatType === 'band') {
      ctx.fillRect(-15, -68, 30, 6);
      ctx.beginPath(); ctx.moveTo(13, -66); ctx.lineTo(24, -72); ctx.lineTo(22, -62); ctx.closePath(); ctx.fill();
    } else if (sk.hatType === 'chef') {
      ctx.fillRect(-11, -78, 22, 10);
      ctx.beginPath(); ctx.arc(-8, -82, 8, 0, 7); ctx.arc(0, -86, 9, 0, 7); ctx.arc(8, -82, 8, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 1.5; ctx.strokeRect(-11, -78, 22, 10);
    } else if (sk.hatType === 'viking') {
      ctx.beginPath(); ctx.arc(0, -64, 15, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath(); ctx.moveTo(-13, -70); ctx.quadraticCurveTo(-26, -74, -24, -92); ctx.quadraticCurveTo(-18, -78, -9, -75); ctx.fill();
      ctx.beginPath(); ctx.moveTo(13, -70); ctx.quadraticCurveTo(26, -74, 24, -92); ctx.quadraticCurveTo(18, -78, 9, -75); ctx.fill();
    } else if (sk.hatType === 'halo') {
      ctx.strokeStyle = sk.hat; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, -80, 12, 4, 0, 0, 7); ctx.stroke();
    }
    // arms
    ctx.strokeStyle = sk.body;
    ctx.lineWidth = 7;
    ctx.beginPath();
    const arm = opts.cheer ? -20 : 0;
    ctx.moveTo(-15, -40); ctx.lineTo(-24, -24 + arm * 1.6);
    ctx.moveTo(15, -40); ctx.lineTo(24, -24 + arm * 1.6);
    ctx.stroke();
    ctx.restore();
  },
  // Generic baddie: green goblin with a club.
  goblin(ctx, x, y, s, opts = {}) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (opts.flip) ctx.scale(-1, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(0, 0, 18, 5, 0, 0, 7); ctx.fill();
    const body = opts.dead ? '#555' : opts.color || '#5cb85c';
    ctx.strokeStyle = '#2b2b45'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    const lw = opts.walk ? Math.sin(opts.walk) * 6 : 0;
    ctx.beginPath(); ctx.moveTo(-8, -16); ctx.lineTo(-8 + lw, -3); ctx.moveTo(8, -16); ctx.lineTo(8 - lw, -3); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, -36, 20, 22, 0, 0, 7);
    ctx.fillStyle = body; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke();
    // ears
    ctx.beginPath(); ctx.moveTo(-18, -46); ctx.lineTo(-30, -54); ctx.lineTo(-16, -38);
    ctx.moveTo(18, -46); ctx.lineTo(30, -54); ctx.lineTo(16, -38); ctx.fill();
    // eyes
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-7, -42, 5, 0, 7); ctx.arc(7, -42, 5, 0, 7); ctx.fill();
    ctx.fillStyle = opts.dead ? '#222' : '#c00';
    ctx.beginPath(); ctx.arc(-6, -42, 2.4, 0, 7); ctx.arc(8, -42, 2.4, 0, 7); ctx.fill();
    // teeth grin
    ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, -28); ctx.lineTo(8, -28); ctx.stroke();
    // club
    ctx.save();
    ctx.translate(20, -30);
    ctx.rotate(opts.swing || -0.5);
    ctx.fillStyle = '#8b5a2b';
    D.rr(ctx, -4, -30, 9, 32, 4); ctx.fill();
    ctx.restore();
    ctx.restore();
  },
  // Floating particles for juice.
  burst(list, x, y, color, n = 12, speed = 260, size = 6) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.3, life: 0.6 + Math.random() * 0.5, t: 0, color, size });
    }
  },
  updFx(list, dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.t += dt;
      if (p.t >= p.life) { list.splice(i, 1); continue; }
      if (!p.noGrav) p.vy += 700 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  },
  drawFx(ctx, list) {
    for (const p of list) {
      const k = 1 - p.t / p.life;
      if (p.shape && typeof Fx !== 'undefined') { Fx.shape(ctx, p, k); continue; }
      ctx.globalAlpha = k;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + k * 0.5), 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
  // Text that floats up and fades.
  floater(list, x, y, str, color = '#fff', size = 30) {
    list.push({ x, y, str, color, size, t: 0, life: 1 });
  },
  updFloat(list, dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const f = list[i];
      f.t += dt;
      f.y -= 60 * dt;
      if (f.t > f.life) list.splice(i, 1);
    }
  },
  drawFloat(ctx, list) {
    for (const f of list) {
      ctx.globalAlpha = 1 - Math.max(0, (f.t - 0.6) / 0.4);
      const s = f.t < 0.15 ? 0.5 + f.t / 0.3 : 1;
      D.text(ctx, f.str, f.x, f.y, f.size * s, f.color);
    }
    ctx.globalAlpha = 1;
  },
  bg(ctx, top, bottom) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (typeof Fx !== 'undefined') Fx.ambient(ctx);
  },
};

// ---------- skins (shared across modes) ----------
const SKINS = [
  { id: 'rookie', name: 'Rookie', body: '#3b82f6', hat: '#1d4ed8', hatType: 'cap', price: 0 },
  { id: 'knight', name: 'Knight', body: '#94a3b8', hat: '#64748b', hatType: 'helmet', price: 300 },
  { id: 'wizard', name: 'Wizard', body: '#7c3aed', hat: '#5b21b6', hatType: 'wizard', price: 600 },
  { id: 'ember', name: 'Ember', body: '#ef4444', hat: '#b91c1c', hatType: 'cap', price: 900 },
  { id: 'angel', name: 'Angel', body: '#f8fafc', hat: '#facc15', hatType: 'halo', price: 1500 },
  { id: 'king', name: 'King', body: '#dc2626', hat: '#facc15', hatType: 'crown', price: 2500 },
  { id: 'bunny', name: 'Bunny', body: '#f9a8d4', hat: '#fce7f3', hatType: 'bunny', price: 1200 },
  { id: 'pirate', name: 'Pirate', body: '#1f2937', hat: '#111827', hatType: 'pirate', price: 1800 },
  { id: 'cowboy', name: 'Cowboy', body: '#b45309', hat: '#78350f', hatType: 'cowboy', price: 2000 },
  { id: 'ninja', name: 'Ninja', body: '#111827', hat: '#ef4444', hatType: 'band', price: 3000 },
  { id: 'chef', name: 'Chef', body: '#f1f5f9', hat: '#ffffff', hatType: 'chef', price: 3500 },
  { id: 'viking', name: 'Viking', body: '#0e7490', hat: '#9ca3af', hatType: 'viking', price: 5000 },
];

// ---------- save data ----------
const Save = {
  key: 'adventure-save-v1',
  data: null,
  defaults() {
    return {
      coins: 0,
      level: { pin: 1, runner: 1, tower: 1, doodle: 1, sort: 1, jam: 1, merge: 1, hole: 1, rope: 1, bolt: 1, stack: 1, bridge: 1, ball: 1, park: 1, crowd: 1, knife: 1 }, // next level to play
      best: { pin: 0, runner: 0, tower: 0, doodle: 0, sort: 0, jam: 0, merge: 0, hole: 0, rope: 0, bolt: 0, stack: 0, bridge: 0, ball: 0, park: 0, crowd: 0, knife: 0 },  // highest cleared
      stars: {},
      skins: ['rookie'],
      skin: 'rookie',
      upgrades: { crowd: 0, income: 0, power: 0 },
      sound: true,
      music: true,
      vibrate: true,
      seenIntro: false,
    };
  },
  load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(this.key)); } catch (e) { d = null; }
    const def = this.defaults();
    this.data = Object.assign(def, d || {});
    this.data.level = Object.assign(def.level, (d && d.level) || {});
    this.data.best = Object.assign(def.best, (d && d.best) || {});
    this.data.upgrades = Object.assign(def.upgrades, (d && d.upgrades) || {});
    for (const k of Object.keys(def.level)) if (!(this.data.level[k] >= 1)) this.data.level[k] = 1;
    return this.data;
  },
  save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch (e) { /* private mode */ }
  },
  skin() {
    return SKINS.find(s => s.id === this.data.skin) || SKINS[0];
  },
  addCoins(n) {
    this.data.coins += Math.floor(n);
    this.save();
  },
  // Income upgrade: +10% coins per level.
  incomeMult() {
    return 1 + this.data.upgrades.income * 0.1;
  },
};

// ---------- tiny synth ----------
const Sfx = {
  ctx: null,
  last: {},
  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) { this.ctx = null; }
  },
  // Create/resume the audio context from a user gesture; plays one silent sample (iOS Safari needs that
  // inside touchend/click). iOS also parks the context as 'interrupted' after calls or app switches.
  unlock() {
    this.init();
    const c = this.ctx;
    if (!c) return;
    if (c.state !== 'running') { try { c.resume(); } catch (e) { /* ignore */ } }
    if (!this.primed) {
      try {
        const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource();
        s.buffer = b; s.connect(c.destination); s.start(0);
        this.primed = true;
      } catch (e) { /* ignore */ }
    }
    if (typeof Music !== 'undefined' && Music.want && Music.song !== Music.want) Music.play(Music.want);
  },
  tone(freq, dur, type = 'square', vol = 0.12, slide = 0, delay = 0) {
    if (!this.ctx || !Save.data || !Save.data.sound) return;
    const c = this.ctx;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  },
  noise(dur, vol = 0.15, delay = 0) {
    if (!this.ctx || !Save.data || !Save.data.sound) return;
    const c = this.ctx;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource();
    const g = c.createGain();
    g.gain.value = vol;
    s.buffer = buf;
    s.connect(g); g.connect(c.destination);
    s.start(c.currentTime + delay);
  },
  // Rate-limit noisy repeated sounds (coins etc).
  limited(name, gap, fn) {
    const now = performance.now();
    if (this.last[name] && now - this.last[name] < gap) return;
    this.last[name] = now;
    fn();
  },
  click() { this.tone(660, 0.06, 'square', 0.08); },
  pin() { this.tone(300, 0.18, 'sawtooth', 0.1, 500); if (typeof buzz === 'function') buzz(15); },
  coin() { this.limited('coin', 45, () => this.tone(1200 + Math.random() * 400, 0.08, 'square', 0.05)); },
  hiss() { this.limited('hiss', 90, () => this.noise(0.15, 0.08)); },
  hurt() { this.tone(200, 0.3, 'sawtooth', 0.15, -150); if (typeof buzz === 'function') buzz(90); },
  win() {
    if (typeof buzz === 'function') buzz([30, 40, 30]);
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.18, 'square', 0.09, 0, i * 0.1));
  },
  lose() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.12, 0, i * 0.14));
  },
  gate(good) {
    if (good) this.tone(500, 0.15, 'square', 0.08, 600);
    else this.tone(400, 0.2, 'square', 0.08, -250);
  },
  pop() { this.limited('pop', 30, () => this.tone(180 + Math.random() * 120, 0.05, 'triangle', 0.08)); },
  thud() { this.limited('thud', 60, () => this.noise(0.08, 0.12)); },
  power() { this.tone(330, 0.12, 'square', 0.08, 300); this.tone(660, 0.18, 'square', 0.06, 300, 0.1); },
};

if (typeof module !== 'undefined') module.exports = { U, W, H };
