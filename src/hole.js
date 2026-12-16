// HUNGRY HOLE scene: drag the hole; swallow anything smaller; clear the field before time runs out.
'use strict';

function hsl2hex(h, sat, l) {
  const a = sat * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return Math.round(255 * c).toString(16).padStart(2, '0'); };
  return '#' + f(0) + f(8) + f(4);
}

const HoleScene = {
  bars: ['#4c9a4a', '#2c6a38'],
  enter(level) {
    this.levelNo = level || 1;
    this.L = HoleGen.generate(this.levelNo);
    this.world = this.L.world;
    this.objs = this.L.objs.map(o => Object.assign({ eaten: false, fall: 0, wob: 0 }, o));
    this.total = this.objs.length;
    this.hole = { x: this.L.start.x, y: this.L.start.y, r: HoleGen.START_R, shown: HoleGen.START_R };
    this.zoom = HoleGen.zoomFor(HoleGen.START_R);
    this.cam = { x: this.hole.x, y: this.hole.y - 120 };
    this.time = this.L.time;
    this.t = 0;
    this.started = false;
    this.stick = null;
    this.fx = [];
    this.floats = [];
    this.result = null;
    this.endT = 0;
    this.shown = false;
    this.combo = 0;
    this.comboT = 0;
    this.squashT = 0;
    this.banner = null;
    this.flash = 0;
    this.warned = false;
    // scenery: flowers scattered over the world (culled when drawn)
    const rr = U.rng(this.levelNo * 17 + 3);
    this.flowers = [];
    const nf = Math.floor(this.world.w * this.world.h / 7000);
    for (let i = 0; i < nf; i++) this.flowers.push({ x: rr() * this.world.w, y: rr() * this.world.h, c: rr() < 0.7 ? 0 : 1 });
    Hud.makeBarButtons(this);
  },

  // world -> screen helpers (the camera centre sits a little below the HUD)
  sx(x) { return W / 2 + (x - this.cam.x) * this.zoom; },
  sy(y) { return 540 + (y - this.cam.y) * this.zoom; },

  update(dt, paused) {
    this.t += dt;
    D.updFx(this.fx, dt);
    D.updFloat(this.floats, dt);
    this.banner = Fx.updBanner(this.banner, dt);
    if (this.squashT > 0) this.squashT -= dt * 2.5;
    if (this.flash > 0) this.flash -= dt * 2;
    if (paused) return;
    const h = this.hole;
    h.shown += (h.r - h.shown) * Math.min(1, dt * 6);
    // joystick drag: velocity from the finger offset, in screen speed (so the hole feels the same at any zoom)
    if (this.stick && !this.result) {
      const dx = this.stick.x - this.stick.ox, dy = this.stick.y - this.stick.oy, len = Math.hypot(dx, dy);
      if (len > 4) {
        const m = Math.min(1, len / 60), v = HoleGen.STICK_MAX * m / this.zoom;
        h.x = U.clamp(h.x + dx / len * v * dt, 6, this.world.w - 6);
        h.y = U.clamp(h.y + dy / len * v * dt, 6, this.world.h - 6);
      }
    }
    // camera: follow the hole, zoom out as it grows, never show past the world edge
    this.zoom += (HoleGen.zoomFor(h.shown) - this.zoom) * Math.min(1, dt * 2.5);
    const hw = W / 2 / this.zoom, hhU = 540 / this.zoom, hhD = (H - 540) / this.zoom;
    const tx = this.world.w < hw * 2 ? this.world.w / 2 : U.clamp(h.x, hw, this.world.w - hw);
    const ty = this.world.h < (hhU + hhD) ? this.world.h / 2 : U.clamp(h.y, hhU - 60 / this.zoom, this.world.h - hhD);
    this.cam.x += (tx - this.cam.x) * Math.min(1, dt * 6);
    this.cam.y += (ty - this.cam.y) * Math.min(1, dt * 6);
    if (this.started && !this.result) {
      this.time -= dt;
      if (this.comboT > 0) this.comboT -= dt; else this.combo = 0;
      if (this.time < 10 && !this.warned) { this.warned = true; Sfx.tone(880, 0.12, 'square', 0.08); this.flash = 1; }
      for (const o of this.objs) {
        if (o.eaten) continue;
        const d = Math.hypot(o.x - h.x, o.y - h.y);
        if (d > h.r + o.r + 4) continue;
        if (o.r < h.r * HoleGen.FIT && d < h.r - o.r * 0.35) {
          o.eaten = true;
          o.fall = 0.001;
          o.fx0 = o.x; o.fy0 = o.y;
          h.r = HoleGen.grow(h.r, o.r);
          this.squashT = 1;
          D.burst(this.fx, o.x, o.y, o.kind === 'car' ? `hsl(${o.hue},70%,60%)` : '#fde68a', 5, 140, 4);
          if (o.r > 18) { Fx.ring(this.fx, h.x, h.y, 'rgba(255,255,255,0.9)', h.r); D.floater(this.floats, o.x, o.y - 10, '+1', '#fff', 22 / this.zoom); }
          this.combo++;
          this.comboT = 0.8;
          Sfx.limited('gulp', 40, () => Sfx.tone(500 - Math.min(300, o.r * 4) + this.combo * 15, 0.09, 'sine', 0.1, -200));
          if (this.combo % 5 === 0) D.floater(this.floats, h.x, h.y - h.r - 30, 'COMBO x' + this.combo, '#ffd23f', 26 / this.zoom);
        } else if (d < h.r + o.r * 0.2 && o.r >= h.r * HoleGen.FIT) {
          o.wob = 0.2; // too big: wobble on the rim
        }
      }
      if (this.objs.every(o => o.eaten)) {
        this.result = 'win';
        Sfx.win();
        this.banner = Fx.banner('ALL GONE!', '#ffd23f', 380, 1.4);
        Fx.confetti(this.fx, h.x, h.y, 50, 520 / this.zoom);
        Fx.stars(this.fx, h.x, h.y, 10);
        Game.shake(8, 0.35);
      } else if (this.time <= 0) {
        this.time = 0;
        this.result = 'lose';
        Sfx.hurt();
        this.banner = Fx.banner("TIME'S UP!", '#ff4d6d', 380, 1.4);
        Game.shake(10, 0.4);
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

  // nearest object the hole can swallow right now, or null
  nearestEdible() {
    const h = this.hole;
    let best = null, bd = 1e9;
    for (const o of this.objs) {
      if (o.eaten || o.r >= h.r * HoleGen.FIT) continue;
      const d = Math.hypot(o.x - h.x, o.y - h.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  },

  draw(ctx) {
    const Z = this.zoom, wd = this.world, h = this.hole;
    // outside the world: dark grass; the fenced world sits on top
    D.bg(ctx, '#3f8f4a', '#245f33');
    const vx0 = this.cam.x - W / 2 / Z, vx1 = this.cam.x + W / 2 / Z;
    const vy0 = this.cam.y - 540 / Z, vy1 = this.cam.y + (H - 540) / Z;
    ctx.save();
    ctx.translate(W / 2, 540);
    ctx.scale(Z, Z);
    ctx.translate(-this.cam.x, -this.cam.y);
    // world ground with mown stripes
    const gg = ctx.createLinearGradient(0, 0, 0, wd.h);
    gg.addColorStop(0, '#8ff0a8'); gg.addColorStop(1, '#4cd27a');
    ctx.fillStyle = gg;
    ctx.fillRect(0, 0, wd.w, wd.h);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (let x = 0; x < wd.w; x += 160) if (x + 80 > vx0 && x < vx1) ctx.fillRect(x, Math.max(0, vy0), 80, Math.min(wd.h, vy1) - Math.max(0, vy0));
    // zones: park lawn, street asphalt, plaza paving
    for (const z of this.L.zones) {
      if (z.x > vx1 || z.x + z.w < vx0 || z.y > vy1 || z.y + z.h < vy0) continue;
      if (z.type === 'park') { D.rr(ctx, z.x, z.y, z.w, z.h, 80); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill(); }
      else if (z.type === 'street') {
        D.rr(ctx, z.x, z.y, z.w, z.h, 36); ctx.fillStyle = '#5b6478'; ctx.fill();
        ctx.lineWidth = 6; ctx.strokeStyle = '#cbd5e1'; ctx.stroke();
        ctx.strokeStyle = 'rgba(253,224,71,0.7)'; ctx.lineWidth = 5; ctx.setLineDash([26, 22]);
        ctx.beginPath(); ctx.moveTo(z.x + 14, z.y + z.h / 2); ctx.lineTo(z.x + z.w - 14, z.y + z.h / 2); ctx.stroke(); ctx.setLineDash([]);
      } else {
        D.rr(ctx, z.x, z.y, z.w, z.h, 28); ctx.fillStyle = '#e7dcc4'; ctx.fill();
        ctx.strokeStyle = 'rgba(120,90,50,0.25)'; ctx.lineWidth = 2;
        for (let gx = z.x + 60; gx < z.x + z.w; gx += 60) { ctx.beginPath(); ctx.moveTo(gx, z.y + 6); ctx.lineTo(gx, z.y + z.h - 6); ctx.stroke(); }
        for (let gy = z.y + 60; gy < z.y + z.h; gy += 60) { ctx.beginPath(); ctx.moveTo(z.x + 6, gy); ctx.lineTo(z.x + z.w - 6, gy); ctx.stroke(); }
      }
    }
    for (const f of this.flowers) {
      if (f.x < vx0 - 10 || f.x > vx1 + 10 || f.y < vy0 - 10 || f.y > vy1 + 10) continue;
      ctx.fillStyle = f.c ? 'rgba(253,224,71,0.8)' : 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.arc(f.x, f.y, 3, 0, 7); ctx.arc(f.x + 5, f.y + 2, 2.5, 0, 7); ctx.fill();
    }
    // wooden fence around the world
    ctx.lineWidth = 16; ctx.strokeStyle = '#8b5a2b'; ctx.strokeRect(-8, -8, wd.w + 16, wd.h + 16);
    ctx.lineWidth = 6; ctx.strokeStyle = '#d99a52'; ctx.strokeRect(-8, -8, wd.w + 16, wd.h + 16);
    // hole: soft rim, depth gradient, squash when it eats
    const [qx, qy] = Fx.squash(this.squashT, 0.12);
    const hr = h.shown;
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.scale(qx, qy);
    Fx.shadowEll(ctx, 0, hr * 0.12, hr * 1.12, hr * 1.04, 0.22);
    ctx.fillStyle = Save.skin().body;
    ctx.beginPath(); ctx.arc(0, 0, hr + 7 / Z, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(0, -1, hr + 7 / Z, Math.PI * 1.05, Math.PI * 1.95); ctx.lineTo(0, 0); ctx.fill();
    const g = ctx.createRadialGradient(0, -hr * 0.2, hr * 0.1, 0, 0, hr);
    g.addColorStop(0, '#000'); g.addColorStop(0.75, '#0b1020'); g.addColorStop(1, '#374151');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, hr, 0, 7); ctx.fill();
    ctx.restore();
    // objects falling into the hole
    ctx.save();
    ctx.beginPath(); ctx.arc(h.x, h.y, h.shown, 0, 7); ctx.clip();
    for (const o of this.objs) {
      if (!o.eaten || o.fall >= 1) continue;
      const k = U.ease(o.fall);
      this.drawObj(ctx, o, U.lerp(o.fx0, h.x, k), U.lerp(o.fy0, h.y, k) + k * 20, 1 - k * 0.8);
    }
    ctx.restore();
    // remaining objects, culled to the view
    for (const o of this.objs) {
      if (o.eaten) continue;
      if (o.x + o.r < vx0 || o.x - o.r > vx1 || o.y + o.r < vy0 || o.y - o.r > vy1) continue;
      const w = o.wob > 0 ? Math.sin(o.wob * 60) * 3 : 0;
      this.drawObj(ctx, o, o.x + w, o.y, 1);
    }
    D.drawFx(ctx, this.fx);
    D.drawFloat(ctx, this.floats);
    ctx.restore();

    // ---- screen-space HUD ----
    Hud.bar(ctx, this, 'Level ' + this.levelNo);
    const eaten = this.objs.filter(o => o.eaten).length;
    Fx.bar(ctx, 20, 94, W - 190, 36, eaten / this.total, '#facc15', `${eaten}/${this.total}`);
    const tl = Math.ceil(this.time);
    const low = tl <= 10 && Math.sin(this.t * 10) > 0;
    Fx.pill(ctx, W - 160, 94, 140, 36, low ? { tint: 'rgba(255,80,100,0.8)', bottom: 'rgba(150,20,50,0.85)' } : {});
    D.text(ctx, '⏱ ' + tl + 's', W - 90, 113, 22, '#fff', 'center', null);
    this.drawArrow(ctx);
    this.drawMinimap(ctx);
    this.drawStick(ctx);
    if (this.flash > 0) { ctx.fillStyle = `rgba(255,50,80,${this.flash * 0.18})`; ctx.fillRect(0, 0, W, H); }
    Fx.drawBanner(ctx, this.banner);
    if (!this.started) {
      Fx.infoPill(ctx, 'Drag anywhere to steer. Swallow what fits!', W / 2, 162, 20, { minW: 430 });
      Fx.finger(ctx, W / 2 + 40, 760, W / 2 + 40, 690);
    } else if (this.levelNo <= 2 && eaten < 4) {
      Fx.infoPill(ctx, 'Small things first - you grow!', W / 2, 162, 18, { minW: 340 });
    }
  },

  // arrow on the screen edge pointing at the nearest edible object when none is in view
  drawArrow(ctx) {
    if (this.result) return;
    const o = this.nearestEdible();
    if (!o) return;
    const px = this.sx(o.x), py = this.sy(o.y);
    if (px > 30 && px < W - 30 && py > 150 && py < H - 30) return;
    const dx = px - W / 2, dy = py - 540;
    const k = Math.min((W / 2 - 46) / Math.max(1, Math.abs(dx)), dy > 0 ? 360 / dy : dy < 0 ? 350 / -dy : 1e9);
    const ax = W / 2 + dx * Math.min(1, k), ay = 540 + dy * Math.min(1, k);
    const a = Math.atan2(dy, dx), pulse = 1 + Math.sin(this.t * 6) * 0.1;
    ctx.save();
    ctx.translate(ax, ay); ctx.rotate(a); ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.moveTo(30, 3); ctx.lineTo(-14, -24); ctx.lineTo(-14, 30); ctx.fill();
    ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(-14, -26); ctx.lineTo(-4, 0); ctx.lineTo(-14, 26); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  },

  drawMinimap(ctx) {
    const mw = 88, mh = Math.round(mw * this.world.h / this.world.w), x0 = W - mw - 16, y0 = H - mh - 20;
    const mx = x => x0 + x / this.world.w * mw, my = y => y0 + y / this.world.h * mh;
    D.rr(ctx, x0 - 4, y0 - 4, mw + 8, mh + 8, 12); ctx.fillStyle = 'rgba(10,20,40,0.55)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
    D.rr(ctx, x0, y0, mw, mh, 9); ctx.fillStyle = 'rgba(80,200,120,0.55)'; ctx.fill();
    for (const o of this.objs) {
      if (o.eaten) continue;
      ctx.fillStyle = o.r < this.hole.r * HoleGen.FIT ? '#fde047' : 'rgba(251,113,133,0.85)';
      ctx.fillRect(mx(o.x) - 1.5, my(o.y) - 1.5, 3, 3);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5;
    ctx.strokeRect(mx(this.cam.x - W / 2 / this.zoom), my(this.cam.y - 540 / this.zoom), W / this.zoom / this.world.w * mw, H / this.zoom / this.world.h * mh);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(mx(this.hole.x), my(this.hole.y), 4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#111827'; ctx.lineWidth = 1.5; ctx.stroke();
  },

  drawStick(ctx) {
    const st = this.stick;
    if (!st) return;
    const dx = st.x - st.ox, dy = st.y - st.oy, len = Math.hypot(dx, dy), m = Math.min(1, len / 60);
    const kx = len > 0 ? st.ox + dx / len * m * 60 : st.ox, ky = len > 0 ? st.oy + dy / len * m * 60 : st.oy;
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.arc(st.ox, st.oy, 64, 0, 7); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(kx, ky, 28, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
  },

  drawObj(ctx, o, x, y, s) {
    const r = o.r * s;
    ctx.save();
    ctx.translate(x, y);
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(r * 0.18, r * 0.35, r * 1.02, r * 0.78, 0, 0, 7); ctx.fill();
    switch (o.kind) {
      case 'berry':
        Fx.ball(ctx, 0, 0, r, hsl2hex(o.hue, 0.7, 0.5));
        break;
      case 'apple':
        Fx.ball(ctx, 0, 0, r, '#ef4444');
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
        Fx.gloss(ctx, -r * 0.8, -r * 0.8, r * 1.6, r * 1.6, '#b45309', { shadow: false, r: r * 0.15, rim: 1.5 });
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
        Fx.gloss(ctx, -r, -r * 0.55, r * 2, r * 1.1, hsl2hex(o.hue, 0.7, 0.5), { shadow: false, r: r * 0.3, rim: 1.5 });
        ctx.fillStyle = '#bfdbfe';
        ctx.fillRect(r * 0.2, -r * 0.4, r * 0.35, r * 0.8);
        break;
      case 'tree':
        Fx.ball(ctx, 0, 0, r, '#16a34a');
        ctx.fillStyle = 'rgba(134,239,172,0.5)';
        ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.2, r * 0.55, 0, 7); ctx.fill();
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
    this.stick = { ox: x, oy: y, x, y };
  },
  move(x, y) {
    if (!this.stick || this.result) return;
    this.stick.x = x; this.stick.y = y;
  },
  up() { this.stick = null; },
  key(k) {
    if (k === 'r' || k === 'R') Game.go(HoleScene, this.levelNo);
    if (k === 'Escape') Game.go(ModeHub, 'hole');
  },
};
