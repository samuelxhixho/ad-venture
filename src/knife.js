// KNIFE HIT scene: tap to throw a knife into the spinning log. Do not hit another knife.
'use strict';

const KnifeScene = (() => {
  const CX = W / 2, CY = 330;
  const BOSS_COL = ['#b45309', '#7c3aed', '#be123c', '#0f766e', '#4338ca'];

  // knife with its tip at the origin and the handle running along +x
  function drawKnife(ctx, grey) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.moveTo(2, 4); ctx.lineTo(58, -5); ctx.lineTo(58, 12); ctx.closePath(); ctx.fill();
    const g = ctx.createLinearGradient(0, -8, 0, 8);
    g.addColorStop(0, grey ? '#cbd5e1' : '#ffffff'); g.addColorStop(0.5, grey ? '#94a3b8' : '#d7dee8'); g.addColorStop(1, grey ? '#64748b' : '#8a97a8');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(14, -9, 58, -7); ctx.lineTo(58, 7); ctx.lineTo(8, 4); ctx.closePath(); ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(30,27,75,0.6)'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(14, -4, 36, 2);
    ctx.fillStyle = grey ? '#a16207' : '#facc15'; D.rr(ctx, 56, -11, 8, 22, 3); ctx.fill();
    const h = ctx.createLinearGradient(0, -6, 0, 6);
    h.addColorStop(0, '#b45309'); h.addColorStop(1, '#5b2a0a');
    ctx.fillStyle = h; D.rr(ctx, 64, -6, 36, 12, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(68, -4, 28, 2);
  }

  function drawApple(ctx, r, sc) {
    ctx.save(); ctx.scale(sc, sc);
    Fx.ball(ctx, 0, 0, r, '#ef4444');
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -r + 2); ctx.lineTo(3, -r - 7); ctx.stroke();
    ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.ellipse(8, -r - 3, 8, 4, -0.4, 0, 7); ctx.fill();
    ctx.restore();
  }

  return {
    bars: ['#f59e0b', '#7c2d12'],
    enter(level) {
      this.levelNo = level || 1;
      this.L = KnifeGen.generate(this.levelNo);
      this.R = KnifeGen.rotation(this.L);
      this.r = this.L.radius;
      this.stuck = this.L.pre.map(a => ({ a, t: 99 }));
      this.apples = this.L.apples.map(a => ({ a, alive: true }));
      this.thrown = 0;
      this.flight = null;
      this.cool = 0;
      this.t = 0;
      this.kick = 0;
      this.squash = 0;
      this.sliced = 0;
      this.fx = [];
      this.floats = [];
      this.pieces = [];
      this.loose = [];
      this.banner = this.L.boss ? Fx.banner('BOSS: ' + this.L.name, '#fde047', 560, 1.8) : null;
      this.flash = 0;
      this.result = null;
      this.endT = 0;
      this.shown = false;
      this.theta = 0;
      Hud.makeBarButtons(this);
    },

    update(dt, paused) {
      if (paused) return;
      this.t += dt;
      this.theta = this.result === 'win' ? this.theta : this.R.theta(this.t);
      D.updFx(this.fx, dt);
      D.updFloat(this.floats, dt);
      this.banner = Fx.updBanner(this.banner, dt);
      if (this.cool > 0) this.cool -= dt;
      if (this.kick > 0) this.kick -= dt * 5;
      if (this.squash > 0) this.squash -= dt * 4;
      if (this.flash > 0) this.flash -= dt * 2.5;
      if (this.flight && !this.result && this.t >= this.flight.hit) this.land();
      for (const p of this.pieces.concat(this.loose)) { p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
      if (this.result) {
        this.endT += dt;
        if (this.endT > (this.result === 'win' ? 1.3 : 1.0) && !this.shown) this.finish();
      }
    },

    // screen position of the log-local angle a at the current rotation
    polar(a, rad) {
      const s = a + this.theta;
      return [CX + Math.cos(s) * rad, CY + Math.sin(s) * rad, s];
    },

    land() {
      const f = this.flight;
      this.flight = null;
      const a = KnifeGen.localAngle(this.L, f.hit);
      const clash = this.stuck.some(k => KnifeGen.angDist(k.a, a) < KnifeGen.TOL);
      const [px, py, s] = this.polar(a, this.r);
      if (clash) {
        this.result = 'lose';
        this.flash = 1;
        this.banner = Fx.banner('CLASH!', '#ff4d6d', 560, 1.2);
        Game.shake(10, 0.35);
        Sfx.hurt();
        D.burst(this.fx, px, py, '#e2e8f0', 12, 320, 4);
        Fx.ring(this.fx, px, py, '#ff4d6d', 50);
        this.loose.push({ x: px, y: py, vx: (Math.random() - 0.5) * 300, vy: 300, rot: Math.PI / 2, vr: 6, knife: true });
        return;
      }
      this.apples.forEach(ap => {
        if (ap.alive && KnifeGen.angDist(ap.a, a) < KnifeGen.APPLE_TOL) {
          ap.alive = false;
          this.sliced++;
          const [ax, ay] = this.polar(ap.a, this.r + 14);
          D.burst(this.fx, ax, ay, '#ef4444', 14, 300, 5);
          Fx.sparkles(this.fx, ax, ay, 8, '#fff6b0', 40);
          D.floater(this.floats, ax, ay - 20, '+5', '#ffd23f', 34);
          Save.addCoins(5);
          Meta.event('earn', { amount: 5 });
          Sfx.coin(); Sfx.coin();
        }
      });
      this.stuck.push({ a, t: 0 });
      this.thrown++;
      this.kick = 1;
      this.squash = 1;
      Sfx.thud();
      Sfx.tone(180 + this.thrown * 25, 0.08, 'triangle', 0.1, -60);
      D.burst(this.fx, px, py, '#d6a15b', 8, 220, 4);
      Fx.ring(this.fx, px, py, 'rgba(255,255,255,0.8)', 36);
      Game.shake(this.L.boss ? 5 : 2, this.L.boss ? 0.18 : 0.1);
      buzz(15);
      if (this.thrown >= this.L.n) this.win();
    },

    win() {
      this.result = 'win';
      Sfx.win();
      this.banner = Fx.banner(this.L.boss ? 'BOSS SMASHED!' : 'LOG DOWN!', '#ffd23f', 560, 1.4);
      Fx.confetti(this.fx, CX, CY, 60, 600);
      Fx.stars(this.fx, CX, CY, 10);
      Game.shake(9, 0.4);
      // the log bursts into wedges and the knives fall out
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a0 = this.theta + i * Math.PI * 2 / n + 0.02, a1 = a0 + Math.PI * 2 / n - 0.04, am = (a0 + a1) / 2;
        this.pieces.push({ a0, a1, x: CX, y: CY, vx: Math.cos(am) * 260, vy: Math.sin(am) * 260 - 320, rot: 0, vr: (Math.random() - 0.5) * 4 });
      }
      for (const k of this.stuck) {
        const [x, y, s] = this.polar(k.a, this.r * 0.5);
        this.loose.push({ x, y, vx: Math.cos(s) * 220 + (Math.random() - 0.5) * 120, vy: Math.sin(s) * 220 - 260, rot: s, vr: (Math.random() - 0.5) * 8, knife: true });
      }
      for (const ap of this.apples) ap.alive = false;
    },

    finish() {
      this.shown = true;
      const win = this.result === 'win';
      const tot = this.apples.length;
      const stars = win ? (this.sliced >= tot ? 3 : this.sliced >= Math.ceil(tot / 2) ? 2 : 1) : 0;
      const reward = Math.floor((30 + this.levelNo * 7 + (this.L.boss ? 40 : 0)) * (1 + stars * 0.4) * Save.incomeMult());
      if (win) {
        Save.data.stars = Save.data.stars || {};
        Save.data.stars['knife' + this.levelNo] = Math.max(Save.data.stars['knife' + this.levelNo] || 0, stars);
      }
      Game.show(Result, {
        win, mode: 'knife', level: this.levelNo, reward, scene: KnifeScene, stars,
        title: win && this.L.boss ? 'BOSS DOWN!' : undefined,
        reason: 'A knife hit a knife! Wait for a gap.',
        stats: win ? [['Apples sliced', this.sliced + ' / ' + tot], ['Knives', String(this.L.n)]] : null,
      });
    },

    throwKnife() {
      if (this.result || this.flight || this.cool > 0 || this.thrown >= this.L.n) return;
      this.flight = { t0: this.t, hit: this.t + KnifeGen.FLIGHT };
      this.cool = 0.2;
      Fx.whoosh();
    },

    // ---------- drawing ----------
    draw(ctx) {
      const L = this.L, r = this.r;
      D.bg(ctx, L.boss ? '#7c3aed' : '#f59e0b', L.boss ? '#1e1b4b' : '#7c2d12');
      Fx.stripes(ctx, 'rgba(255,255,255,0.05)', 90, this.t);
      ctx.save();
      const dy = this.kick > 0 ? Math.sin(this.kick * 3) * 7 * this.kick : 0;
      const sq = Fx.squash(this.squash, 0.05);
      if (!this.result) {
        ctx.translate(CX, CY + dy); ctx.scale(sq[0], sq[1]); ctx.translate(-CX, -CY);
        this.drawLog(ctx);
      }
      ctx.restore();
      for (const p of this.pieces) this.drawPiece(ctx, p);
      for (const k of this.loose) {
        ctx.save(); ctx.translate(k.x, k.y); ctx.rotate(k.rot); drawKnife(ctx, true); ctx.restore();
      }
      // knife in the air and the one waiting at the bottom
      if (this.flight) {
        const k = Math.min(1, (this.t - this.flight.t0) / KnifeGen.FLIGHT);
        this.drawFlying(ctx, CY + r * 0.5 + (r * 0.5 + 360) * (1 - k));
      } else if (!this.result && this.thrown < L.n) {
        this.drawFlying(ctx, CY + r + 300 + Math.sin(this.t * 4) * 3, 0.9);
      }
      D.drawFx(ctx, this.fx);
      D.drawFloat(ctx, this.floats);
      if (this.flash > 0) { ctx.fillStyle = `rgba(255,50,80,${this.flash * 0.22})`; ctx.fillRect(0, 0, W, H); }
      Hud.bar(ctx, this, 'Level ' + this.levelNo);
      Fx.infoPill(ctx, L.boss ? 'BOSS  ' + L.name : this.apples.length ? '🍎 ' + this.sliced + ' / ' + this.apples.length : 'Stick them all', W / 2, 112, 20, { minW: 280, tint: L.boss ? 'rgba(220,60,60,0.7)' : undefined, bottom: L.boss ? 'rgba(90,10,30,0.85)' : undefined });
      this.drawCounter(ctx);
      Fx.drawBanner(ctx, this.banner);
      if (this.t < 3.5 && L.boss) {
        const tip = L.pattern.type === 'rev' ? 'It reverses and pauses!' : L.pattern.type === 'accel' ? 'It keeps speeding up!' : 'It surges and slows!';
        Fx.infoPill(ctx, tip, W / 2, 168, 18, { minW: 300 });
      }
      if (this.levelNo === 1 && this.thrown === 0 && !this.result) {
        Fx.infoPill(ctx, 'Tap to throw. Never hit another knife!', W / 2, 168, 20, { minW: 400 });
        Fx.finger(ctx, W / 2 + 60, 770);
      }
    },

    drawFlying(ctx, tipY, alpha) {
      ctx.save();
      if (alpha) ctx.globalAlpha = alpha;
      ctx.translate(CX, tipY);
      ctx.rotate(Math.PI / 2);
      drawKnife(ctx, false);
      ctx.restore();
    },

    drawCounter(ctx) {
      const n = this.L.n, gap = Math.min(40, (W - 80) / n);
      const x0 = W / 2 - (n - 1) * gap / 2;
      Fx.pill(ctx, x0 - 34, 884, (n - 1) * gap + 68, 52);
      for (let i = 0; i < n; i++) {
        const used = i < this.thrown;
        ctx.save(); ctx.translate(x0 + i * gap, 922); ctx.rotate(-Math.PI / 2); ctx.scale(0.34, 0.34); ctx.translate(-50, 0);
        ctx.globalAlpha = used ? 0.28 : 1;
        drawKnife(ctx, used);
        ctx.restore();
      }
    },

    drawLog(ctx) {
      const r = this.r, boss = this.L.boss, col = boss ? BOSS_COL[(this.levelNo / 5 - 1) % BOSS_COL.length] : '#b45309';
      Fx.shadowEll(ctx, CX + 6, CY + r + 14, r * 1.02, r * 0.22, 0.28);
      // apples sit on the rim (they spin with the log)
      for (const ap of this.apples) {
        if (!ap.alive) continue;
        const [ax, ay] = this.polar(ap.a, r + 14);
        ctx.save(); ctx.translate(ax, ay); drawApple(ctx, 15, 1 + Math.sin(this.t * 4 + ap.a) * 0.04); ctx.restore();
      }
      // knives stuck in the log: blade inside, handle outside
      ctx.save();
      ctx.translate(CX, CY); ctx.rotate(this.theta);
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
      g.addColorStop(0, Fx.shade(col, 0.45)); g.addColorStop(0.7, col); g.addColorStop(1, Fx.shade(col, -0.4));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
      ctx.lineWidth = 6; ctx.strokeStyle = Fx.shade(col, -0.55); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = 3;
      for (const f of [0.78, 0.56, 0.34]) { ctx.beginPath(); ctx.arc(0, 0, r * f, 0, 7); ctx.stroke(); }
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, r * (0.88 - i * 0.2), 0.3 + i, 1.2 + i); ctx.stroke(); }
      ctx.restore();
      for (const k of this.stuck) {
        const [x, y, s] = this.polar(k.a, r * 0.5);
        const pop = k.t < 0.3 ? (1 - k.t / 0.3) * 6 : 0;
        ctx.save(); ctx.translate(x + Math.cos(s) * pop, y + Math.sin(s) * pop); ctx.rotate(s); drawKnife(ctx, false); ctx.restore();
        k.t += 1 / 60;
      }
      // gloss and hub
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.ellipse(CX - r * 0.3, CY - r * 0.5, r * 0.45, r * 0.2, -0.5, 0, 7); ctx.fill();
      Fx.ball(ctx, CX, CY, r * 0.2, boss ? '#fde047' : '#fbbf24');
      if (boss) {
        // angry face that stays upright
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.ellipse(CX - 28, CY - 6, 14, 17, 0, 0, 7); ctx.ellipse(CX + 28, CY - 6, 14, 17, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath(); ctx.arc(CX - 26, CY - 3, 7, 0, 7); ctx.arc(CX + 26, CY - 3, 7, 0, 7); ctx.fill();
        ctx.strokeStyle = '#1b1440'; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(CX - 46, CY - 34); ctx.lineTo(CX - 14, CY - 22); ctx.moveTo(CX + 46, CY - 34); ctx.lineTo(CX + 14, CY - 22); ctx.stroke();
        ctx.beginPath(); ctx.arc(CX, CY + 42, 16, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      }
    },

    drawPiece(ctx, p) {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, this.r);
      g.addColorStop(0, '#d6903a'); g.addColorStop(1, '#8a4a12');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, this.r, p.a0, p.a1); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#4a2408'; ctx.stroke();
      ctx.restore();
    },

    down(x, y) {
      if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'knife'); return; }
      if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(KnifeScene, this.levelNo); return; }
      this.throwKnife();
    },
    key(k) {
      if (k === ' ' || k === 'Enter') this.throwKnife();
      if (k === 'r' || k === 'R') Game.go(KnifeScene, this.levelNo);
      if (k === 'Escape') Game.go(ModeHub, 'knife');
    },

    // card icon: a small log with knives and an apple, centred at the origin (about 210x130)
    icon(ctx, t) {
      ctx.save();
      ctx.translate(0, -6);
      Fx.shadowEll(ctx, 4, 52, 54, 10, 0.25);
      ctx.rotate(t * 0.8);
      const g = ctx.createRadialGradient(-14, -16, 4, 0, 0, 52);
      g.addColorStop(0, '#e0a050'); g.addColorStop(1, '#8a4a12');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 50, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 32, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.stroke();
      for (const a of [0.3, 2.2, 4.1]) {
        ctx.save(); ctx.rotate(a); ctx.translate(28, 0); ctx.scale(0.5, 0.5); drawKnife(ctx, false); ctx.restore();
      }
      ctx.save(); ctx.rotate(1.3); ctx.translate(62, 0); drawApple(ctx, 9, 1); ctx.restore();
      ctx.restore();
      ctx.save(); ctx.translate(0, 62); ctx.rotate(-Math.PI / 2); ctx.scale(0.45, 0.45); ctx.translate(-30, 0); drawKnife(ctx, false); ctx.restore();
    },
  };
})();
