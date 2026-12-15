// Debug: print the level as ASCII after a pin sequence. node tests/pin-ascii.js <level> <ids,comma> [secondsAfter]
const PinSim = require('../src/pin-sim.js');
const PinLevels = require('../src/pin-levels.js');
const lvl = PinLevels.LEVELS[Number(process.argv[2]) - 1];
const seq = (process.argv[3] || '').split(',').filter(Boolean).map(Number);
const after = Number(process.argv[4] || 4);
const S = PinSim.create(lvl);
const dt = 1 / 60;
function run(s) { for (let k = 0; k < s * 60 && !S.result; k++) PinSim.step(S, dt); }
function show(label) {
  const C = 12, cols = Math.ceil(540 / C), rows = Math.ceil(960 / C);
  const g = Array.from({ length: rows }, () => Array(cols).fill(' '));
  const put = (x, y, ch) => { const c = Math.floor(x / C), r = Math.floor(y / C); if (r >= 0 && r < rows && c >= 0 && c < cols) g[r][c] = ch; };
  const segs = [...S.walls, ...S.pins.filter(p => p.state !== 'gone')];
  for (const s of segs) { const n = Math.ceil(Math.hypot(s.x2 - s.x1, s.y2 - s.y1) / 4); for (let i = 0; i <= n; i++) put(s.x1 + (s.x2 - s.x1) * i / n, s.y1 + (s.y2 - s.y1) * i / n, s.t === 16 ? '#' : '='); }
  for (const p of S.parts) put(p.x, p.y, { gold: 'o', lava: 'L', water: '~', stone: '@' }[p.type]);
  put(S.hero.x, S.hero.y - 10, 'H'); put(S.hero.x, S.hero.y - 40, 'H');
  for (const e of S.enemies) if (e.alive) put(e.x, e.y - 20, 'E');
  console.log(`--- ${label} t=${S.time.toFixed(1)} gold ${S.hero.gold}/${S.need} result ${S.result}`);
  console.log(g.slice(10, 80).map(r => r.join('')).join('\n'));
}
run(0.5); show('start');
for (const id of seq) { PinSim.pull(S, id); run(2); show('after pin ' + id); }
run(after); show('end');
