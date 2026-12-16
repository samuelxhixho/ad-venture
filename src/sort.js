// COLOR SORT scene: tap a tube, tap another to pour. One color per tube wins.
'use strict';

const SortScene = (() => {
  const COLORS = ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#a855f7', '#f97316', '#ec4899', '#22d3ee', '#a3e635', '#92400e'];
  const TW = 58, UNIT = 42, NECK = 26;
  const TH = UNIT * 4 + NECK;

  return {
    bars: ['#14b8a6', '#0b3b4f'],
    enter(level) {
      this.levelNo = level || 1;
      this.L = SortGen.generate(this.levelNo);
      this.tubes = this.L.tubes.map(t => t.slice());
      // hidden[i][k]: layer k of tube i shows '?' until it becomes the top layer
      this.hidden = (this.L.hidden || this.tubes.map(t => t.map(() => false))).map(h => h.slice());
      this.cap = this.L.cap;
      this.sel = -1;
      this.anim = null;
      this.history = [];
      this.moves = 0;
      this.extraUsed = false;
      this.t = 0;
      this.fx = [];
      this.floats = [];
      this.result = null;
      this.endT = 0;
      this.shown = false;
      this.shakeTube = -1;
      this.shakeT = 0;
      this.banner = null;
      this.tutHint = null;
      this.corkT = {};
      this.capped = new Set(this.tubes.map((t, i) => (this.isDone(t) ? i : -1)).filter(i => i >= 0));
      this.layout();
      Hud.makeBarButtons(this);
      this.undoBtn = { x: 40, y: 840, w: 140, h: 70, label: 'UNDO', size: 26, color: '#6366f1', dark: '#4338ca' };
      this.tubeBtn = { x: W - 220, y: 840, w: 180, h: 70, label: '+TUBE 60', size: 24, color: '#f59e0b', dark: '#b45309' };
    },

    // Keep hidden flags in step with tube contents; reveal whatever is on top.
    syncHidden() {
      this.tubes.forEach((t, i) => {
        const h = this.hidden[i] || (this.hidden[i] = []);
        h.length = t.length;
        for (let k = 0; k < t.length; k++) if (h[k] === undefined) h[k] = false;
        if (t.length && h[t.length - 1]) {
          h[t.length - 1] = false;
          const p = this.pos[i];
          if (p) D.burst(this.fx, p.x + TW / 2, p.y + TH - t.length * UNIT, '#fff', 8, 140, 3);
        }
      });
    },

    isDone(t) { return t.length === this.cap && t.every(c => c === t[0]); },

    layout() {
      const n = this.tubes.length;
      const rows = n <= 6 ? 1 : 2;
      const perRow = Math.ceil(n / rows);
      const gap = Math.min(28, (W - 40 - perRow * TW) / Math.max(1, perRow - 1));
      this.pos = [];
      for (let i = 0; i < n; i++) {
        const row = Math.floor(i / perRow);
        const inRow = row === rows - 1 ? n - perRow * (rows - 1) : perRow;
        const col = i - row * perRow;
        const total = inRow * TW + (inRow - 1) * gap;
        const x = (W - total) / 2 + col * (TW + gap);
        const y = rows === 1 ? 420 : 230 + row * 310;
        this.pos.push({ x, y });
      }
    },

    tubeAt(x, y) {
      for (let i = 0; i < this.pos.length; i++) {
        const p = this.pos[i];
        if (x >= p.x - 8 && x <= p.x + TW + 8 && y >= p.y - 40 && y <= p.y + TH + 10) return i;
      }
      return -1;
    },

    update(dt, paused) {
      this.t += dt;
      D.updFx(this.fx, dt);
      D.updFloat(this.floats, dt);
      this.banner = Fx.updBanner(this.banner, dt);
      for (const k in this.corkT) if (this.corkT[k] > 0) this.corkT[k] -= dt * 2.5;
      if (this.shakeT > 0) this.shakeT -= dt;
      if (paused) return;
      if (this.anim) {
        const a = this.anim;
        a.t += dt;
        if (!a.applied && a.t >= 0.32) {
          a.applied = true;
          a.n = SortGen.pour(this.tubes, a.a, a.b, this.cap);
          this.syncHidden();
          Sfx.tone(300 + this.tubes[a.b].length * 80, 0.18, 'sine', 0.12, 200);
          if (this.isDone(this.tubes[a.b]) && !this.capped.has(a.b)) {
            this.capped.add(a.b);
            const p = this.pos[a.b];
            D.burst(this.fx, p.x + TW / 2, p.y, COLORS[this.tubes[a.b][0]], 18, 260, 5);
            Fx.ring(this.fx, p.x + TW / 2, p.y + TH / 2, COLORS[this.tubes[a.b][0]], 60);
            Fx.sparkles(this.fx, p.x + TW / 2, p.y + TH / 2, 8, '#fff', 60);
            this.corkT[a.b] = 1;
            Fx.ding(this.capped.size - 1);
          }
        }
        if (a.t >= 0.7) {
          this.anim = null;
          if (SortGen.solved(this.tubes, this.cap)) {
            this.result = 'win';
            Sfx.win();
            this.banner = Fx.banner('SORTED!', '#ffd23f', 260, 1.4);
            Fx.confetti(this.fx, W / 2, 520, 60, 600);
            Game.shake(5, 0.25);
          }
        }
      }
      if (this.result) {
        this.endT += dt;
        if (this.endT > 1 && !this.shown) this.finish();
      }
    },

    hint() {
      if (this.result || this.anim) return null;
      const sol = SortGen.solve(this.tubes, this.cap, 120000);
      if (!sol || !sol.length) return null;
      return { a: sol[0][0], b: sol[0][1] };
    },

    stars() {
      const par = this.L.par;
      let s = this.moves <= par ? 3 : this.moves <= par * 1.4 ? 2 : 1;
      if (this.extraUsed) s = Math.min(s, 2);
      return s;
    },

    finish() {
      this.shown = true;
      const stars = this.stars();
      const reward = Math.floor((30 + this.levelNo * 7) * (1 + stars * 0.4) * Save.incomeMult());
      Save.data.stars = Save.data.stars || {};
      Save.data.stars['sort' + this.levelNo] = Math.max(Save.data.stars['sort' + this.levelNo] || 0, stars);
      Game.show(Result, {
        win: true, mode: 'sort', level: this.levelNo, reward, scene: SortScene, stars,
        stats: [['Moves', this.moves + '  (par ' + this.L.par + ')']],
      });
    },

    draw(ctx) {
      D.bg(ctx, '#14b8a6', '#0b3b4f');
      Fx.stripes(ctx, 'rgba(255,255,255,0.04)', 80, this.t);
      // shelf under each row of tubes
      for (const row of [...new Set(this.pos.map(p => p.y))]) {
        const x0 = Math.min(...this.pos.map(p => p.x)) - 20, x1 = Math.max(...this.pos.map(p => p.x)) + TW + 20;
        Fx.gloss(ctx, x0, row + TH + 2, x1 - x0, 14, '#2dd4bf', { r: 7, rim: 1.5 });
      }
      // bubbles
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      for (let i = 0; i < 18; i++) {
        const x = (i * 97) % W, y = H - ((this.t * (20 + i * 3) + i * 120) % (H + 80));
        ctx.beginPath(); ctx.arc(x, y, 6 + (i % 4) * 4, 0, 7); ctx.fill();
      }
      for (let i = 0; i < this.tubes.length; i++) {
        if (this.anim && this.anim.a === i) continue;
        this.drawTube(ctx, i, this.pos[i].x, this.pos[i].y - (this.sel === i ? 34 : 0), 0);
      }
      if (this.anim) this.drawPour(ctx);
      if (this.hintT > 0 && this.hintData && !this.anim) {
        const pa = this.pos[this.hintData.a], pb = this.pos[this.hintData.b];
        Hud.hintRing(ctx, pa.x + TW / 2, pa.y + TH / 2, 40);
        D.text(ctx, '1', pa.x + TW / 2, pa.y - 30, 26, '#fde047');
        Hud.hintRing(ctx, pb.x + TW / 2, pb.y + TH / 2, 40);
        D.text(ctx, '2', pb.x + TW / 2, pb.y - 30, 26, '#fde047');
      }
      D.drawFx(ctx, this.fx);
      D.drawFloat(ctx, this.floats);
      Hud.bar(ctx, this, 'Level ' + this.levelNo);
      Fx.infoPill(ctx, `Moves ${this.moves}   ·   Par ${this.L.par}`, W / 2, 111, 19, { minW: W - 40, color: this.moves > this.L.par ? '#fde68a' : '#fff' });
      Fx.drawBanner(ctx, this.banner);
      this.undoBtn.disabled = !this.history.length || !!this.result;
      this.tubeBtn.disabled = this.extraUsed || Save.data.coins < 60 || !!this.result;
      this.tubeBtn.label = this.extraUsed ? 'USED' : '+TUBE 60';
      D.button(ctx, this.undoBtn, this.t);
      D.button(ctx, this.tubeBtn, this.t);
      if (this.levelNo <= 2 && this.moves === 0 && !this.anim) {
        Fx.infoPill(ctx, 'Tap a tube, then tap where to pour.', W / 2, 172, 20, { minW: 400 });
        const th = this.tutHint || (this.tutHint = this.hint());
        if (th) { const pt = this.pos[this.sel < 0 ? th.a : th.b]; Fx.finger(ctx, pt.x + TW / 2, pt.y + TH * 0.4); }
      }
    },

    drawTube(ctx, i, x, y, rot) {
      const t = this.tubes[i];
      let sx = 0;
      if (this.shakeTube === i && this.shakeT > 0) sx = Math.sin(this.shakeT * 60) * 6;
      ctx.save();
      ctx.translate(x + TW / 2 + sx, y);
      ctx.rotate(rot);
      // liquid
      ctx.save();
      this.tubePath(ctx);
      ctx.clip();
      const count = this.anim && this.anim.a === i && !this.anim.applied ? t.length : t.length;
      for (let k = 0; k < count; k++) {
        const ly = TH - (k + 1) * UNIT;
        const hid = this.hidden[i] && this.hidden[i][k];
        ctx.fillStyle = hid ? '#334155' : COLORS[t[k]];
        ctx.fillRect(-TW / 2, ly, TW, UNIT + 1);
        if (hid) D.text(ctx, '?', 0, ly + UNIT / 2 + 1, 26, '#94a3b8', 'center', null);
        else if (Save.data.symbols) D.text(ctx, '●▲■◆★♥✚▼☾✿'[t[k]], 0, ly + UNIT / 2 + 1, 20, 'rgba(255,255,255,0.85)', 'center', 'rgba(0,0,0,0.35)');
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(-TW / 2, ly, TW, 6);
      }
      if (count) {
        // wavy top
        const ly = TH - count * UNIT;
        ctx.fillStyle = COLORS[t[count - 1]];
        ctx.beginPath();
        ctx.moveTo(-TW / 2, ly + 2);
        for (let xx = -TW / 2; xx <= TW / 2; xx += 4) ctx.lineTo(xx, ly + Math.sin(xx * 0.3 + this.t * 5) * 2);
        ctx.lineTo(TW / 2, ly + 6);
        ctx.lineTo(-TW / 2, ly + 6);
        ctx.fill();
      }
      ctx.restore();
      // glass
      this.tubePath(ctx);
      ctx.lineWidth = 4;
      ctx.strokeStyle = this.sel === i ? '#fde047' : 'rgba(255,255,255,0.85)';
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      D.rr(ctx, -TW / 2 + 7, NECK, 6, TH - NECK - 24, 3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      D.rr(ctx, TW / 2 - 12, NECK + 10, 4, TH - NECK - 40, 2); ctx.fill();
      // cork when finished
      if (this.capped.has(i)) {
        const bob = (this.corkT[i] || 0) > 0 ? -Math.sin(this.corkT[i] * 3) * 10 : 0;
        ctx.translate(0, bob);
        ctx.fillStyle = '#b45309';
        D.rr(ctx, -TW / 2 + 4, -14, TW - 8, 18, 5);
        ctx.fill();
        ctx.fillStyle = '#d97706';
        D.rr(ctx, -TW / 2 + 4, -14, TW - 8, 7, 4);
        ctx.fill();
      }
      ctx.restore();
    },

    tubePath(ctx) {
      const r = TW / 2;
      ctx.beginPath();
      ctx.moveTo(-r - 4, 0);
      ctx.lineTo(r + 4, 0);
      ctx.lineTo(r, 8);
      ctx.lineTo(r, TH - r);
      ctx.arc(0, TH - r, r, 0, Math.PI);
      ctx.lineTo(-r, 8);
      ctx.closePath();
    },

    drawPour(ctx) {
      const a = this.anim;
      const from = this.pos[a.a], to = this.pos[a.b];
      const dir = to.x >= from.x ? -1 : 1; // tilt toward the target
      const k = a.t < 0.2 ? a.t / 0.2 : a.t > 0.5 ? Math.max(0, 1 - (a.t - 0.5) / 0.2) : 1;
      const e = U.easeInOut(k);
      const tx = to.x + dir * 50, ty = to.y - 150;
      const x = U.lerp(from.x, tx, e), y = U.lerp(from.y - 34, ty, e);
      const rot = -dir * 1.15 * e;
      // stream
      if (a.t > 0.18 && a.t < 0.52) {
        const src = this.tubes[a.a];
        const c = a.applied ? this.tubes[a.b][this.tubes[a.b].length - 1] : src[src.length - 1];
        ctx.fillStyle = COLORS[c];
        ctx.fillRect(to.x + TW / 2 - 4, y + 10, 8, to.y - y + 20 + (4 - this.tubes[a.b].length) * UNIT);
      }
      this.drawTube(ctx, a.a, x, y, rot);
    },

    down(x, y) {
      if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'sort'); return; }
      if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(SortScene, this.levelNo); return; }
      if (Hud.tryHint(this, x, y)) return;
      if (this.anim || this.result) return;
      if (D.hit(this.undoBtn, x, y)) {
        if (this.history.length) {
          const h = this.history.pop();
          this.tubes = h.tubes;
          this.hidden = h.hidden;
          this.moves = h.moves;
          this.capped = new Set(this.tubes.map((t, i) => (this.isDone(t) ? i : -1)).filter(i => i >= 0));
          this.sel = -1;
          Sfx.click();
        }
        return;
      }
      if (D.hit(this.tubeBtn, x, y)) {
        if (!this.extraUsed && Save.data.coins >= 60) {
          Save.data.coins -= 60;
          Save.save();
          this.extraUsed = true;
          this.tubes.push([]);
          this.hidden.push([]);
          this.history = this.history.map(h => ({ tubes: h.tubes.concat([[]]), hidden: h.hidden.concat([[]]), moves: h.moves }));
          this.layout();
          Sfx.power();
        } else Sfx.hurt();
        return;
      }
      const i = this.tubeAt(x, y);
      if (i < 0) { this.sel = -1; return; }
      if (this.sel < 0) {
        if (this.tubes[i].length && !this.capped.has(i)) { this.sel = i; Sfx.click(); }
        return;
      }
      if (i === this.sel) { this.sel = -1; return; }
      if (SortGen.canPour(this.tubes, this.sel, i, this.cap)) {
        this.history.push({ tubes: this.tubes.map(t => t.slice()), hidden: this.hidden.map(h => h.slice()), moves: this.moves });
        if (this.history.length > 50) this.history.shift();
        this.anim = { a: this.sel, b: i, t: 0, applied: false };
        this.moves++;
        this.sel = -1;
      } else {
        this.shakeTube = i;
        this.shakeT = 0.25;
        Sfx.gate(false);
        if (this.tubes[i].length && !this.capped.has(i)) this.sel = i;
      }
    },
    key(k) {
      if (k === 'r' || k === 'R') Game.go(SortScene, this.levelNo);
      if (k === 'z' || k === 'Z' || k === 'Backspace') this.down(this.undoBtn.x + 5, this.undoBtn.y + 5);
      if (k === 'Escape') Game.go(ModeHub, 'sort');
    },
  };
})();
