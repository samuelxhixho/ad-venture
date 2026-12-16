// TIMBER TYCOON round 4: orders (fair), managers and chests, research, islands, weekend Lumber Rush,
// boss trees, traveling trader and VIPs.
const X = require('../src/timber-extra.js');
const E = require('../src/timber-econ.js');
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); };

// ---- special orders ----
{
  const ctx = { tier: 2, products: [{ id: 'plank', unit: 5, rate: 0.6 }, { id: 'chair', unit: 30, rate: 0.4 }, { id: 'table', unit: 250, rate: 0.25 }] };
  let fair = true, secOk = true, paysMore = true, avail = true, a, many = new Set(), qtys = [];
  for (let i = 0; i < 400; i++) {
    const o = X.genOrder(i, ctx), p = ctx.products.find(q => q.id === o.product);
    many.add(o.product); qtys.push(o.qty);
    if (!p) avail = false;
    else {
      if (o.qty > Math.max(2, p.rate * o.sec * 0.5)) fair = false;
      if (o.reward.cash < o.qty * p.unit * 2.4) paysMore = false;
    }
    if (o.sec < X.ORDER_MIN_SEC || o.sec > X.ORDER_MAX_SEC || o.qty < 2 || o.qty > 12) secOk = false;
  }
  check('orders only ask for products you can make', avail && many.size >= 2);
  check('orders are fair: at most half of what the shop can make in the time', fair);
  check('countdowns 2.5-4 minutes, quantity 2-12', secOk && Math.min(...qtys) >= 2 && Math.max(...qtys) <= 12);
  check('orders pay a big premium (2.5-3.5x the normal sale)', paysMore);
  check('same seed, same order; different seed, different order', JSON.stringify(X.genOrder(5, ctx)) === JSON.stringify(X.genOrder(5, ctx)) && JSON.stringify(X.genOrder(5, ctx)) !== JSON.stringify(X.genOrder(6, ctx)));
  check('slow shops get small orders, never impossible ones', X.genOrder(3, { tier: 0, products: [{ id: 'plank', unit: 5, rate: 0.05 }] }).qty <= 4);
  check('clock format', X.fmtClock(185) === '3:05' && X.fmtClock(0) === '0:00' && X.fmtClock(9.2) === '0:10' && X.nextOrderDelay(1) >= 60 && X.nextOrderDelay(1) <= 110);
}

// ---- managers ----
{
  check('5 managers with rarities', X.MANAGERS.length === 5 && X.MANAGERS.every(m => X.RARITY[m.rarity] && m.name && m.desc));
  check('not hired = no bonus; level 1 = base x rarity', X.mgrBonus('forest', 0) === 0 && Math.abs(X.mgrBonus('forest', 1) - 0.10) < 1e-9 && Math.abs(X.mgrBonus('shop', 1) - 0.08 * 1.4) < 1e-9);
  check('levels raise the bonus, rarer managers hit harder', X.mgrBonus('forest', 5) > X.mgrBonus('forest', 2) && X.mgrBonus('dock', 1) > X.mgrBonus('mill', 1) && X.mgrBonus('cashier', 1) === 1);
  check('cards needed grow: 1 to hire, then 2, 4, 6...', X.cardsNeeded(0) === 1 && X.cardsNeeded(1) === 2 && X.cardsNeeded(2) === 4 && X.cardsNeeded(3) === 6);
  const st = { owned: {}, cards: {} };
  check('first card hires, duplicates become upgrade cards', X.addCard(st, 'mill') === 'hired' && st.owned.mill === 1 && X.addCard(st, 'mill') === 'card' && st.cards.mill === 1);
  check('upgrading needs enough duplicates and spends them', !X.upgradeMgr(st, 'mill') && (X.addCard(st, 'mill'), st.cards.mill === 2) && X.upgradeMgr(st, 'mill') && st.owned.mill === 2 && st.cards.mill === 0 && !X.upgradeMgr(st, 'forest'));
  let count = {}; for (let i = 0; i < 4000; i++) for (const id of X.drawCards(i, 1)) count[id] = (count[id] || 0) + 1;
  check('chests draw by rarity: common managers most, legendary rare', count.forest > count.shop && count.shop > count.dock && count.dock > count.cashier && count.cashier > 0, JSON.stringify(count));
  check('a chest gives the requested number of cards, deterministic', X.drawCards(9, 3).length === 3 && JSON.stringify(X.drawCards(9, 3)) === JSON.stringify(X.drawCards(9, 3)));
  check('chests cost more as the shop grows', X.chestCash(0) < X.chestCash(1) && X.chestCash(1) < X.chestCash(3) && X.CHEST_COINS > 0);
}

