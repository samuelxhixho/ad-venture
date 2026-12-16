// TIMBER TYCOON meta layer, pure functions (so tests can check them): daily gift cycle, daily quests,
// boosts, pets, outfits, decorations and side-game rewards. The scene (timber.js) does the drawing and
// the bookkeeping; the rules and numbers live here.
'use strict';

(function (root) {
  const DAY_MS = 86400000;
  const BOOST_SEC = 120, BOOST_MONEY = 2, BOOST_SPEED = 2, MAX_TOKENS = 9;

  // ---------- dates ----------
  const pad = n => (n < 10 ? '0' : '') + n;
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function dayNum(key) { const p = key.split('-').map(Number); return Math.round(Date.UTC(p[0], p[1] - 1, p[2]) / DAY_MS); }
  function hash(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- daily gift: a 7-day cycle ----------
  // returns the streak day (1..7) you are on today and whether the gift can be taken
  function advanceStreak(lastKey, todayKey, streak) {
    if (!lastKey) return { streak: 1, claimable: true };
    const diff = dayNum(todayKey) - dayNum(lastKey);
    if (diff <= 0) return { streak: streak || 1, claimable: false };
    if (diff === 1) return { streak: ((streak || 0) % 7) + 1, claimable: true };
    return { streak: 1, claimable: true };
  }
  const GIFT_DAYS = [
    { day: 1, cashSec: 90, label: 'Pocket cash' }, { day: 2, coins: 30, label: '30 coins' }, { day: 3, boost: 1, label: '2x boost' },
    { day: 4, cashSec: 240, coins: 20, label: 'Cash and coins' }, { day: 5, coins: 80, label: '80 coins' }, { day: 6, boost: 2, cashSec: 120, label: 'Two boosts' },
    { day: 7, coins: 200, boost: 1, cosmetic: 'hat_crown', label: 'Golden Crown!' },
  ];
  function giftReward(day, income) {
    const g = GIFT_DAYS[(day - 1) % 7];
    return { day: g.day, label: g.label, cash: g.cashSec ? Math.max(50, Math.floor(income * g.cashSec)) : 0, coins: g.coins || 0, boost: g.boost || 0, cosmetic: g.cosmetic || null };
  }

  // ---------- daily quests (deterministic per date) ----------
  const QUEST_TYPES = [
    { id: 'logs', label: n => 'Chop ' + n + ' logs' },
    { id: 'customers', label: n => 'Serve ' + n + ' customers' },
    { id: 'cash', label: n => 'Earn $' + fmtNum(n) },
    { id: 'upgrades', label: n => 'Buy ' + n + ' upgrades' },
    { id: 'boat', label: n => (n > 1 ? 'Sell ' + n + ' boat loads' : 'Sell a boat load') },
    { id: 'golden', label: () => 'Chop a golden tree' },
  ];
  function fmtNum(n) { return n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : String(Math.round(n)); }
  function questTarget(type, ctx) {
    const t = ctx.tier || 0, round = (v, step) => Math.max(step, Math.round(v / step) * step);
    switch (type) {
      case 'logs': return round(60 * (1 + 0.8 * t), 10);
      case 'customers': return round(20 * (1 + 0.6 * t), 5);
      case 'cash': return round(Math.max(150, (ctx.income || 0) * 240), 50);
      case 'upgrades': return 3 + t;
      case 'boat': return 1 + Math.floor(t / 2);
      default: return 1;
    }
  }
  // ctx: { tier, areas, income }
  function questsFor(key, ctx) {
    const r = rng(hash('timber-quests-' + key));
    const pool = QUEST_TYPES.filter(q => q.id !== 'boat' || (ctx.areas || 0) >= 1);
    const picked = [];
    while (picked.length < 3) { const q = pool[Math.floor(r() * pool.length)]; if (picked.indexOf(q) < 0) picked.push(q); }
    const rewards = [{ coins: 15, cashSec: 90 }, { coins: 25, cashSec: 150 }, { coins: 40, cashSec: 240, boost: 1 }];
    return picked.map((q, i) => {
      const target = questTarget(q.id, ctx);
      return { idx: i, type: q.id, label: q.label(target), target, reward: { coins: rewards[i].coins, cash: Math.max(50, Math.floor((ctx.income || 0) * rewards[i].cashSec)), boost: rewards[i].boost || 0 } };
    });
  }
  const questDone = (q, progress) => (progress[q.type] || 0) >= q.target;
  const questFrac = (q, progress) => Math.min(1, (progress[q.type] || 0) / q.target);

  // ---------- boosts: tokens you activate for 2 minutes of 2x money and 2x speed ----------
  function addTokens(m, n) { m.tokens = Math.min(MAX_TOKENS, (m.tokens || 0) + n); return m.tokens; }
  function boostLeft(m, now) { return Math.max(0, ((m.until || 0) - now) / 1000); }
  function boostActive(m, now) { return boostLeft(m, now) > 0; }
  function useBoost(m, now) {
    if ((m.tokens || 0) < 1) return false;
    m.tokens--; m.until = Math.max(now, m.until || 0) + BOOST_SEC * 1000;
    return true;
  }
  const moneyMult = (m, now) => (boostActive(m, now) ? BOOST_MONEY : 1);
  const speedMult = (m, now) => (boostActive(m, now) ? BOOST_SPEED : 1);

  // ---------- pets ----------
  const PETS = [
    { id: 'beaver', name: 'Beaver', price: 120, need: 'Reach the Furniture Shop', unlock: c => c.tier >= 1, perk: 'Chops trees next to you' },
    { id: 'dog', name: 'Dog', price: 250, need: 'Build the Timber Store', unlock: c => c.tier >= 2, perk: 'Collects cash close by' },
    { id: 'owl', name: 'Owl', price: 350, need: 'Chop a golden tree', unlock: c => (c.goldCaught || 0) >= 1, perk: 'Spots golden trees early' },
  ];
  const PET_RADIUS = 170, BEAVER_SEC = 2.4, OWL_LEAD_SEC = 12, OWL_EXTRA_LIFE = 20;

  // ---------- outfits (bought with the main game's coins) ----------
  const HATS = [
    { id: 'cap', name: 'Blue Cap', price: 0, color: '#2b55d6', type: 'cap' }, { id: 'beanie', name: 'Red Beanie', price: 40, color: '#e0383e', type: 'beanie' },
    { id: 'hardhat', name: 'Hard Hat', price: 60, color: '#ffcf3d', type: 'helmet' }, { id: 'cowboy', name: 'Cowboy Hat', price: 90, color: '#8b5a2b', type: 'cowboy' },
    { id: 'viking', name: 'Viking Helm', price: 130, color: '#9aa8b8', type: 'viking' }, { id: 'wizard', name: 'Wizard Hat', price: 180, color: '#6d28d9', type: 'wizard' },
    { id: 'crown', name: 'Golden Crown', price: 0, color: '#ffd23f', type: 'crown', special: 'Day 7 gift' },
    { id: 'santa', name: 'Santa Hat', price: 80, color: '#d62828', type: 'santa', festival: true },
  ];
  const SHIRTS = [
    { id: 'plaid', name: 'Red Plaid', price: 0, color: '#e0383e', plaid: true }, { id: 'bluep', name: 'Blue Plaid', price: 30, color: '#2f6fe0', plaid: true },
    { id: 'green', name: 'Forest Green', price: 40, color: '#2f9e5a' }, { id: 'yellow', name: 'Sunny Yellow', price: 50, color: '#f5b82e' },
    { id: 'purple', name: 'Royal Purple', price: 70, color: '#7c4dd6' }, { id: 'black', name: 'Night Black', price: 90, color: '#2b2f3a' },
    { id: 'gold', name: 'Golden Tunic', price: 200, color: '#e6b422' }, { id: 'scarf', name: 'Scarf Sweater', price: 70, color: '#c0392b', scarf: true, festival: true },
  ];
  const AXES = [
    { id: 'iron', name: 'Iron Axe', price: 0, color: '#dfe6ee', glow: 0 }, { id: 'steel', name: 'Steel Axe', price: 60, color: '#a9c4e0', glow: 0 },
    { id: 'copper', name: 'Copper Axe', price: 90, color: '#e08a52', glow: 0 }, { id: 'ice', name: 'Ice Axe', price: 150, color: '#8fe3ff', glow: 0x2090c0 },
    { id: 'golden', name: 'Golden Axe', price: 220, color: '#ffd23f', glow: 0x8a6a00 }, { id: 'flame', name: 'Flame Axe', price: 300, color: '#ff6a2a', glow: 0xb03000 },
    { id: 'bolt', name: 'Golden Bolt Axe', price: 0, color: '#fff2a0', glow: 0xb09000, special: 'Bolt Board reward' },
  ];
  const itemKey = (cat, id) => cat + '_' + id;
  const CATS = { hat: HATS, shirt: SHIRTS, axe: AXES };
  const DEFAULT_OUTFIT = { hat: 'cap', shirt: 'plaid', axe: 'iron' };
  function ownsItem(m, cat, id) { const it = CATS[cat].find(x => x.id === id); return !!it && (it.price === 0 && !it.special || !!(m.owned && m.owned[itemKey(cat, id)])); }
  // buy with coins: returns { ok, coins }
  function buyItem(m, coins, cat, id) {
    const it = CATS[cat].find(x => x.id === id);
    if (!it || it.special || ownsItem(m, cat, id) || coins < it.price) return { ok: false, coins };
    m.owned = m.owned || {}; m.owned[itemKey(cat, id)] = true;
    return { ok: true, coins: coins - it.price };
  }
  function grant(m, cat, id) { m.owned = m.owned || {}; m.owned[itemKey(cat, id)] = true; }

  // ---------- decorations ----------
  const DECOS = [
    { id: 'bench', name: 'Bench' }, { id: 'lamp', name: 'Street lamp' }, { id: 'flowers', name: 'Flower bed' }, { id: 'bench', name: 'Bench' },
    { id: 'lamp', name: 'Street lamp' }, { id: 'flowers', name: 'Flower bed' }, { id: 'lamp', name: 'Street lamp' }, { id: 'statue', name: 'Lumberjack statue' },
  ];

  // ---------- side game rewards (unlocked when a side game is first beaten) ----------
  const SIDE_REWARDS = [
    { mode: 'pin', name: 'Pin Puller', desc: '+8% prices forever', perk: { income: 0.08 } },
    { mode: 'runner', name: 'Gate Runner', desc: 'Faster boots: +10% move speed', perk: { speed: 0.10 } },
    { mode: 'tower', name: 'Tower Crane', desc: 'Tower Crane upgrade: +3 carry', perk: { carry: 3 } },
    { mode: 'doodle', name: 'Ink Shirt', desc: 'Royal Purple shirt', item: ['shirt', 'purple'] },
    { mode: 'sort', name: 'Color Mixer', desc: 'Red Beanie hat', item: ['hat', 'beanie'] },
    { mode: 'jam', name: 'Valet Cap', desc: 'Hard Hat hat', item: ['hat', 'hardhat'] },
    { mode: 'merge', name: 'General Axe', desc: 'Steel Axe', item: ['axe', 'steel'] },
    { mode: 'hole', name: 'Black Hole Cloak', desc: 'Night Black shirt + 3% prices', item: ['shirt', 'black'], perk: { income: 0.03 } },
    { mode: 'rope', name: 'Rope Belt', desc: 'Copper Axe', item: ['axe', 'copper'] },
    { mode: 'bolt', name: 'Golden Bolt', desc: 'Golden Bolt Axe', item: ['axe', 'bolt'] },
    { mode: 'stack', name: 'Tower Crane+', desc: 'Perfect Stack: +4 carry', perk: { carry: 4 } },
  ];
  // best = Save.data.best (highest cleared level per mode)
  function sideUnlocked(r, best) { return ((best && best[r.mode]) || 0) >= 1; }
  function applyPerks(s, best) {
    let carry = 0, speed = 0, income = 0;
    for (const r of SIDE_REWARDS) if (r.perk && sideUnlocked(r, best)) { carry += r.perk.carry || 0; speed += r.perk.speed || 0; income += r.perk.income || 0; }
    s.perkCarry = carry; s.perkSpeed = speed; s.perkIncome = income;
    return s;
  }
  // items unlocked by beating side games (granted once)
  function grantSideItems(m, best) {
    let n = 0;
    for (const r of SIDE_REWARDS) if (r.item && sideUnlocked(r, best) && !ownsItem(m, r.item[0], r.item[1])) { grant(m, r.item[0], r.item[1]); n++; }
    return n;
  }

  // ---------- day and night (8 real minutes per day), weather, winter festival ----------
  const DAY_CYCLE_SEC = 480;
  const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
  const ss = (a, b, x) => { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const hex3 = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  function todOf(ms, offsetSec) { return ((((ms / 1000) + (offsetSec || 0)) % DAY_CYCLE_SEC) + DAY_CYCLE_SEC) % DAY_CYCLE_SEC / DAY_CYCLE_SEC; }
  // 0..1 darkness: bright morning/day, dusk 0.52-0.68, night, dawn 0.92-1
  function nightAmount(tod) { return ss(0.52, 0.68, tod) * (1 - ss(0.92, 1.0, tod)); }
  function warmAmount(tod) { return Math.max(ss(0.44, 0.58, tod) * (1 - ss(0.58, 0.7, tod)), 0.8 * ss(0.9, 0.96, tod) * (1 - ss(0.96, 1.0, tod))); }
  // lighting for a time of day: colours are [r,g,b] 0..1. Night stays readable: moonlight and a strong sky fill.
  function cycleLight(tod, enabled) {
    if (enabled === false) tod = 0.2;
    const night = nightAmount(tod), warm = warmAmount(tod);
    let sun = mix3(hex3('#ffe0a0'), hex3('#8fa8ff'), night);
    sun = mix3(sun, hex3('#ff9a5a'), warm * (1 - night) * 0.9);
    const sunInt = lerp(3.3, 1.15, night) * lerp(1, 0.8, warm);
    let sky = mix3(hex3('#d8e8ff'), hex3('#5a6cc0'), night); sky = mix3(sky, hex3('#ffc9a0'), warm * 0.6 * (1 - night));
    let ground = mix3(hex3('#9a90e8'), hex3('#3a4890'), night);
    const hemiInt = lerp(1.1, 0.85, night);
    let bgTop = mix3(hex3('#6fc3ff'), hex3('#1a2a66'), night); bgTop = mix3(bgTop, hex3('#ff9a6a'), warm * 0.8 * (1 - night));
    let bgBot = mix3(hex3('#f4fbff'), hex3('#3c4c90'), night); bgBot = mix3(bgBot, hex3('#ffd2a0'), warm * 0.8 * (1 - night));
    const ang = tod < 0.6 ? lerp(0.35, 2.8, tod / 0.6) : 2.8; // sun swings across the sky, then the moon takes over
    return { night, warm, sun, sunInt, sky, ground, hemiInt, bgTop, bgBot, sunAngle: ang, exposure: lerp(1.2, 1.35, night) };
  }
  function phaseName(tod) { const n = nightAmount(tod), w = warmAmount(tod); return n > 0.6 ? 'night' : w > 0.35 ? (tod > 0.9 ? 'dawn' : 'dusk') : 'day'; }
  // rain: deterministic 5-minute slots, ~25% of slots have a 70-100 s shower; ramps in and out over 10 s
  function rainAmount(ms) {
    const sec = ms / 1000, slot = Math.floor(sec / 300), h1 = hash('rain-' + slot) / 4294967296, h2 = hash('rain2-' + slot) / 4294967296;
    if (h1 > 0.25) return 0;
    const t = sec - slot * 300, start = 30 + h2 * 150, len = 70 + h1 * 120;
    return ss(start, start + 10, t) * (1 - ss(start + len - 10, start + len, t));
  }
  // the Winter Festival: December 1st to January 6th
  function isWinterFestival(date) { date = date || new Date(); const mo = date.getMonth(), d = date.getDate(); return mo === 11 || (mo === 0 && d <= 6); }

  // ---------- one object holding the player's meta progress (saved as d.m) ----------
  function defaults() {
    return { v: 1, dayKey: '', streak: 0, giftKey: '', qkey: '', qp: {}, qclaim: {}, tokens: 0, until: 0, pets: {}, pet: null, owned: {}, outfit: Object.assign({}, DEFAULT_OUTFIT), goldCaught: 0, wins: 0, stats: { logs: 0, customers: 0 }, opts: { cycle: true, weather: true, festival: true } };
  }
  function normalize(m) {
    const d = defaults();
    m = Object.assign(d, m || {});
    m.outfit = Object.assign({}, DEFAULT_OUTFIT, m.outfit || {});
    m.opts = Object.assign({ cycle: true, weather: true, festival: true }, m.opts || {});
    m.qp = m.qp || {}; m.qclaim = m.qclaim || {}; m.pets = m.pets || {}; m.owned = m.owned || {};
    return m;
  }

  const api = {
    BOOST_SEC, BOOST_MONEY, BOOST_SPEED, MAX_TOKENS, GIFT_DAYS, QUEST_TYPES, PETS, HATS, SHIRTS, AXES, CATS, DECOS, SIDE_REWARDS, DEFAULT_OUTFIT, PET_RADIUS, BEAVER_SEC, OWL_LEAD_SEC, OWL_EXTRA_LIFE,
    DAY_CYCLE_SEC, todOf, nightAmount, warmAmount, cycleLight, phaseName, rainAmount, isWinterFestival,
    dayKey, dayNum, advanceStreak, giftReward, questsFor, questTarget, questDone, questFrac,
    addTokens, boostLeft, boostActive, useBoost, moneyMult, speedMult,
    ownsItem, buyItem, grant, itemKey, sideUnlocked, applyPerks, grantSideItems, defaults, normalize,
  };
  if (typeof module !== 'undefined') module.exports = api; else root.TimberMeta = api;
})(typeof window !== 'undefined' ? window : globalThis);
