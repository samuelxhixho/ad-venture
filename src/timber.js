// TIMBER TYCOON: the main game, an idle-arcade lumberjack shop. You only steer the lumberjack with the
// thumbstick; everything else happens by walking into things:
//   stand next to a tree = auto-chop (each wood type needs an axe level), logs fly onto your back
//   stand on the DROP square = logs fly into the mill, machines turn them into products on the shelf
//   customers (and river boats) buy products; their cash lands on a CASH tile, stand on it to collect
//   stand on a dashed price tile = your cash drains into it and the new thing pops up
// Economy numbers live in timber-econ.js (pure, tested); this file is the world, input and game feel.
// Rendering: timber3d.js draws the world in 3D; this file keeps a simple 2D fallback and all the 2D HUD.
'use strict';

const TimberScene = (() => {
  const E = TimberEcon, M = TimberMeta, TX = TimberExtra;
  const LAB_POS = { x: 1245, y: 930, w: 120, h: 80 }, MGR_POS = { x: 1245, y: 830, w: 110, h: 90 }, TRADER_POS = { x: 815, y: 612, w: 100, h: 60 }, IWORK_POS = [700, 935], BOARD_POS = [590, 540];
  const FEST_TREE = [1245, 548];
  const DECO_POS = [[1200, 690], [1262, 650], [1232, 760], [770, 905], [900, 905], [1040, 905], [1170, 905], [1150, 560]];
  const PROD = {}; for (const p of E.PRODUCTS) PROD[p.id] = p;
  const Z = 0.85;                       // 2D fallback zoom
  const WW = 1900, WH = 1350;           // world size (px)
  // walkable areas. 0 base, 1-3 forests, 4 river dock, 5 snowy mountain, 6 desert canyon, 7 machine yard
  const RECTS = [
    { x: 230, y: 460, w: 1070, h: 480 }, { x: 230, y: 130, w: 420, h: 330 }, { x: 20, y: 460, w: 210, h: 480 }, { x: 230, y: 940, w: 420, h: 360 },
    { x: 1300, y: 460, w: 450, h: 480 }, { x: 1300, y: 130, w: 450, h: 330 }, { x: 1300, y: 940, w: 450, h: 360 }, { x: 1060, y: 300, w: 240, h: 160 },
  ];
  const isOpen = (s, i) => i === 0 || i === 7 || (i <= 3 ? i < s.plots : s.areas >= i - 3);
  // trees: x, y, wood
  const TREE_DEFS = [];
  const addTrees = (zone, wood, pts) => pts.forEach(p => TREE_DEFS.push({ x: p[0], y: p[1], zone, wood }));
  addTrees(0, 'oak', [[350, 560], [480, 540], [400, 690], [540, 680]]);
  addTrees(1, 'birch', [[350, 230], [480, 210], [400, 340], [540, 330]]);
  addTrees(2, 'cherry', [[70, 560], [160, 640], [80, 780], [170, 860]]);
  addTrees(3, 'golden', [[330, 1020], [470, 1000], [400, 1150], [540, 1130]]);
  addTrees(5, 'pine', [[1380, 200], [1500, 180], [1620, 230], [1420, 350], [1560, 330], [1680, 380]]);
  addTrees(6, 'redwood', [[1380, 1030], [1520, 1010], [1650, 1050], [1420, 1180], [1560, 1160], [1690, 1200]]);
  const ZONE_TILE = [{ x: 430, y: 495, w: 130, h: 80 }, { x: 275, y: 740, w: 90, h: 130 }, { x: 430, y: 895, w: 130, h: 80 }];
  const AREA_TILE = [{ x: 1255, y: 790, w: 100, h: 100 }, { x: 1530, y: 492, w: 110, h: 80 }, { x: 1530, y: 908, w: 110, h: 80 }];
  const DROP = { x: 860, y: 700, w: 100, h: 100 };
  const CASH = { x: 1040, y: 700, w: 100, h: 100 };
  const DOCKCASH = { x: 1590, y: 660, w: 100, h: 100 };
  const BOOTH = { x: 700, y: 625, w: 120, h: 70 };
  const CRATE = { x: 640, y: 790 };
  const SHOP_X = 960, SHOP_BASE = 566;
  const MILL = [[800, 470], [800, 520], [800, 570]];
  const MACH_POS = { bench: [1130, 335], joinery: [1245, 335], boatyard: [1130, 425], builder: [1245, 425] };
  const DOCK_SLOT = { x: 1830, y: 690 };
  const LANE_Y = 618, QUEUE_X = 960, QUEUE_STEP = 36, QUEUE_MAX = 5, SPAWN_X = 1290;
  const BLOCK = [{ x: 760, y: 380, w: 300, h: 195 }, { x: 650, y: 450, w: 100, h: 110 }];
  const START = { x: 760, y: 710 };
  const STICK = { x: W / 2, y: H - 120, r: 72, knob: 34, hit: 150 };
  const CAM_Y = 380;
  const HUD_CASH = { x: 170, y: 36 };
  const REGROW = 2.4, GROW = 1.4;
  const SHIRTS = ['#e11d48', '#16a34a', '#d97706', '#0891b2', '#7c3aed', '#be185d', '#4d7c0f', '#0f766e'];
  const CUST_BODY = ['#f472b6', '#38bdf8', '#a3e635', '#fb923c', '#c084fc', '#facc15', '#f87171'];

  const Snd = {
    chop() { Sfx.limited('chop', 80, () => { Sfx.tone(130 + Math.random() * 70, 0.08, 'square', 0.09, -50); Sfx.tone(520 + Math.random() * 140, 0.03, 'triangle', 0.05); Sfx.noise(0.05, 0.06); }); },
    fall() { Sfx.noise(0.35, 0.1); Sfx.tone(300, 0.35, 'sawtooth', 0.06, -220); Sfx.tone(90, 0.25, 'sine', 0.14, -40, 0.28); Sfx.thud(); },
    log() { Sfx.limited('logland', 50, () => Sfx.tone(260 + Math.random() * 80, 0.05, 'triangle', 0.07)); },
    pick(n) { Sfx.limited('pick', 30, () => Sfx.tone(400 + Math.min(n, 16) * 38, 0.06, 'triangle', 0.08)); },
    bonk() { Sfx.tone(210, 0.18, 'sine', 0.16, -120); Sfx.tone(130, 0.12, 'square', 0.06); },
    unload(n) { Sfx.limited('unload', 30, () => Sfx.tone(380 + Math.min(n, 12) * 25, 0.05, 'square', 0.05)); },
    saw() { Sfx.limited('saw', 160, () => Sfx.tone(420, 0.12, 'sawtooth', 0.04, 200)); },
    sale() { Sfx.coin(); },
    ding() { [1318, 1568, 2093].forEach((f, i) => Sfx.tone(f, 0.12, 'triangle', 0.07, 0, i * 0.07)); },
    horn() { Sfx.tone(150, 0.5, 'sawtooth', 0.1, -20); Sfx.tone(190, 0.5, 'sawtooth', 0.08, -20, 0.05); },
    gold() { [988, 1319, 1568, 1976].forEach((f, i) => Sfx.tone(f, 0.14, 'triangle', 0.07, 0, i * 0.06)); },
    collect() { Sfx.limited('collect', 40, () => Sfx.tone(1200 + Math.random() * 500, 0.07, 'square', 0.05)); },
    pay() { Sfx.limited('pay', 70, () => Sfx.tone(700 + Math.random() * 200, 0.04, 'triangle', 0.05)); },
    buy() { Sfx.power(); },
    pop() { Sfx.win(); [523, 659, 784, 1046, 1318].forEach((f, i) => Sfx.tone(f, 0.16, 'square', 0.06, 0, 0.45 + i * 0.08)); },
    no() { Sfx.gate(false); },
  };
  const tierName = i => E.TIERS[i].name;
  const p0x = T => T.player.x + (Math.random() - 0.5) * 30, p0y = T => T.player.y + (Math.random() - 0.5) * 20;
  const inRect = (x, y, r, m) => x >= r.x - r.w / 2 - (m || 0) && x <= r.x + r.w / 2 + (m || 0) && y >= r.y - r.h / 2 - (m || 0) && y <= r.y + r.h / 2 + (m || 0);
  const KIND_NAME = { lab: 'Research lab', iwork: 'Island workshop', tier: '', plots: 'New forest', workers: 'Lumberjack', mach: 'Sawmill', cashier: 'Cashier', bench: 'Carpentry bench', joinery: 'Joinery', boatyard: 'Boatyard', builder: 'House builder', vehicle: 'Vehicle', hauler: 'Hauling truck', areas: 'New area', dockworker: 'Dock worker', prestige: 'Sell company', decos: 'Decoration' };

  const keys = {};
  const keyMap = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 'd', S: 'd' };
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', e => { if (keyMap[e.key]) keys[keyMap[e.key]] = true; });
    window.addEventListener('keyup', e => { if (keyMap[e.key]) keys[keyMap[e.key]] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  }

  return {
    music: 'tday0',
    bars: ['#8fd0f5', '#6fc255'],
    STICK, TREE_DEFS, RECTS, PROD, isOpen, DECO_POS, FEST_TREE, LAB_POS, MGR_POS, TRADER_POS, IWORK_POS, BOARD_POS,

    data() {
      const sd = Save.data;
      let d = sd.timber;
      if (d && d.v === 2) { // migrate a v2 save: keep everything, add the new fields
        d.v = 3; d.s = E.migrate(d.s);
        d.shelf = { plank: Math.floor(d.shelf || 0) }; d.shelfV = { plank: Math.floor(d.shelf.plank || 0) };
        d.millW = d.mill || 0; d.dockPile = 0; d.crate = 0; d.crateW = 0; d.shares = 0; d.runs = 0;
        d.carryW = Array(Math.floor(d.carry || 0)).fill('oak'); delete d.carry;
      }
      if (!d || d.v !== 3) d = sd.timber = { v: 3, s: E.initial(), cash: 0, life: 0, mill: 0, millW: 0, shelf: {}, shelfV: {}, pile: 0, dockPile: 0, carryW: [], paid: {}, last: Date.now(), claimed: {}, seen: false, shares: 0, runs: 0, crate: 0, crateW: 0 };
      if (!('areas' in d.s)) d.s = E.migrate(d.s);
      d.s.shares = d.shares || 0;
      d.paid = d.paid || {}; d.claimed = d.claimed || {}; d.shelf = d.shelf || {}; d.shelfV = d.shelfV || {}; d.carryW = d.carryW || [];
      if (!d.m || d.m.v !== 1) d.m = M.normalize(d.m); // round 2 meta data (old saves just get defaults)
      M.applyPerks(d.s, Save.data.best); M.grantSideItems(d.m, Save.data.best);
      if (!d.x || d.x.v !== 1) d.x = TX.normalize(d.x); // round 4: orders, managers, research...
      const rb = TX.researchBonus(d.x.research.done), lv = id => d.x.mgr.owned[id] || 0, sx = d.s;
      sx.resPrice = rb.price + TX.mgrBonus('shop', lv('shop')); sx.resCust = rb.cust; sx.resChop = rb.chop + TX.mgrBonus('forest', lv('forest')); sx.resMach = rb.mach + TX.mgrBonus('mill', lv('mill')); sx.resWalk = rb.walk; sx.resCarry = rb.carry;
      return d;
    },
    shelfN() { let n = 0; for (const k in this.d.shelf) n += this.d.shelf[k]; return n; },

    // time of day, weather, season and the matching song
    updateEnv(dt) {
      const o = this.m.opts, now = Date.now(), s = this.s, TMe = TimberMeta;
      this.tod = this.todOverride != null ? this.todOverride : TMe.todOf(now, 60);
      const wantRain = o.weather ? (this.rainOverride != null ? this.rainOverride : TMe.rainAmount(now)) : 0;
      this.rain += (wantRain - this.rain) * Math.min(1, dt * 1.5);
      this.light = TMe.cycleLight(this.tod, o.cycle);
      this.night = o.cycle ? this.light.night : 0;
      this.festival = !!o.festival && (this.festivalOverride != null ? this.festivalOverride : TMe.isWinterFestival(new Date()));
      const want = TimberMusic.pick({ tier: s.tier, night: this.night > 0.5, festival: this.festival });
      if (want !== this.music) { this.music = want; Music.play(want); }
    },

    enter() {
      Meta.hold = false;
      if (typeof Music !== 'undefined') Object.assign(Music.songs, TimberMusic.songs);
      this.rain = 0; this.todOverride = null; this.rainOverride = null; this.festivalOverride = null;
      const d = this.d = this.data();
      this.s = d.s;
      this.t = 0;
      this.fx = []; this.floats = []; this.chipList = []; this.flying = []; this.sFly = [];
      this.workers = []; this.custs = []; this.rects = [];
      this.cam = { x: 0, y: 0 };
      this.player = { x: START.x, y: START.y, face: 1, vx: 0, vy: 0, walk: 0, swing: 0, chopT: 0, incoming: 0, unT: 0, target: -1, woods: d.carryW.slice(0, E.carryCap(d.s)) };
      this.player.carry = this.player.woods.length;
      this.joy = null;
      this.stick = { dx: 0, dy: 0, touch: false };
      this.shown = d.cash; this.hudPulse = 0; this.popT = {}; this.noT = 0;
      this.spawnT = 1.2; this.saveT = 0; this.goalT = 0; this.collectT = 0; this.cashierT = 0; this.payFx = 0; this.dockT = 0;
      this.onTile = null; this.boothCool = false; this.serving = null; this.camFx = null; this.doneMark = null;
      this.x = d.x; this.boss = null; this.chest = null; this.rainbow = null; this.rush = null; this.trader = null; this.rushOverride = null; this.bossCheckT = 3; this.xSaveT = 0;
      this.m = d.m; this.pet = null; this.petT = 0; this.goldSpot = null; this.giftShown = false; this.btnPress = null;
      this.boat = null; this.boatT = 25 + Math.random() * 20; this.truck = null; this.gold = null; this.goldT = 110 + Math.random() * 60; this.stepT = 0;
      this.fog = [0, 0, 0, 0, 0, 0, 0, 0].map((_, i) => (isOpen(d.s, i) ? 0 : 1));
      this.trees = TREE_DEFS.map((def, i) => {
        const wd = E.zoneWood(d.s.island, def.zone) || def.wood, w = E.WOODS[wd];
        return { x: def.x, y: def.y, zone: def.zone, wood: wd, maxHp: w.hp, hp: w.hp, state: 'alive', t: 0, shake: 0, dir: i % 2 ? 1 : -1, claim: null, id: i };
      });
      this.machs = []; this.syncMachines();
      this.homeBtn = { x: 14, y: 16, w: 50, h: 50 };
      if (!d.introSeen && Timber3D.active) { d.introSeen = true; this.camFx = { kind: 'intro', t: 0, dur: 2.4 }; }
      this.checkDay();
      this.updateEnv(0); this.rain = this.rainOverride != null ? this.rainOverride : this.rain;
      this.syncWorkers(true);
      this.syncTruck(true);
      this.checkMilestones(true);
      this.checkPets(true);
      Save.data.level.timber = this.s.tier + 1;
      this.snapCam();
      const away = Math.max(0, (Date.now() - (d.last || Date.now())) / 1000);
      const earned = E.offline(this.s, away);
      d.last = Date.now();
      if (earned > 0 && away >= 45) {
        d.cash += earned; d.life += earned; this.shown = d.cash;
        Save.save();
        Game.show(TimberWelcome, { earned, away, cap: E.offlineCapSec(this.s), capped: away > E.offlineCapSec(this.s) });
      } else Save.save();
    },

    // ---------- daily gift, quests, boosts, pets (round 2) ----------
    checkDay() {
      const m = this.m, key = M.dayKey();
      if (m.dayKey !== key) {
        m.dayKey = key; m.qp = {}; m.qclaim = {};
        m.qctx = { tier: this.s.tier, areas: this.s.areas, income: Math.round(E.income(this.s, true)) };
        const st = M.advanceStreak(m.giftKey, key, m.streak);
        this.giftPending = st.claimable ? { streak: st.streak } : null;
        Save.save();
      } else if (!this.giftPending && m.giftKey !== key) this.giftPending = { streak: M.advanceStreak(m.giftKey, key, m.streak).streak };
      this.quests = M.questsFor(key, m.qctx || { tier: this.s.tier, areas: this.s.areas, income: 50 });
    },
    claimGift() {
      const g = this.giftPending, m = this.m;
      if (!g) return null;
      const rw = M.giftReward(g.streak, Math.max(10, E.income(this.s, true)));
      this.d.cash += rw.cash; this.d.life += rw.cash;
      if (rw.coins) { Save.addCoins(rw.coins); Meta.event('earn', { amount: rw.coins }); }
      if (rw.boost) M.addTokens(m, rw.boost);
      if (rw.cosmetic) M.grant(m, 'hat', 'crown');
      m.giftKey = m.dayKey; m.streak = g.streak; this.giftPending = null;
      Save.save();
      return rw;
    },
    qadd(type, n) {
      const m = this.m, q = this.quests && this.quests.find(x => x.type === type);
      m.qp[type] = (m.qp[type] || 0) + n;
      if (q && !m.qclaim[q.idx] && !q.noted && m.qp[type] >= q.target) { q.noted = true; Meta.toast('Quest done!', q.label); Sfx.power(); }
    },
    questClaimable() { return !!this.quests && this.quests.some(q => M.questDone(q, this.m.qp) && !this.m.qclaim[q.idx]); },
    claimQuest(idx) {
      const q = this.quests[idx], m = this.m;
      if (!q || m.qclaim[idx] || !M.questDone(q, m.qp)) return false;
      m.qclaim[idx] = true;
      this.d.cash += q.reward.cash; this.d.life += q.reward.cash;
      Save.addCoins(q.reward.coins); Meta.event('earn', { amount: q.reward.coins });
      if (q.reward.boost) M.addTokens(m, q.reward.boost);
      Sfx.coin(); Save.save();
      return true;
    },
    boostOn() { return M.boostActive(this.m, Date.now()); },
    mm() { return M.moneyMult(this.m, Date.now()); },   // 2 while a boost runs
    sm() { return M.speedMult(this.m, Date.now()); },
    activateBoost() {
      if (M.useBoost(this.m, Date.now())) { Sfx.power(); this.burst(this.player.x, this.player.y, 60, 30, '#ffe27a'); Save.save(); return true; }
      Snd.no(); return false;
    },
    checkPets(silent) {
      const m = this.m, ctx = { tier: this.s.tier, goldCaught: m.goldCaught };
      for (const pt of M.PETS) if (!m.pets[pt.id] && pt.unlock(ctx)) { m.pets[pt.id] = true; if (!m.pet) m.pet = pt.id; if (!silent) { Meta.toast('New pet: ' + pt.name + '!', pt.perk); Sfx.power(); } }
    },
    // a side game was won: boost token, new Timber rewards (perks and outfits) appear
    onSideWin(o) {
      const d = this.data(), m = d.m;
      m.wins++; M.addTokens(m, 1);
      m.sideSeen = m.sideSeen || {};
      const fresh = M.SIDE_REWARDS.filter(r2 => M.sideUnlocked(r2, Save.data.best) && !m.sideSeen[r2.mode]);
      fresh.forEach(r2 => { m.sideSeen[r2.mode] = true; });
      if (fresh.length) Meta.toast('Timber reward: ' + fresh[0].name, fresh[0].desc);
      else Meta.toast('+1 boost token', 'Use it in Timber Tycoon');
      Save.save();
    },


    // ---------- round 4: orders, managers, research, boss, rush, trader ----------
    mgrLv(id) { return this.x.mgr.owned[id] || 0; },
    mgrCost(id) { const m = TX.mgrById(id); return Math.floor(TX.chestCash(this.s.tier) * 0.8 * TX.RARITY[m.rarity].mult); },
    hireManager(id) {
      if (this.mgrLv(id) || this.d.cash < this.mgrCost(id)) { Snd.no(); return false; }
      this.d.cash -= this.mgrCost(id); TX.addCard(this.x.mgr, id); Snd.pop(); Save.save(); return true;
    },
    buyChest(kind) {
      const d = this.d, s = this.s;
      if (kind === 'cash') { const c = TX.chestCash(s.tier); if (d.cash < c) { Snd.no(); return null; } d.cash -= c; }
      else { if (Save.data.coins < TX.CHEST_COINS) { Snd.no(); return null; } Save.data.coins -= TX.CHEST_COINS; }
      this.x.chestN++;
      const ids = TX.drawCards(this.x.chestN * 7919 + d.runs, 3), out = ids.map(id => ({ id, res: TX.addCard(this.x.mgr, id) }));
      Sfx.win(); Save.save();
      return out;
    },
    upgradeManager(id) { if (TX.upgradeMgr(this.x.mgr, id)) { Sfx.power(); Save.save(); return true; } Snd.no(); return false; },
    startResearchNode(id) {
      const used = TX.startResearch(this.x.research, id, this.d.mill, Date.now());
      if (used === false) { Snd.no(); return false; }
      this.d.mill -= used; this.d.millW = Math.max(0, this.d.millW - used); Sfx.power(); Save.save(); return true;
    },
    // ----- special orders -----
    orderCtx() {
      const s = this.s, wm = E.woodMult(s), lr = E.logRate(s, true);
      return { tier: s.tier, products: E.availableProducts(s).map(p => ({ id: p.id, unit: p.price * E.priceMult(s) * wm, rate: Math.min(E.procOf(s, p), lr / p.lpi) })) };
    },
    orderSold(prod, n) {
      const o = this.x.order;
      if (!o || prod !== o.product) return;
      o.progress = Math.min(o.qty, (o.progress || 0) + n);
      if (o.progress >= o.qty) {
        const d = this.d, rw = o.reward, cash = Math.floor(rw.cash * this.mm());
        d.cash += cash; d.life += cash; Save.addCoins(rw.coins); Meta.event('earn', { amount: rw.coins });
        if (rw.boost) M.addTokens(this.m, 1);
        this.x.ordersDone++; this.x.order = null; this.x.orderT = TX.nextOrderDelay(this.x.orderN);
        this.burst(SHOP_X, SHOP_BASE, 50, 30); Snd.gold();
        Meta.toast('Order complete!', '+$' + E.fmt(cash) + ', ' + rw.coins + ' coins' + (rw.boost ? ', +1 boost' : ''));
      }
    },
    updateOrders(dt) {
      const x = this.x;
      if (x.order) {
        x.order.left -= dt;
        if (x.order.left <= 0) { Meta.toast('Order expired', 'Another one will come'); x.order = null; x.orderT = TX.nextOrderDelay(x.orderN); }
      } else {
        x.orderT -= dt;
        if (x.orderT <= 0 && this.s.tier >= 1) {
          x.orderN++;
          const o = TX.genOrder(x.orderN * 31 + this.d.runs, this.orderCtx());
          o.left = o.sec; o.progress = 0; x.order = o;
          Meta.toast('New order!', TX.orderLabel(o, PROD[o.product].name) + ' in ' + TX.fmtClock(o.sec));
          Snd.horn();
        }
      }
    },
    // ----- boss trees -----
    updateBoss(dt) {
      const s = this.s, x = this.x;
      if (this.boss) { this.stepTree(this.boss, dt); return; }
      this.bossCheckT -= dt;
      if (this.bossCheckT > 0 || this.camFx) return;
      this.bossCheckT = 5;
      for (const a of TX.BOSS_AREAS) {
        if (!a.unlock(s) || !isOpen(s, a.zone)) continue;
        if ((x.bossT[a.id] || 0) > Date.now()) continue;
        const hp = TX.bossHp(a.id, s.tier, s.axe);
        this.boss = { x: a.x, y: a.y, zone: a.zone, area: a.id, name: a.name, wood: 'ancient', boss: true, maxHp: hp, hp, state: 'grow', t: 0, shake: 0, dir: 1, claim: null, id: -2 };
        Snd.horn(); this.burst(a.x, a.y, 60, 40, '#ffffff'); Game.shake(8, 0.4);
        Meta.toast('BOSS TREE: ' + a.name, 'Chop it down! Your crew helps');
        this.camFx = { kind: 'focus', t: 0, dur: 2.0, x: a.x, y: a.y, dist: 44, banner: 'BOSS TREE!', sub: a.name + '  ' + hp + ' HP' };
        return;
      }
    },
    bossFell(tr) {
      const x = this.x, a = TX.BOSS_AREAS.find(q => q.id === tr.area);
      x.bossT[a.id] = Date.now() + TX.BOSS_RESPAWN_SEC * 1000;
      this.chest = { x: tr.x + 40, y: tr.y + 30, area: a.id, seed: Date.now() % 100000, t: 0 };
      this.boss = null;
      this.burst(tr.x, tr.y, 80, 60); Snd.gold(); Game.shake(10, 0.5);
      Meta.toast('Boss tree felled!', 'A reward chest dropped');
    },
    openChest() {
      const c = this.chest, m = this.m, d = this.d, rw = TX.chestReward(c.seed);
      this.chest = null;
      this.burst(c.x, c.y, 50, 40, '#ffd23f'); Snd.gold();
      let msg = '';
      if (rw.kind === 'pet') {
        const un = M.PETS.filter(p => !m.pets[p.id]);
        if (un.length) { const pt = un[Math.floor(rw.pick * un.length)]; m.pets[pt.id] = true; if (!m.pet) m.pet = pt.id; msg = 'New pet: ' + pt.name + '!'; }
        else rw.kind = 'cash';
      }
      if (rw.kind === 'item') {
        const list = [];
        for (const cat of ['hat', 'shirt', 'axe']) for (const it of M.CATS[cat]) if (!it.special && !it.festival && !M.ownsItem(m, cat, it.id)) list.push([cat, it]);
        if (list.length) { const pk = list[Math.floor(rw.pick * list.length)]; M.grant(m, pk[0], pk[1].id); msg = 'New ' + pk[0] + ': ' + pk[1].name + '!'; }
        else rw.kind = 'cash';
      }
      if (rw.kind === 'cash') { const cash = Math.floor(Math.max(500, E.income(this.s, true) * 400) * this.mm()); d.cash += cash; d.life += cash; msg = '+$' + E.fmt(cash); }
      Save.addCoins(30); Meta.event('earn', { amount: 30 });
      Meta.toast('Boss chest!', msg + '  +30 coins');
      Save.save();
    },
    // ----- Lumber Rush (weekend event) -----
    rushDay() { return this.rushOverride != null ? this.rushOverride : TX.isLumberRush(new Date()); },
    startRush() {
      if (this.rush || !this.rushDay()) return false;
      this.rush = { t: TX.RUSH_SEC, score: 0, spawnT: 12 };
      Meta.toast('LUMBER RUSH!', 'Double logs for 5 minutes. Chop the rainbow trees!');
      this.camFx = { kind: 'focus', t: 0, dur: 1.8, x: this.player.x, y: this.player.y, dist: 40, banner: 'LUMBER RUSH!', sub: 'Double logs - 5 minutes' };
      Snd.pop(); return true;
    },
    updateRush(dt) {
      const r2 = this.rush;
      if (this.rainbow) this.stepTree(this.rainbow, dt);
      if (!r2) { this.rainbow = null; return; }
      r2.t -= dt;
      if (this.rainbow) { this.rainbow.life -= dt; if (this.rainbow.life <= 0) this.rainbow = null; }
      else { r2.spawnT -= dt; if (r2.spawnT <= 0) { const sp = this.pickGoldSpot(); r2.spawnT = 22; if (sp) { this.rainbow = { x: sp.x, y: sp.y, zone: sp.zone, wood: 'rainbow', rainbow: true, maxHp: 8, hp: 8, state: 'grow', t: 0, shake: 0, dir: 1, claim: null, life: 25, id: -3 }; this.burst(sp.x, sp.y, 50, 30, '#ff7aa8'); Snd.gold(); } } }
      if (r2.t <= 0) this.endRush();
    },
    rainbowFell(tr) {
      this.rush.score += 50;
      const cash = Math.floor(Math.max(100, E.income(this.s, true) * 20) * this.mm()); this.d.cash += cash; this.d.life += cash;
      D.floater(this.floats, tr.x, tr.y - 40, '+50  $' + E.fmt(cash), '#ff9ad0', 30); this.burst(tr.x, tr.y, 60, 40); Snd.gold(); this.rainbow = null;
    },
    endRush() {
      const r2 = this.rush, x = this.x, key = M.dayKey();
      this.rush = null; this.rainbow = null;
      const medal = TX.rushMedal(r2.score, this.s.tier), first = x.rush.dayKey !== key;
      const isBest = r2.score > x.rush.best; if (isBest) x.rush.best = r2.score;
      let rw = { coins: 0, boost: 0 };
      if (first && medal !== 'none') { rw = TX.RUSH_REWARD[medal]; x.rush.dayKey = key; Save.addCoins(rw.coins); Meta.event('earn', { amount: rw.coins }); if (rw.boost) M.addTokens(this.m, rw.boost); }
      Save.save();
      Game.show(TimberRushResult, { score: r2.score, medal, best: x.rush.best, isBest, rw, first });
    },
    // ----- travelling trader -----
    traderDeals() { return TX.traderDeals(this.trader.seed, { income: Math.max(20, E.income(this.s, true)) }); },
    buyDeal(i) {
      const t = this.trader; if (!t) return false;
      const deal = this.traderDeals()[i], key = t.seed + ':' + i;
      if (this.x.traderBought[key] || Save.data.coins < deal.cost) { Snd.no(); return false; }
      Save.data.coins -= deal.cost; this.x.traderBought[key] = true;
      const rw = deal.reward;
      if (rw.cash) { const c = Math.floor(rw.cash * this.mm()); this.d.cash += c; this.d.life += c; }
      if (rw.boost) M.addTokens(this.m, rw.boost);
      if (rw.cards) { TX.drawCards(this.x.chestN * 13 + i + t.seed, rw.cards).forEach(id => TX.addCard(this.x.mgr, id)); this.x.chestN++; }
      Snd.gold(); Save.save(); return true;
    },
    updateX(dt) {
      const x = this.x, now = Date.now();
      this.updateOrders(dt);
      this.updateBoss(dt);
      this.updateRush(dt);
      // research timer (real time, so it also runs while you are away)
      const fin = TX.tickResearch(x.research, now);
      if (fin) { Meta.toast('Research done!', TX.nodeById(fin).name); Sfx.power(); Save.save(); }
      // the trader
      const ts = TX.traderSlot(now);
      if (ts.active) { if (!this.trader || this.trader.seed !== ts.seed) { this.trader = { seed: ts.seed, left: ts.left }; if (this.s.tier >= 1) Meta.toast('The Trader is here!', 'Rare deals for 3 minutes - by the market stall'); } this.trader.left = ts.left; }
      else this.trader = null;
      // reward chest
      if (this.chest) { this.chest.t += dt; const p = this.player; if (Math.hypot(p.x - this.chest.x, p.y - this.chest.y) < 60) this.openChest(); }
      this.xSaveT -= dt; if (this.xSaveT <= 0) { this.xSaveT = 5; this.d.x = x; }
    },

    // ---------- state sync ----------
    syncMachines() {
      const s = this.s, old = this.machs || [], list = [];
      const keep = (k, i) => old.find(m => m.k === k && m.i === i);
      for (let i = 0; i < s.mach; i++) list.push(keep('saw', i) || { k: 'saw', i, prod: 'plank', x: MILL[i][0], y: MILL[i][1], busy: false, t: 0, per: 1, val: 1 });
      for (const k of ['bench', 'joinery', 'boatyard', 'builder']) if (s[k]) list.push(keep(k, 0) || { k, i: 0, prod: { bench: 'chair', joinery: 'table', boatyard: 'boat', builder: 'house' }[k], x: MACH_POS[k][0], y: MACH_POS[k][1], busy: false, t: 0, per: 1, val: 1 });
      if (s.iwork && s.island !== 'home') list.push(keep('iwork', 0) || { k: 'iwork', i: 0, prod: TX.ISLANDS[s.island].product.id, x: IWORK_POS[0], y: IWORK_POS[1] - 10, busy: false, t: 0, per: 1, val: 1 });
      list.sort((a, b) => PROD[b.prod].price - PROD[a.prod].price); // the most valuable product gets logs first
      this.machs = list;
    },
    syncWorkers(silent) {
      while (this.workers.length < Math.min(this.s.workers, E.MAX_WORKERS)) {
        const i = this.workers.length;
        this.workers.push({ x: DROP.x - 30 - (i % 4) * 14, y: DROP.y + 30 + Math.floor(i / 4) * 10, st: 'idle', tree: null, t: Math.random(), shirt: SHIRTS[i % SHIRTS.length], walk: 0, face: -1, woods: [], carry: 0, swing: 0, chopT: 0, unT: 0, side: i % 2 ? 1 : -1, pop: silent ? 1 : 0 });
      }
    },
    syncTruck(silent) {
      if (this.s.hauler && !this.truck) this.truck = { x: CRATE.x + 60, y: CRATE.y + 30, st: 'wait', t: 0, n: 0, w: 0, face: 1, pop: silent ? 1 : 0 };
    },
    shelfCap() { return E.TIERS[this.s.tier].shelf; },
    wx(x) { return (x - this.cam.x) * Z; },
    wy(y) { return (y - this.cam.y) * Z; },
    // game-world point (ground x,y, height h in px) -> logical screen point, 3D or 2D
    scr(x, y, h) { return Timber3D.active ? Timber3D.project(x, y, h || 0) : { x: this.wx(x), y: this.wy(y - (h || 0)) }; },
    snapCam() {
      const p = this.player;
      this.cam.x = U.clamp(p.x - W / Z / 2, 0, WW - W / Z);
      this.cam.y = U.clamp(p.y - CAM_Y / Z, 0, WH - H / Z);
    },
    // walkable = all the visible grass: the whole island up to the border trees (x/y edge margins), the river bank on the
    // right (x 1750) and the pond; only locked areas (behind their fog) and the pond are blocked
    open(x, y) {
      if (x < 8 || x > 1750 || y < 8 || y > 1342) return false;
      if (Math.hypot(x - 1000, y - 1110) < 105) return false;
      for (let i = 1; i < RECTS.length; i++) {
        if (isOpen(this.s, i)) continue;
        const r = RECTS[i];
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return false;
      }
      return true;
    },

    // ---------- tiles (unlock / build zones) ----------
    tiles() {
      const s = this.s, L = [], d = this.d;
      const add = (k, x, y, w, h, name, cost) => L.push({ k, x, y, w, h, name, cost });
      if (s.tier < E.TIERS.length - 1) add('tier', 985, 830, 150, 100, tierName(s.tier + 1), E.tierCost(s));
      if (!E.maxed(s, 'workers')) add('workers', 700, 830, 120, 100, 'Lumberjack', E.upgradeCost(s, 'workers'));
      if (!E.maxed(s, 'mach')) add('mach', 840, 830, 120, 100, 'Sawmill', E.upgradeCost(s, 'mach'));
      if (!s.cashier) add('cashier', 1125, 830, 120, 100, 'Cashier', E.CASHIER_COST);
      if (s.plots < E.MAX_PLOTS) { const z = ZONE_TILE[s.plots - 1]; add('plots', z.x, z.y, z.w, z.h, 'New forest', E.upgradeCost(s, 'plots')); }
      if (E.canBuy(s, 'vehicle')) add('vehicle', 560, 830, 110, 100, E.VEHICLES[s.vehicle + 1].name, E.upgradeCost(s, 'vehicle'));
      if (E.canBuy(s, 'hauler')) add('hauler', 560, 935, 110, 80, 'Hauling truck', E.upgradeCost(s, 'hauler'));
      if (E.canBuy(s, 'bench')) add('bench', MACH_POS.bench[0], MACH_POS.bench[1], 100, 80, 'Carpentry bench', E.upgradeCost(s, 'bench'));
      if (E.canBuy(s, 'joinery')) add('joinery', MACH_POS.joinery[0], MACH_POS.joinery[1], 100, 80, 'Joinery', E.upgradeCost(s, 'joinery'));
      if (E.canBuy(s, 'boatyard')) add('boatyard', MACH_POS.boatyard[0], MACH_POS.boatyard[1], 100, 80, 'Boatyard', E.upgradeCost(s, 'boatyard'));
      if (E.canBuy(s, 'builder')) add('builder', MACH_POS.builder[0], MACH_POS.builder[1], 100, 80, 'House builder', E.upgradeCost(s, 'builder'));
      if (E.canBuy(s, 'areas')) { const a = AREA_TILE[s.areas]; add('areas', a.x, a.y, a.w, a.h, E.AREA_NAMES[s.areas], E.upgradeCost(s, 'areas')); }
      if (E.canBuy(s, 'dockworker')) add('dockworker', 1480, 830, 110, 90, 'Dock worker', E.upgradeCost(s, 'dockworker'));
      if (E.canBuy(s, 'decos')) { const dp = DECO_POS[s.decos]; add('decos', dp[0], dp[1], 90, 70, M.DECOS[s.decos].name, E.upgradeCost(s, 'decos')); }
      if (s.tier >= 1) L.push({ k: 'mgr', x: MGR_POS.x, y: MGR_POS.y, w: MGR_POS.w, h: MGR_POS.h, name: 'Managers', cost: 0, special: true, badge: 'HIRE' });
      if (E.canBuy(s, 'lab')) add('lab', LAB_POS.x, LAB_POS.y, LAB_POS.w, LAB_POS.h, 'Research lab', E.upgradeCost(s, 'lab'));
      else if (s.lab) L.push({ k: 'labdoor', x: LAB_POS.x, y: LAB_POS.y, w: LAB_POS.w, h: LAB_POS.h, name: 'Research lab', cost: 0, special: true, badge: this.x.research.active ? 'BUSY' : 'RESEARCH' });
      if (E.canBuy(s, 'iwork')) add('iwork', IWORK_POS[0], IWORK_POS[1], 110, 80, 'Island workshop', E.upgradeCost(s, 'iwork'));
      if (this.trader) L.push({ k: 'trader', x: TRADER_POS.x, y: TRADER_POS.y, w: TRADER_POS.w, h: TRADER_POS.h, name: 'Trader', cost: 0, special: true, badge: TX.fmtClock(this.trader.left) });
      if (E.canPrestige(s, d.life)) L.push({ k: 'prestige', x: 840, y: 935, w: 130, h: 80, name: 'Sell company', cost: 0, special: true });
      return L;
    },
    complete(tl) {
      const kind = tl.k, d = this.d;
      d.paid[kind] = 0;
      if (kind === 'cashier') this.s.cashier = 1; else this.s = d.s = E.apply(this.s, kind);
      this.popT[kind] = 1;
      Snd.pop();
      Game.shake(6, 0.25);
      this.burst(tl.x, tl.y, 20, 26);
      this.doneMark = { x: tl.x, y: tl.y, t: 1 };
      this.qadd('upgrades', 1); this.checkPets();
      const celebrate = (banner, sub, fx) => { this.camFx = Object.assign({ kind: 'focus', t: 0, dur: 2.2, banner, sub }, fx); };
      if (kind === 'tier') {
        this.shopPop = 1.3;
        celebrate('SHOP UPGRADED!', tierName(this.s.tier), { x: SHOP_X, y: SHOP_BASE - 40, dist: 34, dur: 2.4 });
        this.burst(SHOP_X, SHOP_BASE, 20, 30, '#ffffff', 4); this.burst(SHOP_X, SHOP_BASE, 60, 40);
        Save.data.level.timber = this.s.tier + 1;
      } else if (kind === 'lab') { celebrate('RESEARCH LAB!', 'Spend logs on permanent research', { x: LAB_POS.x, y: LAB_POS.y - 40, dist: 32, dur: 2.0 }); }
      else if (kind === 'iwork') { this.syncMachines(); celebrate('ISLAND WORKSHOP!', 'New product: ' + TX.ISLANDS[this.s.island].product.name, { x: IWORK_POS[0], y: IWORK_POS[1] - 30, dist: 32, dur: 2.0 }); }
      else if (kind === 'decos') { /* a small pop is enough */ }
      else if (kind === 'workers') this.syncWorkers();
      else if (kind === 'mach' || kind === 'bench' || kind === 'joinery' || kind === 'boatyard' || kind === 'builder') {
        this.syncMachines();
        if (kind !== 'mach') {
          const mp = MACH_POS[kind];
          celebrate(KIND_NAME[kind].toUpperCase() + '!', 'New product: ' + PROD[{ bench: 'chair', joinery: 'table', boatyard: 'boat', builder: 'house' }[kind]].name + 's', { x: mp[0], y: mp[1] + 40, dist: 32, dur: 2.0 });
        }
      } else if (kind === 'plots') {
        const z = this.s.plots - 1; this.fog[z] = Math.max(this.fog[z], 1);
        const rc = RECTS[z]; this.burst(rc.x + rc.w / 2, rc.y + rc.h / 2, 90, 40, '#ffffff');
        celebrate('NEW FOREST!', E.WOODS[{ 1: 'birch', 2: 'cherry', 3: 'golden' }[z]].name + ' trees need Axe Lv ' + E.WOODS[{ 1: 'birch', 2: 'cherry', 3: 'golden' }[z]].axe, { x: rc.x + rc.w / 2, y: rc.y + rc.h / 2, dist: 46, dur: 2.0 });
      } else if (kind === 'areas') {
        const z = 3 + this.s.areas; this.fog[z] = Math.max(this.fog[z], 1);
        const rc = RECTS[z]; this.burst(rc.x + rc.w / 2, rc.y + rc.h / 2, 90, 40, '#ffffff');
        celebrate(E.AREA_NAMES[this.s.areas - 1].toUpperCase() + '!', ['Boats will buy your goods', 'Pine trees: Axe Lv ' + E.WOODS.pine.axe, 'Redwood: Axe Lv ' + E.WOODS.redwood.axe][this.s.areas - 1], { x: rc.x + rc.w / 2, y: rc.y + rc.h / 2, dist: 50, dur: 2.2 });
      } else if (kind === 'vehicle') {
        celebrate(E.VEHICLES[this.s.vehicle].name.toUpperCase() + '!', 'Carry +' + E.VEHICLES[this.s.vehicle].carry, { x: this.player.x, y: this.player.y, dist: 30, dur: 1.6 });
      } else if (kind === 'hauler') { this.syncTruck(); celebrate('HAULING TRUCK!', 'Workers deliver by truck', { x: CRATE.x, y: CRATE.y, dist: 34, dur: 2.0 }); }
      this.checkMilestones();
      Meta.check();
      Save.save();
    },
    boothCost(kind) { return E.maxed(this.s, kind) ? Infinity : E.upgradeCost(this.s, kind); },
    boothBuy(kind) {
      const c = this.boothCost(kind), d = this.d;
      if (c === Infinity || d.cash < c) { Snd.no(); return false; }
      d.cash -= c;
      this.s = d.s = E.apply(this.s, kind);
      Snd.buy();
      this.checkMilestones();
      Meta.check();
      Save.save();
      return true;
    },
    checkMilestones(silent) {
      for (const m of E.MILESTONES) {
        if (this.d.claimed[m.id] || m.prog(this.s, this.d.life, this.d.runs) < 1) continue;
        this.d.claimed[m.id] = true;
        if (silent) continue;
        Save.addCoins(m.coins);
        Meta.event('earn', { amount: m.coins });
        Meta.toast('Goal done: ' + m.label, '+' + m.coins + ' coins');
        Sfx.power();
      }
      this.goal = E.nextGoal(this.s, this.d.life, this.d.claimed, this.d.runs);
    },
    bonus() {
      const d = this.data();
      const n = E.sideBonus(d.s);
      d.cash += n; d.life += n;
      Save.save();
      return n;
    },
    // ---------- Sell the Company ----------
    prestigeInfo() {
      const d = this.d, s = this.s, gain = E.prestigeReward(s, d.life), total = (d.shares || 0) + gain, pk = E.perks(total);
      return { gain, total, perks: pk, pct: Math.round((pk.incomeMult - 1) * 100), now: Math.round((E.perks(d.shares || 0).incomeMult - 1) * 100) };
    },
    sellCompany(island) {
      const d = this.d, info = this.prestigeInfo();
      island = TX.islandUnlocked(island, info.total) ? island : (d.s.island || 'home');
      if (info.gain < 1) return false;
      d.shares = info.total; d.runs = (d.runs || 0) + 1;
      d.s = E.nextRun(d.s, d.shares, island);
      this.x.order = null; this.x.orderT = 60; this.x.bossT = {};
      d.cash = info.perks.startCash; d.life = 0; d.mill = 0; d.millW = 0; d.shelf = {}; d.shelfV = {}; d.pile = 0; d.dockPile = 0; d.carryW = []; d.paid = {}; d.crate = 0; d.crateW = 0;
      d.lifeAll = (d.lifeAll || 0) + 0;
      Save.save();
      Meta.check();
      this.enter();
      Save.data.level.timber = 1;
      this.camFx = { kind: 'focus', t: 0, dur: 2.2, x: this.player.x, y: this.player.y, dist: 36, banner: island === 'home' ? 'NEW COMPANY!' : TX.ISLANDS[island].name.toUpperCase() + '!', sub: info.total + ' Timber Shares: +' + info.pct + '% income' };
      this.burst(this.player.x, this.player.y, 50, 50);
      Snd.pop();
      return true;
    },

    // ---------- trees and logs ----------
    treeOpen(tr) { return isOpen(this.s, tr.zone); },
    specials() { const L = []; if (this.gold) L.push(this.gold); if (this.boss) L.push(this.boss); if (this.rainbow) L.push(this.rainbow); return L; },
    canChop(tr) { return this.treeOpen(tr) && tr.state === 'alive' && this.s.axe >= ((tr.golden || tr.boss || tr.rainbow) ? 0 : E.WOODS[tr.wood].axe); },
    chips(x, gy, h, n, kind) {
      if (Timber3D.active) { Timber3D.chips(x, gy, h, n, kind); return; }
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 120 + Math.random() * 200;
        this.chipList.push({ x, y: gy - h, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 18, life: 0.7 + Math.random() * 0.5, t: 0, leaf: kind === 'leaf', c: kind === 'dust' ? '#f1d9a8' : Math.random() < 0.5 ? '#c68642' : '#e0a95f' });
      }
    },
    burst(x, gy, h, n, color) {
      if (Timber3D.active) { Timber3D.burst(x, gy, h, n, color); return; }
      const cols = ['#ffd23f', '#ff2d55', '#34c759', '#3b82f6', '#fff'];
      for (let i = 0; i < n; i++) this.fx.push({ x: x + (Math.random() - 0.5) * 60, y: gy - h + (Math.random() - 0.5) * 30, vx: (Math.random() - 0.5) * 260, vy: -160 - Math.random() * 260, life: 0.9 + Math.random() * 0.5, t: 0, color: color || cols[i % 5], size: 5 });
    },
    // one chop = one log's worth of wood; returns the wood id
    chop(tr, who) {
      tr.hp -= 1;
      tr.shake = 0.18;
      if (!tr.golden && !tr.boss && !tr.rainbow) { this.m.stats.logs++; this.qadd('logs', 1); if (this.rush) this.rush.score++; }
      this.chips(tr.x, tr.y, 36, 3, 'wood'); this.chips(tr.x, tr.y, 60, 2, 'leaf');
      Snd.chop();
      if (tr.hp <= 0) {
        tr.state = 'fall'; tr.t = 0; tr.claim = null;
        this.chips(tr.x, tr.y, 50, 8, 'wood'); this.chips(tr.x, tr.y, 70, 14, 'leaf');
        if (who === this.player) { Game.shake(5, 0.2); if (typeof buzz === 'function') buzz(12); }
        Snd.fall();
        if (tr.golden) this.goldFell(tr); else if (tr.boss) this.bossFell(tr); else if (tr.rainbow) this.rainbowFell(tr);
      }
      return tr.wood;
    },
    goldFell(tr) {
      const s = this.s, d = this.d, cash = Math.floor(Math.max(150, Math.floor(E.income(s, true) * 50)) * this.mm()), coins = 20 + 10 * s.tier;
      this.m.goldCaught++; this.qadd('golden', 1); M.addTokens(this.m, 1); this.checkPets();
      d.cash += cash; d.life += cash;
      Save.addCoins(coins);
      Meta.event('earn', { amount: coins });
      D.floater(this.floats, tr.x, tr.y - 40, '+$' + E.fmt(cash), '#ffe066', 34);
      this.burst(tr.x, tr.y, 60, 50, '#ffd23f'); this.burst(tr.x, tr.y, 80, 30, '#ffffff');
      for (let i = 0; i < 10; i++) { const q = this.scr(tr.x, tr.y, 60); this.sFly.push({ x0: q.x, y0: q.y, x1: HUD_CASH.x - 62, y1: HUD_CASH.y, t: -i * 0.05, dur: 0.6, hud: i === 9 }); }
      Snd.gold(); Game.shake(8, 0.3);
      Meta.toast('Golden tree!', '+$' + E.fmt(cash) + ', ' + coins + ' coins, +1 boost');
      this.gold = null; this.goldT = 150 + Math.random() * 90;
    },
    collide(o, r) {
      for (const tr of this.trees) {
        if (!this.treeOpen(tr) || tr.state === 'stump') continue;
        const dx = o.x - tr.x, dy = o.y - (tr.y - 4), d = Math.hypot(dx, dy), m = r + 14;
        if (d < m && d > 0.01) { o.x = tr.x + dx / d * m; o.y = tr.y - 4 + dy / d * m; }
      }
      for (const g of this.specials()) if (g.state !== 'stump') { const dx = o.x - g.x, dy = o.y - (g.y - 4), d = Math.hypot(dx, dy), m = r + (g.boss ? 30 : 14); if (d < m && d > 0.01) { o.x = g.x + dx / d * m; o.y = g.y - 4 + dy / d * m; } }
      for (const b of BLOCK) {
        const x0 = b.x - r, x1 = b.x + b.w + r, y0 = b.y - r, y1 = b.y + b.h + r;
        if (o.x > x0 && o.x < x1 && o.y > y0 && o.y < y1) {
          const l = o.x - x0, rr = x1 - o.x, u = o.y - y0, dn = y1 - o.y, m = Math.min(l, rr, u, dn);
          if (m === l) o.x = x0; else if (m === rr) o.x = x1; else if (m === u) o.y = y0; else o.y = y1;
        }
      }
    },
    flyLog(x, y, toX, toY, dur, onLand, toPlayer, h0, h1, wood) {
      if (this.flying.length > 60) { if (onLand) onLand(); return; }
      this.flying.push({ x0: x, y0: y, h0: h0 || 0, h1: h1 || 0, tx: toX, ty: toY, t: 0, dur, spin: Math.random() * 6, onLand, toPlayer: !!toPlayer, wood: wood || 'oak' });
    },
    backPos() {
      const p = this.player;
      return { x: p.x - p.face * 12, y: p.y, h: 36 + Math.min(14, p.carry) * 1.4 };
    },
    deliver(wood) { const k = this.rush ? 2 : 1; this.d.mill += k; this.d.millW += E.WOODS[wood || 'oak'].val * k; Snd.log(); },

    // ---------- update ----------
    update(dt, paused) {
      this.t += dt;
      // A panel that opens under the thumb (manager, lab, trader, prestige tiles) takes the finger-up event,
      // so the stick would stay pushed after it closes. Release the stick whenever a panel is open.
      if (Game.overlay && this.stick && this.stick.touch) { this.stick.touch = false; this.stick.dx = this.stick.dy = this.stick.kx = this.stick.ky = 0; }
      D.updFx(this.fx, dt);
      D.updFloat(this.floats, dt);
      for (const c of this.chipList) { c.t += dt; c.vy += 900 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt; }
      this.chipList = this.chipList.filter(c => c.t < c.life);
      if (this.hudPulse > 0) this.hudPulse -= dt * 4;
      if (this.shopPop > 0) this.shopPop -= dt;
      if (this.noT > 0) this.noT -= dt;
      for (const k in this.popT) if (this.popT[k] > 0) this.popT[k] -= dt * 1.6;
      for (let i = 1; i < this.fog.length; i++) if (isOpen(this.s, i) && this.fog[i] > 0) this.fog[i] = Math.max(0, this.fog[i] - dt * 1.2);
      this.shown += (this.d.cash - this.shown) * Math.min(1, dt * 10);
      this.updateEnv(dt);
      for (const c of this.sFly) {
        c.t += dt;
        if (c.t >= c.dur && !c.done) { c.done = true; if (c.hud) { this.hudPulse = 1; Snd.collect(); } }
      }
      this.sFly = this.sFly.filter(c => !c.done);
      if (paused) { this.updateCam(dt); return; }
      Meta.hold = !!this.camFx;
      if (this.camFx) { this.camFx.t += dt; if (this.camFx.t >= this.camFx.dur) this.camFx = null; }
      if (this.doneMark) { this.doneMark.t -= dt * 1.2; if (this.doneMark.t <= 0) this.doneMark = null; }
      this.updateTrees(dt);
      this.updatePlayer(dt);
      this.updateWorkers(dt);
      this.updateFlying(dt);
      this.updateMill(dt);
      this.updateCustomers(dt);
      this.updateBoat(dt);
      this.updateTruck(dt);
      this.updateGold(dt);
      this.updatePet(dt);
      this.updateX(dt);
      this.updateTiles(dt);
      if (!Game.overlay && this.giftPending && !this.giftShown && !this.camFx && this.t > 1.5) { this.giftShown = true; Game.show(TimberDaily); }
      if (this.boostOn()) { this.boostT = (this.boostT || 0) - dt; if (this.boostT <= 0) { this.boostT = 0.05; this.burst(p0x(this), p0y(this), 20 + Math.random() * 60, 2, Math.random() < 0.5 ? '#ffe27a' : '#ffffff'); } }
      this.updateCam(dt);
      this.goalT -= dt;
      if (this.goalT <= 0) { this.goalT = 0.5; this.checkMilestones(); }
      this.saveT -= dt;
      if (this.saveT <= 0) { this.saveT = 2; this.persist(); }
    },
    persist() {
      if (!this.d) return;
      this.d.last = Date.now();
      this.d.carryW = this.player.woods.slice();
      this.d.x.order = this.x.order;
      Save.save();
    },
    updateCam(dt) {
      const p = this.player;
      const tx = U.clamp(p.x - W / Z / 2, 0, WW - W / Z), ty = U.clamp(p.y - CAM_Y / Z, 0, WH - H / Z);
      const k = Math.min(1, dt * 6);
      this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
    },
    stepTree(tr, dt) {
      if (tr.shake > 0) tr.shake -= dt;
      if (tr.state === 'fall') { tr.t += dt; if (tr.t > 0.5) { tr.state = 'stump'; tr.t = 0; } }
      else if (tr.state === 'stump') { tr.t += dt; if (tr.t > REGROW) { tr.state = 'grow'; tr.t = 0; } }
      else if (tr.state === 'grow') { tr.t += dt; if (tr.t > GROW) { tr.state = 'alive'; tr.hp = tr.maxHp; } }
    },
    updateTrees(dt) { for (const tr of this.trees) this.stepTree(tr, dt); },
    inputVec() {
      if (this.camFx && this.camFx.kind === 'intro') return [0, 0];
      let dx = this.stick.dx, dy = this.stick.dy;
      const kx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), ky = (keys.d ? 1 : 0) - (keys.u ? 1 : 0);
      if (kx || ky) { const m = Math.hypot(kx, ky); dx = kx / m; dy = ky / m; }
      return [dx, dy];
    },
    // move by (dx,dy); when blocked, slide along the edge (any angle: pond, locked area, world edge) instead of sticking
    slideMove(p, dx, dy) {
      if (this.open(p.x + dx, p.y + dy)) { p.x += dx; p.y += dy; return; }
      const len = Math.hypot(dx, dy), a0 = Math.atan2(dy, dx);
      for (const da of [0.26, 0.52, 0.79, 1.05, 1.31, 1.48]) {
        for (const sg of (Math.sin(da * 7 + p.x) > 0 ? [1, -1] : [-1, 1])) {
          const a = a0 + da * sg, f = Math.cos(da), nx = p.x + Math.cos(a) * len * f, ny = p.y + Math.sin(a) * len * f;
          if (this.open(nx, ny)) { p.x = nx; p.y = ny; return; }
        }
      }
    },
    updatePlayer(dt) {
      const p = this.player, s = this.s, d = this.d;
      const [ix, iy] = this.inputVec();
      const mag = Math.min(1, Math.hypot(ix, iy));
      const sm = this.sm(), top = E.walkSpeed(s) * (sm > 1 ? 1.5 : 1);
      // velocity eases towards the stick: quick pick-up, quick stop (no sluggish start, no ice-skating)
      const tvx = mag > 0.02 ? ix / mag * top * Math.min(1, mag) : 0, tvy = mag > 0.02 ? iy / mag * top * Math.min(1, mag) : 0;
      let vx = p.mvx || 0, vy = p.mvy || 0;
      const speeding = Math.hypot(tvx, tvy) > Math.hypot(vx, vy);
      const ka = 1 - Math.exp(-(speeding ? 18 : 26) * dt);
      vx += (tvx - vx) * ka; vy += (tvy - vy) * ka;
      if (!tvx && !tvy && Math.hypot(vx, vy) < 12) { vx = 0; vy = 0; }
      const ox = p.x, oy = p.y;
      if (vx || vy) {
        d.seen = true;
        this.slideMove(p, vx * dt, vy * dt);
        this.collide(p, 10);
        if (!this.open(p.x, p.y)) { p.x = ox; p.y = oy; }
      }
      // what we really moved: when blocked, the velocity follows the slide (no pushing into walls, no jitter at the edge)
      const rx = (p.x - ox) / Math.max(dt, 1e-4), ry = (p.y - oy) / Math.max(dt, 1e-4);
      if (Math.hypot(rx, ry) < Math.hypot(vx, vy) * 0.9) { vx = rx; vy = ry; }
      p.mvx = vx; p.mvy = vy;
      const sp = Math.hypot(vx, vy);
      if (sp > 25) {
        if (Math.abs(vx) > 18) p.face = vx > 0 ? 1 : -1;
        p.walk += dt * (6 + sp / 20);
        this.stepT -= dt;
        if (this.stepT <= 0 && sp > 40) { this.stepT = sp > top * 0.85 ? 0.08 : 0.13; this.chips(p.x - p.face * 8, p.y, sp > top * 0.85 ? 4 : 2, 2, 'dust'); }
      }
      p.vx = vx;
      // auto-chop: stand next to a tree you can cut
      let best = null, bd = 56;
      const moving = sp > 40, cap = E.carryCap(s); // (chopping starts once you have actually stopped; the stop is quick)
      this.axeNeed = null;
      if (!moving) {
        const all = this.trees.concat(this.specials());
        for (const tr of all) {
          if (!this.treeOpen(tr) || tr.state !== 'alive') continue;
          const dist = Math.hypot(tr.x - p.x, tr.y - p.y);
          if (dist > bd + (tr.boss ? 30 : 0)) continue;
          if (this.canChop(tr)) { if (tr.golden || tr.boss || tr.rainbow || p.carry + p.incoming < cap) { bd = dist; best = tr; } }
          else this.axeNeed = tr;
        }
      }
      if (best) {
        p.face = best.x >= p.x ? 1 : -1;
        p.swing += dt * 14;
        p.chopT += dt * this.sm();
        if (p.chopT >= E.CHOP_SEC / E.axeMult(s) / (1 + (s.resChop || 0))) {
          p.chopT = 0;
          const wood = this.chop(best, p);
          if (!best.golden && !best.boss && !best.rainbow) { // (special trees pay rewards and give no logs)
            p.incoming++;
            const self = this;
            this.flyLog(best.x, best.y, 0, 0, 0.45, () => {
              p.incoming--; p.woods.push(wood); p.carry = p.woods.length; Snd.pick(p.carry);
              if (p.carry >= E.carryCap(self.s)) { D.floater(self.floats, p.x, p.y - 100, 'MAX', '#fde047', 22); Snd.bonk(); }
            }, true, 40, 0, wood);
          }
        }
      } else { p.swing = 0; p.chopT = Math.min(p.chopT, 0.1); }
      // drop zone: unload one log at a time
      if (inRect(p.x, p.y, DROP, 6) && p.carry > 0 && !moving) {
        p.unT -= dt;
        if (p.unT <= 0) {
          p.unT = Math.max(0.03, 0.09 - p.carry * 0.004);
          const wood = p.woods.pop(); p.carry = p.woods.length;
          const b = this.backPos();
          Snd.unload(p.carry);
          this.flyLog(b.x, p.y, MILL[1][0] + 20, MILL[1][1], 0.35, () => this.deliver(wood), false, b.h, 20, wood);
        }
      } else p.unT = 0;
      if (inRect(p.x, p.y, CASH, 6) && d.pile >= 1) this.collectCash(p.x, p.y - 40, true, 'pile', CASH);
      if (s.areas >= 1 && inRect(p.x, p.y, DOCKCASH, 6) && d.dockPile >= 1) this.collectCash(p.x, p.y - 40, true, 'dockPile', DOCKCASH);
      const inB = inRect(p.x, p.y, BOOTH, 4);
      if (inB && !this.boothCool) { this.boothCool = true; this.persist(); Game.show(TimberBooth); }
      if (!inB) this.boothCool = false;
    },
    collectCash(x, y, byPlayer, which, at) {
      const d = this.d, amt = Math.floor(d[which]);
      if (amt < 1) return;
      d[which] -= amt;
      d.cash += amt; d.life += amt; this.qadd('cash', amt);
      D.floater(this.floats, x, y, '+$' + E.money(amt), '#ffe066', 26);
      const n = Math.min(9, 3 + Math.floor(Math.log10(amt + 1) * 2)), P = this.player;
      if (byPlayer) for (let i = 0; i < Math.min(10, n + 3); i++) this.flying.push({ bill: true, x0: at.x + (Math.random() - 0.5) * 50, y0: at.y + (Math.random() - 0.5) * 40, h0: 14, tx: 0, ty: 0, h1: 0, toPlayer: true, t: -i * 0.035, dur: 0.3, spin: Math.random() * 6 });
      const oq = byPlayer ? this.scr(P.x, P.y, 60) : this.scr(at.x, at.y, 10);
      for (let i = 0; i < n; i++) this.sFly.push({ x0: oq.x + (Math.random() - 0.5) * 30, y0: oq.y, x1: HUD_CASH.x - 62, y1: HUD_CASH.y, t: -(byPlayer ? 0.3 : 0) - i * 0.05, dur: 0.6, hud: i === n - 1 });
      this.burst(at.x, at.y, 30, 10, '#ffd23f');
      Snd.ding();
    },
    // best tree for a worker: the most valuable wood it may cut, then the nearest
    pickTree(w) {
      let best = null, bs = -1e9;
      if (this.boss && this.canChop(this.boss)) return this.boss; // the whole crew piles onto the boss tree
      for (const tr of this.trees) {
        if (!this.canChop(tr) || (tr.claim && tr.claim !== w)) continue;
        const sc = E.WOODS[tr.wood].val * 1000 - Math.hypot(tr.x - w.x, tr.y - w.y);
        if (sc > bs) { bs = sc; best = tr; }
      }
      return best;
    },
    updateWorkers(dt) {
      const s = this.s, sm = this.sm(), sp = E.walkSpeed(s) * 0.95 * (sm > 1 ? 1.5 : 1), cap = E.baseCarry(s), per = E.CHOP_SEC / E.axeMult(s) / sm / (1 + (s.resChop || 0));
      for (const w of this.workers) {
        w.t += dt;
        if (w.pop < 1) w.pop = Math.min(1, w.pop + dt * 3);
        w.carry = w.woods.length;
        const dropAt = s.hauler ? { x: CRATE.x - 40 + w.side * 14, y: CRATE.y + 18 + w.side * 6 } : { x: DROP.x + w.side * 18, y: DROP.y + 10 + w.side * 6 };
        if (w.st === 'idle') {
          const best = w.woods.length < cap ? this.pickTree(w) : null;
          if (best) { w.tree = best; best.claim = w; w.st = 'go'; }
          else if (w.woods.length > 0) w.st = 'back';
          else this.moveTo(w, DROP.x - 70, DROP.y + 20, sp * 0.4, dt);
        } else if (w.st === 'go') {
          const tr = w.tree;
          if (!tr || !this.canChop(tr)) { if (tr) tr.claim = null; w.st = 'idle'; w.tree = null; continue; }
          if (this.moveTo(w, tr.x + 30 * w.side, tr.y + 8, sp, dt)) { w.st = 'chop'; w.chopT = 0; }
        } else if (w.st === 'chop') {
          const tr = w.tree;
          if (!tr || !this.canChop(tr)) { w.st = w.woods.length > 0 ? 'back' : 'idle'; w.tree = null; continue; }
          w.face = tr.x >= w.x ? 1 : -1;
          w.swing += dt * 12;
          w.chopT += dt;
          if (w.chopT >= per) {
            w.chopT = 0; const wd = this.chop(tr, w); if (!tr.boss) w.woods.push(wd);
            if (tr.state !== 'alive') { tr.claim = null; w.tree = null; w.st = w.woods.length >= cap ? 'back' : 'idle'; }
            else if (w.woods.length >= cap) { tr.claim = null; w.tree = null; w.st = 'back'; }
          }
        } else if (w.st === 'back') {
          if (this.moveTo(w, dropAt.x, dropAt.y, sp, dt)) { w.st = 'drop'; w.unT = 0; }
        } else if (w.st === 'drop') {
          w.unT -= dt;
          if (w.unT <= 0) {
            if (w.woods.length > 0) {
              w.unT = 0.08; const wood = w.woods.pop();
              if (s.hauler) this.flyLog(w.x, w.y, CRATE.x, CRATE.y, 0.3, () => { this.d.crate++; this.d.crateW += E.WOODS[wood].val; Snd.log(); }, false, 40, 20, wood);
              else this.flyLog(w.x, w.y, MILL[1][0] + 20, MILL[1][1], 0.35, () => this.deliver(wood), false, 40, 20, wood);
            } else w.st = 'idle';
          }
        }
      }
    },
    moveTo(o, tx, ty, sp, dt) {
      const dx = tx - o.x, dy = ty - o.y, dist = Math.hypot(dx, dy);
      if (dist < 4) return true;
      const step = Math.min(dist, sp * dt);
      o.x += dx / dist * step; o.y += dy / dist * step; o.walk = (o.walk || 0) + dt * 12;
      if (Math.abs(dx) > 1) o.face = dx > 0 ? 1 : -1;
      return dist - step < 4;
    },
    updateFlying(dt) {
      for (const f of this.flying) {
        f.t += dt;
        if (f.t >= f.dur && !f.done) { f.done = true; if (f.onLand) f.onLand(); }
      }
      this.flying = this.flying.filter(f => !f.done);
    },
    // machines take logs from the shared mill pile and make products (most valuable first)
    updateMill(dt) {
      const d = this.d, s = this.s, cap = this.shelfCap();
      for (const m of this.machs) {
        if (!m.busy) {
          let prod = m.prod;
          if (m.k === 'joinery') prod = (s.tier >= 3 && (d.shelf.wardrobe || 0) <= (d.shelf.table || 0)) ? 'wardrobe' : 'table';
          const p = PROD[prod];
          if (d.mill >= p.lpi && (d.shelf[prod] || 0) < cap) {
            const avg = d.mill > 0 ? d.millW / d.mill : 1;
            d.mill -= p.lpi; d.millW = Math.max(0, d.millW - avg * p.lpi);
            m.busy = true; m.t = 0; m.val = avg; m.cur = prod;
            m.per = 1 / ((m.k === 'saw' ? E.TIERS[s.tier].proc : p.proc) * (1 + (s.resMach || 0)));
          }
        } else {
          m.t += dt;
          if (Math.random() < dt * 14) this.chips(m.x + 20, m.y, 30, 1, 'dust');
          Snd.saw();
          if (m.t >= m.per) { m.busy = false; d.shelf[m.cur] = (d.shelf[m.cur] || 0) + 1; d.shelfV[m.cur] = (d.shelfV[m.cur] || 0) + m.val; }
        }
      }
    },
    bestStock() {
      const d = this.d;
      const list = E.PRODUCTS.slice().sort((a, b) => b.price - a.price);
      for (const p of list) if ((d.shelf[p.id] || 0) >= 1) return p.id;
      return null;
    },
    updateCustomers(dt) {
      const s = this.s, d = this.d, rate = E.custRate(s);
      const batch = Math.max(1, Math.floor(rate / 1.5));
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT += batch / rate * (0.8 + Math.random() * 0.4);
        if (this.custs.filter(c => c.st !== 'leave').length < QUEUE_MAX) {
          const r = Math.floor(Math.random() * 7);
          const vip = Math.random() < TX.vipChance(s.decos);
          this.custs.push({ x: SPAWN_X, y: LANE_Y + (Math.random() - 0.5) * 10, st: 'in', batch, body: CUST_BODY[r], look: r, walk: 0, face: -1, patience: vip ? 40 : 20, happy: 0, slot: 0, n: 0, paid: false, sv: 0, prod: null, vip });
          if (vip && !this.x.vips++) Meta.toast('A VIP customer!', 'Pays ' + TX.VIP_MULT + 'x - serve them fast');
        }
      }
      let slot = 0;
      for (const c of this.custs) if (c.st === 'in' || c.st === 'wait' || c.st === 'serve') c.slot = slot++;
      for (const c of this.custs) {
        c.walk += dt * 10;
        if (c.happy > 0) c.happy -= dt;
        const tx = QUEUE_X + c.slot * QUEUE_STEP;
        if (c.st === 'in') { if (this.moveTo(c, tx, LANE_Y, 150, dt)) { c.st = 'wait'; c.face = -1; } }
        else if (c.st === 'wait') {
          if (Math.abs(c.x - tx) > 2) this.moveTo(c, tx, LANE_Y, 120, dt);
          c.patience -= dt; c.face = -1;
          const best = this.bestStock();
          c.want = best || E.availableProducts(s)[0].id;
          if (c.slot === 0 && best && !this.serving) {
            const have = d.shelf[best], avg = (d.shelfV[best] || have) / have;
            c.n = Math.min(c.batch, have); d.shelf[best] = have - c.n; d.shelfV[best] = Math.max(0, (d.shelfV[best] || 0) - avg * c.n);
            c.prod = best; c.val = avg; c.st = 'serve'; c.sv = 0; c.paid = false; this.serving = c;
          }
          if (c.patience <= 0) { c.st = 'leave'; c.angry = true; Sfx.tone(220, 0.15, 'triangle', 0.05, -60); }
        } else if (c.st === 'serve') {
          c.sv += dt;
          if (c.sv > 0.3 && !c.paid) {
            c.paid = true; c.happy = 0.8;
            const total = PROD[c.prod].price * E.priceMult(s) * c.val * c.n * this.mm() * (c.vip ? TX.VIP_MULT : 1);
            this.orderSold(c.prod, c.n);
            this.m.stats.customers++; this.qadd('customers', 1);
            Snd.sale();
            const k = Math.min(4, 1 + c.n);
            for (let i = 0; i < k; i++) this.flyCoin(SHOP_X, SHOP_BASE - 20, CASH.x + (Math.random() - 0.5) * 30, CASH.y + (Math.random() - 0.5) * 20, total / k, i * 0.07, 'pile');
          }
          if (c.sv > 0.5) { c.st = 'leave'; this.serving = null; }
        } else if (c.st === 'leave') { c.x += (c.angry ? 90 : 130) * dt; c.face = 1; }
      }
      if (this.serving && this.serving.st === 'leave' && !this.serving.paid) this.serving = null;
      this.custs = this.custs.filter(c => c.x < SPAWN_X + 30);
      if (s.cashier || this.mgrLv('cashier')) {
        this.cashierT -= dt;
        if (this.cashierT <= 0 && d.pile >= 1) { this.cashierT = 0.9; this.collectCash(CASH.x, CASH.y - 50, false, 'pile', CASH); }
      }
      if (s.dockworker || this.mgrLv('dock')) {
        this.dockT -= dt;
        if (this.dockT <= 0 && d.dockPile >= 1) { this.dockT = 1.2; this.collectCash(DOCKCASH.x, DOCKCASH.y - 50, false, 'dockPile', DOCKCASH); }
      }
    },
    flyCoin(x0, y0, x1, y1, val, delay, which) {
      this.flying.push({ coin: true, x0, y0, h0: 40, h1: 6, tx: x1, ty: y1, t: -delay, dur: 0.5, spin: 0, onLand: () => { this.d[which] += val; Sfx.coin(); this.burst(x1, y1, 10, 3, '#ffd23f'); } });
    },
    // ---------- river boats: bulk buyers at the dock ----------
    updateBoat(dt) {
      const s = this.s, d = this.d;
      if (s.areas < 1) { this.boat = null; return; }
      let b = this.boat;
      if (!b) {
        this.boatT -= dt;
        if (this.boatT <= 0) { this.boat = { x: DOCK_SLOT.x, y: 90, st: 'in', t: 0, want: 4 + 2 * s.tier, got: 0, pay: 0, hue: Math.floor(Math.random() * 3) }; Snd.horn(); }
        return;
      }
      b.t += dt;
      if (b.st === 'in') { b.y += 110 * dt; if (b.y >= DOCK_SLOT.y) { b.y = DOCK_SLOT.y; b.st = 'dock'; b.t = 0; Snd.horn(); } }
      else if (b.st === 'dock') {
        b.tk = (b.tk || 0) - dt;
        if (b.tk <= 0 && b.got < b.want) {
          const best = this.bestStock();
          if (best) {
            const have = d.shelf[best], avg = (d.shelfV[best] || have) / have;
            d.shelf[best] = have - 1; d.shelfV[best] = Math.max(0, (d.shelfV[best] || 0) - avg);
            b.got++; b.pay += PROD[best].price * 3 * E.priceMult(s) * avg * this.mm() * (1 + TX.mgrBonus('dock', this.mgrLv('dock')));
            this.orderSold(best, 1); b.tk = 0.45; b.last = best;
            this.flyCoin(SHOP_X, SHOP_BASE - 20, b.x, b.y, 0, 0, 'dockPile');
            Sfx.limited('boatbuy', 100, () => Sfx.tone(520, 0.08, 'triangle', 0.06));
          }
        }
        if (b.got >= b.want || b.t > 16) { b.st = 'out'; b.t = 0; }
      } else if (b.st === 'out') {
        if (!b.paidOut && b.pay > 0) {
          b.paidOut = true; this.qadd('boat', 1);
          const k = 7;
          for (let i = 0; i < k; i++) this.flyCoin(b.x, b.y, DOCKCASH.x + (Math.random() - 0.5) * 40, DOCKCASH.y + (Math.random() - 0.5) * 30, b.pay / k, i * 0.06, 'dockPile');
          this.burst(b.x, b.y, 50, 24, '#ffd23f');
          D.floater(this.floats, DOCKCASH.x, DOCKCASH.y - 70, 'BOAT SOLD +$' + E.fmt(b.pay), '#ffe066', 26);
          b.pay = 0;
        }
        b.y += 120 * dt;
        if (b.y > WH + 60) { this.boat = null; this.boatT = 70 + Math.random() * 45; }
      }
    },
    // ---------- hauling truck: crate by the forest -> mill ----------
    updateTruck(dt) {
      const s = this.s, d = this.d, tk = this.truck;
      if (!s.hauler || !tk) return;
      if (tk.pop < 1) tk.pop = Math.min(1, tk.pop + dt * 2.5);
      tk.t += dt;
      const bay = { x: DROP.x - 20, y: DROP.y + 70 };
      if (tk.st === 'wait') {
        if (this.moveTo(tk, CRATE.x + 60, CRATE.y + 30, 160, dt) && (d.crate >= 10 || (d.crate > 0 && tk.t > 9))) {
          tk.n = Math.min(80, d.crate); tk.w = d.crate > 0 ? d.crateW * tk.n / d.crate : 0; d.crate -= tk.n; d.crateW = Math.max(0, d.crateW - tk.w); tk.st = 'go'; tk.t = 0;
        }
      } else if (tk.st === 'go') { if (this.moveTo(tk, bay.x, bay.y, 230, dt)) { tk.st = 'unload'; tk.t = 0; tk.u = 0; } }
      else if (tk.st === 'unload') {
        tk.u -= dt;
        if (tk.u <= 0) {
          if (tk.n > 0) { const k = Math.min(tk.n, 3); tk.u = 0.05; tk.n -= k; const wv = tk.w / (tk.n + k) * k; tk.w -= wv; this.flyLog(tk.x, tk.y, MILL[1][0] + 20, MILL[1][1], 0.35, () => { this.d.mill += k; this.d.millW += wv; Snd.log(); }, false, 30, 20, 'oak'); Snd.unload(tk.n); }
          else { tk.st = 'back'; tk.t = 0; }
        }
      } else if (tk.st === 'back') { if (this.moveTo(tk, CRATE.x + 60, CRATE.y + 30, 230, dt)) { tk.st = 'wait'; tk.t = 0; } }
    },
    // ---------- golden tree event ----------
    updateGold(dt) {
      const s = this.s;
      if (this.gold) {
        const g = this.gold;
        this.stepTree(g, dt);
        g.life -= dt;
        if (Math.random() < dt * 6) this.burst(g.x, g.y, 70 + Math.random() * 40, 1, '#ffe27a');
        if (g.life <= 0) { this.gold = null; this.goldT = 150 + Math.random() * 90; Meta.toast('The golden tree is gone', 'Another one will come'); }
        return;
      }
      this.goldT -= dt;
      // the owl finds the spot a few seconds before the tree appears
      if (this.m.pet === 'owl' && this.goldT <= M.OWL_LEAD_SEC && !this.goldSpot) this.goldSpot = this.pickGoldSpot();
      if (this.goldT > 0 || this.camFx) return;
      const sp = this.goldSpot || this.pickGoldSpot();
      this.goldSpot = null;
      if (sp) {
        this.gold = { x: sp.x, y: sp.y, zone: sp.zone, wood: 'golden', golden: true, maxHp: 6, hp: 6, state: 'grow', t: 0, shake: 0, dir: 1, claim: null, life: 55 + (this.m.pet === 'owl' ? M.OWL_EXTRA_LIFE : 0), id: -1 };
        Snd.gold(); this.burst(sp.x, sp.y, 40, 30, '#ffe27a');
        Meta.toast('A golden tree appeared!', 'Chop it fast: ' + Math.round(this.gold.life) + ' seconds');
        this.camFx = { kind: 'focus', t: 0, dur: 1.5, x: sp.x, y: sp.y, dist: 44 };
        return;
      }
      this.goldT = 20;
    },
    pickGoldSpot() {
      const s = this.s;
      for (let tries = 0; tries < 30; tries++) {
        const open = [0, 0, 1, 2, 3, 4, 5, 6].filter(k => isOpen(s, k)), i = open[Math.floor(Math.random() * open.length)];
        const r2 = RECTS[i], x = r2.x + 60 + Math.random() * (r2.w - 120), y = r2.y + 60 + Math.random() * (r2.h - 120);
        let ok = !BLOCK.some(b => x > b.x - 40 && x < b.x + b.w + 40 && y > b.y - 40 && y < b.y + b.h + 40) && !this.trees.some(t => Math.hypot(t.x - x, t.y - y) < 60);
        for (const tl of this.tiles()) if (inRect(x, y, tl, 40)) ok = false;
        if (inRect(x, y, DROP, 50) || inRect(x, y, CASH, 50) || inRect(x, y, BOOTH, 50) || inRect(x, y, DOCKCASH, 50)) ok = false;
        if (ok) return { x, y, zone: i };
      }
      return null;
    },
    // ---------- pets: they follow you and help ----------
    updatePet(dt) {
      const m = this.m, p = this.player, d = this.d;
      if (!m.pet || !m.pets[m.pet]) { this.pet = null; return; }
      if (!this.pet || this.pet.id !== m.pet) this.pet = { id: m.pet, x: p.x - 60, y: p.y + 20, face: 1, t: 0, bt: 0, ct: 0, moving: false, act: 0 };
      const pt = this.pet; pt.t += dt;
      const tx = p.x - p.face * 58, ty = p.y + 26 + (pt.id === 'owl' ? -10 : 0);
      const dist = Math.hypot(tx - pt.x, ty - pt.y);
      pt.moving = dist > 6;
      if (pt.moving) { const k = Math.min(dist, (E.walkSpeed(this.s) * 1.1 + 60) * dt) / dist; pt.x += (tx - pt.x) * k; pt.y += (ty - pt.y) * k; if (Math.abs(tx - pt.x) > 2) pt.face = tx > pt.x ? 1 : -1; }
      if (pt.act > 0) pt.act -= dt * 4;
      const sm = this.sm();
      if (pt.id === 'beaver') {
        pt.bt += dt * sm;
        if (pt.bt >= M.BEAVER_SEC && p.carry + p.incoming < E.carryCap(this.s)) {
          let best = null, bd = 110;
          for (const tr of this.trees) { if (!this.canChop(tr)) continue; const dd = Math.hypot(tr.x - pt.x, tr.y - pt.y); if (dd < bd) { bd = dd; best = tr; } }
          if (best) {
            pt.bt = 0; pt.act = 1; pt.face = best.x >= pt.x ? 1 : -1;
            const wood = this.chop(best, pt); p.incoming++;
            this.flyLog(best.x, best.y, 0, 0, 0.45, () => { p.incoming--; p.woods.push(wood); p.carry = p.woods.length; Snd.pick(p.carry); }, true, 40, 0, wood);
          } else pt.bt = M.BEAVER_SEC * 0.6;
        }
      } else if (pt.id === 'dog') {
        pt.ct -= dt;
        if (pt.ct <= 0) {
          for (const [which, at, ok] of [['pile', CASH, true], ['dockPile', DOCKCASH, this.s.areas >= 1]]) {
            if (ok && d[which] >= 1 && Math.hypot(at.x - pt.x, at.y - pt.y) < M.PET_RADIUS) { this.collectCash(pt.x, pt.y - 40, false, which, at); pt.ct = 0.7; pt.act = 1; break; }
          }
        }
      }
    },
    updateTiles(dt) {
      const p = this.player, d = this.d;
      this.onTile = null;
      for (const tl of this.tiles()) if (inRect(p.x, p.y, tl, 0)) { this.onTile = tl; break; }
      const tl = this.onTile;
      this.onPrestige = !!(tl && tl.k === 'prestige');
      if (!tl) { this.presCool = false; this.specialCool = null; return; }
      if (tl.special) {
        if (this.specialCool !== tl.k) { this.specialCool = tl.k; this.persist(); Game.show({ prestige: TimberPrestige, mgr: TimberManagers, labdoor: TimberLab, trader: TimberTrader }[tl.k]); }
        return;
      }
      this.specialCool = null;
      const paid = d.paid[tl.k] || 0, rem = tl.cost - paid;
      if (d.cash > 0 && rem > 0) {
        const amt = Math.min(rem, d.cash, Math.max(tl.cost * 1.1, 60) * dt);
        d.cash -= amt; d.paid[tl.k] = paid + amt;
        this.payFx -= dt;
        if (this.payFx <= 0) {
          this.payFx = 0.05;
          Snd.pay();
          const tq = this.scr(tl.x, tl.y, 0);
          this.sFly.push({ x0: HUD_CASH.x - 60, y0: HUD_CASH.y, x1: tq.x + (Math.random() - 0.5) * 30, y1: tq.y, t: 0, dur: 0.4 });
          if (this.flying.length < 40) this.flying.push({ coin: true, x0: p.x, y0: p.y, h0: 70, tx: tl.x, ty: tl.y, h1: 8, t: 0, dur: 0.35, spin: 0 });
          this.burst(tl.x, tl.y, 10, 1, '#ffe27a');
        }
        if (d.paid[tl.k] >= tl.cost - 0.01) this.complete(tl);
      }
    },

    // spare space beyond the 540x960 box up to the real screen edges (3D mode only); HUD and stick sit on those edges
    layout() {
      const e = Timber3D.active ? Game.ext : { t: 0, b: 0, l: 0, r: 0 };
      this.ET = e.t; this.EB = e.b; this.EL = e.l; this.ER = e.r;
      HUD_CASH.x = 170 - e.l; HUD_CASH.y = 36 - e.t;
      STICK.y = H - 120 + e.b;
    },
    // ---------- right-hand HUD buttons ----------
    hudBtns() {
      return [{ id: 'quest', x: W - 38, y: 190 }, { id: 'boost', x: W - 38, y: 262 }, { id: 'wardrobe', x: W - 38, y: 340 }, { id: 'settings', x: W - 38, y: 410 }].concat(this.rushDay() || this.rush ? [{ id: 'rush', x: W - 38, y: 480 }] : []);
    },
    chip(ctx, x, y, w, title, sub, frac, tint) {
      this.pill(ctx, x + w / 2, y + 15, w, 30, tint || 'rgba(150,140,255,0.92)', 'rgba(52,38,140,0.88)');
      D.text(ctx, title, x + 12, y + 12, 13, '#fff', 'left', null, 900);
      D.text(ctx, sub, x + w - 12, y + 12, 13, '#fde68a', 'right', null, 900);
      if (frac >= 0) { D.rr(ctx, x + 10, y + 22, w - 20, 5, 2.5); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill(); D.rr(ctx, x + 10, y + 22, Math.max(5, (w - 20) * Math.min(1, frac)), 5, 2.5); ctx.fillStyle = '#4ade80'; ctx.fill(); }
    },
    drawChips(ctx, t) {
      const x = this.x, EL = this.EL, ER = this.ER, ET = this.ET;
      const L = f => { ctx.save(); ctx.translate(-EL, -ET); f(); ctx.restore(); }, R = f => { ctx.save(); ctx.translate(ER, -ET); f(); ctx.restore(); };
      if (x.order) L(() => { const o = x.order; this.chip(ctx, 14, 142, 262, 'ORDER ' + TX.orderLabel({ qty: o.qty }, PROD[o.product].name), (o.progress || 0) + '/' + o.qty + '  ' + TX.fmtClock(o.left), (o.progress || 0) / o.qty, 'rgba(255,200,70,0.95)'); });
      if (this.rush) R(() => this.chip(ctx, W - 270, 142, 256, 'LUMBER RUSH  ' + this.rush.score, TX.fmtClock(this.rush.t), this.rush.t / TX.RUSH_SEC, 'rgba(255,120,170,0.95)'));
      if (this.trader) L(() => this.chip(ctx, 14, 176, 220, 'TRADER IS HERE', TX.fmtClock(this.trader.left), this.trader.left / TX.TRADER_STAY, 'rgba(120,220,170,0.95)'));
      if (this.boss) R(() => this.chip(ctx, W - 270, 176, 256, 'BOSS: ' + this.boss.name, this.boss.hp + ' HP', this.boss.hp / this.boss.maxHp, 'rgba(255,90,90,0.95)'));
    },
    drawHudBtns(ctx, t) {
      const m = this.m, now = Date.now(), on = this.boostOn(), left = M.boostLeft(m, now);
      ctx.save(); ctx.translate(this.ER, -this.ET);
      for (const b of this.hudBtns()) {
        const press = this.btnPress === b.id ? 3 : 0;
        ctx.beginPath(); ctx.arc(b.x, b.y + 4, 25, 0, 7); ctx.fillStyle = 'rgba(10,8,40,0.3)'; ctx.fill();
        const g = ctx.createLinearGradient(0, b.y - 25, 0, b.y + 25);
        const hot = b.id === 'boost' && on;
        g.addColorStop(0, hot ? '#ffe27a' : 'rgba(170,160,255,0.95)'); g.addColorStop(1, hot ? '#f59e0b' : 'rgba(60,44,150,0.92)');
        ctx.beginPath(); ctx.arc(b.x, b.y + press, 25, 0, 7); ctx.fillStyle = g; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.stroke();
        ctx.save(); ctx.translate(b.x, b.y + press); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        if (b.id === 'quest') { D.rr(ctx, -10, -13, 20, 26, 4); ctx.stroke(); ctx.beginPath(); ctx.moveTo(-5, -4); ctx.lineTo(5, -4); ctx.moveTo(-5, 2); ctx.lineTo(5, 2); ctx.moveTo(-5, 8); ctx.lineTo(2, 8); ctx.stroke(); }
        else if (b.id === 'boost') { ctx.beginPath(); ctx.moveTo(3, -14); ctx.lineTo(-8, 3); ctx.lineTo(-1, 3); ctx.lineTo(-4, 14); ctx.lineTo(8, -3); ctx.lineTo(1, -3); ctx.closePath(); ctx.fillStyle = hot ? '#7a3d00' : '#ffe27a'; ctx.fill(); }
        else if (b.id === 'rush') { ctx.fillStyle = this.rush ? '#fff' : '#ffd23f'; ctx.beginPath(); ctx.arc(0, 0, 11, 0, 7); ctx.fill(); ctx.fillStyle = '#e11d48'; ctx.fillRect(-2, -8, 4, 12); ctx.fillRect(-6, 0, 12, 4); }
        else if (b.id === 'settings') { ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.stroke(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 9, Math.sin(a) * 9); ctx.lineTo(Math.cos(a) * 13, Math.sin(a) * 13); ctx.stroke(); } }
        else { ctx.beginPath(); ctx.moveTo(-14, -8); ctx.lineTo(-7, -13); ctx.lineTo(-3, -9); ctx.lineTo(3, -9); ctx.lineTo(7, -13); ctx.lineTo(14, -8); ctx.lineTo(10, -2); ctx.lineTo(8, -4); ctx.lineTo(8, 13); ctx.lineTo(-8, 13); ctx.lineTo(-8, -4); ctx.lineTo(-10, -2); ctx.closePath(); ctx.stroke(); }
        ctx.restore();
        // badges: red dot when there is something to claim, token count on the boost button
        if (b.id === 'quest' && (this.questClaimable() || this.giftPending)) { ctx.beginPath(); ctx.arc(b.x + 17, b.y - 17, 8, 0, 7); ctx.fillStyle = '#ff2d55'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); }
        if (b.id === 'boost') {
          if (m.tokens > 0) { ctx.beginPath(); ctx.arc(b.x + 17, b.y - 17, 10, 0, 7); ctx.fillStyle = '#22c55e'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); D.text(ctx, String(m.tokens), b.x + 17, b.y - 16, 13, '#fff', 'center', null, 900); }
          if (on) { D.rr(ctx, b.x - 28, b.y + 26, 56, 20, 10); ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fill(); D.text(ctx, 'x2 ' + Math.floor(left / 60) + ':' + (Math.floor(left % 60) < 10 ? '0' : '') + Math.floor(left % 60), b.x, b.y + 36, 13, '#ffe27a', 'center', null, 900); }
        }
        if (b.id === 'wardrobe' && this.m.pet) { ctx.beginPath(); ctx.arc(b.x - 17, b.y - 17, 7, 0, 7); ctx.fillStyle = '#facc15'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); }
      }
      ctx.restore();
    },
    homeHit(x, y) { return D.hit(this.homeBtn, x + (this.EL || 0), y + (this.ET || 0)); },
    btnAt(x, y) { x -= this.ER || 0; y += this.ET || 0; for (const b of this.hudBtns()) if (Math.hypot(x - b.x, y - b.y) < 30) return b.id; return null; },

    // ---------- input: fixed thumbstick ----------
    down(x, y) {
      this.layout();
      if (this.camFx && this.camFx.kind === 'intro') { this.camFx.t = this.camFx.dur; return; }
      if (this.homeHit(x, y)) { this.homeBtn.pressed = true; return; }
      const hb = this.btnAt(x, y); if (hb) { this.btnPress = hb; return; }
      if (Math.hypot(x - STICK.x, y - STICK.y) <= STICK.hit) { this.stick.touch = true; this.moveStick(x, y); }
    },
    move(x, y) { if (this.stick.touch) this.moveStick(x, y); },
    moveStick(x, y) {
      let dx = x - STICK.x, dy = y - STICK.y;
      const m = Math.hypot(dx, dy);
      if (m > STICK.r) { dx = dx / m * STICK.r; dy = dy / m * STICK.r; }
      this.stick.kx = dx; this.stick.ky = dy;
      const dead = 7, mm = Math.hypot(dx, dy);
      if (mm < dead) { this.stick.dx = 0; this.stick.dy = 0; }
      else { const k0 = Math.min(1, (mm - dead) / (STICK.r * 0.9 - dead)), k = k0 * (2 - k0); this.stick.dx = dx / mm * k; this.stick.dy = dy / mm * k; } // small dead zone, ease-out curve: full speed at 90% of the radius
    },
    up(x, y) {
      this.stick.touch = false; this.stick.dx = this.stick.dy = 0; this.stick.kx = this.stick.ky = 0;
      if (this.btnPress) {
        const id = this.btnPress; this.btnPress = null;
        if (this.btnAt(x, y) === id) {
          Sfx.click();
          if (id === 'quest') Game.show(TimberQuests); else if (id === 'wardrobe') Game.show(TimberWardrobe); else if (id === 'settings') Game.show(TimberSettings); else if (id === 'rush') { if (!this.startRush()) Snd.no(); } else if (id === 'boost') this.activateBoost();
        }
        return;
      }
      if (this.homeBtn.pressed && this.homeHit(x, y)) { this.persist(); Sfx.click(); Game.go(Home); }
      this.homeBtn.pressed = false;
    },
    key(k) { if (k === 'Escape') { this.persist(); Game.go(Home); } },

    // ---------- drawing ----------
    draw(ctx) {
      const t = this.t, s = this.s, ov = Game.overlay;
      this.rects = [];
      this.blockRects();
      this.panelOpen = !!ov && (ov === TimberDaily || ov === TimberQuests || ov === TimberWardrobe || ov === TimberPrestige || ov === TimberSideRewards || ov === TimberBooth || ov === TimberSettings || ov === TimberWelcome || ov === TimberManagers || ov === TimberLab || ov === TimberTrader || ov === TimberRushResult);
      Meta.hold = this.panelOpen || !!this.camFx; // toasts wait while a popup or celebration is up
      this.layout();
      if (Timber3D.active) { Timber3D.render(this); ctx.clearRect(0, 0, W, H); }
      else this.drawWorld2D(ctx, t, s);
      if (this.panelOpen) return;   // the panels bring their own header: no world HUD behind them
      // colour grade of the 3D view: blue moonlight at night, a warm wash at dusk (the HUD is drawn after, untinted)
      if (Timber3D.active) { const L = this.light; if (L.night > 0.02) Game.fillAll(ctx, `rgba(16,26,110,${L.night * 0.3})`); if (L.warm > 0.05) Game.fillAll(ctx, `rgba(255,130,50,${L.warm * (1 - L.night) * 0.14})`); }
      this.drawLabels(ctx, t, s);
      this.drawCamUI(ctx, t);
      this.drawGuide(ctx, t);
      this.drawHud(ctx, t, s);
      this.drawStick(ctx);
      this.drawHudBtns(ctx, t);
      this.drawChips(ctx, t);
    },

    // ----- 2D fallback world: simple but complete (ground, areas, trees, tiles, characters) -----
    drawWorld2D(ctx, t, s) {
      ctx.fillStyle = '#5dac3f'; ctx.fillRect(0, 0, W, H);
      ctx.save();
      ctx.scale(Z, Z);
      ctx.translate(-this.cam.x, -this.cam.y);
      ctx.fillStyle = '#5dac3f'; ctx.fillRect(0, 0, WW, WH);
      ctx.fillStyle = '#e8d5a0'; D.rr(ctx, 740, 590, 560, 330, 30); ctx.fill();
      ctx.fillStyle = '#e9f4ff'; ctx.fillRect(1300, 130, 450, 330);
      ctx.fillStyle = '#e8c887'; ctx.fillRect(1300, 940, 450, 360);
      ctx.fillStyle = '#3fa4e8'; ctx.fillRect(1750, 0, 150, WH);
      const items = [];
      for (const tr of this.trees) if (this.treeOpen(tr)) items.push({ y: tr.y, f: () => this.drawTree1(ctx, tr) });
      for (const sp of this.specials()) items.push({ y: sp.y, f: () => this.drawTree1(ctx, sp) });
      for (const tl of this.tiles()) items.push({ y: tl.y - 200, f: () => { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.strokeRect(tl.x - tl.w / 2, tl.y - tl.h / 2, tl.w, tl.h); ctx.setLineDash([]); } });
      for (const w of this.workers) items.push({ y: w.y, f: () => D.hero(ctx, w.x, w.y, 0.62, { body: w.shirt, hat: '#facc15', hatType: 'helmet' }, { flip: w.face < 0, walk: w.walk }) });
      for (const c of this.custs) items.push({ y: c.y, f: () => D.hero(ctx, c.x, c.y, 0.58, { body: c.body, hat: '#334155', hatType: 'cap' }, { flip: c.face < 0, walk: c.walk, happy: c.st === 'serve' }) });
      const P = this.player;
      items.push({ y: P.y, f: () => { D.hero(ctx, P.x, P.y, 0.78, Save.skin(), { flip: P.face < 0, walk: P.walk }); } });
      items.push({ y: SHOP_BASE, f: () => this.drawShopAt(ctx, t, s.tier, SHOP_X, SHOP_BASE, 1, Math.min(6, this.shelfN())) });
      if (this.boat) items.push({ y: this.boat.y, f: () => { ctx.fillStyle = '#8b5a2b'; D.rr(ctx, this.boat.x - 40, this.boat.y - 20, 80, 40, 10); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(this.boat.x - 4, this.boat.y - 60, 40, 40); } });
      if (this.truck) items.push({ y: this.truck.y, f: () => { ctx.fillStyle = '#d97706'; D.rr(ctx, this.truck.x - 30, this.truck.y - 20, 60, 30, 6); ctx.fill(); } });
      items.sort((a, b) => a.y - b.y);
      for (const it of items) it.f();
      for (const f of this.flying) {
        if (f.t < 0) continue;
        const k = Math.min(1, f.t / f.dur), bp = this.backPos();
        const tx = f.toPlayer ? bp.x : f.tx, ty = f.toPlayer ? P.y : f.ty, h1 = f.toPlayer ? bp.h : f.h1;
        const x = f.x0 + (tx - f.x0) * k, y = f.y0 + (ty - f.y0) * k - (f.h0 + (h1 - f.h0) * k) - Math.sin(Math.PI * k) * 40;
        if (f.coin || f.bill) D.coin(ctx, x, y, 8); else this.drawLog(ctx, x, y, f.spin + k * 9, 1, f.wood);
      }
      for (const c of this.chipList) {
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.globalAlpha = Math.max(0, 1 - c.t / c.life);
        ctx.fillStyle = c.leaf ? '#4ade80' : c.c; ctx.fillRect(-4, -2, 8, 4);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      D.drawFx(ctx, this.fx);
      for (let i = 1; i < RECTS.length; i++) {
        const a = isOpen(s, i) ? this.fog[i] : 1;
        if (a <= 0.01) continue;
        const r = RECTS[i];
        ctx.fillStyle = `rgba(214,226,238,${0.92 * a})`; ctx.fillRect(r.x, r.y, r.w, r.h);
      }
      ctx.restore();
      if (this.night > 0.02) { ctx.fillStyle = `rgba(20,30,90,${this.night * 0.4})`; ctx.fillRect(0, 0, W, H); } // 2D fallback only
      if (this.rain > 0.05) { ctx.strokeStyle = 'rgba(200,225,255,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < 40 * this.rain; i++) { const x = (i * 97 + this.t * 300) % W, y = (i * 53 + this.t * 700) % H; ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 14); } ctx.stroke(); }
    },
    drawLog(ctx, x, y, rot, sc, wood) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
      ctx.fillStyle = E.WOODS[wood || 'oak'].color; D.rr(ctx, -9, -4.5, 18, 9, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    },
    drawTree1(ctx, tr) {
      const x = tr.x, y = tr.y;
      ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.beginPath(); ctx.ellipse(x, y + 2, 32, 10, 0, 0, 7); ctx.fill();
      if (tr.state === 'stump' || (tr.state === 'fall' && tr.t > 0.35)) { this.drawStump(ctx, x, y); return; }
      let sc = 1, rot = 0;
      if (tr.state === 'grow') { sc = 0.25 + 0.75 * U.ease(tr.t / GROW); this.drawStump(ctx, x, y); }
      if (tr.state === 'fall') rot = tr.dir * U.ease(tr.t / 0.5) * 1.5;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
      this.drawTree(ctx, tr.golden ? -90 : { oak: 0, birch: 12, cherry: 200, golden: -70, pine: 40, redwood: -10 }[tr.wood] || 0, 0);
      ctx.restore();
    },
    drawStump(ctx, x, y) {
      ctx.fillStyle = '#7a4a22'; D.rr(ctx, x - 11, y - 12, 22, 14, 4); ctx.fill();
      ctx.fillStyle = '#d9a566'; ctx.beginPath(); ctx.ellipse(x, y - 12, 11, 5, 0, 0, 7); ctx.fill();
    },
    // (also used by the home screen preview)
    drawTree(ctx, hue, cut) {
      ctx.fillStyle = '#7a4a22'; D.rr(ctx, -8, -40, 16, 42, 4); ctx.fill();
      ctx.fillStyle = `hsl(${118 + hue},50%,34%)`; ctx.beginPath(); ctx.arc(-17, -44, 21, 0, 7); ctx.arc(17, -44, 21, 0, 7); ctx.fill();
      ctx.fillStyle = `hsl(${120 + hue},55%,42%)`; ctx.beginPath(); ctx.arc(0, -56, 26, 0, 7); ctx.fill();
      ctx.fillStyle = `hsl(${124 + hue},60%,52%)`; ctx.beginPath(); ctx.arc(-6, -74, 18, 0, 7); ctx.arc(10, -70, 15, 0, 7); ctx.fill();
    },
    // compact shop art for the 2D fallback and the home preview
    drawShopAt(ctx, t, tier, cx, by, sc, shelfN) {
      ctx.save();
      ctx.translate(cx, by); ctx.scale(sc, sc); ctx.translate(-cx, -by);
      if (tier === 0) {
        ctx.fillStyle = '#7a4a22'; ctx.fillRect(cx - 62, by - 100, 6, 100); ctx.fillRect(cx + 56, by - 100, 6, 100);
        for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#ef4444'; ctx.fillRect(cx - 70 + i * 17.5, by - 106, 17.5, 26); }
        ctx.fillStyle = '#fbbf24'; D.rr(ctx, cx - 36, by - 134, 72, 22, 6); ctx.fill(); D.text(ctx, 'PLANKS', cx, by - 123, 15, '#78350f', 'center', null);
      } else {
        const cols = [null, '#c68642', '#b45309', '#64748b'], names = [null, 'FURNITURE', 'TIMBER STORE', 'MEGA FACTORY'];
        ctx.fillStyle = cols[tier]; D.rr(ctx, cx - 80, by - 130, 160, 130, 4); ctx.fill();
        ctx.fillStyle = tier === 1 ? '#b91c1c' : '#7c2d12'; ctx.fillRect(cx - 90, by - 140, 180, 14);
        ctx.fillStyle = '#fbbf24'; D.rr(ctx, cx - 60, by - 176, 120, 26, 8); ctx.fill(); D.text(ctx, names[tier], cx, by - 163, 14, '#78350f', 'center', null);
      }
      ctx.fillStyle = '#a16207'; D.rr(ctx, cx - 60, by - 26, 120, 28, 5); ctx.fill();
      ctx.fillStyle = '#d97706'; D.rr(ctx, cx - 64, by - 30, 128, 10, 4); ctx.fill();
      for (let i = 0; i < shelfN; i++) { ctx.fillStyle = '#e0a95f'; ctx.fillRect(cx - 48 + i * 17, by - 44, 13, 12); }
      ctx.restore();
    },
    drawShop(ctx, t, s) { this.drawShopAt(ctx, t, s.tier, 440, 372, 1, Math.min(3, this.d.logs || 0)); }, // home preview

    drawGood(ctx, kind, x, y, sc) {
      ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 2;
      if (kind === 'plank') { for (let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? '#d9a566' : '#c68642'; ctx.fillRect(-18, -14 + i * 10, 36, 8); ctx.strokeRect(-18, -14 + i * 10, 36, 8); } }
      else if (kind === 'chair') { ctx.fillStyle = '#c68642'; ctx.fillRect(-12, -22, 6, 26); ctx.fillRect(-12, -2, 26, 6); ctx.fillRect(10, 4, 5, 14); ctx.fillRect(-12, 4, 5, 14); ctx.fillStyle = '#dc2626'; ctx.fillRect(-6, -6, 20, 5); }
      else if (kind === 'table') { ctx.fillStyle = '#a16207'; ctx.fillRect(-22, -8, 44, 8); ctx.fillStyle = '#8b5a2b'; ctx.fillRect(-18, 0, 6, 18); ctx.fillRect(12, 0, 6, 18); }
      else if (kind === 'wardrobe') { ctx.fillStyle = '#8b5a2b'; D.rr(ctx, -16, -22, 32, 42, 4); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#facc15'; ctx.fillRect(-5, -4, 3, 8); ctx.fillRect(2, -4, 3, 8); }
      else if (kind === 'boat') { ctx.fillStyle = '#b45309'; ctx.beginPath(); ctx.moveTo(-24, -4); ctx.lineTo(24, -4); ctx.lineTo(16, 10); ctx.lineTo(-16, 10); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, -24); ctx.lineTo(16, -4); ctx.fill(); }
      else { ctx.fillStyle = '#f1e0b0'; ctx.fillRect(-18, -4, 36, 18); ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.moveTo(-22, -4); ctx.lineTo(0, -22); ctx.lineTo(22, -4); ctx.fill(); }
      ctx.restore();
    },

    // ---------- 2D overlay: labels projected from the world ----------
    pill(ctx, x, y, w, h, tint, bottom) {
      D.rr(ctx, x - w / 2, y - h / 2 + 3, w, h, h / 2); ctx.fillStyle = 'rgba(10,8,40,0.28)'; ctx.fill();
      D.rr(ctx, x - w / 2, y - h / 2, w, h, h / 2);
      const g = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
      g.addColorStop(0, tint || 'rgba(150,140,255,0.92)'); g.addColorStop(1, bottom || 'rgba(52,38,140,0.88)');
      ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.stroke();
    },
    drawCamUI(ctx, t) {
      const fx = this.camFx;
      if (!fx) return;
      const k = Math.min(1, fx.t / fx.dur);
      if (fx.kind === 'intro') {
        const a = Math.min(1, k * 5) * Math.min(1, (1 - k) * 4);
        ctx.globalAlpha = a;
        this.pill(ctx, W / 2, 300, 420, 120, 'rgba(150,140,255,0.55)', 'rgba(40,28,120,0.7)');
        D.text(ctx, 'WELCOME TO', W / 2, 270, 24, '#ffffff', 'center', 'rgba(30,15,90,0.8)', 800);
        D.text(ctx, 'TIMBER TYCOON', W / 2, 315, 44, '#ffd23f', 'center', 'rgba(90,40,0,0.9)', 900);
        D.text(ctx, 'tap to skip', W / 2, 380, 15, 'rgba(255,255,255,0.8)', 'center', null, 800);
        ctx.globalAlpha = 1;
      } else if (fx.banner && k > 0.12 && k < 0.92) {
        const q = Math.min(1, (k - 0.12) / 0.2), e = 1 + 2.70158 * Math.pow(q - 1, 3) + 1.70158 * Math.pow(q - 1, 2);
        const a = Math.min(1, (0.92 - k) * 8) * Math.min(1, q * 2);
        ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, 330); ctx.scale(e, e);
        this.pill(ctx, 0, 0, 420, 92, 'rgba(255,224,90,0.98)', 'rgba(240,150,20,0.97)');
        D.text(ctx, fx.banner, 0, -12, 36, '#fff', 'center', 'rgba(120,50,0,0.9)', 900);
        D.text(ctx, fx.sub || '', 0, 26, 17, '#fff7d6', 'center', 'rgba(120,50,0,0.8)', 800);
        ctx.restore();
      }
    },
    la(q) {
      let a = 1;
      const top = this.ET || 0;
      if (q.y < 168 - top) a = Math.min(a, Math.max(0, (q.y - (140 - top)) / 28));
      const sy = STICK.y - STICK.r - 46;
      if (q.y > sy - 40) a = Math.min(a, Math.max(0, (sy - q.y) / 40));
      if (q.x < 6 || q.x > W - 6) a = Math.min(a, 0.4);
      return a;
    },
    padlock(ctx, x, y, sc, col) {
      ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
      ctx.fillStyle = col; D.rr(ctx, -9, -4, 18, 14, 3); ctx.fill();
      ctx.lineWidth = 3.2; ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(0, -4, 6, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(30,20,80,0.8)'; ctx.beginPath(); ctx.arc(0, 3, 1.8, 0, 7); ctx.fill();
      ctx.restore();
    },
    // the HUD (right button column, top band) is a no-go zone for projected labels
    blockRects() {
      const ET = this.ET || 0, ER = this.ER || 0, bot = (this.rushDay() || this.rush ? 480 : 410) + 34 - ET, top = 190 - 34 - ET;
      this.colBox = { l: W - 70 + ER, t: top, b: bot };
      this.rects.push({ x: W - 38 + ER, y: (top + bot) / 2, w: 70, h: bot - top });
      this.rects.push({ x: W / 2, y: (136 - ET - 300) / 2, w: W + 400, h: 136 - ET + 300 });
    },
    // fade a label (half-size hw x hh) that runs under the right-hand button column
    fadeCol(q, hw, hh) {
      const c = this.colBox; if (!c || q.y + hh < c.t || q.y - hh > c.b) return 1;
      return Math.max(0, Math.min(1, 1 - (q.x + hw - c.l) / 50));
    },
    claim(x, y, w, h) {
      for (const r of this.rects) if (Math.abs(x - r.x) < (w + r.w) / 2 && Math.abs(y - r.y) < (h + r.h) / 2) return false;
      this.rects.push({ x, y, w, h });
      return true;
    },
    lab(ctx, text, x, y, size, color, outline) {
      const w = text.length * size * 0.62, h = size + 4;
      for (const dy of [0, h, -h, h * 2]) {
        if (this.claim(x, y + dy, w, h)) { D.text(ctx, text, x, y + dy, size, color, 'center', outline, 800); return true; }
      }
      return false;
    },
    // small icon of a product, drawn at screen scale
    drawLabels(ctx, t, s) {
      if (this.preview || (this.camFx && this.camFx.kind === 'intro')) return;
      const d = this.d, P = this.player;
      // fogged areas: padlock + the price of the next one
      for (let i = 1; i < RECTS.length - 1; i++) {
        const a = isOpen(s, i) ? this.fog[i] : 1;
        if (a <= 0.05) continue;
        const r = RECTS[i], q = this.scr(r.x + r.w / 2, r.y + r.h / 2, 150), la = this.la(q) * a * this.fadeCol(q, 55, 40);
        if (la <= 0.02) continue;
        ctx.globalAlpha = la;
        const nextForest = i <= 3 && i === s.plots, nextArea = i >= 4 && i - 3 === s.areas + 1 && E.canBuy(s, 'areas');
        const txt = nextForest ? '$' + E.fmt(E.upgradeCost(s, 'plots')) : nextArea ? '$' + E.fmt(E.upgradeCost(s, 'areas')) : 'LOCKED';
        const ttl = i >= 4 ? E.AREA_NAMES[i - 4].toUpperCase() : null;
        if (ttl) D.text(ctx, ttl, q.x, q.y - 28, 15, '#fff', 'center', 'rgba(30,20,90,0.8)', 800);
        this.pill(ctx, q.x, q.y, 112, 36, 'rgba(150,140,255,0.92)');
        this.padlock(ctx, q.x - 36, q.y - 1, 0.95, '#ffe27a');
        D.text(ctx, txt, q.x + 10, q.y + 1, 20, '#fff', 'center', null, 800);
        ctx.globalAlpha = 1;
      }
      // price tiles
      for (const tl of this.tiles()) {
        const q = this.scr(tl.x, tl.y, 6), paid = d.paid[tl.k] || 0, rem = tl.cost - paid, aff = d.cash >= rem * 0.999;
        const lal = this.la(q) * this.fadeCol(q, 54, 40);
        if (lal <= 0.02) continue;
        const pop = this.popT[tl.k] > 0 ? 1 + this.popT[tl.k] * 0.2 : 1;
        ctx.save(); ctx.globalAlpha = lal; ctx.translate(q.x, q.y); ctx.scale(pop, pop);
        this.claim(q.x, q.y + 2, 100, 70);
        D.text(ctx, tl.name.toUpperCase(), 0, -22, 12, '#fff', 'center', 'rgba(20,10,60,0.7)', 800);
        if (tl.special) {
          this.pill(ctx, 0, 0, 110, 34, 'rgba(255,224,90,0.98)', 'rgba(240,160,20,0.95)');
          D.text(ctx, tl.badge || ('★ +' + this.prestigeInfo().gain), 0, 1, 18, '#3b2a00', 'center', null, 800);
        } else {
          this.pill(ctx, 0, 0, 92, 34, aff ? 'rgba(255,224,90,0.98)' : null, aff ? 'rgba(240,160,20,0.95)' : null);
          D.text(ctx, '$' + E.fmt(Math.ceil(rem)), 0, 1, 20, aff ? '#3b2a00' : '#fff', 'center', null, 800);
          let sub = '';
          if (tl.k === 'workers') sub = this.s.workers + ' hired'; else if (tl.k === 'mach') sub = this.s.mach + ' of ' + E.MAX_MACH;
          else if (tl.k === 'tier') sub = 'Faster customers';
          else if (tl.k === 'vehicle') sub = 'Carry +' + E.VEHICLES[this.s.vehicle + 1].carry;
          else if (tl.k === 'bench') sub = 'Chairs $' + E.PRODUCTS[1].price; else if (tl.k === 'joinery') sub = 'Tables, wardrobes';
          else if (tl.k === 'boatyard') sub = 'Boats $' + E.fmt(E.PRODUCTS[4].price); else if (tl.k === 'builder') sub = 'Houses $' + E.fmt(E.PRODUCTS[5].price);
          else if (tl.k === 'decos') sub = '+3% customers'; else if (tl.k === 'hauler') sub = 'Workers by truck'; else if (tl.k === 'dockworker') sub = 'Collects boat cash';
          if (sub) D.text(ctx, sub, 0, 26, 11, '#d6ffe0', 'center', 'rgba(20,10,60,0.7)', 800);
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      let q = this.scr(CASH.x, CASH.y, 4), cashQ = q;
      ctx.globalAlpha = this.la(q);
      if (d.pile >= 1) { this.claim(q.x, q.y - 46, 84, 34); this.pill(ctx, q.x, q.y - 46, 74, 28, 'rgba(255,224,90,0.98)', 'rgba(240,160,20,0.95)'); D.text(ctx, '$' + E.money(d.pile), q.x, q.y - 45, 18, '#3b2a00', 'center', null, 800); }
      this.lab(ctx, 'CASH', q.x, q.y + 30, 14, '#fff', 'rgba(0,70,20,0.8)');
      q = this.scr(DROP.x, DROP.y, 4); ctx.globalAlpha = this.la(q);
      this.lab(ctx, 'DROP LOGS', q.x, q.y + 30, 14, '#fff', 'rgba(70,40,0,0.8)');
      q = this.scr(BOOTH.x, BOOTH.y, 4); ctx.globalAlpha = this.la(q);
      this.lab(ctx, 'UPGRADES', q.x, q.y + 26, 14, '#fff', 'rgba(30,20,100,0.8)');
      q = this.scr(800, 440, 70); ctx.globalAlpha = this.la(q);
      this.lab(ctx, 'IN: ' + E.fmt(d.mill), q.x, q.y, 14, '#ffe9a8', 'rgba(60,30,0,0.8)');
      q = this.scr(BOARD_POS[0], BOARD_POS[1], 110); ctx.globalAlpha = this.la(q);
      if (this.x.order) { const o = this.x.order; this.claim(q.x, q.y, 112, 30); this.pill(ctx, q.x, q.y, 112, 28, 'rgba(255,224,90,0.98)', 'rgba(240,150,20,0.97)'); D.text(ctx, 'ORDER ' + (o.progress || 0) + '/' + o.qty, q.x, q.y + 1, 14, '#3b2a00', 'center', null, 900); }
      else this.lab(ctx, 'ORDER BOARD', q.x, q.y, 12, '#fff', 'rgba(60,30,0,0.8)');
      if (s.areas >= 1) {
        q = this.scr(DOCKCASH.x, DOCKCASH.y, 4); ctx.globalAlpha = this.la(q);
        if (d.dockPile >= 1) { this.claim(q.x, q.y - 46, 84, 34); this.pill(ctx, q.x, q.y - 46, 84, 28, 'rgba(255,224,90,0.98)', 'rgba(240,160,20,0.95)'); D.text(ctx, '$' + E.money(d.dockPile), q.x, q.y - 45, 18, '#3b2a00', 'center', null, 800); }
        this.lab(ctx, 'DOCK CASH', q.x, q.y + 30, 13, '#fff', 'rgba(0,50,90,0.8)');
      }
      if (this.boat) { const bq = this.scr(this.boat.x, this.boat.y, 130); ctx.globalAlpha = this.la(bq); if (this.boat.st === 'dock') { this.pill(ctx, bq.x, bq.y, 108, 26); D.text(ctx, 'BOAT ' + this.boat.got + '/' + this.boat.want, bq.x, bq.y + 1, 14, '#fff', 'center', null, 800); } }
      this.cashQ = cashQ;
      ctx.globalAlpha = 1;
      // lumberjack carry label
      const cap = E.carryCap(s);
      if (P.carry > 0) {
        const full = P.carry >= cap, lab = full ? 'MAX' : P.carry + '/' + cap;
        q = this.scr(P.x, P.y, 112 + Math.min(14, P.carry) * 2);
        this.pill(ctx, q.x, q.y - 8, 56, 24, full ? 'rgba(255,90,90,0.95)' : null);
        D.text(ctx, lab, q.x, q.y - 7, 15, '#fff', 'center', null, 800);
      }
      // trees: damage bars, "Axe Lv X needed" when the axe is too weak
      for (const tr of this.trees.concat(this.specials())) {
        if (!this.treeOpen(tr)) continue;
        if (tr.state === 'alive' && tr.hp < tr.maxHp) {
          const b = this.scr(tr.x, tr.y, 140);
          const bw = tr.boss ? 120 : 40;
          D.rr(ctx, b.x - bw / 2, b.y - 3, bw, tr.boss ? 12 : 7, 4); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fill();
          D.rr(ctx, b.x - bw / 2, b.y - 3, bw * tr.hp / tr.maxHp, tr.boss ? 12 : 7, 4); ctx.fillStyle = tr.boss ? '#ef4444' : tr.golden ? '#ffd23f' : '#ff6b6b'; ctx.fill();
          if (tr.boss) D.text(ctx, tr.name + '  ' + tr.hp + '/' + tr.maxHp, b.x, b.y - 18, 13, '#fff', 'center', 'rgba(60,0,0,0.9)', 900);
        }
        if (tr.golden) {
          const gq = this.scr(tr.x, tr.y, 190), ga = this.la(gq);
          if (ga > 0.02) { ctx.globalAlpha = ga; this.pill(ctx, gq.x, gq.y, 92, 28, 'rgba(255,224,90,0.98)', 'rgba(240,150,20,0.97)'); D.text(ctx, '★ ' + Math.ceil(tr.life) + 's', gq.x, gq.y + 1, 16, '#5a3a00', 'center', null, 900); ctx.globalAlpha = 1; }
        } else if (tr.state === 'alive' && E.WOODS[tr.wood] && s.axe < E.WOODS[tr.wood].axe && Math.hypot(tr.x - P.x, tr.y - P.y) < 230) {
          const aq = this.scr(tr.x, tr.y, 150), aa = this.la(aq);
          if (aa > 0.02) { ctx.globalAlpha = aa; this.pill(ctx, aq.x, aq.y, 130, 24, 'rgba(255,110,110,0.95)', 'rgba(150,30,50,0.95)'); D.text(ctx, 'Axe Lv ' + (E.WOODS[tr.wood].axe + 1) + ' needed', aq.x, aq.y + 1, 12, '#fff', 'center', null, 800); ctx.globalAlpha = 1; }
        }
      }
      // customer wish bubble: the product they are after
      for (const c of this.custs) {
        if (c.st !== 'wait' || c.slot !== 0) continue;
        const short = !this.bestStock(), b = this.scr(c.x, c.y, 95);
        this.pill(ctx, b.x, b.y, 62, 32, short ? 'rgba(255,120,120,0.9)' : 'rgba(255,255,255,0.9)');
        this.drawGood(ctx, c.want || 'plank', b.x - 15, b.y + 2, 0.42);
        D.text(ctx, short ? '...' : 'x' + c.batch, b.x + 14, b.y + 1, 14, short ? '#fff' : '#14532d', 'center', null, 800);
      }
      for (const c of this.custs) {
        if (!c.paid || !(c.happy > 0)) continue;
        const hq = this.scr(c.x, c.y, 96 + (0.8 - c.happy) * 60), ha = this.la(hq) * Math.min(1, c.happy / 0.5);
        ctx.globalAlpha = ha; D.text(ctx, '♥', hq.x, hq.y, 28 + (0.8 - c.happy) * 10, '#ff5d8f', 'center', 'rgba(255,255,255,0.9)', 900);
      }
      ctx.globalAlpha = 1;
      if (this.doneMark) {
        const dq = this.scr(this.doneMark.x, this.doneMark.y, 10), da = this.la(dq) * Math.min(1, this.doneMark.t * 2);
        if (da > 0.02) { ctx.globalAlpha = da; this.pill(ctx, dq.x, dq.y - (1 - this.doneMark.t) * 18, 54, 34, 'rgba(96,230,150,0.97)', 'rgba(16,128,86,0.95)'); D.text(ctx, '✓', dq.x, dq.y - (1 - this.doneMark.t) * 18 + 1, 26, '#fff', 'center', null, 900); ctx.globalAlpha = 1; }
      }
      for (const f of this.floats) {
        const fq = this.scr(f.x, f.y + 60 * f.t, 50 + f.t * 70);
        ctx.globalAlpha = 1 - Math.max(0, (f.t - 0.6) / 0.4);
        D.text(ctx, f.str, fq.x, fq.y, f.size * (f.t < 0.15 ? 0.5 + f.t / 0.3 : 1), f.color, 'center', 'rgba(30,15,60,0.85)', 800);
      }
      ctx.globalAlpha = 1;
    },

    // ----- guidance arrow -----
    guideTarget() {
      const p = this.player, s = this.s, d = this.d, cap = E.carryCap(s);
      const gl = this.goal, tiles = this.tiles();
      const goalTile = gl && gl.tile ? tiles.filter(q => q.k === gl.tile)[0] : null;
      const rem = tl => tl.cost - (d.paid[tl.k] || 0);
      if (this.gold) return { x: this.gold.x, y: this.gold.y, h: 60, label: 'GOLDEN TREE!' };
      if (this.goldSpot) return { x: this.goldSpot.x, y: this.goldSpot.y, h: 30, label: 'OWL: GOLD SOON' };
      if (this.chest) return { x: this.chest.x, y: this.chest.y, h: 30, label: 'OPEN CHEST' };
      if (this.rainbow) return { x: this.rainbow.x, y: this.rainbow.y, h: 60, label: 'RAINBOW TREE!' };
      if (this.boss) return { x: this.boss.x, y: this.boss.y, h: 90, label: 'BOSS TREE' };
      if (p.carry >= cap) return { x: DROP.x, y: DROP.y, label: 'DELIVER' };
      if (d.pile >= 1 && !s.cashier && (d.pile > 5 || !goalTile || d.cash < rem(goalTile))) return { x: CASH.x, y: CASH.y, label: 'COLLECT' };
      if (d.dockPile >= 1 && !s.dockworker) return { x: DOCKCASH.x, y: DOCKCASH.y, label: 'COLLECT' };
      if (this.onPrestige) return null;
      if (goalTile && !goalTile.special && d.cash >= rem(goalTile) * 0.999) return { x: goalTile.x, y: goalTile.y, label: 'BUILD' };
      if (p.carry > 0 && p.carry >= cap * 0.5) return { x: DROP.x, y: DROP.y, label: 'DELIVER' };
      let best = null, bd = 1e9;
      for (const tr of this.trees) if (this.canChop(tr)) { const dd = Math.hypot(tr.x - p.x, tr.y - p.y) - E.WOODS[tr.wood].val * 12; if (dd < bd) { bd = dd; best = tr; } }
      if (best && p.carry < cap) return Math.hypot(best.x - p.x, best.y - p.y) < 70 ? null : { x: best.x, y: best.y, h: 40, label: 'CHOP' };
      return p.carry > 0 ? { x: DROP.x, y: DROP.y, label: 'DELIVER' } : null;
    },
    drawGuide(ctx, t) {
      if (this.preview || (this.camFx && this.camFx.kind === 'intro')) return;
      const g = this.guideTarget();
      if (!g) return;
      const p = this.player, gq = this.scr(g.x, g.y, g.h || 0), pq = this.scr(p.x, p.y, 0), sx = gq.x, sy = gq.y, px = pq.x, py = pq.y;
      const on = sx > 30 && sx < W - 30 && sy > 150 - this.ET && sy < STICK.y - STICK.hit;
      ctx.save();
      if (on) {
        const bob = Math.sin(t * 6) * 6, lift = g.label === 'COLLECT' ? 50 : g.label === 'DELIVER' ? 14 : g.label === 'GOLDEN TREE!' ? 40 : 0;
        ctx.translate(sx, sy - 54 - lift + bob);
        ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(-16, -6); ctx.lineTo(-6, -6); ctx.lineTo(-6, -20); ctx.lineTo(6, -20); ctx.lineTo(6, -6); ctx.lineTo(16, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
        if (this.claim(sx, sy - 88 - lift, g.label.length * 10, 18)) D.text(ctx, g.label, 0, -34, 15, '#fff');
      } else {
        const a = Math.atan2(sy - py, sx - px), r = 78;
        ctx.translate(px + Math.cos(a) * r, py + Math.sin(a) * r - 40);
        ctx.rotate(a);
        ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#78350f'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-8, -14); ctx.lineTo(-2, 0); ctx.lineTo(-8, 14); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    },

    drawStick(ctx) {
      const st = this.stick, kd = this.kd || (this.kd = { x: 0, y: 0 });
      const keyed = this.keyMag();
      const tx = keyed ? this.inputVec()[0] * STICK.r : (st.kx || 0), ty = keyed ? this.inputVec()[1] * STICK.r : (st.ky || 0);
      const k = st.touch || keyed ? 0.55 : 0.28;
      kd.x += (tx - kd.x) * k; kd.y += (ty - kd.y) * k;
      const X = STICK.x, Y = STICK.y, R = STICK.r;
      ctx.save();
      ctx.beginPath(); ctx.arc(X, Y + 6, R + 2, 0, 7); ctx.fillStyle = 'rgba(10,8,40,0.22)'; ctx.fill();
      let g = ctx.createRadialGradient(X - R * 0.3, Y - R * 0.4, R * 0.1, X, Y, R);
      g.addColorStop(0, st.touch ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.30)'); g.addColorStop(1, 'rgba(120,130,255,0.16)');
      ctx.beginPath(); ctx.arc(X, Y, R, 0, 7); ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath(); ctx.arc(X, Y, R * 0.55, 0, 7); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; ctx.beginPath(); ctx.arc(X + Math.cos(a) * (R - 11), Y + Math.sin(a) * (R - 11), 3, 0, 7); ctx.fill(); }
      const kx = X + kd.x, ky = Y + kd.y;
      ctx.beginPath(); ctx.ellipse(kx, ky + 9, STICK.knob * 0.95, STICK.knob * 0.55, 0, 0, 7); ctx.fillStyle = 'rgba(10,8,40,0.25)'; ctx.fill();
      g = ctx.createRadialGradient(kx - 9, ky - 12, 3, kx, ky, STICK.knob);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, st.touch ? '#9db0ff' : '#c9d3ff');
      ctx.beginPath(); ctx.arc(kx, ky, STICK.knob, 0, 7); ctx.fillStyle = g; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.stroke();
      ctx.restore();
      if (!this.d.seen) D.text(ctx, 'DRAG THE STICK TO WALK', W / 2, Y - R - 26, 20, '#fff', 'center', 'rgba(20,10,60,0.7)', 800);
    },
    keyMag() { return keys.l || keys.r || keys.u || keys.d; },
    inputMag() { const [a, b] = this.inputVec(); return Math.hypot(a, b); },

    drawHud(ctx, t, s) {
      const d = this.d;
      const EL = this.EL, ER = this.ER, ET = this.ET;
      ctx.save(); ctx.translate(-EL, -ET);
      const bg = ctx.createLinearGradient(0, 0, 0, 92); bg.addColorStop(0, 'rgba(10,6,40,0.6)'); bg.addColorStop(1, 'rgba(10,6,40,0)');
      ctx.fillStyle = bg; ctx.fillRect(0, -80, W + EL + ER, 172);
      Hud.iconBtn(ctx, this.homeBtn, 'home');
      const pulse = 1 + Math.max(0, this.hudPulse) * 0.08;
      ctx.save(); ctx.translate(170, 36); ctx.scale(pulse, pulse);
      this.pill(ctx, 0, 0, 184, 44, 'rgba(96,230,150,0.97)', 'rgba(16,128,86,0.95)');
      D.text(ctx, '$', -70, 1, 28, '#4ade80', 'center', null);
      D.text(ctx, E.fmt(this.shown), 82, 2, 30, '#fff', 'right');
      ctx.restore();
      D.text(ctx, '+$' + E.money(E.income(s, true)) + '/s', 170, 68, 15, '#bbf7d0', 'center', null, 800);
      ctx.restore();
      ctx.save(); ctx.translate(ER, -ET);
      Hud.coins(ctx, W - 16, 32);
      const sh = d.shares || 0;
      D.text(ctx, tierName(s.tier) + (sh ? '  ★' + sh : ''), W - 16, 66, 14, '#fde68a', 'right', null, 800);
      ctx.restore();
      ctx.save(); ctx.translate(0, -ET);
      const gl = this.goal;
      D.rr(ctx, 12, 91, W - 24, 46, 16); ctx.fillStyle = 'rgba(10,8,40,0.25)'; ctx.fill();
      D.rr(ctx, 12, 88, W - 24, 46, 16); ctx.fillStyle = this.festival ? 'rgba(130,24,52,0.8)' : 'rgba(28,20,86,0.72)'; ctx.fill();
      if (this.festival) { D.rr(ctx, 12, 88, W - 24, 46, 16); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(120,230,160,0.85)'; ctx.stroke(); D.text(ctx, '\u2744', W - 40, 80, 16, '#dff4ff', 'center', null, 900); D.text(ctx, '\u2744', 40, 80, 14, '#dff4ff', 'center', null, 900); }
      if (gl) {
        const tl = gl.tile ? this.tiles().filter(q => q.k === gl.tile)[0] : null;
        const cost = tl ? tl.cost - (d.paid[tl.k] || 0) : gl.cost;
        const ready = cost > 0 && d.cash >= cost * 0.999;
        const prog = cost > 0 ? Math.min(1, d.cash / Math.max(1, cost)) : gl.progress;
        D.rr(ctx, 12, 88, W - 24, 46, 16); ctx.lineWidth = 2.5;
        ctx.strokeStyle = ready ? 'rgba(253,224,71,' + (0.6 + Math.sin(t * 8) * 0.4) + ')' : 'rgba(255,255,255,0.25)'; ctx.stroke();
        D.text(ctx, 'NEXT GOAL', 26, 101, 12, '#a5b4fc', 'left', null);
        D.text(ctx, gl.label, 26, 117, 17, '#fff', 'left', null);
        if (cost > 0) D.text(ctx, ready ? (tl ? 'WALK ONTO THE TILE!' : 'READY!') : '$' + E.fmt(cost), W - 26, 104, ready ? 14 : 17, ready ? '#fde047' : '#fca5a5', 'right', null);
        D.text(ctx, '+' + gl.coins + ' coins', W - 26, 121, 13, '#fde68a', 'right', null, 800);
        D.rr(ctx, 24, 127, W - 48, 5, 2.5); ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fill();
        if (prog > 0) { D.rr(ctx, 24, 127, Math.max(6, (W - 48) * prog), 5, 2.5); ctx.fillStyle = ready ? '#facc15' : '#4ade80'; ctx.fill(); }
      } else D.text(ctx, 'All goals done! Keep growing the empire.', W / 2, 111, 18, '#fde68a');
      ctx.restore();
      for (const c of this.sFly) {
        if (c.t < 0) continue;
        const k = U.easeInOut(Math.min(1, c.t / c.dur));
        D.coin(ctx, c.x0 + (c.x1 - c.x0) * k, c.y0 + (c.y1 - c.y0) * k, 10 - k * 3);
      }
    },
  };
})();

// ---------- upgrade booth panel (opens when you walk onto the UPGRADES square) ----------
const TimberBooth = {
  KINDS: ['axe', 'carry', 'speed', 'cust', 'price'],
  enter() {
    this.t = 0; this.noKind = null; this.noT = 0;
    this.rows = this.KINDS.map((k, i) => ({ kind: k, x: 30, y: 190 + i * 112, w: W - 60, h: 100 }));
    this.close = { x: W / 2 - 110, y: 780, w: 220, h: 70, label: 'BACK TO WORK', size: 24 };
  },
  update(dt) { this.t += dt; if (this.noT > 0) this.noT -= dt; },
  effect(kind) {
    const E = TimberEcon, s = TimberScene.s, n = E.apply(s, kind);
    const f1 = v => String(Math.round(v * 100) / 100);
    switch (kind) {
      case 'axe': { const w = Object.keys(E.WOODS).filter(id => E.WOODS[id].axe === n.axe)[0]; return `Chop x${f1(E.axeMult(s))} > x${f1(E.axeMult(n))}` + (w ? ' | cuts ' + E.WOODS[w].name : ''); }
      case 'carry': return `Carry ${E.baseCarry(s)} > ${E.baseCarry(n)} logs`;
      case 'speed': return `Move speed ${Math.round(E.walkSpeed(s))} > ${Math.round(E.walkSpeed(n))}`;
      case 'cust': return `${(E.custRate(s) * 60).toFixed(0)} > ${(E.custRate(n) * 60).toFixed(0)} customers/min`;
      case 'price': return `Prices x${f1(E.priceMult(s))} > x${f1(E.priceMult(n))}`;
    }
    return '';
  },
  draw(ctx) {
    const E = TimberEcon, d = TimberScene.d, s = TimberScene.s;
    Game.fillAll(ctx, 'rgba(8,4,24,0.9)');
    D.text(ctx, 'UPGRADE BOOTH', W / 2, 70, 38, '#c4b5fd');
    D.rr(ctx, W / 2 - 100, 104, 200, 44, 22); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fill();
    D.text(ctx, '$ ' + E.fmt(d.cash), W / 2, 127, 28, '#4ade80');
    for (const b of this.rows) {
      const maxed = E.maxed(s, b.kind), c = maxed ? Infinity : E.upgradeCost(s, b.kind), aff = d.cash >= c, press = b.pressed ? 4 : 0;
      const shake = this.noT > 0 && this.noKind === b.kind ? Math.sin(this.noT * 80) * 4 : 0;
      if (aff) { ctx.save(); ctx.globalAlpha = 0.45 + Math.sin(this.t * 6) * 0.3; D.rr(ctx, b.x - 5, b.y - 5, b.w + 10, b.h + 10, 22); ctx.strokeStyle = '#fde047'; ctx.lineWidth = 5; ctx.stroke(); ctx.restore(); }
      D.rr(ctx, b.x + shake, b.y + 5, b.w, b.h, 18); ctx.fillStyle = aff ? '#15803d' : '#3a2412'; ctx.fill();
      D.rr(ctx, b.x + shake, b.y + press, b.w, b.h, 18); ctx.fillStyle = aff ? '#22c55e' : '#6b4423'; ctx.fill();
      D.rr(ctx, b.x + 6 + shake, b.y + press + 5, b.w - 12, b.h * 0.28, 12); ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fill();
      D.text(ctx, E.NAMES[b.kind].toUpperCase(), b.x + 18, b.y + press + 26, 22, '#fff', 'left', null);
      D.text(ctx, maxed ? 'MAX' : 'Lv ' + (E.level(s, b.kind) + 1), b.x + b.w - 18, b.y + press + 26, 16, '#fde68a', 'right', null);
      D.text(ctx, maxed ? 'Fully upgraded' : this.effect(b.kind), b.x + 18, b.y + press + 54, 16, '#e2e8f0', 'left', null, 800);
      if (!maxed) {
        D.coin(ctx, b.x + 30, b.y + press + 80, 10);
        D.text(ctx, '$' + E.fmt(c), b.x + 48, b.y + press + 81, 20, aff ? '#fff' : '#fca5a5', 'left', null);
        if (aff) D.text(ctx, 'TAP TO BUY', b.x + b.w - 18, b.y + press + 80, 18, '#fef9c3', 'right', null);
      }
    }
    D.button(ctx, this.close, this.t);
  },
  down(x, y) {
    if (D.hit(this.close, x, y)) { this.close.pressed = true; return; }
    for (const b of this.rows) if (D.hit(b, x, y)) b.pressed = true;
  },
  up(x, y) {
    if (this.close.pressed && D.hit(this.close, x, y)) { Sfx.click(); Game.overlay = null; }
    this.close.pressed = false;
    for (const b of this.rows) {
      if (b.pressed && D.hit(b, x, y)) { if (!TimberScene.boothBuy(b.kind)) { this.noKind = b.kind; this.noT = 0.3; } }
      b.pressed = false;
    }
  },
  key(k) { if (k === 'Escape' || k === 'Enter') Game.overlay = null; },
};

// ---------- Sell the Company (prestige) confirm screen, with the choice of the next island ----------
const TimberPrestige = {
  enter() {
    this.t = 0;
    this.info = TimberScene.prestigeInfo();
    this.sel = TimberScene.s.island || 'home';
    if (!TimberExtra.islandUnlocked(this.sel, this.info.total)) this.sel = 'home';
    this.sell = { x: W / 2 - 150, y: 738, w: 300, h: 80, label: 'SELL!', size: 36, pulse: true, color: '#f59e0b', dark: '#b45309' };
    this.close = { x: W / 2 - 110, y: 828, w: 220, h: 56, label: 'NOT YET', size: 22, color: '#6366f1', dark: '#4338ca' };
  },
  update(dt) { this.t += dt; },
  draw(ctx) {
    const E = TimberEcon, i = this.info, TXo = TimberExtra;
    Game.fillAll(ctx, 'rgba(8,4,24,0.92)');
    D.rr(ctx, 30, 70, W - 60, 830, 30); ctx.fillStyle = '#2d1b69'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#fbbf24'; ctx.stroke();
    D.text(ctx, 'SELL THE COMPANY', W / 2, 122, 36, '#ffd23f');
    D.text(ctx, 'Start over with a head start', W / 2, 160, 18, '#c4b5fd', 'center', null, 800);
    D.rr(ctx, 60, 184, W - 120, 118, 24); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
    D.text(ctx, 'YOU GET', W / 2, 206, 15, '#a5b4fc', 'center', null, 800);
    D.text(ctx, '\u2605 ' + i.gain + ' Timber Shares', W / 2, 248, 38, '#fde047');
    D.text(ctx, 'Total ' + i.total + ' shares = +' + i.pct + '% income forever', W / 2, 284, 17, '#fff', 'center', null, 800);
    const rows = [['Income', '+' + i.pct + '%'], ['Starting cash', '$' + E.fmt(i.perks.startCash)], ['Starting axe level', '+' + i.perks.startAxe], ['Free lumberjacks', '' + i.perks.startWorkers]];
    rows.forEach((r2, k) => {
      const y = 330 + k * 44;
      D.rr(ctx, 70, y - 19, W - 140, 38, 12); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill();
      D.text(ctx, r2[0], 88, y, 18, '#fff', 'left', null, 800);
      D.text(ctx, r2[1], W - 88, y, 20, '#7cf0a0', 'right', null, 900);
    });
    D.text(ctx, 'CHOOSE YOUR NEXT ISLAND', W / 2, 530, 18, '#c4b5fd', 'center', null, 900);
    this.islandBtns = TXo.ISLAND_ORDER.map((id, k) => ({ id, x: 44 + k * 112, y: 552, w: 104, h: 118 }));
    for (const b of this.islandBtns) {
      const isl = TXo.ISLANDS[b.id], open = TXo.islandUnlocked(b.id, i.total), on = this.sel === b.id;
      D.rr(ctx, b.x, b.y + 4, b.w, b.h, 16); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
      D.rr(ctx, b.x, b.y, b.w, b.h, 16); ctx.fillStyle = open ? (isl.palette ? isl.palette.ground : '#6fd656') : '#3a3358'; ctx.fill();
      if (on) { ctx.lineWidth = 4; ctx.strokeStyle = '#fde047'; ctx.stroke(); }
      if (open) { ctx.fillStyle = isl.palette ? isl.palette.grass : '#3fae4a'; ctx.beginPath(); ctx.arc(b.x + 30, b.y + 36, 14, 0, 7); ctx.arc(b.x + 62, b.y + 40, 12, 0, 7); ctx.fill(); ctx.fillStyle = isl.palette ? isl.palette.accent : '#e0a867'; ctx.fillRect(b.x + 44, b.y + 28, 6, 20); }
      D.text(ctx, isl.name.split(' ')[0], b.x + b.w / 2, b.y + 78, 13, open ? '#1f1530' : '#8b84b0', 'center', null, 900);
      D.text(ctx, open ? (isl.product ? isl.product.name : 'Oak, birch...') : '\uD83D\uDD12 ' + isl.minShares + ' shares', b.x + b.w / 2, b.y + 98, 10, open ? '#3a2a50' : '#8b84b0', 'center', null, 800);
    }
    D.text(ctx, 'Resets: shop, trees, machines, cash. Kept: shares, coins, research, outfits.', W / 2, 706, 13, '#94a3b8', 'center', null, 800);
    D.button(ctx, this.sell, this.t);
    D.button(ctx, this.close, this.t);
  },
  down(x, y) { if (D.hit(this.sell, x, y)) this.sell.pressed = true; if (D.hit(this.close, x, y)) this.close.pressed = true; },
  up(x, y) {
    if (this.sell.pressed && D.hit(this.sell, x, y)) { Sfx.click(); Game.overlay = null; TimberScene.sellCompany(this.sel); }
    else if (this.close.pressed && D.hit(this.close, x, y)) { Sfx.click(); Game.overlay = null; }
    else for (const b of this.islandBtns || []) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h && TimberExtra.islandUnlocked(b.id, this.info.total)) { this.sel = b.id; Sfx.click(); }
    this.sell.pressed = this.close.pressed = false;
  },
  key(k) { if (k === 'Escape') Game.overlay = null; },
};

// ---------- welcome back popup ----------
const TimberWelcome = {
  enter(o) {
    this.o = o;
    this.t = 0;
    this.shown = 0;
    this.ok = { x: W / 2 - 130, y: 640, w: 260, h: 84, label: 'COLLECT', size: 34, pulse: true };
    this.fx = [];
    Sfx.win();
  },
  update(dt) {
    this.t += dt;
    this.shown = this.o.earned * U.ease(Math.min(1, this.t / 1.2));
    D.updFx(this.fx, dt);
    if (Math.random() < dt * 14 && this.t < 1.4) this.fx.push({ x: W / 2 + (Math.random() - 0.5) * 200, y: 470, vx: (Math.random() - 0.5) * 120, vy: -200, life: 0.9, t: 0, color: '#ffd23f', size: 5 });
  },
  fmtAway(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
    return h ? `${h}h ${m}m` : `${m} min`;
  },
  draw(ctx) {
    const o = this.o;
    Game.fillAll(ctx, 'rgba(8,4,24,0.88)');
    D.rr(ctx, 40, 230, W - 80, 540, 28); ctx.fillStyle = '#2d1b69'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#4ade80'; ctx.stroke();
    D.text(ctx, 'WELCOME BACK!', W / 2, 290, 40, '#ffd23f');
    D.text(ctx, 'You were away for ' + this.fmtAway(Math.min(o.away, o.cap)) + (o.capped ? ' (max)' : ''), W / 2, 340, 22, '#c4b5fd', 'center', null, 800);
    D.text(ctx, 'Your lumberjacks kept chopping and earned', W / 2, 400, 20, '#fff', 'center', null, 800);
    D.text(ctx, '$' + TimberEcon.fmt(this.shown), W / 2, 470, 64, '#4ade80');
    D.text(ctx, 'Offline earnings stop after ' + Math.round(o.cap / 3600) + ' hours.', W / 2, 540, 17, '#a5b4fc', 'center', null, 800);
    D.text(ctx, 'Build a bigger shop to raise the limit.', W / 2, 568, 17, '#a5b4fc', 'center', null, 800);
    D.drawFx(ctx, this.fx);
    D.button(ctx, this.ok, this.t);
  },
  down(x, y) { if (D.hit(this.ok, x, y)) this.ok.pressed = true; },
  up(x, y) {
    if (this.ok.pressed && D.hit(this.ok, x, y)) { Sfx.click(); Sfx.coin(); Game.overlay = null; }
    this.ok.pressed = false;
  },
  key(k) { if (k === 'Enter' || k === ' ' || k === 'Escape') Game.overlay = null; },
};
const TM = TimberMeta;

// ---------- shared bits for the round 2 screens ----------
const TimberUI = {
  panel(ctx, x, y, w, h, title) {
    D.rr(ctx, x, y + 6, w, h, 28); ctx.fillStyle = 'rgba(10,8,40,0.4)'; ctx.fill();
    D.rr(ctx, x, y, w, h, 28); ctx.fillStyle = '#2d1b69'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#fbbf24'; ctx.stroke();
    if (title) D.text(ctx, title, x + w / 2, y + 44, 34, '#ffd23f');
  },
  bar(ctx, x, y, w, h, k, col) {
    D.rr(ctx, x, y, w, h, h / 2); ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();
    if (k > 0) { D.rr(ctx, x, y, Math.max(h, w * k), h, h / 2); ctx.fillStyle = col || '#4ade80'; ctx.fill(); }
  },
};

// ---------- daily gift popup (first visit each day) ----------
const TimberDaily = {
  enter() {
    this.t = 0;
    this.g = TimberScene.giftPending;
    this.btn = { x: W / 2 - 130, y: 740, w: 260, h: 84, label: 'CLAIM!', size: 36, pulse: true, color: '#22c55e', dark: '#15803d' };
    this.later = { x: W / 2 - 80, y: 838, w: 160, h: 52, label: 'LATER', size: 20, color: '#6366f1', dark: '#4338ca' };
    this.got = null;
  },
  update(dt) { this.t += dt; },
  draw(ctx) {
    const E = TimberEcon, g = this.g;
    Game.fillAll(ctx, 'rgba(8,4,24,0.9)');
    TimberUI.panel(ctx, 24, 150, W - 48, 760, 'DAILY GIFT');
    D.text(ctx, this.got ? 'Enjoy your reward!' : 'Come back every day for bigger gifts', W / 2, 214, 18, '#c4b5fd', 'center', null, 800);
    const inc = Math.max(10, E.income(TimberScene.s, true));
    for (let i = 0; i < 7; i++) {
      const rw = TM.giftReward(i + 1, inc), cur = g && g.streak === i + 1, done = g ? i + 1 < g.streak : true;
      const col = i % 4, row = Math.floor(i / 4), w = 108, h = 150, x = 42 + col * 118 + (row ? 59 : 0), y = 250 + row * 164;
      if (i === 6) { }
      D.rr(ctx, x, y + 4, w, h, 18); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
      D.rr(ctx, x, y, w, h, 18); ctx.fillStyle = cur ? '#f59e0b' : done ? '#15803d' : '#4c3a99'; ctx.fill();
      if (cur) { ctx.save(); ctx.globalAlpha = 0.5 + Math.sin(this.t * 6) * 0.3; D.rr(ctx, x - 4, y - 4, w + 8, h + 8, 22); ctx.strokeStyle = '#fde047'; ctx.lineWidth = 5; ctx.stroke(); ctx.restore(); }
      D.text(ctx, 'DAY ' + (i + 1), x + w / 2, y + 20, 16, '#fff', 'center', null, 900);
      const lines = [];
      if (rw.cash) lines.push('$' + E.fmt(rw.cash)); if (rw.coins) lines.push(rw.coins + ' coins'); if (rw.boost) lines.push(rw.boost + 'x boost'); if (rw.cosmetic) lines.push('Gold Crown');
      lines.forEach((ln, k) => D.text(ctx, ln, x + w / 2, y + 58 + k * 24, 16, '#fef9c3', 'center', null, 800));
      if (done && !cur) D.text(ctx, '\u2713', x + w / 2, y + h - 22, 28, '#bbf7d0', 'center', null, 900);
    }
    if (g) { const rw = TM.giftReward(g.streak, inc); D.text(ctx, "Today: " + rw.label, W / 2, 590, 24, '#fde047', 'center', 'rgba(60,30,0,0.8)'); }
    D.text(ctx, 'Miss a day and the streak starts over.', W / 2, 640, 15, '#a5b4fc', 'center', null, 800);
    if (!this.got) { D.button(ctx, this.btn, this.t); D.button(ctx, this.later, this.t); }
    else D.button(ctx, Object.assign(this.btn, { label: 'NICE!' }), this.t);
  },
  down(x, y) { if (D.hit(this.btn, x, y)) this.btn.pressed = true; if (!this.got && D.hit(this.later, x, y)) this.later.pressed = true; },
  up(x, y) {
    if (this.btn.pressed && D.hit(this.btn, x, y)) {
      Sfx.click();
      if (!this.got) { this.got = TimberScene.claimGift(); Sfx.win(); } else Game.overlay = null;
    } else if (this.later.pressed && D.hit(this.later, x, y)) { Sfx.click(); Game.overlay = null; }
    this.btn.pressed = this.later.pressed = false;
  },
  key(k) { if (k === 'Escape') Game.overlay = null; },
};

// ---------- daily quests panel ----------
const TimberQuests = {
  enter() {
    this.t = 0;
    this.close = { x: W / 2 - 100, y: 790, w: 200, h: 62, label: 'CLOSE', size: 24, color: '#6366f1', dark: '#4338ca' };
    this.side = { x: 50, y: 700, w: W - 100, h: 70, label: 'SIDE GAME REWARDS', size: 22, color: '#14b8a6', dark: '#0f766e' };
    this.gift = { x: 50, y: 620, w: W - 100, h: 70, label: 'DAILY GIFT READY!', size: 22, color: '#f59e0b', dark: '#b45309' };
    this.claims = [];
  },
  update(dt) { this.t += dt; },
  draw(ctx) {
    const E = TimberEcon, T = TimberScene, m = T.m;
    Game.fillAll(ctx, 'rgba(8,4,24,0.9)');
    TimberUI.panel(ctx, 24, 90, W - 48, 800, 'DAILY QUESTS');
    D.text(ctx, 'New quests every day', W / 2, 160, 15, '#c4b5fd', 'center', null, 800);
    this.claims = [];
    T.quests.forEach((q, i) => {
      const y = 184 + i * 142, done = TM.questDone(q, m.qp), claimed = !!m.qclaim[i];
      D.rr(ctx, 44, y, W - 88, 128, 20); ctx.fillStyle = claimed ? '#14532d' : '#3b2a85'; ctx.fill();
      D.text(ctx, q.label, 62, y + 26, 21, '#fff', 'left', null, 900);
      const have = Math.min(q.target, Math.floor(m.qp[q.type] || 0));
      TimberUI.bar(ctx, 62, y + 46, W - 124, 16, TM.questFrac(q, m.qp), done ? '#facc15' : '#4ade80');
      D.text(ctx, TimberEcon.fmt(have) + ' / ' + TimberEcon.fmt(q.target), W / 2, y + 54, 12, '#fff', 'center', null, 900);
      const rw = [];
      rw.push('$' + E.fmt(q.reward.cash)); rw.push(q.reward.coins + ' coins'); if (q.reward.boost) rw.push('+1 boost');
      D.text(ctx, rw.join('   '), 62, y + 88, 16, '#fde68a', 'left', null, 800);
      const b = { x: W - 200, y: y + 72, w: 138, h: 44, label: claimed ? 'CLAIMED' : 'CLAIM', size: 20, color: done && !claimed ? '#22c55e' : '#64748b', dark: done && !claimed ? '#15803d' : '#475569', disabled: !done || claimed, pulse: done && !claimed };
      D.button(ctx, b, this.t); this.claims.push(Object.assign(b, { idx: i }));
    });
    const hasGift = !!T.giftPending;
    if (hasGift) D.button(ctx, this.gift, this.t);
    D.button(ctx, Object.assign(this.side, { y: hasGift ? 700 : 640 }), this.t);
    D.button(ctx, this.close, this.t);
  },
  down(x, y) {
    // claim buttons are rebuilt every frame, so remember the pressed one by index, not by object
    this.pk = null;
    for (const b of this.claims) if (D.hit(b, x, y) && !b.disabled) this.pk = b.idx;
    for (const b of [this.close, this.side, this.gift]) if (D.hit(b, x, y)) b.pressed = true;
  },
  up(x, y) {
    for (const b of this.claims) if (this.pk === b.idx && D.hit(b, x, y)) { if (TimberScene.claimQuest(b.idx)) Sfx.win(); }
    this.pk = null;
    if (this.close.pressed && D.hit(this.close, x, y)) { Sfx.click(); Game.overlay = null; }
    else if (this.side.pressed && D.hit(this.side, x, y)) { Sfx.click(); Game.show(TimberSideRewards); }
    else if (this.gift.pressed && D.hit(this.gift, x, y) && TimberScene.giftPending) { Sfx.click(); Game.show(TimberDaily); }
    this.close.pressed = this.side.pressed = this.gift.pressed = false;
  },
  key(k) { if (k === 'Escape') Game.overlay = null; },
};

// ---------- side game rewards list ----------
const TimberSideRewards = {
  enter() { this.t = 0; this.close = { x: W / 2 - 100, y: 836, w: 200, h: 56, label: 'BACK', size: 22, color: '#6366f1', dark: '#4338ca' }; },
  update(dt) { this.t += dt; },
  draw(ctx) {
    Game.fillAll(ctx, 'rgba(8,4,24,0.92)');
    TimberUI.panel(ctx, 20, 60, W - 40, 850, 'SIDE GAME REWARDS');
    D.text(ctx, 'Beat a side game to unlock its Timber reward', W / 2, 128, 14, '#c4b5fd', 'center', null, 800);
    const names = {}; for (const mo of MODES) names[mo.id] = mo.name;
    TM.SIDE_REWARDS.forEach((rw, i) => {
      const y = 146 + i * 62, got = TM.sideUnlocked(rw, Save.data.best);
      D.rr(ctx, 34, y, W - 68, 54, 14); ctx.fillStyle = got ? '#14532d' : '#3b2a85'; ctx.fill();
      D.text(ctx, got ? '\u2713' : '\uD83D\uDD12', 56, y + 27, got ? 24 : 18, got ? '#bbf7d0' : '#a5b4fc', 'center', null, 900);
      D.text(ctx, rw.name, 80, y + 18, 17, got ? '#fde047' : '#e0e7ff', 'left', null, 900);
      D.text(ctx, got ? rw.desc : 'Beat ' + (names[rw.mode] || rw.mode) + ' level 1  (' + rw.desc + ')', 80, y + 40, 12, got ? '#bbf7d0' : '#a5b4fc', 'left', null, 800);
    });
    D.button(ctx, this.close, this.t);
  },
  down(x, y) { if (D.hit(this.close, x, y)) this.close.pressed = true; },
  up(x, y) { if (this.close.pressed && D.hit(this.close, x, y)) { Sfx.click(); Game.overlay = TimberQuests; TimberQuests.enter(); } this.close.pressed = false; },
  key(k) { if (k === 'Escape') { Game.overlay = TimberQuests; TimberQuests.enter(); } },
};

// ---------- wardrobe: hats, shirts, axes, pets (a live 3D preview shows through the top) ----------
const TimberWardrobe = {
  TABS: ['hat', 'shirt', 'axe', 'pet'],
  enter() {
    this.t = 0; this.tab = 'hat'; this.msg = ''; this.msgT = 0;
    this.close = { x: W / 2 - 90, y: 872, w: 180, h: 56, label: 'DONE', size: 22, color: '#22c55e', dark: '#15803d' };
    this.cards = [];
    const T = TimberScene;
    this.prevFx = T.camFx;
    T.camFx = { kind: 'focus', t: 0, dur: 1e6, x: T.player.x, y: T.player.y + 55, dist: 27, hold: true };
    T.camFx.t = 0.5e6;
    T.player.face = 1; T.preview = true;
  },
  exit() { const T = TimberScene; T.preview = false; if (T.camFx && T.camFx.hold) T.camFx = null; },
  update(dt) { this.t += dt; if (this.msgT > 0) this.msgT -= dt; },
  items() { return this.tab === 'pet' ? TM.PETS : TM.CATS[this.tab].filter(it => !it.festival || TimberScene.festival); },
  draw(ctx) {
    const T = TimberScene, m = T.m;
    // dim only the bottom: the lumberjack shows through the top
    const g = ctx.createLinearGradient(0, 0, 0, 380); g.addColorStop(0, 'rgba(8,4,24,0.8)'); g.addColorStop(0.35, 'rgba(8,4,24,0.25)'); g.addColorStop(1, 'rgba(8,4,24,0)');
    ctx.fillStyle = g; ctx.fillRect(-Game.ext.l, -Game.ext.t, W + Game.ext.l + Game.ext.r, 380 + Game.ext.t);
    D.text(ctx, 'WARDROBE', W / 2, 46, 34, '#ffd23f');
    Hud.coins(ctx, W - 16, 100);
    // tabs
    this.tabBtns = this.TABS.map((k, i) => ({ k, x: 14 + i * 129, y: 400, w: 121, h: 48 }));
    for (const b of this.tabBtns) {
      D.rr(ctx, b.x, b.y, b.w, b.h, 14); ctx.fillStyle = this.tab === b.k ? '#f59e0b' : '#3b2a85'; ctx.fill();
      D.text(ctx, { hat: 'HATS', shirt: 'SHIRTS', axe: 'AXES', pet: 'PETS' }[b.k], b.x + b.w / 2, b.y + 25, 19, '#fff', 'center', null, 900);
    }
    ctx.fillStyle = '#241552'; ctx.fillRect(-Game.ext.l, 456, W + Game.ext.l + Game.ext.r, H - 456 + Game.ext.b);
    this.cards = [];
    const list = this.items();
    list.forEach((it, i) => {
      const col = i % 3, row = Math.floor(i / 3), x = 16 + col * 170, y = 470 + row * 126, w = 160, h = 116;
      const isPet = this.tab === 'pet';
      const owned = isPet ? !!m.pets[it.id] : TM.ownsItem(m, this.tab, it.id);
      const equipped = isPet ? m.pet === it.id : m.outfit[this.tab] === it.id;
      D.rr(ctx, x, y + 4, w, h, 16); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
      D.rr(ctx, x, y, w, h, 16); ctx.fillStyle = equipped ? '#15803d' : owned ? '#4c3a99' : '#2f2468'; ctx.fill();
      if (equipped) { ctx.lineWidth = 3; ctx.strokeStyle = '#fde047'; ctx.stroke(); }
      ctx.beginPath(); ctx.arc(x + 30, y + 34, 18, 0, 7); ctx.fillStyle = it.color || (isPet ? { beaver: '#a0693a', dog: '#d9a566', owl: '#8d8f99' }[it.id] : '#fff'); ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      D.text(ctx, it.name, x + 56, y + 24, 14, '#fff', 'left', null, 900);
      if (isPet) D.text(ctx, it.perk, x + 56, y + 44, 10, '#d6ffe0', 'left', null, 800);
      let status = '', col2 = '#fde68a';
      if (equipped) { status = isPet ? 'FOLLOWING' : 'WEARING'; col2 = '#bbf7d0'; }
      else if (owned) { status = 'TAP TO ' + (isPet ? 'CALL' : 'WEAR'); col2 = '#e0e7ff'; }
      else if (it.special) { status = it.special; col2 = '#a5b4fc'; }
      else status = it.price + ' coins';
      D.text(ctx, status, x + w / 2, y + 88, 15, col2, 'center', null, 900);
      if (isPet && !owned) D.text(ctx, it.need, x + w / 2, y + 106, 9, '#a5b4fc', 'center', null, 800);
      this.cards.push({ x, y, w, h, it, owned, equipped });
    });
    if (this.msgT > 0) { D.rr(ctx, 40, 424 - 70, W - 80, 36, 18); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fill(); D.text(ctx, this.msg, W / 2, 372, 17, '#fde68a', 'center', null, 800); }
    D.button(ctx, this.close, this.t);
  },
  down(x, y) {
    if (D.hit(this.close, x, y)) { this.close.pressed = true; return; }
    this.downAt = { x, y };
  },
  up(x, y) {
    const T = TimberScene, m = T.m;
    if (this.close.pressed && D.hit(this.close, x, y)) { Sfx.click(); this.exit(); Game.overlay = null; this.close.pressed = false; return; }
    this.close.pressed = false;
    for (const b of this.tabBtns || []) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) { this.tab = b.k; Sfx.click(); return; }
    for (const c of this.cards) {
      if (x < c.x || x > c.x + c.w || y < c.y || y > c.y + c.h) continue;
      const isPet = this.tab === 'pet';
      if (c.owned) {
        if (isPet) m.pet = m.pet === c.it.id ? null : c.it.id; else m.outfit[this.tab] = c.it.id;
        Sfx.power(); Save.save();
      } else if (c.it.special) { this.msg = c.it.special; this.msgT = 2; Snd0(); }
      else if (isPet) {
        if (Save.data.coins >= c.it.price) { Save.data.coins -= c.it.price; m.pets[c.it.id] = true; m.pet = c.it.id; Save.save(); Sfx.win(); this.msg = c.it.name + ' joins you!'; this.msgT = 2; }
        else { this.msg = 'Not enough coins'; this.msgT = 2; Snd0(); }
      } else {
        const res = TM.buyItem(m, Save.data.coins, this.tab, c.it.id);
        if (res.ok) { Save.data.coins = res.coins; m.outfit[this.tab] = c.it.id; Save.save(); Sfx.win(); this.msg = 'Bought ' + c.it.name; this.msgT = 2; }
        else { this.msg = 'Not enough coins'; this.msgT = 2; Snd0(); }
      }
      return;
    }
  },
  key(k) { if (k === 'Escape') { this.exit(); Game.overlay = null; } },
};
function Snd0() { Sfx.gate(false); }

// Side games talk to Timber through Meta.event: a win pays a boost token and unlocks Timber rewards.
(function () {
  if (typeof Meta === 'undefined' || Meta.__timberHook) return;
  const orig = Meta.event;
  Meta.event = function (type, o) {
    const res = orig.apply(this, arguments);
    if (type === 'win' && o && o.mode) TimberScene.onSideWin(o);
    return res;
  };
  Meta.__timberHook = true;
})();

// ---------- Timber settings: day/night, weather, Winter Festival ----------
const TimberSettings = {
  enter() {
    this.t = 0;
    this.close = { x: W / 2 - 100, y: 560, w: 200, h: 62, label: 'DONE', size: 24, color: '#22c55e', dark: '#15803d' };
    this.rows = [
      { k: 'cycle', y: 250, name: 'Day and night', desc: 'A full day lasts 8 minutes' },
      { k: 'weather', y: 340, name: 'Weather', desc: 'Light rain now and then' },
      { k: 'festival', y: 430, name: 'Winter Festival', desc: 'Snow and lights, Dec 1 - Jan 6' },
    ];
  },
  update(dt) { this.t += dt; },
  draw(ctx) {
    const T = TimberScene, o = T.m.opts, TMe = TimberMeta;
    Game.fillAll(ctx, 'rgba(8,4,24,0.9)');
    TimberUI.panel(ctx, 24, 140, W - 48, 540, 'TIMBER SETTINGS');
    D.text(ctx, 'It is ' + TMe.phaseName(T.tod) + (T.festival ? ' - Winter Festival!' : ''), W / 2, 206, 18, '#c4b5fd', 'center', null, 800);
    for (const r2 of this.rows) {
      const on = o[r2.k];
      D.rr(ctx, 44, r2.y - 36, W - 88, 76, 18); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill();
      D.text(ctx, r2.name, 64, r2.y - 10, 21, '#fff', 'left', null, 900);
      D.text(ctx, r2.desc, 64, r2.y + 18, 14, '#a5b4fc', 'left', null, 800);
      D.rr(ctx, W - 160, r2.y - 18, 96, 40, 20); ctx.fillStyle = on ? '#22c55e' : '#64748b'; ctx.fill();
      ctx.beginPath(); ctx.arc(on ? W - 82 : W - 142, r2.y + 2, 16, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
      D.text(ctx, on ? 'ON' : 'OFF', on ? W - 128 : W - 100, r2.y + 3, 14, '#fff', 'center', null, 900);
      r2.hit = { x: 44, y: r2.y - 36, w: W - 88, h: 76 };
    }
    D.button(ctx, this.close, this.t);
  },
  down(x, y) { if (D.hit(this.close, x, y)) this.close.pressed = true; },
  up(x, y) {
    if (this.close.pressed && D.hit(this.close, x, y)) { Sfx.click(); Game.overlay = null; }
    else for (const r2 of this.rows) if (D.hit(r2.hit, x, y)) { const o = TimberScene.m.opts; o[r2.k] = !o[r2.k]; Sfx.click(); Save.save(); }
    this.close.pressed = false;
  },
  key(k) { if (k === 'Escape') Game.overlay = null; },
};

// ---------- manager portraits (2D cards) ----------
function drawPortrait(ctx, x, y, rr, m, locked) {
  const rar = TimberExtra.RARITY[m.rarity];
  ctx.beginPath(); ctx.arc(x, y, rr + 4, 0, 7); ctx.fillStyle = rar.color; ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.fillStyle = locked ? '#3a3358' : '#dff4ff'; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.clip();
  ctx.fillStyle = locked ? '#554d80' : m.color; ctx.fillRect(x - rr, y + rr * 0.45, rr * 2, rr);            // shoulders
  ctx.fillStyle = locked ? '#7c74a8' : '#ffd7b0'; ctx.beginPath(); ctx.arc(x, y - rr * 0.1, rr * 0.5, 0, 7); ctx.fill(); // face
  ctx.fillStyle = locked ? '#554d80' : m.hair; ctx.beginPath(); ctx.arc(x, y - rr * 0.22, rr * 0.55, Math.PI, 0); ctx.fill(); // hair
  if (!locked) { ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(x - rr * 0.18, y - rr * 0.1, rr * 0.06, 0, 7); ctx.arc(x + rr * 0.18, y - rr * 0.1, rr * 0.06, 0, 7); ctx.fill(); ctx.strokeStyle = '#7a3d12'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y + rr * 0.04, rr * 0.18, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  ctx.restore();
}

// ---------- managers: hire, chests and upgrades ----------
const TimberManagers = {
  enter() {
    this.t = 0; this.last = null; this.lastT = 0;
    this.close = { x: W / 2 - 100, y: 856, w: 200, h: 56, label: 'DONE', size: 22, color: '#22c55e', dark: '#15803d' };
    this.btns = [];
  },
  update(dt) { this.t += dt; if (this.lastT > 0) this.lastT -= dt; },
  draw(ctx) {
    const E = TimberEcon, T = TimberScene, TXo = TimberExtra, st = T.x.mgr;
    Game.fillAll(ctx, 'rgba(8,4,24,0.93)');
    TimberUI.panel(ctx, 14, 30, W - 28, 890, 'MANAGERS');
    Hud.coins(ctx, W - 22, 112);
    D.rr(ctx, 26, 92, 160, 40, 20); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fill(); D.text(ctx, '$ ' + E.fmt(T.d.cash), 106, 113, 22, '#4ade80', 'center', null, 900);
    this.btns = [];
    TXo.MANAGERS.forEach((m, i) => {
      const y = 148 + i * 102, lv = st.owned[m.id] || 0, cards = st.cards[m.id] || 0, need = TXo.cardsNeeded(lv), rar = TXo.RARITY[m.rarity];
      D.rr(ctx, 28, y, W - 56, 94, 18); ctx.fillStyle = lv ? '#3b2a85' : '#2a2150'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = rar.color; ctx.stroke();
      drawPortrait(ctx, 76, y + 47, 32, m, !lv);
      D.text(ctx, m.name, 124, y + 22, 18, lv ? '#fff' : '#a5b4fc', 'left', null, 900);
      D.text(ctx, rar.name.toUpperCase() + '  |  ' + m.area, 124, y + 42, 11, rar.color, 'left', null, 900);
      const bonus = lv ? (m.id === 'cashier' ? 'Collects cash automatically' : '+' + Math.round(TXo.mgrBonus(m.id, lv) * 100) + '% ' + m.desc.toLowerCase()) : m.desc;
      D.text(ctx, bonus, 124, y + 62, 12, '#d6ffe0', 'left', null, 800);
      if (lv) {
        D.text(ctx, 'LV ' + lv, W - 52, y + 20, 15, '#fde047', 'right', null, 900);
        TimberUI.bar(ctx, 124, y + 74, 150, 8, Math.min(1, cards / need), '#38bdf8');
        D.text(ctx, cards + '/' + need + ' cards', 282, y + 78, 11, '#a5b4fc', 'left', null, 800);
        if (lv < TXo.MAX_MGR_LEVEL) { const ok = cards >= need, b = { x: W - 162, y: y + 44, w: 120, h: 40, label: 'UPGRADE', size: 16, color: ok ? '#22c55e' : '#64748b', dark: ok ? '#15803d' : '#475569', disabled: !ok, kind: 'up', id: m.id }; D.button(ctx, b, this.t); this.btns.push(b); }
      } else {
        const c = T.mgrCost(m.id), ok = T.d.cash >= c, b = { x: W - 190, y: y + 40, w: 150, h: 44, label: 'HIRE $' + E.fmt(c), size: 17, color: ok ? '#f59e0b' : '#64748b', dark: ok ? '#b45309' : '#475569', disabled: !ok, kind: 'hire', id: m.id }; D.button(ctx, b, this.t); this.btns.push(b);
      }
    });
    // chests
    D.text(ctx, 'MANAGER CHESTS: 3 cards each, duplicates level managers up', W / 2, 668, 14, '#c4b5fd', 'center', null, 800);
    const cc = TXo.chestCash(T.s.tier), okc = T.d.cash >= cc, okk = Save.data.coins >= TXo.CHEST_COINS;
    const b1 = { x: 30, y: 686, w: 236, h: 64, label: 'CHEST  $' + E.fmt(cc), size: 20, color: okc ? '#22c55e' : '#64748b', dark: okc ? '#15803d' : '#475569', disabled: !okc, kind: 'chest', pay: 'cash' };
    const b2 = { x: 274, y: 686, w: 236, h: 64, label: 'CHEST  ' + TXo.CHEST_COINS + ' coins', size: 20, color: okk ? '#f59e0b' : '#64748b', dark: okk ? '#b45309' : '#475569', disabled: !okk, kind: 'chest', pay: 'coins' };
    D.button(ctx, b1, this.t); D.button(ctx, b2, this.t); this.btns.push(b1, b2);
    if (this.last) {
      D.rr(ctx, 30, 762, W - 60, 76, 16); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
      this.last.forEach((c, k) => { const m = TXo.mgrById(c.id), x = 100 + k * 170; drawPortrait(ctx, x, 800, 22, m, false); D.text(ctx, m.name.split(' ')[0], x + 30, 792, 13, '#fff', 'left', null, 900); D.text(ctx, c.res === 'hired' ? 'HIRED!' : '+1 card', x + 30, 810, 12, c.res === 'hired' ? '#fde047' : '#7cf0a0', 'left', null, 900); });
    }
    D.button(ctx, this.close, this.t);
  },
  // buttons are rebuilt every frame, so remember the pressed one by a key, not by object
  btnKey(b) { return b === this.close ? 'close' : b.kind + ':' + (b.id || b.pay); },
  down(x, y) { this.pk = null; for (const b of this.btns.concat([this.close])) if (D.hit(b, x, y) && !b.disabled) this.pk = this.btnKey(b); },
  up(x, y) {
    const T = TimberScene, pk = this.pk;
    this.pk = null;
    for (const b of this.btns.concat([this.close])) {
      if (pk && this.btnKey(b) === pk && D.hit(b, x, y)) {
        Sfx.click();
        if (b === this.close) { Game.overlay = null; }
        else if (b.kind === 'hire') T.hireManager(b.id);
        else if (b.kind === 'up') T.upgradeManager(b.id);
        else if (b.kind === 'chest') { const res = T.buyChest(b.pay); if (res) { this.last = res; this.lastT = 6; } }
        break;
      }
    }
  },
  key(k) { if (k === 'Escape') Game.overlay = null; },
};

// ---------- research lab ----------
const TimberLab = {
  enter() { this.t = 0; this.close = { x: W / 2 - 100, y: 860, w: 200, h: 54, label: 'DONE', size: 22, color: '#22c55e', dark: '#15803d' }; this.nodes = []; },
  update(dt) { this.t += dt; },
  statText(n) { return n.stat === 'carry' ? '+' + n.amount + ' carry' : '+' + Math.round(n.amount * 100) + '% ' + ({ mach: 'machine speed', cust: 'customers', price: 'prices', chop: 'chop speed', walk: 'move speed' })[n.stat]; },
  draw(ctx) {
    const E = TimberEcon, T = TimberScene, TXo = TimberExtra, st = T.x.research, now = Date.now();
    Game.fillAll(ctx, 'rgba(8,4,24,0.93)');
    TimberUI.panel(ctx, 10, 30, W - 20, 890, 'RESEARCH LAB');
    D.text(ctx, 'Logs in the mill: ' + E.fmt(T.d.mill) + '   |   research stays forever', W / 2, 96, 16, '#fde68a', 'center', null, 900);
    if (st.active) { const n = TXo.nodeById(st.active.id), k = (now - st.active.from) / (st.active.until - st.active.from); D.rr(ctx, 24, 114, W - 48, 40, 14); ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fill(); D.text(ctx, 'Researching ' + n.name, 40, 128, 15, '#fff', 'left', null, 900); D.text(ctx, TXo.fmtClock((st.active.until - now) / 1000), W - 40, 128, 15, '#fde047', 'right', null, 900); TimberUI.bar(ctx, 40, 142, W - 80, 7, k, '#38bdf8'); }
    else D.text(ctx, 'Pick a node: it uses up logs and runs on a timer', W / 2, 134, 14, '#a5b4fc', 'center', null, 800);
    this.nodes = [];
    TXo.BRANCHES.forEach((b, bi) => {
      const x0 = 18 + bi * 170;
      D.rr(ctx, x0, 168, 162, 36, 12); ctx.fillStyle = b.color; ctx.fill(); D.text(ctx, b.name.toUpperCase(), x0 + 81, 187, 18, '#fff', 'center', 'rgba(0,0,0,0.5)', 900);
      TXo.NODES.filter(n => n.branch === b.id).forEach((n, i) => {
        const y = 212 + i * 126, state = TXo.researchState(st, n.id, T.d.mill), done = state === 'done', ready = state === 'ready', act = state === 'active';
        D.rr(ctx, x0, y + 3, 162, 118, 14); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fill();
        D.rr(ctx, x0, y, 162, 118, 14); ctx.fillStyle = done ? '#14532d' : act ? '#7c2d12' : ready ? '#3b6df0' : '#2a2150'; ctx.fill();
        if (ready) { ctx.save(); ctx.globalAlpha = 0.4 + Math.sin(this.t * 6) * 0.3; D.rr(ctx, x0 - 2, y - 2, 166, 122, 16); ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3; ctx.stroke(); ctx.restore(); }
        D.text(ctx, n.name, x0 + 81, y + 20, 14, done ? '#bbf7d0' : '#fff', 'center', null, 900);
        D.text(ctx, this.statText(n), x0 + 81, y + 42, 12, '#fde68a', 'center', null, 800);
        if (done) D.text(ctx, '\u2713 DONE', x0 + 81, y + 80, 18, '#bbf7d0', 'center', null, 900);
        else if (act) D.text(ctx, 'IN PROGRESS', x0 + 81, y + 80, 14, '#fdba74', 'center', null, 900);
        else {
          D.text(ctx, E.fmt(n.logs) + ' logs', x0 + 81, y + 70, 14, state === 'poor' ? '#fca5a5' : '#fff', 'center', null, 900);
          D.text(ctx, TXo.fmtClock(n.sec), x0 + 81, y + 90, 12, '#a5b4fc', 'center', null, 800);
          D.text(ctx, state === 'locked' ? 'LOCKED' : state === 'ready' ? 'TAP TO START' : state === 'busy' ? 'LAB BUSY' : 'NEED LOGS', x0 + 81, y + 108, 11, state === 'ready' ? '#fde047' : '#94a3b8', 'center', null, 900);
        }
        this.nodes.push({ x: x0, y, w: 162, h: 118, id: n.id });
      });
    });
    D.button(ctx, this.close, this.t);
  },
  down(x, y) { if (D.hit(this.close, x, y)) this.close.pressed = true; },
  up(x, y) {
    if (this.close.pressed && D.hit(this.close, x, y)) { Sfx.click(); Game.overlay = null; }
    else for (const n of this.nodes) if (x >= n.x && x <= n.x + n.w && y >= n.y && y <= n.y + n.h) { Sfx.click(); TimberScene.startResearchNode(n.id); break; }
    this.close.pressed = false;
  },
  key(k) { if (k === 'Escape') Game.overlay = null; },
};

// ---------- the travelling trader ----------
const TimberTrader = {
  enter() { this.t = 0; this.close = { x: W / 2 - 100, y: 800, w: 200, h: 56, label: 'LEAVE', size: 22, color: '#6366f1', dark: '#4338ca' }; this.btns = []; },
  update(dt) { this.t += dt; },
  draw(ctx) {
    const E = TimberEcon, T = TimberScene, TXo = TimberExtra;
    Game.fillAll(ctx, 'rgba(8,4,24,0.93)');
    TimberUI.panel(ctx, 24, 100, W - 48, 790, 'THE TRADER');
    Hud.coins(ctx, W - 36, 160);
    if (!T.trader) { D.text(ctx, 'The trader has left town.', W / 2, 420, 24, '#fff'); this.btns = []; D.button(ctx, this.close, this.t); return; }
    drawPortrait(ctx, 100, 190, 36, { rarity: 'epic', color: '#7c4dd6', hair: '#3a2412' }, false);
    D.text(ctx, 'Rare deals, just for a few minutes!', 150, 178, 18, '#fff', 'left', null, 900);
    D.text(ctx, 'Leaves in ' + TXo.fmtClock(T.trader.left), 150, 204, 16, '#fde047', 'left', null, 900);
    this.btns = [];
    T.traderDeals().forEach((dl, i) => {
      const y = 260 + i * 168, bought = !!T.x.traderBought[T.trader.seed + ':' + i], ok = Save.data.coins >= dl.cost && !bought;
      D.rr(ctx, 44, y, W - 88, 152, 20); ctx.fillStyle = bought ? '#14532d' : '#3b2a85'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fbbf24'; ctx.stroke();
      D.text(ctx, dl.name, 64, y + 32, 24, '#fff', 'left', null, 900);
      const rw = dl.reward, lines = [];
      if (rw.cash) lines.push('$' + E.fmt(rw.cash) + ' cash'); if (rw.boost) lines.push(rw.boost + ' boost tokens'); if (rw.cards) lines.push(rw.cards + ' manager cards');
      D.text(ctx, lines.join('  '), 64, y + 66, 18, '#fde68a', 'left', null, 800);
      const b = { x: W - 214, y: y + 88, w: 150, h: 48, label: bought ? 'SOLD' : dl.cost + ' coins', size: 20, color: ok ? '#f59e0b' : '#64748b', dark: ok ? '#b45309' : '#475569', disabled: !ok, idx: i };
      D.button(ctx, b, this.t); this.btns.push(b);
    });
    D.button(ctx, this.close, this.t);
  },
  // buttons are rebuilt every frame, so remember the pressed one by index, not by object
  down(x, y) { this.pk = null; for (const b of this.btns.concat([this.close])) if (D.hit(b, x, y) && !b.disabled) this.pk = b === this.close ? 'close' : b.idx; },
  up(x, y) {
    const pk = this.pk; this.pk = null;
    for (const b of this.btns.concat([this.close])) if (pk !== null && (b === this.close ? 'close' : b.idx) === pk && D.hit(b, x, y)) { Sfx.click(); if (b === this.close) Game.overlay = null; else TimberScene.buyDeal(b.idx); break; }
  },
  key(k) { if (k === 'Escape') Game.overlay = null; },
};

// ---------- Lumber Rush result ----------
const TimberRushResult = {
  enter(o) { this.o = o; this.t = 0; this.ok = { x: W / 2 - 130, y: 700, w: 260, h: 80, label: 'NICE!', size: 34, pulse: true }; Sfx.win(); },
  update(dt) { this.t += dt; },
  draw(ctx) {
    const o = this.o, cols = { none: '#94a3b8', bronze: '#cd7f32', silver: '#cbd5e1', gold: '#fbbf24' };
    Game.fillAll(ctx, 'rgba(8,4,24,0.92)');
    TimberUI.panel(ctx, 40, 200, W - 80, 640, 'LUMBER RUSH!');
    D.text(ctx, 'Your score', W / 2, 290, 20, '#c4b5fd', 'center', null, 800);
    D.text(ctx, String(o.score), W / 2, 350, 72, '#fde047');
    ctx.beginPath(); ctx.arc(W / 2, 470, 56 + Math.sin(this.t * 4) * 3, 0, 7); ctx.fillStyle = cols[o.medal]; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.stroke();
    D.text(ctx, o.medal === 'none' ? '-' : o.medal.toUpperCase(), W / 2, 472, 22, '#3b2a00', 'center', null, 900);
    D.text(ctx, o.isBest ? 'NEW PERSONAL BEST!' : 'Personal best: ' + o.best, W / 2, 556, 20, o.isBest ? '#7cf0a0' : '#a5b4fc', 'center', null, 900);
    D.text(ctx, o.rw.coins ? '+' + o.rw.coins + ' coins' + (o.rw.boost ? ', +' + o.rw.boost + ' boost' : '') : (o.first ? 'Reach bronze for a reward' : 'Reward already claimed today'), W / 2, 604, 20, '#fde68a', 'center', null, 800);
    const th = TimberExtra.rushThresholds(TimberScene.s.tier);
    D.text(ctx, 'Bronze ' + th[0] + '   Silver ' + th[1] + '   Gold ' + th[2], W / 2, 650, 15, '#94a3b8', 'center', null, 800);
    D.button(ctx, this.ok, this.t);
  },
  down(x, y) { if (D.hit(this.ok, x, y)) this.ok.pressed = true; },
  up(x, y) { if (this.ok.pressed && D.hit(this.ok, x, y)) { Sfx.click(); Game.overlay = null; } this.ok.pressed = false; },
  key(k) { if (k === 'Enter' || k === 'Escape') Game.overlay = null; },
};

// overlays that dim the whole window themselves: Game lets the 3D world show through behind them
for (const o of [TimberBooth, TimberPrestige, TimberWelcome, TimberDaily, TimberQuests, TimberSideRewards, TimberWardrobe, TimberSettings, TimberManagers, TimberLab, TimberTrader, TimberRushResult]) o.timber = true;
