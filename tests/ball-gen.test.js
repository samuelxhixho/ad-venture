// BALL SORT: every generated level must be solvable by the solver, not start sorted, with a sane par.
const G = require('../src/ball-gen.js');
let fails = 0;
for (let lv = 1; lv <= 40; lv++) {
  const t0 = Date.now();
  const L = G.generate(lv);
  let ok = !!L;
  let note = '';
  if (L) {
    const T = L.tubes.map(t => t.slice());
    for (const [a, b] of L.sol) { if (!G.canMove(T, a, b)) { ok = false; note = 'illegal move'; break; } T[b].push(T[a].pop()); }
    ok = ok && G.solved(T) && !G.solved(L.tubes) && L.par >= 3 && L.par <= 250 && Date.now() - t0 < 4000;
    ok = ok && L.tubes.every(t => t.length <= G.CAP) && L.hidden.every((h, i) => h.length === L.tubes[i].length);
  }
  if (!ok) fails++;
  if (lv <= 6 || !ok || lv % 5 === 0) console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} colors ${L && L.colors} tubes ${L && L.tubes.length} par ${L && L.par} ${Date.now() - t0}ms ${note}`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
