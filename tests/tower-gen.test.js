// Checks POWER TOWER levels: each is solvable; from level 3 the naive orders fail.
const T = require('../src/tower-gen.js');
let fails = 0;
const fmt = r => ({ enemy: '', plus: '+', mult: 'x', minus: '-', div: '/' }[r.kind] + r.v + (r.boss ? 'B' : ''));
for (let lv = 1; lv <= 60; lv++) {
  const t0 = Date.now();
  const L = T.generate(lv);
  const s = T.solve(L), n = T.naive(L), g = T.greedy(L);
  const ok = s > 0 && (lv < 3 || (n < 0 && g < 0));
  if (!ok) fails++;
  if (lv <= 12 || !ok || lv % 10 === 0)
    console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} start ${L.start} solve ${s} naive ${n} greedy ${g} ${Date.now() - t0}ms | ${L.towers.map(t => t.map(fmt).join(' ')).join(' || ')}`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
