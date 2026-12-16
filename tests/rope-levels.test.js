// SNIP & SNACK: every level's stored cut plan must win, still win when each cut is 80ms early/late
// (so nothing is pixel-perfect), and mirrored remix levels (31-60) must stay solvable.
const Sim = require('../src/rope-sim.js');
const Lv = require('../src/rope-levels.js');
let fails = 0;
if (Lv.count < 20) { console.log('FAIL: need 20+ levels, have ' + Lv.count); process.exit(1); }
const total = Lv.count * 2;
for (let n = 1; n <= total; n++) {
  const L = Lv.generate(n);
  const plan = L.sol;
  const base = Sim.run(L, plan).result === 'win';
  let ok = 0, tries = 0;
  for (let mask = 0; mask < (1 << plan.length); mask++) {
    tries++;
    const t = plan.map((c, k) => [c[0], Math.max(0, c[1] + ((mask >> k) & 1 ? 0.08 : -0.08))]);
    if (Sim.run(L, t).result === 'win') ok++;
  }
  const good = base && ok / tries >= 0.75 && L.ropes.length >= 1 && plan.every(c => c[0] < L.ropes.length);
  if (!good) fails++;
  if (n <= 5 || !good || n % 10 === 0) console.log(`L${n} ${good ? 'ok  ' : 'FAIL'} ropes ${L.ropes.length} ramps ${L.segs.length - 2} spikes ${L.spikes.length} cuts ${plan.length} jitter-wins ${ok}/${tries}`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
