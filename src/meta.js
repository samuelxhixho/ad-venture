// Meta features: stats, achievements (+toasts), daily lucky wheel.
'use strict';

const ACHIEVEMENTS = [
  { id: 'first_win', name: 'Not Fake!', desc: 'Win your first level', reward: 50, test: s => s.wins >= 1 },
  { id: 'fail_10', name: 'Just Like the Ad', desc: 'Fail 10 times', reward: 100, test: s => s.losses >= 10 },
  { id: 'pin_5', name: 'Pin Puller', desc: 'Reach Pin Rescue level 5', reward: 100, test: (s, d) => d.level.pin >= 5 },
  { id: 'pin_11', name: 'Master of Pins', desc: 'Beat all 10 pin levels', reward: 300, test: (s, d) => d.level.pin >= 11 },
  { id: 'runner_5', name: 'Gatekeeper', desc: 'Reach Gate Rush level 5', reward: 100, test: (s, d) => d.level.runner >= 5 },
  { id: 'runner_15', name: 'Marathon', desc: 'Reach Gate Rush level 15', reward: 300, test: (s, d) => d.level.runner >= 15 },
  { id: 'army_500', name: 'Small Country', desc: 'Reach the stairs with 500+ runners', reward: 250, test: s => s.bestArmy >= 500 },
  { id: 'tower_5', name: 'Climber', desc: 'Reach Power Tower level 5', reward: 100, test: (s, d) => d.level.tower >= 5 },
  { id: 'tower_15', name: 'Skyscraper', desc: 'Reach Power Tower level 15', reward: 300, test: (s, d) => d.level.tower >= 15 },
  { id: 'power_1m', name: 'Over 9000 (x111)', desc: 'Reach 1,000,000 power', reward: 400, test: s => s.bestPower >= 1e6 },
  { id: 'doodle_5', name: 'Bee Keeper', desc: 'Reach Doodle Shield level 5', reward: 100, test: (s, d) => d.level.doodle >= 5 },
  { id: 'doodle_11', name: 'Picasso', desc: 'Beat all 10 doodle levels', reward: 300, test: (s, d) => d.level.doodle >= 11 },
  { id: 'sort_5', name: 'Tidy', desc: 'Reach Color Sort level 5', reward: 100, test: (s, d) => d.level.sort >= 5 },
  { id: 'sort_20', name: 'Chemist', desc: 'Reach Color Sort level 20', reward: 400, test: (s, d) => d.level.sort >= 20 },
  { id: 'jam_10', name: 'Valet', desc: 'Reach Jam Buster level 10', reward: 200, test: (s, d) => d.level.jam >= 10 },
  { id: 'merge_10', name: 'General', desc: 'Reach Merge Army level 10', reward: 200, test: (s, d) => d.level.merge >= 10 },
  { id: 'hole_10', name: 'Black Hole', desc: 'Reach Hungry Hole level 10', reward: 200, test: (s, d) => d.level.hole >= 10 },
  { id: 'rope_10', name: 'Snip Snip', desc: 'Reach Snip & Snack level 10', reward: 200, test: (s, d) => d.level.rope >= 10 },
  { id: 'bolt_10', name: 'Handyman', desc: 'Reach Bolt Board level 10', reward: 200, test: (s, d) => d.level.bolt >= 10 },
  { id: 'stack_10', name: 'Sky High', desc: 'Reach Perfect Stack level 10', reward: 200, test: (s, d) => d.level.stack >= 10 },
  { id: 'timber_shop', name: 'Open for Business', desc: 'Build the Furniture Shop (Timber Tycoon)', reward: 100, test: (s, d) => d.timber && d.timber.s.tier >= 1 },
  { id: 'timber_store', name: 'Lumber Baron', desc: 'Build the Timber Store', reward: 200, test: (s, d) => d.timber && d.timber.s.tier >= 2 },
  { id: 'timber_factory', name: 'Timber Tycoon', desc: 'Build the Mega Factory', reward: 400, test: (s, d) => d.timber && d.timber.s.tier >= 3 },
  { id: 'timber_1m', name: 'Millionaire Axe', desc: 'Earn $1M in Timber Tycoon', reward: 300, test: (s, d) => d.timber && d.timber.life >= 1e6 },
  { id: 'all_modes', name: 'Ad Collector', desc: 'Win in the first 11 modes', reward: 350, test: s => MODES.slice(0, 11).every(m => (s.modeWins[m.id] || 0) > 0) },
  { id: 'stars_10', name: 'Star Struck', desc: 'Get 3 stars 10 times', reward: 200, test: s => s.threeStars >= 10 },
  { id: 'rich_1k', name: 'Pocket Money', desc: 'Hold 1,000 coins', reward: 100, test: (s, d) => d.coins >= 1000 },
  { id: 'earn_10k', name: 'Tycoon', desc: 'Earn 10,000 coins in total', reward: 500, test: s => s.earned >= 10000 },
  { id: 'skins_3', name: 'Dress Up', desc: 'Own 3 skins', reward: 150, test: (s, d) => d.skins.length >= 3 },
  { id: 'skins_all', name: 'Fashion Icon', desc: 'Own every skin', reward: 1000, test: (s, d) => d.skins.length >= SKINS.length },
  { id: 'spin_7', name: 'Lucky Seven', desc: 'Spin the wheel 7 times', reward: 200, test: s => s.spins >= 7 },
  { id: 'pin2_10', name: 'Water Pins', desc: 'Reach Water Pins level 10', reward: 200, test: (s, d) => d.level.pin2 >= 10 },
  { id: 'bridge_10', name: 'Bridge Draw', desc: 'Reach Bridge Draw level 10', reward: 200, test: (s, d) => d.level.bridge >= 10 },
  { id: 'ball_10', name: 'Ball Sort', desc: 'Reach Ball Sort level 10', reward: 200, test: (s, d) => d.level.ball >= 10 },
  { id: 'park_10', name: 'Parking Escape', desc: 'Reach Parking Escape level 10', reward: 200, test: (s, d) => d.level.park >= 10 },
  { id: 'crowd_10', name: 'Crowd Clash', desc: 'Reach Crowd Clash level 10', reward: 200, test: (s, d) => d.level.crowd >= 10 },
  { id: 'knife_10', name: 'Knife Hit', desc: 'Reach Knife Hit level 10', reward: 200, test: (s, d) => d.level.knife >= 10 },
  { id: 'screw_10', name: 'Screw Puzzle', desc: 'Reach Screw Puzzle level 10', reward: 200, test: (s, d) => d.level.screw >= 10 },
  { id: 'all_18', name: 'Ad Hoarder', desc: 'Win in all 18 modes', reward: 600, test: s => MODES.every(m => (s.modeWins[m.id] || 0) > 0) },
  { id: 'daily_3', name: 'Daily Habit', desc: 'Keep a 3-day daily streak', reward: 300, test: s => (s.bestStreak || 0) >= 3 },
  { id: 'tourney_gold', name: 'Champion', desc: 'Win a gold trophy in the tournament', reward: 500, test: s => (s.bestTrophy || 0) >= 3 },
  { id: 'wins_50', name: 'Veteran', desc: 'Win 50 levels', reward: 500, test: s => s.wins >= 50 },
];

