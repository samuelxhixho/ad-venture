// TIMBER TYCOON meta layer: daily gift cycle, quests (deterministic per date), boosts, outfits, pets,
// decorations, side-game rewards and the reward math.
const M = require('../src/timber-meta.js');
const E = require('../src/timber-econ.js');
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); };

// daily gift: a 7-day cycle with growing rewards
{
  let r = M.advanceStreak('', '2026-12-17', 0);
  check('first ever visit: day 1, claimable', r.streak === 1 && r.claimable);
  r = M.advanceStreak('2026-12-17', '2026-12-17', 3);
  check('same day: nothing to claim', !r.claimable && r.streak === 3);
  r = M.advanceStreak('2026-12-17', '2026-12-18', 1);
  check('next day: streak continues', r.claimable && r.streak === 2);
  r = M.advanceStreak('2026-12-17', '2026-12-20', 5);
  check('missed days: streak restarts at day 1', r.claimable && r.streak === 1);
  r = M.advanceStreak('2026-12-31', '2027-01-01', 7);
  check('after day 7 the cycle wraps to day 1 (also across a year)', r.streak === 1 && r.claimable);
  const inc = 100;
  const g = [1, 2, 3, 4, 5, 6, 7].map(d => M.giftReward(d, inc));
  check('seven distinct gifts', g.length === 7 && new Set(g.map(x => x.label)).size === 7);
  check('gifts mix cash, coins and boosts', g.some(x => x.cash > 0) && g.some(x => x.coins > 0) && g.some(x => x.boost > 0));
  check('day 7 is the big one: coins, a boost and a cosmetic', g[6].coins >= 150 && g[6].boost >= 1 && g[6].cosmetic === 'hat_crown');
  check('rewards grow: day 4 cash beats day 1, day 5 coins beat day 2', g[3].cash > g[0].cash && g[4].coins > g[1].coins);
  check('cash gifts scale with income, never zero', M.giftReward(1, 1e6).cash > M.giftReward(1, 10).cash && M.giftReward(1, 0).cash > 0);
}

// daily quests: deterministic per date
{
  const ctx = { tier: 1, areas: 0, income: 50 };
  const a = M.questsFor('2026-12-17', ctx), b = M.questsFor('2026-12-17', ctx), c = M.questsFor('2026-12-18', ctx);
  check('3 quests a day', a.length === 3);
  check('same date gives the same quests', JSON.stringify(a) === JSON.stringify(b));
  let differs = false; for (let d = 1; d < 30; d++) if (JSON.stringify(M.questsFor('2026-12-' + (d < 10 ? '0' + d : d), ctx).map(q => q.type)) !== JSON.stringify(a.map(q => q.type))) differs = true;
  check('different dates give different quests', differs);
  check('the 3 quests are different types', new Set(a.map(q => q.type)).size === 3);
  let boatEarly = false, boatLate = false;
  for (let d = 1; d < 29; d++) { const k = '2027-01-' + (d < 10 ? '0' + d : d); if (M.questsFor(k, { tier: 0, areas: 0, income: 10 }).some(q => q.type === 'boat')) boatEarly = true; if (M.questsFor(k, { tier: 2, areas: 1, income: 10 }).some(q => q.type === 'boat')) boatLate = true; }
  check('boat quests only appear once the dock is open', !boatEarly && boatLate);
  check('targets scale with the shop tier', M.questTarget('logs', { tier: 3 }) > M.questTarget('logs', { tier: 0 }) && M.questTarget('customers', { tier: 3 }) > M.questTarget('customers', { tier: 0 }));
  check('quest rewards grow with quest number; the third gives a boost', a[2].reward.coins > a[0].reward.coins && a[2].reward.boost === 1 && a[0].reward.boost === 0);
  check('progress and completion', !M.questDone(a[0], {}) && M.questDone(a[0], { [a[0].type]: a[0].target }) && M.questFrac(a[0], { [a[0].type]: a[0].target / 2 }) === 0.5);
  check('every quest label mentions what to do', a.every(q => q.label.length > 4));
}

// boosts: tokens, 2 minutes, 2x
{
  const m = { tokens: 0, until: 0 }, t0 = 1e12;
  check('no boost without a token', !M.useBoost(m, t0) && !M.boostActive(m, t0));
  M.addTokens(m, 2);
  check('using a token starts 2 minutes of boost', M.useBoost(m, t0) && m.tokens === 1 && M.boostLeft(m, t0) === M.BOOST_SEC && M.moneyMult(m, t0 + 1000) === 2 && M.speedMult(m, t0 + 1000) === 2);
  check('boost ends on time', M.boostLeft(m, t0 + 119000) === 1 && !M.boostActive(m, t0 + 121000) && M.moneyMult(m, t0 + 121000) === 1);
  M.useBoost(m, t0 + 60000);
  check('a second token stacks the time', Math.round(M.boostLeft(m, t0 + 60000)) === 60 + 120 || Math.round(M.boostLeft(m, t0 + 60000)) === 180, String(M.boostLeft(m, t0 + 60000)));
  check('tokens are capped', M.addTokens({ tokens: 8 }, 50) === M.MAX_TOKENS);
}

