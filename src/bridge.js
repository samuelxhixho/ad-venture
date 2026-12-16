// BRIDGE DRAW scene: draw one plank bridge across the gaps (ink limited), then the car drives over it.
'use strict';

const BridgeScene = {
  bars: ['#ffb36b', '#2a1650'],
  enter(level) {
    this.levelNo = level || 1;
    this.L = BridgeGen.generate(this.levelNo);
    this.poly = [];
    this.used = 0;
    this.drawing = false;
    this.phase = 'draw'; // draw -> drive -> done
    this.S = null;
    this.t = 0;
    this.fx = [];
    this.floats = [];
    this.banner = null;
    this.squashT = 0;
    this.endT = 0;
    this.shown = false;
    this.result = null;
    this.flash = 0;
    this.carX = this.L.startX; this.carY = this.L.yL - BridgeGen.R; this.carAng = 0;
    Hud.makeBarButtons(this);
  },

  hint() { return this.phase === 'draw' ? { pts: this.L.ref } : null; },

  startDrive() {
    this.phase = 'drive';
    this.S = BridgeGen.makeSim(this.L, this.poly);
    Sfx.tone(300, 0.2, 'sawtooth', 0.08, 300);
  },

  update(dt, paused) {
    this.t += dt;
    D.updFx(this.fx, dt);
    D.updFloat(this.floats, dt);
    this.banner = Fx.updBanner(this.banner, dt);
    if (this.squashT > 0) this.squashT -= dt * 3;
    if (this.flash > 0) this.flash -= dt * 2;
    if (paused) return;
    if (this.phase === 'drive' && this.S) {
      const S = this.S;
      BridgeGen.step(S, dt);
      this.carX = S.x; this.carY = S.y; this.carAng = S.ang;
      if (S.grounded && S.vx > 20 && Math.random() < dt * 24) {
        D.burst(this.fx, S.x - 18, S.y + BridgeGen.R, 'rgba(255,230,200,0.75)', 1, 60, 5);
      }
      for (const e of S.events.splice(0)) {
        if (e.type === 'land') { this.squashT = 1; Sfx.thud(); D.burst(this.fx, e.x, e.y, '#fde68a', 6, 160, 4); Game.shake(3, 0.1); }
        else if (e.type === 'win') {
          this.result = 'win'; this.phase = 'done';
          Fx.confetti(this.fx, this.L.flagX, this.L.flagY - 40, 60, 600);
          Fx.stars(this.fx, this.L.flagX, this.L.flagY - 60, 10);
          this.banner = Fx.banner('MADE IT!', '#ffd23f', 330, 1.4);
          Game.shake(6, 0.3);
        }
      }
      if (S.result === 'lose' && !this.result) {
        this.result = 'lose'; this.phase = 'done';
        this.flash = 1; Game.shake(9, 0.35);
        D.burst(this.fx, S.x, Math.min(S.y, 900), '#ef4444', 18, 300, 5);
        this.banner = Fx.banner(S.reason.indexOf('pit') >= 0 ? 'SPLASH!' : 'STUCK!', '#ff4d6d', 330, 1.3);
      }
    }
    if (this.result) {
      this.endT += dt;
      if (this.endT > (this.result === 'win' ? 1.2 : 1.1) && !this.shown) this.finish();
    }
  },

  finish() {
    this.shown = true;
    const win = this.result === 'win';
    const ratio = this.used / this.L.refLen;
    const stars = win ? (ratio <= 1.15 ? 3 : ratio <= 1.45 ? 2 : 1) : 0;
    const reward = Math.floor((30 + this.levelNo * 7) * (1 + stars * 0.4) * Save.incomeMult());
    if (win) {
      Save.data.stars = Save.data.stars || {};
      Save.data.stars['bridge' + this.levelNo] = Math.max(Save.data.stars['bridge' + this.levelNo] || 0, stars);
    }
    Game.show(Result, {
      win, mode: 'bridge', level: this.levelNo, reward, scene: BridgeScene, stars,
      reason: this.S ? this.S.reason : '',
      stats: win ? [['Ink used', Math.round(this.used / this.L.ink * 100) + '%']] : null,
    });
  },

  // ---------- drawing ----------
  draw(ctx) {
    const L = this.L;
    D.bg(ctx, '#ffb36b', '#5b2d8f');
    // sun and far mountains
    const sg = ctx.createRadialGradient(400, 300, 10, 400, 300, 200);
    sg.addColorStop(0, 'rgba(255,245,200,0.95)'); sg.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = sg; ctx.fillRect(200, 100, 340, 400);
    ctx.fillStyle = '#7a3fa0';
    ctx.beginPath(); ctx.moveTo(0, 720);
    for (let x = 0; x <= W; x += 30) ctx.lineTo(x, 470 - Math.abs(Math.sin(x * 0.011 + 1)) * 120 + Math.sin(this.t * 0.2) * 0);
    ctx.lineTo(W, 720); ctx.fill();
    // pit: dark depths with spikes
    const pg = ctx.createLinearGradient(0, 560, 0, H);
    pg.addColorStop(0, 'rgba(30,10,50,0)'); pg.addColorStop(1, 'rgba(20,5,35,0.95)');
    ctx.fillStyle = pg; ctx.fillRect(0, 560, W, H - 560);
    for (let x = 0; x < W; x += 26) {
      ctx.fillStyle = '#e5e7eb'; ctx.beginPath(); ctx.moveTo(x, 960); ctx.lineTo(x + 13, 905); ctx.lineTo(x + 26, 960); ctx.fill();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(x + 6, 940); ctx.lineTo(x + 13, 905); ctx.lineTo(x + 20, 940); ctx.fill();
    }
    // platforms (cliffs and pillars)
    for (const p of L.platforms) this.drawRock(ctx, Math.max(0, p.x0), Math.min(W, p.x1), p.y);
    for (const s of L.segs) {
      ctx.strokeStyle = '#4d7c0f'; ctx.lineWidth = 12; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s[0], s[1] + 6); ctx.lineTo(s[2], s[3] + 6); ctx.stroke();
      ctx.strokeStyle = '#84cc16'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(s[0], s[1] + 3); ctx.lineTo(s[2], s[3] + 3); ctx.stroke();
    }
    this.drawFlag(ctx);
    // hint
    if (this.hintT > 0 && this.hintData && this.phase === 'draw') {
      const pts = this.hintData.pts;
      ctx.save();
      ctx.globalAlpha = 0.5 + Math.sin(this.t * 6) * 0.2;
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.setLineDash([14, 10]);
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1] - 6); for (const p of pts) ctx.lineTo(p[0], p[1] - 6); ctx.stroke();
      ctx.restore();
    }
    this.drawPlank(ctx);
    this.drawCar(ctx);
    D.drawFx(ctx, this.fx);
    D.drawFloat(ctx, this.floats);
    if (this.flash > 0) { ctx.fillStyle = `rgba(255,50,80,${this.flash * 0.2})`; ctx.fillRect(0, 0, W, H); }
    Hud.bar(ctx, this, 'Level ' + this.levelNo);
    const left = Math.max(0, 1 - this.used / L.ink);
    Fx.bar(ctx, 70, 98, W - 140, 28, left, left > 0.5 ? '#fb923c' : left > 0.2 ? '#f59e0b' : '#ef4444');
    D.text(ctx, 'INK', 40, 113, 18, '#fff', 'center', '#7c2d12', 900);
    Fx.drawBanner(ctx, this.banner);
    if (this.phase === 'draw' && !this.drawing && this.poly.length === 0) {
      Fx.infoPill(ctx, this.levelNo <= 2 ? 'Draw a bridge across the gap!' : 'Draw a bridge. Save ink!', W / 2, 170, 21, { minW: 380 });
      if (this.levelNo <= 2) {
        const g0 = L.gaps[0], gl = L.gaps[L.gaps.length - 1];
        Fx.finger(ctx, g0.x0 - 14, L.yL - 10, gl.x1 + 14, L.yR - 10);
      }
    }
  },

  drawRock(ctx, x0, x1, y) {
    const w = x1 - x0;
    if (w <= 0) return;
    const g = ctx.createLinearGradient(0, y, 0, H);
    g.addColorStop(0, '#b45f2c'); g.addColorStop(1, '#4a2410');
    ctx.fillStyle = g;
    D.rr(ctx, x0 - 20, y, w + 40, H - y + 40, 16); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    for (let yy = y + 40; yy < H; yy += 56) ctx.fillRect(x0, yy, w, 4);
    // grass cap
    Fx.gloss(ctx, x0 - 6, y - 8, w + 12, 20, '#65c93a', { r: 9, shadow: false, rim: 1.5 });
  },

  drawFlag(ctx) {
    const L = this.L, x = L.flagX, y = L.flagY;
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 90); ctx.stroke();
    const wave = Math.sin(this.t * 6) * 5;
    ctx.fillStyle = '#22c55e';
    ctx.beginPath(); ctx.moveTo(x, y - 90); ctx.quadraticCurveTo(x + 24, y - 96 + wave, x + 46, y - 80); ctx.quadraticCurveTo(x + 24, y - 70 - wave, x, y - 62); ctx.fill();
    ctx.strokeStyle = '#14532d'; ctx.lineWidth = 2; ctx.stroke();
    // checkered finish line
    for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#111827'; ctx.fillRect(x - 24 + i * 8, y - 4, 8, 4); }
  },

  drawPlank(ctx) {
    const pts = this.poly;
    if (pts.length < 2) return;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const path = (dx, dy) => { ctx.beginPath(); ctx.moveTo(pts[0][0] + dx, pts[0][1] + dy); for (const p of pts) ctx.lineTo(p[0] + dx, p[1] + dy); ctx.stroke(); };
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 14; path(2, 4);
    ctx.strokeStyle = '#5b2a0a'; ctx.lineWidth = 14; path(0, 0);
    ctx.strokeStyle = '#d99a52'; ctx.lineWidth = 10; path(0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 3; path(0, -3);
    ctx.strokeStyle = 'rgba(91,42,10,0.55)'; ctx.lineWidth = 10; ctx.setLineDash([2, 14]); path(0, 0); ctx.setLineDash([]);
  },

  drawCar(ctx) {
    const R = BridgeGen.R;
    const sq = Fx.squash(this.squashT, 0.18);
    ctx.save();
    ctx.translate(this.carX, this.carY);
    ctx.rotate(this.carAng);
    ctx.scale(sq[0], sq[1]);
    Fx.shadowEll(ctx, 0, R + 2, 26, 5, 0.22);
    const body = Save.skin().body;
    // wheels
    for (const wx of [-17, 17]) {
      ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(wx, 2, R, 0, 7); ctx.fill();
      ctx.save(); ctx.translate(wx, 2); ctx.rotate(this.t * (this.S ? this.S.vx / R : 0));
      ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.arc(0, 0, R * 0.5, 0, 7); ctx.fill();
      ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-R * 0.5, 0); ctx.lineTo(R * 0.5, 0); ctx.stroke();
      ctx.restore();
    }
    Fx.gloss(ctx, -30, -22, 60, 24, body, { r: 9, shadow: false });
    Fx.gloss(ctx, -14, -38, 32, 20, Fx.shade(body, 0.1), { r: 8, shadow: false, rim: 1.5 });
    ctx.fillStyle = '#bfdbfe'; D.rr(ctx, -10, -34, 12, 12, 3); ctx.fill(); D.rr(ctx, 5, -34, 10, 12, 3); ctx.fill();
    ctx.fillStyle = '#fef08a'; ctx.fillRect(27, -16, 4, 7);
    // little driver
    ctx.fillStyle = '#ffd7b0'; ctx.beginPath(); ctx.arc(-1, -29, 4, 0, 7); ctx.fill();
    ctx.restore();
  },

  // ---------- input ----------
  down(x, y) {
    if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'bridge'); return; }
    if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(BridgeScene, this.levelNo); return; }
    if (Hud.tryHint(this, x, y)) return;
    if (this.phase !== 'draw' || this.poly.length) return;
    if (y < 150) return;
    this.poly = [[x, y]];
    this.drawing = true;
  },
  move(x, y) {
    if (!this.drawing) return;
    const p = this.poly[this.poly.length - 1];
    const d = Math.hypot(x - p[0], y - p[1]);
    if (d < 7) return;
    const room = this.L.ink - this.used;
    if (d >= room) {
      // out of ink: clip the last point and let go
      this.poly.push([p[0] + (x - p[0]) * room / d, p[1] + (y - p[1]) * room / d]);
      this.used = this.L.ink;
      this.release();
      return;
    }
    this.poly.push([x, y]);
    this.used += d;
    Sfx.limited('pen', 70, () => Sfx.tone(900 + this.used * 0.6, 0.03, 'triangle', 0.03));
  },
  up() { if (this.drawing) this.release(); },
  release() {
    this.drawing = false;
    if (this.poly.length < 2 || BridgeGen.polyLen(this.poly) < 30) { this.poly = []; this.used = 0; return; }
    this.startDrive();
  },
  key(k) {
    if (k === 'r' || k === 'R') Game.go(BridgeScene, this.levelNo);
    if (k === 'Escape') Game.go(ModeHub, 'bridge');
  },
};

