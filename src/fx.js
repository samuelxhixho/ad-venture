// Shared look-and-feel helpers for the side games: ambient background, glass pills, glossy pieces,
// shaped particles, squash and stretch, a tutorial finger and a pop-up banner.
// Loaded after util.js and before the modes. Everything draws in the 540x960 game space.
'use strict';

const Fx = {
  // ---------- colour ----------
  // Lighten (amt > 0) or darken (amt < 0) a #rrggbb colour.
  shade(hex, amt) {
    const h = hex.replace('#', '');
    const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
    const f = c => Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt));
    const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
    return `rgb(${r},${g},${b})`;
  },

  // ---------- backgrounds ----------
  // Soft drifting bokeh in two parallax layers plus a vignette. Called by D.bg on top of its gradient.
  ambient(ctx, t = Game.t) {
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const far = i % 2 === 0;
      const sp = far ? 6 : 14;
      const r = (far ? 26 : 14) + (i * 7) % 22;
      const x = ((i * 137.5 + t * sp * (i % 3 === 0 ? -1 : 1)) % (W + 120) + (W + 120)) % (W + 120) - 60;
      const y = ((i * 211 + (far ? 0 : t * 4)) % (H + 100)) - 50;
      ctx.globalAlpha = far ? 0.05 : 0.08;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.34, W / 2, H / 2, H * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(8,4,24,0.38)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  },
  // Subtle diagonal pattern, for modes that want a texture.
  stripes(ctx, color = 'rgba(255,255,255,0.04)', gap = 46, t = 0) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 18;
    const off = (t * 8) % gap;
    for (let x = -H + off; x < W + 40; x += gap) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + H, 0); ctx.stroke(); }
    ctx.restore();
  },

  // ---------- glass UI ----------
  // Rounded glass pill in the Timber Tycoon style. opts: { tint, bottom, alpha }
  pill(ctx, x, y, w, h, opts = {}) {
    D.rr(ctx, x, y + 3, w, h, h / 2); ctx.fillStyle = 'rgba(10,8,40,0.28)'; ctx.fill();
    D.rr(ctx, x, y, w, h, h / 2);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, opts.tint || 'rgba(150,140,255,0.5)');
    g.addColorStop(1, opts.bottom || 'rgba(30,20,100,0.62)');
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.stroke();
    // top gloss
    D.rr(ctx, x + h * 0.35, y + 3, w - h * 0.7, h * 0.32, h * 0.16);
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fill();
  },
  // A centred line of text on a glass pill, sized to fit. Returns the pill width.
  infoPill(ctx, str, cx, cy, size = 20, opts = {}) {
    ctx.font = `900 ${size}px "Trebuchet MS", Arial, sans-serif`;
    const w = Math.max(opts.minW || 0, ctx.measureText(str).width + 36), h = size + 18;
    Fx.pill(ctx, cx - w / 2, cy - h / 2, w, h, opts);
    D.text(ctx, str, cx, cy + 1, size, opts.color || '#fff', 'center', null, 800);
    return w;
  },
  // Progress bar in a glass trough. k in 0..1.
  bar(ctx, x, y, w, h, k, color = '#ffd23f', label) {
    Fx.pill(ctx, x, y, w, h, { tint: 'rgba(20,14,60,0.55)', bottom: 'rgba(10,6,40,0.7)' });
    const fw = Math.max(h, (w - 6) * U.clamp(k, 0, 1));
    if (k > 0) {
      D.rr(ctx, x + 3, y + 3, fw, h - 6, (h - 6) / 2);
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, Fx.shade(color, 0.35)); g.addColorStop(1, color);
      ctx.fillStyle = g; ctx.fill();
      D.rr(ctx, x + 8, y + 5, Math.max(0, fw - 10), (h - 6) * 0.3, 4);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
    }
    if (label) D.text(ctx, label, x + w / 2, y + h / 2 + 1, Math.min(18, h - 6), '#fff', 'center', '#1b1440', 800);
  },

  // ---------- glossy pieces ----------
  // Rounded glossy block with soft shadow and a highlight. opts: { shadow:false, r, rim }
  gloss(ctx, x, y, w, h, color, opts = {}) {
    const r = opts.r != null ? opts.r : Math.min(14, h / 2.4);
    if (opts.shadow !== false) {
      D.rr(ctx, x + 1, y + 5, w, h, r); ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fill();
    }
    D.rr(ctx, x, y, w, h, r);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, Fx.shade(color, 0.28)); g.addColorStop(0.55, color); g.addColorStop(1, Fx.shade(color, -0.3));
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = opts.rim || 2; ctx.strokeStyle = Fx.shade(color, -0.5); ctx.stroke();
    if (h > 12) {
      D.rr(ctx, x + w * 0.07, y + h * 0.1, w * 0.86, Math.max(3, h * 0.26), Math.min(r, h * 0.13));
      ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fill();
    }
  },
  // Glossy ball with highlight. Optional ground shadow.
  ball(ctx, x, y, r, color, ground) {
    if (ground) Fx.shadowEll(ctx, x, ground, r, r * 0.3, 0.25);
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, Fx.shade(color, 0.55)); g.addColorStop(0.5, color); g.addColorStop(1, Fx.shade(color, -0.35));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(x - r * 0.3, y - r * 0.42, r * 0.28, r * 0.16, -0.6, 0, 7); ctx.fill();
  },
  shadowEll(ctx, x, y, rx, ry, a = 0.25) {
    ctx.fillStyle = `rgba(0,0,0,${a})`;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill();
  },

  // ---------- squash and stretch ----------
  // k goes 1 -> 0 after an event. Returns [sx, sy] (volume-ish preserving wobble).
  squash(k, amt = 0.3) {
    if (k <= 0) return [1, 1];
    const w = Math.sin(k * 14) * k * amt;
    return [1 + w, 1 - w];
  },

  // ---------- particles (shape-aware; lists run through D.updFx / D.drawFx) ----------
  confetti(list, x, y, n = 30, power = 380) {
    const cols = ['#ffd23f', '#ff2d55', '#34c759', '#3b82f6', '#a855f7', '#fb923c'];
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = power * (0.4 + Math.random() * 0.7);
      list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1 + Math.random() * 0.8, t: 0, color: cols[i % cols.length], size: 7 + Math.random() * 5, shape: 'rect', rot: Math.random() * 6, spin: (Math.random() - 0.5) * 14 });
    }
  },
  sparkles(list, x, y, n = 8, color = '#fff6b0', spread = 30) {
    for (let i = 0; i < n; i++) {
      list.push({ x: x + (Math.random() - 0.5) * spread, y: y + (Math.random() - 0.5) * spread, vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 120, life: 0.5 + Math.random() * 0.5, t: 0, color, size: 6 + Math.random() * 6, shape: 'spark', rot: 0, spin: 3 });
    }
  },
  stars(list, x, y, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 160 + Math.random() * 220;
      list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, life: 0.8 + Math.random() * 0.5, t: 0, color: '#ffd23f', size: 10 + Math.random() * 7, shape: 'star', rot: Math.random() * 3, spin: (Math.random() - 0.5) * 8 });
    }
  },
  // Expanding ring (does not fall).
  ring(list, x, y, color = '#fff', size = 60) {
    list.push({ x, y, vx: 0, vy: 0, life: 0.45, t: 0, color, size, shape: 'ring', noGrav: true });
  },
  // Called by D.drawFx for particles that carry a shape.
  shape(ctx, p, k) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = Math.min(1, k * 1.6);
    if (p.noGrav) p.vy = 0;
    if (p.shape === 'ring') {
      ctx.strokeStyle = p.color; ctx.lineWidth = 2 + 6 * k;
      ctx.beginPath(); ctx.arc(0, 0, p.size * (1.6 - k), 0, 7); ctx.stroke();
    } else {
      p.rot = (p.rot || 0) + (p.spin || 0) * 0.016;
      ctx.rotate(p.rot || 0);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else if (p.shape === 'star' || p.shape === 'spark') {
        const R = p.size * (0.6 + k * 0.4), pts = p.shape === 'star' ? 5 : 4, inner = p.shape === 'star' ? 0.45 : 0.25;
        ctx.beginPath();
        for (let i = 0; i < pts * 2; i++) {
          const a = i * Math.PI / pts - Math.PI / 2, rr = i % 2 ? R * inner : R;
          ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath(); ctx.fill();
      } else { ctx.beginPath(); ctx.arc(0, 0, p.size * (0.5 + k * 0.5), 0, 7); ctx.fill(); }
    }
    ctx.restore();
  },

  // ---------- callouts ----------
  // Big pop-up banner ("PERFECT!"). Keep one on the scene: scene.banner = Fx.banner('PERFECT!', '#ffd23f').
  banner(text, color = '#ffd23f', y = 300, life = 1.1) { return { text, color, y, life, t: 0 }; },
  updBanner(b, dt) { if (b) { b.t += dt; if (b.t >= b.life) return null; } return b; },
  drawBanner(ctx, b) {
    if (!b) return;
    const k = b.t / b.life;
    const s = k < 0.15 ? 0.4 + (k / 0.15) * 0.85 : k < 0.28 ? 1.25 - (k - 0.15) / 0.13 * 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
    ctx.translate(W / 2, b.y - k * 30);
    ctx.scale(s, s);
    ctx.rotate(-0.04);
    D.text(ctx, b.text, 0, 0, 56, b.color, 'center', '#1b1440', 900);
    ctx.restore();
  },

  // ---------- tutorial finger ----------
  // Little hand that taps (x2,y2 omitted) or drags from (x1,y1) to (x2,y2). Loops forever.
  finger(ctx, x1, y1, x2, y2, t = Game.t) {
    const drag = x2 != null;
    const c = (t * 0.9) % 1.6;
    let x = x1, y = y1, press = 0;
    if (drag) {
      const k = U.easeInOut(U.clamp((c - 0.25) / 0.9, 0, 1));
      x = U.lerp(x1, x2, k); y = U.lerp(y1, y2, k);
      press = c > 0.15 && c < 1.4 ? 1 : 0;
    } else press = c > 0.3 && c < 0.7 ? 1 : 0;
    ctx.save();
    ctx.translate(x, y);
    if (press) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4;
      const rr = drag ? 20 : 16 + ((c - 0.3) / 0.4) * 22;
      ctx.beginPath(); ctx.arc(0, 0, rr, 0, 7); ctx.stroke();
    }
    ctx.translate(8, 12 + (press ? 6 : 0));
    ctx.rotate(-0.35);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; D.rr(ctx, -13, -3, 28, 40, 13); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1b1440'; ctx.lineWidth = 3;
    D.rr(ctx, -14, -8, 28, 40, 13); ctx.fill(); ctx.stroke();
    D.rr(ctx, -5, -26, 11, 26, 5.5); ctx.fill(); ctx.stroke();
    ctx.restore();
  },

  // ---------- sound ----------
  // A rising "ding" for combos / perfects. n = 0,1,2...
  ding(n = 0) {
    const f = 520 * Math.pow(1.0595, Math.min(12, n) * 2);
    Sfx.tone(f, 0.14, 'triangle', 0.1, 0);
    Sfx.tone(f * 2, 0.18, 'sine', 0.06, 0, 0.05);
  },
  whoosh() { Sfx.noise(0.12, 0.06); Sfx.tone(420, 0.12, 'sine', 0.05, 500); },
};

if (typeof module !== 'undefined') module.exports = { Fx };
