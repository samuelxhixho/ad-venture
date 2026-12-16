// BOLT BOARD scene: unscrew free bolts into the tray. Three of a color vanish. Don't overflow the tray.
'use strict';

const BoltClassic = (() => {
  const COLORS = ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#a855f7', '#f97316'];
  const DARK = ['#991b1b', '#1d4ed8', '#a16207', '#15803d', '#6b21a8', '#c2410c'];
  const PLATE = ['#94a3b8', '#a8a29e', '#7dd3fc', '#fda4af', '#86efac', '#fcd34d'];
  const SYM = '●▲■◆★♥';
  const TRAY_Y = 718, SLOT = 70;

  return {
    bars: ['#5877d8', '#1f2766'],
    enter(level) {
      this.levelNo = level || 1;
      this.L = BoltGen.generate(BoltGen.boltIndex(this.levelNo));
      this.bolts = this.L.bolts.map(b => Object.assign({}, b, { removed: false, anim: null, spin: 0 }));
      this.plates = this.L.plates.map(p => Object.assign({}, p, { fall: null, shake: 0, left: p.n }));
      this.tray = [];           // {color, id, arrived, x, y, t, from}
      this.cap = BoltGen.CAP;
      this.history = [];
      this.undos = 0;
      this.extraUsed = false;
      this.t = 0;
      this.fx = [];
      this.floats = [];
      this.result = null;
      this.endT = 0;
      this.shown = false;
      this.taps = 0;
      this.banner = null;
      this.combo = 0;
      Hud.makeBarButtons(this);
      this.undoBtn = { x: 40, y: 840, w: 140, h: 70, label: 'UNDO', size: 26, color: '#6366f1', dark: '#4338ca' };
      this.slotBtn = { x: W - 230, y: 840, w: 190, h: 70, label: '+SLOT 60', size: 24, color: '#f59e0b', dark: '#b45309' };
    },

    slotX(i) {
      const n = this.cap, gap = 8, w = SLOT;
      const total = n * w + (n - 1) * gap;
      return (W - total) / 2 + i * (w + gap) + w / 2;
    },
    isFree(b) {
      return b.blockers.every(q => this.plates[q].left === 0);
    },
    hint() {
      if (this.result || this.tray.some(e => !e.arrived)) return null;
      // bolts already cleared or sitting in the tray both count as removed for the solver
      const gone = this.bolts.filter(b => b.removed).map(b => b.id);
      const counts = new Array(this.L.colors + 1).fill(0);
      for (const e of this.tray) counts[e.color]++;
      const path = BoltGen.solve(this.L, gone, counts, 60000);
      return path && path.length ? { bolt: path[0] } : null;
    },
    inTray(id) { return this.tray.some(e => e.id === id); },

    update(dt, paused) {
      this.t += dt;
      D.updFx(this.fx, dt);
      D.updFloat(this.floats, dt);
      this.banner = Fx.updBanner(this.banner, dt);
      if (paused) return;
      for (const b of this.bolts) {
        if (b.anim) {
          b.anim.t += dt;
          if (b.anim.t >= 0.5) { b.anim = null; this.arrive(b); }
        }
      }
      for (const p of this.plates) {
        if (p.shake > 0) p.shake -= dt;
        if (p.fall) { p.fall.t += dt; p.fall.vy += 1800 * dt; p.fall.y += p.fall.vy * dt; p.fall.a += p.fall.va * dt; }
      }
      // tray slots glide to their place
      this.tray.forEach((e, i) => {
        const tx = this.slotX(Math.min(i, this.cap - 1));
        e.x = e.x === undefined ? tx : e.x + (tx - e.x) * Math.min(1, dt * 14);
      });
      if (this.result) {
        this.endT += dt;
        if (this.endT > (this.result === 'win' ? 0.9 : 1.1) && !this.shown) this.finish();
      }
    },

    // a bolt reached the tray
    arrive(b) {
      const e = this.tray.find(x => x.id === b.id);
      if (!e) return;
      e.arrived = true;
      Sfx.tone(700 + e.color * 60, 0.07, 'triangle', 0.09);
      const same = this.tray.filter(x => x.color === e.color && x.arrived);
      if (same.length >= 3) {
        const ids = same.slice(0, 3).map(x => x.id);
        const px = same[1].x, py = TRAY_Y + SLOT / 2;
        this.tray = this.tray.filter(x => !ids.includes(x.id));
        for (const id of ids) this.bolts[id].cleared = true;
        Sfx.power();
        buzz(30);
        D.burst(this.fx, px, py, COLORS[e.color], 22, 320, 5);
        Fx.ring(this.fx, px, py, COLORS[e.color], 70);
        Fx.stars(this.fx, px, py, 6);
        Fx.ding(this.combo++);
        D.floater(this.floats, px, py - 50, '+3', '#7cf0a0', 30);
      }
      this.checkEnd();
    },

    checkEnd() {
      if (this.result) return;
      const pending = this.bolts.some(b => b.anim);
      if (this.bolts.every(b => b.removed) && !pending && this.tray.length === 0) {
        this.result = 'win';
        Sfx.win();
        this.banner = Fx.banner('ALL UNBOLTED!', '#ffd23f', 400, 1.4);
        Fx.confetti(this.fx, W / 2, 600, 60, 600);
        Game.shake(6, 0.3);
      } else if (!pending && this.tray.length >= this.cap && this.tray.every(e => e.arrived)) {
        this.result = 'lose';
        Sfx.hurt();
        Game.shake(8, 0.3);
        this.banner = Fx.banner('TRAY FULL!', '#ff4d6d', 400, 1.3);
      }
    },

    finish() {
      this.shown = true;
      const win = this.result === 'win';
      const stars = win ? (this.undos === 0 && !this.extraUsed ? 3 : this.undos <= 2 ? 2 : 1) : 0;
      const reward = Math.floor((30 + this.levelNo * 7) * (1 + stars * 0.4) * Save.incomeMult());
      if (win) {
        Save.data.stars = Save.data.stars || {};
        Save.data.stars['bolt' + this.levelNo] = Math.max(Save.data.stars['bolt' + this.levelNo] || 0, stars);
      }
      Game.show(Result, {
        win, mode: 'bolt', level: this.levelNo, reward, scene: BoltScene, stars,
        reason: 'The tray overflowed! Match colors sooner.',
        stats: win ? [['Bolts', String(this.bolts.length)], ['Undos', String(this.undos)]] : null,
      });
    },

    // ---------- drawing ----------
    draw(ctx) {
      D.bg(ctx, '#5877d8', '#1f2766');
      // pegboard: a grid of little holes with a soft highlight
      for (let y = 140; y < 700; y += 40) for (let x = 20; x < W; x += 40) {
        ctx.fillStyle = 'rgba(10,14,60,0.35)'; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.arc(x - 1, y + 1.5, 3, 0, 3.14); ctx.fill();
      }
      for (const p of this.plates) {
        if (p.fall && p.fall.y > 800) continue;
        this.drawPlate(ctx, p);
        if (p.fall) continue;
        for (const b of this.bolts) {
          if (b.plate !== p.layer || b.removed || b.anim) continue;
          const free = this.isFree(b);
          if (free && !this.result) { ctx.fillStyle = `rgba(255,255,255,${0.1 + Math.sin(this.t * 4 + b.id) * 0.05})`; ctx.beginPath(); ctx.arc(b.x, b.y, 24, 0, 7); ctx.fill(); }
          this.drawBoltAt(ctx, b.x, b.y, b.color, 1, b.spin, !free);
        }
      }
      // hint
      if (this.hintT > 0 && this.hintData && !this.result) {
        const b = this.bolts[this.hintData.bolt];
        if (!b.removed) Hud.hintRing(ctx, b.x, b.y, 28);
      }
      this.drawTray(ctx);
      for (const b of this.bolts) if (b.anim) this.drawFlying(ctx, b);
      D.drawFx(ctx, this.fx);
      D.drawFloat(ctx, this.floats);
      Hud.bar(ctx, this, 'Level ' + this.levelNo);
      const left = this.bolts.filter(b => !b.removed).length;
      Fx.infoPill(ctx, `${left} bolts left`, W - 110, 114, 20, { minW: 170 });
      Fx.drawBanner(ctx, this.banner);
      if (this.levelNo <= 2 && this.taps === 0) {
        Fx.infoPill(ctx, 'Tap a bolt. Match 3 colors!', W / 2, 168, 20, { minW: 360 });
        const fb = this.bolts.find(b => !b.removed && this.isFree(b));
        if (fb) Fx.finger(ctx, fb.x, fb.y);
      } else if (this.levelNo <= 2 && this.tray.length >= this.cap - 1 && !this.result) Fx.infoPill(ctx, 'Tray almost full!', W / 2, 168, 20, { minW: 280, tint: 'rgba(255,90,100,0.85)', bottom: 'rgba(160,20,50,0.9)' });
      this.undoBtn.disabled = !this.history.length || !!this.result || this.bolts.some(b => b.anim);
      this.slotBtn.disabled = this.extraUsed || Save.data.coins < 60 || !!this.result;
      this.slotBtn.label = this.extraUsed ? 'USED' : '+SLOT 60';
      D.button(ctx, this.undoBtn, this.t);
      D.button(ctx, this.slotBtn, this.t);
    },

    drawPlate(ctx, p) {
      let ox = 0, oy = 0, a = p.a;
      if (p.shake > 0) ox = Math.sin(p.shake * 70) * 5;
      if (p.fall) { oy = p.fall.y; a += p.fall.a; ox += p.fall.x; }
      if (p.left === 0 && !p.fall) {
        // last bolt just left: start falling
        p.fall = { t: 0, y: 0, x: 0, vy: -200, a: 0, va: (Math.random() - 0.5) * 1.2 };
        Sfx.thud();
        D.burst(this.fx, p.x, p.y, '#cbd5e1', 10, 200, 4);
      }
      ctx.save();
      ctx.translate(p.x + ox, p.y + oy);
      ctx.rotate(a);
      D.rr(ctx, -p.w / 2 + 4, -p.h / 2 + 6, p.w, p.h, 16);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fill();
      D.rr(ctx, -p.w / 2, -p.h / 2, p.w, p.h, 16);
      const g = ctx.createLinearGradient(0, -p.h / 2, 0, p.h / 2);
      g.addColorStop(0, PLATE[p.hue]);
      g.addColorStop(1, '#475569');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(15,23,42,0.6)';
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      D.rr(ctx, -p.w / 2 + 8, -p.h / 2 + 5, p.w - 16, 8, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      D.rr(ctx, -p.w / 2 + 6, p.h / 2 - 14, p.w - 12, 8, 4);
      ctx.fill();
      ctx.restore();
      // holes of unscrewed bolts + bolts still in this plate
      ctx.save();
      ctx.translate(ox, oy);
      for (const b of this.bolts) {
        if (b.plate !== p.layer) continue;
        if (b.removed && !p.fall) {
          ctx.fillStyle = 'rgba(15,23,42,0.75)';
          ctx.beginPath(); ctx.arc(b.x, b.y, 11, 0, 7); ctx.fill();
        }
      }
      ctx.restore();
    },

    drawTray(ctx) {
      const n = this.cap, gap = 8;
      const total = n * SLOT + (n - 1) * gap;
      const danger = this.tray.length >= n - 1 && !this.result;
      const shake = danger ? Math.sin(this.t * 30) * 1.5 : 0;
      ctx.save();
      ctx.translate(shake, 0);
      D.rr(ctx, (W - total) / 2 - 14, TRAY_Y - 8, total + 28, SLOT + 24, 20);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fill();
      D.rr(ctx, (W - total) / 2 - 14, TRAY_Y - 12, total + 28, SLOT + 24, 20);
      const tg = ctx.createLinearGradient(0, TRAY_Y - 12, 0, TRAY_Y + SLOT + 12);
      tg.addColorStop(0, '#94a3b8'); tg.addColorStop(1, '#475569');
      ctx.fillStyle = tg;
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = danger ? (Math.sin(this.t * 10) > 0 ? '#ff4d6d' : '#fb7185') : '#cbd5e1';
      ctx.stroke();
      for (let i = 0; i < n; i++) {
        D.rr(ctx, this.slotX(i) - SLOT / 2, TRAY_Y, SLOT, SLOT, 14);
        ctx.fillStyle = '#1e293b';
        ctx.fill();
        D.rr(ctx, this.slotX(i) - SLOT / 2 + 3, TRAY_Y + 3, SLOT - 6, SLOT * 0.3, 10);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fill();
      }
      for (const e of this.tray) {
        if (!e.arrived) continue;
        this.drawBoltAt(ctx, e.x, TRAY_Y + SLOT / 2, e.color, 1.1, 0, false);
      }
      ctx.restore();
    },

    drawFlying(ctx, b) {
      const e = this.tray.find(x => x.id === b.id);
      const k = b.anim.t / 0.5;
      if (k < 0.4) {
        const q = k / 0.4;
        this.drawBoltAt(ctx, b.x, b.y - q * 18, b.color, 1 + q * 0.35, q * 6, false);
      } else {
        const q = U.easeInOut((k - 0.4) / 0.6);
        const idx = this.tray.indexOf(e);
        const tx = this.slotX(Math.min(idx < 0 ? 0 : idx, this.cap - 1)), ty = TRAY_Y + SLOT / 2;
        const x = U.lerp(b.x, tx, q), y = U.lerp(b.y - 18, ty, q) - Math.sin(q * Math.PI) * 50;
        if (e) e.x = e.x === undefined ? tx : e.x;
        this.drawBoltAt(ctx, x, y, b.color, 1.35 - 0.25 * q, 6 + q * 8, false);
      }
    },

    drawBoltAt(ctx, x, y, color, s, spin, dim) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.arc(2, 3, 17, 0, 7); ctx.fill();
      ctx.fillStyle = DARK[color];
      ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill();
      const bg = ctx.createRadialGradient(-5, -7, 2, 0, 0, 16);
      bg.addColorStop(0, Fx.shade(COLORS[color], 0.5)); bg.addColorStop(0.55, COLORS[color]); bg.addColorStop(1, Fx.shade(COLORS[color], -0.2));
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(0, -1, 14.5, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(-5, -7, 6, 3.5, -0.5, 0, 7); ctx.fill();
      if (Save.data.symbols) {
        D.text(ctx, SYM[color], 0, 1, 17, 'rgba(255,255,255,0.95)', 'center', 'rgba(0,0,0,0.4)');
      } else {
        ctx.rotate(spin);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 3.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.moveTo(0, -8); ctx.lineTo(0, 8); ctx.stroke();
      }
      if (dim) {
        ctx.fillStyle = 'rgba(15,23,42,0.5)';
        ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill();
      }
      ctx.restore();
    },

    // ---------- input ----------
    boltAt(x, y) {
      let best = null, bd = 30;
      for (const b of this.bolts) {
        if (b.removed) continue;
        const d = Math.hypot(b.x - x, b.y - y);
        if (d < bd) { bd = d; best = b; }
      }
      return best;
    },

    take(b) {
      // save for undo
      this.history.push({
        removed: this.bolts.map(x => x.removed),
        cleared: this.bolts.map(x => !!x.cleared),
        tray: this.tray.map(e => ({ id: e.id, color: e.color })),
        left: this.plates.map(p => p.left),
      });
      this.taps++;
      b.removed = true;
      this.plates[b.plate].left--;
      b.anim = { t: 0 };
      // sit next to bolts of the same color
      let at = this.tray.length;
      for (let i = this.tray.length - 1; i >= 0; i--) if (this.tray[i].color === b.color) { at = i + 1; break; }
      this.tray.splice(at, 0, { id: b.id, color: b.color, arrived: false, x: undefined });
      Sfx.tone(520, 0.12, 'sawtooth', 0.06, 380);
      buzz(15);
    },

    undo() {
      const h = this.history.pop();
      if (!h) return;
      this.undos++;
      this.bolts.forEach((b, i) => { b.removed = h.removed[i]; b.cleared = h.cleared[i]; b.anim = null; });
      this.plates.forEach((p, i) => { p.left = h.left[i]; if (p.left > 0) p.fall = null; });
      this.tray = h.tray.map(e => ({ id: e.id, color: e.color, arrived: true, x: undefined }));
      Sfx.tone(440, 0.1, 'triangle', 0.08, -150);
    },

    down(x, y) {
      if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'bolt'); return; }
      if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(BoltScene, this.levelNo); return; }
      if (Hud.tryHint(this, x, y)) return;
      if (this.result) return;
      if (D.hit(this.undoBtn, x, y) && !this.undoBtn.disabled) { this.undo(); return; }
      if (D.hit(this.slotBtn, x, y) && !this.slotBtn.disabled) {
        Save.data.coins -= 60; Save.save();
        this.cap++; this.extraUsed = true;
        Sfx.power();
        D.floater(this.floats, W / 2, TRAY_Y - 30, '+1 SLOT', '#ffd23f', 28);
        return;
      }
      const b = this.boltAt(x, y);
      if (!b) return;
      if (!this.isFree(b)) {
        Sfx.tone(150, 0.12, 'square', 0.08);
        buzz(20);
        for (const q of b.blockers) if (this.plates[q].left > 0) this.plates[q].shake = 0.3;
        D.floater(this.floats, b.x, b.y - 28, 'BLOCKED', '#fca5a5', 18);
        return;
      }
      // no room and this bolt would not finish a triple: wait for the tray to settle
      const same = this.tray.filter(e => e.color === b.color).length;
      if (this.tray.length >= this.cap && same < 2) return;
      this.take(b);
    },
    key(k) {
      if (k === 'r' || k === 'R') Game.go(BoltScene, this.levelNo);
      if (k === 'z' || k === 'Z') { if (!this.undoBtn.disabled) this.undo(); }
      if (k === 'Escape') Game.go(ModeHub, 'bolt');
    },
  };
})();
