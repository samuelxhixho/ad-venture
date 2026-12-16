// TIMBER TYCOON economy: costs rise, offline earnings are capped, a simulated player reaches every tier, area,
// wood, product and vehicle with no dead end, and "Sell the Company" (prestige) makes the next run faster.
const E = require('../src/timber-econ.js');
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); };

// 1. costs rise strictly (and geometrically for the repeatable upgrades)
for (const k of E.KINDS) {
  let strict = true, grows = true;
  const fixed = ['bench', 'joinery', 'boatyard', 'builder', 'hauler', 'dockworker', 'vehicle', 'areas'].includes(k);
  for (let l = 0; l < (fixed ? 2 : 60); l++) {
    const a = E.cost(k, l), b = E.cost(k, l + 1);
    if (!(b >= a)) strict = false;
    if (!fixed && !(b > a)) strict = false;
    if (!fixed && l >= 3 && b / a < 1.2) grows = false;
  }
  check('cost rises: ' + k, strict && grows);
}
check('vehicle and area prices rise per level', E.cost('vehicle', 0) < E.cost('vehicle', 1) && E.cost('vehicle', 1) < E.cost('vehicle', 2) && E.cost('areas', 0) < E.cost('areas', 1) && E.cost('areas', 1) < E.cost('areas', 2));
check('tier costs rise', E.TIERS.every((t, i) => i === 0 || t.cost > E.TIERS[i - 1].cost));
check('product prices rise', E.PRODUCTS.every((p, i) => i === 0 || p.price > E.PRODUCTS[i - 1].price));
check('wood values: harder woods are worth more, need a higher axe', E.WOODS.birch.val > E.WOODS.oak.val && E.WOODS.cherry.val > E.WOODS.birch.val && E.WOODS.golden.val > E.WOODS.cherry.val && E.WOODS.birch.axe > E.WOODS.oak.axe && E.WOODS.cherry.axe > E.WOODS.birch.axe && E.WOODS.golden.axe > E.WOODS.cherry.axe && E.WOODS.redwood.hp > E.WOODS.oak.hp);

// 2. every upgrade raises (or keeps) income from a mid-game state
{
  let s = E.initial();
  for (let i = 0; i < 6; i++) s = E.apply(s, 'workers');
  s = E.apply(s, 'plots'); s = E.apply(s, 'plots'); s.tier = 3;
  const base = E.income(s, true);
  const bad = E.KINDS.filter(k => E.canBuy(s, k) && !(E.income(E.apply(s, k), true) >= base));
  check('no upgrade lowers income', bad.length === 0, bad.join(','));
}

// 3. offline earnings: capped, zero without workers, never negative
{
  let s = E.initial();
  for (let i = 0; i < 4; i++) s = E.apply(s, 'workers');
  const cap = E.offlineCapSec(s);
  const atCap = E.offline(s, cap), way = E.offline(s, cap * 100), neg = E.offline(s, -500);
  check('offline cap holds', atCap === way && atCap > 0, `at cap ${atCap}, 100x cap ${way}`);
  check('offline never negative', neg === 0 && E.offline(s, NaN) === 0);
  check('offline below cap scales', E.offline(s, cap / 2) < atCap);
  check('offline needs workers', E.offline(E.initial(), 3600) === 0);
  check('offline cap grows with tier', E.offlineCapSec(Object.assign({}, s, { tier: 3 })) > cap);
  check('offline less than active income', E.offline(s, 600) <= E.income(s, true) * 600);
}

