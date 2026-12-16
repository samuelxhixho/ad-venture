// Screw-plate levels inside BOLT BOARD (see bolt-mix.js). Scene body: unscrew plates in the right order. Tap a free screw; a plate falls when its last screw is out.
// Screws taken out of a plate that still has others wait in the spare tray (tap one, then tap a free empty hole
// of its plate to put it back).
'use strict';

const ScrewKind = (() => {
  const G = ScrewGen;
  const PAL = ['#f87171', '#fb923c', '#fbbf24', '#4ade80', '#38bdf8', '#a78bfa', '#f472b6', '#2dd4bf'];
  const TRAY_Y = 780, SLOT = 78;

  function partsPath(ctx, p) {
    ctx.beginPath();
    for (const q of p.parts) {
      if (q.t === 'r') { ctx.moveTo(q.x + 12, q.y); ctx.arcTo(q.x + q.w, q.y, q.x + q.w, q.y + q.h, 12); ctx.arcTo(q.x + q.w, q.y + q.h, q.x, q.y + q.h, 12); ctx.arcTo(q.x, q.y + q.h, q.x, q.y, 12); ctx.arcTo(q.x, q.y, q.x + q.w, q.y, 12); ctx.closePath(); }
      else if (q.t === 'c') { ctx.moveTo(q.x + q.r, q.y); ctx.arc(q.x, q.y, q.r, 0, Math.PI * 2); }
      else { q.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
    }
  }

  return {
    bars: ['#34d399', '#064e3b'],

    enter(level) {
      this.levelNo = level || 1;
      this.L = G.generate(BoltGen.screwIndex(this.levelNo))
      this.sNo = BoltGen.screwIndex(this.levelNo);
      { // centre the screws on the board (a pure translation: the cover relations do not change)
        const L = this.L, B = G.BOARD;
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (const h of L.holes) { x0 = Math.min(x0, h.x); x1 = Math.max(x1, h.x); y0 = Math.min(y0, h.y); y1 = Math.max(y1, h.y); }
        const dx = (B.x0 + B.x1) / 2 - (x0 + x1) / 2, dy = (B.y0 + B.y1) / 2 - (y0 + y1) / 2;
        for (const q of L.plates) { q.x += dx; q.y += dy; }
        for (const h of L.holes) { h.x += dx; h.y += dy; }
      }
      this.st = G.newState(this.L);
      this.history = [];
      this.t = 0;
      this.fx = [];
      this.floats = [];
      this.fly = [];
      this.falling = [];
      this.sel = -1;
      this.moves = 0;
      this.undos = 0;
      this.puts = 0;
      this.banner = null;
      this.trayShake = 0;
      this.wob = {};
      this.result = null;
      this.endT = 0;
      this.shown = false;
      this.tutHint = null;
      Hud.makeBarButtons(this);
      this.undoBtn = { x: 40, y: 868, w: 150, h: 64, label: 'UNDO', size: 26, color: '#6366f1', dark: '#4338ca' };
      this.restartBtn = { x: W - 190, y: 868, w: 150, h: 64, label: 'RESET', size: 26, color: '#f59e0b', dark: '#b45309' };
    },

    parkedList() {
      const out = [];
      for (const p of this.L.plates) {
        if (this.st.gone[p.id]) continue;
        for (const h of p.holes) if (!this.st.filled[h]) out.push({ plate: p.id, hole: h });
      }
      return out;
    },
    slotPos(i) {
      const n = this.L.spares, total = n * SLOT + (n - 1) * 14;
      return { x: (W - total) / 2 + i * (SLOT + 14) + SLOT / 2, y: TRAY_Y + SLOT / 2 };
    },

    hint() {
      if (this.result) return null;
      let s = G.solve(this.L, this.st, { allowPut: false, cap: 40000 });
      if (!s || !s.moves) s = G.solve(this.L, this.st, { allowPut: true, cap: 40000 });
      if (!s || !s.moves || !s.moves.length) return null;
      return { hole: s.moves[0].hole, type: s.moves[0].type };
    },

    update(dt, paused) {
      this.t += dt;
      D.updFx(this.fx, dt);
      D.updFloat(this.floats, dt);
      this.banner = Fx.updBanner(this.banner, dt);
      if (this.trayShake > 0) this.trayShake -= dt;
      for (const k in this.wob) if ((this.wob[k] -= dt) <= 0) delete this.wob[k];
      this.fly = this.fly.filter(f => (f.t += dt) < f.dur);
      for (const f of this.falling) { f.t += dt; f.vy += 2200 * dt; f.y += f.vy * dt; f.x += f.vx * dt; f.a += f.va * dt; }
      this.falling = this.falling.filter(f => f.y < 1300 && f.t < 1.3);
      if (paused) return;
      if (this.result) {
        this.endT += dt;
        if (this.endT > (this.result === 'win' ? 1.2 : 1) && !this.shown) this.finish();
      }
    },

    snapshot() { this.history.push({ st: G.cloneState(this.st), moves: this.moves }); if (this.history.length > 80) this.history.shift(); },

    removeHole(h) {
      const hole = this.L.holes[h], plate = this.L.plates[hole.plate];
      const col = PAL[plate.id % PAL.length];
      this.snapshot();
      const wasLast = G.filledCount(this.L, this.st, plate.id) === 1;
      const fell = G.remove(this.L, this.st, h);
      this.moves++;
      this.tutHint = null;
      // flying screw: to the tray if parked, else it just pops off with the plate
      const parkedAt = this.parkedList().findIndex(q => q.hole === h);
      const to = wasLast || parkedAt < 0 ? { x: hole.x, y: hole.y - 60 } : this.slotPos(parkedAt);
      this.fly.push({ x: hole.x, y: hole.y, tx: to.x, ty: to.y, t: 0, dur: wasLast ? 0.45 : 0.5, last: wasLast });
      Sfx.tone(520, 0.1, 'sawtooth', 0.06, 380);
      buzz(12);
      Fx.sparkles(this.fx, hole.x, hole.y, 4, '#fff', 20);
      if (fell) {
        const c = Math.cos(plate.a), s = Math.sin(plate.a);
        this.falling.push({ p: plate, x: 0, y: 0, vy: -260, vx: (Math.random() - 0.5) * 120, a: 0, va: (Math.random() - 0.5) * 2.4, t: 0 });
        Sfx.thud(); Sfx.tone(300 + plate.id * 25, 0.15, 'triangle', 0.1, 200);
        D.burst(this.fx, plate.x, plate.y, col, 14, 280, 5);
        Fx.ring(this.fx, plate.x, plate.y, col, 70);
        Game.shake(5, 0.2);
        D.floater(this.floats, plate.x, plate.y - 30, 'CLEAR!', '#fff', 26);
        void c; void s;
        if (G.solved(this.st)) {
          this.result = 'win';
          this.banner = Fx.banner('BOARD CLEARED!', '#ffd23f', 330, 1.4);
          Fx.confetti(this.fx, W / 2, 520, 60, 600);
          Fx.stars(this.fx, W / 2, 450, 10);
          Game.shake(7, 0.3);
        }
      }
      this.checkStuck();
    },

    putHole(h) {
      this.snapshot();
      G.put(this.L, this.st, h);
      this.puts++;
      this.moves++;
      this.tutHint = null;
      const hole = this.L.holes[h];
      Sfx.tone(380, 0.1, 'triangle', 0.08, 120);
      Fx.ring(this.fx, hole.x, hole.y, '#fff', 26);
      this.checkStuck();
    },

    checkStuck() {
      if (this.result || G.solved(this.st)) return;
      const s = G.solve(this.L, this.st, { allowPut: true, cap: 8000 });
      if (s === null) {
        this.result = 'lose';
        this.banner = Fx.banner('JAMMED!', '#ff4d6d', 330, 1.3);
        Game.shake(8, 0.3);
      }
    },

    finish() {
      this.shown = true;
      const win = this.result === 'win';
      const extra = this.undos + this.puts;
      const stars = win ? (extra === 0 ? 3 : extra <= 3 ? 2 : 1) : 0;
      const reward = Math.floor((30 + this.levelNo * 7) * (1 + stars * 0.4) * Save.incomeMult());
      if (win) {
        Save.data.stars = Save.data.stars || {};
        Save.data.stars['bolt' + this.levelNo] = Math.max(Save.data.stars['bolt' + this.levelNo] || 0, stars);
      }
      Game.show(Result, {
        win, mode: 'bolt', level: this.levelNo, reward, scene: BoltScene, stars,
        reason: 'Jammed! Park screws wisely and finish plates one by one.',
        stats: win ? [['Plates', String(this.L.plates.length)], ['Moves', String(this.moves)]] : null,
      });
    },

    // ---------- drawing ----------
    draw(ctx) {
      const L = this.L, st = this.st;
      D.bg(ctx, '#34d399', '#064e3b');
      Fx.stripes(ctx, 'rgba(255,255,255,0.05)', 90, this.t);
      // wooden board
      D.rr(ctx, 26, 160, W - 52, 570, 26); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
      D.rr(ctx, 26, 152, W - 52, 570, 26);
      const bg = ctx.createLinearGradient(0, 152, 0, 722);
      bg.addColorStop(0, '#e2b06a'); bg.addColorStop(1, '#b0762f');
      ctx.fillStyle = bg; ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = '#7c4a17'; ctx.stroke();
      ctx.strokeStyle = 'rgba(120,70,20,0.18)'; ctx.lineWidth = 2;
      for (let y = 180; y < 700; y += 26) { ctx.beginPath(); ctx.moveTo(40, y); ctx.bezierCurveTo(180, y - 8, 330, y + 8, W - 40, y - 2); ctx.stroke(); }
      // every screw hole in the board
      for (const h of L.holes) this.drawHole(ctx, h.x, h.y);
      // plates, bottom to top
      for (const p of L.plates) if (!st.gone[p.id]) this.drawPlate(ctx, p, 0, 0, 0, 1);
      // hint
      const picked = this.sel >= 0 ? this.parkedList()[this.sel] : null;
      // screws still in plates (only the ones not hidden under another plate are shown fully)
      for (const h of L.holes) {
        if (!st.filled[h.id] || st.gone[h.plate]) continue;
        const f = G.free(L, st, h.id);
        if (f) {
          const w = this.wob[h.plate] > 0 ? 1 : 0;
          this.drawScrew(ctx, h.x, h.y, 1, h.id, 1);
          if (this.sNo <= 2 && this.moves === 0) { /* tutorial handled below */ }
          void w;
        } else {
          // locked: a dim ghost on top of the covering plates
          ctx.globalAlpha = 0.45;
          ctx.setLineDash([4, 4]); ctx.lineWidth = 3; ctx.strokeStyle = '#1f2937';
          ctx.beginPath(); ctx.arc(h.x, h.y, 14, 0, 7); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(15,23,42,0.35)'; ctx.beginPath(); ctx.arc(h.x, h.y, 11, 0, 7); ctx.fill();
          D.text(ctx, '🔒', h.x, h.y + 1, 14, '#fff', 'center', null);
          ctx.globalAlpha = 1;
        }
      }
      // empty holes the selected parked screw can go back into
      if (picked) {
        for (const h of L.plates[picked.plate].holes) {
          if (G.canPut(L, st, h)) Hud.hintRing(ctx, L.holes[h].x, L.holes[h].y, 20);
        }
      }
      if (this.hintT > 0 && this.hintData && !this.result) {
        const h = L.holes[this.hintData.hole];
        Hud.hintRing(ctx, h.x, h.y, 24);
        D.text(ctx, this.hintData.type === 'put' ? 'PUT' : 'TAP', h.x, h.y - 36, 20, '#fde047');
      }
      // falling plates
      for (const f of this.falling) this.drawPlate(ctx, f.p, f.x, f.y, f.a, Math.max(0, 1 - f.t / 1.2));
      // flying screws
      for (const f of this.fly) {
        const k = U.easeInOut(Math.min(1, f.t / f.dur));
        const x = U.lerp(f.x, f.tx, k), y = U.lerp(f.y, f.ty, k) - Math.sin(k * Math.PI) * 50;
        ctx.globalAlpha = f.last ? 1 - k : 1;
        this.drawScrew(ctx, x, y, 1.2 - k * 0.3, f.t * 18, 1);
        ctx.globalAlpha = 1;
      }
      D.drawFx(ctx, this.fx);
      D.drawFloat(ctx, this.floats);
      this.drawTray(ctx);
      Hud.bar(ctx, this, 'Level ' + this.levelNo);
      const alive = L.plates.filter(p => !st.gone[p.id]).length;
      Fx.infoPill(ctx, `Plates ${alive} / ${L.plates.length}`, W / 2, 112, 20, { minW: W - 40 });
      this.undoBtn.disabled = !this.history.length || !!this.result;
      D.button(ctx, this.undoBtn, this.t);
      D.button(ctx, this.restartBtn, this.t);
      Fx.drawBanner(ctx, this.banner);
      if (this.sNo <= 2 && this.moves < 5 && !this.result) {
        const parkedN = G.parked(L, st);
        Fx.infoPill(ctx, parkedN > 0 ? 'Park screws below. The last screw drops the plate!' : 'Tap a free screw to unscrew it', W / 2, 168, 18, { minW: 420 });
        if (this.tutHint === null) this.tutHint = this.hint() || false;
        if (this.tutHint) { const h = L.holes[this.tutHint.hole]; Fx.finger(ctx, h.x, h.y); }
      }
    },

    drawPlate(ctx, p, ox, oy, da, alpha) {
      const st = this.st, L = this.L;
      const col = PAL[p.id % PAL.length];
      // a plate hanging from a single screw swings gently on it
      const filled = p.holes.filter(h => st.filled[h]);
      let pivot = null, sw = 0;
      if (!st.gone[p.id] && filled.length === 1) { pivot = L.holes[filled[0]]; sw = Math.sin(this.t * 3 + p.id) * 0.05; }
      if (this.wob[p.id] > 0) sw += Math.sin(this.wob[p.id] * 40) * 0.03;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ox, oy);
      if (da) { ctx.translate(p.x, p.y); ctx.rotate(da); ctx.translate(-p.x, -p.y); }
      if (pivot) { ctx.translate(pivot.x, pivot.y); ctx.rotate(sw); ctx.translate(-pivot.x, -pivot.y); }
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      // soft shadow on whatever is below
      ctx.save(); ctx.translate(4, 7); partsPath(ctx, p); ctx.fillStyle = 'rgba(40,20,0,0.3)'; ctx.fill(); ctx.restore();
      partsPath(ctx, p);
      const ext = 90;
      const g = ctx.createLinearGradient(0, -ext, 0, ext);
      g.addColorStop(0, Fx.shade(col, 0.3)); g.addColorStop(0.55, col); g.addColorStop(1, Fx.shade(col, -0.28));
      ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = Fx.shade(col, -0.5); ctx.lineJoin = 'round'; ctx.stroke();
      // rim light and gloss
      ctx.save();
      partsPath(ctx, p); ctx.clip();
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.translate(-1.5, -2); partsPath(ctx, p); ctx.stroke();
      ctx.restore();
      ctx.save();
      partsPath(ctx, p); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.ellipse(-ext * 0.2, -ext * 0.75, ext * 1.1, ext * 0.45, -0.2, 0, 7); ctx.fill();
      ctx.restore();
      ctx.restore();
    },

    drawHole(ctx, x, y) {
      const g = ctx.createRadialGradient(x, y + 1, 1, x, y, 13);
      g.addColorStop(0, '#2b1707'); g.addColorStop(1, '#5a3510');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill();
    },

    drawScrew(ctx, x, y, s, spin, a) {
      ctx.save();
      ctx.globalAlpha *= a;
      ctx.translate(x, y); ctx.scale(s, s);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(2, 3, 15, 0, 7); ctx.fill();
      const g = ctx.createRadialGradient(-5, -6, 2, 0, 0, 16);
      g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#cbd5e1'); g.addColorStop(1, '#64748b');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fill();
      ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.stroke();
      ctx.rotate(spin * 0.4);
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
      ctx.restore();
    },

    drawTray(ctx) {
      const n = this.L.spares, total = n * SLOT + (n - 1) * 14;
      const sx = this.trayShake > 0 ? Math.sin(this.trayShake * 60) * 6 : 0;
      ctx.save(); ctx.translate(sx, 0);
      Fx.pill(ctx, (W - total) / 2 - 18, TRAY_Y - 12, total + 36, SLOT + 24, { tint: 'rgba(120,200,255,0.4)', bottom: 'rgba(10,40,90,0.7)' });
      const list = this.parkedList();
      for (let i = 0; i < n; i++) {
        const p = this.slotPos(i);
        const g = ctx.createRadialGradient(p.x, p.y + 2, 4, p.x, p.y, SLOT / 2);
        g.addColorStop(0, '#0b1220'); g.addColorStop(1, '#1e293b');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, SLOT / 2 - 8, 0, 7); ctx.fill();
        const q = list[i];
        if (q && !this.fly.some(f => !f.last && Math.hypot(f.tx - p.x, f.ty - p.y) < 2)) {
          const col = PAL[q.plate % PAL.length];
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p.x, p.y, SLOT / 2 - 4, 0, 7); ctx.globalAlpha = 0.28; ctx.fill(); ctx.globalAlpha = 1;
          const pulse = this.sel === i ? 1.15 + Math.sin(this.t * 8) * 0.06 : 1;
          this.drawScrew(ctx, p.x, p.y, 1.35 * pulse, 0, 1);
          ctx.lineWidth = 4; ctx.strokeStyle = this.sel === i ? '#fde047' : col;
          ctx.beginPath(); ctx.arc(p.x, p.y, SLOT / 2 - 6, 0, 7); ctx.stroke();
        }
      }
      ctx.restore();
      D.text(ctx, 'SPARE HOLES', W / 2, TRAY_Y - 26, 15, '#bbf7d0', 'center', null, 800);
    },

    // ---------- input ----------
    holeAt(x, y) {
      let best = -1, bd = 32;
      for (const h of this.L.holes) {
        if (this.st.gone[h.plate]) continue;
        const d = Math.hypot(h.x - x, h.y - y);
        if (d < bd) { bd = d; best = h.id; }
      }
      return best;
    },

    down(x, y) {
      if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'bolt'); return; }
      if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(BoltScene, this.levelNo); return; }
      if (Hud.tryHint(this, x, y)) return;
      if (this.result) return;
      if (D.hit(this.restartBtn, x, y)) { Sfx.click(); Game.go(BoltScene, this.levelNo); return; }
      if (D.hit(this.undoBtn, x, y) && !this.undoBtn.disabled) {
        const h = this.history.pop();
        this.st = h.st; this.moves = h.moves; this.undos++; this.sel = -1; this.fly = []; this.tutHint = null;
        Sfx.tone(440, 0.1, 'triangle', 0.08, -150);
        return;
      }
      // tray: pick up / drop a parked screw
      const list = this.parkedList();
      for (let i = 0; i < list.length; i++) {
        const p = this.slotPos(i);
        if (Math.hypot(p.x - x, p.y - y) < SLOT / 2 + 6) { this.sel = this.sel === i ? -1 : i; Sfx.click(); return; }
      }
      const h = this.holeAt(x, y);
      if (this.sel >= 0) {
        const q = list[this.sel];
        if (q && h >= 0 && !this.st.filled[h] && this.L.holes[h].plate === q.plate && G.canPut(this.L, this.st, h)) { this.sel = -1; this.putHole(h); return; }
        this.sel = -1;
      }
      if (h < 0 || !this.st.filled[h]) return;
      if (!G.free(this.L, this.st, h)) {
        Sfx.tone(150, 0.12, 'square', 0.08);
        buzz(20);
        for (const q of this.L.holes[h].cover) if (!this.st.gone[q]) this.wob[q] = 0.3;
        D.floater(this.floats, this.L.holes[h].x, this.L.holes[h].y - 28, 'LOCKED', '#fca5a5', 18);
        return;
      }
      if (!G.canRemove(this.L, this.st, h)) {
        this.trayShake = 0.3;
        Sfx.hurt();
        D.floater(this.floats, W / 2, TRAY_Y - 50, 'SPARE HOLES FULL', '#ff6b6b', 22);
        return;
      }
      this.removeHole(h);
    },

    key(k) {
      if (k === 'r' || k === 'R') Game.go(BoltScene, this.levelNo);
      if (k === 'z' || k === 'Z') this.down(this.undoBtn.x + 5, this.undoBtn.y + 5);
      if (k === 'Escape') Game.go(ModeHub, 'bolt');
    },

    // Side Games card icon: two plates, one hanging on a screw
    icon(ctx, t) {
      ctx.save(); ctx.rotate(-0.25);
      ctx.fillStyle = '#4ade80'; D.rr(ctx, -80, -26, 150, 44, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
      ctx.save(); ctx.translate(18, 8); ctx.rotate(0.35 + Math.sin(t * 2.5) * 0.06); ctx.translate(-18, -8);
      ctx.fillStyle = '#fb923c'; D.rr(ctx, -58, -2, 150, 44, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.restore();
      for (const [sx, sy, s] of [[-62, -4, 0], [50, -18, 1], [18, 8, 2]]) {
        ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.arc(sx, sy, 10, 0, 7); ctx.fill();
        ctx.strokeStyle = '#475569'; ctx.lineWidth = 2; ctx.stroke();
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(t * 2 + s);
        ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.moveTo(0, -6); ctx.lineTo(0, 6); ctx.stroke();
        ctx.restore();
      }
    },
  };
})();
