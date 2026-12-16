// Game shell: canvas scaling, input, scene switching, home screen, shop, results.
'use strict';

const Game = {
  canvas: null, ctx: null,
  scale: 1, offX: 0, offY: 0, dpr: 1,
  scene: null, overlay: null,
  t: 0, shakeT: 0, shakeMag: 0,
  fade: 0, // screen-transition fade (1 → 0)

  init() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    Save.load();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    this.resize();
    // iOS Safari: no pinch / double-tap zoom, no rubber-band scroll
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault());
    document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    document.addEventListener('contextmenu', e => e.preventDefault());
    // iOS only lets audio start from touchend/click, so unlock on those too (pointerdown alone is not enough)
    const unlock = () => Sfx.unlock();
    for (const ev of ['touchend', 'click', 'pointerup', 'keydown']) window.addEventListener(ev, unlock, { passive: true });
    const c = this.canvas;
    const pos = e => [(e.clientX - this.offX) / this.scale, (e.clientY - this.offY) / this.scale];
    c.addEventListener('pointerdown', e => {
      if (this.activePointer !== null && this.activePointer !== undefined && this.activePointer !== e.pointerId) return;
      this.activePointer = e.pointerId;
      this.swallowUp = false;
      Sfx.unlock();
      if (Music.want && Music.song !== Music.want) Music.play(Music.want);
      c.setPointerCapture(e.pointerId);
      const [x, y] = pos(e);
      this.dispatch('down', x, y);
    });
    const release = e => {
      if (e.pointerId !== this.activePointer) return;
      this.activePointer = null;
      const [x, y] = pos(e);
      // a tap that changed screen must not also press something on the new screen
      if (this.swallowUp) { this.swallowUp = false; return; }
      this.dispatch('up', x, y);
    };
    c.addEventListener('pointermove', e => {
      if (e.pointerId !== this.activePointer || this.swallowUp) return;
      const [x, y] = pos(e);
      this.dispatch('move', x, y);
    });
    c.addEventListener('pointerup', release);
    c.addEventListener('pointercancel', release);
    window.addEventListener('blur', () => { this.activePointer = null; });
    window.addEventListener('keydown', e => {
      if (this.overlay) {
        if (this.overlay.key) this.overlay.key(e.key);
        else if (e.key === 'Escape') window.androidBack();
      } else if (this.scene && this.scene.key) this.scene.key(e.key);
    });
    this.go(Save.data.seenIntro ? Home : Intro);
    let last = performance.now();
    const loop = now => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  },

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.dpr = dpr;
    // keep the playfield inside the iPhone notch / home-bar safe area (all zero elsewhere)
    const ins = this.safeInsets();
    const aw = Math.max(1, w - ins.l - ins.r), ah = Math.max(1, h - ins.t - ins.b);
    this.scale = Math.min(aw / W, ah / H);
    this.offX = ins.l + (aw - W * this.scale) / 2;
    this.offY = ins.t + (ah - H * this.scale) / 2;
  },

  safeInsets() {
    const el = document.getElementById('safe');
    if (!el || !window.getComputedStyle) return { t: 0, r: 0, b: 0, l: 0 };
    const cs = getComputedStyle(el);
    const n = v => parseFloat(v) || 0;
    return { t: n(cs.paddingTop), r: n(cs.paddingRight), b: n(cs.paddingBottom), l: n(cs.paddingLeft) };
  },

  dispatch(kind, x, y) {
    const target = this.overlay || this.scene;
    if (target && target[kind]) target[kind](x, y);
  },

  go(scene, arg) {
    if (this.activePointer !== null && this.activePointer !== undefined) this.swallowUp = true;
    if (this.daily && !(MODE_SCENES()[this.daily.mode] === scene && this.daily.level === arg)) this.daily = null;
    this.overlay = null;
    if (scene === Home || scene === ModeHub || scene === Shop) this.daily = null;
    this.scene = scene;
    this.fade = 1;
    Music.play(scene.music || 'play');
    if (scene.enter) scene.enter(arg);
    const mode = Object.entries(MODE_SCENES()).find(([, sc]) => sc === scene);
    if (mode && !(Save.data.seenMode && Save.data.seenMode[mode[0]])) this.show(FirstTime, mode[0]);
  },

  show(overlay, arg) {
    if (this.activePointer !== null && this.activePointer !== undefined) this.swallowUp = true;
    this.overlay = overlay;
    if (overlay.enter) overlay.enter(arg);
  },

  shake(mag = 10, time = 0.3) {
    this.shakeMag = Math.max(this.shakeMag, mag);
    this.shakeT = Math.max(this.shakeT, time);
  },

  frame(dt) {
    this.t += dt;
    if (this.scene && this.scene.update) this.scene.update(dt, !!this.overlay);
    if (this.scene && this.scene.hintT > 0) this.scene.hintT -= dt;
    if (this.overlay && this.overlay.update) this.overlay.update(dt);
    Meta.update(dt);
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // letterbox bars (tall phones) use the scene's edge colours; no pixel read-back (that kills GPU canvas speed)
    const cw = this.canvas.width, chh = this.canvas.height;
    const gx = this.offX * this.dpr, gy = this.offY * this.dpr, gw = W * this.scale * this.dpr, gh = H * this.scale * this.dpr;
    const sc = this.scene;
    const bars = this.overlay ? ['#0b0820', '#0b0820'] : (sc && sc.bars) || ['#120d26', '#120d26'];
    if (gy > 1) {
      ctx.fillStyle = bars[0]; ctx.fillRect(0, 0, cw, gy + 1);
      ctx.fillStyle = bars[1]; ctx.fillRect(0, gy + gh - 1, cw, chh - gy - gh + 1);
    } else if (gx > 1) {
      ctx.fillStyle = '#120d26'; ctx.fillRect(0, 0, cw, chh);
    }
    const s = this.scale * this.dpr;
    let sx = 0, sy = 0;
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      sx = (Math.random() - 0.5) * this.shakeMag * 2;
      sy = (Math.random() - 0.5) * this.shakeMag * 2;
      if (this.shakeT <= 0) this.shakeMag = 0;
    }
    ctx.setTransform(s, 0, 0, s, (this.offX + sx * this.scale) * this.dpr, (this.offY + sy * this.scale) * this.dpr);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
    if (this.scene && this.scene.draw) this.scene.draw(ctx);
    if (this.overlay && this.overlay.draw) this.overlay.draw(ctx);
    Meta.draw(ctx);
    if (this.fade > 0) {
      ctx.fillStyle = `rgba(18,13,38,${this.fade})`;
      ctx.fillRect(0, 0, W, H);
      this.fade = Math.max(0, this.fade - dt * 4);
    }
    ctx.restore();
  },
};

