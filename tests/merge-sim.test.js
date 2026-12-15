// MERGE ARMY: a simple greedy player (buy, merge pairs, swords in front) must win every level;
// an army that never merges should often lose (so merging matters).
const M = require('../src/merge-sim.js');
let fails = 0, unmergedWins = 0;
for (let lv = 1; lv <= 40; lv++) {
  const L = M.generate(lv);
  const mine = M.greedyArmy(L.budget);
  const B = M.simulate(mine, L.foe);
  const left = B.units.filter(u => u.alive && u.side === 'me').length;
  // no-merge army: as many level-1 swords as fit
  const flat = [];
  let money = L.budget, k = 0;
  while (flat.length < 15 && M.price('sword', k) <= money) { money -= M.price('sword', k); flat.push({ type: 'sword', lvl: 1, c: flat.length % 5, r: Math.floor(flat.length / 5) }); k++; }
  const B2 = M.simulate(flat, L.foe);
  if (B2.result === 'win') unmergedWins++;
  const ok = B.result === 'win';
  if (!ok) fails++;
  if (lv <= 8 || !ok || lv % 8 === 0)
    console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} budget ${L.budget} foes ${L.foe.length} (max lvl ${Math.max(...L.foe.map(f => f.lvl))}) greedy units ${mine.length} -> ${B.result} (${left} left, ${B.time.toFixed(1)}s) | no-merge ${B2.result}`);
}
console.log(`no-merge army won ${unmergedWins}/40`);
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
