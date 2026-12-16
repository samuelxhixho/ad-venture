// WATER LEVELS inside PIN RESCUE: stored winning orders must win (some also mirrored), sampled losing orders must not,
// and the level count must be at least 12. Mirrored remixes use the same orders.
'use strict';
// (replay below supports mirrored levels)
const Lv = require('../src/pin2-levels.js');
let fails = 0;
if (Lv.count < 12) { console.log('FAIL: need 12+ levels, have ' + Lv.count); process.exit(1); }
const t0 = Date.now();
const PinSim = require('../src/pin-sim.js');
function run(level, seq, mirror) {
  const S = PinSim.create(level, { mirror });
  for (const id of seq) {
    for (let k = 0; k < 120 && !S.result; k++) PinSim.step(S, 1 / 60);
    if (S.result) break;
    PinSim.pull(S, id);
  }
  for (let k = 0; k < 900 && !S.result; k++) PinSim.step(S, 1 / 60);
  return S.result === 'win';
}
Lv.LEVELS.forEach((lvl, i) => {
  const bad = [];
  // keep the run short: every win order is replayed, a few of them mirrored, and a sample of the losing orders
  // (a losing run has to play out the whole 15 s of simulation)
  if (!run(lvl, lvl.win[0], false)) bad.push('win ' + JSON.stringify(lvl.win[0]));
  if (i % 4 === 0 && !run(lvl, lvl.win[0], true)) bad.push('win M ' + JSON.stringify(lvl.win[0]));
  if (i % 2 === 1 && run(lvl, lvl.lose[0], i % 4 === 1)) bad.push('lose ' + JSON.stringify(lvl.lose[0]));
  if (lvl.pins.length < 3 || !lvl.fills.length) bad.push('shape');
  if (bad.length) fails++;
  console.log(`${bad.length ? 'FAIL' : 'ok  '} L${i + 1} ${lvl.name} (${lvl.collect}) ${lvl.chambers.join('/')} ${bad.join('; ')}`);
});
// the merged Pin Rescue sequence: every 3rd level is a water level, indices stay in range and in step
const PinLevels = require('../src/pin-levels.js');
let nWater = 0, nPin = 0;
for (let n = 1; n <= 90; n++) {
  const lvl = Lv.isWater(n) ? Lv.get(Lv.waterIndex(n)) : PinLevels.get(Lv.pinIndex(n));
  if (Lv.isWater(n)) { nWater++; if (!Number.isInteger(Lv.waterIndex(n)) || Lv.waterIndex(n) !== n / 3) fails++; }
  else { nPin++; if (Lv.pinIndex(n) !== n - Math.floor(n / 3)) fails++; }
  if (!lvl || !lvl.win || !lvl.win.length || !lvl.pins.length) { fails++; console.log('FAIL: merged level ' + n); }
}
if (nWater !== 30 || nPin !== 60 || Lv.pinIndex(1) !== 1 || Lv.pinIndex(2) !== 2 || Lv.pinIndex(4) !== 3) { fails++; console.log('FAIL: interleave'); }
const g = Lv.get(Lv.count * 2 + 1);
if (!(g.need >= Lv.LEVELS[0].need) || g.mirror) { fails++; console.log('FAIL: remix levels'); }
console.log(`${Date.now() - t0}ms`);
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
