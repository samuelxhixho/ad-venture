// CROWD CLASH generator + headless simulator. Top-down runner with 3 lanes. Each row of the track holds
// three cells (one per lane); the crowd picks a lane per row. Cells change the crowd size or its SHAPE:
//   blob (default) | line (narrow: traps hurt half, minus gates hurt 1.5x) | wedge (fights at double power, traps hurt 1.3x)
// After the track comes a LADDER of enemy crowds (rungs). The crowd fights them one by one and loses what the
// enemy is worth; every rung beaten raises the bonus multiplier. Winning = beating rung 1.
// All cell effects are monotone in crowd size, so a DP over (shape -> best crowd) is the exact optimum.
'use strict';

(function (root) {
  const SHAPES = ['blob', 'line', 'wedge'];
  const ROW_GAP = 300, FIRST_Z = 420, RUNGS = 6;
  const TRAP_MULT = { blob: 1, line: 0.5, wedge: 1.3 };
  const POWER = { blob: 1, line: 1, wedge: 2 };

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Cell: { t: 'add'|'mul'|'sub'|'div'|'shape'|'saw'|'spikes'|'recruit'|'none', n, d, k }
  // Returns [newCrowd, newShape].
  function apply(cell, crowd, shape) {
    switch (cell.t) {
      case 'add': case 'recruit': return [crowd + cell.n, shape];
      case 'mul': return [crowd * cell.n, shape];
      case 'sub': return [crowd - Math.ceil(cell.n * (shape === 'line' ? 1.5 : 1)), shape];
      case 'div': return [Math.floor(crowd / cell.n), shape];
      case 'shape': return [crowd, cell.k];
      case 'saw': case 'spikes': return [crowd - Math.ceil(crowd * cell.d * TRAP_MULT[shape]), shape];
      default: return [crowd, shape];
    }
  }

  // Fight the ladder. Returns { rungs: beaten, crowd: left }.
  function fight(crowd, shape, rungs) {
    const m = POWER[shape];
    let beaten = 0;
    for (const e of rungs) {
      if (crowd * m <= e) break;
      crowd = Math.max(1, Math.round(crowd - e / m));
      beaten++;
    }
    return { rungs: beaten, crowd };
  }

  // Exact optimum over lane choices. Returns map shape -> { crowd, path } for reachable shapes.
  function dp(rows, start) {
    let cur = { blob: { crowd: start, path: [] } };
    for (let i = 0; i < rows.length; i++) {
      const nxt = {};
      for (const s of Object.keys(cur)) {
        for (let l = 0; l < 3; l++) {
          const [c2, s2] = apply(rows[i].cells[l], cur[s].crowd, s);
          if (c2 < 1) continue;
          if (!nxt[s2] || c2 > nxt[s2].crowd) nxt[s2] = { crowd: c2, path: cur[s].path.concat(l) };
        }
      }
      cur = nxt;
    }
    return cur;
  }

  function bestCrowd(level) {
    const fin = dp(level.rows, level.start);
    let best = null;
    for (const s of Object.keys(fin)) {
      const f = fight(fin[s].crowd, s, level.rungs);
      const r = { shape: s, crowd: fin[s].crowd, path: fin[s].path, rungs: f.rungs, left: f.crowd };
      if (!best || r.rungs > best.rungs || (r.rungs === best.rungs && r.crowd > best.crowd)) best = r;
    }
    return best;
  }

  // Run a lane policy: policy(rowIndex, { crowd, shape }, row) -> 0|1|2.
  function simulate(level, policy) {
    let crowd = level.start, shape = 'blob';
    for (let i = 0; i < level.rows.length; i++) {
      const l = policy(i, { crowd, shape }, level.rows[i]);
      [crowd, shape] = apply(level.rows[i].cells[l], crowd, shape);
      if (crowd < 1) return { dead: true, crowd: 0, shape, rungs: 0, win: false };
    }
    const f = fight(crowd, shape, level.rungs);
    return { dead: false, crowd, shape, rungs: f.rungs, left: f.crowd, win: f.rungs >= 1 };
  }

  const stars = rungs => (rungs >= 4 ? 3 : rungs >= 2 ? 2 : rungs >= 1 ? 1 : 0);
  const multFor = rungs => 1 + 0.5 * rungs;

  function generate(levelNo, startCrowd) {
    const r = rng(levelNo * 7919 + 13);
    const start = startCrowd || 10;
    const nRows = 10 + Math.min(14, levelNo);
    // scale of the numbers follows the expected crowd
    let sc = start;
    const rows = [];
    const rnd = (a, b) => a + (b - a) * r();
    const good = () => {
      const k = r();
      if (k < 0.5) return { t: 'add', n: Math.max(2, Math.round(sc * rnd(0.25, 0.6))) };
      if (k < 0.75) return { t: 'mul', n: r() < 0.7 || levelNo < 4 ? 2 : 3 };
      return { t: 'recruit', n: Math.max(3, Math.round(sc * rnd(0.3, 0.7))) };
    };
    const bad = () => {
      const k = r();
      if (k < 0.4) return { t: 'sub', n: Math.max(2, Math.round(sc * rnd(0.2, 0.55))) };
      if (k < 0.55 && levelNo > 1) return { t: 'div', n: 2 };
      if (k < 0.8) return { t: 'saw', d: rnd(0.15, 0.3 + Math.min(0.15, levelNo * 0.005)), ph: r() * 6.28 };
      return { t: 'spikes', d: rnd(0.15, 0.3) };
    };
    for (let i = 0; i < nRows; i++) {
      const z = FIRST_Z + i * ROW_GAP;
      const kind = i === 0 ? 'gates' : (() => { const k = r(); return k < 0.5 ? 'gates' : k < 0.75 ? 'hazard' : k < 0.88 ? 'recruit' : 'shape'; })();
      const cells = [null, null, null];
      const order = [0, 1, 2].sort(() => r() - 0.5);
      if (kind === 'gates') {
        cells[order[0]] = good(); cells[order[1]] = bad();
        cells[order[2]] = r() < 0.5 ? { t: 'add', n: Math.max(1, Math.round(sc * 0.12)) } : bad();
      } else if (kind === 'hazard') {
        cells[order[0]] = { t: 'saw', d: rnd(0.15, 0.35), ph: r() * 6.28 };
        cells[order[1]] = { t: 'spikes', d: rnd(0.15, 0.3) };
        cells[order[2]] = r() < 0.6 ? { t: 'none' } : { t: 'add', n: Math.max(1, Math.round(sc * 0.1)) };
      } else if (kind === 'recruit') {
        cells[order[0]] = { t: 'recruit', n: Math.max(3, Math.round(sc * rnd(0.4, 0.8))) };
        cells[order[1]] = { t: 'none' };
        cells[order[2]] = bad();
      } else {
        cells[order[0]] = { t: 'shape', k: SHAPES[1 + Math.floor(r() * 2)] };
        cells[order[1]] = { t: 'shape', k: 'blob' };
        cells[order[2]] = good();
      }
      rows.push({ z, kind, cells });
      sc = sc * 1.13 + 1;
    }
    const L = { levelNo, start, rows, endZ: FIRST_Z + nRows * ROW_GAP, rungs: [] };
    // ladder sized from what the best player can field
    const fin = dp(rows, start);
    let bestP = start;
    for (const s of Object.keys(fin)) bestP = Math.max(bestP, fin[s].crowd * POWER[s]);
    const hard = 0.62 + 0.9 * r();   // some ladders are softer, some harder, so the best result varies by level
    for (let k = 0; k < RUNGS; k++) L.rungs.push(Math.max(2, Math.round(bestP * hard * (0.14 + 0.07 * k))));
    return L;
  }

  const api = { SHAPES, ROW_GAP, FIRST_Z, RUNGS, TRAP_MULT, POWER, apply, fight, dp, bestCrowd, simulate, generate, stars, multFor };
  root.CrowdGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
