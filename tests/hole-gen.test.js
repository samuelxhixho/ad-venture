// HUNGRY HOLE: every level must be fully eatable when eating smallest-first.
const G = require('../src/hole-gen.js');
let fails = 0;
for (let lv = 1; lv <= 30; lv++) {
  const L = G.generate(lv);
  // winnable by a slow, careless player (220 px/s) yet not trivial: the timer stays well under the old 12 + 0.5/object
  const slow = G.botTime(L.objs, 220, L.world, L.start), fast = G.botTime(L.objs, 700, L.world, L.start);
  const area = L.world.w * L.world.h / (540 * 960);
  const inside = L.objs.every(o => o.x - o.r >= 0 && o.y - o.r >= 0 && o.x + o.r <= L.world.w && o.y + o.r <= L.world.h);
  const ok = area >= 3 && area <= 5.5 && inside && L.finalR > 0 && L.objs.length >= 20 && slow.left === 0 && slow.t <= L.time * 0.95 && fast.t < L.time * 0.5 && L.time >= 15 ;
  if (!ok) fails++;
  if (lv <= 5 || !ok || lv % 5 === 0) console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} objects ${L.objs.length} biggest r ${Math.max(...L.objs.map(o => o.r)).toFixed(0)} final hole r ${L.finalR.toFixed(0)} time ${L.time}s (slow bot ${slow.t.toFixed(0)}s) world ${area.toFixed(1)} screens`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
