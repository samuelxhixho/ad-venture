// TIMBER TYCOON round 4 rules, pure functions (so tests can check them): special orders, managers and
// manager chests, the research lab, islands after prestige, the weekend Lumber Rush, boss trees and
// visitors (travelling trader, VIP customers). timber.js does the drawing and the bookkeeping.
'use strict';

(function (root) {
  function hash(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---------- special orders ----------
  // ctx: { tier, products: [{ id, unit (cash per item, all bonuses in), rate (items/sec the shop can really make) }] }
  const ORDER_MIN_SEC = 150, ORDER_MAX_SEC = 240;
  function genOrder(seed, ctx) {
    const r = rng(hash('order-' + seed));
    const list = ctx.products.filter(p => p.rate > 0);
    const pool = list.length > 1 && r() < 0.6 ? list.filter(p => p.id !== 'plank') : list;
    const p = (pool.length ? pool : list)[Math.floor(r() * (pool.length ? pool.length : list.length))] || ctx.products[0];
    const sec = ORDER_MIN_SEC + Math.floor(r() * (ORDER_MAX_SEC - ORDER_MIN_SEC + 1));
    const doable = Math.max(2, Math.floor(p.rate * sec * 0.5)); // at most half of what the shop could make: always fair
    const qty = clamp(Math.floor(doable * (0.6 + 0.4 * r())), 2, 12);
    const mult = 2.5 + r();
    const reward = { cash: Math.max(50, Math.floor(qty * p.unit * mult)), coins: 5 + 3 * (ctx.tier || 0), boost: r() < 0.15 ? 1 : 0 };
    return { id: seed, product: p.id, qty, sec, who: r() < 0.3 ? 'boat' : 'customer', reward };
  }
  const orderLabel = (o, name) => o.qty + ' ' + name + (o.qty > 1 ? 's' : '');
  function fmtClock(sec) { sec = Math.max(0, Math.ceil(sec)); return Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + (sec % 60); }
  const nextOrderDelay = seed => 60 + Math.floor(rng(hash('od-' + seed))() * 50);

  // ---------- managers ----------
  const RARITY = { common: { mult: 1, w: 60, color: '#9ca3af', name: 'Common' }, rare: { mult: 1.4, w: 28, color: '#38bdf8', name: 'Rare' }, epic: { mult: 2, w: 10, color: '#c084fc', name: 'Epic' }, legendary: { mult: 3, w: 2, color: '#fbbf24', name: 'Legendary' } };
  const MANAGERS = [
    { id: 'forest', name: 'Lena Lumber', area: 'Forests', rarity: 'common', base: 0.10, desc: 'Lumberjacks chop faster', color: '#4ade80', hair: '#a16207' },
    { id: 'mill', name: 'Gus Gears', area: 'Mill and machines', rarity: 'common', base: 0.10, desc: 'Machines work faster', color: '#94a3b8', hair: '#475569' },
    { id: 'shop', name: 'Sally Sells', area: 'Shop', rarity: 'rare', base: 0.08, desc: 'Everything sells for more', color: '#f472b6', hair: '#be185d' },
    { id: 'dock', name: 'Captain Finn', area: 'River dock', rarity: 'epic', base: 0.15, desc: 'Boats pay more, cash auto-collected', color: '#38bdf8', hair: '#e5e7eb' },
    { id: 'cashier', name: 'Penny Pockets', area: 'Cash tile', rarity: 'legendary', base: 1, desc: 'Collects the shop cash for you', color: '#fbbf24', hair: '#7c2d12' },
  ];
  const mgrById = id => MANAGERS.find(m => m.id === id);
  // bonus for a manager at a level (level 0 = not hired)
  function mgrBonus(id, level) {
    const m = mgrById(id);
    if (!m || level < 1) return 0;
    if (id === 'cashier') return 1;
    return m.base * RARITY[m.rarity].mult * (1 + 0.3 * (level - 1));
  }
  const cardsNeeded = level => (level < 1 ? 1 : level * 2);
  const MAX_MGR_LEVEL = 10;
  const chestCash = tier => 5000 * Math.pow(3.5, tier || 0);
  const CHEST_COINS = 40;
  // draw n cards: weighted by rarity (common managers show up most)
  function drawCards(seed, n) {
    const r = rng(hash('chest-' + seed)), total = MANAGERS.reduce((a, m) => a + RARITY[m.rarity].w, 0), out = [];
    for (let i = 0; i < n; i++) { let x = r() * total; for (const m of MANAGERS) { x -= RARITY[m.rarity].w; if (x <= 0) { out.push(m.id); break; } } if (out.length <= i) out.push(MANAGERS[0].id); }
    return out;
  }
  // state: { owned: {id: level}, cards: {id: n} }
  function addCard(st, id) {
    if (!(st.owned[id] >= 1)) { st.owned[id] = 1; return 'hired'; }
    st.cards[id] = (st.cards[id] || 0) + 1; return 'card';
  }
  function upgradeMgr(st, id) {
    const lv = st.owned[id] || 0, need = cardsNeeded(lv);
    if (lv < 1 || lv >= MAX_MGR_LEVEL || (st.cards[id] || 0) < need) return false;
    st.cards[id] -= need; st.owned[id] = lv + 1; return true;
  }

  // ---------- research lab: 3 branches x 5 nodes, paid in logs, one at a time, timer per node ----------
  const BRANCHES = [
    { id: 'saws', name: 'Saws', color: '#f59e0b', nodes: [['Sharp Blades', 'mach', 0.08], ['Steel Teeth', 'mach', 0.08], ['Water Wheel', 'mach', 0.10], ['Laser Guide', 'mach', 0.12], ['Master Saw', 'mach', 0.15]] },
    { id: 'sales', name: 'Sales', color: '#22c55e', nodes: [['Window Display', 'cust', 0.06], ['Price Tags', 'price', 0.05], ['Loyalty Cards', 'cust', 0.08], ['Fine Finish', 'price', 0.07], ['Brand Name', 'price', 0.10]] },
    { id: 'crew', name: 'Crew', color: '#3b82f6', nodes: [['Hearty Lunch', 'chop', 0.08], ['Good Boots', 'walk', 0.06], ['Big Backpacks', 'carry', 2], ['Axe Training', 'chop', 0.10], ['Foreman Course', 'chop', 0.12]] },
  ];
  const NODES = [];
  BRANCHES.forEach(b => b.nodes.forEach((n, i) => NODES.push({ id: b.id + i, branch: b.id, idx: i, name: n[0], stat: n[1], amount: n[2], logs: researchLogs(i), sec: researchSec(i) })));
  function researchLogs(i) { return Math.round(40 * Math.pow(2.1, i)); }
  function researchSec(i) { return Math.round(45 * Math.pow(2.2, i)); }
  const nodeById = id => NODES.find(n => n.id === id);
  // bonuses from finished nodes: { mach, cust, price, chop, walk, carry }
  function researchBonus(done) {
    const b = { mach: 0, cust: 0, price: 0, chop: 0, walk: 0, carry: 0 };
    for (const n of NODES) if (done && done[n.id]) b[n.stat] += n.amount;
    return b;
  }
  function researchState(st, id, logs) { // 'done' | 'active' | 'locked' | 'poor' | 'ready'
    const n = nodeById(id);
    if (st.done[id]) return 'done';
    if (st.active && st.active.id === id) return 'active';
    if (n.idx > 0 && !st.done[n.branch + (n.idx - 1)]) return 'locked';
    if (st.active) return 'busy';
    return logs >= n.logs ? 'ready' : 'poor';
  }
  function startResearch(st, id, logs, now) {
    if (researchState(st, id, logs) !== 'ready') return false;
    const n = nodeById(id); st.active = { id, until: now + n.sec * 1000, from: now };
    return n.logs;
  }
  function tickResearch(st, now) {
    if (st.active && now >= st.active.until) { st.done[st.active.id] = true; const id = st.active.id; st.active = null; return id; }
    return null;
  }

  // ---------- islands (after Sell the Company) ----------
  const ISLANDS = {
    home: { id: 'home', name: 'Home Forest', minShares: 0, woods: ['oak', 'birch', 'cherry', 'golden', null, 'pine', 'redwood'], product: null },
    tropical: { id: 'tropical', name: 'Tropical Island', minShares: 5, woods: ['coconut', 'coconut', 'palm', 'palm', null, 'palm', 'coconut'], product: { id: 'surfboard', name: 'Surfboard', price: 60000, lpi: 6, proc: 0.1 }, palette: { ground: '#f2dfa0', grass: '#7be0a0', sky: '#5fd4ff', water: '#22d3ee', accent: '#fb7185' } },
    autumn: { id: 'autumn', name: 'Autumn Valley', minShares: 15, woods: ['maple', 'maple', 'crimson', 'crimson', null, 'maple', 'crimson'], product: { id: 'barrel', name: 'Maple Barrel', price: 90000, lpi: 6, proc: 0.1 }, palette: { ground: '#d79a4a', grass: '#c9782f', sky: '#ffcf9f', water: '#7aa5c9', accent: '#ef4444' } },
    volcano: { id: 'volcano', name: 'Volcano Island', minShares: 30, woods: ['ash', 'ash', 'obsidian', 'obsidian', null, 'ash', 'obsidian'], product: { id: 'totem', name: 'Obsidian Totem', price: 160000, lpi: 6, proc: 0.1 }, palette: { ground: '#4a4250', grass: '#5a4a52', sky: '#a05a4a', water: '#ff6a2a', accent: '#ff6a2a' } },
  };
  const ISLAND_ORDER = ['home', 'tropical', 'autumn', 'volcano'];
  const islandUnlocked = (id, shares) => !!ISLANDS[id] && (shares || 0) >= ISLANDS[id].minShares;
  const islandsFor = shares => ISLAND_ORDER.filter(id => islandUnlocked(id, shares));
  const zoneWood = (island, zone) => (ISLANDS[island] || ISLANDS.home).woods[zone];

  // ---------- Lumber Rush: weekend event ----------
  const RUSH_SEC = 300;
  const isLumberRush = date => { date = date || new Date(); const d = date.getDay(); return d === 0 || d === 6; };
  const rushThresholds = tier => [0, 1, 2].map(i => Math.round([120, 260, 450][i] * (1 + 0.35 * (tier || 0))));
  function rushMedal(score, tier) { const t = rushThresholds(tier); return score >= t[2] ? 'gold' : score >= t[1] ? 'silver' : score >= t[0] ? 'bronze' : 'none'; }
  const RUSH_REWARD = { none: { coins: 0, boost: 0 }, bronze: { coins: 20, boost: 0 }, silver: { coins: 50, boost: 1 }, gold: { coins: 100, boost: 2 } };

  // ---------- boss trees ----------
  const BOSS_AREAS = [
    { id: 'forest', name: 'Ancient Oak', zone: 0, x: 300, y: 620, base: 90, unlock: s => s.tier >= 2 },
    { id: 'snow', name: 'Frost Giant', zone: 5, x: 1550, y: 250, base: 150, unlock: s => s.areas >= 2 },
    { id: 'desert', name: 'Sun Colossus', zone: 6, x: 1530, y: 1110, base: 240, unlock: s => s.areas >= 3 },
  ];
  // hit points (one chop = one point) grow with the shop tier and the axe
  const bossHp = (area, tier, axe) => Math.round(BOSS_AREAS.find(a => a.id === area).base * (1 + 0.7 * (tier || 0)) * (1 + 0.04 * (axe || 0)));
  const BOSS_RESPAWN_SEC = 1200;
  // reward chest: a cosmetic (most likely), a pet (rare), or lots of cash
  function chestReward(seed) {
    const r = rng(hash('boss-' + seed))(), p = rng(hash('boss2-' + seed))();
    return r < 0.55 ? { kind: 'item', pick: p } : r < 0.67 ? { kind: 'pet', pick: p } : { kind: 'cash', pick: p };
  }

  // ---------- visitors ----------
  // the travelling trader: every 7 minutes, here for 3 minutes (the start inside the slot varies)
  const TRADER_PERIOD = 420, TRADER_STAY = 180;
  function traderSlot(ms) {
    const sec = ms / 1000, slot = Math.floor(sec / TRADER_PERIOD), start = slot * TRADER_PERIOD + (hash('trader-' + slot) % (TRADER_PERIOD - TRADER_STAY - 20)) + 10;
    const left = start + TRADER_STAY - sec;
    return { slot, active: sec >= start && left > 0, left: Math.max(0, left), seed: slot };
  }
  // 3 rare deals paid in coins; the rewards scale with income
  function traderDeals(slot, ctx) {
    const r = rng(hash('deal-' + slot)), inc = Math.max(20, ctx.income || 0);
    return [
      { id: 'cash', name: 'Chest of Gold', cost: 30, reward: { cash: Math.floor(inc * (900 + Math.floor(r() * 600))) } },
      { id: 'boost', name: 'Boost Bundle', cost: 25, reward: { boost: 3 } },
      { id: 'gem', name: r() < 0.5 ? 'Manager Card Pack' : 'Rare Seeds', cost: 45, reward: { cards: 3 + Math.floor(r() * 3) } },
    ];
  }
  const VIP_MULT = 10;
  const vipChance = decos => Math.min(0.15, 0.05 + 0.01 * (decos || 0));

  function defaults() {
    return { v: 1, order: null, orderN: 0, orderT: 40, mgr: { owned: {}, cards: {} }, chestN: 0, research: { done: {}, active: null }, bossT: {}, rush: { best: 0, dayKey: '', last: 0 }, traderBought: {}, vips: 0, ordersDone: 0 };
  }
  function normalize(x) {
    const d = defaults(); x = Object.assign(d, x || {});
    x.mgr = Object.assign({ owned: {}, cards: {} }, x.mgr || {}); x.mgr.owned = x.mgr.owned || {}; x.mgr.cards = x.mgr.cards || {};
    x.research = Object.assign({ done: {}, active: null }, x.research || {}); x.research.done = x.research.done || {};
    x.rush = Object.assign({ best: 0, dayKey: '', last: 0 }, x.rush || {});
    x.bossT = x.bossT || {}; x.traderBought = x.traderBought || {};
    return x;
  }

  const api = {
    ORDER_MIN_SEC, ORDER_MAX_SEC, genOrder, orderLabel, fmtClock, nextOrderDelay,
    RARITY, MANAGERS, mgrById, mgrBonus, cardsNeeded, MAX_MGR_LEVEL, chestCash, CHEST_COINS, drawCards, addCard, upgradeMgr,
    BRANCHES, NODES, nodeById, researchLogs, researchSec, researchBonus, researchState, startResearch, tickResearch,
    ISLANDS, ISLAND_ORDER, islandUnlocked, islandsFor, zoneWood,
    RUSH_SEC, isLumberRush, rushThresholds, rushMedal, RUSH_REWARD,
    BOSS_AREAS, bossHp, BOSS_RESPAWN_SEC, chestReward,
    TRADER_PERIOD, TRADER_STAY, traderSlot, traderDeals, VIP_MULT, vipChance,
    defaults, normalize, hash, rng,
  };
  if (typeof module !== 'undefined') module.exports = api; else root.TimberExtra = api;
})(typeof window !== 'undefined' ? window : globalThis);
