// WATER PINS scene: Pin Rescue's engine and look, with water, lava and stone puzzles (Pin2Levels).
'use strict';

const Pin2Scene = Object.assign({}, PinScene, {
  bars: ['#0c4a6e', '#082f49'],

  enter(level) {
    this.levelNo = level || 1;
    this.level = Pin2Levels.get(this.levelNo);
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
    this.tagline = '';
    Hud.makeBarButtons(this);
    this.bricks = this.makeBricks();
  },

  // water collected by the thirsty hero splashes blue instead of sparkling gold
  onEvent(e) {
    if (e.type === 'coin' && this.S.collect === 'water') {
      Sfx.limited('drink', 60, () => Sfx.tone(600 + Math.random() * 200, 0.06, 'sine', 0.07, 200));
      D.burst(this.fx, e.x, e.y, '#7dd3fc', 3, 160, 4);
      if (this.S.hero.gold === this.S.need) D.floater(this.floats, this.S.hero.x, this.S.hero.y - 120, 'ENOUGH!', '#7dd3fc', 32);
      return;
    }
    PinScene.onEvent.call(this, e);
  },

  finish() {
    this.done = true;
    const S = this.S;
    const win = S.result === 'win';
    const reward = Math.floor((40 + this.levelNo * 8 + S.hero.gold) * Save.incomeMult());
    const ratio = S.goldTotal ? S.hero.gold / S.goldTotal : 1;
    const stars = !win ? 0 : ratio >= 0.7 ? 3 : ratio >= 0.45 ? 2 : 1;
    if (win) {
      Save.data.stars = Save.data.stars || {};
      Save.data.stars['pin2' + this.levelNo] = Math.max(Save.data.stars['pin2' + this.levelNo] || 0, stars);
    }
    const unit = S.collect === 'water' ? 'Water' : 'Gold';
    Game.show(Result, {
      win, mode: 'pin2', level: this.levelNo, reward, scene: Pin2Scene, stars,
      reason: S.reason,
      stats: win ? [[unit + ' collected', S.hero.gold + ' / ' + S.goldTotal]] : null,
    });
  },

  down(x, y) {
    if (D.hit(this.homeBtn, x, y)) { Sfx.click(); Game.go(ModeHub, 'pin2'); return; }
    if (D.hit(this.retryBtn, x, y)) { Sfx.click(); Game.go(Pin2Scene, this.levelNo); return; }
    PinScene.down.call(this, x, y);
  },
  key(k) {
    if (k === 'r' || k === 'R') Game.go(Pin2Scene, this.levelNo);
    if (k === 'Escape') Game.go(ModeHub, 'pin2');
  },

  // small water + lava + pin picture for the mode cards (drawn around the origin, ~210x130)
  icon(ctx, t) {
    const sway = Math.sin(t * 2) * 3;
    ctx.fillStyle = '#7c6bb5';
    ctx.fillRect(-70, -60, 10, 120); ctx.fillRect(60, -60, 10, 120);
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i < 6 ? '#3b82f6' : '#f97316';
      const cx = i < 6 ? -50 + (i % 3) * 13 : 11 + (i % 3) * 13, cy = -34 + Math.floor((i % 6) / 3) * 13 + sway * 0.2;
      ctx.beginPath(); ctx.arc(cx, cy, 7, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#9ca3af';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-2 + i * 14 - 8, 6 + (i % 2) * 6, 6, 0, 7); ctx.fill(); }
    const off = (Math.sin(t * 2) + 1) * 8;
    ctx.strokeStyle = '#d4d4d8'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-72, -12); ctx.lineTo(62 + off, -12); ctx.stroke();
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(74 + off, -12, 8, 0, 7); ctx.stroke();
    D.hero(ctx, 0, 62, 0.45, Save.skin(), { happy: true });
  },
});
