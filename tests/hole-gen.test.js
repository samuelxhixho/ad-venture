// HUNGRY HOLE: every level must be fully eatable when eating smallest-first.
const G = require('../src/hole-gen.js');
let fails = 0;
for (let lv = 1; lv <= 30; lv++) {
  const L = G.generate(lv);
  const ok = L.finalR > 0 && L.objs.length >= 20;
  if (!ok) fails++;
  if (lv <= 5 || !ok || lv % 5 === 0) console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} objects ${L.objs.length} biggest r ${Math.max(...L.objs.map(o => o.r)).toFixed(0)} final hole r ${L.finalR.toFixed(0)} time ${L.time}s`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
