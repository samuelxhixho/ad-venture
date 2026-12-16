// CROWD CLASH: every level 1..40 must be winnable by the optimal lane policy (beats rung 1, never the
// whole ladder), a naive "always the middle lane" player must do worse overall, and the DP must be exact
// (never beaten by random policies).
const G = require('../src/crowd-gen.js');
let fails = 0, sumBest = 0, sumNaive = 0, naiveWins = 0, n = 0;
const rnd = (() => { let a = 12345; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
for (let lv = 1; lv <= 40; lv++) {
  const L = G.generate(lv, 10);
  const best = G.bestCrowd(L);
  const naive = G.simulate(L, () => 1);
  const smart = G.simulate(L, i => best.path[i]);
  let randBest = 0;
  for (let k = 0; k < 150; k++) { const r = G.simulate(L, () => Math.floor(rnd() * 3)); randBest = Math.max(randBest, r.rungs); }
  const ok = best && best.rungs >= 1 && best.rungs < G.RUNGS && smart.rungs === best.rungs
    && naive.rungs <= best.rungs && randBest <= best.rungs && L.rows.length >= 11
    && L.rungs.every((e, i) => i === 0 || e > L.rungs[i - 1]);
  if (!ok) fails++;
  sumBest += best.rungs; n++;
  if (lv > 3) { sumNaive += naive.rungs; if (naive.win) naiveWins++; }
  if (lv <= 5 || !ok || lv % 10 === 0) console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} rows ${L.rows.length} best ${best.crowd} (${best.shape}) rungs ${best.rungs}/${G.RUNGS} naive ${naive.dead ? 'dead' : naive.crowd + ' ' + naive.rungs} stars ${G.stars(best.rungs)}`);
}
const avgBest = sumBest / n, avgNaive = sumNaive / 37;
console.log(`avg rungs best ${avgBest.toFixed(2)} naive(lv>3) ${avgNaive.toFixed(2)}`);
if (!(avgBest >= 2 && avgNaive < avgBest - 0.5)) { fails++; console.log('FAIL: smart play must clear a few rungs and beat the naive lane'); }
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
