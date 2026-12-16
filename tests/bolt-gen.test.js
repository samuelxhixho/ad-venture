// BOLT BOARD: every generated level must be solvable by the solver (tray of 5), with growing size.
const G = require('../src/bolt-gen.js');
let fails = 0, prevBolts = 0;
for (let lv = 1; lv <= 40; lv++) {
  const t0 = Date.now();
  const L = G.generate(lv);
  const sol = L && L.sol;
  const triples = L ? L.bolts.every(b => L.bolts.filter(x => x.color === b.color).length % 3 === 0) : false;
  const ok = !!sol && sol.length === L.bolts.length && triples && L.bolts.length >= prevBolts;
  if (L) prevBolts = L.bolts.length;
  if (!ok) fails++;
  if (lv <= 8 || !ok || lv % 5 === 0) console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} plates ${L && L.plates.length} bolts ${L && L.bolts.length} colors ${L && L.colors} luck ${L ? G.randomWinRate(L, 60, 1).toFixed(2) : '-'} careful ${L ? G.smartWinRate(L, 60, 1).toFixed(2) : '-'} ${Date.now() - t0}ms`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
