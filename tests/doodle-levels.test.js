// DOODLE SHIELD: each level's reference stroke must survive; a useless stroke must lose.
const Sim = require('../src/doodle-sim.js');
const Levels = require('../src/doodle-levels.js');
let fails = 0;
function run(level, pts, mirror) {
  const S = Sim.create(level, { mirror });
  const P = mirror ? pts.map(p => [540 - p[0], p[1]]) : pts;
  const ok = Sim.drawPolyline(S, P);
  for (let i = 0; i < 60 * 15 && !S.result; i++) Sim.step(S, 1 / 60);
  return { drawn: ok, result: S.result, ink: Math.round(S.inkUsed), max: S.inkMax, stars: Sim.stars(S) };
}
for (let n = 1; n <= Levels.count * 2; n++) {
  const L = Levels.get(n);
  const good = run(L, L.sol, L.mirror);
  const bad = run(L, [[20, 150], [60, 150]], L.mirror);
  const ok = good.result === 'win' && bad.result === 'lose';
  if (!ok) fails++;
  console.log(`L${n} ${ok ? 'ok  ' : 'FAIL'} ${L.name}: solution ${good.result} ink ${good.ink}/${good.max} stars ${good.stars} | no shield ${bad.result}`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