// ---- research ----
{
  check('15 nodes in 3 branches (Saws, Sales, Crew)', X.NODES.length === 15 && X.BRANCHES.map(b => b.id).join() === 'saws,sales,crew' && X.BRANCHES.every(b => b.nodes.length === 5));
  const costs = [0, 1, 2, 3, 4].map(X.researchLogs), secs = [0, 1, 2, 3, 4].map(X.researchSec);
  check('log costs and timers rise strictly along a branch', costs.every((c, i) => i === 0 || c > costs[i - 1]) && secs.every((c, i) => i === 0 || c > secs[i - 1]), costs.join('/') + ' logs, ' + secs.join('/') + ' s');
  const st = { done: {}, active: null };
  check('first node ready with enough logs; later ones locked', X.researchState(st, 'saws0', 100) === 'ready' && X.researchState(st, 'saws0', 5) === 'poor' && X.researchState(st, 'saws1', 999) === 'locked');
  const t0 = 1e12;
  check('starting spends the logs and runs a timer', X.startResearch(st, 'saws0', 100, t0) === X.nodeById('saws0').logs && st.active.until === t0 + X.nodeById('saws0').sec * 1000);
  check('only one research at a time', X.researchState(st, 'sales0', 999) === 'busy' && !X.startResearch(st, 'sales0', 999, t0));
  check('the timer finishes the node, which unlocks the next one', X.tickResearch(st, t0 + 1000) === null && X.tickResearch(st, t0 + 1e6) === 'saws0' && st.done.saws0 && X.researchState(st, 'saws1', 999) === 'ready');
  const all = {}; for (const n of X.NODES) all[n.id] = true;
  const b = X.researchBonus(all);
  check('bonus totals are sensible and nothing is free', X.researchBonus({}).mach === 0 && b.mach > 0.4 && b.price > 0.2 && b.cust > 0.1 && b.chop > 0.2 && b.walk > 0 && b.carry > 0 && b.mach + b.price + b.chop < 1.5, JSON.stringify(b));
  check('total research is affordable: all 15 nodes cost under ~10k logs', X.NODES.reduce((a, n) => a + n.logs, 0) < 10000, String(X.NODES.reduce((a, n) => a + n.logs, 0)));
}

// ---- islands ----
{
  check('home plus 3 islands, each with its own woods and one unique product', X.ISLAND_ORDER.length === 4 && ['tropical', 'autumn', 'volcano'].every(i => X.ISLANDS[i].product && X.ISLANDS[i].palette));
  check('islands unlock progressively by share count', X.islandsFor(0).join() === 'home' && X.islandsFor(5).join() === 'home,tropical' && X.islandsFor(15).join() === 'home,tropical,autumn' && X.islandsFor(99).length === 4);
  check('island wood tables match the economy', Object.keys(E.ISLAND_WOODS).every(k => JSON.stringify(E.ISLAND_WOODS[k]) === JSON.stringify(X.ISLANDS[k].woods)));
  check('island products match the economy', ['tropical', 'autumn', 'volcano'].every(i => { const p = E.PRODUCTS.find(q => q.id === X.ISLANDS[i].product.id); return p && p.island === i && p.price === X.ISLANDS[i].product.price; }));
  check('island woods are real woods', X.ISLAND_ORDER.every(i => X.ISLANDS[i].woods.filter(Boolean).every(w => E.WOODS[w])));
  check('later islands pay more', X.ISLANDS.tropical.product.price < X.ISLANDS.autumn.product.price && X.ISLANDS.autumn.product.price < X.ISLANDS.volcano.product.price);
}

// ---- Lumber Rush ----
{
  const d = (y, m, da) => new Date(y, m - 1, da, 12);
  check('Lumber Rush runs Saturday and Sunday (local date)', X.isLumberRush(d(2026, 12, 19)) && X.isLumberRush(d(2026, 12, 20)) && !X.isLumberRush(d(2026, 12, 21)) && !X.isLumberRush(d(2026, 12, 18)) && !X.isLumberRush(d(2026, 12, 17)));
  check('the run is 5 minutes', X.RUSH_SEC === 300);
  check('medals: none, bronze, silver, gold, thresholds rise', X.rushMedal(10, 0) === 'none' && X.rushMedal(120, 0) === 'bronze' && X.rushMedal(260, 0) === 'silver' && X.rushMedal(450, 0) === 'gold' && X.rushThresholds(3)[0] > X.rushThresholds(0)[0]);
  check('better medals pay more', X.RUSH_REWARD.gold.coins > X.RUSH_REWARD.silver.coins && X.RUSH_REWARD.silver.coins > X.RUSH_REWARD.bronze.coins && X.RUSH_REWARD.none.coins === 0);
}