// ---------- shared HUD pieces ----------
const Hud = {
  coins(ctx, x = W - 20, y = 40) {
    const str = U.fmt(Save.data.coins);
    ctx.font = '900 26px "Trebuchet MS", Arial, sans-serif';
    const w = ctx.measureText(str).width + 58;
    D.rr(ctx, x - w, y - 20, w, 40, 20);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
    D.coin(ctx, x - w + 20, y, 15);
    D.text(ctx, str, x - 14, y + 1, 26, '#ffd23f', 'right');
  },
  // Small round icon button (home / restart)
  iconBtn(ctx, b, icon) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(b.x + b.w / 2, b.y + b.h / 2 + 4, b.w / 2, 0, 7);
    ctx.fillStyle = '#2a1f5c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, 0, 7);
    ctx.fillStyle = '#5b4bb7';
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.fillStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (icon === 'home') {
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy); ctx.lineTo(cx, cy - 11); ctx.lineTo(cx + 12, cy);
      ctx.moveTo(cx - 8, cy - 3); ctx.lineTo(cx - 8, cy + 10); ctx.lineTo(cx + 8, cy + 10); ctx.lineTo(cx + 8, cy - 3);
      ctx.stroke();
    } else if (icon === 'retry') {
      ctx.beginPath();
      ctx.arc(cx, cy, 10, -0.3, Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy - 16); ctx.lineTo(cx + 9, cy - 10); ctx.lineTo(cx + 1, cy - 5);
      ctx.fill();
    } else if (icon === 'bulb') {
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(cx, cy - 4, 10, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(cx - 5, cy + 6, 10, 4);
      ctx.fillRect(cx - 4, cy + 11, 8, 3);
    } else if (icon === 'gear') {
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(cx, cy, 9, 0, 7); ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 11, cy + Math.sin(a) * 11);
        ctx.lineTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 16);
        ctx.stroke();
      }
    } else if (icon === 'sound' || icon === 'mute') {
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 5); ctx.lineTo(cx - 6, cy - 5); ctx.lineTo(cx + 2, cy - 12);
      ctx.lineTo(cx + 2, cy + 12); ctx.lineTo(cx - 6, cy + 5); ctx.lineTo(cx - 12, cy + 5); ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      if (icon === 'sound') {
        ctx.arc(cx + 4, cy, 8, -0.8, 0.8);
      } else {
        ctx.moveTo(cx + 7, cy - 6); ctx.lineTo(cx + 15, cy + 6);
        ctx.moveTo(cx + 15, cy - 6); ctx.lineTo(cx + 7, cy + 6);
      }
      ctx.stroke();
    }
    ctx.restore();
  },
  // Top bar used by all three modes. Returns nothing; buttons stored on scene.
  bar(ctx, scene, title) {
    ctx.fillStyle = 'rgba(10,6,30,0.55)';
    ctx.fillRect(0, 0, W, 80);
    Hud.iconBtn(ctx, scene.homeBtn, 'home');
    Hud.iconBtn(ctx, scene.retryBtn, 'retry');
    let tx = 142;
    if (scene.hint) {
      Hud.iconBtn(ctx, scene.hintBtn, 'bulb');
      D.text(ctx, Hud.hintCost(scene) ? String(Hud.hintCost(scene)) : 'FREE', scene.hintBtn.x + 25, scene.hintBtn.y + 54, 12, '#ffd23f', 'center', '#1b1440');
      tx = 204;
    }
    D.text(ctx, title, tx, 40, 24, '#fff', 'left');
    Hud.coins(ctx, W - 16, 40);
  },
  makeBarButtons(scene) {
    scene.homeBtn = { x: 14, y: 16, w: 50, h: 50 };
    scene.retryBtn = { x: 76, y: 16, w: 50, h: 50 };
    scene.hintBtn = { x: 138, y: 12, w: 50, h: 50 };
    scene.hintT = 0;
    scene.hintData = null;
  },
  // Hints are free on the first 3 levels of each mode, then cost coins.
  hintCost(scene) { return scene.levelNo <= 3 ? 0 : 25; },
  // Call from a scene's down(); returns true if the tap was the hint button.
  tryHint(scene, x, y) {
    if (!scene.hint || !D.hit(scene.hintBtn, x, y)) return false;
    const cost = Hud.hintCost(scene);
    if (scene.hintT > 0 && scene.hintData) return true; // already showing: don't charge again
    if (Save.data.coins < cost) { Sfx.hurt(); Meta.toast('Not enough coins', 'Hints cost ' + cost); return true; }
    const data = scene.hint();
    if (data == null) { Sfx.gate(false); Meta.toast('No hint here', 'Try restarting the level'); return true; }
    Save.data.coins -= cost;
    Save.save();
    scene.hintData = data;
    scene.hintT = 4;
    Sfx.power();
    return true;
  },
  // Pulsing yellow ring used by hints.
  hintRing(ctx, x, y, r) {
    const k = (Math.sin(Game.t * 8) + 1) / 2;
    ctx.save();
    ctx.lineWidth = 5 + k * 3;
    ctx.strokeStyle = `rgba(253,224,71,${0.6 + k * 0.4})`;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -Game.t * 40;
    ctx.beginPath(); ctx.arc(x, y, r + k * 6, 0, 7); ctx.stroke();
    ctx.restore();
  },
  // Ad-parody banner ("99% FAIL!") that bobs on screen.
  adBanner(ctx, text, y, t) {
    ctx.save();
    ctx.translate(W / 2, y);
    ctx.rotate(Math.sin(t * 2) * 0.03 - 0.03);
    const s = 1 + Math.sin(t * 5) * 0.03;
    ctx.scale(s, s);
    ctx.font = '900 30px "Trebuchet MS", Arial, sans-serif';
    const w = ctx.measureText(text).width + 40;
    D.rr(ctx, -w / 2, -24, w, 48, 12);
    ctx.fillStyle = '#ff2d55';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    D.text(ctx, text, 0, 2, 30, '#fff', 'center', '#7a0019');
    ctx.restore();
  },
};

const AD_TAGLINES = [
  '99% FAIL THIS LEVEL!', 'ONLY GENIUS CAN SOLVE', 'IMPOSSIBLE LEVEL?', 'NOOB vs PRO',
  'CAN YOU SAVE HIM?', 'IQ TEST 200', 'TRY NOT TO FAIL', 'REAL GAMEPLAY ✓',
];

// ---------- home ----------
const MODES = [
  { id: 'pin', name: 'PIN RESCUE', desc: 'Pull pins. Grab the gold.', color: '#f59e0b', dark: '#b45309' },
  { id: 'runner', name: 'GATE RUSH', desc: 'Pick gates. Grow an army.', color: '#3b82f6', dark: '#1d4ed8' },
  { id: 'tower', name: 'POWER TOWER', desc: 'Beat smaller. Get bigger.', color: '#ef4444', dark: '#b91c1c' },
  { id: 'doodle', name: 'DOODLE SHIELD', desc: 'Draw a wall. Stop the bees.', color: '#10b981', dark: '#047857' },
  { id: 'sort', name: 'COLOR SORT', desc: 'Pour until every tube matches.', color: '#06b6d4', dark: '#0e7490' },
  { id: 'jam', name: 'JAM BUSTER', desc: 'Tap cars out of the jam.', color: '#f43f5e', dark: '#be123c' },
  { id: 'merge', name: 'MERGE ARMY', desc: 'Merge soldiers. Crush the horde.', color: '#84cc16', dark: '#4d7c0f' },
  { id: 'hole', name: 'HUNGRY HOLE', desc: 'Swallow it all. Grow bigger.', color: '#64748b', dark: '#334155' },
  { id: 'rope', name: 'SNIP & SNACK', desc: 'Cut the ropes. Feed the hero.', color: '#14b8a6', dark: '#0f766e' },
  { id: 'bolt', name: 'BOLT BOARD', desc: 'Unscrew bolts. Match 3 colors.', color: '#6366f1', dark: '#4338ca' },
  { id: 'stack', name: 'PERFECT STACK', desc: 'Tap to drop. Stack it high.', color: '#0ea5e9', dark: '#0369a1' },
];
const MODE_SCENES = () => ({ pin: PinScene, runner: RunnerScene, tower: TowerScene, doodle: DoodleScene, sort: SortScene, jam: JamScene, merge: MergeScene, hole: HoleScene, rope: RopeScene, bolt: BoltScene, stack: StackScene });

