// JAM BUSTER scene: tap cars to drive them out of the parking lot.
'use strict';

const JamScene = (() => {
  const COLORS = ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#a855f7', '#f97316', '#ec4899', '#14b8a6'];

  return {
    bars: ['#64748b', '#334155'],
    enter(level) {
      this.levelNo = level || 1;
      this.L = JamGen.generate(this.levelNo);
      this.cars = this.L.cars.map(c => Object.assign({ gone: false, leaving: false, anim: null }, c));
      this.hearts = 3;
      this.t = 0;
      this.fx = [];
      this.floats = [];
      this.result = null;
      this.endT = 0;
      this.shown = false;
      this.moves = 0;
      const cw = Math.floor(Math.min(62, (W - 60) / this.L.w, (H - 330) / this.L.h));
      this.cell = cw;
      this.bx = (W - cw * this.L.w) / 2;
      this.by = 190 + ((H - 330) - cw * this.L.h) / 2;
      Hud.makeBarButtons(this);
    },

    carRect(c) {
      const cs = JamGen.cells(c);
      const xs = cs.map(p => p[0]), ys = cs.map(p => p[1]);
      const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
      return { x: this.bx + x0 * this.cell, y: this.by + y0 * this.cell, w: (x1 - x0 + 1) * this.cell, h: (y1 - y0 + 1) * this.cell };
    },

    update(dt, paused) {
      this.t += dt;
      D.updFx(this.fx, dt);
      D.updFloat(this.floats, dt);
      if (paused) return;
      for (const c of this.cars) {
        const a = c.anim;
        if (!a) continue;
        a.t += dt;
        if (a.type === 'leave') {
          a.v += 2600 * dt;
          a.off += a.v * dt;
          if (a.off > 1100) { c.anim = null; c.leaving = false; }
        } else if (a.type === 'bump') {
          const k = a.t / 0.36;
          a.off = Math.sin(Math.min(1, k) * Math.PI) * a.dist;
          if (k >= 0.5 && !a.hit) {
            a.hit = true;
            Sfx.thud();
            Game.shake(5, 0.15);
            const b = this.cars[a.blocker];
            b.wobble = 0.35;
          }
          if (k >= 1) c.anim = null;
        }
      }
      for (const c of this.cars) if (c.wobble > 0) c.wobble -= dt;
      if (!this.result && this.cars.every(c => c.gone) && this.cars.every(c => !c.anim)) {
        this.result = 'win';
        Sfx.win();
        D.floater(this.floats, W / 2, 400, 'ALL CLEAR!', '#ffd23f', 52);
      }
      if (this.result) {
        this.endT += dt;
        if (this.endT > (this.result === 'win' ? 0.8 : 1) && !this.shown) this.finish();
      }
    },

    hint() {
      if (this.result) return null;
      const i = this.cars.findIndex((c, k) => !c.gone && !c.anim && JamGen.blocker(this.L, this.cars, k) < 0);
      return i < 0 ? null : { car: i };
    },

    finish() {
      this.shown = true;
      const win = this.result === 'win';
      const stars = win ? this.hearts : 0;
      const reward = Math.floor((30 + this.levelNo * 7) * (1 + stars * 0.4) * Save.incomeMult());
      if (win) {
        Save.data.stars = Save.data.stars || {};
        Save.data.stars['jam' + this.levelNo] = Math.max(Save.data.stars['jam' + this.levelNo] || 0, stars);
      }
      Game.show(Result, {
        win, mode: 'jam', level: this.levelNo, reward, scene: JamScene, stars,
        reason: 'Too many crashes!',
        stats: win ? [['Cars cleared', String(this.cars.length)]] : null,
      });
    },

    draw(ctx) {
      D.bg(ctx, '#64748b', '#334155');
      // parking lot
      const bw = this.cell * this.L.w, bh = this.cell * this.L.h;
      D.rr(ctx, this.bx - 16, this.by - 16, bw + 32, bh + 32, 20);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.fillRect(this.bx, this.by, bw, bh);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      for (let i = 1; i < this.L.w; i++) {
        ctx.beginPath(); ctx.moveTo(this.bx + i * this.cell, this.by); ctx.lineTo(this.bx + i * this.cell, this.by + bh); ctx.stroke();
      }
      for (let j = 1; j < this.L.h; j++) {
        ctx.beginPath(); ctx.moveTo(this.bx, this.by + j * this.cell); ctx.lineTo(this.bx + bw, this.by + j * this.cell); ctx.stroke();
      }
      ctx.setLineDash([]);
      // cars (leaving ones on top)
      const order = this.cars.slice().sort((a, b) => (a.anim ? 1 : 0) - (b.anim ? 1 : 0));
      for (const c of order) {
        if (c.gone && !c.anim) continue;
        this.drawCar(ctx, c);
      }
      if (this.hintT > 0 && this.hintData) {
        const c = this.cars[this.hintData.car];
        if (!c.gone) { const r = this.carRect(c); Hud.hintRing(ctx, r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) / 2 + 6); }
      }
      D.drawFx(ctx, this.fx);
      D.drawFloat(ctx, this.floats);
      Hud.bar(ctx, this, 'Level ' + this.levelNo);
      // hearts + count
      for (let i = 0; i < 3; i++) {
        D.text(ctx, i < this.hearts ? '❤' : '♡', 40 + i * 36, 115, 30, i < this.hearts ? '#ef4444' : '#94a3b8', 'center', null);
      }
      const left = this.cars.filter(c => !c.gone).length;
      D.text(ctx, `${left} cars left`, W - 30, 115, 22, '#fff', 'right');
      if (this.levelNo === 1 && this.moves === 0) D.text(ctx, 'Tap a car. It drives where it faces!', W / 2, 160, 21, '#fff');
    },

    drawCar(ctx, c) {
      const r = this.carRect(c);
      const [dx, dy] = JamGen.DIRS[c.dir];
      const off = c.anim ? c.anim.off : 0;
      let wx = 0, wy = 0;
      if (c.wobble > 0) { wx = Math.sin(c.wobble * 60) * 3; wy = Math.cos(c.wobble * 50) * 3; }
      const cx = r.x + r.w / 2 + dx * off + wx, cy = r.y + r.h / 2 + dy * off + wy;
      const along = c.len * this.cell - 10, across = this.cell - 12;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(dy, dx)); // car drawn facing +x
      // shadow
      D.rr(ctx, -along / 2 + 3, -across / 2 + 4, along, across, 10);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fill();
      D.rr(ctx, -along / 2, -across / 2, along, across, 10);
      ctx.fillStyle = COLORS[c.color % COLORS.length];
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.stroke();
      // windshield + rear window
      ctx.fillStyle = '#bfdbfe';
      D.rr(ctx, along / 2 - 22, -across / 2 + 6, 10, across - 12, 3); ctx.fill();
      D.rr(ctx, -along / 2 + 8, -across / 2 + 7, 7, across - 14, 3); ctx.fill();
      // roof
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      D.rr(ctx, -along / 2 + 18, -across / 2 + 7, along - 44, across - 14, 6); ctx.fill();
      // headlights
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(along / 2 - 4, -across / 2 + 4, 4, 6);
      ctx.fillRect(along / 2 - 4, across / 2 - 10, 4, 6);
      // arrow
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(4, -8); ctx.lineTo(14, 0); ctx.lineTo(4, 8); ctx.closePath();
      ctx.fill();
      ctx.fillRect(-10, -3, 14, 6);
      ctx.restore();
    },

    carAt(x, y) {
      for (let i = 0; i < this.cars.length; i++) {
        const c = this.cars[i];
        if (c.gone || c.anim) continue;
        const r = this.carRect(c);
        if (x >= r.x - 2 && x <= r.x + r.w + 2 && y >= r.y - 2 && y <= r.y + r.h + 2) return i;
      }
      return -1;
    },

    down(x, y) {
      if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'jam'); return; }
      if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(JamScene, this.levelNo); return; }
      if (Hud.tryHint(this, x, y)) return;
      if (this.result) return;
      const i = this.carAt(x, y);
      if (i < 0) return;
      const c = this.cars[i];
      this.moves++;
      const b = JamGen.blocker(this.L, this.cars, i);
      if (b < 0) {
        c.gone = true;
        c.anim = { type: 'leave', t: 0, off: 0, v: 300 };
        Sfx.tone(220, 0.25, 'sawtooth', 0.06, 260);
        const r = this.carRect(c);
        D.floater(this.floats, r.x + r.w / 2, r.y, '+1', '#7cf0a0', 26);
      } else {
        // drive up to the blocker and bounce back
        const bc = JamGen.cells(this.cars[b]);
        const [dx, dy] = JamGen.DIRS[c.dir];
        const front = JamGen.cells(c)[c.len - 1];
        let gap = 0;
        for (const [bx2, by2] of bc) {
          const g = dx ? (bx2 - front[0]) * dx : (by2 - front[1]) * dy;
          if ((dx && by2 === front[1]) || (dy && bx2 === front[0])) gap = gap ? Math.min(gap, g) : g;
        }
        const dist = Math.max(6, (gap - 1) * this.cell + 6);
        c.anim = { type: 'bump', t: 0, off: 0, dist, blocker: b, hit: false };
        Sfx.tone(330, 0.12, 'square', 0.08); Sfx.tone(392, 0.12, 'square', 0.08, 0, 0.13);
        this.hearts--;
        buzz(60);
        if (this.hearts <= 0) {
          this.result = 'lose';
          Sfx.hurt();
          D.floater(this.floats, W / 2, 400, 'CRASH!', '#ff2d55', 52);
        }
      }
    },
    key(k) {
      if (k === 'r' || k === 'R') Game.go(JamScene, this.levelNo);
      if (k === 'Escape') Game.go(ModeHub, 'jam');
    },
  };
})();
