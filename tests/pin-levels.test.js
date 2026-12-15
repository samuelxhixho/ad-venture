// Runs every pin level headlessly: listed winning orders must win, listed losing orders must not.
// Usage: node tests/pin-levels.test.js [levelNumber] [--explore]
'use strict';
const PinSim = require('../src/pin-sim.js');
const PinLevels = require('../src/pin-levels.js');

function play(level, seq, opts = {}) {
  const S = PinSim.create(level, { mirror: opts.mirror });
  const dt = 1 / 60;
  let t = 0;
  for (const id of seq) {
    for (let k = 0; k < 120 && !S.result; k++) { PinSim.step(S, dt); t += dt; } // ~2s between pulls
    if (S.result) break;
    PinSim.pull(S, id);
  }
  for (let k = 0; k < 60 * 15 && !S.result; k++) { PinSim.step(S, dt); t += dt; }
  return {
    result: S.result || 'pending',
    gold: S.hero.gold, need: S.need, total: S.goldTotal,
    enemies: S.enemies.filter(e => e.alive).length,
    reason: S.reason || '',
  };
}

function perms(ids) {
  if (ids.length <= 1) return [ids];
  const out = [];
  ids.forEach((id, i) => {
    for (const rest of perms(ids.filter((_, j) => j !== i))) out.push([id, ...rest]);
  });
  return out;
}

const only = Number(process.argv[2]) || 0;
const explore = process.argv.includes('--explore');
let fails = 0;
PinLevels.LEVELS.forEach((lvl, i) => {
  if (only && only !== i + 1) return;
  const lines = [];
  for (const mirror of [false, true]) {
    for (const seq of lvl.win) {
      const r = play(lvl, seq, { mirror });
      const ok = r.result === 'win';
      if (!ok) fails++;
      lines.push(`  ${ok ? 'ok  ' : 'FAIL'} win  ${mirror ? 'M' : ' '} [${seq}] -> ${r.result} gold ${r.gold}/${r.need} of ${r.total} enemies ${r.enemies} ${r.reason}`);
    }
    for (const seq of lvl.lose) {
      const r = play(lvl, seq, { mirror });
      const ok = r.result !== 'win';
      if (!ok) fails++;
      lines.push(`  ${ok ? 'ok  ' : 'FAIL'} lose ${mirror ? 'M' : ' '} [${seq}] -> ${r.result} gold ${r.gold}/${r.need} enemies ${r.enemies} ${r.reason}`);
    }
  }
  if (explore) {
    const ids = lvl.pins.map((_, k) => k);
    let wins = 0;
    const all = perms(ids);
    for (const p of all) if (play(lvl, p).result === 'win') wins++;
    lines.push(`  explore: ${wins}/${all.length} full orders win`);
  }
  console.log(`Level ${i + 1} ${lvl.name}`);
  console.log(lines.join('\n'));
});
console.log(fails ? `\n${fails} FAILED` : '\nall passed');
process.exit(fails ? 1 : 0);
