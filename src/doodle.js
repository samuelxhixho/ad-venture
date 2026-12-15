// DOODLE SHIELD scene: draw one line, then survive the bees.
'use strict';

const DoodleScene = {
  bars: ['#7dd3fc', '#4d7c0f'],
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
    const r = U.rng(this.levelNo * 7 + 3);
    for (let i = 0; i < 14; i++) this.flowers.push({ x: r() * W, c: ['#f472b6', '#facc15', '#f87171', '#c084fc', '#fff'][i % 5], s: 0.7 + r() * 0.6 });
    Hud.makeBarButtons(this);
  },

  update(dt, paused) {
    this.t += dt;
    D.updFx(this.fx, dt);
    D.updFloat(this.floats, dt);
    if (paused) return;
    const S = this.S;
    DoodleSim.step(S, dt);
    for (const e of DoodleSim.drainEvents(S)) {
      if (e.type === 'release') { Sfx.tone(520, 0.12, 'triangle', 0.1, 300); }
      else if (e.type === 'bump') { Sfx.limited('bump', 70, () => Sfx.tone(900 + Math.random() * 300, 0.03, 'square', 0.03)); }
      else if (e.type === 'sting') {
        Sfx.hurt(); Game.shake(10, 0.35);
        D.burst(this.fx, e.x, e.y, '#ff2d55', 18, 300, 5);
        D.floater(this.floats, S.hero.x, S.hero.y - 110, 'OUCH!', '#ff2d55', 40);
      } else if (e.type === 'win') {
        D.floater(this.floats, W / 2, 400, 'SAFE!', '#7cf0a0', 56);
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
    // sky + hills
    D.bg(ctx, '#7dd3fc', '#e0f2fe');
    ctx.fillStyle = '#bbf7d0';
    ctx.beginPath();
    ctx.moveTo(0, 700);
    for (let x = 0; x <= W; x += 30) ctx.lineTo(x, 640 - Math.sin(x * 0.012 + 2) * 40);
    ctx.lineTo(W, H); ctx.lineTo(0, H);
    ctx.fill();
    ctx.fillStyle = '#86efac';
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
      ctx.strokeStyle = '#a16207';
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
    Hud.bar(ctx, this, 'Level ' + this.levelNo);
    this.drawInkBar(ctx, S);
    if (S.phase === 'draw' && !this.drawing) {
      D.text(ctx, this.level.hint, W / 2, 175, 24, '#fff', 'center', '#1e3a8a');
      if (this.levelNo === 1) this.drawHandHint(ctx);
    }
    if (S.phase === 'swarm') {
      const n = Math.max(0, Math.ceil(S.left));
      const pulse = 1 + (S.left % 1) * 0.15;
      D.text(ctx, n > 0 ? String(n) : 'HOLD!', W / 2, 200, 70 * pulse, '#fff', 'center', '#1e3a8a');
      D.text(ctx, 'survive the swarm', W / 2, 250, 20, '#1e3a8a', 'center', null, 800);
    }
  },

  drawInk(ctx, pts) {
    if (!pts || pts.length < 2) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = DoodleSim.INK_T + 4;
    ctx.beginPath(); ctx.moveTo(pts[0][0] + 2, pts[0][1] + 3);
    for (const p of pts) ctx.lineTo(p[0] + 2, p[1] + 3);
    ctx.stroke();
    ctx.strokeStyle = '#1f2937';
    ctx.lineWidth = DoodleSim.INK_T;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts) ctx.lineTo(p[0], p[1]);
    ctx.stroke();
  },

  drawInkBar(ctx, S) {
    const y = 110, x0 = 70, w = W - 140;
    const k = 1 - S.inkUsed / S.inkMax;
    D.rr(ctx, x0, y - 11, w, 22, 11);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fill();
    if (k > 0.01) {
      D.rr(ctx, x0, y - 11, Math.max(22, w * k), 22, 11);
      ctx.fillStyle = k > 0.5 ? '#1f2937' : k > 0.2 ? '#7c2d12' : '#dc2626';
      ctx.fill();
    }
    // star marks at 50% and 20% remaining
    for (const m of [0.5, 0.2]) {
      const mx = x0 + w * m;
      ctx.fillStyle = '#facc15';
      D.text(ctx, '★', mx, y - 18, 18, '#facc15', 'center', '#78350f');
    }
    D.text(ctx, 'INK', x0 - 30, y + 1, 18, '#1f2937', 'center', null, 900);
  },

  drawHive(ctx, h) {
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, -60); ctx.stroke();
    ctx.fillStyle = '#d97706';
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
    ctx.beginPath(); ctx.ellipse(0, 0, 8, 5.5, 0, 0, 7); ctx.fill();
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
