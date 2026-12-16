// PERFECT STACK scene: tap to drop the sliding block. Only the overlap stays. Reach the target height.
'use strict';

const StackScene = {
  bars: ['#0369a1', '#1e1b4b'],
  BASE: 800, // y of the top of the base block (world, before camera)
  enter(level) {
    this.levelNo = level || 1;
    this.L = StackGen.params(this.levelNo);
    this.hue = (this.levelNo * 47) % 360;
    this.blocks = [{ x: 270, w: this.L.w0 + 20, perfect: false, y0: 0 }]; // base slightly wider
    this.placed = 0;
    this.streak = 0;
    this.perfects = 0;
    this.falling = [];  // overhang pieces + a missed block
    this.cam = 0;
    this.t = 0;
    this.fx = [];
    this.floats = [];
    this.rings = [];
    this.result = null;
    this.endT = 0;
    this.shown = false;
    this.wobble = 0;
    this.top = { x: 270, w: this.L.w0 };
    this.spawn();
    Hud.makeBarButtons(this);
  },

  topY() { return this.BASE - this.blocks.length * StackGen.BH + StackGen.BH; }, // y of the top face of the tower
  spawn() {
    const w = this.top.w;
    const left = this.blocks.length % 2 === 0;
    this.cur = { x: left ? w / 2 + 6 : W - w / 2 - 6, w, dir: left ? 1 : -1, drop: null, y: this.topY() - StackGen.BH - 90 };
  },

  update(dt, paused) {
    this.t += dt;
    D.updFx(this.fx, dt);
    D.updFloat(this.floats, dt);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter(r => r.t < 0.5);
    for (const f of this.falling) { f.vy += 1600 * dt; f.y += f.vy * dt; f.a += f.va * dt; f.x += f.vx * dt; }
    this.falling = this.falling.filter(f => f.y < 1400);
    if (this.wobble > 0) this.wobble -= dt;
    // camera follows the top of the tower
    const want = Math.max(0, 480 - (this.topY() - StackGen.BH * 1.2));
    this.cam += (want - this.cam) * Math.min(1, dt * 5);
    if (paused) return;
    const c = this.cur;
    if (c && !this.result) {
      if (c.drop) {
        c.drop.vy += 3600 * dt;
        c.y += c.drop.vy * dt;
        if (c.y >= c.drop.to) { c.y = c.drop.to; this.land(); }
      } else {
        const v = StackGen.speed(this.L, this.placed);
        c.x += c.dir * v * dt;
        const lo = c.w / 2 + 6, hi = W - c.w / 2 - 6;
        if (c.x > hi) { c.x = hi; c.dir = -1; }
        if (c.x < lo) { c.x = lo; c.dir = 1; }
      }
    }
    if (this.result) {
      this.endT += dt;
      if (this.endT > (this.result === 'win' ? 1.3 : 1.1) && !this.shown) this.finish();
    }
  },

  land() {
    const c = this.cur;
    this.cur = null;
    const r = StackGen.land(this.L, this.top, { x: c.x, w: c.w }, this.streak);
    const y = this.topY() - StackGen.BH;
    if (!r.ok) {
      // missed: the block keeps falling
      this.falling.push({ x: c.x, y, w: c.w, vy: 50, vx: c.dir * 40, a: 0, va: c.dir * 1.4, hue: this.nextHue() });
      this.result = 'lose';
      this.streak = 0;
      Sfx.hurt();
      Game.shake(8, 0.3);
      D.floater(this.floats, W / 2, 330 - this.cam, 'MISSED!', '#ff2d55', 54);
      return;
    }
    if (r.cut) {
      const cutX = r.cut.x;
      this.falling.push({ x: cutX, y, w: r.cut.w, vy: 0, vx: (cutX < c.x ? -1 : 1) * 40, a: 0, va: (cutX < c.x ? -1 : 1) * 1.2, hue: this.nextHue() });
      Sfx.thud();
    }
    this.blocks.push({ x: r.block.x, w: r.block.w, perfect: r.perfect, hue: this.nextHue() });
    this.placed++;
    this.top = r.block;
    this.streak = r.streak;
    const sy = y + this.cam;
    if (r.perfect) {
      this.perfects++;
      this.rings.push({ x: r.block.x, y, w: r.block.w, t: 0 });
      Sfx.tone(520 + Math.min(8, this.streak) * 90, 0.14, 'square', 0.1, 200);
      Sfx.tone(780 + Math.min(8, this.streak) * 90, 0.12, 'triangle', 0.08, 0, 0.07);
      D.burst(this.fx, r.block.x, sy - this.cam, '#fff', 10, 220, 4);
      D.floater(this.floats, r.block.x, y - 30, this.streak >= 3 ? 'PERFECT x' + this.streak : 'PERFECT!', '#ffd23f', 28);
      buzz(15);
    } else {
      Sfx.tone(300, 0.06, 'triangle', 0.09);
    }
    this.wobble = 0.25;
    if (this.placed >= this.L.target) {
      this.result = 'win';
      Sfx.win();
      D.burst(this.fx, this.top.x, y, '#ffd23f', 40, 450, 6);
      D.floater(this.floats, W / 2, 330 - this.cam, 'SKY HIGH!', '#ffd23f', 54);
      return;
    }
    this.spawn();
  },

  nextHue() { return (this.hue + this.blocks.length * 13) % 360; },

  finish() {
    this.shown = true;
    const win = this.result === 'win';
    const frac = this.perfects / this.L.target;
    const stars = win ? (frac >= 0.6 ? 3 : frac >= 0.3 ? 2 : 1) : 0;
    const reward = Math.floor((30 + this.levelNo * 7) * (1 + stars * 0.4) * Save.incomeMult());
    if (win) {
      Save.data.stars = Save.data.stars || {};
      Save.data.stars['stack' + this.levelNo] = Math.max(Save.data.stars['stack' + this.levelNo] || 0, stars);
    }
    Game.show(Result, {
      win, mode: 'stack', level: this.levelNo, reward, scene: StackScene, stars,
      reason: `Stopped at ${this.placed} of ${this.L.target} blocks.`,
      stats: win ? [['Perfect drops', `${this.perfects} of ${this.L.target}`]] : null,
    });
  },

  draw(ctx) {
    D.bg(ctx, '#0369a1', '#1e1b4b');
    // parallax clouds
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let i = 0; i < 6; i++) {
      const y = ((i * 190 + this.cam * 0.35) % 1100) - 100;
      const x = (i * 163 + Math.sin(this.t * 0.2 + i) * 20) % W;
      ctx.beginPath(); ctx.ellipse(x, y, 70, 22, 0, 0, 7); ctx.ellipse(x + 40, y - 14, 44, 20, 0, 0, 7); ctx.fill();
    }
    ctx.save();
    ctx.translate(0, this.cam);
    // ground pillar for the base
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, this.BASE + StackGen.BH, W, 900);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(0, this.BASE + StackGen.BH, W, 12);
    // the tower
    const wob = this.wobble > 0 ? Math.sin(this.wobble * 50) * this.wobble * 6 : 0;
    this.blocks.forEach((b, i) => {
      const y = this.BASE - i * StackGen.BH + StackGen.BH;
      const sway = wob * (i / Math.max(8, this.blocks.length));
      this.drawBlock(ctx, b.x + sway, y - StackGen.BH, b.w, i === 0 ? 215 : b.hue === undefined ? this.hue : b.hue, i === 0);
    });
    for (const r of this.rings) {
      ctx.globalAlpha = 1 - r.t / 0.5;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
      D.rr(ctx, r.x - r.w / 2 - r.t * 40, r.y - r.t * 20, r.w + r.t * 80, StackGen.BH + r.t * 40, 8);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (this.cur) this.drawBlock(ctx, this.cur.x, this.cur.y, this.cur.w, this.nextHue(), false);
    for (const f of this.falling) {
      ctx.save();
      ctx.translate(f.x, f.y + StackGen.BH / 2);
      ctx.rotate(f.a);
      this.drawBlock(ctx, 0, -StackGen.BH / 2, f.w, f.hue, false);
      ctx.restore();
    }
    // the hero rides the finished tower
    if (this.result === 'win') {
      D.hero(ctx, this.top.x, this.topY() - 2, 1.2, Save.skin(), { happy: true, cheer: Math.sin(this.t * 8) > 0, bob: -Math.abs(Math.sin(this.t * 9)) * 14 });
    }
    D.drawFx(ctx, this.fx);
    D.drawFloat(ctx, this.floats);
    ctx.restore();
    Hud.bar(ctx, this, 'Level ' + this.levelNo);
    // progress
    const k = this.placed / this.L.target;
    D.rr(ctx, 30, 100, W - 60, 22, 11); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();
    D.rr(ctx, 30, 100, Math.max(22, (W - 60) * k), 22, 11); ctx.fillStyle = '#facc15'; ctx.fill();
    D.text(ctx, `${this.placed} / ${this.L.target} blocks`, W / 2, 111, 15, '#fff', 'center', '#1b1440');
    if (this.streak >= 2) D.text(ctx, 'COMBO x' + this.streak, W / 2, 150, 24, '#ffd23f');
    if (this.levelNo <= 2 && this.placed < 2 && !this.result) D.text(ctx, 'Tap to drop. Line it up!', W / 2, 190, 24, '#fff', 'center', null);
  },

  drawBlock(ctx, cx, y, w, hue, base) {
    const BH = StackGen.BH;
    const x = cx - w / 2;
    D.rr(ctx, x + 3, y + 5, w, BH, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fill();
    D.rr(ctx, x, y, w, BH, 8);
    const g = ctx.createLinearGradient(0, y, 0, y + BH);
    g.addColorStop(0, `hsl(${hue},80%,62%)`);
    g.addColorStop(1, `hsl(${hue},75%,42%)`);
    ctx.fillStyle = base ? '#475569' : g;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    D.rr(ctx, x + 6, y + 4, w - 12, 7, 4);
    ctx.fill();
  },

  down(x, y) {
    if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'stack'); return; }
    if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(StackScene, this.levelNo); return; }
    if (this.result || !this.cur || this.cur.drop) return;
    this.cur.drop = { vy: 500, to: this.topY() - StackGen.BH };
    Sfx.tone(240, 0.06, 'triangle', 0.07);
  },
  key(k) {
    if (k === 'r' || k === 'R') Game.go(StackScene, this.levelNo);
    if (k === 'Escape') Game.go(ModeHub, 'stack');
    if ((k === ' ' || k === 'Enter') && this.cur && !this.cur.drop && !this.result) this.down(W / 2, H / 2);
  },
};
