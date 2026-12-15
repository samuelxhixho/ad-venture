// MERGE ARMY scene: buy, drag equal units together to merge, then FIGHT.
'use strict';

const MergeScene = (() => {
  const { COLS, ROWS } = MergeSim;
  const CW = 96, CH = 84;

  return {
    bars: ['#65a30d', '#3f6212'],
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
      for (const row of this.grid) for (const u of row) if (u && u.pop > 0) u.pop -= dt;
      if (paused) return;
      if (this.phase === 'battle') {
        this.acc += Math.min(dt, 0.05);
        while (this.acc >= 1 / 60 && !this.B.result) {
          this.acc -= 1 / 60;
          MergeSim.stepBattle(this.B, 1 / 60);
        }
        for (const e of this.B.events) {
          if (e.type === 'hit') { Sfx.limited('hit', 50, () => Sfx.tone(200 + Math.random() * 200, 0.04, 'square', 0.04)); D.burst(this.fx, e.x, e.y - 20, '#fff', 2, 100, 3); }
          else if (e.type === 'die') { Sfx.pop(); D.burst(this.fx, e.x, e.y - 20, e.side === 'me' ? Save.skin().body : '#4ade80', 14, 240, 5); }
        }
        this.B.events = [];
        if (this.B.result) {
          this.phase = 'done';
          if (this.B.result === 'win') { Sfx.win(); D.floater(this.floats, W / 2, 450, 'VICTORY!', '#ffd23f', 54); }
          else { Sfx.hurt(); D.floater(this.floats, W / 2, 450, 'DEFEAT', '#ff2d55', 54); }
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
      // field
      D.bg(ctx, '#65a30d', '#3f6212');
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      for (let i = 0; i < 12; i++) ctx.fillRect(0, 140 + i * 60, W, 30);
      // river between armies
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 468, W, 40);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 8; i++) ctx.fillRect(((i * 80 + this.t * 30) % (W + 60)) - 60, 482, 30, 4);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(W / 2 - 50, 466, 100, 44);
      if (this.phase === 'build') {
        // grids
        for (const side of ['foe', 'me']) {
          for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
              const [cx, cy] = MergeSim.cellPos(side, c, r);
              D.rr(ctx, cx - CW / 2 + 4, cy - CH / 2 + 4, CW - 8, CH - 8, 12);
              ctx.fillStyle = side === 'me' ? 'rgba(59,130,246,0.25)' : 'rgba(239,68,68,0.2)';
              ctx.fill();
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
            const s = u.pop > 0 ? 1 + u.pop * 1.5 : 1;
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
      D.rr(ctx, 20, 90, W - 40, 40, 20);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fill();
      D.text(ctx, 'YOU ' + this.armyPower(mine), 40, 111, 20, '#93c5fd', 'left');
      D.text(ctx, 'ENEMY ' + this.armyPower(foe), W - 40, 111, 20, '#fca5a5', 'right');
      D.coin(ctx, W / 2 - 34, 110, 12);
      D.text(ctx, String(this.money), W / 2 - 16, 111, 22, '#ffd23f', 'left');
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
        if (this.levelNo <= 2 && this.myUnits().length < 3) D.text(ctx, 'Buy units. Drag two equal ones together!', W / 2, 820, 19, '#fff');
      }
    },

    drawUnit(ctx, side, type, lvl, x, y, s, live) {
      const sc = (0.5 + Math.min(lvl, 8) * 0.06) * s * (type === 'giant' ? 1.3 : 1);
      const foot = y + 26;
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
      D.rr(ctx, x - 15, foot - 2, 30, 20, 10);
      ctx.fillStyle = side === 'me' ? '#1d4ed8' : '#b91c1c';
      ctx.fill();
      D.text(ctx, String(lvl), x, foot + 9, 15, '#fff', 'center', null);
      if (live) {
        const k = Math.max(0, live.hp / live.max);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(x - 20, foot - 92 * sc - 10, 40, 6);
        ctx.fillStyle = side === 'me' ? '#4ade80' : '#f87171';
        ctx.fillRect(x - 20, foot - 92 * sc - 10, 40 * k, 6);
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
        D.floater(this.floats, px, py - 60, 'LV ' + target.lvl + '!', '#ffd23f', 28);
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
