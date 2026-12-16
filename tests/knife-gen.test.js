// KNIFE HIT: every level must be clearable with a 120 ms timing margin, with sloppy (+-100 ms) taps too;
// pre-placed knives never overlap; level 1 is gentle; random tapping loses most of the time from level 10 on.
const G = require('../src/knife-gen.js');
let fails = 0;
const bad = (lv, msg) => { fails++; console.log(`L${lv} FAIL ${msg}`); };
for (let lv = 1; lv <= 40; lv++) {
  const L = G.generate(lv);
  const plan = G.solve(L);
  if (!plan) { bad(lv, 'no plan with margin'); continue; }
  const sim = G.simulate(L, plan.times);
  if (sim.result !== 'win') bad(lv, 'plan loses: ' + JSON.stringify(sim));
  // sloppy player: each tap off by up to 100 ms, re-planned from the real board
  const rnd = G.rng(lv * 31 + 1);
  for (let k = 0; k < 6; k++) {
    const p = G.solve(L, { jitter: 0.1, rnd });
    if (!p || G.simulate(L, p.times).result !== 'win') { bad(lv, 'jittered plan fails'); break; }
  }
  for (let i = 0; i < L.pre.length; i++) for (let j = i + 1; j < L.pre.length; j++) {
    if (G.angDist(L.pre[i], L.pre[j]) < 2 * G.TOL + 0.2) bad(lv, 'pre-placed knives overlap');
  }
  if (L.boss !== (lv % 5 === 0)) bad(lv, 'boss flag');
  if (lv === 1 && !(L.n <= 5 && L.pre.length === 0 && L.pattern.type === 'const')) bad(lv, 'level 1 not gentle');
  if (lv >= 10) {
    const rnd2 = G.rng(lv * 977), tries = 200;
    let wins = 0;
    for (let k = 0; k < tries; k++) {
      let t = 0.5; const ts = [];
      for (let i = 0; i < L.n; i++) { ts.push(t); t += 0.3 + rnd2() * 0.9; }
      if (G.simulate(L, ts).result === 'win') wins++;
    }
    if (wins / tries >= 0.5) bad(lv, 'random tapping wins ' + wins + '/' + tries);
  }
  if (lv <= 5 || lv % 10 === 0) console.log(`L${lv} ok ${L.boss ? 'BOSS ' + L.name : ''} knives ${L.n} pre ${L.pre.length} apples ${L.apples.length} ${L.pattern.type} w=${L.pattern.w.toFixed(2)}`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