const Home = {
  music: 'menu',
  bars: ['#2d1b69', '#120d26'],
  enter() {
    // 3 columns; a short last row is centred
    const n = MODES.length, cw = 164, gap = 12, ch = 132, pitch = 142;
    this.cards = MODES.map((m, i) => {
      const row = Math.floor(i / 3), inRow = Math.min(3, n - row * 3);
      const x0 = (W - (inRow * cw + (inRow - 1) * gap)) / 2;
      return { ...m, x: x0 + (i % 3) * (cw + gap), y: 248 + row * pitch, w: cw, h: ch };
    });
    this.shopBtn = { x: 30, y: 852, w: 230, h: 70, label: 'SHOP', color: '#a855f7', dark: '#7e22ce', size: 30 };
    this.soundBtn = { x: W - 82, y: 858, w: 56, h: 56 };
    this.wheelBtn = { x: 14, y: 16, w: 56, h: 56 };
    this.dailyBtn = { x: 150, y: 20, w: 150, h: 48 };
    this.trophyBtn = { x: 80, y: 16, w: 56, h: 56 };
    this.helpBtn = { x: 285, y: 852, w: 140, h: 70, label: 'HOW?', color: '#14b8a6', dark: '#0f766e', size: 28 };
    this.pressed = null;
    this.t = 0;
    this.stars = Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: Math.random() * 280, s: Math.random() * 2 + 1 }));
  },
  update(dt) { this.t += dt; },
  draw(ctx) {
    D.bg(ctx, '#2d1b69', '#120d26');
    for (const s of this.stars) {
      ctx.globalAlpha = 0.4 + 0.4 * Math.sin(this.t * 2 + s.x);
      ctx.fillStyle = '#fff';
      ctx.fillRect(s.x, s.y, s.s, s.s);
    }
    ctx.globalAlpha = 1;
    Hud.coins(ctx, W - 16, 40);
    this.drawTopButtons(ctx);
    // title
    ctx.save();
    ctx.translate(W / 2, 140);
    ctx.rotate(-0.04);
    const s = 1 + Math.sin(this.t * 3) * 0.02;
    ctx.scale(s, s);
    D.text(ctx, 'AD-VENTURE', 0, 0, 72, '#ffd23f', 'center', '#3b0764');
    ctx.restore();
    D.text(ctx, 'The games from the ads. Actually playable.', W / 2, 196, 19, '#fff', 'center', null, 800);
    // player level bar
    const pl = Save.data.plevel || 1, need = Meta.xpNeed(pl), xp = Save.data.xp || 0;
    D.rr(ctx, 90, 214, W - 180, 22, 11);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fill();
    D.rr(ctx, 90, 214, Math.max(22, (W - 180) * Math.min(1, xp / need)), 22, 11);
    ctx.fillStyle = '#a855f7';
    ctx.fill();
    D.text(ctx, `LV ${pl}   ${xp}/${need} XP`, W / 2, 226, 14, '#fff', 'center', '#1b1440');
    // stamp
    ctx.save();
    ctx.translate(W - 82, 92);
    ctx.rotate(0.25);
    D.rr(ctx, -58, -18, 116, 36, 6);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ff2d55';
    ctx.stroke();
    D.text(ctx, 'NO FAKE!', 0, 1, 20, '#ff2d55', 'center', null);
    ctx.restore();

    for (const c of this.cards) this.drawCard(ctx, c);
    D.button(ctx, this.shopBtn, this.t);
    D.button(ctx, this.helpBtn, this.t);
    Hud.iconBtn(ctx, this.soundBtn, 'gear');
  },
  drawTopButtons(ctx) {
    const w = this.wheelBtn, tr = this.trophyBtn;
    // wheel
    const cx = w.x + w.w / 2, cy = w.y + w.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.t * (Meta.canSpin() ? 2 : 0.3));
    const cols = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#a855f7', '#f97316'];
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.arc(0, 0, 26, (i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2);
      ctx.fillStyle = cols[i]; ctx.fill();
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, 26, 0, 7); ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
    if (Meta.canSpin()) {
      D.rr(ctx, cx - 26, cy + 18, 52, 20, 10);
      ctx.fillStyle = '#ff2d55'; ctx.fill();
      D.text(ctx, 'FREE', cx, cy + 29, 13, '#fff', 'center', null);
    }
    // daily
    const db = this.dailyBtn, done = Save.data.dailyDone === Meta.today();
    D.rr(ctx, db.x, db.y + 4, db.w, db.h, 24);
    ctx.fillStyle = done ? '#334155' : '#9f1239';
    ctx.fill();
    D.rr(ctx, db.x, db.y, db.w, db.h, 24);
    ctx.fillStyle = done ? '#475569' : '#e11d48';
    ctx.fill();
    D.text(ctx, done ? 'DAILY ✓' : 'DAILY x3', db.x + db.w / 2, db.y + db.h / 2 + 1, 20, '#fff');
    // trophy
    const tx = tr.x + tr.w / 2, ty = tr.y + tr.h / 2;
    ctx.beginPath(); ctx.arc(tx, ty, 27, 0, 7); ctx.fillStyle = '#5b4bb7'; ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath(); ctx.moveTo(tx - 13, ty - 14); ctx.lineTo(tx + 13, ty - 14); ctx.lineTo(tx + 9, ty + 2); ctx.lineTo(tx - 9, ty + 2); ctx.closePath(); ctx.fill();
    ctx.fillRect(tx - 3, ty + 2, 6, 8);
    ctx.fillRect(tx - 10, ty + 10, 20, 5);
    ctx.lineWidth = 3; ctx.strokeStyle = '#facc15';
    ctx.beginPath(); ctx.arc(tx - 13, ty - 7, 5, Math.PI * 0.5, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(tx + 13, ty - 7, 5, -Math.PI * 0.5, Math.PI * 0.5); ctx.stroke();
    D.text(ctx, Meta.unlockedCount() + '/' + ACHIEVEMENTS.length, tx, ty + 34, 13, '#fff', 'center', '#1b1440');
  },
  drawCard(ctx, c) {
    const pr = this.pressed === c ? 4 : 0;
    D.rr(ctx, c.x, c.y + 7, c.w, c.h, 22);
    ctx.fillStyle = c.dark;
    ctx.fill();
    D.rr(ctx, c.x, c.y + pr, c.w, c.h, 22);
    const g = ctx.createLinearGradient(0, c.y, 0, c.y + c.h);
    g.addColorStop(0, c.color);
    g.addColorStop(1, c.dark);
    ctx.fillStyle = g;
    ctx.fill();
    const y = c.y + pr;
    const ih = c.h - 62; // icon window height
    ctx.save();
    D.rr(ctx, c.x + 7, y + 7, c.w - 14, ih, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fill();
    ctx.clip();
    ctx.translate(c.x + c.w / 2, y + 7 + ih / 2);
    const k = Math.min((c.w - 14) / 215, ih / 135);
    ctx.scale(k, k);
    this.drawIcon(ctx, c.id, 0, 0);
    ctx.restore();
    // name: shrink to fit the card
    let size = 19;
    ctx.font = `900 ${size}px "Trebuchet MS", Arial, sans-serif`;
    const wmax = c.w - 12, tw = ctx.measureText(c.name).width;
    if (tw > wmax) size = Math.max(12, Math.floor(size * wmax / tw));
    D.text(ctx, c.name, c.x + c.w / 2, y + c.h - 34, size, '#fff');
    const lv = Save.data.level[c.id] || 1;
    D.rr(ctx, c.x + c.w / 2 - 44, y + c.h - 24, 88, 19, 9);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fill();
    D.text(ctx, 'LEVEL ' + lv, c.x + c.w / 2, y + c.h - 14, 13, '#ffd23f');
  },
  drawIcon(ctx, id, x, y) {
    const t = this.t;
    if (id === 'pin') {
      ctx.fillStyle = '#ffd23f';
      for (let i = 0; i < 14; i++) {
        ctx.beginPath();
        ctx.arc(x - 35 + (i % 7) * 11, y - 40 + Math.floor(i / 7) * 10, 5.5, 0, 7);
        ctx.fill();
      }
      const off = (Math.sin(t * 2) + 1) * 10;
      ctx.strokeStyle = '#d4d4d8'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 45 + off, y - 22); ctx.lineTo(x + 40 + off, y - 22); ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x + 50 + off, y - 22, 8, 0, 7); ctx.stroke();
      D.hero(ctx, x, y + 50, 0.6, Save.skin(), { scared: true });
    } else if (id === 'runner') {
      ctx.fillStyle = '#4ade80';
      D.rr(ctx, x - 55, y - 48, 50, 38, 6); ctx.fill();
      ctx.fillStyle = '#f87171';
      D.rr(ctx, x + 5, y - 48, 50, 38, 6); ctx.fill();
      D.text(ctx, 'x2', x - 30, y - 28, 22, '#fff');
      D.text(ctx, '-5', x + 30, y - 28, 22, '#fff');
      const sk = Save.skin();
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, r = 6 * Math.sqrt(i);
        const ux = x + Math.cos(a) * r * 1.6, uy = y + 30 + Math.sin(a) * r * 0.7 + Math.abs(Math.sin(t * 10 + i)) * -3;
        ctx.fillStyle = sk.body;
        ctx.beginPath(); ctx.arc(ux, uy, 6, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffd7b0';
        ctx.beginPath(); ctx.arc(ux, uy - 8, 4, 0, 7); ctx.fill();
      }
    } else if (id === 'rope') {
      const ang = Math.sin(t * 2.2) * 0.4, px = x, py = y - 60, len = 70;
      const bx = px + Math.sin(ang) * len, by = py + Math.cos(ang) * len;
      ctx.strokeStyle = '#d6a15b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(bx, by); ctx.stroke();
      ctx.fillStyle = '#64748b'; ctx.beginPath(); ctx.arc(px, py, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.arc(bx, by + 12, 16, 0, 7); ctx.fill();
      ctx.fillStyle = '#22c55e'; ctx.beginPath(); ctx.ellipse(bx + 8, by - 5, 8, 4, -0.4, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.beginPath(); ctx.ellipse(bx - 6, by + 5, 4, 3, -0.6, 0, 7); ctx.fill();
      ctx.fillStyle = '#92400e'; D.rr(ctx, x + 45, y + 28, 50, 36, 6); ctx.fill();
      ctx.fillStyle = '#facc15'; ctx.fillRect(x + 41, y + 25, 58, 6);
      D.text(ctx, '✂', x - 55, y + 38, 36, '#fff', 'center', null);
    } else if (id === 'bolt') {
      ctx.save(); ctx.rotate(-0.25);
      ctx.fillStyle = '#94a3b8'; D.rr(ctx, x - 80, y - 28, 160, 40, 12); ctx.fill();
      ctx.fillStyle = '#fda4af'; ctx.save(); ctx.rotate(0.9); D.rr(ctx, x - 60, y - 6, 120, 36, 12); ctx.fill(); ctx.restore();
      ctx.restore();
      const bc = ['#ef4444', '#3b82f6', '#facc15', '#22c55e'];
      [[-56, -34], [0, -14], [52, 2], [-16, 30]].forEach(([bx, by], i) => {
        ctx.fillStyle = bc[i]; ctx.beginPath(); ctx.arc(x + bx, y + by, 12, 0, 7); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 3;
        ctx.save(); ctx.translate(x + bx, y + by); ctx.rotate(t * 2 + i);
        ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.moveTo(0, -6); ctx.lineTo(0, 6); ctx.stroke(); ctx.restore();
      });
    } else if (id === 'stack') {
      const cols = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6'];
      const ws = [96, 84, 88, 72];
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = cols[i]; D.rr(ctx, x - ws[i] / 2 + (i % 2 ? 4 : -3), y + 44 - i * 26, ws[i], 24, 6); ctx.fill();
      }
      const mx = x + Math.sin(t * 2.4) * 50;
      ctx.fillStyle = '#a855f7'; D.rr(ctx, mx - 34, y - 66, 68, 24, 6); ctx.fill();
    } else if (id === 'hole') {
      const r = 36 + Math.sin(t * 2) * 6;
      ctx.fillStyle = '#000';
      ctx.beginPath(); ctx.arc(x, y + 10, r, 0, 7); ctx.fill();
      ctx.strokeStyle = Save.skin().body; ctx.lineWidth = 5; ctx.stroke();
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(x - 60, y - 30, 14, 0, 7); ctx.fill();
      ctx.fillStyle = '#b45309'; ctx.fillRect(x + 45, y - 50, 30, 30);
      ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.arc(x + 70, y + 40, 18, 0, 7); ctx.fill();
    } else if (id === 'merge') {
      D.hero(ctx, x - 50, y + 50, 0.7, Save.skin(), {});
      D.hero(ctx, x + 50, y + 50, 0.7, Save.skin(), {});
      const k = (Math.sin(t * 3) + 1) / 2;
      D.text(ctx, '+', x, y + 10, 40, '#fff');
      D.text(ctx, 'LV2', x, y - 45 - k * 8, 30, '#ffd23f');
    } else if (id === 'jam') {
      ctx.fillStyle = '#475569';
      ctx.fillRect(-100, -70, 200, 140);
      const cars = [[-60, -30, 0, '#ef4444'], [0, -30, 1, '#3b82f6'], [55, 20, 0, '#facc15'], [-30, 30, 0, '#22c55e']];
      cars.forEach(([cx, cy, vert, col], k) => {
        const off = k === 0 ? -((t * 60) % 120) : 0;
        ctx.fillStyle = col;
        if (vert) D.rr(ctx, x + cx - 16, y + cy - 34, 32, 68, 8);
        else D.rr(ctx, x + cx - 34 + off, y + cy - 16, 68, 32, 8);
        ctx.fill();
      });
    } else if (id === 'sort') {
      const cols = ['#ef4444', '#3b82f6', '#facc15'];
      for (let k = 0; k < 3; k++) {
        const tx = x - 40 + k * 40, ty = y - 32;
        for (let j = 0; j < 3; j++) {
          ctx.fillStyle = cols[(k + j * (k === 1 ? 1 : 0)) % 3];
          ctx.fillRect(tx - 11, ty + 50 - j * 16, 22, 16);
        }
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(tx - 12, ty); ctx.lineTo(tx - 12, ty + 58); ctx.arc(tx, ty + 58, 12, Math.PI, 0, true); ctx.lineTo(tx + 12, ty); ctx.stroke();
      }
    } else if (id === 'doodle') {
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(x - 70, y - 60, 140, 120);
      D.hero(ctx, x, y + 42, 0.55, Save.skin(), { scared: true });
      ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(x, y + 42, 50, Math.PI, Math.PI + Math.min(Math.PI, (t % 3) * 1.6)); ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const bx = x - 40 + Math.sin(t * 3 + i * 2) * 30 + i * 14, by = y - 35 + Math.cos(t * 4 + i) * 10;
        ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.ellipse(bx, by, 6, 4, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#111'; ctx.fillRect(bx - 1, by - 4, 2, 8);
      }
    } else {
      ctx.fillStyle = '#6b5b95';
      ctx.fillRect(x + 5, y - 55, 50, 110);
      ctx.fillStyle = '#3b2f63';
      ctx.fillRect(x + 9, y - 51, 42, 48);
      ctx.fillRect(x + 9, y + 3, 42, 48);
      D.goblin(ctx, x + 30, y - 6, 0.5, {});
      D.goblin(ctx, x + 30, y + 49, 0.5, { color: '#a3e635' });
      D.text(ctx, '25', x + 30, y - 40, 16, '#f87171');
      D.text(ctx, '8', x + 30, y + 15, 16, '#4ade80');
      D.hero(ctx, x - 28, y + 49, 0.6, Save.skin(), {});
      D.text(ctx, '10', x - 28, y - 10, 18, '#7cf0a0');
    }
  },
  down(x, y) {
    for (const c of this.cards) if (D.hit(c, x, y)) this.pressed = c;
    if (D.hit(this.shopBtn, x, y)) this.shopBtn.pressed = true;
    if (D.hit(this.helpBtn, x, y)) this.helpBtn.pressed = true;
  },
  up(x, y) {
    const p = this.pressed;
    this.pressed = null;
    const shop = this.shopBtn.pressed, help = this.helpBtn.pressed;
    this.shopBtn.pressed = this.helpBtn.pressed = false;
    if (p && D.hit(p, x, y)) {
      Sfx.click();
      Game.go(ModeHub, p.id);
      return;
    }
    if (shop && D.hit(this.shopBtn, x, y)) { Sfx.click(); Game.go(Shop); return; }
    if (help && D.hit(this.helpBtn, x, y)) { Sfx.click(); Game.show(Help); return; }
    if (D.hit(this.soundBtn, x, y)) { Sfx.click(); Game.show(Settings); }
    if (D.hit(this.wheelBtn, x, y)) { Sfx.click(); Game.show(Wheel); }
    if (D.hit(this.dailyBtn, x, y)) { Sfx.click(); Game.show(Daily); }
    if (D.hit(this.trophyBtn, x, y)) { Sfx.click(); Game.show(Trophies); }
  },
};

