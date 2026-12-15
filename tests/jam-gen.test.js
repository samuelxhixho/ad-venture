// JAM BUSTER: every generated level must be clearable; difficulty (rounds) should grow.
const G = require('../src/jam-gen.js');
let fails = 0;
for (let lv = 1; lv <= 40; lv++) {
  const t0 = Date.now();
  const L = G.generate(lv);
  const d = G.solveDepth(L);
  const ok = d > 0 && L.cars.length >= 4;
  if (!ok) fails++;
  if (lv <= 10 || !ok || lv % 5 === 0) console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} grid ${L.w}x${L.h} cars ${L.cars.length} rounds ${d} ${Date.now() - t0}ms`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
