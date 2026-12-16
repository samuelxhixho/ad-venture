// MERGE ARMY scene: buy, drag equal units together to merge, then FIGHT.
'use strict';

const MergeScene = (() => {
  const { COLS, ROWS } = MergeSim;
  const CW = 96, CH = 84;

  return {
    bars: ['#9be15d', '#4f9a2b'],
    enter(level) {
      this.levelNo = level || 1;
      this.L = MergeSim.generate(this.levelNo);
      this.money = this.L.budget;
      this.bought = { sword: 0, bow: 0, giant: 0 };
      this.grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
      this.phase = 'build';
      this.B = null;
      this.drag = null;
      this.t = 0;
      this.fx = [];
      this.floats = [];
      this.endT = 0;
      this.shown = false;
      this.acc = 0;
      this.banner = null;
      this.flash = 0;
      Hud.makeBarButtons(this);
      this.giants = this.levelNo >= 4;
      const bw = this.giants ? 116 : 160;
      this.buySword = { x: 20, y: 842, w: bw, h: 80, size: 20, color: '#3b82f6', dark: '#1d4ed8' };
      this.buyBow = { x: 20 + bw + 8, y: 842, w: bw, h: 80, size: 20, color: '#22c55e', dark: '#15803d' };
      this.buyGiant = { x: 20 + (bw + 8) * 2, y: 842, w: bw, h: 80, size: 20, color: '#a16207', dark: '#713f12', hidden: !this.giants };
      const fx = this.giants ? 20 + (bw + 8) * 3 : 20 + (bw + 8) * 2;
      this.fight = { x: fx, y: 842, w: W - 20 - fx, h: 80, label: 'FIGHT!', size: this.giants ? 22 : 28, color: '#ef4444', dark: '#b91c1c', pulse: true };
    },

    cellAt(x, y) {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const [cx, cy] = MergeSim.cellPos('me', c, r);
          if (Math.abs(x - cx) < CW / 2 && Math.abs(y - cy) < CH / 2) return [c, r];
        }
      }
      return null;
    },

    myUnits() {
      const out = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (this.grid[r][c]) out.push(Object.assign({ c, r }, this.grid[r][c]));
      return out;
    },

    armyPower(list) { return Math.round(list.reduce((a, u) => a + MergeSim.power(u.type, u.lvl), 0)); },

    buy(type) {
      const cost = MergeSim.price(type, this.bought[type]);
      if (cost > this.money) { Sfx.hurt(); D.floater(this.floats, W / 2, 800, 'Not enough gold', '#ff6b6b', 26); return; }
      const rows = type === 'bow' ? [2, 1, 0] : [0, 1, 2];
      for (const r of rows) {
        for (let c = 0; c < COLS; c++) {
          if (!this.grid[r][c]) {
            this.grid[r][c] = { type, lvl: 1, pop: 0.25 };
            { const [px, py] = MergeSim.cellPos('me', c, r); Fx.sparkles(this.fx, px, py, 5, '#fff', 40); }
            this.money -= cost;
            this.bought[type]++;
            Sfx.pop();
            return;
          }
        }
      }
      Sfx.hurt();
      D.floater(this.floats, W / 2, 800, 'Board full - merge!', '#ffd23f', 26);
    },

    update(dt, paused) {
      this.t += dt;
      D.updFx(this.fx, dt);
      D.updFloat(this.floats, dt);
      this.banner = Fx.updBanner(this.banner, dt);
      for (const row of this.grid) for (const u of row) if (u && u.pop > 0) u.pop -= dt;
      if (paused) return;
      if (this.phase === 'battle') {
        this.acc += Math.min(dt, 0.05);
        while (this.acc >= 1 / 60 && !this.B.result) {
          this.acc -= 1 / 60;
          MergeSim.stepBattle(this.B, 1 / 60);
        }
        for (const e of this.B.events) {
          if (e.type === 'hit') { Sfx.limited('hit', 50, () => Sfx.tone(200 + Math.random() * 200, 0.04, 'square', 0.04)); D.burst(this.fx, e.x, e.y - 20, '#fff', 2, 100, 3); if (Math.random() < 0.25) Fx.sparkles(this.fx, e.x, e.y - 30, 1, '#fde68a', 10); }
          else if (e.type === 'die') { Sfx.pop(); D.burst(this.fx, e.x, e.y - 20, e.side === 'me' ? Save.skin().body : '#4ade80', 14, 240, 5); Fx.ring(this.fx, e.x, e.y - 20, '#fff', 30); if (e.side === 'foe') D.floater(this.floats, e.x, e.y - 50, '+', '#ffd23f', 22); }
        }
        this.B.events = [];
        if (this.B.result) {
          this.phase = 'done';
          if (this.B.result === 'win') { Sfx.win(); this.banner = Fx.banner('VICTORY!', '#ffd23f', 420, 1.4); Fx.confetti(this.fx, W / 2, 600, 60, 600); Game.shake(7, 0.3); }
          else { Sfx.hurt(); this.banner = Fx.banner('DEFEAT', '#ff4d6d', 420, 1.4); Game.shake(9, 0.4); }
        }
      }
      if (this.phase === 'done') {
        this.endT += dt;
        if (this.endT > 1.2 && !this.shown) this.finish();
      }
    },

    finish() {
      this.shown = true;
      const win = this.B.result === 'win';
      const left = this.B.units.filter(u => u.alive && u.side === 'me').length;
      const total = this.B.units.filter(u => u.side === 'me').length;
      const stars = win ? (left / total >= 0.67 ? 3 : left / total >= 0.34 ? 2 : 1) : 0;
      const reward = Math.floor((35 + this.levelNo * 8 + this.money) * (1 + stars * 0.3) * Save.incomeMult());
      if (win) {
        Save.data.stars = Save.data.stars || {};
        Save.data.stars['merge' + this.levelNo] = Math.max(Save.data.stars['merge' + this.levelNo] || 0, stars);
      }
      Game.show(Result, {
        win, mode: 'merge', level: this.levelNo, reward, scene: MergeScene, stars,
        reason: 'Merge more! Bigger units win.',
        stats: win ? [['Survivors', left + ' / ' + total], ['Gold left', String(this.money)]] : null,
      });
    },

    // ---------- drawing ----------
    draw(ctx) {
      // field: mown grass, sunlit river with a plank bridge
      D.bg(ctx, '#9be15d', '#4f9a2b');
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      for (let i = 0; i < 12; i++) ctx.fillRect(0, 140 + i * 120, W, 60);
      const rg = ctx.createLinearGradient(0, 462, 0, 514);
      rg.addColorStop(0, '#7dd3fc'); rg.addColorStop(1, '#0ea5e9');
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, 512, W, 6);
      ctx.fillStyle = rg;
      ctx.fillRect(0, 466, W, 46);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      for (let i = 0; i < 8; i++) ctx.fillRect(((i * 80 + this.t * 30) % (W + 60)) - 60, 482 + (i % 2) * 10, 30, 4);
      for (let i = 0; i < 5; i++) { const x = W / 2 - 50 + i * 20; Fx.gloss(ctx, x, 462, 20, 54, i % 2 ? '#b45309' : '#c2701a', { r: 3, rim: 1.5 }); }
      if (this.phase === 'build') {
        // grids
        for (const side of ['foe', 'me']) {
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              const [cx, cy] = MergeSim.cellPos(side, c, r);
              D.rr(ctx, cx - CW / 2 + 4, cy - CH / 2 + 4, CW - 8, CH - 8, 14);
              ctx.fillStyle = side === 'me' ? 'rgba(30,64,175,0.28)' : 'rgba(153,27,27,0.26)';
              ctx.fill();
              ctx.lineWidth = 2.5;
              ctx.setLineDash([8, 6]);
              ctx.strokeStyle = side === 'me' ? 'rgba(191,219,254,0.7)' : 'rgba(254,202,202,0.6)';
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }
        }
        for (const f of this.L.foe) {
          const [x, y] = MergeSim.cellPos('foe', f.c, f.r);
          this.drawUnit(ctx, 'foe', f.type, f.lvl, x, y, 1);
        }
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const u = this.grid[r][c];
            if (!u || (this.drag && this.drag.c === c && this.drag.r === r)) continue;
            const [x, y] = MergeSim.cellPos('me', c, r);
            const s = u.pop > 0 ? 1 + Math.sin(u.pop * 12) * u.pop * 1.2 : 1;
            // glow when it can merge with the dragged unit
            if (this.drag && this.drag.u.type === u.type && this.drag.u.lvl === u.lvl) Hud.hintRing(ctx, x, y - 10, 38);
            this.drawUnit(ctx, 'me', u.type, u.lvl, x, y, s);
          }
        }
        if (this.drag) this.drawUnit(ctx, 'me', this.drag.u.type, this.drag.u.lvl, this.drag.x, this.drag.y + 20, 1.15);
      } else {
        for (const u of this.B.units.slice().sort((a, b) => a.y - b.y)) {
          if (!u.alive) continue;
          this.drawUnit(ctx, u.side, u.type, u.lvl, u.x, u.y, 1, u);
        }
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 3;
        for (const s of this.B.shots) {
          const k = Math.min(1, s.t / s.dur);
          const x = U.lerp(s.x, s.tx, k), y = U.lerp(s.y, s.ty, k) - 30 - Math.sin(k * Math.PI) * 40;
          const a = Math.atan2(s.ty - s.y, s.tx - s.x);
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a) * 14, y - Math.sin(a) * 14); ctx.stroke();
        }
      }
      D.drawFx(ctx, this.fx);
      D.drawFloat(ctx, this.floats);
      Hud.bar(ctx, this, 'Level ' + this.levelNo);
      // power comparison
      const mine = this.phase === 'build' ? this.myUnits() : this.B.units.filter(u => u.alive && u.side === 'me');
      const foe = this.phase === 'build' ? this.L.foe : this.B.units.filter(u => u.alive && u.side === 'foe');
      const pm = this.armyPower(mine), pf = this.armyPower(foe);
      Fx.pill(ctx, 20, 92, W - 40, 40, { tint: 'rgba(20,30,70,0.55)', bottom: 'rgba(10,15,45,0.7)' });
      // tug-of-war strip under the numbers
      const share = pm + pf > 0 ? pm / (pm + pf) : 0.5;
      D.rr(ctx, 40, 124, W - 80, 6, 3); ctx.fillStyle = '#ef4444'; ctx.fill();
      D.rr(ctx, 40, 124, Math.max(6, (W - 80) * share), 6, 3); ctx.fillStyle = '#3b82f6'; ctx.fill();
      D.text(ctx, 'YOU ' + pm, 40, 109, 20, '#93c5fd', 'left');
      D.text(ctx, 'ENEMY ' + pf, W - 40, 109, 20, '#fca5a5', 'right');
      D.coin(ctx, W / 2 - 34, 108, 12);
      D.text(ctx, String(this.money), W / 2 - 16, 109, 22, '#ffd23f', 'left');
      Fx.drawBanner(ctx, this.banner);
      if (this.phase === 'build') {
        this.buySword.label = '⚔ ' + MergeSim.price('sword', this.bought.sword);
        this.buyBow.label = '🏹 ' + MergeSim.price('bow', this.bought.bow);
        this.buySword.disabled = MergeSim.price('sword', this.bought.sword) > this.money;
        this.buyBow.disabled = MergeSim.price('bow', this.bought.bow) > this.money;
        if (this.giants) {
          this.buyGiant.label = '🛡 ' + MergeSim.price('giant', this.bought.giant);
          this.buyGiant.disabled = MergeSim.price('giant', this.bought.giant) > this.money;
          D.button(ctx, this.buyGiant, this.t);
        }
        this.fight.disabled = !this.myUnits().length;
        D.button(ctx, this.buySword, this.t);
        D.button(ctx, this.buyBow, this.t);
        D.button(ctx, this.fight, this.t);
        const mine2 = this.myUnits();
        const pair = mine2.length >= 2 ? mine2.find((a, i) => mine2.some((b2, j) => j > i && b2.type === a.type && b2.lvl === a.lvl)) : null;
        if (this.levelNo <= 2 && (mine2.length < 3 || (pair && this.levelNo === 1))) {
          Fx.infoPill(ctx, pair ? 'Drag one onto its twin to merge!' : 'Tap BUY to get units, then merge twins', W / 2, 818, 18, { minW: 380 });
          if (pair && !this.drag) {
            const twin = mine2.find(b2 => b2 !== pair && b2.type === pair.type && b2.lvl === pair.lvl && (b2.c !== pair.c || b2.r !== pair.r));
            const [x1, y1] = MergeSim.cellPos('me', pair.c, pair.r), [x2, y2] = MergeSim.cellPos('me', twin.c, twin.r);
            Fx.finger(ctx, x1, y1, x2, y2);
          } else if (!pair && !this.drag) Fx.finger(ctx, this.buySword.x + this.buySword.w / 2, this.buySword.y + 20);
        }
      }
    },

    drawUnit(ctx, side, type, lvl, x, y, s, live) {
      const sc = (0.5 + Math.min(lvl, 8) * 0.06) * s * (type === 'giant' ? 1.3 : 1);
      const foot = y + 26 + (live ? 0 : Math.sin(this.t * 3 + x) * 1.5);
      Fx.shadowEll(ctx, x, y + 28, 20 * sc * 1.6, 6 * sc * 1.6, 0.25);
      if (lvl >= 3 && !live) { ctx.fillStyle = lvl >= 5 ? 'rgba(250,204,21,0.28)' : 'rgba(147,197,253,0.25)'; ctx.beginPath(); ctx.arc(x, foot - 24 * sc, 34 * sc + 4, 0, 7); ctx.fill(); }
      if (side === 'me') {
        D.hero(ctx, x, foot, sc, Save.skin(), { walk: live ? this.t * 12 + live.id : 0, bob: live && live.swing > 0 ? -3 : 0 });
      } else {
        D.goblin(ctx, x, foot, sc * 1.05, { color: type === 'bow' ? '#a3e635' : type === 'giant' ? '#3f6212' : '#16a34a', swing: live && live.swing > 0 ? 1 : -0.5, walk: live ? this.t * 12 + live.id : 0 });
      }
      // weapon
      ctx.save();
      ctx.translate(x + 16 * sc * (side === 'me' ? 1 : -1), foot - 40 * sc);
      if (type === 'giant') {
        ctx.fillStyle = '#78716c';
        D.rr(ctx, -10 * sc, -30 * sc, 20 * sc, 34 * sc, 5 * sc); ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.arc(0, -13 * sc, 4 * sc, 0, 7); ctx.fill();
      } else if (type === 'sword') {
        ctx.rotate(live && live.swing > 0 ? 0.9 : -0.3);
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(-2 * sc, -34 * sc, 5 * sc, 30 * sc);
        ctx.fillStyle = '#92400e';
        ctx.fillRect(-6 * sc, -5 * sc, 13 * sc, 4 * sc);
      } else {
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 3 * sc;
        ctx.beginPath(); ctx.arc(0, -10 * sc, 16 * sc, -1.2, 1.2); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(Math.cos(-1.2) * 16 * sc, -10 * sc + Math.sin(-1.2) * 16 * sc); ctx.lineTo(Math.cos(1.2) * 16 * sc, -10 * sc + Math.sin(1.2) * 16 * sc); ctx.stroke();
      }
      ctx.restore();
      // level badge
      Fx.gloss(ctx, x - 15, foot - 2, 30, 20, side === 'me' ? '#2563eb' : '#dc2626', { r: 10, rim: 1.5 });
      D.text(ctx, String(lvl), x, foot + 9, 15, '#fff', 'center', null);
      if (live) {
        const k = Math.max(0, live.hp / live.max);
        D.rr(ctx, x - 21, foot - 92 * sc - 11, 42, 8, 4); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill();
        D.rr(ctx, x - 20, foot - 92 * sc - 10, Math.max(4, 40 * k), 6, 3); ctx.fillStyle = side === 'me' ? '#4ade80' : '#f87171'; ctx.fill();
      }
    },

    down(x, y) {
      if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'merge'); return; }
      if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(MergeScene, this.levelNo); return; }
      if (this.phase !== 'build') return;
      if (D.hit(this.buySword, x, y)) { this.buy('sword'); return; }
      if (D.hit(this.buyBow, x, y)) { this.buy('bow'); return; }
      if (this.giants && D.hit(this.buyGiant, x, y)) { this.buy('giant'); return; }
      if (D.hit(this.fight, x, y)) {
        if (!this.myUnits().length) return;
        this.phase = 'battle';
        this.B = MergeSim.startBattle(this.myUnits(), this.L.foe);
        Sfx.power();
        Game.shake(4, 0.2);
        return;
      }
      const cell = this.cellAt(x, y);
      if (cell && this.grid[cell[1]][cell[0]]) {
        this.drag = { c: cell[0], r: cell[1], u: this.grid[cell[1]][cell[0]], x, y };
      }
    },
    move(x, y) {
      if (this.drag) { this.drag.x = x; this.drag.y = y; }
    },
    up(x, y) {
      const d = this.drag;
      if (!d) return;
      this.drag = null;
      const cell = this.cellAt(x, y);
      if (!cell || (cell[0] === d.c && cell[1] === d.r)) return;
      const [c, r] = cell;
      const target = this.grid[r][c];
      if (!target) {
        this.grid[r][c] = d.u;
        this.grid[d.r][d.c] = null;
        Sfx.click();
      } else if (target.type === d.u.type && target.lvl === d.u.lvl) {
        target.lvl++;
        target.pop = 0.35;
        this.grid[d.r][d.c] = null;
        const [px, py] = MergeSim.cellPos('me', c, r);
        D.burst(this.fx, px, py - 10, '#ffd23f', 16, 260, 5);
        Fx.stars(this.fx, px, py - 10, 6);
        Fx.ring(this.fx, px, py - 10, '#fff', 50);
        D.floater(this.floats, px, py - 60, 'LV ' + target.lvl + '!', '#ffd23f', 28);
        Game.shake(3, 0.12);
        Sfx.power();
      } else {
        this.grid[r][c] = d.u;
        this.grid[d.r][d.c] = target;
        Sfx.click();
      }
    },
    key(k) {
      if (k === 'r' || k === 'R') Game.go(MergeScene, this.levelNo);
      if (k === 'Escape') Game.go(ModeHub, 'merge');
    },
  };
})();
