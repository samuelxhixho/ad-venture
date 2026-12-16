// DOODLE SHIELD scene: draw one line, then survive the bees.
'use strict';

const DoodleScene = {
  bars: ['#5cc8fb', '#4d7c0f'],
  enter(level) {
    this.levelNo = level || 1;
    this.level = DoodleLevels.get(this.levelNo);
    this.S = DoodleSim.create(this.level, { mirror: this.level.mirror });
    this.fx = [];
    this.floats = [];
    this.t = 0;
    this.drawing = false;
    this.done = false;
    this.endT = 0;
    this.flowers = [];
    this.banner = null;
    this.flash = 0;
    const r = U.rng(this.levelNo * 7 + 3);
    for (let i = 0; i < 14; i++) this.flowers.push({ x: r() * W, c: ['#f472b6', '#facc15', '#f87171', '#c084fc', '#fff'][i % 5], s: 0.7 + r() * 0.6 });
    Hud.makeBarButtons(this);
  },

  update(dt, paused) {
    this.t += dt;
    D.updFx(this.fx, dt);
    D.updFloat(this.floats, dt);
    this.banner = Fx.updBanner(this.banner, dt);
    if (this.flash > 0) this.flash -= dt * 2.5;
    if (paused) return;
    const S = this.S;
    DoodleSim.step(S, dt);
    for (const e of DoodleSim.drainEvents(S)) {
      if (e.type === 'release') {
        Sfx.tone(520, 0.12, 'triangle', 0.1, 300); Sfx.tone(780, 0.14, 'triangle', 0.08, 200, 0.08);
        Fx.ring(this.fx, S.hero.x, S.hero.y - 40, '#93c5fd', 90); Fx.sparkles(this.fx, S.hero.x, S.hero.y - 40, 10, '#fff', 120);
        this.banner = Fx.banner('SHIELD UP!', '#fff', 420, 0.9);
      }
      else if (e.type === 'bump') { Sfx.limited('bump', 70, () => Sfx.tone(900 + Math.random() * 300, 0.03, 'square', 0.03)); }
      else if (e.type === 'sting') {
        Sfx.hurt(); Game.shake(10, 0.35);
        D.burst(this.fx, e.x, e.y, '#ff2d55', 18, 300, 5);
        this.flash = 1;
        this.banner = Fx.banner('OUCH!', '#ff4d6d', 330, 1.2);
      } else if (e.type === 'win') {
        this.banner = Fx.banner('SAFE!', '#7cf0a0', 330, 1.4);
        Fx.confetti(this.fx, S.hero.x, S.hero.y - 60, 60, 600);
        Fx.stars(this.fx, S.hero.x, S.hero.y - 60, 10);
        Game.shake(5, 0.25);
      }
    }
    if (S.phase === 'swarm' && S.bees.length) Sfx.limited('buzz', 220, () => Sfx.tone(140 + Math.random() * 30, 0.2, 'sawtooth', 0.025));
    if (S.result && !this.done) {
      this.endT += dt;
      if (this.endT > (S.result === 'win' ? 0.6 : 0.9)) this.finish();
    }
  },

  hint() {
    if (this.S.phase !== 'draw') return null;
    const m = this.level.mirror;
    return { pts: this.level.sol.map(p => [m ? 540 - p[0] : p[0], p[1]]) };
  },

  finish() {
    this.done = true;
    const S = this.S;
    const win = S.result === 'win';
    const stars = DoodleSim.stars(S);
    const reward = Math.floor((30 + this.levelNo * 6) * (1 + stars * 0.5) * Save.incomeMult());
    if (win) {
      const k = 'doodle' + this.levelNo;
      Save.data.stars = Save.data.stars || {};
      Save.data.stars[k] = Math.max(Save.data.stars[k] || 0, stars);
    }
    Game.show(Result, {
      win, mode: 'doodle', level: this.levelNo, reward, scene: DoodleScene,
      reason: S.phase === 'lose' ? 'Stung! Draw a tighter shield.' : '',
      stars: win ? stars : 0,
      stats: win ? [['Ink used', Math.round(S.inkUsed / S.inkMax * 100) + '%']] : null,
    });
  },

  draw(ctx) {
    const S = this.S;
    // sky, sun, clouds, rolling hills with trees
    D.bg(ctx, '#5cc8fb', '#f1fbff');
    const sg = ctx.createRadialGradient(440, 250, 10, 440, 250, 170);
    sg.addColorStop(0, 'rgba(255,248,200,0.95)'); sg.addColorStop(0.35, 'rgba(255,240,170,0.4)'); sg.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = sg; ctx.fillRect(250, 80, 300, 360);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 200 + this.t * (8 + i * 3)) % (W + 240)) - 120, cy = 330 + i * 58;
      for (const [ex, ey, rx, ry] of [[cx, cy, 64, 18], [cx + 38, cy - 12, 38, 16], [cx - 34, cy - 6, 30, 13]]) { ctx.beginPath(); ctx.ellipse(ex, ey, rx, ry, 0, 0, 7); ctx.fill(); }
    }
    ctx.fillStyle = '#a7f0c3';
    ctx.beginPath();
    ctx.moveTo(0, 700);
    for (let x = 0; x <= W; x += 30) ctx.lineTo(x, 640 - Math.sin(x * 0.012 + 2) * 40);
    ctx.lineTo(W, H); ctx.lineTo(0, H);
    ctx.fill();
    for (const tx of [60, 170, 400, 500]) {
      const ty = 640 - Math.sin(tx * 0.012 + 2) * 40 + 8;
      ctx.fillStyle = '#6fd69a'; ctx.beginPath(); ctx.arc(tx, ty - 22, 20, 0, 7); ctx.fill();
      ctx.fillStyle = '#8b5a2b'; ctx.fillRect(tx - 3, ty - 6, 6, 14);
    }
    const g2 = ctx.createLinearGradient(0, 740, 0, H);
    g2.addColorStop(0, '#86efac'); g2.addColorStop(1, '#3f9a52');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.moveTo(0, 790);
    for (let x = 0; x <= W; x += 30) ctx.lineTo(x, 760 - Math.sin(x * 0.02) * 25);
    ctx.lineTo(W, H); ctx.lineTo(0, H);
    ctx.fill();
    for (const f of this.flowers) {
      const y = 800 + f.s * 40;
      ctx.strokeStyle = '#15803d'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(f.x, y); ctx.lineTo(f.x, y - 16 * f.s); ctx.stroke();
      ctx.fillStyle = f.c;
      ctx.beginPath(); ctx.arc(f.x, y - 18 * f.s, 5 * f.s, 0, 7); ctx.fill();
    }
    // walls
    ctx.lineCap = 'round';
    for (const w of S.walls) {
      ctx.strokeStyle = '#3f3f46';
      ctx.lineWidth = w.t + 6;
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = w.t;
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1 - 3); ctx.lineTo(w.x2, w.y2 - 3); ctx.stroke();
    }
    // grass under the floor
    if (S.walls.some(w => w.y1 === 880 && w.y2 === 880)) {
      ctx.fillStyle = '#4d7c0f';
      ctx.fillRect(0, 888, W, H - 888);
    }
    // hives
    for (const h of S.hives) this.drawHive(ctx, h);
    // hero
    const h = S.hero;
    const near = S.bees.some(b => Math.hypot(b.x - h.x, b.y - (h.y - 40)) < 120);
    D.hero(ctx, h.x, h.y, 0.85, Save.skin(), {
      dead: h.dead, scared: near && !h.dead, happy: S.result === 'win',
      cheer: S.result === 'win' && Math.sin(this.t * 10) > 0,
      bob: S.result === 'win' ? -Math.abs(Math.sin(this.t * 10)) * 8 : 0,
    });
    if (this.hintT > 0 && this.hintData && S.phase === 'draw') {
      const pts = this.hintData.pts;
      ctx.save();
      ctx.globalAlpha = 0.45 + Math.sin(this.t * 6) * 0.2;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.setLineDash([14, 10]);
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (const p of pts) ctx.lineTo(p[0], p[1]);
      ctx.stroke();
      ctx.restore();
    }
    // ink
    this.drawInk(ctx, S.ink.length ? [[S.ink[0].x1, S.ink[0].y1]].concat(S.ink.map(s => [s.x2, s.y2])) : null);
    if (S.stroke.length > 1) this.drawInk(ctx, S.stroke);
    // bees
    for (const b of S.bees) this.drawBee(ctx, b);

    D.drawFx(ctx, this.fx);
    D.drawFloat(ctx, this.floats);
    if (this.flash > 0) { ctx.fillStyle = `rgba(255,50,80,${this.flash * 0.22})`; ctx.fillRect(0, 0, W, H); }
    Fx.drawBanner(ctx, this.banner);
    Hud.bar(ctx, this, 'Level ' + this.levelNo);
    this.drawInkBar(ctx, S);
    if (S.phase === 'draw' && !this.drawing) {
      Fx.infoPill(ctx, this.level.hint, W / 2, 172, 22, { minW: 300 });
      if (this.levelNo === 1) this.drawHandHint(ctx);
    }
    if (S.phase === 'swarm') {
      const n = Math.max(0, Math.ceil(S.left));
      const pulse = 1 + (S.left % 1) * 0.15;
      D.text(ctx, n > 0 ? String(n) : 'HOLD!', W / 2, 200, 70 * pulse, '#fff', 'center', '#1e3a8a');
      Fx.infoPill(ctx, 'survive the swarm', W / 2, 262, 18, { minW: 240 });
    }
  },

  drawInk(ctx, pts) {
    if (!pts || pts.length < 2) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const path = (dx, dy) => { ctx.beginPath(); ctx.moveTo(pts[0][0] + dx, pts[0][1] + dy); for (const p of pts) ctx.lineTo(p[0] + dx, p[1] + dy); ctx.stroke(); };
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = DoodleSim.INK_T + 4;
    path(2, 4);
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = DoodleSim.INK_T + 2;
    path(0, 0);
    ctx.strokeStyle = '#2f5fd6';
    ctx.lineWidth = DoodleSim.INK_T - 2;
    path(0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = Math.max(2, DoodleSim.INK_T * 0.25);
    path(0, -DoodleSim.INK_T * 0.22);
  },

  drawInkBar(ctx, S) {
    const y = 110, x0 = 70, w = W - 140;
    const k = 1 - S.inkUsed / S.inkMax;
    Fx.bar(ctx, x0, y - 14, w, 28, k, k > 0.5 ? '#3b82f6' : k > 0.2 ? '#f59e0b' : '#ef4444');
    // star marks at 50% and 20% remaining
    for (const m of [0.5, 0.2]) {
      const mx = x0 + w * m;
      D.text(ctx, '★', mx, y - 24, 18, '#facc15', 'center', '#78350f');
    }
    D.text(ctx, 'INK', x0 - 30, y + 1, 18, '#fff', 'center', '#1e3a8a', 900);
  },

  drawHive(ctx, h) {
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, -60); ctx.stroke();
    Fx.shadowEll(ctx, 4, 40, 30, 7, 0.2);
    const hg = ctx.createRadialGradient(-10, -14, 4, 0, 0, 40);
    hg.addColorStop(0, '#fbbf24'); hg.addColorStop(1, '#b45309');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 36, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#92400e'; ctx.lineWidth = 4;
    for (const y of [-18, -4, 10, 24]) {
      const half = Math.sqrt(Math.max(0, 1 - (y * y) / (36 * 36))) * 30;
      ctx.beginPath(); ctx.moveTo(-half, y); ctx.lineTo(half, y); ctx.stroke();
    }
    ctx.fillStyle = '#451a03';
    ctx.beginPath(); ctx.ellipse(0, 6, 8, 7, 0, 0, 7); ctx.fill();
    ctx.restore();
  },

  drawBee(ctx, b) {
    const a = Math.atan2(b.vy, b.vx);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(a);
    const flap = Math.sin(this.t * 60 + b.wob * 10) * 0.5 + 0.5;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.ellipse(-1, -6, 5, 3 + flap * 2, -0.4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(-1, 6, 5, 3 + flap * 2, 0.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 6.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(5, -2, 2.4, 0, 7); ctx.arc(5, 2, 2.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(5.8, -2, 1.1, 0, 7); ctx.arc(5.8, 2, 1.1, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.9)';
    ctx.fillStyle = '#111';
    ctx.fillRect(-3, -5, 2.5, 10);
    ctx.fillRect(2, -5, 2.5, 10);
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(-12, -1.5); ctx.lineTo(-12, 1.5); ctx.fill();
    ctx.restore();
  },

  drawHandHint(ctx) {
    const h = this.S.hero;
    const k = (this.t % 2) / 2;
    const a = Math.PI + k * Math.PI;
    const x = h.x + Math.cos(a) * 95, y = h.y + Math.sin(a) * 95;
    ctx.strokeStyle = 'rgba(31,41,55,0.35)';
    ctx.lineWidth = 8;
    ctx.setLineDash([10, 12]);
    ctx.beginPath(); ctx.arc(h.x, h.y, 95, Math.PI, a); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#1b1440';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(x + 6, y + 26, 14, 18, 0, 0, 7); ctx.fill(); ctx.stroke();
    D.rr(ctx, x, y, 10, 26, 5); ctx.fill(); ctx.stroke();
  },

  down(x, y) {
    if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'doodle'); return; }
    if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(DoodleScene, this.levelNo); return; }
    if (Hud.tryHint(this, x, y)) return;
    if (DoodleSim.beginStroke(this.S, x, y)) this.drawing = true;
  },
  move(x, y) {
    if (!this.drawing) return;
    if (!DoodleSim.extendStroke(this.S, x, y)) {
      this.drawing = false;
      DoodleSim.endStroke(this.S);
    } else if (Math.random() < 0.3) {
      Sfx.limited('pen', 60, () => Sfx.tone(2000 + Math.random() * 500, 0.02, 'triangle', 0.02));
    }
  },
  up() {
    if (!this.drawing) return;
    this.drawing = false;
    DoodleSim.endStroke(this.S);
  },
  key(k) {
    if (k === 'r' || k === 'R') Game.go(DoodleScene, this.levelNo);
    if (k === 'Escape') Game.go(ModeHub, 'doodle');
  },
};