const Meta = {
  toasts: [],

  stats() {
    const d = Save.data;
    d.stats = Object.assign({ wins: 0, losses: 0, earned: 0, modeWins: {}, threeStars: 0, bestArmy: 0, bestPower: 0, spins: 0, playTime: 0 }, d.stats || {});
    d.achievements = d.achievements || {};
    return d.stats;
  },

  // Called by the result popup and other places.
  event(type, o = {}) {
    const s = this.stats();
    if (type === 'win') {
      s.wins++;
      s.modeWins[o.mode] = (s.modeWins[o.mode] || 0) + 1;
      if (o.stars === 3) s.threeStars++;
    } else if (type === 'lose') s.losses++;
    else if (type === 'earn') s.earned += o.amount;
    else if (type === 'army') s.bestArmy = Math.max(s.bestArmy, o.n);
    else if (type === 'power') s.bestPower = Math.max(s.bestPower, o.n);
    else if (type === 'spin') s.spins++;
    this.check();
    Save.save();
  },

  check() {
    const s = this.stats();
    const d = Save.data;
    for (const a of ACHIEVEMENTS) {
      if (d.achievements[a.id]) continue;
      let ok = false;
      try { ok = a.test(s, d); } catch (e) { ok = false; }
      if (ok) {
        d.achievements[a.id] = Date.now();
        d.coins += a.reward;
        this.toast('🏆 ' + a.name, '+' + a.reward + ' coins');
        Sfx.power();
      }
    }
  },

  unlockedCount() {
    this.stats();
    return ACHIEVEMENTS.filter(a => Save.data.achievements[a.id]).length;
  },

  // ---- player level (XP from wins) ----
  xpNeed(lvl) { return Math.round(60 * Math.pow(1.25, lvl - 1)); },
  addXp(n) {
    const d = Save.data;
    d.xp = (d.xp || 0) + n;
    d.plevel = d.plevel || 1;
    while (d.xp >= this.xpNeed(d.plevel)) {
      d.xp -= this.xpNeed(d.plevel);
      d.plevel++;
      const bonus = 50 * d.plevel;
      d.coins += bonus;
      this.toast('⭐ Player level ' + d.plevel + '!', '+' + bonus + ' coins');
      Sfx.power();
    }
    Save.save();
  },

  toast(title, sub) {
    this.toasts.push({ title, sub, t: 0 });
  },

  update(dt) {
    if (this.toasts.length && !this.hold) { // hold = a camera celebration/intro is on screen: toasts wait
      const t = this.toasts[0];
      t.t += dt;
      if (t.t > 2.6) this.toasts.shift();
    }
    const s = Save.data && Save.data.stats;
    if (s) s.playTime += dt;
  },

  draw(ctx) {
    if (!this.toasts.length || this.hold) return;
    const t = this.toasts[0];
    const k = t.t < 0.3 ? U.ease(t.t / 0.3) : t.t > 2.3 ? 1 - (t.t - 2.3) / 0.3 : 1;
    const y = (Game.overlay === Result || Game.overlay === TourneyStep) ? 880 : 196; // under the result card so it never hides the title; otherwise fixed below the top HUD and the goal banner; it pops/fades in place, never slides over the HUD
    ctx.save(); ctx.globalAlpha = Math.min(1, k * 1.5); ctx.translate(W / 2, y); ctx.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k); ctx.translate(-W / 2, -y);
    D.rr(ctx, 40, y - 40, W - 80, 80, 20);
    ctx.fillStyle = '#facc15';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#78350f';
    ctx.stroke();
    D.text(ctx, t.title, W / 2, y - 12, 26, '#fff', 'center', '#78350f');
    D.text(ctx, t.sub, W / 2, y + 20, 20, '#78350f', 'center', null, 800);
    ctx.restore();
  },

  today() {
    const d = new Date();
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  },
  canSpin() { return Save.data.lastSpin !== this.today(); },
};