// ---- boss trees ----
{
  const hp = (a, t, ax) => X.bossHp(a, t, ax);
  check('boss HP grows with the shop tier and axe', hp('forest', 3, 5) > hp('forest', 2, 5) && hp('forest', 2, 10) > hp('forest', 2, 0));
  check('later areas have tougher bosses', hp('forest', 3, 5) < hp('snow', 3, 5) && hp('snow', 3, 5) < hp('desert', 3, 5));
  const secs = (area, tier, axe, workers) => hp(area, tier, axe) * E.CHOP_SEC / E.axeMult(Object.assign(E.initial(), { axe })) / (1 + workers);
  const ok = X.BOSS_AREAS.every(a => { const t = a.id === 'forest' ? 2 : 3, ax = a.id === 'forest' ? 4 : 9; return secs(a.id, t, ax, 0) < 330 && secs(a.id, t, ax, 6) > 8; });
  check('a boss takes a real fight: under 5.5 min alone, over 8 s with a crew', ok, X.BOSS_AREAS.map(a => a.id + ' ' + Math.round(secs(a.id, a.id === 'forest' ? 2 : 3, a.id === 'forest' ? 4 : 9, 0)) + ' s').join(', '));
  check('bosses unlock after milestones', X.BOSS_AREAS[0].unlock({ tier: 2, areas: 0 }) && !X.BOSS_AREAS[0].unlock({ tier: 1, areas: 0 }) && !X.BOSS_AREAS[1].unlock({ tier: 3, areas: 1 }) && X.BOSS_AREAS[1].unlock({ tier: 3, areas: 2 }) && X.BOSS_AREAS[2].unlock({ tier: 3, areas: 3 }));
  let items = 0, pets = 0, cash = 0; for (let i = 0; i < 2000; i++) { const k = X.chestReward(i).kind; if (k === 'item') items++; else if (k === 'pet') pets++; else cash++; }
  check('boss chests: mostly cosmetics, sometimes a pet, sometimes cash', items > pets && cash > pets && pets > 0 && items > 800, `${items}/${pets}/${cash}`);
}

// ---- visitors ----
{
  let active = 0, n = 0, maxGap = 0, last = -1, stays = true;
  for (let t = 0; t < 4 * 3600; t += 5) { const s = X.traderSlot(t * 1000); n++; if (s.active) { active++; if (s.left > X.TRADER_STAY) stays = false; } }
  check('the trader is in town about 3 of every 7 minutes (a 3-minute stay)', active / n > 0.35 && active / n < 0.5 && stays, (100 * active / n).toFixed(0) + '%');
  const gaps = []; let wasActive = false, off = 0; for (let t = 0; t < 7200; t++) { const a = X.traderSlot(t * 1000).active; if (!a) off++; if (a && !wasActive && off) { gaps.push(off); off = 0; } wasActive = a; }
  check('the trader comes back regularly (never away longer than ~8 minutes)', Math.max(...gaps) <= 8 * 60 && gaps.length > 10, 'longest gap ' + Math.max(...gaps) + ' s');
  const dl = X.traderDeals(3, { income: 100 });
  check('3 rare deals, deterministic, paid in coins', dl.length === 3 && JSON.stringify(dl) === JSON.stringify(X.traderDeals(3, { income: 100 })) && dl.every(d => d.cost >= 20 && d.reward));
  check('deal rewards scale with income', X.traderDeals(3, { income: 1e6 })[0].reward.cash > dl[0].reward.cash * 100);
  check('VIPs: a few percent of customers, more with decorations, pay 10x', X.vipChance(0) === 0.05 && X.vipChance(8) > X.vipChance(0) && X.vipChance(99) <= 0.15 && X.VIP_MULT === 10);
}

// ---- saves ----
{
  const x = X.normalize({ order: { id: 1 } });
  check('round 4 data defaults and keeps old values', x.mgr.owned && x.research.done && x.rush.best === 0 && x.order.id === 1 && X.normalize(null).orderT > 0 && X.normalize({ mgr: { owned: { forest: 2 } } }).mgr.cards);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