// Icon for the mode cards: two cliffs, a plank bridge and a little car.
BridgeScene.icon = function (ctx, t) {
  ctx.fillStyle = '#b45f2c'; D.rr(ctx, -110, 5, 78, 70, 8); ctx.fill(); D.rr(ctx, 32, -5, 78, 80, 8); ctx.fill();
  ctx.fillStyle = '#65c93a'; D.rr(ctx, -112, 0, 82, 14, 6); ctx.fill(); D.rr(ctx, 30, -10, 82, 14, 6); ctx.fill();
  ctx.strokeStyle = '#d99a52'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-40, 0); ctx.lineTo(40, -9); ctx.stroke();
  const k = (t * 0.4) % 1, cx = -80 + k * 160, cy = k < 0.3 ? -12 : k < 0.7 ? -12 + (k - 0.3) / 0.4 * -9 : -22;
  ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(cx - 10, cy + 2, 6, 0, 7); ctx.arc(cx + 10, cy + 2, 6, 0, 7); ctx.fill();
  ctx.fillStyle = Save.skin().body; D.rr(ctx, cx - 18, cy - 14, 36, 14, 5); ctx.fill(); D.rr(ctx, cx - 8, cy - 24, 18, 12, 4); ctx.fill();
  ctx.strokeStyle = '#78350f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(92, -10); ctx.lineTo(92, -50); ctx.stroke();
  ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.moveTo(92, -50); ctx.lineTo(112, -43); ctx.lineTo(92, -36); ctx.fill();
};