// ---------- achievements list ----------
const Trophies = {
  enter() {
    this.close = { x: W / 2 - 110, y: 868, w: 220, h: 64, label: 'CLOSE', size: 28 };
  },
  draw(ctx) {
    Meta.stats();
    ctx.fillStyle = 'rgba(8,4,24,0.92)';
    ctx.fillRect(0, 0, W, H);
    D.text(ctx, 'ACHIEVEMENTS', W / 2, 50, 38, '#ffd23f');
    D.text(ctx, `${Meta.unlockedCount()} / ${ACHIEVEMENTS.length} unlocked`, W / 2, 88, 18, '#c4b5fd', 'center', null, 800);
    let y = 112;
    for (const a of ACHIEVEMENTS) {
      const got = !!Save.data.achievements[a.id];
      D.rr(ctx, 24, y, W - 48, 21, 9);
      ctx.fillStyle = got ? '#4c1d95' : '#1e1b3a';
      ctx.fill();
      D.text(ctx, got ? "🏆" : "🔒", 44, y + 11, 15, '#fff', 'center', null);
      D.text(ctx, a.name, 64, y + 11, 15, got ? '#ffd23f' : '#94a3b8', 'left', null, 900);
      D.text(ctx, a.desc, 228, y + 11, 13, got ? '#e9d5ff' : '#64748b', 'left', null, 700);
      D.text(ctx, "+" + a.reward, W - 36, y + 11, 14, got ? '#7cf0a0' : '#64748b', 'right', null, 900);
      y += 23;
    }
    const s = Save.data.stats;
    const mins = Math.floor(s.playTime / 60);
    D.text(ctx, `Wins ${s.wins} · Fails ${s.losses} · Earned ${U.fmt(s.earned)} · ${mins} min played`, W / 2, 870 - 22, 15, '#a5b4fc', 'center', null, 800);
    D.button(ctx, this.close, Game.t);
  },
  down(x, y) { if (D.hit(this.close, x, y)) this.close.pressed = true; },
  up(x, y) {
    if (this.close.pressed && D.hit(this.close, x, y)) { Sfx.click(); Game.overlay = null; }
    this.close.pressed = false;
  },
};

