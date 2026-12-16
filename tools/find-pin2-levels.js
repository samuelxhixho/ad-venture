// Searches seeds for Water Pins levels: plays every pin order headlessly and keeps layouts with at least one
// winning order and at least one losing order (so they are solvable and not trivial).
// node tools/find-pin2-levels.js [from] [to]   -> prints SEEDS lines to paste into src/pin2-levels.js
'use strict';
const PinSim = require('../src/pin-sim.js');
const P2 = require('../src/pin2-levels.js');

function play(level, seq) {
  const S = PinSim.create(level, {});
  const dt = 1 / 60;
  for (const id of seq) {
    for (let k = 0; k < 120 && !S.result; k++) PinSim.step(S, dt);
    if (S.result) break;
    PinSim.pull(S, id);
  }
  for (let k = 0; k < 60 * 15 && !S.result; k++) PinSim.step(S, dt);
  return S.result === 'win';
}
function perms(ids) {
  if (ids.length <= 1) return [ids];
  const out = [];
  ids.forEach((id, i) => { for (const rest of perms(ids.filter((_, j) => j !== i))) out.push([id, ...rest]); });
  return out;
}
module.exports = { play, perms };
if (require.main === module) {
  const from = +process.argv[2] || 1, to = +process.argv[3] || 400;
  let found = 0;
  for (let seed = from; seed <= to; seed++) {
    for (const k of [3, 4]) {
      const lvl = P2.build(seed, k);
      if (!lvl.chambers.includes(lvl.collect)) continue;
      if (!lvl.chambers.includes('lava') && !lvl.chambers.includes('water')) continue;
      const wins = [], loses = [];
      for (const p of perms(lvl.pins.map((_, i) => i))) (play(lvl, p) ? wins : loses).push(p);
      const frac = wins.length / (wins.length + loses.length);
      if (wins.length && loses.length && frac <= 0.5) {
        console.log(`[${seed}, ${k}, ${JSON.stringify(wins.slice(0, 2))}, ${JSON.stringify(loses.slice(0, 3))}], // ${lvl.collect} ${lvl.chambers.join('/')} wins ${wins.length}/${wins.length + loses.length}`);
        found++;
      }
    }
  }
  console.error('found', found);
}
