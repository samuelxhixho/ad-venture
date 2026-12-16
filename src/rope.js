// SNIP & SNACK scene: swipe across ropes to cut them. Drop the apple into the hero's basket.
'use strict';

const RopeScene = {
  bars: ['#2dd4bf', '#365314'],
  enter(level) {
    this.levelNo = level || 1;
    this.L = RopeLevels.generate(this.levelNo);
    this.S = RopeSim.make(this.L);
    this.acc = 0;
    this.t = 0;
    this.cuts = 0;
    this.trail = [];
    this.last = null;
    this.fx = [];
    this.floats = [];
    this.result = null;
    this.endT = 0;
    this.shown = false;
    this.winT = 0;
    this.sparks = [];
    this.banner = null;
    this.squashT = 0;
    Hud.makeBarButtons(this);
  },

  update(dt, paused) {
    this.t += dt;
    D.updFx(this.fx, dt);
    D.updFloat(this.floats, dt);
    this.banner = Fx.updBanner(this.banner, dt);
    if (this.squashT > 0) this.squashT -= dt * 3;
    for (const p of this.trail) p.a -= dt * 4;
    this.trail = this.trail.filter(p => p.a > 0);
    if (paused) return;
    const S = this.S;
    this.acc += dt;
    let n = 0;
    while (this.acc >= RopeSim.DT && n++ < 8) {
      this.acc -= RopeSim.DT;
      RopeSim.step(S);
      // ball trail
      if (n === 1 && S.t > 0 && !S.result && Math.hypot(S.ball.x - S.ball.px, S.ball.y - S.ball.py) > 3) {
        this.sparks.push({ x: S.ball.x, y: S.ball.y, a: 0.5 });
      }
    }
    if (this.acc > RopeSim.DT * 8) this.acc = 0;
    for (const p of this.sparks) p.a -= dt * 2.5;
    this.sparks = this.sparks.filter(p => p.a > 0);
    for (const e of S.events.splice(0)) {
      if (e.type === 'bump') {
        Sfx.limited('rbump', 70, () => Sfx.tone(260 + Math.min(300, e.s * 40), 0.07, 'triangle', 0.09));
        D.burst(this.fx, e.x, e.y, '#fde68a', 4, 120, 3);
        this.squashT = 1;
      }
    }
    if (S.result && !this.result) {
      this.result = S.result;
      const b = S.ball;
      if (S.result === 'win') {
        Sfx.win();
        Fx.confetti(this.fx, b.x, b.y - 10, 60, 560);
        Fx.stars(this.fx, b.x, b.y - 10, 10);
        Game.shake(6, 0.3);
        this.banner = Fx.banner('YUM!', '#ffd23f', 330, 1.4);
      } else {
        Sfx.hurt();
        Game.shake(10, 0.3);
        D.burst(this.fx, b.x, Math.min(b.y, 880), '#ef4444', 24, 300, 5);
        this.banner = Fx.banner(S.why === 'spikes' ? 'OUCH!' : S.why === 'bomb' ? 'BOOM!' : S.why === 'stuck' ? 'STUCK!' : 'MISSED!', '#ff4d6d', 330, 1.3);
      }
    }
    if (this.result) {
      this.winT += dt;
      this.endT += dt;
      if (this.endT > (this.result === 'win' ? 1 : 1.2) && !this.shown) this.finish();
    }
  },

  reason() {
    const w = this.S.why;
    if (w === 'spikes') return 'Ouch! The apple hit the spikes.';
    if (w === 'bomb') return 'Boom! Stay away from bombs.';
    if (w === 'stuck') return 'The apple got stuck. Try a different order.';
    return 'The apple missed the basket.';
  },

  hint() {
    if (this.result) return null;
    const sol = this.L.sol.slice().sort((a, b) => a[1] - b[1]);
    for (const [i] of sol) if (!this.S.ropes[i].cut) return { rope: i };
    return null;
  },

  finish() {
    this.shown = true;
    const win = this.result === 'win';
    const extra = this.cuts - this.L.min;
    const stars = win ? (extra <= 0 ? 3 : extra === 1 ? 2 : 1) : 0;
    const reward = Math.floor((30 + this.levelNo * 7) * (1 + stars * 0.4) * Save.incomeMult());
    if (win) {
      Save.data.stars = Save.data.stars || {};
      Save.data.stars['rope' + this.levelNo] = Math.max(Save.data.stars['rope' + this.levelNo] || 0, stars);
    }
    Game.show(Result, {
      win, mode: 'rope', level: this.levelNo, reward, scene: RopeScene, stars,
      reason: this.reason(),
      stats: win ? [['Cuts', String(this.cuts)]] : null,
    });
  },

  // ---------- drawing ----------
  draw(ctx) {
    const S = this.S, L = this.L;
    D.bg(ctx, '#2dd4bf', '#115e59');
    // soft sunbeams and a hanging-gardens look: diagonal light stripes, grass with tufts
    Fx.stripes(ctx, 'rgba(255,255,255,0.05)', 70, this.t);
    const gg = ctx.createLinearGradient(0, 900, 0, 960);
    gg.addColorStop(0, '#65a30d'); gg.addColorStop(1, '#365314');
    ctx.fillStyle = gg;
    ctx.fillRect(0, 900, W, 60);
    ctx.fillStyle = '#a3e635';
    ctx.fillRect(0, 900, W, 8);
    ctx.fillStyle = '#84cc16';
    for (let x = 6; x < W; x += 22) { ctx.beginPath(); ctx.moveTo(x, 900); ctx.lineTo(x + 4, 891 - (x % 3) * 2); ctx.lineTo(x + 8, 900); ctx.fill(); }
    // spikes
    for (const h of L.spikes) this.drawSpikes(ctx, h);
    // ramps and pegs
    for (let i = 2; i < L.segs.length; i++) this.drawPlank(ctx, L.segs[i]);
    for (const c of L.pegs) {
      Fx.ball(ctx, c[0], c[1], c[2], '#64748b', c[1] + c[2] + 4);
    }
    for (const b of L.bombs) this.drawBomb(ctx, b);
    this.drawBasket(ctx);
    // anchors + ropes
    for (const r of S.dangling) this.drawRope(ctx, r.pts, Math.max(0, 1 - r.age / 1.2));
    for (const r of S.ropes) {
      if (r.cut) continue;
      this.drawRope(ctx, r.pts, 1);
      const a = r.pts[0];
      ctx.fillStyle = '#64748b'; ctx.beginPath(); ctx.arc(a.x, a.y, 9, 0, 7); ctx.fill();
      ctx.fillStyle = '#cbd5e1'; ctx.beginPath(); ctx.arc(a.x - 2, a.y - 2, 4, 0, 7); ctx.fill();
    }
    for (const p of this.sparks) {
      ctx.globalAlpha = Math.max(0, p.a) * 0.5;
      ctx.fillStyle = '#fca5a5';
      ctx.beginPath(); ctx.arc(p.x, p.y, 8 * p.a + 3, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.drawApple(ctx, S.ball.x, S.ball.y);
    // hint
    if (this.hintT > 0 && this.hintData && !this.result) {
      const r = S.ropes[this.hintData.rope];
      if (r && !r.cut) {
        const m = r.pts[Math.floor(r.pts.length / 2)];
        Hud.hintRing(ctx, m.x, m.y, 30);
        D.text(ctx, 'CUT!', m.x, m.y - 50, 22, '#fde047');
      }
    }
    // swipe trail
    if (this.trail.length > 1) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let i = 1; i < this.trail.length; i++) {
        const p = this.trail[i - 1], q = this.trail[i];
        ctx.globalAlpha = Math.max(0, q.a);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 5 * Math.max(0.3, q.a);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    D.drawFx(ctx, this.fx);
    D.drawFloat(ctx, this.floats);
    Hud.bar(ctx, this, 'Level ' + this.levelNo);
    Fx.infoPill(ctx, '✂ ' + this.cuts + '  (par ' + this.L.min + ')', W - 110, 114, 20, { minW: 170, color: this.cuts > this.L.min ? '#fca5a5' : '#fff' });
    Fx.drawBanner(ctx, this.banner);
    if (this.levelNo <= 2 && this.cuts === 0 && !this.result) {
      Fx.infoPill(ctx, 'Swipe across the rope to cut it!', W / 2, 168, 20, { minW: 380 });
      const a = S.ropes[this.hintRope || 0].pts, m = a[Math.floor(a.length / 2)];
      Fx.finger(ctx, m.x - 50, m.y + 14, m.x + 50, m.y - 14);
    }
  },

  drawRope(ctx, pts, alpha) {
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const path = () => { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y); ctx.stroke(); };
    ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = 8; ctx.save(); ctx.translate(2, 3); path(); ctx.restore();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 7; path();
    ctx.strokeStyle = '#d6a15b'; ctx.lineWidth = 4; path();
    ctx.strokeStyle = 'rgba(120,53,15,0.55)'; ctx.lineWidth = 4; ctx.setLineDash([3, 6]); path(); ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  },
  drawPlank(ctx, s) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#713f12'; ctx.lineWidth = 16;
    ctx.beginPath(); ctx.moveTo(s[0], s[1] + 2); ctx.lineTo(s[2], s[3] + 2); ctx.stroke();
    ctx.strokeStyle = '#d97706'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[2], s[3]); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(s[0], s[1] - 3); ctx.lineTo(s[2], s[3] - 3); ctx.stroke();
  },
  drawSpikes(ctx, h) {
    const n = Math.max(3, Math.round(h[2] / 22)), w = h[2] / n;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath(); ctx.moveTo(h[0] + i * w, 900); ctx.lineTo(h[0] + i * w + w / 2, h[1]); ctx.lineTo(h[0] + (i + 1) * w, 900); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.moveTo(h[0] + i * w + w * 0.25, 900 - 14); ctx.lineTo(h[0] + i * w + w / 2, h[1]); ctx.lineTo(h[0] + i * w + w * 0.75, 900 - 14); ctx.closePath(); ctx.fill();
    }
  },
  drawBomb(ctx, b) {
    const k = 1 + Math.sin(this.t * 6) * 0.04;
    ctx.save(); ctx.translate(b[0], b[1]); ctx.scale(k, k);
    ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(0, 0, b[2], 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(-6, -6, 5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#a16207'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(4, -b[2] + 2); ctx.quadraticCurveTo(10, -b[2] - 8, 16, -b[2] - 6); ctx.stroke();
    ctx.fillStyle = Math.sin(this.t * 20) > 0 ? '#fde047' : '#f97316';
    ctx.beginPath(); ctx.arc(17, -b[2] - 7, 5, 0, 7); ctx.fill();
    ctx.restore();
  },
  drawBasket(ctx) {
    const L = this.L, gx = L.goal[0] + L.goal[2] / 2;
    // hero beside the basket, on the roomier side
    const side = gx > W / 2 ? -1 : 1;
    const win = this.result === 'win';
    D.hero(ctx, gx + side * 105, 900, 1.15, Save.skin(), {
      happy: win, cheer: win && Math.sin(this.t * 8) > 0, bob: win ? -Math.abs(Math.sin(this.t * 9)) * 12 : 0,
      scared: !win && !this.result && this.S.ball.y > 500, dead: this.result === 'lose', flip: side < 0,
    });
    // basket
    const bk = ctx.createLinearGradient(0, 805, 0, 900);
    bk.addColorStop(0, '#c2701a'); bk.addColorStop(1, '#78350f');
    ctx.fillStyle = bk;
    D.rr(ctx, gx - 62, 805, 124, 95, 10); ctx.fill();
    ctx.fillStyle = '#451a03';
    D.rr(ctx, gx - 50, 815, 100, 85, 6); ctx.fill();
    ctx.strokeStyle = '#b45309'; ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(gx - 62, 830 + i * 20); ctx.lineTo(gx + 62, 830 + i * 20); ctx.stroke(); }
    ctx.fillStyle = '#facc15';
    D.rr(ctx, gx - 66, 801, 132, 10, 5); ctx.fill();
  },
  drawApple(ctx, x, y) {
    const R = RopeSim.BALL_R;
    const sp = Math.hypot(this.S.ball.x - this.S.ball.px, this.S.ball.y - this.S.ball.py);
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(2, 4, R, R, 0, 0, 7); ctx.fill();
    const sq = Fx.squash(this.squashT, 0.15);
    ctx.scale(sq[0], sq[1]);
    const ag = ctx.createRadialGradient(-R * 0.35, -R * 0.4, 2, 0, 0, R);
    ag.addColorStop(0, '#fb7185'); ag.addColorStop(0.5, '#dc2626'); ag.addColorStop(1, '#991b1b');
    ctx.fillStyle = ag; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#7f1d1d'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(-6, -7, 4, 3, -0.6, 0, 7); ctx.fill();
    ctx.strokeStyle = '#78350f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -R + 2); ctx.lineTo(2, -R - 5); ctx.stroke();
    ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.ellipse(7, -R - 3, 7, 3.5, -0.4, 0, 7); ctx.fill();
    // face: eyes get wide when moving fast
    ctx.fillStyle = '#fff';
    const e = sp > 4 ? 4.5 : 3.5;
    ctx.beginPath(); ctx.arc(-5, 0, e, 0, 7); ctx.arc(5, 0, e, 0, 7); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(-5, 1, 1.8, 0, 7); ctx.arc(5, 1, 1.8, 0, 7); ctx.fill();
    ctx.restore();
  },

  // ---------- input ----------
  cutAt(ax, ay, bx, by) {
    const hit = RopeSim.swipe(this.S, ax, ay, bx, by, 20);
    for (const i of hit) {
      if (RopeSim.cut(this.S, i)) {
        this.cuts++;
        const m = this.S.events.pop();
        Sfx.noise(0.06, 0.12); Sfx.tone(1500, 0.05, 'square', 0.07, -600);
        buzz(25);
        if (m) {
          D.burst(this.fx, m.x, m.y, '#d6a15b', 10, 220, 4);
          D.floater(this.floats, m.x, m.y - 20, 'SNIP!', '#fff', 22);
        }
      }
    }
  },
  down(x, y) {
    if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'rope'); return; }
    if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(RopeScene, this.levelNo); return; }
    if (Hud.tryHint(this, x, y)) return;
    if (this.result) return;
    this.last = [x, y];
    this.trail = [{ x, y, a: 1 }];
    this.cutAt(x, y, x, y);
  },
  move(x, y) {
    if (!this.last || this.result) return;
    this.cutAt(this.last[0], this.last[1], x, y);
    this.trail.push({ x, y, a: 1 });
    this.last = [x, y];
  },
  up() { this.last = null; },
  key(k) {
    if (k === 'r' || k === 'R') Game.go(RopeScene, this.levelNo);
    if (k === 'Escape') Game.go(ModeHub, 'rope');
  },
};