// ---------- daily lucky wheel ----------
const WHEEL_PRIZES = [
  { v: 50, w: 22, c: '#ef4444' }, { v: 100, w: 20, c: '#f97316' }, { v: 75, w: 20, c: '#facc15' },
  { v: 250, w: 9, c: '#22c55e' }, { v: 50, w: 22, c: '#06b6d4' }, { v: 150, w: 14, c: '#3b82f6' },
  { v: 500, w: 4, c: '#a855f7' }, { v: 1000, w: 1.5, c: '#ec4899' },
];

const Wheel = {
  enter() {
    this.angle = 0;
    this.spinning = false;
    this.done = false;
    this.prize = null;
    this.t = 0;
    this.btn = { x: W / 2 - 130, y: 760, w: 260, h: 80, label: 'SPIN!', size: 34, pulse: true, color: '#f59e0b', dark: '#b45309' };
    this.close = { x: W / 2 - 90, y: 860, w: 180, h: 56, label: 'CLOSE', size: 22, color: '#6366f1', dark: '#4338ca' };
    this.lastTick = 0;
  },
  update(dt) {
    this.t += dt;
    if (this.spinning) {
      this.st += dt;
      const k = Math.min(1, this.st / this.dur);
      this.angle = this.from + (this.to - this.from) * U.ease(k);
      const seg = Math.floor((this.angle / (Math.PI * 2)) * WHEEL_PRIZES.length);
      if (seg !== this.lastTick) { this.lastTick = seg; Sfx.tone(900, 0.03, 'square', 0.04); }
      if (k >= 1) {
        this.spinning = false;
        this.done = true;
        const p = WHEEL_PRIZES[this.prize];
        Save.data.lastSpin = Meta.today();
        Save.addCoins(p.v);
        Meta.event('earn', { amount: p.v });
        Meta.event('spin');
        Sfx.win();
        Game.shake(6, 0.3);
      }
    }
  },
  draw(ctx) {
    ctx.fillStyle = 'rgba(8,4,24,0.88)';
    ctx.fillRect(0, 0, W, H);
    D.text(ctx, 'LUCKY WHEEL', W / 2, 150, 46, '#ffd23f');
    D.text(ctx, 'One free spin every day', W / 2, 195, 20, '#c4b5fd', 'center', null, 800);
    const cx = W / 2, cy = 470, R = 210;
    const n = WHEEL_PRIZES.length, seg = (Math.PI * 2) / n;
    // lights
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.fillStyle = (i + Math.floor(this.t * 6)) % 2 ? '#fde047' : '#f59e0b';
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * (R + 18), cy + Math.sin(a) * (R + 18), 6, 0, 7); ctx.fill();
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-this.angle);
    for (let i = 0; i < n; i++) {
      const p = WHEEL_PRIZES[i];
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R, -Math.PI / 2 + i * seg - seg / 2, -Math.PI / 2 + i * seg + seg / 2);
      ctx.closePath();
      ctx.fillStyle = p.c;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.save();
      ctx.rotate(i * seg);
      D.text(ctx, String(p.v), 0, -R * 0.68, p.v >= 1000 ? 30 : 34, '#fff', 'center', 'rgba(0,0,0,0.45)');
      D.coin(ctx, 0, -R * 0.4, 13);
      ctx.restore();
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, 34, 0, 7);
    ctx.fillStyle = '#fff'; ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = '#f59e0b'; ctx.stroke();
    // pointer
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#1b1440';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx - 22, cy - R - 30); ctx.lineTo(cx + 22, cy - R - 30); ctx.lineTo(cx, cy - R + 18); ctx.closePath();
    ctx.fill(); ctx.stroke();
    if (this.done) {
      const p = WHEEL_PRIZES[this.prize];
      D.text(ctx, 'YOU WON ' + p.v + '!', W / 2, 735, 40, '#7cf0a0');
    } else {
      this.btn.disabled = this.spinning || !Meta.canSpin();
      this.btn.label = Meta.canSpin() ? 'SPIN!' : 'COME BACK TOMORROW';
      this.btn.size = Meta.canSpin() ? 34 : 18;
      D.button(ctx, this.btn, this.t);
    }
    if (!this.spinning) D.button(ctx, this.close, this.t);
  },
  down(x, y) {
    if (!this.spinning && !this.done && D.hit(this.btn, x, y) && Meta.canSpin()) {
      // weighted pick
      const total = WHEEL_PRIZES.reduce((a, p) => a + p.w, 0);
      let r = Math.random() * total;
      let i = 0;
      for (; i < WHEEL_PRIZES.length - 1; i++) { r -= WHEEL_PRIZES[i].w; if (r <= 0) break; }
      this.prize = i;
      const seg = (Math.PI * 2) / WHEEL_PRIZES.length;
      this.from = this.angle % (Math.PI * 2);
      this.to = Math.PI * 2 * 6 + i * seg + (Math.random() - 0.5) * seg * 0.6;
      this.st = 0;
      this.dur = 4.2;
      this.spinning = true;
      Sfx.click();
    }
    if (!this.spinning && D.hit(this.close, x, y)) { Sfx.click(); Game.overlay = null; }
  },
};

