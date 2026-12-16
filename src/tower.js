// POWER TOWER: tap rooms to fight; bigger power absorbs smaller enemies.
'use strict';

const TowerScene = (() => {
  const TW = 170, GAP = 40, GROUND = 850;
  const towerX = i => 30 + i * (TW + GAP);

  return {
    bars: ['#ffb199', '#251b45'],
    enter(level) {
      this.levelNo = level || 1;
      this.L = TowerGen.generate(this.levelNo);
      this.power = this.L.start + (Save.data.upgrades.power || 0) * 3;
      this.shownPower = this.power;
      // tower 0 is the hero's own tower
      this.towers = [[{ kind: 'home', done: true }]].concat(this.L.towers.map(t => t.map(r => Object.assign({ done: false }, r))));
      this.cur = 1;
      // rooms get taller when towers are short, so the art uses the screen
      const maxRooms = Math.max(...this.towers.map(t => t.length));
      this.RH = Math.round(Math.min(125, Math.max(96, (GROUND - 300) / maxRooms)));
      this.heroAt = { t: 0, r: 0 };
      const p = this.roomPos(0, 0);
      this.hero = { x: p.x, y: p.y, flip: false };
      this.camX = 0;
      this.anim = null;
      this.t = 0;
      this.fx = [];
      this.floats = [];
      this.result = null;
      this.shown = false;
      this.reason = '';
      this.endT = 0;
      this.dead = false;
      this.banner = null;
      this.squashT = 0;
      this.tagline = this.levelNo % 3 === 2 ? AD_TAGLINES[(this.levelNo + 3) % AD_TAGLINES.length] : '';
      Hud.makeBarButtons(this);
    },

    roomPos(t, r) {
      // floor centre of room r in tower t (world coords)
      const tw = t === 0 ? 120 : TW;
      const x = (t === 0 ? towerX(0) + 25 : towerX(t)) + tw / 2;
      return { x: t === 0 ? towerX(0) + 85 : x, y: GROUND - r * this.RH - 8 };
    },

    roomRect(t, r) {
      const p = this.roomPos(t, r);
      return { x: p.x - TW / 2 + 8, y: p.y - this.RH + 12, w: TW - 16, h: this.RH - 4 };
    },

    update(dt, paused) {
      this.t += dt;
      D.updFx(this.fx, dt);
      D.updFloat(this.floats, dt);
      this.banner = Fx.updBanner(this.banner, dt);
      if (this.squashT > 0) this.squashT -= dt * 2.5;
      this.shownPower += (this.power - this.shownPower) * Math.min(1, dt * 8);
      if (Math.abs(this.power - this.shownPower) < 0.5) this.shownPower = this.power;
      const target = Math.max(0, towerX(this.cur) - 250);
      this.camX += (target - this.camX) * Math.min(1, dt * 3);
      if (paused) return;
      if (this.anim) this.stepAnim(dt);
      if (this.result) {
        this.endT += dt;
        if (this.endT > 1.1 && !this.shown) this.finish();
      }
    },

    stepAnim(dt) {
      const a = this.anim;
      a.t += dt;
      if (a.stage === 'jump') {
        const k = Math.min(1, a.t / 0.45);
        const e = U.easeInOut(k);
        this.hero.x = U.lerp(a.from.x, a.to.x, e);
        this.hero.y = U.lerp(a.from.y, a.to.y, e) - Math.sin(k * Math.PI) * 70;
        if (k >= 1) { a.stage = 'fight'; a.t = 0; this.hero.x = a.to.x - (a.room.kind === 'enemy' ? 30 : 0); this.hero.y = a.to.y; }
      } else if (a.stage === 'fight') {
        const len = a.room.kind === 'enemy' ? 0.55 : 0.25;
        if (a.room.kind === 'enemy' && Math.random() < dt * 20) {
          Sfx.pop();
          D.burst(this.fx, a.to.x + (Math.random() - 0.5) * 40 - this.camX, a.to.y - 40 - Math.random() * 30, '#fff', 2, 120, 4);
        }
        if (a.t >= len) this.resolve(a);
      }
    },

    resolve(a) {
      const room = a.room;
      const before = this.power;
      const after = TowerGen.enter(before, room);
      const sx = a.to.x - this.camX;
      this.anim = null;
      if (after < 0) {
        this.dead = true;
        Sfx.hurt();
        Game.shake(12, 0.4);
        D.burst(this.fx, sx - 30, a.to.y - 40, '#ff2d55', 20, 300, 6);
        this.banner = Fx.banner(room.kind === 'enemy' ? 'TOO STRONG!' : 'DRAINED!', '#ff4d6d', 300, 1.3);
        this.result = 'lose';
        this.reason = room.kind === 'enemy' ? `Power ${U.fmt(before)} vs ${U.fmt(room.v)}. Ouch.` : 'The trap took all your power!';
        return;
      }
      room.done = true;
      this.power = after;
      this.hero.x = a.to.x;
      const d = after - before;
      this.squashT = 1;
      Fx.ring(this.fx, this.hero.x - this.camX, this.hero.y - 40, d >= 0 ? '#7cf0a0' : '#ff6b6b', 50);
      if (d >= 0) Fx.sparkles(this.fx, this.hero.x - this.camX, this.hero.y - 60, 8, '#fff6b0', 50);
      if (room.kind === 'enemy') {
        Sfx.power();
        D.burst(this.fx, sx + 20, a.to.y - 40, room.boss ? '#a855f7' : '#4ade80', room.boss ? 40 : 16, 300, 6);
        if (room.boss) Game.shake(14, 0.5);
      } else if (room.kind === 'plus' || room.kind === 'mult') {
        Sfx.gate(true);
        D.burst(this.fx, sx, a.to.y - 40, '#7cf0a0', 14, 220, 5);
      } else {
        Sfx.gate(false);
        D.burst(this.fx, sx, a.to.y - 40, '#ff6b6b', 14, 220, 5);
      }
      D.floater(this.floats, sx, a.to.y - 130, (d >= 0 ? '+' : '') + U.fmt(d), d >= 0 ? '#7cf0a0' : '#ff6b6b', 34);
      // tower cleared?
      const tower = this.towers[this.cur];
      if (tower.every(r => r.done)) {
        if (this.cur === this.towers.length - 1) {
          this.result = 'win';
          Sfx.win();
          this.banner = Fx.banner('ALL CLEAR!', '#ffd23f', 300, 1.4);
          Fx.confetti(this.fx, W / 2, 500, 60, 600);
          Fx.stars(this.fx, this.hero.x - this.camX, this.hero.y - 60, 10);
          Game.shake(7, 0.3);
        } else {
          this.cur++;
          this.banner = Fx.banner('NEXT TOWER!', '#ffd23f', 250, 1.0);
          Fx.ding(2);
        }
      }
    },

    hint() {
      if (this.result || this.anim) return null;
      const tower = this.towers[this.cur];
      const idx = tower.map((r, i) => i).filter(i => !tower[i].done);
      const order = TowerGen.bestOrder(this.power, idx.map(i => tower[i]));
      if (!order || !order.length) return null; // already doomed: restart
      return { t: this.cur, r: idx[order[0]] };
    },

    finish() {
      this.shown = true;
      const win = this.result === 'win';
      const reward = Math.floor((40 + this.levelNo * 10 + Math.min(Math.log10(this.power + 1) * 30, 200)) * Save.incomeMult());
      Game.show(Result, {
        win, mode: 'tower', level: this.levelNo, reward, scene: TowerScene, reason: this.reason,
        power: this.power,
        stats: win ? [['Final power', U.fmt(this.power)]] : null,
      });
    },

    // ---------- drawing ----------
    draw(ctx) {
      D.bg(ctx, '#ffb199', '#6a4c93');
      // sun with halo, drifting clouds, two mountain layers
      const sx0 = 420 - this.camX * 0.05;
      const sg = ctx.createRadialGradient(sx0, 230, 20, sx0, 230, 190);
      sg.addColorStop(0, 'rgba(255,245,200,0.9)'); sg.addColorStop(0.4, 'rgba(255,220,160,0.35)'); sg.addColorStop(1, 'rgba(255,200,150,0)');
      ctx.fillStyle = sg; ctx.fillRect(sx0 - 200, 30, 400, 400);
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(sx0, 230, 62, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 190 + this.t * (6 + i * 2) - this.camX * 0.08) % (W + 200)) - 100, cy = 170 + i * 70;
        ctx.beginPath(); ctx.ellipse(cx, cy, 60, 16, 0, 0, 7); ctx.ellipse(cx + 34, cy - 10, 34, 14, 0, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#7a5aa6';
      ctx.beginPath();
      ctx.moveTo(0, GROUND);
      for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 640 - Math.abs(Math.sin((x + this.camX * 0.1 + 90) * 0.011)) * 130);
      ctx.lineTo(W, GROUND);
      ctx.fill();
      ctx.fillStyle = '#4b3a7a';
      ctx.beginPath();
      ctx.moveTo(0, GROUND);
      for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 600 - Math.abs(Math.sin((x + this.camX * 0.2) * 0.008)) * 160);
      ctx.lineTo(W, GROUND);
      ctx.fill();
      // ground
      const gg = ctx.createLinearGradient(0, GROUND, 0, H);
      gg.addColorStop(0, '#4a3a78'); gg.addColorStop(1, '#251b45');
      ctx.fillStyle = gg;
      ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.fillStyle = '#6fbf5a';
      ctx.fillRect(0, GROUND, W, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(0, GROUND, W, 4);

      ctx.save();
      ctx.translate(-this.camX, 0);
      this.towers.forEach((t, i) => this.drawTower(ctx, t, i));
      // hero
      const a = this.anim;
      const fighting = a && a.stage === 'fight' && a.room.kind === 'enemy';
      if (this.hintT > 0 && this.hintData && this.hintData.t === this.cur) {
        const rr = this.roomRect(this.hintData.t, this.hintData.r);
        Hud.hintRing(ctx, rr.x + rr.w / 2, rr.y + rr.h / 2, 52);
      }
      const [hq, hr2] = Fx.squash(this.squashT, 0.18);
      ctx.save(); ctx.translate(this.hero.x, this.hero.y); ctx.scale(hq, hr2); ctx.translate(-this.hero.x, -this.hero.y);
      D.hero(ctx, this.hero.x, this.hero.y, 0.9, Save.skin(), {
        dead: this.dead,
        happy: this.result === 'win',
        cheer: this.result === 'win' && Math.sin(this.t * 10) > 0,
        walk: a && a.stage === 'jump' ? this.t * 20 : 0,
        bob: fighting ? Math.sin(this.t * 40) * 3 : 0,
      });
      ctx.restore();
      if (!this.dead) this.powerTag(ctx, this.hero.x, this.hero.y - 100, U.fmt(Math.round(this.shownPower)), '#16a34a', 1.15);
      ctx.restore();

      D.drawFx(ctx, this.fx);
      D.drawFloat(ctx, this.floats);
      Hud.bar(ctx, this, 'Level ' + this.levelNo);
      Fx.infoPill(ctx, `Tower ${this.cur} / ${this.towers.length - 1}   ·   clear every room`, W / 2, 111, 18, { minW: W - 40 });
      Fx.drawBanner(ctx, this.banner);
      if (this.tagline && this.t < 4) Hud.adBanner(ctx, this.tagline, 175, this.t);
      if (this.levelNo <= 2 && !this.anim && !this.result && this.towers[this.cur].every(r => !r.done)) {
        Fx.infoPill(ctx, 'Tap a room. Beat SMALLER numbers!', W / 2, 912, 20, { minW: 380 });
        const h = this.hint();
        if (h) { const rr = this.roomRect(h.t, h.r); Fx.finger(ctx, rr.x + rr.w / 2 - this.camX, rr.y + rr.h / 2 + 10); }
      }
    },

    // A kitten in a cage on the boss tower; freed when you win.
    drawPet(ctx, cx, roofY) {
      const free = this.result === 'win';
      const k = free ? U.clamp(this.endT / 0.8, 0, 1) : 0;
      // cage hanging from the roof tip
      const cy = roofY - 60;
      if (!free) {
        ctx.strokeStyle = '#4b5563'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(cx, roofY); ctx.lineTo(cx, cy - 26); ctx.stroke();
      }
      const px = U.lerp(cx, this.hero.x + 34, k), py = U.lerp(cy + 18, this.hero.y, k) - Math.sin(k * Math.PI) * 120;
      // cat
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = '#fb923c';
      ctx.beginPath(); ctx.ellipse(0, -10, 13, 10, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(9, -22, 8, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(3, -27); ctx.lineTo(5, -36); ctx.lineTo(9, -29); ctx.moveTo(10, -29); ctx.lineTo(14, -36); ctx.lineTo(16, -26); ctx.fill();
      ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-12, -12); ctx.quadraticCurveTo(-22, -22, -16, -30); ctx.stroke();
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(7, -23, 1.6, 0, 7); ctx.arc(12, -23, 1.6, 0, 7); ctx.fill();
      ctx.restore();
      if (!free) {
        ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 2.5;
        D.rr(ctx, cx - 24, cy - 26, 48, 48, 6); ctx.stroke();
        for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(cx - 24 + i * 12, cy - 26); ctx.lineTo(cx - 24 + i * 12, cy + 22); ctx.stroke(); }
        if (Math.sin(this.t * 2) > 0.6) D.text(ctx, 'help!', cx + 40, cy - 30, 14, '#fff', 'center', '#1b1440');
      } else if (k >= 1) {
        D.text(ctx, '♥', px + 8, py - 48 - Math.abs(Math.sin(this.t * 4)) * 6, 20, '#ff2d55', 'center', null);
      }
    },

    powerTag(ctx, x, y, str, color, sc = 1) {
      ctx.font = `900 ${26 * sc}px "Trebuchet MS", Arial, sans-serif`;
      const w = ctx.measureText(str).width + 22;
      D.rr(ctx, x - w / 2, y - 17 * sc + 3, w, 34 * sc, 17 * sc);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fill();
      D.rr(ctx, x - w / 2, y - 17 * sc, w, 34 * sc, 17 * sc);
      const g = ctx.createLinearGradient(0, y - 17 * sc, 0, y + 17 * sc);
      g.addColorStop(0, Fx.shade(color, 0.3)); g.addColorStop(1, color);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      D.text(ctx, str, x, y + 1, 26 * sc, '#fff', 'center', null);
    },

    drawTower(ctx, tower, ti) {
      const isHome = ti === 0;
      const x0 = isHome ? towerX(0) + 25 : towerX(ti);
      const tw = isHome ? 120 : TW;
      const top = GROUND - tower.length * this.RH;
      const active = ti === this.cur && !this.result;
      // body
      ctx.fillStyle = '#2b2150';
      D.rr(ctx, x0 - 6, top - 6, tw + 12, GROUND - top + 6, 8);
      ctx.fill();
      const bg2 = ctx.createLinearGradient(x0, 0, x0 + tw, 0);
      bg2.addColorStop(0, active ? '#a28fdb' : '#7d6ca6'); bg2.addColorStop(0.5, active ? '#8f7cc9' : '#6b5b95'); bg2.addColorStop(1, active ? '#6f5cae' : '#554681');
      ctx.fillStyle = bg2;
      D.rr(ctx, x0, top, tw, GROUND - top, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      for (let by = top + 14; by < GROUND; by += 22) ctx.fillRect(x0 + 2, by, tw - 4, 2);
      // roof
      ctx.fillStyle = isHome ? '#2563eb' : tower.some(r => r.boss) ? '#7e22ce' : '#b91c1c';
      ctx.beginPath();
      ctx.moveTo(x0 - 16, top); ctx.lineTo(x0 + tw / 2, top - 70); ctx.lineTo(x0 + tw + 16, top);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.moveTo(x0 - 16, top); ctx.lineTo(x0 + tw / 2, top - 70); ctx.lineTo(x0 + tw / 2 - 10, top);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(x0 + tw / 2, top - 70); ctx.lineTo(x0 + tw / 2, top - 100);
      ctx.lineTo(x0 + tw / 2 + 24, top - 90); ctx.lineTo(x0 + tw / 2, top - 82);
      ctx.fill();
      ctx.fillStyle = '#7c4a1e';
      ctx.fillRect(x0 + tw / 2 - 2, top - 100, 3, 30);
      if (ti === this.towers.length - 1) this.drawPet(ctx, x0 + tw / 2, top - 70);

      tower.forEach((room, ri) => {
        const rx = x0 + 8, ry = GROUND - (ri + 1) * this.RH + 8, rw = tw - 16, rh = this.RH - 12;
        ctx.fillStyle = room.done ? '#3d3266' : '#1e1740';
        D.rr(ctx, rx, ry, rw, rh, 6);
        ctx.fill();
        // floor plank
        ctx.fillStyle = '#8b5a2b';
        ctx.fillRect(rx, ry + rh - 6, rw, 6);
        // torch glow
        if (!room.done && active) {
          const pulse = 0.12 + Math.sin(this.t * 4 + ri) * 0.05;
          ctx.strokeStyle = `rgba(255,214,90,${pulse + 0.25})`;
          ctx.lineWidth = 3;
          D.rr(ctx, rx + 1, ry + 1, rw - 2, rh - 2, 6);
          ctx.stroke();
        }
        if (!room.done) this.drawContent(ctx, room, rx + rw / 2, ry + rh - 6, ti);
      });
    },

    drawContent(ctx, room, cx, fy, ti) {
      const a = this.anim;
      const beingFought = a && a.room === room && a.stage === 'fight';
      if (room.kind === 'home') return;
      if (room.kind === 'enemy') {
        const boss = !!room.boss;
        const s = boss ? 1.05 : 0.78 + Math.min(0.25, Math.log10(room.v + 1) * 0.06);
        const col = boss ? '#a855f7' : ['#5cb85c', '#a3e635', '#f97316', '#ef4444', '#14b8a6'][room.v % 5];
        D.goblin(ctx, cx + 20, fy, s, {
          color: col, flip: true,
          swing: beingFought ? Math.sin(this.t * 30) : -0.5 + Math.sin(this.t * 2 + room.v) * 0.15,
        });
        if (boss) {
          ctx.fillStyle = '#facc15';
          const cy = fy - 64 * s;
          ctx.beginPath();
          ctx.moveTo(cx + 8, cy); ctx.lineTo(cx + 8, cy - 14); ctx.lineTo(cx + 14, cy - 7); ctx.lineTo(cx + 20, cy - 17);
          ctx.lineTo(cx + 26, cy - 7); ctx.lineTo(cx + 32, cy - 14); ctx.lineTo(cx + 32, cy);
          ctx.fill();
        }
        const beat = this.power > room.v;
        this.powerTag(ctx, cx - 30, fy - 62, U.fmt(room.v), beat ? '#16a34a' : '#dc2626', 0.8);
      } else if (room.kind === 'plus' || room.kind === 'mult') {
        const bob = Math.sin(this.t * 3 + cx) * 3;
        const col = room.kind === 'mult' ? '#facc15' : '#4ade80';
        ctx.save();
        ctx.translate(cx + 25, fy - 26 + bob);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(-6, -30, 12, 12);
        ctx.fillStyle = '#7c4a1e';
        ctx.fillRect(-7, -36, 14, 7);
        ctx.beginPath(); ctx.arc(0, -4, 18, 0, 7);
        ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
        ctx.beginPath(); ctx.arc(0, -1, 15, 0, Math.PI);
        ctx.fillStyle = col; ctx.fill();
        ctx.restore();
        this.powerTag(ctx, cx - 30, fy - 50, (room.kind === 'mult' ? 'x' : '+') + U.fmt(room.v), room.kind === 'mult' ? '#ca8a04' : '#16a34a', 0.8);
      } else {
        // trap: spikes
        ctx.fillStyle = '#9ca3af';
        for (let i = 0; i < 5; i++) {
          const sx = cx - 10 + i * 12;
          ctx.beginPath(); ctx.moveTo(sx, fy); ctx.lineTo(sx + 6, fy - 22); ctx.lineTo(sx + 12, fy); ctx.fill();
        }
        ctx.fillStyle = '#ef4444';
        for (let i = 0; i < 5; i++) {
          const sx = cx - 10 + i * 12;
          ctx.beginPath(); ctx.moveTo(sx + 4, fy - 15); ctx.lineTo(sx + 6, fy - 22); ctx.lineTo(sx + 8, fy - 15); ctx.fill();
        }
        this.powerTag(ctx, cx - 30, fy - 50, (room.kind === 'div' ? '÷' : '-') + U.fmt(room.v), '#dc2626', 0.8);
      }
    },

    down(x, y) {
      if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'tower'); return; }
      if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(TowerScene, this.levelNo); return; }
      if (Hud.tryHint(this, x, y)) return;
      if (this.anim || this.result) return;
      const wx = x + this.camX;
      const tower = this.towers[this.cur];
      for (let ri = 0; ri < tower.length; ri++) {
        const room = tower[ri];
        if (room.done) continue;
        const rr = this.roomRect(this.cur, ri);
        if (wx >= rr.x && wx <= rr.x + rr.w && y >= rr.y && y <= rr.y + rr.h) {
          Sfx.click();
          const to = this.roomPos(this.cur, ri);
          this.anim = { stage: 'jump', t: 0, room, from: { x: this.hero.x, y: this.hero.y }, to: { x: to.x, y: to.y } };
          return;
        }
      }
    },
    key(k) {
      if (k === 'r' || k === 'R') Game.go(TowerScene, this.levelNo);
      if (k === 'Escape') Game.go(ModeHub, 'tower');
    },
  };
})();