// 4. the simulated player: tiers, areas, machines, vehicles; no dead end
const run = E.simulate(8 * 3600);
{
  const mins = run.reached.map(x => x === undefined ? null : x / 60);
  const limit = [0, 8, 25, 45];
  check('simulated player reaches every tier', E.TIERS.every((t, i) => mins[i] !== null && mins[i] <= limit[i]), 'minutes: ' + mins.map(m => m === null ? 'never' : m.toFixed(1)).join(' / '));
  check('factory comes at about 25-30 minutes', mins[3] >= 20 && mins[3] <= 38, mins[3] && mins[3].toFixed(1) + ' min');
  check('tiers come in order', mins.every((m, i) => i === 0 || m > mins[i - 1]));
  check('no dead end (income and a buy always available)', run.deadMax === 0 && E.income(E.initial(), true) > 0);
  const st = run.state;
  check('all three new areas get opened', st.areas === 3, 'areas at min ' + run.areaAt.slice(1).map(x => x && (x / 60).toFixed(0)).join('/'));
  check('every machine is built (bench, joinery, boatyard, builder)', st.bench && st.joinery && st.boatyard && st.builder);
  check('a vehicle is bought', st.vehicle >= 1, 'vehicle ' + st.vehicle);
  check('every wood can be cut by the end (oak..redwood)', E.ISLAND_WOODS.home.filter(Boolean).every(id => E.woodOpen(st, id)), 'axe ' + st.axe);
  check('all six products are on sale', E.availableProducts(st).length === 6);
  check('the new content takes hours, not minutes', run.areaAt[3] / 3600 >= 1.5, 'last area at ' + (run.areaAt[3] / 3600).toFixed(1) + ' h');
}
// a lazy player who only ever buys the cheapest upgrade still gets to the factory
{
  const s = E.initial(); let cash = 0, t = 0, tier3 = null;
  for (; t < 8 * 3600 && tier3 === null; t++) {
    cash += E.income(s, true);
    for (let g = 0; g < 30; g++) {
      if (s.tier < 3 && cash >= E.tierCost(s)) { cash -= E.tierCost(s); s.tier++; if (s.tier === 3) tier3 = t; continue; }
      let cheapest = null;
      for (const k of E.KINDS) if (E.canBuy(s, k) && (!cheapest || E.upgradeCost(s, k) < E.upgradeCost(s, cheapest))) cheapest = k;
      if (cheapest && cash >= E.upgradeCost(s, cheapest)) { cash -= E.upgradeCost(s, cheapest); Object.assign(s, E.apply(s, cheapest)); } else break;
    }
  }
  check('cheapest-first player reaches the factory within 6 hours', tier3 !== null && tier3 <= 6 * 3600, tier3 === null ? 'never' : (tier3 / 60).toFixed(0) + ' min');
}

// 4b. the physical loop, step by step: chop -> carry -> process -> sell -> collect (player only, no upgrades)
{
  const s = E.initial(), dt = 0.1;
  let cash = 0, carry = 0, mill = 0, shelf = 0, cust = 0, t = 0, st = 'chop', timer = 0, firstUnlock = null, sold = 0, pile = 0, procT = 0;
  const cap = E.carryCap(s), per = E.CHOP_SEC / E.axeMult(s), trip = E.WALK_DIST / E.walkSpeed(s), plank = E.PRODUCTS[0];
  for (; t < 300; t += dt) {
    timer += dt;
    if (st === 'chop' && timer >= per) { timer = 0; carry++; if (carry >= cap) st = 'walk'; }
    else if (st === 'walk' && timer >= trip) { timer = 0; st = 'drop'; }
    else if (st === 'drop' && timer >= 0.09) { timer = 0; if (carry > 0) { carry--; mill++; } else st = 'back'; }
    else if (st === 'back' && timer >= trip) { timer = 0; st = 'chop'; }
    procT += dt;
    if (procT >= 1 / E.procRate(s) && mill >= plank.lpi && shelf < 10) { procT = 0; mill -= plank.lpi; shelf++; }
    cust += E.custRate(s) * dt;
    if (cust >= 1 && shelf >= 1) { cust -= 1; shelf--; pile += plank.price; sold++; }
    if (st === 'drop' && pile > 0) { cash += pile; pile = 0; }
    if (firstUnlock === null && cash >= E.upgradeCost(s, 'workers')) firstUnlock = t;
  }
  check('physical loop: chopping alone earns cash and sells goods', sold > 10 && cash > 0, `sold ${sold}, cash ${cash.toFixed(0)}`);
  check('physical loop: first lumberjack tile affordable within 2 minutes', firstUnlock !== null && firstUnlock <= 120, firstUnlock === null ? 'never' : firstUnlock.toFixed(0) + ' s');
}
// unlock order of the simulated player
{
  const first = {};
  for (const e of run.log) if (first[e.kind] === undefined) first[e.kind] = e.t;
  check('first purchase within 60 s', run.log.length > 0 && run.log[0].t <= 60, run.log[0] && run.log[0].kind + ' at ' + run.log[0].t + ' s');
  check('workers hired before the store is built', first.workers !== undefined && first.workers < run.reached[2]);
  check('every forest opens', run.state.plots === E.MAX_PLOTS);
  check('extra sawmills get bought', run.state.mach >= 2);
  check('the bench comes before the joinery, the joinery before the builder', first.bench < first.joinery && first.joinery < first.builder);
}
// each new thing is gated: nothing buyable out of order
{
  const s = E.initial();
  check('gating: no joinery/boatyard/builder at the start', !E.canBuy(s, 'joinery') && !E.canBuy(s, 'boatyard') && !E.canBuy(s, 'builder') && !E.canBuy(s, 'areas') && !E.canBuy(s, 'hauler'));
  check('gating: the bench needs the shop tier', !E.canBuy(s, 'bench') && E.canBuy(Object.assign({}, s, { tier: 1 }), 'bench'));
  check('gating: boats need the dock area and the boatyard', !E.productAvailable(Object.assign({}, s, { tier: 3 }), E.PRODUCTS.find(p => p.id === 'boat')) && E.productAvailable(Object.assign({}, s, { tier: 3, boatyard: 1 }), E.PRODUCTS.find(p => p.id === 'boat')));
  check('woods are gated by axe level and area', !E.woodOpen(s, 'birch') && !E.woodOpen(Object.assign({}, s, { plots: 2 }), 'birch') && E.woodOpen(Object.assign({}, s, { plots: 2, axe: 2 }), 'birch') && !E.woodOpen(Object.assign({}, s, { axe: 20 }), 'pine') && E.woodOpen(Object.assign({}, s, { axe: 20, areas: 2 }), 'pine'));
  check('a vehicle raises the player carry a lot, not the workers', E.carryCap(Object.assign({}, s, { vehicle: 3 })) >= E.carryCap(s) + 25 && E.baseCarry(Object.assign({}, s, { vehicle: 3 })) === E.baseCarry(s));
  check('the hauling truck makes workers faster', E.workerRate(Object.assign({}, s, { hauler: 1 })) > E.workerRate(s) * 1.5);
  check('better wood raises income', E.income(Object.assign(E.initial(), { workers: 3, plots: 2, axe: 3 }), true) > E.income(Object.assign(E.initial(), { workers: 3, plots: 2, axe: 1 }), true));
}