// ---------- per-mode hub: play button + level grid ----------
const MODE_TIPS = {
  pin: ['Think before you pull.', 'Water turns lava to stone.', 'Lava is great for goblins.'],
  runner: ['x2 beats +10 when you are big.', 'Saws move. Time your dash.', 'Save runners for the stairs bonus.'],
  tower: ['Beat the smallest enemy first.', 'Multiply potions are better later.', 'Take traps early, while they hurt less.'],
  doodle: ['Use walls to save ink.', 'Bees go around. Close every gap.', 'Less ink = more stars.'],
  sort: ['Use empty tubes wisely.', 'Undo is free. Use it.', 'Finish one color at a time.'],
  hole: ['Eat the small stuff first.', 'Big things wobble when you are too small.', 'Faster = more stars.'],
  merge: ['Merged units are 2.2x stronger.', 'Swords in front, archers behind.', 'Giants (level 4+) soak up hits.', 'Leftover gold becomes coins.'],
  jam: ['Cars at the edges usually go first.', 'Look where each arrow points.', 'Plan the order, then tap.'],
  rope: ['Swipe across a rope to cut it.', 'Cutting later makes the apple swing.', 'Fewer cuts = more stars.'],
  bolt: ['Bolts under a plate are locked.', 'Group colors before the tray fills.', 'Undo is free. Use it.'],
  stack: ['Perfect drops snap and keep your width.', 'Three perfects in a row grow the block.', 'Tap when the block is centered.'],
};