// ---------- reward chest: fills up with wins, opens for coins or a skin ----------
const CHEST_WINS = 5;
const Chest = {
  enter(back) {
    this.back = back || null; // overlay to return to (not re-entered)
    this.t = 0;
    this.opened = false;
    this.taps = 0;
    this.prize = null;
    this.fx = [];
    this.ok = { x: W / 2 - 110, y: 780, w: 220, h: 72, label: 'COLLECT', size: 30 };
  },
  roll() {
    const locked = SKINS.filter(s => !Save.data.skins.includes(s.id));
    if (locked.length && Math.random() < 0.3) {
      const s = locked[Math.floor(Math.random() * locked.length)];
      Save.data.skins.push(s.id);
      return { skin: s };
    }
    const coins = 100 + Math.floor(Math.random() * 7) * 50;
    Save.data.coins += coins;
    Meta.event('earn', { amount: coins });
    return { coins };
  },
  update(dt) {
    this.t += dt;
    D.updFx(this.fx, dt);
  },
  draw(ctx) {
    ctx.fillStyle = 'rgba(8,4,24,0.9)';
    ctx.fillRect(0, 0, W, H);
    D.text(ctx, this.opened ? 'CHEST OPENED!' : 'REWARD CHEST', W / 2, 220, 44, '#ffd23f');
    const cx = W / 2, cy = 480;
    const shake = this.opened ? 0 : Math.sin(this.t * 30) * this.taps * 2;
    ctx.save();
    ctx.translate(cx + shake, cy);
    // glow
    const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 200);
    g.addColorStop(0, this.opened ? 'rgba(255,210,63,0.6)' : 'rgba(255,210,63,0.2)');
    g.addColorStop(1, 'rgba(255,210,63,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-200, -200, 400, 400);
    // box
    ctx.fillStyle = '#92400e';
    D.rr(ctx, -90, -20, 180, 110, 14); ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-90, 20, 180, 14);
    ctx.fillRect(-12, -20, 24, 110);
    // lid
    ctx.save();
    if (this.opened) { ctx.translate(-70, -30); ctx.rotate(-0.45); }
    ctx.fillStyle = '#b45309';
    D.rr(ctx, -96, -70, 192, 56, 18); ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-12, -70, 24, 56);
    ctx.restore();
    ctx.restore();
    if (this.opened) {
      const p = this.prize;
      if (p.skin) {
        D.hero(ctx, cx, 360, 1.4, p.skin, { happy: true, cheer: Math.sin(this.t * 8) > 0 });
        D.text(ctx, 'New skin: ' + p.skin.name + '!', W / 2, 640, 32, '#fff');
      } else {
        D.coin(ctx, cx - 60, 320, 30);
        D.text(ctx, '+' + p.coins, cx - 20, 322, 48, '#ffd23f', 'left');
        D.text(ctx, 'coins!', W / 2, 640, 32, '#fff');
      }
      D.button(ctx, this.ok, this.t);
    } else {
      D.text(ctx, 'Tap to open! (' + (3 - this.taps) + ')', W / 2, 660, 28, '#fff');
    }
    D.drawFx(ctx, this.fx);
  },
  down(x, y) {
    if (!this.opened) {
      this.taps++;
      Sfx.thud();
      D.burst(this.fx, W / 2, 480, '#facc15', 6, 200, 4);
      if (this.taps >= 3) {
        this.opened = true;
        this.prize = this.roll();
        Save.data.chest = 0;
        Save.save();
        Sfx.win();
        Game.shake(8, 0.3);
        D.burst(this.fx, W / 2, 440, '#ffd23f', 40, 450, 6);
      }
      return;
    }
    if (D.hit(this.ok, x, y)) {
      Sfx.click();
      Meta.check();
      Game.overlay = this.back;
    }
  },
};

