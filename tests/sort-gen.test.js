// COLOR SORT: every generated level must be solvable, and replaying the solution must sort it.
const G = require('../src/sort-gen.js');
let fails = 0;
for (let lv = 1; lv <= 40; lv++) {
  const t0 = Date.now();
  const L = G.generate(lv);
  const tubes = L.tubes.map(t => t.slice());
  let ok = !!L.sol;
  for (const [a, b] of L.sol || []) if (!G.pour(tubes, a, b)) { ok = false; break; }
  ok = ok && G.solved(tubes);
  if (!ok) fails++;
  if (lv <= 10 || !ok || lv % 5 === 0)
    console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} colors ${L.colors} tubes ${L.tubes.length} par ${L.par} ${Date.now() - t0}ms`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