const ModeHub = {
  music: 'menu',
  enter(mode) {
    this.mode = mode || this.mode;
    this.m = MODES.find(x => x.id === this.mode);
    this.bars = [this.m.dark, '#120d26'];
    this.t = 0;
    this.back = { x: 14, y: 16, w: 50, h: 50 };
    const cur = Save.data.level[this.mode] || 1;
    this.per = 25;
    this.page = Math.floor((cur - 1) / this.per);
    this.play = { x: W / 2 - 170, y: 230, w: 340, h: 96, label: 'PLAY  LEVEL ' + cur, size: 34, pulse: true, color: this.m.color, dark: this.m.dark };
    this.prev = { x: 40, y: 860, w: 100, h: 60, label: '<', size: 34, color: '#6366f1', dark: '#4338ca' };
    this.next = { x: W - 140, y: 860, w: 100, h: 60, label: '>', size: 34, color: '#6366f1', dark: '#4338ca' };
    this.pressed = null;
  },
  update(dt) { this.t += dt; },
  draw(ctx) {
    D.bg(ctx, this.m.dark, '#120d26');
    Hud.iconBtn(ctx, this.back, 'home');
    Hud.coins(ctx, W - 16, 40);
    D.text(ctx, this.m.name, W / 2, 110, 46, '#fff');
    D.text(ctx, this.m.desc, W / 2, 158, 20, '#e9d5ff', 'center', null, 800);
    const tips = MODE_TIPS[this.mode] || [];
    if (tips.length) D.text(ctx, '💡 ' + tips[Math.floor(this.t / 4) % tips.length], W / 2, 192, 18, '#ffd23f', 'center', null, 800);
    D.button(ctx, this.play, this.t);
    const cur = Save.data.level[this.mode] || 1;
    const maxPage = Math.floor((cur - 1) / this.per);
    D.text(ctx, 'LEVELS', 40, 370, 24, '#fff', 'left');
    const allStars = Save.data.stars || {};
    const starSum = Object.keys(allStars).filter(k => k.startsWith(this.mode) && /\d+$/.test(k.slice(this.mode.length))).reduce((a, k) => a + allStars[k], 0);
    if (starSum) D.text(ctx, '★ ' + starSum, W / 2, 370, 22, '#facc15');
    D.text(ctx, `${this.page + 1} / ${maxPage + 1}`, W - 40, 370, 20, '#c4b5fd', 'right');
    const stars = Save.data.stars || {};
    for (let i = 0; i < this.per; i++) {
      const n = this.page * this.per + i + 1;
      const col = i % 5, row = Math.floor(i / 5);
      const x = 40 + col * 94, y = 395 + row * 92;
      const open = n <= cur;
      const isCur = n === cur;
      D.rr(ctx, x, y + 5, 82, 80, 16);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fill();
      D.rr(ctx, x, y + (this.pressed === n ? 4 : 0), 82, 80, 16);
      ctx.fillStyle = isCur ? this.m.color : open ? '#3b2f73' : '#1f1a3a';
      ctx.fill();
      if (isCur) { ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); }
      D.text(ctx, open ? String(n) : '🔒', x + 41, y + 34, open ? 28 : 22, open ? '#fff' : '#64748b');
      const st = stars[this.mode + n];
      if (st) D.text(ctx, '★'.repeat(st) + '☆'.repeat(3 - st), x + 41, y + 64, 15, '#facc15', 'center', null);
      else if (open && !isCur) D.text(ctx, '✓', x + 41, y + 64, 18, '#7cf0a0', 'center', null);
    }
    this.prev.hidden = this.page <= 0;
    this.next.hidden = this.page >= maxPage;
    if (!this.prev.hidden) D.button(ctx, this.prev, this.t);
    if (!this.next.hidden) D.button(ctx, this.next, this.t);
  },
  cellAt(x, y) {
    for (let i = 0; i < this.per; i++) {
      const col = i % 5, row = Math.floor(i / 5);
      const cx = 40 + col * 94, cy = 395 + row * 92;
      if (x >= cx && x <= cx + 82 && y >= cy && y <= cy + 80) return this.page * this.per + i + 1;
    }
    return 0;
  },
  down(x, y) {
    if (D.hit(this.back, x, y)) this.back.pressed = true;
    if (D.hit(this.play, x, y)) this.play.pressed = true;
    const n = this.cellAt(x, y);
    if (n && n <= (Save.data.level[this.mode] || 1)) this.pressed = n;
  },
  up(x, y) {
    const scene = MODE_SCENES()[this.mode];
    if (this.back.pressed && D.hit(this.back, x, y)) { this.back.pressed = false; Sfx.click(); Game.go(Home); return; }
    this.back.pressed = false;
    if (this.play.pressed && D.hit(this.play, x, y)) { Sfx.click(); Game.go(scene, Save.data.level[this.mode] || 1); return; }
    this.play.pressed = false;
    if (!this.prev.hidden && D.hit(this.prev, x, y)) { this.page--; Sfx.click(); }
    if (!this.next.hidden && D.hit(this.next, x, y)) { this.page++; Sfx.click(); }
    const n = this.cellAt(x, y);
    if (n && n === this.pressed) { Sfx.click(); Game.go(scene, n); }
    this.pressed = null;
  },
  key(k) { if (k === 'Escape') Game.go(Home); },
};

// ---------- first-time card for each mode ----------
const MODE_HOWTO = {
  pin: 'Tap a pin to pull it out. Get gold to the hero; keep lava away from him.',
  runner: 'Hold and drag to steer. Run through the gate that makes your crowd bigger.',
  tower: 'Tap a room to fight it. You can only beat SMALLER numbers. Clear every room.',
  doodle: 'Draw one line around the hero. It turns solid. Survive the bees for 7 seconds.',
  sort: 'Tap a tube, then tap another to pour. Make every tube a single color.',
  jam: 'Tap a car and it drives where its arrow points. Clear the parking lot.',
  merge: 'Buy units. Drag two equal units together to merge. Then press FIGHT.',
  hole: 'Drag the hole around. Swallow anything smaller. Eat everything in time.',
  rope: 'Swipe across a rope to cut it. Drop the apple into the basket. Spikes and the floor lose.',
  bolt: 'Tap a free bolt to unscrew it into the tray. Three of a color vanish. Do not overflow the tray.',
  stack: 'Tap to drop the sliding block. Only the overlap stays. Reach the target height.',
};
const FirstTime = {
  enter(mode) {
    this.mode = mode;
    this.m = MODES.find(x => x.id === mode);
    this.t = 0;
    this.ok = { x: W / 2 - 120, y: 760, w: 240, h: 80, label: "LET'S GO", size: 32, pulse: true, color: this.m.color, dark: this.m.dark };
  },
  update(dt) { this.t += dt; },
  wrap(ctx, text, x, y, maxW, size, color) {
    ctx.font = `800 ${size}px "Trebuchet MS", Arial, sans-serif`;
    const words = text.split(' ');
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && line) { D.text(ctx, line, x, y, size, color, 'center', null, 800); line = w; y += size * 1.3; }
      else line = test;
    }
    if (line) D.text(ctx, line, x, y, size, color, 'center', null, 800);
    return y;
  },
  draw(ctx) {
    ctx.fillStyle = 'rgba(8,4,24,0.88)';
    ctx.fillRect(0, 0, W, H);
    D.rr(ctx, 40, 150, W - 80, 720, 28);
    ctx.fillStyle = '#2d1b69';
    ctx.fill();
    D.text(ctx, 'HOW TO PLAY', W / 2, 200, 24, '#c4b5fd');
    D.text(ctx, this.m.name, W / 2, 245, 40, this.m.color);
    ctx.save();
    D.rr(ctx, 90, 280, W - 180, 230, 20);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fill();
    ctx.clip();
    ctx.translate(W / 2, 395);
    ctx.scale(1.4, 1.4);
    Home.drawIcon.call({ t: this.t }, ctx, this.mode, 0, 0);
    ctx.restore();
    const y = this.wrap(ctx, MODE_HOWTO[this.mode] || '', W / 2, 560, W - 140, 22, '#fff');
    const tip = (MODE_TIPS[this.mode] || [])[0];
    if (tip) D.text(ctx, '💡 ' + tip, W / 2, y + 60, 18, '#ffd23f', 'center', null, 800);
    D.button(ctx, this.ok, this.t);
  },
  down(x, y) { if (D.hit(this.ok, x, y)) this.ok.pressed = true; },
  up(x, y) {
    if (this.ok.pressed && D.hit(this.ok, x, y)) {
      Sfx.click();
      Save.data.seenMode = Save.data.seenMode || {};
      Save.data.seenMode[this.mode] = true;
      Save.save();
      Game.overlay = null;
    }
    this.ok.pressed = false;
  },
};

// ---------- daily challenge ----------
const Daily = {
  pick() {
    const d = new Date();
    const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
    const r = U.rng(day * 2654435761);
    const mode = MODES[day % MODES.length].id;
    let level;
    if (mode === 'pin') level = 1 + Math.floor(r() * PinLevels.count * 2);
    else if (mode === 'doodle') level = 1 + Math.floor(r() * DoodleLevels.count * 2);
    else level = 6 + Math.floor(r() * 20);
    return { mode, level };
  },
  enter() {
    this.c = this.pick();
    this.m = MODES.find(x => x.id === this.c.mode);
    this.play = { x: W / 2 - 140, y: 640, w: 280, h: 84, label: 'PLAY', size: 36, pulse: true, color: this.m.color, dark: this.m.dark };
    this.close = { x: W / 2 - 90, y: 750, w: 180, h: 56, label: 'CLOSE', size: 22, color: '#6366f1', dark: '#4338ca' };
  },
  draw(ctx) {
    ctx.fillStyle = 'rgba(8,4,24,0.88)';
    ctx.fillRect(0, 0, W, H);
    D.rr(ctx, 40, 200, W - 80, 640, 28);
    ctx.fillStyle = '#2d1b69';
    ctx.fill();
    D.text(ctx, 'DAILY CHALLENGE', W / 2, 260, 38, '#ffd23f');
    const d = new Date();
    D.text(ctx, d.toDateString(), W / 2, 300, 20, '#c4b5fd', 'center', null, 800);
    D.rr(ctx, 80, 340, W - 160, 200, 24);
    ctx.fillStyle = this.m.color;
    ctx.fill();
    D.text(ctx, this.m.name, W / 2, 395, 36, '#fff');
    D.text(ctx, 'Level ' + this.c.level, W / 2, 445, 30, '#fff');
    D.text(ctx, 'Does not change your progress', W / 2, 500, 17, '#fff', 'center', null, 700);
    const done = Save.data.dailyDone === Meta.today();
    D.text(ctx, done ? 'Done today! Come back tomorrow.' : 'Win it for TRIPLE coins!', W / 2, 590, 24, done ? '#7cf0a0' : '#ffd23f');
    this.play.label = done ? 'PLAY AGAIN' : 'PLAY';
    D.button(ctx, this.play, Game.t);
    D.button(ctx, this.close, Game.t);
  },
  down(x, y) {
    if (D.hit(this.play, x, y)) {
      Sfx.click();
      const scene = MODE_SCENES()[this.c.mode];
      Game.go(scene, this.c.level);
      Game.daily = { mode: this.c.mode, level: this.c.level };
    } else if (D.hit(this.close, x, y)) { Sfx.click(); Game.overlay = null; }
  },
};

