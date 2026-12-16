// BRIDGE DRAW: the reference bridge must win every level within the ink budget, drawing nothing must lose,
// and the ink budget must be neither stingy (< 1.1x reference) nor generous (> 1.8x reference).
const G = require('../src/bridge-gen.js');
let fails = 0, prevSpan = 0;
for (let lv = 1; lv <= 40; lv++) {
  const L = G.generate(lv);
  const s = G.solve(L);
  const none = G.simulate(L, []);
  const ratio = L.ink / s.ink;
  // a sloppy but reasonable bridge (extra wobble inside the budget) should still win
  const wob = L.ref.map((p, i) => [p[0], p[1] + (i % 2 ? 4 : -4)]);
  const w = G.simulate(L, wob);
  const ok = s.win && none.result === 'lose' && ratio >= 1.1 && ratio <= 1.8 && s.ink <= L.ink && L.span >= prevSpan && w.result === 'win';
  prevSpan = L.span;
  if (!ok) fails++;
  if (lv <= 4 || !ok || lv % 10 === 0) console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} gaps ${L.gaps.length} span ${L.span} ink ${L.ink}/${Math.round(s.ink)} (${ratio.toFixed(2)}x) ref ${s.win ? 'wins' : 'LOSES'} t=${s.t.toFixed(1)}s empty ${none.result} wobble ${w.result}`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
