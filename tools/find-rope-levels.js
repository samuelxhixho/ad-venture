// Offline search for SNIP & SNACK level seeds:  node tools/find-rope-levels.js [count=30]
// For each difficulty index it tries seeds until a layout is solvable AND forgiving; then rewrites
// src/rope-levels.js's SEEDS array. Takes a few minutes; uses all CPU cores.
'use strict';
const { fork } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const Sim = require('../src/rope-sim.js');
const Lv = require('../src/rope-levels.js');

const DELAYS = [0, 0.35, 0.7, 1.2];
const JIT = 0.08;

function sequences(n) {
  // ordered, non-empty subsets of ropes, each cut with a delay
  const out = [];
  const rec = (used, cur) => {
    if (cur.length) out.push(cur.slice());
    if (cur.length === n) return;
    for (let i = 0; i < n; i++) {
      if (used.includes(i)) continue;
      for (const d of DELAYS) { used.push(i); cur.push([i, d]); rec(used, cur); cur.pop(); used.pop(); }
    }
  };
  rec([], []);
  return out;
}

function evaluate(L) {
  const seqs = sequences(L.ropes.length).filter(sq => sq.every((c, k) => k === 0 || c[1] >= 0));
  // make delays cumulative-friendly: a sequence's times are absolute; keep them non-decreasing in order
  const valid = seqs.filter(sq => sq.every((c, k) => k === 0 || c[1] >= sq[k - 1][1]));
  let wins = 0; const winners = [];
  for (const sq of valid) {
    if (Sim.run(L, sq).result === 'win') { wins++; winners.push(sq); }
  }
  return { total: valid.length, wins, winners };
}

function robust(L, sq) {
  let ok = 0, n = 0;
  const m = 1 << sq.length;
  for (let mask = 0; mask < m; mask++) {
    const t = sq.map((c, k) => [c[0], Math.max(0, c[1] + ((mask >> k) & 1 ? JIT : -JIT))]);
    n++;
    if (Sim.run(L, t).result === 'win') ok++;
  }
  return ok / n;
}

function search(idx) {
  const maxFrac = idx < 5 ? 0.9 : idx < 15 ? 0.35 : 0.2;
  for (let seed = 1; seed < 4000; seed++) {
    const L = Lv.build(idx, seed, false);
    const { total, wins, winners } = evaluate(L);
    if (!wins || wins / total > maxFrac) continue;
    // not solvable by "everything at once"
    if (idx >= 6 && L.ropes.length > 1 && Sim.run(L, L.ropes.map((_, i) => [i, 0])).result === 'win') continue;
    winners.sort((a, b) => a.length - b.length);
    const best = winners.find(w => robust(L, w) >= 0.75 && robust(Lv.build(idx, seed, true), w) >= 0.75);
    if (!best) continue;
    // the mirrored version must also be solvable with the same plan
    const M = Lv.build(idx, seed, true);
    if (Sim.run(M, best).result !== 'win' || robust(M, best) < 0.75) continue;
    return { seed, sol: best, frac: +(wins / total).toFixed(3) };
  }
  return null;
}

if (process.argv[2] === 'worker') {
  process.on('message', idx => { process.send({ idx, res: search(idx) }); });
} else {
  const count = +process.argv[2] || 30;
  const results = new Array(count);
  let next = 0, done = 0;
  const nw = Math.max(1, os.cpus().length - 1);
  for (let w = 0; w < nw; w++) {
    const c = fork(__filename, ['worker']);
    const feed = () => { if (next < count) c.send(next++); else c.kill(); };
    c.on('message', m => {
      results[m.idx] = m.res;
      console.log('level', m.idx + 1, JSON.stringify(m.res));
      if (++done === count) finish();
      feed();
    });
    feed();
  }
  function finish() {
    if (results.some(r => !r)) { console.error('some levels not found'); process.exit(1); }
    const file = path.join(__dirname, '../src/rope-levels.js');
    let src = fs.readFileSync(file, 'utf8');
    const body = results.map(r => `    { seed: ${r.seed}, sol: ${JSON.stringify(r.sol.map(c => [c[0], +c[1].toFixed(2)]))} },`).join('\n');
    src = src.replace(/const SEEDS = \[[\s\S]*?\n  \];|const SEEDS = \[\];/, `const SEEDS = [\n${body}\n  ];`);
    fs.writeFileSync(file, src);
    console.log('wrote', count, 'levels');
    process.exit(0);
  }
}
