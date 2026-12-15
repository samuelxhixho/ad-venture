// HUNGRY HOLE scene: drag the hole; swallow anything smaller; clear the field before time runs out.
'use strict';

const HoleScene = {
  bars: ['#86efac', '#4ade80'],
  enter(level) {
    this.levelNo = level || 1;
    this.L = HoleGen.generate(this.levelNo);
    this.objs = this.L.objs.map(o => Object.assign({ eaten: false, fall: 0, wob: 0 }, o));
    this.total = this.objs.length;
    this.hole = { x: W / 2, y: 820, r: HoleGen.START_R, shown: HoleGen.START_R };
    this.time = this.L.time;
    this.t = 0;
    this.started = false;
    this.drag = null;
    this.fx = [];
    this.floats = [];
    this.result = null;
    this.endT = 0;
    this.shown = false;
    this.combo = 0;
    this.comboT = 0;
    Hud.makeBarButtons(this);
  },

  update(dt, paused) {
    this.t += dt;
    D.updFx(this.fx, dt);
    D.updFloat(this.floats, dt);
    if (paused) return;
    const h = this.hole;
    h.shown += (h.r - h.shown) * Math.min(1, dt * 6);
    if (this.started && !this.result) {
      this.time -= dt;
      if (this.comboT > 0) this.comboT -= dt; else this.combo = 0;
      for (const o of this.objs) {
        if (o.eaten) continue;
        const d = Math.hypot(o.x - h.x, o.y - h.y);
        if (o.r < h.r * HoleGen.FIT && d < h.r - o.r * 0.35) {
          o.eaten = true;
          o.fall = 0.001;
          o.fx0 = o.x; o.fy0 = o.y;
          h.r = HoleGen.grow(h.r, o.r);
          this.combo++;
          this.comboT = 0.8;
          Sfx.limited('gulp', 40, () => Sfx.tone(500 - Math.min(300, o.r * 4) + this.combo * 15, 0.09, 'sine', 0.1, -200));
          if (this.combo % 5 === 0) D.floater(this.floats, h.x, h.y - h.r - 30, 'COMBO x' + this.combo, '#ffd23f', 26);
        } else if (d < h.r + o.r * 0.2 && o.r >= h.r * HoleGen.FIT) {
          o.wob = 0.2; // too big: wobble on the rim
        }
      }
      if (this.objs.every(o => o.eaten)) {
        this.result = 'win';
        Sfx.win();
        D.floater(this.floats, W / 2, 400, 'ALL GONE!', '#ffd23f', 52);
      } else if (this.time <= 0) {
        this.time = 0;
        this.result = 'lose';
        Sfx.hurt();
        D.floater(this.floats, W / 2, 400, "TIME'S UP!", '#ff2d55', 50);
      }
    }
    for (const o of this.objs) {
      if (o.fall > 0 && o.fall < 1) o.fall = Math.min(1, o.fall + dt * 3);
      if (o.wob > 0) o.wob -= dt;
    }
    if (this.result) {
      this.endT += dt;
      if (this.endT > 1 && !this.shown) this.finish();
    }
  },

  finish() {
    this.shown = true;
    const win = this.result === 'win';
    const frac = this.time / this.L.time;
    const stars = win ? (frac >= 0.4 ? 3 : frac >= 0.2 ? 2 : 1) : 0;
    const eaten = this.objs.filter(o => o.eaten).length;
    const reward = Math.floor((30 + this.levelNo * 7 + Math.ceil(this.time)) * (1 + stars * 0.4) * Save.incomeMult());
    if (win) {
      Save.data.stars = Save.data.stars || {};
      Save.data.stars['hole' + this.levelNo] = Math.max(Save.data.stars['hole' + this.levelNo] || 0, stars);
    }
    Game.show(Result, {
      win, mode: 'hole', level: this.levelNo, reward, scene: HoleScene, stars,
      reason: `Ate ${eaten} of ${this.total}. Eat small stuff first!`,
      stats: win ? [['Time left', Math.ceil(this.time) + 's']] : null,
    });
  },

  draw(ctx) {
    // park ground
    D.bg(ctx, '#86efac', '#4ade80');
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    for (let y = 150; y < H; y += 80) for (let x = (y / 80) % 2 ? 0 : 40; x < W; x += 80) ctx.fillRect(x, y, 40, 40);
    // path
    ctx.strokeStyle = 'rgba(234,179,8,0.35)';
    ctx.lineWidth = 50;
    ctx.beginPath(); ctx.moveTo(-20, 300); ctx.bezierCurveTo(200, 400, 300, 600, 560, 700); ctx.stroke();
    const h = this.hole;
    // hole
    const g = ctx.createRadialGradient(h.x, h.y, h.shown * 0.2, h.x, h.y, h.shown);
    g.addColorStop(0, '#000');
    g.addColorStop(0.8, '#111827');
    g.addColorStop(1, '#374151');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(h.x, h.y, h.shown, 0, 7); ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = Save.skin().body;
    ctx.stroke();
    // falling objects (inside the hole)
    ctx.save();
    ctx.beginPath(); ctx.arc(h.x, h.y, h.shown, 0, 7); ctx.clip();
    for (const o of this.objs) {
      if (!o.eaten || o.fall >= 1) continue;
      const k = U.ease(o.fall);
      this.drawObj(ctx, o, U.lerp(o.fx0, h.x, k), U.lerp(o.fy0, h.y, k) + k * 20, 1 - k * 0.8);
    }
    ctx.restore();
    // remaining objects (big first, small on top)
    for (const o of this.objs) {
      if (o.eaten) continue;
      const w = o.wob > 0 ? Math.sin(o.wob * 60) * 3 : 0;
      this.drawObj(ctx, o, o.x + w, o.y, 1);
    }
    D.drawFx(ctx, this.fx);
    D.drawFloat(ctx, this.floats);
    Hud.bar(ctx, this, 'Level ' + this.levelNo);
    // timer + progress
    const eaten = this.objs.filter(o => o.eaten).length;
    D.rr(ctx, 20, 92, W - 40, 40, 20);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    const k = eaten / this.total;
    D.rr(ctx, 30, 102, (W - 200) * Math.max(0.04, k), 20, 10);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    D.text(ctx, `${eaten}/${this.total}`, 30 + (W - 200) / 2, 113, 16, '#fff', 'center', '#000');
    const tl = Math.ceil(this.time);
    D.text(ctx, '⏱ ' + tl + 's', W - 40, 113, 22, tl <= 10 && Math.sin(this.t * 10) > 0 ? '#ff2d55' : '#fff', 'right');
    if (!this.started) {
      D.text(ctx, 'DRAG THE HOLE', W / 2, 600, 44, '#fff', 'center', '#14532d');
      D.text(ctx, 'Swallow what fits. Grow. Eat it ALL!', W / 2, 650, 22, '#fff', 'center', '#14532d');
    }
  },

  drawObj(ctx, o, x, y, s) {
    const r = o.r * s;
    ctx.save();
    ctx.translate(x, y);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(r * 0.15, r * 0.25, r, r * 0.8, 0, 0, 7); ctx.fill();
    switch (o.kind) {
      case 'berry':
        ctx.fillStyle = `hsl(${o.hue},70%,50%)`;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.3, 0, 7); ctx.fill();
        break;
      case 'apple':
        ctx.fillStyle = '#ef4444';
        ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
        ctx.fillStyle = '#16a34a';
        ctx.beginPath(); ctx.ellipse(r * 0.3, -r * 0.9, r * 0.35, r * 0.18, -0.5, 0, 7); ctx.fill();
        break;
      case 'donut':
        ctx.fillStyle = '#d97706';
        ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
        ctx.fillStyle = `hsl(${o.hue},80%,70%)`;
        ctx.beginPath(); ctx.arc(0, 0, r * 0.85, 0, 7); ctx.fill();
        ctx.fillStyle = '#4ade80';
        ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, 7); ctx.fill();
        break;
      case 'box':
        ctx.rotate(o.rot);
        ctx.fillStyle = '#b45309';
        ctx.fillRect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-r * 0.8, -r * 0.1, r * 1.6, r * 0.2);
        break;
      case 'bush':
        ctx.fillStyle = '#15803d';
        for (const [bx, by] of [[-0.4, 0.1], [0.4, 0.1], [0, -0.3]]) { ctx.beginPath(); ctx.arc(bx * r, by * r, r * 0.6, 0, 7); ctx.fill(); }
        ctx.fillStyle = '#f472b6';
        ctx.beginPath(); ctx.arc(0, -0.2 * r, r * 0.12, 0, 7); ctx.arc(0.35 * r, 0.15 * r, r * 0.1, 0, 7); ctx.fill();
        break;
      case 'car':
        ctx.rotate(o.rot);
        ctx.fillStyle = `hsl(${o.hue},70%,50%)`;
        D.rr(ctx, -r, -r * 0.55, r * 2, r * 1.1, r * 0.3); ctx.fill();
        ctx.fillStyle = '#bfdbfe';
        ctx.fillRect(r * 0.2, -r * 0.4, r * 0.35, r * 0.8);
        break;
      case 'tree':
        ctx.fillStyle = '#166534';
        ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.2, r * 0.7, 0, 7); ctx.fill();
        break;
      default: // house
        ctx.rotate(o.rot * 0.2);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(-r * 0.75, -r * 0.4, r * 1.5, r * 1.1);
        ctx.fillStyle = '#dc2626';
        ctx.beginPath(); ctx.moveTo(-r * 0.95, -r * 0.35); ctx.lineTo(0, -r); ctx.lineTo(r * 0.95, -r * 0.35); ctx.fill();
        ctx.fillStyle = '#7c2d12';
        ctx.fillRect(-r * 0.15, r * 0.25, r * 0.3, r * 0.45);
    }
    ctx.restore();
  },

  down(x, y) {
    if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'hole'); return; }
    if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(HoleScene, this.levelNo); return; }
    if (this.result) return;
    this.started = true;
    this.drag = { x, y, hx: this.hole.x, hy: this.hole.y };
  },
  move(x, y) {
    if (!this.drag || this.result) return;
    const h = this.hole;
    h.x = U.clamp(this.drag.hx + (x - this.drag.x) * 1.2, 10, W - 10);
    h.y = U.clamp(this.drag.hy + (y - this.drag.y) * 1.2, 150, H - 20);
  },
  up() { this.drag = null; },
  key(k) {
    if (k === 'r' || k === 'R') Game.go(HoleScene, this.levelNo);
    if (k === 'Escape') Game.go(ModeHub, 'hole');
  },
};
