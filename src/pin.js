// PIN RESCUE scene: draws PinSim and handles taps.
'use strict';

const PinScene = {
  bars: ['#2a2150', '#14102b'],
  classicBars: ['#2a2150', '#14102b'],
  enter(level) {
    this.levelNo = level || 1;
    // every 3rd level is a water/lava/stone puzzle (Pin2Levels), the rest are the classic gold levels
    this.water = Pin2Levels.isWater(this.levelNo);
    this.level = this.water ? Pin2Levels.get(Pin2Levels.waterIndex(this.levelNo)) : PinLevels.get(Pin2Levels.pinIndex(this.levelNo));
    this.bars = this.water ? PinWater.bars : PinScene.classicBars;
    this.S = PinSim.create(this.level, { mirror: this.level.mirror });
    this.fx = [];
    this.floats = [];
    this.t = 0;
    this.endT = 0;
    this.done = false;
    this.stuckT = 0;
    this.pullOrder = [];
    this.banner = null;
    this.celebrated = false;
    this.tagline = this.levelNo > 1 && this.levelNo % 3 === 0 ? AD_TAGLINES[this.levelNo % AD_TAGLINES.length] : '';
    Hud.makeBarButtons(this);
    this.bricks = this.makeBricks();
  },

  makeBricks() {
    const r = U.rng(this.levelNo * 31 + 5);
    const out = [];
    for (let y = 90; y < H; y += 34) {
      const off = (y / 34) % 2 ? 0 : 35;
      for (let x = -35 + off; x < W; x += 70) {
        out.push({ x, y, s: 0.85 + r() * 0.3 });
      }
    }
    return out;
  },

  update(dt, paused) {
    this.t += dt;
    D.updFx(this.fx, dt);
    D.updFloat(this.floats, dt);
    this.banner = Fx.updBanner(this.banner, dt);
    if (paused) return;
    const S = this.S;
    PinSim.step(S, dt);
    for (const e of PinSim.drainEvents(S)) this.onEvent(e);
    const pinsLeft = S.pins.some(p => p.state === 'in');
    if (!S.result && !pinsLeft && S.calmT > 0.5) this.stuckT += dt;
    if (!S.result && pinsLeft) this.stuckT = 0;
    if (S.result === 'win' && !this.celebrated) {
      this.celebrated = true;
      this.banner = Fx.banner('RESCUED!', '#7cf0a0', 380, 1.3);
      Fx.confetti(this.fx, S.hero.x, S.hero.y - 60, 60, 600);
      Fx.stars(this.fx, S.hero.x, S.hero.y - 60, 8);
      Game.shake(5, 0.25);
    }
    if (S.result && !this.done) {
      this.endT += dt;
      if (this.endT > (S.result === 'win' ? 0.6 : 0.3)) this.finish();
    }
  },

  onEvent(e) {
    if (this.water && PinWater.onEvent(this, e)) return;
    switch (e.type) {
      case 'pull': Sfx.pin(); D.burst(this.fx, e.x, e.y, '#e5e7eb', 6, 150, 4); Fx.ring(this.fx, e.x, e.y, '#fff', 30); break;
      case 'coin':
        Sfx.coin();
        D.burst(this.fx, e.x, e.y, '#ffd23f', 3, 160, 4);
        if (this.S.hero.gold === this.S.need) {
          D.floater(this.floats, this.S.hero.x, this.S.hero.y - 120, 'ENOUGH!', '#7cf0a0', 32);
        }
        break;
      case 'steam':
        Sfx.hiss();
        this.fx.push({ x: e.x, y: e.y, vx: (Math.random() - 0.5) * 40, vy: -120, life: 0.8, t: 0, color: 'rgba(230,230,240,0.7)', size: 12 });
        break;
      case 'crumble': Sfx.thud(); D.burst(this.fx, e.x, e.y, '#9ca3af', 4, 180, 4); break;
      case 'splash': D.burst(this.fx, e.x, e.y, '#60a5fa', 4, 180, 3.5); break;
      case 'enemyDie':
        Sfx.hurt();
        D.burst(this.fx, e.x, e.y, '#4ade80', 16, 300, 6);
        D.floater(this.floats, e.x, e.y - 40, 'TOASTED!', '#ff9f1c', 28);
        Game.shake(6, 0.2);
        break;
      case 'heroDie':
        Sfx.hurt();
        Game.shake(12, 0.4);
        D.burst(this.fx, e.x, e.y, e.cause === 'lava' ? '#ff6b1a' : '#ff2d55', 20, 320, 6);
        this.banner = Fx.banner(e.cause === 'lava' ? 'OUCH!' : 'BONK!', '#ff4d6d', 380, 1.2);
        break;
    }
  },

  hint() {
    const S = this.S;
    if (S.result) return null;
    const pulled = this.pullOrder || [];
    for (const seq of this.level.win || []) {
      if (pulled.every((id, i) => seq[i] === id) && seq.length > pulled.length) return { pin: seq[pulled.length] };
    }
    return null;
  },

  finish() {
    this.done = true;
    const S = this.S;
    const win = S.result === 'win';
    const reward = Math.floor((40 + this.levelNo * 8 + S.hero.gold) * Save.incomeMult());
    // stars: how much of the gold you grabbed (goblin-only levels always 3)
    const ratio = S.goldTotal ? S.hero.gold / S.goldTotal : 1;
    const stars = !win ? 0 : this.water ? PinWater.stars(S) : ratio >= 0.85 || !S.goldTotal ? 3 : ratio >= 0.6 ? 2 : 1;
    if (win) {
      Save.data.stars = Save.data.stars || {};
      Save.data.stars['pin' + this.levelNo] = Math.max(Save.data.stars['pin' + this.levelNo] || 0, stars);
    }
    Game.show(Result, {
      win, mode: 'pin', level: this.levelNo, reward, scene: PinScene, stars,
      reason: S.reason,
      stats: win ? [[this.water && S.collect === 'water' ? 'Water collected' : this.water ? 'Gold collected' : 'Gold grabbed', S.hero.gold + ' / ' + S.goldTotal]] : null,
    });
  },

  draw(ctx) {
    const S = this.S;
    // dungeon background
    D.bg(ctx, '#2a2150', '#14102b');
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (const b of this.bricks) {
      D.rr(ctx, b.x + 2, b.y + 2, 66 * b.s, 30, 5);
      ctx.fill();
    }
    // torches
    for (const tx of [20, W - 20]) {
      const fl = Math.sin(this.t * 13 + tx) * 3;
      const g = ctx.createRadialGradient(tx, 120, 2, tx, 120, 70);
      g.addColorStop(0, 'rgba(255,170,60,0.35)');
      g.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = g;
      ctx.fillRect(tx - 70, 50, 140, 140);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.ellipse(tx, 112 + fl * 0.3, 6, 11 + fl, 0, 0, 7); ctx.fill();
    }

    this.drawParticles(ctx, S);

    // walls
    ctx.lineCap = 'round';
    for (const w of S.walls) {
      ctx.strokeStyle = '#1b1535';
      ctx.lineWidth = w.t + 6;
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
    }
    for (const w of S.walls) {
      ctx.strokeStyle = '#7c6bb5';
      ctx.lineWidth = w.t;
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1); ctx.lineTo(w.x2, w.y2); ctx.stroke();
    }
    for (const w of S.walls) {
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(w.x1, w.y1 - 3); ctx.lineTo(w.x2, w.y2 - 3); ctx.stroke();
    }

    // pins
    for (const p of S.pins) {
      if (p.state === 'gone') continue;
      this.drawPin(ctx, p);
    }

    // characters
    const h = S.hero;
    const sk = Save.skin();
    const scared = !h.dead && (S.parts.some(p => p.type === 'lava' && Math.abs(p.x - h.x) < 90 && p.y < h.y && p.y > h.y - 260) ||
      S.enemies.some(e => e.alive && PinSim.canReach(S, e)));
    D.hero(ctx, h.x, h.y, 0.85, sk, {
      dead: h.dead, scared, happy: !h.dead && S.result === 'win',
      cheer: S.result === 'win' && Math.sin(this.t * 10) > 0,
      bob: S.result === 'win' ? -Math.abs(Math.sin(this.t * 10)) * 8 : Math.sin(this.t * 3) * 1.5,
    });
    if (h.dead && h.cause === 'lava') {
      ctx.fillStyle = 'rgba(40,20,10,0.5)';
      ctx.beginPath(); ctx.ellipse(h.x, h.y - 30, 22, 36, 0, 0, 7); ctx.fill();
    }
    for (const e of S.enemies) {
      if (!e.alive && e.deadT > 0.6) continue;
      ctx.globalAlpha = e.alive ? 1 : 1 - e.deadT / 0.6;
      const reach = e.alive && PinSim.canReach(S, e);
      D.goblin(ctx, e.x, e.y, 0.9, {
        flip: e.dir < 0, dead: !e.alive,
        walk: reach ? this.t * 14 : 0,
        swing: e.attackT > 0 ? -0.5 + Math.sin(this.t * 20) * 1.2 : -0.5 + Math.sin(this.t * 2) * 0.1,
      });
      ctx.globalAlpha = 1;
    }

    if (this.hintT > 0 && this.hintData) {
      const p = S.pins[this.hintData.pin];
      if (p && p.state === 'in') Hud.hintRing(ctx, p.x2 + p.dx * 15, p.y2 + p.dy * 15, 26);
    }
    D.drawFx(ctx, this.fx);
    D.drawFloat(ctx, this.floats);

    // HUD
    Hud.bar(ctx, this, 'Level ' + this.levelNo);
    this.drawGoal(ctx, S);
    if (this.tagline && this.t < 4) Hud.adBanner(ctx, this.tagline, 175, this.t);
    if (this.t < 5 && this.level.hint && !S.pins.some(p => p.state !== 'in')) {
      ctx.globalAlpha = Math.min(1, (5 - this.t) * 2);
      Fx.infoPill(ctx, this.level.hint, W / 2, 922, 20, { minW: 340 });
      ctx.globalAlpha = 1;
      if (this.levelNo === 1) this.drawHand(ctx, S);
    }
    if (this.stuckT > 1.5) Fx.infoPill(ctx, 'Stuck? Tap  ↻  to retry', W / 2, 922, 20, { minW: 320, tint: 'rgba(255,210,63,0.85)', bottom: 'rgba(240,140,20,0.9)', color: '#3b2a00' });
    Fx.drawBanner(ctx, this.banner);
  },

  drawGoal(ctx, S) {
    const y = 108;
    Fx.pill(ctx, 20, y - 20, W - 40, 40, { tint: 'rgba(30,20,90,0.6)', bottom: 'rgba(10,6,40,0.7)' });
    const kills = S.enemies.length;
    const alive = S.enemies.filter(e => e.alive).length;
    let label = this.level.name;
    D.text(ctx, label, 36, y + 1, 18, '#c4b5fd', 'left', null, 800);
    let x = W - 36;
    if (S.goal !== 'kill') {
      const k = Math.min(1, S.hero.gold / S.need);
      const bw = 130;
      Fx.bar(ctx, x - bw, y - 11, bw, 22, k, k >= 1 ? '#34c759' : '#ffd23f', `${S.hero.gold}/${S.need}`);
      D.coin(ctx, x - bw - 16, y, 11);
      x -= bw + 40;
    }
    if (kills) {
      D.text(ctx, `${kills - alive}/${kills}`, x, y + 1, 18, alive ? '#fca5a5' : '#7cf0a0', 'right');
      ctx.save();
      ctx.translate(x - 52, y + 13);
      D.goblin(ctx, 0, 0, 0.42, {});
      ctx.restore();
    }
  },

  drawHand(ctx, S) {
    const p = S.pins.find(q => q.state === 'in');
    if (!p) return;
    Fx.finger(ctx, Math.min(W - 30, p.x2 + p.dx * 15) - 12, p.y2 + p.dy * 15);
  },

  drawPin(ctx, p) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = p.t + 4;
    ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
    const g = ctx.createLinearGradient(p.x1 - p.dy * 6, p.y1 + p.dx * 6, p.x1 + p.dy * 6, p.y1 - p.dx * 6);
    g.addColorStop(0, '#f4f4f5');
    g.addColorStop(0.5, '#d4d4d8');
    g.addColorStop(1, '#a1a1aa');
    ctx.strokeStyle = g;
    ctx.lineWidth = p.t;
    ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
    // handle ring
    const hx = p.x2 + p.dx * 15, hy = p.y2 + p.dy * 15;
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#3f3f46';
    ctx.beginPath(); ctx.arc(hx, hy, 15, 0, 7); ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#facc15';
    ctx.beginPath(); ctx.arc(hx, hy, 15, 0, 7); ctx.stroke();
  },

  drawParticles(ctx, S) {
    const R = PinSim.R;
    const groups = { water: [], lava: [], stone: [], gold: [] };
    for (const p of S.parts) groups[p.type].push(p);
    // liquids: draw a soft under-layer so blobs merge
    const blob = (list, under, top, rU, rT) => {
      if (!list.length) return;
      ctx.fillStyle = under;
      ctx.beginPath();
      for (const p of list) { ctx.moveTo(p.x + rU, p.y); ctx.arc(p.x, p.y, rU, 0, 7); }
      ctx.fill();
      ctx.fillStyle = top;
      ctx.beginPath();
      for (const p of list) { ctx.moveTo(p.x + rT, p.y - 1); ctx.arc(p.x, p.y - 1, rT, 0, 7); }
      ctx.fill();
    };
    blob(groups.water, '#1d4ed8', '#3b82f6', R + 3, R);
    // lava glow
    if (groups.lava.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = 'rgba(255,90,20,0.10)';
      ctx.beginPath();
      for (const p of groups.lava) { ctx.moveTo(p.x + R * 2.4, p.y); ctx.arc(p.x, p.y, R * 2.4, 0, 7); }
      ctx.fill();
      ctx.restore();
    }
    const flick = Math.sin(this.t * 8) * 0.5;
    blob(groups.lava, '#c2410c', '#f97316', R + 3, R + flick);
    if (groups.lava.length) {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      for (let i = 0; i < groups.lava.length; i += 3) {
        const p = groups.lava[i];
        ctx.moveTo(p.x + 2.5, p.y - 2); ctx.arc(p.x, p.y - 2, 2.5, 0, 7);
      }
      ctx.fill();
    }
    blob(groups.stone, '#4b5563', '#9ca3af', R + 1.5, R - 0.5);
    // gold coins
    if (groups.gold.length) {
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      for (const p of groups.gold) { ctx.moveTo(p.x + R + 0.5, p.y); ctx.arc(p.x, p.y, R + 0.5, 0, 7); }
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      for (const p of groups.gold) { ctx.moveTo(p.x + R - 1.5, p.y - 1); ctx.arc(p.x, p.y - 1, R - 1.5, 0, 7); }
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      for (const p of groups.gold) { ctx.moveTo(p.x - 1, p.y - 3); ctx.arc(p.x - 2, p.y - 3, 2, 0, 7); }
      ctx.fill();
    }
  },

  down(x, y) {
    if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'pin'); return; }
    if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(PinScene, this.levelNo); return; }
    if (Hud.tryHint(this, x, y)) return;
    const id = PinSim.pinAt(this.S, x, y);
    if (id >= 0 && PinSim.pull(this.S, id)) {
      this.pullOrder = (this.pullOrder || []).concat([id]);
      this.hintT = 0;
    }
  },
  key(k) {
    if (k === 'r' || k === 'R') Game.go(PinScene, this.levelNo);
    if (k === 'Escape') Game.go(ModeHub, 'pin');
  },
};