// 5. prestige: Sell the Company
{
  const factory = Object.assign({}, run.state, { tier: 3 });
  check('prestige needs the factory and enough progress', !E.canPrestige(Object.assign({}, factory, { tier: 2 }), 1e12) && !E.canPrestige(factory, 1e6) && E.canPrestige(factory, E.PRESTIGE_MIN_LIFE));
  let prev = -1, mono = true;
  for (const life of [3e9, 6e9, 1.2e10, 5e10, 3e11, 1e13]) { const r = E.sharesFor(life); if (r < prev) mono = false; prev = r; }
  check('shares grow with progress', mono && E.sharesFor(1e13) > E.sharesFor(1e10) && E.sharesFor(1e10) > E.sharesFor(3e9) && E.sharesFor(3e9) >= 8, `3e9 -> ${E.sharesFor(3e9)}, 1e10 -> ${E.sharesFor(1e10)}, 1e13 -> ${E.sharesFor(1e13)}`);
  check('no shares below the threshold', E.sharesFor(1e6) === 0 && E.prestigeReward(factory, 1e6) === 0);
  const shares = E.sharesFor(run.life);
  const a = E.simulate(2 * 3600, { shares: 0 }), b = E.simulate(2 * 3600, { shares });
  const fa = a.reached[3], fb = b.reached[3];
  check('a second run is meaningfully faster to the factory', fb && fa && fb <= fa * 0.75, `run 1 ${fa && (fa / 60).toFixed(1)} min, run 2 (${shares} shares) ${fb && (fb / 60).toFixed(1)} min`);
  check('perks scale with shares and start the run ahead', E.perks(40).startCash > E.perks(8).startCash && E.perks(40).startAxe >= E.perks(8).startAxe && E.initial(40).axe === E.perks(40).startAxe && E.initial(40).shares === 40);
  check('shares raise income', E.income(Object.assign({}, factory, { shares: 20 }), true) > E.income(factory, true) * 1.5);
  check('a fresh run has no dead end', E.income(E.initial(shares), true) > 0 && b.deadMax === 0);
}

// 6. old saves migrate without losing progress
{
  const old = { axe: 5, workers: 3, carry: 2, speed: 1, plots: 3, tier: 2, cust: 4, price: 6, mach: 2, cashier: 1 };
  const m = E.migrate(old);
  check('v2 save migrates: kept values, new fields defaulted', m.axe === 5 && m.tier === 2 && m.plots === 3 && m.mach === 2 && m.cashier === 1 && m.areas === 0 && m.bench === 0 && m.vehicle === 0 && m.shares === 0);
  check('migrated state still earns', E.income(m, true) > 0);
}