// ---------- first-launch intro (an "ad" for the game, played straight) ----------
const Intro = {
  music: 'menu',
  bars: ['#1e1b4b', '#0b0820'],
  enter() { this.t = 0; },
  update(dt) { this.t += dt; },
  draw(ctx) {
    const t = this.t;
    D.bg(ctx, '#1e1b4b', '#0b0820');
    const lines = [
      [0.3, 'You saw the ad.', '#fff'],
      [1.4, 'You downloaded the game.', '#fff'],
      [2.5, 'It was a DIFFERENT game.', '#ff6b6b'],
      [4.0, 'Not this time.', '#7cf0a0'],
    ];
    lines.forEach(([at, str, col], i) => {
      if (t < at) return;
      const k = U.ease(Math.min(1, (t - at) * 3));
      ctx.globalAlpha = k;
      D.text(ctx, str, W / 2, 260 + i * 70 + (1 - k) * 20, i === 3 ? 44 : 32, col);
      ctx.globalAlpha = 1;
    });
    if (t > 2.5 && t < 4) {
      // "fake ad" phone with an X that is impossible to hit
      ctx.save();
      ctx.translate(W / 2, 640);
      ctx.rotate(Math.sin(t * 20) * 0.04);
      D.rr(ctx, -90, -120, 180, 240, 20);
      ctx.fillStyle = '#334155'; ctx.fill();
      D.text(ctx, 'FAKE AD', 0, -20, 30, '#ff2d55');
      D.text(ctx, '✕', 70, -100, 22, '#94a3b8', 'center', null);
      ctx.restore();
    }
    if (t > 4.3) {
      D.hero(ctx, W / 2, 720, 2, Save.skin(), { happy: true, cheer: Math.sin(t * 8) > 0, bob: -Math.abs(Math.sin(t * 8)) * 10 });
      ctx.globalAlpha = 0.6 + Math.sin(t * 5) * 0.4;
      D.text(ctx, 'tap to start', W / 2, 860, 26, '#ffd23f');
      ctx.globalAlpha = 1;
    }
  },
  up() {
    if (this.t < 1) return;
    Save.data.seenIntro = true;
    Save.save();
    Game.go(Home);
  },
};

// ---------- settings ----------
const Settings = {
  enter() {
    this.confirmReset = false;
    this.rows = [
      { key: 'sound', label: 'Sound effects' },
      { key: 'music', label: 'Music' },
      { key: 'vibrate', label: 'Vibration' },
      { key: 'symbols', label: 'Color symbols', def: false },
    ];
    this.rows.forEach((r, i) => { r.y = 290 + i * 76; });
    this.reset = { x: W / 2 - 140, y: 590, w: 280, h: 64, label: 'RESET PROGRESS', size: 22, color: '#e11d48', dark: '#9f1239' };
    this.close = { x: W / 2 - 110, y: 760, w: 220, h: 72, label: 'CLOSE', size: 30 };
  },
  draw(ctx) {
    ctx.fillStyle = 'rgba(8,4,24,0.85)';
    ctx.fillRect(0, 0, W, H);
    D.rr(ctx, 40, 170, W - 80, 700, 28);
    ctx.fillStyle = '#2d1b69';
    ctx.fill();
    D.text(ctx, 'SETTINGS', W / 2, 225, 42, '#ffd23f');
    for (const r of this.rows) {
      const on = r.def === false ? !!Save.data[r.key] : Save.data[r.key] !== false;
      D.text(ctx, r.label, 80, r.y, 26, '#fff', 'left');
      const sx = W - 170, sy = r.y - 22;
      D.rr(ctx, sx, sy, 92, 44, 22);
      ctx.fillStyle = on ? '#34c759' : '#475569';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(on ? sx + 70 : sx + 22, r.y, 18, 0, 7);
      ctx.fillStyle = '#fff';
      ctx.fill();
      r.hit = { x: 60, y: sy - 10, w: W - 120, h: 64 };
    }
    this.reset.label = this.confirmReset ? 'TAP AGAIN TO RESET' : 'RESET PROGRESS';
    D.button(ctx, this.reset, Game.t);
    D.text(ctx, 'Coins, levels and skins are saved on this device.', W / 2, 690, 16, '#c4b5fd', 'center', null, 700);
    D.text(ctx, 'AD-VENTURE v' + (window.APP_VERSION || '1.0'), W / 2, 715, 16, '#8b7fc7', 'center', null, 700);
    D.button(ctx, this.close, Game.t);
  },
  down(x, y) {
    for (const b of [this.reset, this.close]) if (D.hit(b, x, y)) b.pressed = true;
  },
  up(x, y) {
    for (const r of this.rows) {
      if (D.hit(r.hit, x, y)) {
        Save.data[r.key] = r.def === false ? !Save.data[r.key] : Save.data[r.key] === false;
        Save.save();
        Music.applyVolume();
        Sfx.click();
        if (r.key === 'vibrate') buzz(40);
      }
    }
    if (this.reset.pressed && D.hit(this.reset, x, y)) {
      if (this.confirmReset) {
        Save.data = Save.defaults();
        Save.save();
        Sfx.lose();
        Game.go(Home);
      } else {
        this.confirmReset = true;
        Sfx.click();
      }
    }
    if (this.close.pressed && D.hit(this.close, x, y)) { Sfx.click(); Game.overlay = null; }
    this.reset.pressed = this.close.pressed = false;
  },
};

// ---------- help ----------
const Help = {
  enter() {
    this.ok = { x: W / 2 - 110, y: 790, w: 220, h: 74, label: 'GOT IT', size: 30 };
  },
  draw(ctx) {
    ctx.fillStyle = 'rgba(8,4,24,0.85)';
    ctx.fillRect(0, 0, W, H);
    D.rr(ctx, 30, 110, W - 60, 780, 28);
    ctx.fillStyle = '#2d1b69';
    ctx.fill();
    D.text(ctx, 'HOW TO PLAY', W / 2, 146, 38, '#ffd23f');
    const rows = [
      ['PIN RESCUE', '#f59e0b', ['Pull pins: gold to the hero, lava away.']],
      ['GATE RUSH', '#3b82f6', ['Drag to steer. Pick the better math gate.']],
      ['POWER TOWER', '#ef4444', ['Tap rooms. Beat only SMALLER numbers.']],
      ['DOODLE SHIELD', '#10b981', ['Draw ONE line. Survive the bees 7s.']],
      ['COLOR SORT', '#06b6d4', ['Tap a tube, then where to pour.']],
      ['JAM BUSTER', '#f43f5e', ['Tap a car: it drives where it points.']],
      ['MERGE ARMY', '#84cc16', ['Buy, drag equal units together, FIGHT!']],
      ['HUNGRY HOLE', '#94a3b8', ['Drag the hole. Eat what fits. Eat it ALL.']],
      ['SNIP & SNACK', '#14b8a6', ['Swipe ropes to cut. Feed the hero the apple.']],
      ['BOLT BOARD', '#818cf8', ['Unscrew free bolts. Match 3 colors in the tray.']],
      ['PERFECT STACK', '#38bdf8', ['Tap to drop the block. Stack it as high as asked.']],
    ];
    let y = 188;
    for (const [title, col, lines] of rows) {
      D.text(ctx, title, 60, y, 21, col, 'left');
      y += 23;
      for (const l of lines) {
        D.text(ctx, '• ' + l, 66, y, 17, '#fff', 'left', null, 700);
        y += 22;
      }
      y += 7;
    }
    D.text(ctx, 'Coins buy skins and upgrades in the SHOP.', W / 2, 772, 19, '#7cf0a0', 'center', null, 700);
    D.button(ctx, this.ok, Game.t);
  },
  down(x, y) { if (D.hit(this.ok, x, y)) this.ok.pressed = true; },
  up(x, y) {
    if (this.ok.pressed && D.hit(this.ok, x, y)) { Sfx.click(); Game.overlay = null; }
    this.ok.pressed = false;
  },
};