// ---------- the only "ad" in the game: an ad for the game itself, skippable at once ----------
const FakeAd = {
  enter(o) {
    this.then = o && o.then;
    this.t = 0;
    this.mode = MODES[Math.floor(Math.random() * MODES.length)];
    this.tag = AD_TAGLINES[Math.floor(Math.random() * AD_TAGLINES.length)];
    this.skip = { x: W - 150, y: 150, w: 120, h: 50, label: 'SKIP ▶', size: 20, color: '#334155', dark: '#0f172a' };
  },
  update(dt) { this.t += dt; },
  draw(ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    D.text(ctx, 'ADVERTISEMENT', W / 2, 110, 18, '#94a3b8', 'center', null, 800);
    // the "ad": a fake gameplay frame with a hand that is obviously about to fail
    D.rr(ctx, 40, 220, W - 80, 520, 24);
    ctx.fillStyle = this.mode.color;
    ctx.fill();
    Hud.adBanner(ctx, this.tag, 270, this.t);
    ctx.save();
    ctx.translate(W / 2, 500);
    ctx.scale(1.6, 1.6);
    Home.drawIcon.call({ t: this.t }, ctx, this.mode.id, 0, 0);
    ctx.restore();
    D.text(ctx, this.mode.name, W / 2, 680, 34, '#fff');
    D.text(ctx, 'This is the only ad in this game.', W / 2, 790, 22, '#fff', 'center', null, 800);
    D.text(ctx, "It's an ad for this game. You already have it.", W / 2, 822, 18, '#cbd5e1', 'center', null, 700);
    D.text(ctx, 'Skip now, or wait 3s for +15 coins.', W / 2, 860, 18, '#ffd23f', 'center', null, 800);
    const k = Math.min(1, this.t / 3);
    ctx.fillStyle = '#334155';
    ctx.fillRect(40, 750, W - 80, 6);
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(40, 750, (W - 80) * k, 6);
    this.skip.label = this.t >= 3 ? 'CLAIM +15' : 'SKIP ▶';
    this.skip.w = this.t >= 3 ? 150 : 120;
    this.skip.x = W - 30 - this.skip.w;
    D.button(ctx, this.skip, this.t);
  },
  down(x, y) {
    if (!D.hit(this.skip, x, y)) return;
    Sfx.click();
    if (this.t >= 3) { Save.addCoins(15); Meta.event('earn', { amount: 15 }); Sfx.coin(); }
    Game.overlay = null;
    if (this.then) this.then();
  },
};
