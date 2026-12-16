// TIMBER TYCOON economy: costs, income per second, offline earnings, goals, prestige. Pure functions, so the
// tests can replay a simulated player. The scene (timber.js) animates it; these numbers are the truth.
//
// State s = { axe, workers, carry, speed, plots (forest areas), tier, cust, price, mach (sawmills), cashier,
//             areas (river dock / snowy mountain / desert canyon), bench, joinery, boatyard, builder (machines),
//             vehicle (0 none, 1 wheelbarrow, 2 cart, 3 truck), hauler, dockworker, shares (prestige) }
// Chain: the player or a lumberjack chops trees (wood types), carries logs to the mill's drop zone, machines make
// products, customers (and boats) buy them, the cash lands on a tile that the player (or the cashier) collects.
// The player counts as one extra lumberjack while playing (active); workers earn offline.
'use strict';

(function (root) {
  const TIERS = [
    { id: 'stall', name: 'Plank Stall', custRate: 0.35, proc: 0.5, cost: 0, shelf: 8 },
    { id: 'shop', name: 'Furniture Shop', custRate: 0.42, proc: 0.6, cost: 150, shelf: 12 },
    { id: 'store', name: 'Timber Store', custRate: 0.6, proc: 0.8, cost: 20000, shelf: 16 },
    { id: 'factory', name: 'Mega Factory', custRate: 0.85, proc: 1.2, cost: 1800000, shelf: 20 },
  ];
  // wood types: axe level needed, units (logs) per tree, value multiplier
  const WOODS = {
    oak: { name: 'Oak', axe: 0, hp: 3, val: 1, color: '#b87a3d' },
    birch: { name: 'Birch', axe: 2, hp: 4, val: 1.8, color: '#f1e6c8' },
    cherry: { name: 'Cherry', axe: 4, hp: 5, val: 3.2, color: '#d9667a' },
    golden: { name: 'Golden', axe: 7, hp: 6, val: 6, color: '#ffcf3d' },
    pine: { name: 'Pine', axe: 5, hp: 5, val: 3.6, color: '#c8d9a0' },
    redwood: { name: 'Redwood', axe: 9, hp: 8, val: 9, color: '#a83a2a' },
    // island woods (after Sell the Company)
    coconut: { name: 'Coconut', axe: 0, hp: 3, val: 1.4, color: '#e8d8a0' }, palm: { name: 'Palm', axe: 3, hp: 4, val: 2.6, color: '#cdb56a' },
    maple: { name: 'Maple', axe: 0, hp: 3, val: 1.5, color: '#d9803a' }, crimson: { name: 'Crimson', axe: 3, hp: 4, val: 2.8, color: '#b83232' },
    ash: { name: 'Ash', axe: 0, hp: 3, val: 1.6, color: '#6b6270' }, obsidian: { name: 'Obsidian', axe: 5, hp: 5, val: 4, color: '#2a2433' },
  };
  // which wood grows in which area (0-3 forests, 5 snowy mountain, 6 desert canyon) on each island
  const ISLAND_WOODS = {
    home: ['oak', 'birch', 'cherry', 'golden', null, 'pine', 'redwood'], tropical: ['coconut', 'coconut', 'palm', 'palm', null, 'palm', 'coconut'],
    autumn: ['maple', 'maple', 'crimson', 'crimson', null, 'maple', 'crimson'], volcano: ['ash', 'ash', 'obsidian', 'obsidian', null, 'ash', 'obsidian'],
  };
  const zoneWood = (island, zone) => (ISLAND_WOODS[island] || ISLAND_WOODS.home)[zone];
  const zoneOpen = (s, z) => (z === 0 ? true : z <= 3 ? s.plots > z : z === 5 ? s.areas >= 2 : z === 6 ? s.areas >= 3 : s.areas >= 1);
  // products: which machine makes them, logs each takes, base price, items/sec a machine makes
  const PRODUCTS = [
    { id: 'plank', name: 'Plank', price: 5, lpi: 1, proc: 0.5 },
    { id: 'chair', name: 'Chair', price: 22, lpi: 2, proc: 0.55, machine: 'bench' },
    { id: 'table', name: 'Table', price: 190, lpi: 3, proc: 0.4, machine: 'joinery' },
    { id: 'wardrobe', name: 'Wardrobe', price: 900, lpi: 4, proc: 0.3, machine: 'joinery', tier: 3 },
    { id: 'boat', name: 'Boat', price: 5000, lpi: 6, proc: 0.12, machine: 'boatyard' },
    { id: 'house', name: 'House', price: 20000, lpi: 10, proc: 0.045, machine: 'builder', tier: 3 },
    // one unique product per island, made in the island workshop
    { id: 'surfboard', name: 'Surfboard', price: 60000, lpi: 6, proc: 0.1, machine: 'iwork', island: 'tropical' },
    { id: 'barrel', name: 'Maple Barrel', price: 90000, lpi: 6, proc: 0.1, machine: 'iwork', island: 'autumn' },
    { id: 'totem', name: 'Obsidian Totem', price: 160000, lpi: 6, proc: 0.1, machine: 'iwork', island: 'volcano' },
  ];
  const AREA_NAMES = ['River Dock', 'Snowy Mountain', 'Desert Canyon'];
  const VEHICLES = [null, { name: 'Wheelbarrow', carry: 4 }, { name: 'Cart', carry: 12 }, { name: 'Truck', carry: 30 }];
  const MAX_PLOTS = 4, MAX_WORKERS = 16, MAX_MACH = 3, TREES_PER_PLOT = 4, CASHIER_COST = 300;
  const KINDS = ['axe', 'workers', 'carry', 'speed', 'plots', 'cust', 'price', 'mach', 'bench', 'joinery', 'boatyard', 'builder', 'vehicle', 'hauler', 'areas'];
  const MAXLV = { axe: 25, carry: 20, speed: 15, cust: 20, price: 30 };
  const MAX_DECOS = 8;
  const ONCE = ['bench', 'joinery', 'boatyard', 'builder', 'hauler', 'dockworker', 'lab', 'iwork'];
  // geometric costs: base cost, growth per level
  const COST = {
    axe: [12, 1.42], workers: [40, 1.34], carry: [30, 1.45], speed: [45, 1.45],
    plots: [90, 4.2], cust: [60, 1.4], price: [80, 1.46], mach: [260, 3.6],
  };
  // fixed price lists per level
  const FIXED = {
    bench: [120], joinery: [12000], boatyard: [30000000], builder: [400000000], hauler: [15000000], dockworker: [3000000], lab: [1500000], iwork: [25000000],
    vehicle: [350, 9000, 40000000], areas: [10000000, 150000000, 2000000000],
    decos: [3000, 9000, 40000, 160000, 700000, 3000000, 12000000, 50000000],
  };
  const NAMES = {
    axe: 'Sharper Axe', workers: 'Hire Lumberjack', carry: 'Carry Capacity', speed: 'Walk Speed', plots: 'More Trees', cust: 'More Customers', price: 'Higher Prices',
    mach: 'Extra Sawmill', bench: 'Carpentry Bench', joinery: 'Joinery', boatyard: 'Boatyard', builder: 'House Builder', vehicle: 'Vehicle', hauler: 'Hauling Truck', areas: 'New Area', dockworker: 'Dock Worker', decos: 'Decoration', lab: 'Research Lab', iwork: 'Island Workshop',
  };

  const OFFLINE_EFF = 0.5;
  const LOGS_PER_TREE = 3;
  const CHOP_SEC = 0.7;             // seconds one lumberjack needs per log with a base axe
  const WALK_DIST = 330;            // average tree -> stockpile distance (px)
  const REGROW_PER_TREE = 0.35;     // logs/sec a tree can regrow
  const SHARE_BONUS = 0.08;         // +8% income per Timber Share
  const PRESTIGE_MIN_LIFE = 3e9;

  function initial(shares, island) {
    shares = shares || 0;
    const p = perks(shares);
    return {
      axe: p.startAxe, workers: p.startWorkers, carry: 0, speed: 0, plots: 1, tier: 0, cust: 0, price: 0, mach: 1, cashier: 0,
      areas: 0, bench: 0, joinery: 0, boatyard: 0, builder: 0, vehicle: 0, hauler: 0, dockworker: 0, shares,
      decos: 0, perkCarry: 0, perkSpeed: 0, perkIncome: 0, // decorations and side-game perks (kept across prestige)
      lab: 0, iwork: 0, island: island || 'home', resPrice: 0, resCust: 0, resChop: 0, resMach: 0, resWalk: 0, resCarry: 0, // research lab and island
    };
  }
  // fill in fields that an older save does not have
  function migrate(s) { return Object.assign(initial(0), s || {}, { shares: (s && s.shares) || 0 }); }
  // a fresh run keeps decorations and side-game perks
  function nextRun(old, shares, island) {
    const n = initial(shares, island || old.island || 'home'); n.decos = old.decos || 0; n.perkCarry = old.perkCarry || 0; n.perkSpeed = old.perkSpeed || 0; n.perkIncome = old.perkIncome || 0;
    n.lab = old.lab || 0; for (const k of ['resPrice', 'resCust', 'resChop', 'resMach', 'resWalk', 'resCarry']) n[k] = old[k] || 0; // research persists
    return n;
  }

  function level(s, kind) { return kind === 'plots' ? s.plots - 1 : kind === 'mach' ? s.mach - 1 : s[kind] || 0; }
  function cost(kind, lvl) {
    if (FIXED[kind]) return FIXED[kind][Math.min(lvl, FIXED[kind].length - 1)];
    const c = COST[kind];
    return Math.ceil(c[0] * Math.pow(c[1], lvl));
  }
  function upgradeCost(s, kind) { return cost(kind, level(s, kind)); }
  function tierCost(s) { return s.tier >= TIERS.length - 1 ? Infinity : TIERS[s.tier + 1].cost; }
  function maxed(s, kind) {
    if (kind === 'plots') return s.plots >= MAX_PLOTS;
    if (kind === 'workers') return s.workers >= MAX_WORKERS;
    if (kind === 'mach') return s.mach >= MAX_MACH;
    if (kind === 'vehicle') return s.vehicle >= 3;
    if (kind === 'areas') return s.areas >= 3;
    if (kind === 'decos') return (s.decos || 0) >= MAX_DECOS;
    if (MAXLV[kind]) return s[kind] >= MAXLV[kind];
    if (ONCE.indexOf(kind) >= 0) return s[kind] >= 1;
    return false;
  }
  // what must be built first
  function req(s, kind) {
    switch (kind) {
      case 'bench': return s.tier >= 1;
      case 'joinery': return s.tier >= 2;
      case 'boatyard': return s.tier >= 2 && s.areas >= 1;
      case 'builder': return s.tier >= 3;
      case 'hauler': return s.tier >= 2 && s.workers >= 3;
      case 'dockworker': return s.areas >= 1;
      case 'lab': return s.tier >= 2;
      case 'iwork': return s.island && s.island !== 'home';
      case 'decos': return s.tier >= 1;
      case 'vehicle': return s.vehicle === 0 || (s.vehicle === 1 && s.tier >= 1) || (s.vehicle === 2 && s.tier >= 2);
      case 'areas': return s.tier >= 2 && (s.areas === 0 || s.axe >= 3 * s.areas);
      default: return true;
    }
  }
  function canBuy(s, kind) { return !maxed(s, kind) && req(s, kind); }

  function axeMult(s) { return Math.pow(1.22, s.axe); }
  function baseCarry(s) { return 3 + 2 * s.carry + (s.perkCarry || 0) + (s.resCarry || 0); }
  function carryCap(s) { return baseCarry(s) + (s.vehicle ? VEHICLES[s.vehicle].carry : 0); }  // the player's load (vehicle included)
  function walkSpeed(s) { return 180 * Math.pow(1.12, s.speed) * (1 + (s.perkSpeed || 0)) * (1 + (s.resWalk || 0)); }
  function decoBonus(s) { return 1 + 0.03 * (s.decos || 0); }
  function custRate(s) { return TIERS[s.tier].custRate * (1 + 0.2 * s.cust) * decoBonus(s) * (1 + (s.resCust || 0)); }
  function priceMult(s) { return Math.pow(1.10, s.price) * (1 + SHARE_BONUS * (s.shares || 0)) * (1 + (s.perkIncome || 0)) * (1 + (s.resPrice || 0)); }
  function productAvailable(s, p) {
    if (!p.machine) return true;
    if (!s[p.machine]) return false;
    if (p.island) return s.island === p.island;
    return !p.tier || s.tier >= p.tier;
  }
  function availableProducts(s) { return PRODUCTS.filter(p => productAvailable(s, p)).sort((a, b) => b.price - a.price); }
  function procOf(s, p) { return (p.id === 'plank' ? TIERS[s.tier].proc * s.mach : p.proc) * (1 + (s.resMach || 0)); }
  function treeCount(s) { return s.plots * TREES_PER_PLOT + (s.areas >= 2 ? 6 : 0) + (s.areas >= 3 ? 6 : 0); }
  function plotCap(s) { return treeCount(s) * REGROW_PER_TREE; }
  // which woods can this player cut? (area open and axe level high enough)
  function woodOpen(s, id) {
    const w = WOODS[id];
    if (!w || s.axe < w.axe) return false;
    const isl = s.island || 'home';
    for (let z = 0; z <= 6; z++) if (zoneWood(isl, z) === id && zoneOpen(s, z)) return true;
    return false;
  }
  function woodMult(s) { let m = 1; for (const id in WOODS) if (woodOpen(s, id)) m = Math.max(m, WOODS[id].val); return m; }
  function bestWood(s) { let b = zoneWood(s.island || 'home', 0); for (const id in WOODS) if (woodOpen(s, id) && WOODS[id].val > WOODS[b].val) b = id; return b; }

  // logs/sec one worker delivers: chop a load, walk there and back (a hauling truck shortens the walk a lot)
  function loadRate(s, n, haul) {
    return n / (n * CHOP_SEC / (axeMult(s) * (1 + (s.resChop || 0))) + 2 * WALK_DIST * (haul ? 0.3 : 1) / walkSpeed(s));
  }
  function workerRate(s) { return loadRate(s, baseCarry(s), s.hauler); }
  function manualRate(s) { return loadRate(s, carryCap(s), false); }
  function logRate(s, active) {
    const raw = s.workers * workerRate(s) + (active ? manualRate(s) : 0);
    return Math.min(raw, plotCap(s));
  }
  // cash/sec in steady state: the best available products sell first, boats add a bulk order now and then
  function income(s, active) {
    let L = logRate(s, active), cust = custRate(s), rev = 0, best = 0;
    for (const p of availableProducts(s)) {
      const take = Math.max(0, Math.min(cust, procOf(s, p), L / p.lpi));
      rev += take * p.price; cust -= take; L -= take * p.lpi;
      best = Math.max(best, p.price);
    }
    if (s.areas >= 1) rev += best * 3 * 5 / 90 * Math.min(1, 0.5 + logRate(s, active) / 3); // a boat buys ~5 items at x3 every ~90 s
    return rev * priceMult(s) * woodMult(s);
  }
  function demandIncome(s) { const p = availableProducts(s)[0]; return custRate(s) * p.price * priceMult(s) * woodMult(s); }

  function offlineCapSec(s) { return (2 + s.tier) * 3600; }
  function offline(s, elapsedSec) {
    const e = Math.max(0, Math.min(elapsedSec || 0, offlineCapSec(s)));
    return Math.floor(income(s, false) * e * OFFLINE_EFF);
  }
  function sideBonus(s) { return Math.max(25, Math.floor(income(s, true) * 45)); }

  function apply(s, kind) {
    const n = Object.assign({}, s);
    if (kind === 'tier') n.tier++; else n[kind] = (n[kind] || 0) + 1;
    return n;
  }

  // ---------- prestige: "Sell the Company" ----------
  function sharesFor(life) { return life < PRESTIGE_MIN_LIFE ? 0 : Math.floor(8 * Math.pow(life / PRESTIGE_MIN_LIFE, 0.45)); }
  function canPrestige(s, life) { return s.tier >= 3 && life >= PRESTIGE_MIN_LIFE; }
  // shares you would own after selling now (old shares + new ones)
  function prestigeReward(s, life) { return canPrestige(s, life) ? sharesFor(life) : 0; }
  function perks(shares) {
    return {
      incomeMult: 1 + SHARE_BONUS * shares,
      startCash: Math.floor(40 * Math.pow(shares, 1.5)),
      startAxe: Math.min(5, Math.floor(shares / 4)),
      startWorkers: Math.min(3, Math.floor(shares / 8)),
    };
  }

  // ---------- goals (also the coin rewards in the main game's currency) ----------
  const MILESTONES = [
    { id: 'm_worker', label: 'Hire your first lumberjack', coins: 10, tile: 'workers', prog: s => Math.min(1, s.workers / 1), cost: s => (s.workers < 1 ? upgradeCost(s, 'workers') : 0) },
    { id: 'm_shop', label: 'Open the Furniture Shop', coins: 50, tile: 'tier', prog: s => (s.tier >= 1 ? 1 : 0), cost: s => tierCost(s) },
    { id: 'm_chair', label: 'Build a carpentry bench', coins: 30, tile: 'bench', prog: s => (s.bench ? 1 : 0), cost: s => (s.bench ? 0 : cost('bench', 0)) },
    { id: 'm_zone2', label: 'Open a second forest', coins: 20, tile: 'plots', prog: s => (s.plots >= 2 ? 1 : 0), cost: s => (s.plots < 2 ? upgradeCost(s, 'plots') : 0) },
    { id: 'm_work5', label: 'Hire 5 lumberjacks', coins: 30, tile: 'workers', prog: s => Math.min(1, s.workers / 5) },
    { id: 'm_barrow', label: 'Get a wheelbarrow', coins: 30, tile: 'vehicle', prog: s => (s.vehicle >= 1 ? 1 : 0), cost: s => (s.vehicle < 1 ? cost('vehicle', 0) : 0) },
    { id: 'm_store', label: 'Build the Timber Store', coins: 100, tile: 'tier', prog: s => (s.tier >= 2 ? 1 : 0), cost: s => tierCost(s) },
    { id: 'm_dock', label: 'Open the River Dock', coins: 120, tile: 'areas', prog: s => (s.areas >= 1 ? 1 : 0), cost: s => (s.areas < 1 ? cost('areas', 0) : 0) },
    { id: 'm_zone4', label: 'Open all 4 forests', coins: 60, tile: 'plots', prog: s => Math.min(1, (s.plots - 1) / 3) },
    { id: 'm_work12', label: 'Hire 12 lumberjacks', coins: 60, tile: 'workers', prog: s => Math.min(1, s.workers / 12) },
    { id: 'm_factory', label: 'Build the Mega Factory', coins: 250, tile: 'tier', prog: s => (s.tier >= 3 ? 1 : 0), cost: s => tierCost(s) },
    { id: 'm_snow', label: 'Climb the Snowy Mountain', coins: 150, tile: 'areas', prog: s => (s.areas >= 2 ? 1 : 0), cost: s => (s.areas < 2 && s.areas >= 1 ? cost('areas', 1) : 0) },
    { id: 'm_desert', label: 'Cross the Desert Canyon', coins: 200, tile: 'areas', prog: s => (s.areas >= 3 ? 1 : 0), cost: s => (s.areas < 3 && s.areas >= 2 ? cost('areas', 2) : 0) },
    { id: 'm_1m', label: 'Earn $1M in total', coins: 150, tile: null, prog: (s, life) => Math.min(1, life / 1e6) },
    { id: 'm_1b', label: 'Earn $1B in total', coins: 300, tile: null, prog: (s, life) => Math.min(1, life / 1e9) },
    { id: 'm_sell', label: 'Sell the Company', coins: 500, tile: 'prestige', prog: (s, life, runs) => ((runs || 0) >= 1 ? 1 : 0) },
  ];
  function nextGoal(s, life, claimed, runs) {
    claimed = claimed || {};
    for (const m of MILESTONES) {
      if (claimed[m.id] || m.prog(s, life || 0, runs) >= 1) continue;
      const c = m.cost ? m.cost(s) : 0;
      return { id: m.id, label: m.label, coins: m.coins, tile: m.tile, cost: c, progress: c ? 0 : m.prog(s, life || 0, runs) };
    }
    return null;
  }

  // best next buy: highest income gain per cost among the things that can be bought right now
  function bestBuy(s, active) {
    let best = null;
    const base = income(s, active);
    for (const k of KINDS) {
      if (!canBuy(s, k)) continue;
      const c = upgradeCost(s, k), gain = income(apply(s, k), active) - base;
      if (gain <= 0) continue;
      const score = gain / c;
      if (!best || score > best.score) best = { kind: k, cost: c, score };
    }
    return best;
  }

  // A simulated player: 1 s steps, works the trees the whole time (active), buys the tier as soon as it can,
  // otherwise the best payback upgrade. Returns when each tier and area was reached.
  function simulate(maxSec, opts) {
    opts = opts || {};
    const active = opts.active !== false;
    const s = opts.state ? Object.assign({}, opts.state) : initial(opts.shares || 0);
    let cash = opts.cash !== undefined ? opts.cash : perks(s.shares).startCash, life = 0;
    const reached = [0], log = [], areaAt = [];
    let deadMax = 0, dead = 0;
    for (let t = 1; t <= maxSec; t++) {
      const inc = income(s, active);
      cash += inc; life += inc;
      let bought = true, guard = 0;
      while (bought && guard++ < 60) {
        bought = false;
        if (s.tier < TIERS.length - 1 && cash >= tierCost(s)) { cash -= tierCost(s); s.tier++; reached[s.tier] = t; log.push({ t, kind: 'tier' }); bought = true; continue; }
        const b = bestBuy(s, active);
        let sup = null;
        for (const k of ['axe', 'vehicle', 'hauler', 'dockworker']) if (canBuy(s, k) && cash >= 3 * upgradeCost(s, k) && (k !== 'axe' || s.axe < 10 + 5 * s.areas)) { sup = k; break; }
        if (sup && (!b || cash >= b.cost)) { cash -= upgradeCost(s, sup); Object.assign(s, apply(s, sup)); log.push({ t, kind: sup }); bought = true; continue; }
        if (b && cash >= b.cost) {
          cash -= b.cost; Object.assign(s, apply(s, b.kind)); log.push({ t, kind: b.kind }); bought = true;
          if (b.kind === 'areas') areaAt[s.areas] = t;
        }
      }
      const b2 = bestBuy(s, active);
      if (inc <= 0 && (!b2 || cash < b2.cost) && cash < tierCost(s)) { dead++; deadMax = Math.max(deadMax, dead); } else dead = 0;
    }
    return { reached, areaAt, log, state: s, cash, life, deadMax };
  }

  const api = {
    TIERS, WOODS, ISLAND_WOODS, zoneWood, zoneOpen, PRODUCTS, AREA_NAMES, VEHICLES, KINDS, ONCE, NAMES, MAX_PLOTS, MAX_WORKERS, MAX_MACH, TREES_PER_PLOT, CASHIER_COST, WALK_DIST, MILESTONES, LOGS_PER_TREE, CHOP_SEC, OFFLINE_EFF, PRESTIGE_MIN_LIFE, SHARE_BONUS,
    initial, migrate, nextRun, decoBonus, MAX_DECOS, level, cost, upgradeCost, tierCost, maxed, req, canBuy, apply,
    axeMult, baseCarry, carryCap, walkSpeed, procRate: s => procOf(s, PRODUCTS[0]), procOf, custRate, priceMult, woodMult, bestWood, woodOpen, availableProducts, productAvailable, plotCap, treeCount, workerRate, manualRate,
    logRate, income, demandIncome, offline, offlineCapSec, sideBonus, nextGoal, bestBuy, simulate,
    sharesFor, canPrestige, prestigeReward, perks,
    // like fmt but keeps one decimal below 100 (prices, income per second)
    money(v) { return v < 100 ? String(Math.round(v * 10) / 10) : api.fmt(v); },
    fmt(n) {
      n = Math.floor(n);
      const suf = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi'];
      if (n < 1e4) return String(n);
      let i = 1, v = n / 1000;
      while (v >= 1000 && i < suf.length - 1) { v /= 1000; i++; }
      return (v >= 100 ? v.toFixed(0) : v.toFixed(1)).replace(/\.0$/, '') + suf[i];
    },
  };
  if (typeof module !== 'undefined') module.exports = api; else root.TimberEcon = api;
})(typeof window !== 'undefined' ? window : globalThis);