// ---------- shop ----------
const Shop = {
  music: 'menu',
  bars: ['#3b1d6e', '#140b2e'],
  enter() {
    this.back = { x: 14, y: 16, w: 50, h: 50 };
    this.t = 0;
    this.msg = '';
    this.msgT = 0;
    this.page = this.page || 0;
    this.layoutItems();
    this.prev = { x: 30, y: 108, w: 56, h: 40, label: '<', size: 26, color: '#6366f1', dark: '#4338ca' };
    this.next = { x: W - 86, y: 108, w: 56, h: 40, label: '>', size: 26, color: '#6366f1', dark: '#4338ca' };
    this.ups = [
      { id: 'crowd', name: 'Bigger Crowd', desc: 'GATE RUSH: +2 starting runners', y: 682 },
      { id: 'power', name: 'Protein Shake', desc: 'POWER TOWER: +3 starting power', y: 766 },
      { id: 'income', name: 'Fat Wallet', desc: 'All modes: +10% coins', y: 850 },
    ];
  },
  layoutItems() {
    const list = SKINS.slice(this.page * 6, this.page * 6 + 6);
    this.items = list.map((s, i) => ({
      skin: s, x: 30 + (i % 3) * 163, y: 160 + Math.floor(i / 3) * 242, w: 150, h: 228,
    }));
  },
  upCost(id) {
    const lv = Save.data.upgrades[id] || 0;
    return Math.floor((id === 'crowd' ? 150 : id === 'power' ? 200 : 250) * Math.pow(1.6, lv));
  },
  update(dt) { this.t += dt; if (this.msgT > 0) this.msgT -= dt; },
  draw(ctx) {
    D.bg(ctx, '#3b1d6e', '#140b2e');
    Hud.iconBtn(ctx, this.back, 'home');
    D.text(ctx, 'SHOP', W / 2, 40, 40, '#ffd23f');
    Hud.coins(ctx, W - 16, 40);
    const pages = Math.ceil(SKINS.length / 6);
    D.text(ctx, `SKINS  ${this.page + 1}/${pages}`, W / 2, 128, 24, '#fff');
    this.prev.hidden = this.page === 0;
    this.next.hidden = this.page >= pages - 1;
    if (!this.prev.hidden) D.button(ctx, this.prev, this.t);
    if (!this.next.hidden) D.button(ctx, this.next, this.t);
    for (const it of this.items) {
      const s = it.skin;
      const owned = Save.data.skins.includes(s.id);
      const on = Save.data.skin === s.id;
      D.rr(ctx, it.x, it.y, it.w, it.h, 18);
      ctx.fillStyle = on ? '#4c1d95' : '#2a1f5c';
      ctx.fill();
      if (on) { ctx.lineWidth = 4; ctx.strokeStyle = '#ffd23f'; ctx.stroke(); }
      D.hero(ctx, it.x + it.w / 2, it.y + 140, 1.25, s, { bob: Math.sin(this.t * 3 + it.x) * 2, happy: on });
      D.text(ctx, s.name, it.x + it.w / 2, it.y + 165, 22, '#fff');
      const label = on ? 'EQUIPPED' : owned ? 'USE' : '';
      if (label) {
        D.text(ctx, label, it.x + it.w / 2, it.y + 205, 20, on ? '#ffd23f' : '#7cf0a0');
      } else {
        const can = Save.data.coins >= s.price;
        D.coin(ctx, it.x + 38, it.y + 205, 11);
        D.text(ctx, U.fmt(s.price), it.x + 56, it.y + 206, 22, can ? '#ffd23f' : '#999', 'left');
      }
    }
    D.text(ctx, 'UPGRADES', 30, 658, 24, '#fff', 'left');
    for (const u of this.ups) {
      D.rr(ctx, 30, u.y, W - 60, 76, 16);
      ctx.fillStyle = '#2a1f5c';
      ctx.fill();
      const lv = Save.data.upgrades[u.id] || 0;
      D.text(ctx, `${u.name}  Lv ${lv}`, 50, u.y + 25, 22, '#fff', 'left');
      D.text(ctx, u.desc, 50, u.y + 54, 15, '#c4b5fd', 'left', null, 700);
      const cost = this.upCost(u.id);
      u.btn = { x: W - 186, y: u.y + 12, w: 136, h: 50, label: U.fmt(cost), size: 24, disabled: Save.data.coins < cost, color: '#f59e0b', dark: '#b45309' };
      D.button(ctx, u.btn, this.t);
      D.coin(ctx, W - 168, u.y + 37, 10);
    }
    if (this.msgT > 0) {
      ctx.globalAlpha = Math.min(1, this.msgT * 2);
      D.text(ctx, this.msg, W / 2, 920, 26, '#ffd23f');
      ctx.globalAlpha = 1;
    }
  },
  flash(m) { this.msg = m; this.msgT = 1.6; },
  down() {},
  up(x, y) {
    if (D.hit(this.back, x, y)) { Sfx.click(); Game.go(Home); return; }
    if (!this.prev.hidden && D.hit(this.prev, x, y)) { this.page--; this.layoutItems(); Sfx.click(); return; }
    if (!this.next.hidden && D.hit(this.next, x, y)) { this.page++; this.layoutItems(); Sfx.click(); return; }
    for (const it of this.items) {
      if (!D.hit(it, x, y)) continue;
      const s = it.skin;
      if (Save.data.skins.includes(s.id)) {
        Save.data.skin = s.id;
        Save.save();
        Sfx.click();
      } else if (Save.data.coins >= s.price) {
        Save.data.coins -= s.price;
        Save.data.skins.push(s.id);
        Save.data.skin = s.id;
        Save.save();
        Meta.check();
        Sfx.win();
        this.flash(s.name + ' unlocked!');
      } else {
        Sfx.hurt();
        this.flash('Not enough coins. Go play!');
      }
    }
    for (const u of this.ups) {
      if (u.btn && D.hit(u.btn, x, y)) {
        const cost = this.upCost(u.id);
        if (Save.data.coins >= cost) {
          Save.data.coins -= cost;
          Save.data.upgrades[u.id]++;
          Save.save();
          Sfx.power();
          this.flash(u.name + ' upgraded!');
        } else {
          Sfx.hurt();
          this.flash('Not enough coins.');
        }
      }
    }
  },
};