// outfits
{
  check('at least 6 hats, 6 shirts, 5 axes', M.HATS.length >= 6 && M.SHIRTS.length >= 6 && M.AXES.length >= 5);
  check('3 pets: beaver, dog, owl', M.PETS.map(p => p.id).join() === 'beaver,dog,owl');
  const m = M.normalize({});
  check('free starter items are owned, paid ones are not', M.ownsItem(m, 'hat', 'cap') && M.ownsItem(m, 'shirt', 'plaid') && M.ownsItem(m, 'axe', 'iron') && !M.ownsItem(m, 'hat', 'wizard'));
  let r = M.buyItem(m, 10, 'hat', 'wizard');
  check('cannot buy without enough coins', !r.ok && r.coins === 10 && !M.ownsItem(m, 'hat', 'wizard'));
  r = M.buyItem(m, 500, 'hat', 'wizard');
  check('buying costs coins and unlocks the item', r.ok && r.coins === 500 - M.HATS.find(h => h.id === 'wizard').price && M.ownsItem(m, 'hat', 'wizard'));
  check('cannot buy it twice', !M.buyItem(m, 500, 'hat', 'wizard').ok);
  check('special items cannot be bought', !M.buyItem(m, 9999, 'axe', 'bolt').ok && !M.buyItem(m, 9999, 'hat', 'crown').ok);
  check('normalize fills defaults and keeps old data', M.normalize({ tokens: 3, outfit: { hat: 'cowboy' } }).outfit.shirt === 'plaid' && M.normalize({ tokens: 3 }).tokens === 3);
}

// decorations: more of them, more customers
{
  const s0 = E.initial(), s4 = Object.assign({}, s0, { decos: 4, tier: 1 }), s1 = Object.assign({}, s0, { tier: 1 });
  check('8 decoration spots, costs rise', M.DECOS.length === E.MAX_DECOS && E.cost('decos', 0) < E.cost('decos', 7) && Array.from({ length: 7 }, (x, i) => E.cost('decos', i) < E.cost('decos', i + 1)).every(Boolean));
  check('each decoration adds customers (+3%)', E.custRate(s4) > E.custRate(s1) && Math.abs(E.custRate(s4) / E.custRate(s1) - 1.12) < 1e-9);
  check('decorations unlock with the shop tier and cap at 8', !E.canBuy(s0, 'decos') && E.canBuy(s1, 'decos') && !E.canBuy(Object.assign({}, s1, { decos: 8 }), 'decos'));
  check('a new run keeps decorations and side perks', E.nextRun({ decos: 5, perkCarry: 3, perkSpeed: 0.1, perkIncome: 0.08 }, 10).decos === 5 && E.nextRun({ perkCarry: 3 }, 10).perkCarry === 3);
}

// side game rewards
{
  const modes = ['pin', 'runner', 'tower', 'doodle', 'sort', 'jam', 'merge', 'hole', 'rope', 'bolt', 'stack'];
  check('every side game has a reward', modes.every(md => M.SIDE_REWARDS.some(r => r.mode === md)) && M.SIDE_REWARDS.length === 11);
  const none = M.applyPerks(E.initial(), {}), all = M.applyPerks(E.initial(), Object.fromEntries(modes.map(m => [m, 1])));
  check('no side wins: no perks', none.perkCarry === 0 && none.perkIncome === 0 && none.perkSpeed === 0);
  check('Tower and Perfect Stack give carry, Gate Rush speed, Pin Rescue prices', all.perkCarry >= 7 && all.perkSpeed > 0 && all.perkIncome >= 0.08);
  check('perks really help: carry and speed', E.carryCap(all) > E.carryCap(none) && E.walkSpeed(all) > E.walkSpeed(none) && E.priceMult(all) > E.priceMult(none));
  const m = M.normalize({});
  const n1 = M.grantSideItems(m, { bolt: 1 }), n2 = M.grantSideItems(m, { bolt: 1 });
  check('Bolt Board unlocks the Golden Bolt Axe, once', n1 >= 1 && n2 === 0 && M.ownsItem(m, 'axe', 'bolt'));
  check('rewards unlock only after beating that game', !M.sideUnlocked(M.SIDE_REWARDS[0], { pin: 0 }) && M.sideUnlocked(M.SIDE_REWARDS[0], { pin: 1 }));
  check('side perks keep the economy sane', E.income(Object.assign(all, { tier: 3, workers: 5, plots: 4 }), true) < E.income(Object.assign({}, all, { perkCarry: 0, perkSpeed: 0, perkIncome: 0 }), true) * 2);
}

