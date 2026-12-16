// PARKING ESCAPE: every level must be solvable, par must be the true optimum, difficulty must rise.
const G = require('../src/park-gen.js');
let fails = 0;
const t0 = Date.now();
const avg = [];
for (let lv = 1; lv <= 40; lv++) {
  const L = G.generate(lv);
  const sol = G.solve(L.cars);
  let ok = !!sol && sol.length === L.par && L.par >= 1;
  // replay the solution: every move must be a legal slide, and the hero must end at the exit
  if (ok) {
    let cars = L.cars;
    for (const m of sol) {
      const pos = G.toPos(cars), g = G.occupancy(cars, pos), [lo, hi] = G.range(cars, pos, g, m.car);
      if (m.to < lo || m.to > hi || m.to === pos[m.car]) { ok = false; break; }
      pos[m.car] = m.to;
      cars = G.withPos(cars, pos);
    }
    if (ok && !G.isGoal(G.toPos(cars))) ok = false;
  }
  // overlap check of the starting layout
  const cells = new Set();
  for (const c of L.cars) for (let k = 0; k < c.len; k++) {
    const key = (c.dir === 'h' ? c.y : c.y + k) * 6 + (c.dir === 'h' ? c.x + k : c.x);
    if (cells.has(key)) ok = false; cells.add(key);
  }
  const inBand = L.par >= Math.min(L.want, 12) - 3 && L.par <= L.want + 3;
  if (!inBand) ok = false;
  if (!ok) fails++;
  (avg[Math.floor((lv - 1) / 10)] = avg[Math.floor((lv - 1) / 10)] || []).push(L.par);
  if (lv <= 6 || !ok || lv % 5 === 0) console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} cars ${L.cars.length} par ${L.par} (target ${L.want})`);
}
const means = avg.map(a => a.reduce((x, y) => x + y, 0) / a.length);
console.log('mean par per 10 levels: ' + means.map(m => m.toFixed(1)).join(', '));
for (let i = 1; i < means.length; i++) if (means[i] <= means[i - 1]) { fails++; console.log('FAIL: difficulty does not rise'); }
const ms = Date.now() - t0;
console.log(`generated 40 levels in ${ms}ms`);
if (ms > 20000) fails++;
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