// ---------- result popup (shared by all modes) ----------
// opts: { win, mode, level, reward, title, reason, stats: [[label, value]], scene }
const Result = {
  enter(o) {
    this.o = o;
    this.t = 0;
    this.shown = 0;
    this.fx = [];
    this.skip = null;
    this.chestBtn = null;
    this.flyers = [];
    const by = 640;
    const dl = Game.daily;
    o.daily = !!(dl && dl.mode === o.mode && dl.level === o.level);
    if (o.win && o.daily && Save.data.dailyDone !== Meta.today()) {
      o.reward *= 3;
      o.title = 'DAILY DONE!';
      Save.data.dailyDone = Meta.today();
      Meta.toast('📅 Daily challenge!', 'Triple coins');
    }
    if (o.win) {
      if (!o.daily) {
        Save.data.best[o.mode] = Math.max(Save.data.best[o.mode] || 0, o.level);
        Save.data.level[o.mode] = Math.max(Save.data.level[o.mode] || 1, o.level + 1);
      }
      Save.addCoins(o.reward);
      if (o.army) Meta.event('army', { n: o.army });
      if (o.power) Meta.event('power', { n: o.power });
      Meta.event('earn', { amount: o.reward });
      Meta.event('win', { mode: o.mode, stars: o.stars });
      Meta.addXp(10 + Math.min(40, o.level) + (o.stars || 0) * 5);
      Save.data.chest = Math.min(CHEST_WINS, (Save.data.chest || 0) + 1);
      Save.save();
      Sfx.win();
      this.main = { x: W / 2 - 150, y: by, w: 300, h: 86, label: o.daily ? 'AWESOME' : 'NEXT LEVEL', size: 34, pulse: true };
      this.alt = { x: W / 2 - 100, y: by + 112, w: 200, h: 62, label: 'HOME', size: 24, color: '#6366f1', dark: '#4338ca' };
      for (let i = 0; i < 40; i++) {
        const cols = ['#ffd23f', '#ff2d55', '#34c759', '#3b82f6', '#a855f7'];
        this.fx.push({ x: Math.random() * W, y: -20 - Math.random() * 300, vx: (Math.random() - 0.5) * 60, vy: 150 + Math.random() * 150, r: Math.random() * 6, c: cols[i % 5], s: 6 + Math.random() * 6 });
      }
    } else {
      Sfx.lose();
      Meta.event('lose', { mode: o.mode });
      const skipCost = 100 + o.level * 10;
      this.skipCost = skipCost;
      this.main = { x: W / 2 - 150, y: by, w: 300, h: 86, label: 'TRY AGAIN', size: 34, pulse: true, color: '#f59e0b', dark: '#b45309' };
      this.skip = o.daily ? null : { x: W / 2 - 150, y: by + 106, w: 300, h: 62, label: 'SKIP  ' + skipCost, size: 24, color: '#a855f7', dark: '#7e22ce', disabled: Save.data.coins < skipCost };
      this.alt = { x: W / 2 - 100, y: by + 186, w: 200, h: 56, label: 'HOME', size: 22, color: '#6366f1', dark: '#4338ca' };
    }
  },
  update(dt) {
    this.t += dt;
    if (this.o.win) this.shown = Math.min(this.o.reward, this.o.reward * U.ease(Math.min(1, (this.t - 0.4) / 1)));
    // flying coins from the reward line to the coin counter
    if (this.o.win && this.t > 0.4 && this.t < 1.3 && Math.random() < dt * 30) {
      this.flyers = this.flyers || [];
      this.flyers.push({ x: W / 2 - 70 + (Math.random() - 0.5) * 40, y: 540, t: 0 });
    }
    if (this.flyers) {
      for (const f of this.flyers) {
        f.t += dt * 1.6;
        if (f.t >= 1 && !f.done) { f.done = true; Sfx.coin(); }
      }
      this.flyers = this.flyers.filter(f => f.t < 1);
    }
    for (const p of this.fx) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += dt * 4;
      if (p.y > H + 20) { p.y = -20; p.x = Math.random() * W; }
    }
  },
  draw(ctx) {
    const k = U.ease(Math.min(1, this.t * 3));
    ctx.fillStyle = `rgba(8,4,24,${0.7 * k})`;
    ctx.fillRect(0, 0, W, H);
    for (const p of this.fx) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.r);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(k, k);
    ctx.translate(-W / 2, -H / 2);
    const o = this.o;
    D.rr(ctx, 40, 170, W - 80, 640, 30);
    ctx.fillStyle = o.win ? '#1e3a8a' : '#4c0519';
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = o.win ? '#ffd23f' : '#ff2d55';
    ctx.stroke();
    // ribbon
    D.rr(ctx, 20, 150, W - 40, 90, 20);
    ctx.fillStyle = o.win ? '#f59e0b' : '#e11d48';
    ctx.fill();
    D.text(ctx, o.title || (o.win ? 'LEVEL CLEAR!' : 'FAILED!'), W / 2, 196, 50, '#fff');
    if (o.win) {
      D.hero(ctx, W / 2, 430, o.stars ? 1.4 : 1.8, Save.skin(), { happy: true, cheer: Math.sin(this.t * 8) > 0, bob: -Math.abs(Math.sin(this.t * 8)) * 10 });
      D.text(ctx, `Level ${o.level} complete`, W / 2, 470, 26, '#fff');
      if (o.stars) {
        for (let i = 0; i < 3; i++) {
          const on = i < o.stars;
          const k = U.clamp((this.t - 0.3 - i * 0.25) * 4, 0, 1);
          const sc = on ? 1 + (1 - k) * 1.5 : 1;
          ctx.globalAlpha = on ? k : 1;
          D.text(ctx, '★', W / 2 - 130 + i * 130, 295 - (i === 1 ? 18 : 0), 54 * sc, on ? '#facc15' : '#475569', 'center', '#1b1440');
          ctx.globalAlpha = 1;
        }
      }
      D.coin(ctx, W / 2 - 70, 540, 26);
      D.text(ctx, '+' + Math.floor(this.shown), W / 2 - 34, 542, 48, '#ffd23f', 'left');
      // chest progress
      const ch = Save.data.chest || 0;
      this.chestBtn = ch >= CHEST_WINS ? { x: W - 150, y: 470, w: 104, h: 104 } : null;
      if (this.chestBtn) {
        const k = 1 + Math.sin(this.t * 6) * 0.08;
        ctx.save();
        ctx.translate(W - 98, 520);
        ctx.scale(k, k);
        ctx.fillStyle = '#92400e'; D.rr(ctx, -34, -14, 68, 42, 8); ctx.fill();
        ctx.fillStyle = '#b45309'; D.rr(ctx, -36, -32, 72, 22, 9); ctx.fill();
        ctx.fillStyle = '#facc15'; ctx.fillRect(-5, -32, 10, 60);
        ctx.restore();
        D.text(ctx, 'OPEN!', W - 98, 572, 20, '#ffd23f');
      } else {
        for (let i = 0; i < CHEST_WINS; i++) {
          ctx.fillStyle = i < ch ? '#facc15' : 'rgba(255,255,255,0.2)';
          D.rr(ctx, W - 146 + i * 20, 548, 16, 10, 4); ctx.fill();
        }
        D.text(ctx, 'chest', W - 98, 530, 15, '#c7d2fe', 'center', null, 800);
      }
      if (o.stats) {
        let y = 595;
        for (const [a, b] of o.stats) { D.text(ctx, `${a}: ${b}`, W / 2, y, 20, '#c7d2fe', 'center', null, 700); y += 24; }
      }
    } else {
      D.hero(ctx, W / 2, 440, 1.8, Save.skin(), { dead: true });
      D.text(ctx, o.reason || 'So close!', W / 2, 500, 28, '#fff');
      D.text(ctx, 'Even the ad guy fails sometimes.', W / 2, 545, 19, '#fda4af', 'center', null, 700);
    }
    D.button(ctx, this.main, this.t);
    if (this.skip) D.button(ctx, this.skip, this.t);
    D.button(ctx, this.alt, this.t);
    ctx.restore();
    Hud.coins(ctx, W - 16, 40);
    for (const f of this.flyers || []) {
      const e = U.easeInOut(f.t);
      const x = U.lerp(f.x, W - 90, e), y = U.lerp(f.y, 40, e) - Math.sin(e * Math.PI) * 80;
      D.coin(ctx, x, y, 12);
    }
  },
  down(x, y) {
    if (this.chestBtn && D.hit(this.chestBtn, x, y) && this.t > 0.4) {
      Sfx.click();
      const self = this;
      Game.overlay = Chest;
      Chest.enter(self);
      return;
    }
    for (const b of [this.main, this.skip, this.alt]) if (b && D.hit(b, x, y)) b.pressed = true;
  },
  up(x, y) {
    if (this.t < 0.4) return;
    const o = this.o;
    const go = b => b && b.pressed && D.hit(b, x, y);
    if (go(this.main)) {
      Sfx.click();
      if (o.win && o.daily) Game.go(Home);
      else if (o.win && (Save.data.adCounter = (Save.data.adCounter || 0) + 1) % 7 === 0) {
        Save.save();
        Game.show(FakeAd, { then: () => Game.go(o.scene, o.level + 1) });
      } else Game.go(o.scene, o.win ? o.level + 1 : o.level);
    } else if (go(this.skip) && !this.skip.disabled) {
      Save.data.coins -= this.skipCost;
      if (!o.daily) Save.data.level[o.mode] = Math.max(Save.data.level[o.mode] || 1, o.level + 1);
      Save.save();
      Sfx.click();
      Game.go(o.scene, o.level + 1);
    } else if (go(this.alt)) {
      Sfx.click();
      Game.go(Home);
    }
    for (const b of [this.main, this.skip, this.alt]) if (b) b.pressed = false;
  },
  key(k) {
    const o = this.o;
    if (k === 'Enter' || k === ' ') {
      if (o.win && o.daily) Game.go(Home);
      else Game.go(o.scene, o.win ? o.level + 1 : o.level);
    } else if (k === 'Escape') Game.go(Home);
  },
};

// Android Back button / Escape: close popup, else go home, else exit the app.
window.androidBack = () => {
  if (Game.overlay) {
    if (Game.overlay === Result) Game.go(Home);
    else if (Game.overlay === Chest && Chest.back) {
      if (!Chest.opened) Game.overlay = Chest.back; // unopened chest stays for later
      else Game.overlay = Chest.back;
    } else Game.overlay = null;
    return 'ok';
  }
  if (Game.scene !== Home) {
    const mode = Object.entries(MODE_SCENES()).find(([, sc]) => sc === Game.scene);
    if (mode) Game.go(ModeHub, mode[0]); else Game.go(Home);
    return 'ok';
  }
  return 'exit';
};

document.addEventListener('visibilitychange', () => {
  if (!Sfx.ctx) return;
  if (document.hidden) Sfx.ctx.suspend();
  else Sfx.ctx.resume();
});

window.addEventListener('load', () => Game.init());
