// GATE RUSH: steer a crowd through math gates, fight squads and a boss, climb the bonus stairs.
'use strict';

const RunnerScene = (() => {
  const F = 247, HZ = 300, CAMH = 334, CAM_BACK = 190;
  const ROAD = 160;
  const SPEED = 300;
  const MAXV = 140; // max drawn units

  function spiral(i, spread) {
    const a = i * 2.39996;
    const r = spread * Math.sqrt(i);
    return [Math.cos(a) * r, Math.sin(a) * r * 0.75];
  }

  return {
    bars: ['#5ec8ff', '#3f9f3a'],
    enter(level) {
      this.levelNo = level || 1;
      const start = 5 + Save.data.upgrades.crowd * 2;
      this.L = RunnerGen.generate(this.levelNo, start);
      this.items = this.L.items.map(it => Object.assign({ done: false }, it));
      this.squads = this.items.filter(i => i.type === 'squad');
      for (const s of this.squads) { s.left = s.n; s.units = []; this.syncSquad(s); }
      this.N = start;
      this.x = 0;
      this.z = 0;
      this.h = 0; // height (stairs)
      this.units = [];
      this.syncUnits();
      for (const u of this.units) { u.ox = u.tx; u.oz = u.tz; }
      this.phase = 'intro';
      this.t = 0;
      this.fx = [];
      this.floats = [];
      this.battle = null;
      this.tick = 0;
      const BOSSES = [
        { name: 'GOBLIN KING', color: '#a855f7' }, { name: 'SWAMP OGRE', color: '#65a30d' },
        { name: 'FIRE BRUTE', color: '#ea580c' }, { name: 'ICE TITAN', color: '#38bdf8' }, { name: 'SHADOW LORD', color: '#334155' },
      ];
      const bt = BOSSES[(this.levelNo - 1) % BOSSES.length];
      this.boss = { hp: this.L.bossHp, max: this.L.bossHp, z: this.L.bossZ, hit: 0, dead: false, deadT: 0, name: bt.name, color: bt.color };
      this.steps = [];
      for (let i = 0; i < 20; i++) {
        this.steps.push({ z: this.L.stairsZ + i * 46, h: (i + 1) * 14, mult: +(1 + (i + 1) * 0.1).toFixed(1) });
      }
      this.stepIdx = -1;
      this.mult = 1;
      this.dragging = false;
      this.keys = {};
      this.endT = 0;
      this.result = null;
      this.shownResult = false;
      this.stairsN = 0;
      this.banner = null;
      this.reason = '';
      Hud.makeBarButtons(this);
      this.decor = [];
      const r = U.rng(this.levelNo * 101);
      for (let z = 0; z < this.L.stairsZ + 1500; z += 90) {
        for (const side of [-1, 1]) {
          if (r() < 0.55) this.decor.push({ x: side * (210 + r() * 160), z: z + r() * 60, kind: r() < 0.7 ? 'tree' : 'rock', s: 0.8 + r() * 0.5 });
        }
      }
    },

    camZ() { return this.z - CAM_BACK; },

    proj(x, z, h = 0) {
      const dz = z - this.camZ();
      if (dz < 20) return null;
      const s = F / dz;
      return { x: W / 2 + (x - this.camX) * s, y: HZ + (CAMH + this.camH - h) * s, s };
    },

    crowdSpread() { return 7.5; },
    crowdRadius() { return this.crowdSpread() * Math.sqrt(Math.min(this.N, MAXV)) + 10; },

    syncUnits() {
      const V = Math.min(Math.max(0, this.N), MAXV);
      while (this.units.length < V) {
        const a = Math.random() * 6.28;
        this.units.push({ ox: Math.cos(a) * 5, oz: Math.sin(a) * 5, tx: 0, tz: 0, ph: Math.random() * 6.28 });
      }
      while (this.units.length > V) {
        const u = this.units.pop();
        const p = this.proj(this.x + u.ox, this.z + u.oz, this.h);
        if (p) D.burst(this.fx, p.x, p.y - 12 * p.s, Save.skin().body, 4, 160, 4);
      }
      const sp = this.crowdSpread();
      this.units.forEach((u, i) => { const [a, b] = spiral(i, sp); u.tx = a; u.tz = b; });
    },

    syncSquad(s) {
      const V = Math.min(Math.max(0, s.left), MAXV);
      while (s.units.length < V) s.units.push({ ph: Math.random() * 6.28 });
      while (s.units.length > V) {
        s.units.pop();
        const p = this.proj(0, s.z, 0);
        if (p) D.burst(this.fx, p.x + (Math.random() - 0.5) * 60 * p.s, p.y - 12 * p.s, '#ef4444', 3, 140, 4);
      }
      s.units.forEach((u, i) => { const [a, b] = spiral(i, 7.5); u.x = a; u.z = b; });
    },

    setN(n, why) {
      const before = this.N;
      this.N = Math.max(0, Math.floor(n));
      this.syncUnits();
      if (this.N <= 0 && !this.result) this.lose(why || 'Your crowd is gone!');
      return this.N - before;
    },

    update(dt, paused) {
      this.t += dt;
      D.updFx(this.fx, dt);
      D.updFloat(this.floats, dt);
      this.banner = Fx.updBanner(this.banner, dt);
      if (paused) return;
      if (this.result) {
        this.endT += dt;
        if (this.endT > 1.2 && !this.shownResult) this.finish();
      }
      // steering
      const kx = (this.keys.ArrowRight || this.keys.d ? 1 : 0) - (this.keys.ArrowLeft || this.keys.a ? 1 : 0);
      if (kx) this.x += kx * 320 * dt;
      const lim = ROAD - Math.min(this.crowdRadius(), 70);
      this.x = U.clamp(this.x, -lim, lim);

      if (this.phase === 'run') this.updateRun(dt);
      else if (this.phase === 'battle') this.updateBattle(dt);
      else if (this.phase === 'boss') this.updateBoss(dt);
      else if (this.phase === 'stairs') this.updateStairs(dt);

      // unit formation easing; squeeze sideways before a gap wall
      const k = Math.min(1, dt * 8);
      let squeeze = 1;
      for (const it of this.items) {
        if (it.type !== 'gapwall') continue;
        const dz = it.z - this.z;
        if (dz > -40 && dz < 220) {
          const half = this.crowdSpread() * Math.sqrt(Math.max(1, this.units.length));
          squeeze = Math.min(squeeze, U.clamp((it.gap / 2 - 16) / Math.max(1, half), 0.2, 1));
        }
      }
      for (const u of this.units) {
        let tx = u.tx * squeeze, tz = u.tz * (squeeze < 1 ? 1 + (1 - squeeze) * 0.8 : 1);
        if (this.phase === 'battle' && this.battle) tz += 25; // lean forward into the fight
        u.ox += (tx - u.ox) * k;
        u.oz += (tz - u.oz) * k;
        u.ph += dt * 14;
      }
      if (this.boss.dead) this.boss.deadT += dt;
      if (this.boss.hit > 0) this.boss.hit -= dt;
      // camera
      this.camX = (this.camX || 0) + ((this.x * 0.35) - (this.camX || 0)) * Math.min(1, dt * 4);
      this.camH = (this.camH || 0) + (this.h - (this.camH || 0)) * Math.min(1, dt * 4);
    },

    updateRun(dt) {
      this.z += SPEED * dt;
      const rad = this.crowdRadius();
      for (const it of this.items) {
        if (it.done) continue;
        if (it.type === 'gates' && this.z >= it.z) {
          it.done = true;
          const g = this.x < 0 ? it.left : it.right;
          it.picked = this.x < 0 ? 'left' : 'right';
          const before = this.N;
          const after = RunnerGen.apply(g, before);
          Sfx.gate(after >= before);
          const p = this.proj(this.x, this.z, 0);
          const d = after - before;
          D.floater(this.floats, p ? p.x : W / 2, p ? p.y - 140 : 500, (d >= 0 ? '+' : '') + U.fmt(d), d >= 0 ? '#7cf0a0' : '#ff6b6b', 40);
          if (d < 0) Game.shake(5, 0.15);
          this.setN(after, 'Bad gate! Nobody left.');
        } else if (it.type === 'squad' && this.z + rad * 0.6 >= it.z - this.squadRadius(it) - 10) {
          it.done = true;
          this.phase = 'battle';
          this.battle = it;
          this.tick = 0;
        } else if (it.type === 'saw') {
          this.sawHits(it, dt);
          if (this.z > it.z + 120) it.done = true;
        } else if (it.type === 'gapwall') {
          this.wallHits(it);
          if (this.z > it.z + 120) it.done = true;
        } else if (it.type === 'recruits') {
          if (this.z >= it.z - 10) {
            it.done = true;
            if (Math.abs(this.x - it.x) < this.crowdRadius() * 0.7 + 34) {
              this.setN(this.N + it.n);
              it.joined = true;
              Sfx.gate(true);
              const p = this.proj(it.x, it.z, 0);
              D.floater(this.floats, p ? p.x : W / 2, p ? p.y - 100 : 500, '+' + it.n + ' joined!', '#e5e7eb', 30);
            }
          }
        }
      }
      if (this.z >= this.boss.z - 120 - this.crowdRadius() * 0.6) {
        this.phase = 'boss';
        this.tick = 0;
      }
    },

    squadRadius(s) { return 7.5 * Math.sqrt(Math.min(s.left, MAXV)) + 10; },

    sawX(it) { return Math.sin(this.t * it.speed + it.phase) * it.amp; },

    sawHits(it, dt) {
      const sx = this.sawX(it);
      const per = this.N / Math.max(1, this.units.length);
      let killed = 0;
      for (let i = this.units.length - 1; i >= 0; i--) {
        const u = this.units[i];
        const wz = this.z + u.oz, wx = this.x + u.ox;
        if (Math.abs(wz - it.z) < 14 && Math.abs(wx - sx) < 34) {
          killed++;
          const p = this.proj(wx, wz, 0);
          if (p) D.burst(this.fx, p.x, p.y - 10 * p.s, '#ff2d55', 6, 200, 4);
          this.units.splice(i, 1);
        }
      }
      if (killed) {
        Sfx.pop();
        this.N = Math.max(0, this.N - Math.max(killed, Math.round(killed * per)));
        this.syncUnits();
        if (this.N <= 0) this.lose('Sliced by the saw!');
      }
    },

    wallHits(it) {
      const per = this.N / Math.max(1, this.units.length);
      let killed = 0;
      for (let i = this.units.length - 1; i >= 0; i--) {
        const u = this.units[i];
        const wz = this.z + u.oz, wx = this.x + u.ox;
        if (Math.abs(wz - it.z) < 10 && Math.abs(wx - it.gx) > it.gap / 2 - 6) {
          killed++;
          const p = this.proj(wx, wz, 0);
          if (p) D.burst(this.fx, p.x, p.y - 10 * p.s, Save.skin().body, 5, 180, 4);
          this.units.splice(i, 1);
        }
      }
      if (killed) {
        Sfx.thud();
        this.N = Math.max(0, this.N - Math.max(killed, Math.round(killed * per)));
        this.syncUnits();
        if (this.N <= 0) this.lose('Splat! Aim for the gap.');
      }
    },

    updateBattle(dt) {
      const s = this.battle;
      this.tick += dt;
      while (this.tick > 0.045 && s.left > 0 && this.N > 0) {
        this.tick -= 0.045;
        const k = Math.max(1, Math.ceil(Math.min(this.N, s.left) / 25));
        s.left -= k;
        this.N -= k;
        Sfx.pop();
        this.syncSquad(s);
        this.syncUnits();
      }
      if (this.N <= 0) { this.lose('Outnumbered!'); return; }
      if (s.left <= 0) {
        s.left = 0;
        this.phase = 'run';
        this.battle = null;
        this.banner = Fx.banner('WIPED THEM!', '#ffd23f', 420, 1.0);
        Fx.ding(1);
      }
    },

    updateBoss(dt) {
      const b = this.boss;
      this.tick += dt;
      // run up to the boss
      if (this.z < b.z - 90) { this.z += SPEED * 0.6 * dt; return; }
      while (this.tick > 0.04 && b.hp > 0 && this.N > 0) {
        this.tick -= 0.04;
        const k = Math.max(1, Math.ceil(Math.min(this.N, b.hp) / 30));
        b.hp -= k;
        this.N -= k;
        b.hit = 0.1;
        Sfx.pop();
        this.syncUnits();
      }
      if (Math.random() < dt * 4) Game.shake(4, 0.1);
      if (this.N <= 0) { this.lose('The boss was too strong!'); return; }
      if (b.hp <= 0 && !b.dead) {
        b.dead = true;
        b.hp = 0;
        Sfx.win();
        Game.shake(14, 0.5);
        const p = this.proj(0, b.z, 60);
        if (p) D.burst(this.fx, p.x, p.y, '#4ade80', 40, 500, 8);
        this.banner = Fx.banner('BOSS DOWN!', '#ffd23f', 380, 1.4);
        Fx.confetti(this.fx, W / 2, 560, 60, 600);
        Fx.stars(this.fx, W / 2, 520, 10);
        this.phase = 'stairs';
        this.stairsN = this.N;
      }
    },

    updateStairs(dt) {
      if (this.N <= 0 || this.stepIdx >= this.steps.length - 1) {
        if (!this.result) this.win();
        return;
      }
      this.z += SPEED * 0.7 * dt;
      this.x += (0 - this.x) * Math.min(1, dt * 3);
      const next = this.steps[this.stepIdx + 1];
      if (this.z >= next.z) {
        this.stepIdx++;
        this.mult = next.mult;
        this.h = next.h;
        const cost = Math.round(this.L.stepCost * (1 + this.stepIdx * 0.5)); // each step costs more
        Sfx.tone(300 + this.stepIdx * 40, 0.08, 'square', 0.07);
        this.N = Math.max(0, this.N - cost);
        if (this.N <= 0) this.N = 0;
        this.syncUnits();
        if (this.N <= 0) this.win();
      }
    },

    win() {
      if (this.result) return;
      this.result = 'win';
      this.phase = 'done';
      this.endT = 0;
    },

    lose(why) {
      if (this.result) return;
      this.result = 'lose';
      this.reason = why;
      this.phase = 'done';
      this.endT = 0.5;
      Sfx.hurt();
      this.banner = Fx.banner('CRUSHED!', '#ff4d6d', 400, 1.2);
      Game.shake(10, 0.3);
    },

    finish() {
      this.shownResult = true;
      const win = this.result === 'win';
      const base = 30 + this.levelNo * 8 + Math.min(this.stairsN || 0, 400) * 1.5;
      const reward = Math.floor(base * this.mult * Save.incomeMult());
      Game.show(Result, {
        win, mode: 'runner', level: this.levelNo, reward, scene: RunnerScene, reason: this.reason,
        army: win ? this.stairsN : 0,
        stats: win ? [['Survivors', U.fmt(this.stairsN || 0)], ['Stairs bonus', 'x' + this.mult.toFixed(1)]] : null,
      });
    },

    // ---------- drawing ----------
    draw(ctx) {
      // sky
      const g = ctx.createLinearGradient(0, 0, 0, HZ + 40);
      g.addColorStop(0, '#5ec8ff');
      g.addColorStop(1, '#c9f0ff');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, HZ + 40);
      const sun = ctx.createRadialGradient(400, 150, 10, 400, 150, 160);
      sun.addColorStop(0, 'rgba(255,250,210,0.95)'); sun.addColorStop(0.3, 'rgba(255,240,170,0.45)'); sun.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = sun; ctx.fillRect(240, 0, 300, HZ + 40);
      // distant hills
      ctx.fillStyle = '#7fc8a9';
      ctx.beginPath();
      ctx.moveTo(0, HZ + 30);
      for (let x = 0; x <= W; x += 30) ctx.lineTo(x, HZ + 10 - Math.abs(Math.sin(x * 0.013 + 1)) * 40);
      ctx.lineTo(W, HZ + 30);
      ctx.fill();
      // clouds
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 170 + this.t * 8) % (W + 200)) - 100, cy = 70 + i * 40;
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, 7); ctx.arc(cx + 22, cy - 8, 24, 0, 7); ctx.arc(cx + 46, cy, 18, 0, 7);
        ctx.fill();
      }
      // grass
      const gg = ctx.createLinearGradient(0, HZ, 0, H);
      gg.addColorStop(0, '#6fcf5b');
      gg.addColorStop(1, '#3f9f3a');
      ctx.fillStyle = gg;
      ctx.fillRect(0, HZ + 4, W, H);
      this.drawRoad(ctx);

      const list = [];
      for (const d of this.decor) list.push({ z: d.z, f: () => this.drawDecor(ctx, d) });
      for (const it of this.items) {
        if (it.z < this.z - 30 && it.type !== 'squad') continue; // passed: don't block the camera
        if (it.type === 'gates') list.push({ z: it.z, f: () => this.drawGates(ctx, it) });
        else if (it.type === 'saw') list.push({ z: it.z, f: () => this.drawSaw(ctx, it) });
        else if (it.type === 'gapwall') list.push({ z: it.z, f: () => this.drawGapWall(ctx, it) });
        else if (it.type === 'recruits' && !it.done) list.push({ z: it.z, f: () => this.drawRecruits(ctx, it) });
        else if (it.type === 'squad') list.push({ z: it.z, f: () => this.drawSquad(ctx, it) });
      }
      for (let i = this.steps.length - 1; i >= 0; i--) list.push({ z: this.steps[i].z + 0.5, f: () => this.drawStep(ctx, this.steps[i], i) });
      list.push({ z: this.boss.z, f: () => this.drawBoss(ctx) });
      list.push({ z: this.z, f: () => this.drawCrowd(ctx) });
      const cz = this.camZ();
      list.filter(o => o.z > cz + 25 && o.z < cz + 2000).sort((a, b) => b.z - a.z).forEach(o => o.f());

      D.drawFx(ctx, this.fx);
      D.drawFloat(ctx, this.floats);
      Hud.bar(ctx, this, 'Level ' + this.levelNo);
      this.drawProgress(ctx);
      Fx.drawBanner(ctx, this.banner);
      if (this.phase === 'intro') this.drawIntro(ctx);
      if (this.phase === 'stairs' || (this.phase === 'done' && this.result === 'win')) {
        const sc = 1 + Math.max(0, 1 - (this.t * 4) % 1) * 0.0;
        D.text(ctx, 'x' + this.mult.toFixed(1), W / 2, 200, 60 * sc, '#ffd23f');
      }
    },

    drawRoad(ctx) {
      const cz = this.camZ();
      const near = cz + 30, far = cz + 3200;
      const end = this.L.stairsZ + this.steps.length * 46 + 300;
      const fz = Math.min(far, end);
      const a = this.proj(-ROAD, near), b = this.proj(ROAD, near), c = this.proj(ROAD, fz), d = this.proj(-ROAD, fz);
      // curb
      const ka = this.proj(-ROAD - 14, near), kb = this.proj(ROAD + 14, near), kc = this.proj(ROAD + 14, fz), kd = this.proj(-ROAD - 14, fz);
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath(); ctx.moveTo(ka.x, ka.y); ctx.lineTo(kb.x, kb.y); ctx.lineTo(kc.x, kc.y); ctx.lineTo(kd.x, kd.y); ctx.fill();
      ctx.fillStyle = '#5b6170';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.fill();
      // red curb stripes
      ctx.fillStyle = '#ef4444';
      const start = Math.floor(near / 60) * 60;
      for (let z = start; z < fz; z += 60) {
        if ((z / 60) % 2) continue;
        for (const side of [-1, 1]) {
          const p1 = this.proj(side * ROAD, Math.max(z, near)), p2 = this.proj(side * (ROAD + 14), Math.max(z, near));
          const p3 = this.proj(side * (ROAD + 14), Math.min(z + 60, fz)), p4 = this.proj(side * ROAD, Math.min(z + 60, fz));
          if (!p1 || !p3) continue;
          ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.fill();
        }
      }
      // centre dashes
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      const ds = Math.floor(near / 80) * 80;
      for (let z = ds; z < fz; z += 80) {
        const z1 = Math.max(z, near), z2 = Math.min(z + 40, fz);
        if (z2 <= z1) continue;
        const p1 = this.proj(-3, z1), p2 = this.proj(3, z1), p3 = this.proj(3, z2), p4 = this.proj(-3, z2);
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.fill();
      }
      // finish line before the boss
      const fl = this.boss.z - 260;
      if (fl > near && fl < far) {
        const n = 10;
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < 2; j++) {
            ctx.fillStyle = (i + j) % 2 ? '#111' : '#fff';
            const x1 = -ROAD + (2 * ROAD / n) * i, x2 = x1 + 2 * ROAD / n;
            const z1 = fl + j * 16, z2 = z1 + 16;
            const p1 = this.proj(x1, z1), p2 = this.proj(x2, z1), p3 = this.proj(x2, z2), p4 = this.proj(x1, z2);
            if (!p1 || !p4) continue;
            ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.lineTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y); ctx.fill();
          }
        }
      }
    },

    drawDecor(ctx, d) {
      const p = this.proj(d.x, d.z);
      if (!p) return;
      const s = p.s * d.s;
      if (d.kind === 'tree') {
        ctx.fillStyle = '#7c4a1e';
        ctx.fillRect(p.x - 6 * s, p.y - 40 * s, 12 * s, 40 * s);
        ctx.fillStyle = '#2f8f3a';
        ctx.beginPath(); ctx.arc(p.x, p.y - 62 * s, 34 * s, 0, 7); ctx.fill();
        ctx.fillStyle = '#44b04f';
        ctx.beginPath(); ctx.arc(p.x - 8 * s, p.y - 70 * s, 22 * s, 0, 7); ctx.fill();
      } else {
        ctx.fillStyle = '#8b8fa3';
        ctx.beginPath(); ctx.ellipse(p.x, p.y - 10 * s, 26 * s, 16 * s, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#a9adc0';
        ctx.beginPath(); ctx.ellipse(p.x - 6 * s, p.y - 15 * s, 14 * s, 8 * s, 0, 0, 7); ctx.fill();
      }
    },

    drawGates(ctx, it) {
      for (const side of ['left', 'right']) {
        const g = it[side];
        const x1 = side === 'left' ? -ROAD + 4 : 6, x2 = side === 'left' ? -6 : ROAD - 4;
        const pa = this.proj(x1, it.z), pb = this.proj(x2, it.z);
        if (!pa) continue;
        const hgt = 120 * pa.s;
        const after = RunnerGen.apply(g, this.N);
        const good = after >= this.N;
        let alpha = 0.6;
        if (it.done) alpha = it.picked === side ? 0.15 : 0.35;
        ctx.fillStyle = good ? `rgba(59,130,246,${alpha})` : `rgba(239,68,68,${alpha})`;
        ctx.fillRect(pa.x, pa.y - hgt, pb.x - pa.x, hgt);
        ctx.fillStyle = good ? '#1d4ed8' : '#b91c1c';
        ctx.fillRect(pa.x, pa.y - hgt, pb.x - pa.x, 8 * pa.s);
        ctx.fillStyle = '#e5e7eb';
        ctx.fillRect(pa.x - 4 * pa.s, pa.y - hgt - 6 * pa.s, 8 * pa.s, hgt + 6 * pa.s);
        ctx.fillRect(pb.x - 4 * pa.s, pa.y - hgt - 6 * pa.s, 8 * pa.s, hgt + 6 * pa.s);
        if (!(it.done && it.picked === side)) {
          D.text(ctx, RunnerGen.label(g), (pa.x + pb.x) / 2, pa.y - hgt * 0.55, Math.max(8, 52 * pa.s), '#fff', 'center', 'rgba(0,0,0,0.45)');
        }
      }
    },

    drawRecruits(ctx, it) {
      const v = Math.min(it.n, 24);
      for (let i = v - 1; i >= 0; i--) {
        const [ox, oz] = spiral(i, 7);
        const p = this.proj(it.x + ox, it.z + oz);
        if (!p) continue;
        const wave = Math.sin(this.t * 6 + i) * 3 * p.s;
        this.drawMan(ctx, p.x, p.y - Math.abs(wave), p.s * 1.1, '#9ca3af', 0, true);
      }
      const p = this.proj(it.x, it.z);
      if (p) this.bubble(ctx, p.x, p.y - 70 * p.s, p.s * 0.8, '+' + it.n, '#6b7280');
    },

    drawGapWall(ctx, it) {
      const h = 70;
      const seg = (x1, x2) => {
        const a = this.proj(x1, it.z), b = this.proj(x2, it.z);
        if (!a) return;
        const hh = h * a.s;
        ctx.fillStyle = '#b45309';
        ctx.fillRect(a.x, a.y - hh, b.x - a.x, hh);
        ctx.fillStyle = '#92400e';
        for (let k = 1; k < 4; k++) ctx.fillRect(a.x, a.y - hh * k / 4, b.x - a.x, 2 * a.s);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(a.x, a.y - hh, b.x - a.x, 5 * a.s);
      };
      seg(-ROAD - 14, it.gx - it.gap / 2);
      seg(it.gx + it.gap / 2, ROAD + 14);
      const p = this.proj(it.gx, it.z);
      if (p) {
        ctx.globalAlpha = 0.5 + Math.sin(this.t * 6) * 0.3;
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - 90 * p.s); ctx.lineTo(p.x - 14 * p.s, p.y - 110 * p.s); ctx.lineTo(p.x + 14 * p.s, p.y - 110 * p.s);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    },

    drawSaw(ctx, it) {
      const pl = this.proj(-ROAD, it.z), pr = this.proj(ROAD, it.z);
      if (!pl) return;
      ctx.fillStyle = '#374151';
      ctx.fillRect(pl.x, pl.y - 6 * pl.s, pr.x - pl.x, 8 * pl.s);
      const p = this.proj(this.sawX(it), it.z);
      const r = 34 * p.s;
      ctx.save();
      ctx.translate(p.x, p.y - r * 0.9);
      ctx.rotate(this.t * 14);
      ctx.fillStyle = '#d1d5db';
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rr = i % 2 ? r : r * 0.78;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, 7); ctx.fill();
      ctx.restore();
    },

    drawMan(ctx, x, y, s, color, ph, still) {
      const leg = still ? 0 : Math.sin(ph) * 5 * s;
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 4 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 3 * s, y - 10 * s); ctx.lineTo(x - 3 * s + leg, y);
      ctx.moveTo(x + 3 * s, y - 10 * s); ctx.lineTo(x + 3 * s - leg, y);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.ellipse(x, y - 17 * s, 7 * s, 9 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd7b0';
      ctx.beginPath(); ctx.arc(x, y - 30 * s, 5.5 * s, 0, 7); ctx.fill();
    },

    bubble(ctx, x, y, s, str, color) {
      ctx.font = `900 ${Math.max(14, 30 * s)}px "Trebuchet MS", Arial, sans-serif`;
      const w = ctx.measureText(str).width + 24;
      const h = Math.max(24, 44 * s);
      D.rr(ctx, x - w / 2, y - h / 2, w, h, h / 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      D.text(ctx, str, x, y + 1, Math.max(14, 30 * s), '#fff', 'center', null);
    },

    drawCrowd(ctx) {
      const col = Save.skin().body;
      const us = this.units.slice().sort((a, b) => b.oz - a.oz);
      const still = this.phase === 'intro' || (this.phase === 'done' && this.result === 'win');
      for (const u of us) {
        const p = this.proj(this.x + u.ox, this.z + u.oz, this.h);
        if (!p) continue;
        const jump = still && this.result === 'win' ? Math.abs(Math.sin(u.ph * 0.6)) * 10 * p.s : 0;
        this.drawMan(ctx, p.x, p.y - jump, p.s * 1.15, col, u.ph, still);
      }
      const p = this.proj(this.x, this.z, this.h);
      if (p && this.N > 0) this.bubble(ctx, p.x, p.y - (this.crowdRadius() * 0.75 + 62) * p.s, p.s, U.fmt(this.N), '#2563eb');
    },

    drawSquad(ctx, s) {
      if (s.left <= 0) return;
      const fighting = this.battle === s;
      const us = s.units.slice().sort((a, b) => b.z - a.z);
      for (const u of us) {
        const p = this.proj(u.x, s.z + u.z - (fighting ? 20 : 0));
        if (!p) continue;
        this.drawMan(ctx, p.x, p.y, p.s * 1.15, '#ef4444', u.ph + this.t * 14, !fighting);
      }
      const p = this.proj(0, s.z);
      if (p) this.bubble(ctx, p.x, p.y - (this.squadRadius(s) * 0.75 + 60) * p.s, p.s, U.fmt(s.left), '#dc2626');
    },

    drawBoss(ctx) {
      const b = this.boss;
      if (b.dead && b.deadT > 0.8) return;
      const p = this.proj(0, b.z);
      if (!p) return;
      ctx.save();
      ctx.globalAlpha = b.dead ? 1 - b.deadT / 0.8 : 1;
      const s = p.s * 4.2 * (b.hit > 0 ? 0.95 : 1);
      D.goblin(ctx, p.x, p.y, s, { color: b.color, dead: b.dead, swing: -0.5 + Math.sin(this.t * 6) * 0.6 });
      // crown
      ctx.fillStyle = '#facc15';
      const cy = p.y - 60 * s, cw = 14 * s;
      ctx.beginPath();
      ctx.moveTo(p.x - cw, cy); ctx.lineTo(p.x - cw, cy - 12 * s); ctx.lineTo(p.x - cw / 2, cy - 6 * s);
      ctx.lineTo(p.x, cy - 14 * s); ctx.lineTo(p.x + cw / 2, cy - 6 * s); ctx.lineTo(p.x + cw, cy - 12 * s); ctx.lineTo(p.x + cw, cy);
      ctx.fill();
      ctx.restore();
      if (!b.dead) {
        this.bubble(ctx, p.x, p.y - 90 * s, p.s * 1.3, U.fmt(b.hp), '#7e22ce');
        D.text(ctx, b.name, p.x, p.y - 90 * s - 40 * p.s, Math.max(10, 26 * p.s), '#fff', 'center', '#1b1440');
      }
    },

    drawStep(ctx, st, i) {
      const z1 = st.z, z2 = st.z + 46;
      const h = st.h;
      const cols = ['#f43f5e', '#f97316', '#facc15', '#4ade80', '#22d3ee', '#818cf8', '#e879f9'];
      const c = cols[i % cols.length];
      const a = this.proj(-ROAD, z1, h), b = this.proj(ROAD, z1, h), c2 = this.proj(ROAD, z2, h), d = this.proj(-ROAD, z2, h);
      const a0 = this.proj(-ROAD, z1, h - 14), b0 = this.proj(ROAD, z1, h - 14);
      if (!a || !a0) return;
      // front face
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(b0.x, b0.y); ctx.lineTo(b.x, b.y); ctx.lineTo(a.x, a.y); ctx.fill();
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(a0.x, a0.y); ctx.lineTo(b0.x, b0.y); ctx.lineTo(b.x, b.y); ctx.lineTo(a.x, a.y); ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1;
      // top
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c2.x, c2.y); ctx.lineTo(d.x, d.y); ctx.fill();
      D.text(ctx, 'x' + st.mult.toFixed(1), (a.x + b.x) / 2, (a.y + a0.y) / 2 - 2, Math.max(8, 26 * a.s), '#fff', 'center', 'rgba(0,0,0,0.35)');
    },

    drawProgress(ctx) {
      const total = this.boss.z;
      Fx.bar(ctx, 20, 92, W - 150, 26, U.clamp(this.z / total, 0, 1), '#ffd23f');
      Fx.infoPill(ctx, 'BOSS', W - 66, 105, 16, { minW: 100, tint: 'rgba(168,85,247,0.7)', bottom: 'rgba(76,29,149,0.85)' });
    },

    drawIntro(ctx) {
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.fillRect(0, 0, W, H);
      D.text(ctx, 'HOLD & DRAG', W / 2, 420, 52, '#fff');
      Fx.infoPill(ctx, 'to steer your crowd', W / 2, 478, 22, { minW: 300 });
      const hy = 840;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 6;
      ctx.setLineDash([12, 12]);
      ctx.beginPath(); ctx.moveTo(W / 2 - 120, hy - 10); ctx.lineTo(W / 2 + 120, hy - 10); ctx.stroke();
      ctx.setLineDash([]);
      Fx.finger(ctx, W / 2 - 110, hy - 10, W / 2 + 110, hy - 10);
      if (this.levelNo % 4 === 2) Hud.adBanner(ctx, AD_TAGLINES[this.levelNo % AD_TAGLINES.length], 300, this.t);
    },

    down(x, y) {
      if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'runner'); return; }
      if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(RunnerScene, this.levelNo); return; }
      if (this.phase === 'intro') this.phase = 'run';
      this.dragging = true;
      this.lastX = x;
    },
    move(x) {
      if (!this.dragging || this.phase === 'done') return;
      this.x += (x - this.lastX) * 0.9;
      this.lastX = x;
    },
    up() { this.dragging = false; },
    key(k) {
      if (this.phase === 'intro' && (k.startsWith('Arrow') || k === ' ')) this.phase = 'run';
      if (k === 'r' || k === 'R') Game.go(RunnerScene, this.levelNo);
      if (k === 'Escape') Game.go(ModeHub, 'runner');
      this.keys[k.length === 1 ? k.toLowerCase() : k] = true;
      if (!this._ku) {
        this._ku = e => { const kk = e.key.length === 1 ? e.key.toLowerCase() : e.key; this.keys[kk] = false; };
        window.addEventListener('keyup', this._ku);
        window.addEventListener('blur', () => { this.keys = {}; });
      }
    },
  };
})();
