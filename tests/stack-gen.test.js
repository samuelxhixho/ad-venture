// PERFECT STACK: a perfect player must clear every level, a steady human (30ms timing noise)
// must clear all of them most of the time, and difficulty must not go down.
const G = require('../src/stack-gen.js');
const { U } = require('../src/util.js');
let fails = 0, prev = null;
for (let lv = 1; lv <= 40; lv++) {
  const L = G.params(lv);
  const rnd = U.rng(lv * 31 + 7);
  const perfect = G.simulate(L, 0, rnd).win;
  let wins = 0;
  const runs = 300;
  for (let i = 0; i < runs; i++) if (G.simulate(L, 0.03, rnd).win) wins++;
  const rate = wins / runs;
  const mono = !prev || (L.target >= prev.target && L.v0 >= prev.v0 && L.w0 <= prev.w0);
  const ok = perfect && rate >= 0.5 && mono && L.target >= 8;
  if (!ok) fails++;
  if (lv <= 5 || !ok || lv % 10 === 0) console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} blocks ${L.target} width ${L.w0} speed ${L.v0} steady-human clears ${(rate * 100).toFixed(0)}%`);
  prev = L;
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
