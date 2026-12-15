// Checks every generated GATE RUSH level: best choices beat the boss, worst choices lose.
const G = require('../src/runner-gen.js');
let fails = 0;
function play(L, start, pick) {
  let n = start;
  for (const it of L.items) {
    if (it.type === 'gates') {
      const a = G.apply(it.left, n), b = G.apply(it.right, n);
      n = pick === 'best' ? Math.max(a, b) : pick === 'worst' ? Math.min(a, b) : (Math.random() < 0.5 ? a : b);
    } else if (it.type === 'squad') n -= it.n;
    else if (it.type === 'recruits') continue; // optional: tests assume you miss them
    else n = Math.floor(n * (it.type === 'gapwall' ? 0.85 : 0.88));
    if (n <= 0) return 0;
  }
  return n - L.bossHp;
}
for (let lv = 1; lv <= 60; lv++) {
  const start = 5;
  const L = G.generate(lv, start);
  const best = play(L, start, 'best'), worst = play(L, start, 'worst');
  let rnd = 0; for (let k = 0; k < 200; k++) if (play(L, start, 'rand') > 0) rnd++;
  const ok = best > 0 && worst <= 0;
  if (!ok) fails++;
  if (lv <= 12 || !ok || lv % 10 === 0)
    console.log(`L${lv} ${ok ? 'ok  ' : 'FAIL'} items ${L.items.length} boss ${L.bossHp} bestLeft ${best} worstLeft ${worst} random win ${rnd / 2}%  gates: ${L.items.filter(i => i.type === 'gates').map(i => G.label(i.left) + '|' + G.label(i.right)).join(' ')}`);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
