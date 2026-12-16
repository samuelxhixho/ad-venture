// PARKING ESCAPE scene: drag cars along their lane to clear the way for the red car.
'use strict';

const ParkScene = (() => {
  const CELL = 78, N = 6, X0 = (540 - N * CELL) / 2, Y0 = 250;
  const COLORS = ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#84cc16', '#38bdf8', '#e879f9', '#fb7185', '#a3e635'];

  return {
    bars: ['#7d8bb8', '#2b3358'],

    enter(level) {
      this.levelNo = level || 1;
      this.L = ParkGen.generate(this.levelNo);
      this.cars = this.L.cars;
      this.pos = ParkGen.toPos(this.cars);
      this.disp = this.pos.slice();       // drawn (continuous) position along each car's axis
      this.sq = this.pos.map(() => 0);     // squash timers
      this.par = this.L.par;
      this.moves = 0;
      this.history = [];
      this.drag = null;
      this.t = 0;
      this.fx = [];
      this.floats = [];
      this.banner = null;
      this.result = null;
      this.endT = 0;
      this.shown = false;
      this.exitT = 0;
      this.tut = null;
      Hud.makeBarButtons(this);
      this.undoBtn = { x: 40, y: 840, w: 150, h: 70, label: 'UNDO', size: 26, color: '#6366f1', dark: '#4338ca' };
      this.refreshTut();
    },

    refreshTut() {
      this.tut = null;
      if (this.levelNo > 2 || this.moves > 0 && this.levelNo > 2) return;
      const sol = ParkGen.solve(ParkGen.withPos(this.cars, this.pos));
      if (sol && sol.length) this.tut = sol[0];
    },

    hint() {
      if (this.result) return null;
      const sol = ParkGen.solve(ParkGen.withPos(this.cars, this.pos));
      return sol && sol.length ? sol[0] : null;
    },

    // centre of car i at varying position p (cells)
    centre(i, p) {
      const c = this.cars[i];
      return c.dir === 'h'
        ? [X0 + (p + c.len / 2) * CELL, Y0 + (c.y + 0.5) * CELL]
        : [X0 + (c.x + 0.5) * CELL, Y0 + (p + c.len / 2) * CELL];
    },

    occ() { return ParkGen.occupancy(this.cars, this.pos); },

    carAt(x, y) {
      const g = this.occ();
      const cx = Math.floor((x - X0) / CELL), cy = Math.floor((y - Y0) / CELL);
      if (cx < 0 || cy < 0 || cx >= N || cy >= N) return -1;
      return g[cy * N + cx];
    },

    update(dt, paused) {
      this.t += dt;
      D.updFx(this.fx, dt);
      D.updFloat(this.floats, dt);
      this.banner = Fx.updBanner(this.banner, dt);
      for (let i = 0; i < this.sq.length; i++) if (this.sq[i] > 0) this.sq[i] -= dt * 3;
      if (paused) return;
      for (let i = 0; i < this.disp.length; i++) {
        if (this.drag && this.drag.car === i) continue;
        const target = this.result === 'win' && i === 0 ? 9 : this.pos[i];
        const sp = this.result === 'win' && i === 0 ? 7 : 20;
        this.disp[i] += (target - this.disp[i]) * Math.min(1, dt * sp);
      }
      if (this.result === 'win') {
        this.endT += dt;
        if (this.endT > 1.4 && !this.shown) this.finish();
      }
    },

    stars() { return this.moves <= this.par ? 3 : this.moves <= this.par + 2 ? 2 : 1; },

    finish() {
      this.shown = true;
      const stars = this.stars();
      const reward = Math.floor((30 + this.levelNo * 7) * (1 + stars * 0.4) * Save.incomeMult());
      Save.data.stars = Save.data.stars || {};
      Save.data.stars['park' + this.levelNo] = Math.max(Save.data.stars['park' + this.levelNo] || 0, stars);
      Game.show(Result, {
        win: true, mode: 'park', level: this.levelNo, reward, scene: ParkScene, stars,
        stats: [['Moves', this.moves + '  (par ' + this.par + ')']],
      });
    },

    // ---------- drawing ----------
    draw(ctx) {
      D.bg(ctx, '#7d8bb8', '#2b3358');
      const bw = N * CELL;
      // kerb + asphalt, with a gap in the right kerb at the exit row
      D.rr(ctx, X0 - 16, Y0 - 10, bw + 32, bw + 32, 24); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
      D.rr(ctx, X0 - 16, Y0 - 16, bw + 32, bw + 32, 24); ctx.fillStyle = '#cbd5e1'; ctx.fill();
      D.rr(ctx, X0 - 8, Y0 - 8, bw + 16, bw + 16, 18);
      const ag = ctx.createLinearGradient(0, Y0, 0, Y0 + bw);
      ag.addColorStop(0, '#5f687c'); ag.addColorStop(1, '#3b4254');
      ctx.fillStyle = ag; ctx.fill();
      const ey = Y0 + ParkGen.HERO_ROW * CELL;
      ctx.fillStyle = '#3f485c';
      ctx.fillRect(X0 + bw - 4, ey + 4, 30, CELL - 8);
      ctx.fillStyle = '#2b3358';
      ctx.fillRect(X0 + bw + 10, ey + 2, 24, CELL - 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]);
      for (let i = 1; i < N; i++) {
        ctx.beginPath(); ctx.moveTo(X0 + i * CELL, Y0); ctx.lineTo(X0 + i * CELL, Y0 + bw); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(X0, Y0 + i * CELL); ctx.lineTo(X0 + bw, Y0 + i * CELL); ctx.stroke();
      }
      ctx.setLineDash([]);
      // exit arrow
      const pulse = Math.sin(this.t * 6) * 5;
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.moveTo(X0 + bw + 8 + pulse, ey + CELL / 2 - 16); ctx.lineTo(X0 + bw + 30 + pulse, ey + CELL / 2); ctx.lineTo(X0 + bw + 8 + pulse, ey + CELL / 2 + 16); ctx.fill();
      D.text(ctx, 'EXIT', X0 + bw + 4, ey - 12, 17, '#bbf7d0', 'center', '#14532d');
      // cars (dragged one on top)
      const order = this.cars.map((c, i) => i).sort((a, b) => (this.drag && this.drag.car === a ? 1 : 0) - (this.drag && this.drag.car === b ? 1 : 0));
      for (const i of order) this.drawCar(ctx, i);
      // hint ghost + arrow
      if (this.hintT > 0 && this.hintData && !this.result) this.drawGuide(ctx, this.hintData, true);
      else if (this.tut && this.moves === 0 && !this.drag && !this.result) this.drawGuide(ctx, this.tut, false);
      D.drawFx(ctx, this.fx);
      D.drawFloat(ctx, this.floats);
      Hud.bar(ctx, this, 'Level ' + this.levelNo);
      Fx.infoPill(ctx, `Moves ${this.moves}   ·   Par ${this.par}`, W / 2, 124, 20, { minW: 300, color: this.moves > this.par ? '#fde68a' : '#fff' });
      if (this.levelNo <= 2 && this.moves < 2 && !this.result) Fx.infoPill(ctx, 'Drag cars. Free the red car!', W / 2, 190, 20, { minW: 360 });
      this.undoBtn.disabled = !this.history.length || !!this.result;
      D.button(ctx, this.undoBtn, this.t);
      Fx.drawBanner(ctx, this.banner);
    },

    drawGuide(ctx, m, hint) {
      const c = this.cars[m.car];
      const [fx, fy] = this.centre(m.car, this.pos[m.car]), [tx, ty] = this.centre(m.car, m.to);
      if (hint) {
        ctx.save(); ctx.globalAlpha = 0.4 + Math.sin(this.t * 6) * 0.15; ctx.fillStyle = '#fde047';
        D.rr(ctx, (c.dir === 'h' ? tx - c.len * CELL / 2 : tx - CELL / 2) + 4, (c.dir === 'h' ? ty - CELL / 2 : ty - c.len * CELL / 2) + 4, (c.dir === 'h' ? c.len * CELL : CELL) - 8, (c.dir === 'h' ? CELL : c.len * CELL) - 8, 16); ctx.fill();
        ctx.restore();
        Hud.hintRing(ctx, fx, fy, 34);
      } else Fx.finger(ctx, fx, fy, tx, ty);
    },

    drawCar(ctx, i) {
      const c = this.cars[i];
      const [cx, cy] = this.centre(i, this.disp[i]);
      const along = c.len * CELL - 12, across = CELL - 16;
      const hero = i === 0;
      const body = hero ? COLORS[0] : COLORS[1 + (i - 1) % (COLORS.length - 1)];
      const k = this.sq[i] > 0 ? Math.sin(this.sq[i] * 12) * this.sq[i] * 0.12 : 0;
      ctx.save();
      ctx.translate(cx, cy);
      if (c.dir === 'v') ctx.rotate(Math.PI / 2);
      ctx.scale(1 - k, 1 + k);
      ctx.fillStyle = '#111827';
      for (const wx of [-along * 0.28, along * 0.28]) { D.rr(ctx, wx - 8, -across / 2 - 2, 16, 6, 3); ctx.fill(); D.rr(ctx, wx - 8, across / 2 - 4, 16, 6, 3); ctx.fill(); }
      Fx.gloss(ctx, -along / 2, -across / 2, along, across, body, { r: 14 });
      // cabin
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      D.rr(ctx, -along / 2 + 24, -across / 2 + 8, along - 48, across - 16, 9); ctx.fill();
      ctx.fillStyle = '#bfdbfe';
      D.rr(ctx, along / 2 - 26, -across / 2 + 7, 11, across - 14, 4); ctx.fill();
      D.rr(ctx, -along / 2 + 14, -across / 2 + 8, 8, across - 16, 4); ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(along / 2 - 5, -across / 2 + 5, 5, 8); ctx.fillRect(along / 2 - 5, across / 2 - 13, 5, 8);
      if (hero) D.text(ctx, '★', 0, 2, 22, '#fff', 'center', '#7f1d1d');
      ctx.restore();
    },

    // ---------- input ----------
    down(x, y) {
      if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'park'); return; }
      if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(ParkScene, this.levelNo); return; }
      if (Hud.tryHint(this, x, y)) return;
      if (this.result) return;
      if (D.hit(this.undoBtn, x, y) && !this.undoBtn.disabled) { this.undo(); return; }
      const i = this.carAt(x, y);
      if (i < 0) return;
      const g = this.occ(), [lo, hi] = ParkGen.range(this.cars, this.pos, g, i);
      this.drag = { car: i, sx: x, sy: y, start: this.pos[i], lo, hi, bumped: false };
      Sfx.click();
    },
    move(x, y) {
      const d = this.drag;
      if (!d || this.result) return;
      const c = this.cars[d.car];
      const delta = ((c.dir === 'h' ? x - d.sx : y - d.sy)) / CELL;
      let p = d.start + delta;
      if (p < d.lo || p > d.hi) {
        p = U.clamp(p, d.lo, d.hi);
        if (!d.bumped && Math.abs(delta) > 0.15) { d.bumped = true; this.sq[d.car] = 1; Sfx.thud(); buzz(15); }
      } else d.bumped = false;
      this.disp[d.car] = p;
    },
    up() {
      const d = this.drag;
      if (!d) return;
      this.drag = null;
      const p = Math.round(this.disp[d.car]);
      if (p === d.start) return;
      this.history.push(this.pos.slice());
      this.pos[d.car] = p;
      this.moves++;
      this.hintT = 0;
      Sfx.tone(300 + Math.min(5, Math.abs(p - d.start)) * 40, 0.08, 'triangle', 0.1);
      const [cx, cy] = this.centre(d.car, p);
      Fx.sparkles(this.fx, cx, cy, 4, '#fff', this.cars[d.car].len * 30);
      if (ParkGen.isGoal(this.pos)) this.win(); else this.refreshTut();
    },

    undo() {
      const h = this.history.pop();
      if (!h) return;
      this.pos = h;
      this.moves = Math.max(0, this.moves - 1);
      this.hintT = 0;
      Sfx.tone(440, 0.1, 'triangle', 0.08, -150);
    },

    win() {
      this.result = 'win';
      this.endT = 0;
      Fx.whoosh();
      Sfx.win();
      this.banner = Fx.banner('ESCAPED!', '#ffd23f', 330, 1.4);
      const [cx, cy] = this.centre(0, this.pos[0]);
      Fx.confetti(this.fx, cx, cy, 60, 560);
      Fx.stars(this.fx, cx, cy, 8);
      Game.shake(6, 0.3);
    },

    key(k) {
      if (k === 'r' || k === 'R') Game.go(ParkScene, this.levelNo);
      if (k === 'z' || k === 'Z') { if (!this.undoBtn.disabled) this.undo(); }
      if (k === 'Escape') Game.go(ModeHub, 'park');
    },

    // small lot for the mode card (centred, about 210x130)
    icon(ctx, t) {
      D.rr(ctx, -92, -58, 184, 116, 16); ctx.fillStyle = '#4b5468'; ctx.fill();
      ctx.lineWidth = 4; ctx.strokeStyle = '#cbd5e1'; ctx.stroke();
      const slide = Math.sin(t * 2) * 10;
      const car = (x, y, w, h, col) => Fx.gloss(ctx, x, y, w, h, col, { r: 9, rim: 1.5 });
      car(-80 + slide, -8, 60, 30, '#ef4444');
      car(-8, -50, 28, 62, '#3b82f6');
      car(28, -22, 56, 28, '#facc15');
      car(-8, 22, 60, 28, '#22c55e');
      car(60, -50, 28, 60 - slide * 0.5, '#a855f7');
      ctx.fillStyle = '#4ade80';
      ctx.beginPath(); ctx.moveTo(98, -14); ctx.lineTo(112, -6); ctx.lineTo(98, 2); ctx.fill();
    },
  };
})();