// 7. goals and side-game bonus
{
  const g = E.nextGoal(E.initial(), 0, {});
  check('a next goal always exists at the start', !!g && g.cost > 0, g && g.label);
  const late = Object.assign(E.initial(), { tier: 3, workers: 12, plots: 4, areas: 3 });
  check('side bonus at least 25 and grows', E.sideBonus(E.initial()) >= 25 && E.sideBonus(late) > E.sideBonus(E.initial()));
  check('fmt', E.fmt(999) === '999' && E.fmt(12345) === '12.3K' && E.fmt(2.5e6) === '2.5M' && E.fmt(3e12) === '3T');
}

// 8. round 4: research, lab, islands
{
  const s0 = Object.assign(E.initial(), { tier: 3, workers: 4, plots: 4 });
  const base = E.income(s0, true);
  const withRes = Object.assign({}, s0, { resPrice: 0.3, resCust: 0.3, resChop: 0.3, resMach: 0.3, resWalk: 0.1, resCarry: 4 });
  check('research raises income', E.income(withRes, true) > base * 1.2, `${base.toFixed(0)} -> ${E.income(withRes, true).toFixed(0)}`);
  check('each research stat does something', E.priceMult(Object.assign({}, s0, { resPrice: 0.5 })) > E.priceMult(s0) && E.custRate(Object.assign({}, s0, { resCust: 0.5 })) > E.custRate(s0) && E.walkSpeed(Object.assign({}, s0, { resWalk: 0.5 })) > E.walkSpeed(s0) && E.baseCarry(Object.assign({}, s0, { resCarry: 5 })) === E.baseCarry(s0) + 5 && E.procOf(Object.assign({}, s0, { resMach: 0.5 }), E.PRODUCTS[0]) > E.procOf(s0, E.PRODUCTS[0]) && E.workerRate(Object.assign({}, s0, { resChop: 0.5 })) > E.workerRate(s0));
  const keep = E.nextRun(Object.assign({}, s0, withRes, { lab: 1, decos: 2 }), 10, 'tropical');
  check('research and the lab survive Sell the Company; the island changes', keep.resPrice === 0.3 && keep.resCarry === 4 && keep.lab === 1 && keep.decos === 2 && keep.island === 'tropical' && keep.tier === 0 && keep.iwork === 0);
  check('the lab needs the store tier and is a one-off', !E.canBuy(Object.assign({}, s0, { tier: 1 }), 'lab') && E.canBuy(s0, 'lab') && !E.canBuy(Object.assign({}, s0, { lab: 1 }), 'lab'));
  check('the island workshop only on an island', !E.canBuy(s0, 'iwork') && E.canBuy(Object.assign({}, s0, { island: 'volcano' }), 'iwork'));
  const isl = Object.assign({}, s0, { island: 'tropical', areas: 3, axe: 10 });
  check('island products appear only on their island and with the workshop', !E.productAvailable(isl, E.PRODUCTS.find(p => p.id === 'surfboard')) && E.productAvailable(Object.assign({}, isl, { iwork: 1 }), E.PRODUCTS.find(p => p.id === 'surfboard')) && !E.productAvailable(Object.assign({}, isl, { iwork: 1 }), E.PRODUCTS.find(p => p.id === 'totem')));
  check('island woods open by area and axe', E.woodOpen(isl, 'coconut') && E.woodOpen(isl, 'palm') && !E.woodOpen(Object.assign({}, isl, { axe: 1, plots: 4 }), 'palm') && !E.woodOpen(isl, 'oak') && !E.woodOpen(Object.assign({}, s0, { island: 'volcano', axe: 0 }), 'obsidian'));
  check('every island can be played from scratch (income above zero, a goal exists)', ['home', 'tropical', 'autumn', 'volcano'].every(i => { const f = E.initial(8, i); return E.income(f, true) > 0 && !!E.nextGoal(f, 0, {}); }));
  const iw = Object.assign({}, s0, { island: 'volcano', iwork: 1, areas: 3, axe: 20, workers: 8 });
  check('an island product earns more than the home line', E.income(iw, true) > E.income(Object.assign({}, iw, { iwork: 0 }), true));
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