// day and night, weather, Winter Festival
{
  check('a day lasts 8 real minutes', M.DAY_CYCLE_SEC === 480 && Math.abs(M.todOf(480000) - 0) < 1e-9 && Math.abs(M.todOf(240000) - 0.5) < 1e-9 && M.todOf(-1000) >= 0);
  const N = []; for (let i = 0; i <= 480; i++) N.push(M.nightAmount(i / 480));
  check('night amount stays in 0..1 and covers day and night', N.every(v => v >= 0 && v <= 1) && Math.min(...N) === 0 && Math.max(...N) === 1);
  let jump = 0; for (let i = 1; i < N.length; i++) jump = Math.max(jump, Math.abs(N[i] - N[i - 1]));
  check('the cycle is smooth (no sudden jumps, also across midnight)', jump < 0.08 && Math.abs(M.nightAmount(0.9999) - M.nightAmount(0)) < 0.01, 'max step ' + jump.toFixed(3));
  const day = M.cycleLight(0.25), night = M.cycleLight(0.8), dusk = M.cycleLight(0.58);
  check('noon is bright and night is darker but readable', day.sunInt > night.sunInt && day.hemiInt >= night.hemiInt && night.hemiInt >= 0.6 && night.sunInt >= 0.8, `sun ${day.sunInt.toFixed(1)} -> ${night.sunInt.toFixed(1)}, fill ${night.hemiInt}`);
  check('dusk is warm (red above blue), night light is blue', dusk.sun[0] > dusk.sun[2] + 0.2 && night.sun[2] > night.sun[0] && day.bgTop[2] > day.bgTop[0]);
  check('sky gradient darkens at night', night.bgTop[2] < day.bgTop[2] + 0.5 && (night.bgTop[0] + night.bgTop[1] + night.bgTop[2]) < (day.bgTop[0] + day.bgTop[1] + day.bgTop[2]));
  check('cycle can be turned off (always day)', M.cycleLight(0.8, false).night === 0 && M.cycleLight(0.8, false).sunInt === M.cycleLight(0.2).sunInt);
  check('phases', M.phaseName(0.25) === 'day' && M.phaseName(0.8) === 'night' && M.phaseName(0.58) === 'dusk' && M.phaseName(0.98) === 'dawn');
  let wet = 0, n = 0, same = true, steps = 0, maxStep = 0, prev = 0;
  for (let t = 0; t < 6 * 3600 * 1000; t += 2000) { const a = M.rainAmount(t); n++; if (a > 0) wet++; if (a !== M.rainAmount(t)) same = false; if (t) maxStep = Math.max(maxStep, Math.abs(a - prev)); prev = a; }
  check('rain is occasional (5-30% of the time), deterministic, and fades in and out', wet / n > 0.05 && wet / n < 0.3 && same && maxStep < 0.5, (100 * wet / n).toFixed(1) + '% of time');
  check('rain amount is 0..1', Array.from({ length: 500 }, (_, i) => M.rainAmount(i * 7777)).every(v => v >= 0 && v <= 1));
  const d = (y, mo, da) => new Date(y, mo - 1, da, 12);
  check('Winter Festival: Dec 1 to Jan 6', M.isWinterFestival(d(2026, 12, 1)) && M.isWinterFestival(d(2026, 12, 25)) && M.isWinterFestival(d(2026, 12, 31)) && M.isWinterFestival(d(2027, 1, 1)) && M.isWinterFestival(d(2027, 1, 6)));
  check('Winter Festival is off the rest of the year', !M.isWinterFestival(d(2026, 11, 30)) && !M.isWinterFestival(d(2027, 1, 7)) && !M.isWinterFestival(d(2026, 7, 4)) && !M.isWinterFestival(d(2026, 6, 21)));
  check('festival items exist (Santa hat, scarf sweater)', M.HATS.some(h => h.id === 'santa' && h.festival) && M.SHIRTS.some(x => x.id === 'scarf' && x.festival));
  check('settings default to on and survive normalize', M.normalize({}).opts.cycle === true && M.normalize({ opts: { weather: false } }).opts.weather === false && M.normalize({ opts: { weather: false } }).opts.cycle === true);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
