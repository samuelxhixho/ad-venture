// CROWD CLASH scene: top-down runner. Drag sideways to steer a crowd through gates, around saws, then climb
// the ladder of enemy crowds. Shape gates morph the crowd (blob / line / wedge).
'use strict';

const CrowdScene = (() => {
  const G = CrowdGen;
  const LANE = 180, CY = 760, SPEED = 235, MAXV = 60;
  const laneX = l => LANE * l + LANE / 2;
  const SHAPE_NOTE = { blob: 'BLOB  normal', line: 'LINE  traps x0.5, minus x1.5', wedge: 'WEDGE  fights x2, traps x1.3' };

  function layout(i, n, shape) {
    if (shape === 'line') { const st = Math.min(9, 280 / Math.max(1, n)); return [(i % 2 ? 4 : -4), i * st]; }
    if (shape === 'wedge') { const j = Math.ceil(i / 2); return [(i % 2 ? 1 : -1) * j * 8, j * 8]; }
    const a = i * 2.39996, r = 8.5 * Math.sqrt(i);
    return [Math.cos(a) * r, Math.sin(a) * r * 0.9];
  }
  const radius = (n, shape) => (shape === 'line' ? 14 : shape === 'wedge' ? 8 * Math.min(MAXV, n) / 2 + 14 : 8.5 * Math.sqrt(Math.min(MAXV, n)) + 14);

  function label(c) {
    switch (c.t) {
      case 'add': return '+' + c.n;
      case 'mul': return 'x' + c.n;
      case 'sub': return '-' + c.n;
      case 'div': return '÷' + c.n;
      case 'shape': return c.k.toUpperCase();
      case 'recruit': return '+' + c.n;
      default: return '';
    }
  }
  const cellColor = c => (c.t === 'add' || c.t === 'mul' ? '#3b82f6' : c.t === 'recruit' ? '#22c55e' : c.t === 'shape' ? '#a855f7' : '#ef4444');

  return {
    bars: ['#0e7490', '#082f49'],

    // small crowd + gate picture for the mode card
    icon(ctx, t) {
      ctx.fillStyle = '#1e3a5f'; D.rr(ctx, -100, -60, 200, 120, 16); ctx.fill();
      for (const [gx, col, txt] of [[-58, '#3b82f6', 'x2'], [58, '#ef4444', '-5']]) {
        Fx.gloss(ctx, gx - 38, -54, 76, 34, col, { r: 10, shadow: false });
        D.text(ctx, txt, gx, -36, 22, '#fff', 'center', null);
      }
      const sk = Save.skin();
      for (let i = 0; i < 16; i++) {
        const [dx, dy] = layout(i, 16, 'blob');
        const bob = Math.sin(t * 10 + i) * 1.5;
        ctx.fillStyle = sk.body; ctx.beginPath(); ctx.arc(dx * 1.2 - 54, dy * 1.2 + 28 + bob, 7, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd7b0'; ctx.beginPath(); ctx.arc(dx * 1.2 - 54, dy * 1.2 + 22 + bob, 4.5, 0, 7); ctx.fill();
      }
      for (let i = 0; i < 10; i++) {
        const [dx, dy] = layout(i, 10, 'wedge');
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(dx * 1.2 + 56, dy * 1.2 + 18, 6, 0, 7); ctx.fill();
      }
    },

    enter(level) {
      this.levelNo = level || 1;
      const start = 10 + (Save.data.upgrades.crowd || 0) * 2;
      this.L = G.generate(this.levelNo, start);
      this.best = this.levelNo <= 2 ? G.bestCrowd(this.L).path : null;
      this.crowd = start;
      this.shape = 'blob';
      this.shown = start;
      this.x = 270; this.tx = 270;
      this.z = 0;
      this.next = 0;
      this.used = {};
      this.phase = 'run';
      this.units = [];
      this.t = 0;
      this.fx = []; this.floats = [];
      this.banner = null;
      this.popT = 0; this.flash = 0;
      this.moved = false;
      this.drag = null;
      this.lad = null;
      this.rungs = 0;
      this.result = null; this.endT = 0; this.done = false; this.reason = '';
      Hud.makeBarButtons(this);
    },

    syncUnits(dt) {
      const n = Math.min(MAXV, Math.max(0, Math.round(this.crowd)));
      while (this.units.length < n) { const u = this.units[0] || { x: 0, y: 0 }; this.units.push({ x: u.x, y: u.y }); }
      this.units.length = n;
      const k = Math.min(1, dt * 10);
      this.units.forEach((u, i) => {
        const [tx, ty] = layout(i, n, this.shape);
        u.x += (tx - u.x) * k; u.y += (ty - u.y) * k;
      });
    },

    hitCell(row, lane) {
      const cell = row.cells[lane];
      const [c2, s2] = G.apply(cell, this.crowd, this.shape);
      const cx = this.x, d = c2 - this.crowd;
      this.used[this.next] = lane;
      if (c2 < 1) {
        this.crowd = 0; this.shown = 0;
        D.burst(this.fx, cx, CY, Save.skin().body, 30, 340, 5);
        this.lose('Your crowd was wiped out!');
        return;
      }
      this.crowd = c2;
      this.popT = 1;
      if (s2 !== this.shape) {
        this.shape = s2;
        this.banner = Fx.banner(s2.toUpperCase() + '!', '#d8b4fe', 330, 1.0);
        Fx.ring(this.fx, cx, CY, '#d8b4fe', 70); Sfx.power();
      } else if (cell.t === 'saw' || cell.t === 'spikes') {
        Game.shake(7, 0.25); Sfx.hurt(); this.flash = 1;
        D.burst(this.fx, cx, CY, '#ef4444', 14, 320, 5);
        D.floater(this.floats, cx, CY - 70, String(d), '#ff6b6b', 34);
      } else if (d >= 0 && cell.t !== 'none') {
        Sfx.gate(true); Fx.sparkles(this.fx, cx, CY - 20, 8, '#bfdbfe', 90); Fx.ring(this.fx, cx, CY, '#93c5fd', 60);
        D.floater(this.floats, cx, CY - 70, '+' + d, '#7cf0a0', 34);
      } else if (d < 0) {
        Sfx.gate(false); D.burst(this.fx, cx, CY, '#ff6b6b', 10, 240, 4);
        D.floater(this.floats, cx, CY - 70, String(d), '#ff6b6b', 34);
      }
    },

    lose(why) {
      if (this.result) return;
      this.result = 'lose'; this.reason = why; this.phase = 'done'; this.endT = 0;
      this.banner = Fx.banner('CRUSHED!', '#ff4d6d', 330, 1.3);
      Sfx.hurt(); Game.shake(10, 0.35);
    },

    update(dt, paused) {
      this.t += dt;
      D.updFx(this.fx, dt); D.updFloat(this.floats, dt);
      this.banner = Fx.updBanner(this.banner, dt);
      if (this.popT > 0) this.popT -= dt * 3;
      if (this.flash > 0) this.flash -= dt * 2.5;
      this.shown += (this.crowd - this.shown) * Math.min(1, dt * 8);
      this.syncUnits(dt);
      if (paused) return;
      if (this.phase === 'run') {
        this.z += SPEED * dt;
        const dx = this.tx - this.x;
        this.x += Math.max(-900 * dt, Math.min(900 * dt, dx));
        while (this.phase === 'run' && this.next < this.L.rows.length && this.z >= this.L.rows[this.next].z) {
          const lane = U.clamp(Math.floor(this.x / LANE), 0, 2);
          this.hitCell(this.L.rows[this.next], lane);
          this.next++;
        }
        if (this.phase === 'run' && this.z >= this.L.endZ) this.startLadder();
      } else if (this.phase === 'ladder') this.updateLadder(dt);
      if (this.result) {
        this.endT += dt;
        if (this.endT > 1.2 && !this.done) this.finish();
      }
    },

    // ---------- ladder finale ----------
    startLadder() {
      this.phase = 'ladder';
      this.lad = { k: 0, t: 0, c0: this.crowd, stage: 'climb', e: this.L.rungs[0], cEnd: 0, win: false };
      this.banner = Fx.banner('LADDER!', '#ffd23f', 330, 1.0);
      Fx.ding(0);
    },
    updateLadder(dt) {
      const lad = this.lad;
      lad.t += dt;
      if (lad.stage === 'climb') {
        if (lad.t > 0.7) { lad.stage = 'fight'; lad.t = 0; }
      } else if (lad.stage === 'fight') {
        const f = U.clamp(lad.t / 1.3, 0, 1);
        const m = G.POWER[this.shape];
        lad.win = this.crowd * m > lad.e;
        lad.cEnd = lad.win ? Math.max(1, Math.round(this.crowd - lad.e / m)) : 0;
        this.shown = U.lerp(this.crowd, lad.cEnd, f);
        if (Math.random() < dt * 40) D.burst(this.fx, 270 + (Math.random() - 0.5) * 120, this.rungY(lad.k) + 40, Math.random() < 0.5 ? Save.skin().body : '#ef4444', 2, 200, 4);
        if (Math.random() < dt * 8) Sfx.limited('brawl', 60, () => Sfx.tone(160 + Math.random() * 120, 0.05, 'square', 0.05));
        if (lad.t > 1.4) {
          if (lad.win) {
            this.rungs++; this.crowd = this.left = lad.cEnd; this.shown = this.crowd;
            this.banner = Fx.banner('x' + G.multFor(this.rungs).toFixed(1), '#ffd23f', 330, 0.9);
            Fx.ding(this.rungs); Fx.confetti(this.fx, 270, this.rungY(lad.k), 16, 300);
            Game.shake(4, 0.15);
            if (lad.k + 1 >= this.L.rungs.length) { this.endLadder(); return; }
            lad.k++; lad.e = this.L.rungs[lad.k]; lad.stage = 'climb'; lad.t = 0;
          } else {
            this.left = this.crowd; this.crowd = 0; this.shown = 0;
            D.burst(this.fx, 270, this.rungY(lad.k) + 60, Save.skin().body, 24, 320, 5);
            this.endLadder();
          }
        }
      }
    },
    endLadder() {
      this.phase = 'done'; this.endT = 0;
      this.result = this.rungs >= 1 ? 'win' : 'lose';
      if (this.result === 'win') {
        Sfx.win(); Game.shake(7, 0.3);
        this.banner = Fx.banner(this.rungs >= 4 ? 'LEGENDARY!' : 'CLASH WON!', '#ffd23f', 330, 1.4);
        Fx.confetti(this.fx, 270, 500, 60, 600); Fx.stars(this.fx, 270, 500, 10);
      } else { this.reason = 'The first enemy crowd was too strong!'; this.banner = Fx.banner('OUTNUMBERED!', '#ff4d6d', 330, 1.3); }
    },
    rungY(k) { return 700 - k * 95; },

    finish() {
      this.done = true;
      const win = this.result === 'win';
      const stars = win ? G.stars(this.rungs) : 0;
      const mult = G.multFor(this.rungs);
      const reward = Math.floor((30 + this.levelNo * 8 + Math.min(this.left || this.crowd, 300)) * mult * Save.incomeMult());
      if (win) {
        Save.data.stars = Save.data.stars || {};
        Save.data.stars['crowd' + this.levelNo] = Math.max(Save.data.stars['crowd' + this.levelNo] || 0, stars);
      }
      Game.show(Result, {
        win, mode: 'crowd', level: this.levelNo, reward, scene: CrowdScene, stars, reason: this.reason,
        army: win ? Math.round(this.left || this.crowd) : 0,
        stats: win ? [['Rungs beaten', this.rungs + ' / ' + this.L.rungs.length], ['Ladder bonus', 'x' + mult.toFixed(1)], ['Crowd left', String(Math.round(this.left || this.crowd))]] : null,
      });
    },

    // ---------- drawing ----------
    draw(ctx) {
      D.bg(ctx, '#0e7490', '#0b2f4a');
      if (this.phase === 'run' || this.phase === 'done' && !this.lad) this.drawTrack(ctx);
      else this.drawLadder(ctx);
      this.drawCrowd(ctx, this.phase === 'run' || !this.lad ? this.x : 270, this.phase === 'run' || !this.lad ? CY : this.rungY(this.lad.k) + 90);
      D.drawFx(ctx, this.fx);
      D.drawFloat(ctx, this.floats);
      if (this.flash > 0) { ctx.fillStyle = `rgba(255,50,80,${this.flash * 0.2})`; ctx.fillRect(0, 0, W, H); }
      Hud.bar(ctx, this, 'Level ' + this.levelNo);
      const k = this.phase === 'run' ? U.clamp(this.z / this.L.endZ, 0, 1) : 1;
      Fx.bar(ctx, 20, 94, W - 40, 22, k, '#facc15', this.phase === 'run' ? '' : 'LADDER');
      Fx.infoPill(ctx, SHAPE_NOTE[this.shape], W / 2, 912, 16, { minW: 300, tint: this.shape === 'blob' ? undefined : 'rgba(168,85,247,0.75)', bottom: this.shape === 'blob' ? undefined : 'rgba(76,29,149,0.85)' });
      Fx.drawBanner(ctx, this.banner);
      if (this.levelNo <= 2 && !this.moved && this.phase === 'run') {
        Fx.infoPill(ctx, 'Drag left and right to steer', W / 2, 866, 20, { minW: 360 });
        Fx.finger(ctx, 200, 880, 340, 880);
      }
    },

    drawTrack(ctx) {
      // moving lane lines and cross stripes give the sense of speed
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      for (let y = -((this.z * 1) % 160); y < H; y += 160) ctx.fillRect(0, y, W, 70);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 4; ctx.setLineDash([26, 22]); ctx.lineDashOffset = this.z % 48;
      for (const x of [LANE, LANE * 2]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      ctx.setLineDash([]);
      for (const x of [3, W - 3]) { ctx.fillStyle = '#e5e7eb'; ctx.fillRect(x - 3, 0, 6, H); }
      // rows (cull to the screen)
      const rows = this.L.rows;
      for (let i = rows.length - 1; i >= 0; i--) {
        const sy = CY - (rows[i].z - this.z);
        if (sy < -90 || sy > H + 90) continue;
        for (let l = 0; l < 3; l++) this.drawCell(ctx, rows[i].cells[l], laneX(l), sy, this.used[i] !== undefined, i === this.next && this.best && this.best[i] === l);
      }
      // finish line
      const fy = CY - (this.L.endZ - this.z);
      if (fy > -60 && fy < H + 60) {
        for (let x = 0; x < W; x += 30) { ctx.fillStyle = (x / 30) % 2 ? '#111827' : '#f8fafc'; ctx.fillRect(x, fy - 12, 30, 24); }
        D.text(ctx, 'LADDER', W / 2, fy - 36, 28, '#ffd23f');
      }
    },

    drawCell(ctx, c, cx, sy, used, tip) {
      if (c.t === 'none') return;
      ctx.save();
      if (used) ctx.globalAlpha = 0.3;
      if (c.t === 'saw') {
        const sx = cx + Math.sin(this.t * 2 + (c.ph || 0)) * 40;
        ctx.translate(sx, sy); ctx.rotate(this.t * 8);
        Fx.shadowEll(ctx, 3, 6, 34, 34, 0.25);
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, r = i % 2 ? 26 : 38; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, 7); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-3, -3, 4, 0, 7); ctx.fill();
      } else if (c.t === 'spikes') {
        ctx.translate(cx, sy);
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = '#e5e7eb'; ctx.beginPath(); ctx.moveTo(-70 + i * 32, 18); ctx.lineTo(-54 + i * 32, -22); ctx.lineTo(-38 + i * 32, 18); ctx.fill();
          ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.moveTo(-60 + i * 32, 6); ctx.lineTo(-54 + i * 32, -22); ctx.lineTo(-48 + i * 32, 6); ctx.fill();
        }
      } else if (c.t === 'recruit') {
        ctx.translate(cx, sy);
        for (let i = 0; i < 6; i++) {
          const [dx, dy] = layout(i, 6, 'blob');
          ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.arc(dx * 1.4, dy * 1.4 + 10, 7, 0, 7); ctx.fill();
          ctx.fillStyle = '#ffd7b0'; ctx.beginPath(); ctx.arc(dx * 1.4, dy * 1.4 + 3, 4.5, 0, 7); ctx.fill();
        }
        Fx.infoPill(ctx, label(c), 0, -34, 18, { minW: 70, tint: 'rgba(34,197,94,0.8)', bottom: 'rgba(21,128,61,0.9)' });
      } else {
        Fx.gloss(ctx, cx - 78, sy - 30, 156, 60, cellColor(c), { r: 16 });
        D.text(ctx, label(c), cx, sy + 1, c.t === 'shape' ? 28 : 38, '#fff');
      }
      ctx.restore();
      if (tip && !used) { ctx.fillStyle = '#fde047'; const b = Math.sin(this.t * 8) * 6; ctx.beginPath(); ctx.moveTo(cx - 14, sy - 62 + b); ctx.lineTo(cx + 14, sy - 62 + b); ctx.lineTo(cx, sy - 40 + b); ctx.fill(); }
    },

    drawLadder(ctx) {
      const lad = this.lad;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; D.rr(ctx, 150, 150, 240, 790, 20); ctx.fill();
      ctx.strokeStyle = '#a16207'; ctx.lineWidth = 12;
      for (const x of [190, 350]) { ctx.beginPath(); ctx.moveTo(x, 880); ctx.lineTo(x, 180); ctx.stroke(); }
      this.L.rungs.forEach((e, k) => {
        const y = this.rungY(k);
        ctx.strokeStyle = k < this.rungs ? '#4ade80' : '#d97706'; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.moveTo(190, y + 40); ctx.lineTo(350, y + 40); ctx.stroke();
        // multiplier tag
        Fx.infoPill(ctx, 'x' + G.multFor(k + 1).toFixed(1), 90, y + 40, 20, { minW: 90, tint: k < this.rungs ? 'rgba(34,197,94,0.85)' : undefined, bottom: k < this.rungs ? 'rgba(21,128,61,0.9)' : undefined });
        if (!lad || k >= lad.k) {
          if (k === lad.k || !lad.win || k > lad.k) this.drawEnemy(ctx, 270, y, e, k === lad.k && lad.stage === 'fight' ? U.clamp(lad.t / 1.3, 0, 1) : 0, k === lad.k && lad.stage === 'fight' && !lad.win);
        }
      });
    },

    drawEnemy(ctx, x, y, e, f, survives) {
      const shown = survives ? Math.round(e - this.crowd * G.POWER[this.shape] * f) : Math.round(e * (1 - f));
      const n = Math.min(MAXV, Math.max(1, Math.ceil(Math.min(e, 400) / 7)));
      const vis = Math.max(0, Math.round(n * (survives ? Math.max(0.2, shown / e) : 1 - f)));
      for (let i = 0; i < vis; i++) {
        const [dx, dy] = layout(i, n, 'blob');
        ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(x + dx, y + dy * 0.8, 6, 0, 7); ctx.fill();
        ctx.fillStyle = '#fecaca'; ctx.beginPath(); ctx.arc(x + dx, y + dy * 0.8 - 6, 4, 0, 7); ctx.fill();
      }
      Fx.infoPill(ctx, String(Math.max(0, shown)), x + 90, y - 20, 22, { minW: 70, tint: 'rgba(239,68,68,0.85)', bottom: 'rgba(127,29,29,0.9)' });
    },

    drawCrowd(ctx, cx, cy) {
      if (this.crowd < 1 && this.shown < 0.5) return;
      const [qx, qy] = Fx.squash(this.popT, 0.15);
      const sk = Save.skin();
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(qx, qy);
      Fx.shadowEll(ctx, 0, 10, radius(this.crowd, this.shape) * 0.9, 12, 0.2);
      const sorted = this.units.slice().sort((a, b) => a.y - b.y);
      for (let i = sorted.length - 1; i >= 0; i--) {
        const u = sorted[i], bob = Math.sin(this.t * 14 + i * 1.7) * 1.8;
        ctx.fillStyle = sk.body; ctx.beginPath(); ctx.arc(u.x, u.y + bob, 6.5, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(u.x - 2, u.y + bob - 2, 2.5, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd7b0'; ctx.beginPath(); ctx.arc(u.x, u.y + bob - 6, 4.2, 0, 7); ctx.fill();
      }
      ctx.restore();
      Fx.infoPill(ctx, String(Math.max(0, Math.round(this.shown))), cx, cy - radius(this.crowd, this.shape) - 22, 24, { minW: 80, tint: 'rgba(59,130,246,0.85)', bottom: 'rgba(30,58,138,0.9)' });
    },

    // ---------- input: relative drag, like a joystick ----------
    down(x, y) {
      if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'crowd'); return; }
      if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(CrowdScene, this.levelNo); return; }
      this.drag = { fx: x, cx: this.tx };
    },
    move(x) {
      if (!this.drag || this.phase !== 'run') return;
      this.moved = true;
      this.tx = U.clamp(this.drag.cx + (x - this.drag.fx) * 1.25, 30, W - 30);
    },
    up() { this.drag = null; },
    key(k) {
      if (k === 'ArrowLeft' || k === 'a') { this.tx = Math.max(30, this.tx - LANE); this.moved = true; }
      if (k === 'ArrowRight' || k === 'd') { this.tx = Math.min(W - 30, this.tx + LANE); this.moved = true; }
      if (k === 'r' || k === 'R') Game.go(CrowdScene, this.levelNo);
      if (k === 'Escape') Game.go(ModeHub, 'crowd');
    },
  };
})();
