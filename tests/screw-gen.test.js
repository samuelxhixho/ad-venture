// SCREW PUZZLE: every level must be solvable (replayed move by move with the rules), deterministic, inside the board,
// and a fixed "lowest id first" tap order must deadlock on most harder levels (so ordering matters).
const G = require('../src/screw-gen.js');
const BG = require('../src/bolt-gen.js');
let fails = 0, stuckHard = 0, hard = 0;
// merged Bolt Board sequence: every 3rd level is a screw level; indices stay in step
for (let n = 1; n <= 60; n++) {
  if (BG.isScrew(n) ? !Number.isInteger(BG.screwIndex(n)) || BG.screwIndex(n) !== n / 3 : BG.boltIndex(n) !== n - Math.floor(n / 3)) fails++;
}
if (BG.boltIndex(1) !== 1 || BG.boltIndex(4) !== 3 || BG.screwIndex(3) !== 1) { fails++; console.log('FAIL: interleave'); }
const t0 = Date.now();
for (let lv = 1; lv <= 40; lv++) {
  const L = G.generate(lv), L2 = G.generate(lv);
  const same = JSON.stringify(L.holes.map(h => [h.x, h.y])) === JSON.stringify(L2.holes.map(h => [h.x, h.y]));
  const inside = L.holes.every(h => h.x >= G.BOARD.x0 && h.x <= G.BOARD.x1 && h.y >= G.BOARD.y0 && h.y <= G.BOARD.y1);
  const perPlate = L.plates.every(p => p.holes.length >= 1 && p.holes.length <= 4);
  // replay the stored solution through the rules
  const st = G.newState(L);
  let legal = true;
  for (const m of L.sol) {
    if (m.type === 'rm' && G.canRemove(L, st, m.hole)) G.remove(L, st, m.hole);
    else { legal = false; break; }
  }
  const win = legal && G.solved(st);
  const sumK = L.plates.reduce((a, p) => a + p.holes.length - 1, 0);
  const full = G.solve(L, null, { allowPut: true, cap: 60000 }); // put-backs allowed must also find a way
  const stuck = !G.greedyIdOrder(L);
  if (lv >= 8) { hard++; if (stuck) stuckHard++; }
  const ok = win && same && inside && perPlate && L.plates.length >= 3 && L.spareUses === sumK && full && !!full.moves;
  if (!ok) fails++;
  if (lv <= 6 || !ok || lv % 8 === 0) console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} plates ${L.plates.length} screws ${L.holes.length} spares ${L.spares} idOrder ${stuck ? 'deadlocks' : 'clears'}`);
}
const ms = Date.now() - t0;
if (stuckHard * 2 < hard) { fails++; console.log(`FAIL: id order deadlocks only ${stuckHard}/${hard} levels >= 8`); }
if (ms > 20000) { fails++; console.log('FAIL: too slow ' + ms + 'ms'); }
console.log(`id order deadlocks ${stuckHard}/${hard} levels from 8 up; ${ms}ms`);
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
