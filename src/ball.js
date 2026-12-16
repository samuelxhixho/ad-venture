// BALL SORT scene: pseudo-3D glossy balls in glass tubes. Tap a tube, then another, to move the top ball.
'use strict';

const BallScene = (() => {
  const COLORS = ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#a855f7', '#f97316', '#ec4899', '#22d3ee', '#a3e635'];
  const SYM = '●▲■◆★♥✚▼☾';
  const TW = 58, BR = 22, SLOT = 46, BASE = 14, TH = BASE + 4 * SLOT + 16;

  // shaded sphere with specular highlight (local coords, centre at 0,0)
  function sphere(ctx, r, color, mystery, sym) {
    const c = mystery ? '#475569' : color;
    const g = ctx.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.08, 0, 0, r);
    g.addColorStop(0, Fx.shade(c, 0.65)); g.addColorStop(0.35, c); g.addColorStop(1, Fx.shade(c, -0.55));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
    // bounce light from below
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath(); ctx.ellipse(r * 0.2, r * 0.62, r * 0.5, r * 0.2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(-r * 0.36, -r * 0.46, r * 0.26, r * 0.15, -0.7, 0, 7); ctx.fill();
    if (mystery) D.text(ctx, '?', 0, 2, r * 1.1, '#cbd5e1', 'center', null);
    else if (sym) D.text(ctx, sym, 0, 2, r * 0.9, 'rgba(255,255,255,0.9)', 'center', 'rgba(0,0,0,0.4)');
  }

  return {
    bars: ['#6d4aff', '#2a1a66'],
    icon(ctx, t) {
      for (let i = 0; i < 3; i++) {
        const x = -62 + i * 62;
        ctx.save(); ctx.translate(x, 52); ctx.scale(0.5, 0.5);
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 6;
        D.rr(ctx, -TW / 2, -TH, TW, TH, 22); ctx.stroke();
        const cols = [[0, 1, 0], [1, 1, 2], [2, 0, 2]][i];
        for (let k = 0; k < 3; k++) { ctx.save(); ctx.translate(0, -(BASE + k * SLOT + BR)); sphere(ctx, BR, COLORS[cols[k]], false); ctx.restore(); }
        ctx.restore();
      }
      ctx.save(); ctx.translate(-62 + 62 * (1 + Math.sin(t * 2)) * 0.5, -58 + Math.abs(Math.sin(t * 3)) * -8); ctx.scale(0.5, 0.5); sphere(ctx, BR, COLORS[3], false); ctx.restore();
    },

    enter(level) {
      this.levelNo = level || 1;
      this.L = BallGen.generate(this.levelNo);
      this.tubes = this.L.tubes.map(t => t.slice());
      this.hid = this.L.hidden.map(h => h.slice());
      this.cap = BallGen.CAP;
      this.sel = -1;
      this.anim = null;
      this.history = [];
      this.moves = 0;
      this.extraUsed = false;
      this.t = 0;
      this.fx = [];
      this.floats = [];
      this.banner = null;
      this.result = null;
      this.endT = 0;
      this.shown = false;
      this.shakeTube = -1; this.shakeT = 0;
      this.done = new Set();
      this.tutHint = null;
      this.reveal();
      this.layout();
      this.done = new Set(this.tubes.map((t, i) => (this.isDone(t) ? i : -1)).filter(i => i >= 0));
      Hud.makeBarButtons(this);
      this.undoBtn = { x: 40, y: 840, w: 140, h: 70, label: 'UNDO', size: 26, color: '#6366f1', dark: '#4338ca' };
      this.tubeBtn = { x: W - 230, y: 840, w: 190, h: 70, label: '+TUBE 60', size: 24, color: '#f59e0b', dark: '#b45309' };
    },

    isDone(t) { return t.length === this.cap && t.every(c => c === t[0]); },
    // the top ball of every tube is always shown
    reveal() { this.tubes.forEach((t, i) => { const h = this.hid[i]; if (t.length && h[t.length - 1]) { h[t.length - 1] = false; if (this.pos && this.pos[i]) Fx.sparkles(this.fx, this.pos[i].x, this.pos[i].y - this.sc * (BASE + t.length * SLOT), 4, '#fff', 30); } }); },

    layout() {
      const n = this.tubes.length;
      const rows = n <= 5 ? 1 : n <= 10 ? 2 : 3;
      this.sc = rows === 3 ? 0.74 : 1;
      const perRow = Math.ceil(n / rows);
      const gap = Math.min(30, (W - 40 - perRow * TW) / Math.max(1, perRow - 1));
      const rowH = rows === 1 ? 0 : rows === 2 ? 290 : 220;
      this.pos = [];
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / perRow);
        const inRow = row === rows - 1 ? n - perRow * (rows - 1) : perRow;
        const col = i - row * perRow;
        const total = inRow * TW + (inRow - 1) * gap;
        const x = (W - total) / 2 + col * (TW + gap) + TW / 2;
        const y = rows === 1 ? 560 : rows === 2 ? 440 + row * rowH : 360 + row * rowH;
        this.pos.push({ x, y });
      }
    },

    tubeAt(x, y) {
      for (let i = 0; i < this.pos.length; i++) {
        const p = this.pos[i];
        if (Math.abs(x - p.x) <= TW / 2 + 10 && y >= p.y - TH * this.sc - 50 && y <= p.y + 20) return i;
      }
      return -1;
    },

    slotPos(i, k) { const p = this.pos[i]; return [p.x, p.y - this.sc * (BASE + k * SLOT + BR)]; },
    rimPos(i) { const p = this.pos[i]; return [p.x, p.y - this.sc * TH - 34]; },

    hint() {
      if (this.result || this.anim) return null;
      const sol = BallGen.solve(this.tubes, 60000);
      if (!sol || !sol.length) return null;
      return { a: sol[0][0], b: sol[0][1] };
    },

    stars() {
      const par = this.L.par;
      let s = this.moves <= par * 1.15 + 1 ? 3 : this.moves <= par * 1.7 + 2 ? 2 : 1;
      if (this.extraUsed) s = Math.min(s, 2);
      return s;
    },

    update(dt, paused) {
      this.t += dt;
      D.updFx(this.fx, dt);
      D.updFloat(this.floats, dt);
      this.banner = Fx.updBanner(this.banner, dt);
      if (this.shakeT > 0) this.shakeT -= dt;
      if (paused) return;
      if (this.anim) {
        const a = this.anim;
        a.t += dt;
        if (a.t >= 0.55 && !a.landed) {
          a.landed = true;
          const [lx, ly] = this.slotPos(a.b, a.slot);
          Fx.sparkles(this.fx, lx, ly, 5, '#fff', 30);
          D.burst(this.fx, lx, ly + BR * this.sc, 'rgba(255,255,255,0.8)', 4, 90, 3);
          Sfx.tone(380 + a.slot * 90, 0.12, 'sine', 0.12, 120);
          if (this.isDone(this.tubes[a.b]) && !this.done.has(a.b)) {
            this.done.add(a.b);
            const p = this.pos[a.b];
            Fx.ring(this.fx, p.x, p.y - TH * this.sc / 2, COLORS[this.tubes[a.b][0]], 60);
            Fx.sparkles(this.fx, p.x, p.y - TH * this.sc / 2, 10, '#fff6b0', 50);
            Fx.ding(this.done.size - 1);
          }
        }
        if (a.t >= 0.7) {
          this.anim = null;
          this.reveal();
          if (BallGen.solved(this.tubes)) {
            this.result = 'win';
            Sfx.win();
            this.banner = Fx.banner('SORTED!', '#ffd23f', 250, 1.4);
            Fx.confetti(this.fx, W / 2, 520, 60, 600);
            Game.shake(5, 0.25);
          }
        }
      }
      if (this.result) {
        this.endT += dt;
        if (this.endT > 1.1 && !this.shown) this.finish();
      }
    },

    finish() {
      this.shown = true;
      const stars = this.stars();
      const reward = Math.floor((30 + this.levelNo * 7) * (1 + stars * 0.4) * Save.incomeMult());
      Save.data.stars = Save.data.stars || {};
      Save.data.stars['ball' + this.levelNo] = Math.max(Save.data.stars['ball' + this.levelNo] || 0, stars);
      Game.show(Result, {
        win: true, mode: 'ball', level: this.levelNo, reward, scene: BallScene, stars,
        stats: [['Moves', this.moves + '  (par ' + this.L.par + ')']],
      });
    },

    // ---------- drawing ----------
    draw(ctx) {
      D.bg(ctx, '#7c5cff', '#241560');
      Fx.stripes(ctx, 'rgba(255,255,255,0.04)', 90, this.t);
      const s = this.sc;
      // wooden shelves under each row of tubes
      for (const y of [...new Set(this.pos.map(p => p.y))]) {
        const x0 = Math.min(...this.pos.map(p => p.x)) - TW, x1 = Math.max(...this.pos.map(p => p.x)) + TW;
        Fx.gloss(ctx, x0, y + 2, x1 - x0, 20, '#b7773a', { r: 8, rim: 1.5 });
        ctx.fillStyle = 'rgba(0,0,0,0.14)';
        for (let gx = x0 + 20; gx < x1 - 10; gx += 38) ctx.fillRect(gx, y + 10, 18, 2);
      }
      for (let i = 0; i < this.tubes.length; i++) this.drawTube(ctx, i);
      if (this.anim) this.drawFlying(ctx);
      if (this.hintT > 0 && this.hintData && !this.anim) {
        for (const [k, key] of [['1', 'a'], ['2', 'b']]) {
          const p = this.pos[this.hintData[key]];
          Hud.hintRing(ctx, p.x, p.y - TH * s / 2, 44);
          D.text(ctx, k, p.x, p.y - TH * s - 52, 26, '#fde047');
        }
      }
      D.drawFx(ctx, this.fx);
      D.drawFloat(ctx, this.floats);
      Hud.bar(ctx, this, 'Level ' + this.levelNo);
      Fx.infoPill(ctx, `Moves ${this.moves}   ·   Par ${this.L.par}`, W / 2, 111, 19, { minW: W - 40, color: this.moves > this.L.par ? '#fde68a' : '#fff' });
      Fx.drawBanner(ctx, this.banner);
      this.undoBtn.disabled = !this.history.length || !!this.result || !!this.anim;
      this.tubeBtn.disabled = this.extraUsed || Save.data.coins < 60 || !!this.result;
      this.tubeBtn.label = this.extraUsed ? 'USED' : '+TUBE 60';
      D.button(ctx, this.undoBtn, this.t);
      D.button(ctx, this.tubeBtn, this.t);
      if (this.levelNo <= 2 && this.moves === 0 && !this.anim) {
        Fx.infoPill(ctx, 'Tap a tube, then tap where to drop the ball.', W / 2, 172, 19, { minW: 440 });
        const th = this.tutHint || (this.tutHint = this.hint());
        if (th) { const p = this.pos[this.sel < 0 ? th.a : th.b]; Fx.finger(ctx, p.x, p.y - TH * s * 0.45); }
      } else if (this.levelNo >= 6 && this.levelNo <= 7 && this.moves < 2) {
        Fx.infoPill(ctx, '? balls show their color when they reach the top.', W / 2, 172, 17, { minW: 440 });
      }
    },

    drawTube(ctx, i) {
      const p = this.pos[i], s = this.sc, t = this.tubes[i], h = this.hid[i];
      let sx = 0;
      if (this.shakeTube === i && this.shakeT > 0) sx = Math.sin(this.shakeT * 60) * 6;
      ctx.save();
      ctx.translate(p.x + sx, p.y);
      ctx.scale(s, s);
      Fx.shadowEll(ctx, 6, 8, TW * 0.7, 9, 0.28);
      const r = TW / 2, ry = 9;
      const body = () => { ctx.beginPath(); ctx.moveTo(-r, -TH); ctx.lineTo(-r, -ry); ctx.ellipse(0, -ry, r, ry, 0, Math.PI, 0, true); ctx.lineTo(r, -TH); };
      // back wall: darker glass interior, seen through the open top
      body(); ctx.ellipse(0, -TH, r, ry, 0, 0, Math.PI, true); ctx.closePath();
      const bg = ctx.createLinearGradient(-r, 0, r, 0);
      bg.addColorStop(0, 'rgba(20,10,70,0.5)'); bg.addColorStop(0.5, 'rgba(60,40,140,0.28)'); bg.addColorStop(1, 'rgba(20,10,70,0.5)');
      ctx.fillStyle = bg; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -TH, r, ry, 0, 0, 7); ctx.fillStyle = 'rgba(15,5,60,0.55)'; ctx.fill();
      // balls
      const n = t.length - (this.anim && this.anim.b === i && !this.anim.landed ? 1 : 0);
      for (let k = 0; k < n; k++) {
        const lifted = this.sel === i && k === t.length - 1;
        const by = -(BASE + k * SLOT + BR) - (lifted ? 38 + Math.sin(this.t * 6) * 3 : 0);
        Fx.shadowEll(ctx, 0, -(BASE + k * SLOT) + 2, BR * 0.9, BR * 0.28, 0.18);
        ctx.save(); ctx.translate(0, by);
        sphere(ctx, BR, COLORS[t[k]], h[k], Save.data.symbols ? SYM[t[k]] : null);
        ctx.restore();
      }
      // front glass: edge sheen, highlights, rim
      body(); ctx.ellipse(0, -TH, r, ry, 0, 0, Math.PI, true); ctx.closePath();
      ctx.lineWidth = 4; ctx.strokeStyle = this.sel === i ? '#fde047' : 'rgba(255,255,255,0.8)'; ctx.stroke();
      const fg = ctx.createLinearGradient(-r, 0, r, 0);
      fg.addColorStop(0, 'rgba(255,255,255,0.28)'); fg.addColorStop(0.2, 'rgba(255,255,255,0)'); fg.addColorStop(0.8, 'rgba(255,255,255,0)'); fg.addColorStop(1, 'rgba(255,255,255,0.14)');
      ctx.fillStyle = fg; ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      D.rr(ctx, -r + 8, -TH + 22, 6, TH - 56, 3); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -TH, r, ry, 0, 0, 7);
      ctx.lineWidth = 3; ctx.strokeStyle = this.sel === i ? '#fde047' : 'rgba(255,255,255,0.95)'; ctx.stroke();
      // finished tube glows and wears a little cap ring
      if (this.done.has(i)) {
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,230,120,' + (0.55 + 0.25 * Math.sin(this.t * 4 + i)) + ')';
        ctx.beginPath(); ctx.ellipse(0, -TH, r + 3, ry + 2, 0, 0, 7); ctx.stroke();
      }
      ctx.restore();
    },

    drawFlying(ctx) {
      const a = this.anim, s = this.sc;
      const [x0, y0] = this.rimPos(a.a), [x1, y1] = this.rimPos(a.b);
      const [lx, ly] = this.slotPos(a.b, a.slot);
      let x, y, sq = [1, 1];
      if (a.t < 0.3) {
        const k = U.easeInOut(a.t / 0.3);
        x = U.lerp(x0, x1, k); y = U.lerp(y0, y1, k) - Math.sin(k * Math.PI) * 50;
        sq = [1 - 0.08 * Math.sin(k * Math.PI), 1 + 0.12 * Math.sin(k * Math.PI)];
      } else if (a.t < 0.55) {
        const k = (a.t - 0.3) / 0.25;
        x = x1; y = U.lerp(y1, ly, k * k);
        sq = [1 - 0.06 * k, 1 + 0.1 * k];
      } else {
        const k = (a.t - 0.55) / 0.15;
        x = lx; y = ly; sq = Fx.squash(1 - k, 0.25);
        const w = Math.sin(k * Math.PI) * 0.22; sq = [1 + w, 1 - w];
      }
      ctx.save(); ctx.translate(x, y + (a.t >= 0.55 ? (1 - sq[1]) * BR * s : 0)); ctx.scale(s * sq[0], s * sq[1]);
      sphere(ctx, BR, COLORS[a.color], false, Save.data.symbols ? SYM[a.color] : null);
      ctx.restore();
    },

    move(a, b) {
      if (!this.tubes[a] || !this.tubes[b] || !this.tubes[a].length) return;
      this.history.push({ tubes: this.tubes.map(t => t.slice()), hid: this.hid.map(h => h.slice()), moves: this.moves });
      if (this.history.length > 60) this.history.shift();
      const color = this.tubes[a].pop();
      this.hid[a].pop();
      this.tubes[b].push(color);
      this.hid[b].push(false);
      this.anim = { a, b, color, t: 0, landed: false, slot: this.tubes[b].length - 1 };
      this.moves++;
      this.sel = -1;
      this.tutHint = null;
      Sfx.tone(520, 0.08, 'triangle', 0.1, 300);
    },

    down(x, y) {
      if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'ball'); return; }
      if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(BallScene, this.levelNo); return; }
      if (Hud.tryHint(this, x, y)) return;
      if (this.anim || this.result) return;
      if (D.hit(this.undoBtn, x, y)) {
        if (this.history.length) {
          const h = this.history.pop();
          this.tubes = h.tubes; this.hid = h.hid; this.moves = h.moves;
          this.done = new Set(this.tubes.map((t, i) => (this.isDone(t) ? i : -1)).filter(i => i >= 0));
          this.sel = -1; this.tutHint = null;
          Sfx.click();
        }
        return;
      }
      if (D.hit(this.tubeBtn, x, y)) {
        if (!this.extraUsed && Save.data.coins >= 60) {
          Save.data.coins -= 60; Save.save();
          this.extraUsed = true;
          this.tubes.push([]); this.hid.push([]);
          this.history = this.history.map(h => ({ tubes: h.tubes.concat([[]]), hid: h.hid.concat([[]]), moves: h.moves }));
          this.layout();
          this.tutHint = null;
          const p = this.pos[this.pos.length - 1];
          Fx.sparkles(this.fx, p.x, p.y - TH * this.sc / 2, 12, '#fff', 60);
          Sfx.power();
        } else Sfx.hurt();
        return;
      }
      const i = this.tubeAt(x, y);
      if (i < 0) { this.sel = -1; return; }
      if (this.sel < 0) {
        if (this.tubes[i].length) { this.sel = i; Sfx.click(); }
        return;
      }
      if (i === this.sel) { this.sel = -1; return; }
      if (BallGen.canMove(this.tubes, this.sel, i)) this.move(this.sel, i);
      else {
        this.shakeTube = i; this.shakeT = 0.25;
        Sfx.gate(false);
        if (this.tubes[i].length) this.sel = i;
      }
    },
    key(k) {
      if (k === 'r' || k === 'R') Game.go(BallScene, this.levelNo);
      if (k === 'z' || k === 'Z' || k === 'Backspace') this.down(this.undoBtn.x + 5, this.undoBtn.y + 5);
      if (k === 'Escape') Game.go(ModeHub, 'ball');
    },
  };
})();
