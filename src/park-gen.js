// PARKING ESCAPE generator + solver (rush-hour style). 6x6 lot, cars are 1xN blocks that slide along
// their own axis. Car 0 is the red hero car (horizontal, row 2); it escapes when it reaches x = 4
// (its nose is at the exit on the right edge). A move = sliding one car any number of free cells.
// generate() builds a random lot, walks its whole state graph once, and picks a state whose exact
// optimal distance to the goal matches the level's target, so par is always the true optimum.
'use strict';

(function (root) {
  const N = 6, EXIT_X = 4, HERO_ROW = 2;
  const CAP = 7000; // max states explored per layout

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

  // cars: [{x, y, len, dir:'h'|'v'}] (x,y = top-left cell). Internally: fixed coord + varying coord.
  const fixedOf = c => (c.dir === 'h' ? c.y : c.x);
  const posOf = c => (c.dir === 'h' ? c.x : c.y);
  const toPos = cars => cars.map(posOf);
  const withPos = (cars, pos) => cars.map((c, i) => (c.dir === 'h' ? { x: pos[i], y: c.y, len: c.len, dir: 'h' } : { x: c.x, y: pos[i], len: c.len, dir: 'v' }));
  const key = pos => { let k = 0; for (let i = 0; i < pos.length; i++) k = k * 6 + pos[i]; return k; };
  const isGoal = pos => pos[0] === EXIT_X;

  function occupancy(cars, pos) {
    const g = new Int8Array(N * N).fill(-1);
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      for (let k = 0; k < c.len; k++) {
        const x = c.dir === 'h' ? pos[i] + k : c.x, y = c.dir === 'h' ? c.y : pos[i] + k;
        g[y * N + x] = i;
      }
    }
    return g;
  }

  // Free slide range [lo, hi] (varying coordinate) of car i given occupancy g.
  function range(cars, pos, g, i) {
    const c = cars[i], p = pos[i], f = fixedOf(c);
    const at = q => (c.dir === 'h' ? g[f * N + q] : g[q * N + f]);
    let lo = p, hi = p;
    while (lo > 0 && at(lo - 1) < 0) lo--;
    while (hi + c.len < N && at(hi + c.len) < 0) hi++;
    return [lo, hi];
  }

  function neighbors(cars, pos, cb) {
    const g = occupancy(cars, pos);
    for (let i = 0; i < cars.length; i++) {
      const [lo, hi] = range(cars, pos, g, i);
      for (let p = lo; p <= hi; p++) if (p !== pos[i]) cb(i, p);
    }
  }

  // Optimal move list from the given cars to freedom, or null. Moves: [{car, to}] (to = new varying coordinate).
  function solve(cars) {
    const start = toPos(cars);
    if (isGoal(start)) return [];
    const seen = new Map([[key(start), -1]]);
    const states = [start], parent = [-1], via = [null];
    for (let h = 0; h < states.length && states.length < 200000; h++) {
      const s = states[h];
      let found = -1;
      neighbors(cars, s, (i, p) => {
        if (found >= 0) return;
        const ns = s.slice(); ns[i] = p;
        const k = key(ns);
        if (seen.has(k)) return;
        seen.set(k, states.length);
        states.push(ns); parent.push(h); via.push({ car: i, to: p });
        if (isGoal(ns)) found = states.length - 1;
      });
      if (found >= 0) {
        const out = [];
        for (let q = found; parent[q] >= 0; q = parent[q]) out.push(via[q]);
        return out.reverse();
      }
    }
    return null;
  }

  function randomLayout(r, count) {
    const cars = [{ x: EXIT_X, y: HERO_ROW, len: 2, dir: 'h' }];
    const g = new Uint8Array(N * N);
    for (let k = 0; k < 2; k++) g[HERO_ROW * N + cars[0].x + k] = 1;
    let guard = 0;
    while (cars.length < count && guard++ < 300) {
      const dir = r() < 0.5 ? 'h' : 'v', len = r() < 0.38 ? 3 : 2;
      const x = Math.floor(r() * (dir === 'h' ? N - len + 1 : N)), y = Math.floor(r() * (dir === 'v' ? N - len + 1 : N));
      let ok = true;
      for (let k = 0; k < len && ok; k++) if (g[(dir === 'h' ? y : y + k) * N + (dir === 'h' ? x + k : x)]) ok = false;
      if (!ok) continue;
      // a horizontal car in the hero row would be permanently stuck in the way
      if (dir === 'h' && y === HERO_ROW) continue;
      for (let k = 0; k < len; k++) g[(dir === 'h' ? y : y + k) * N + (dir === 'h' ? x + k : x)] = 1;
      cars.push({ x, y, len, dir });
    }
    return cars;
  }

  // Walk the whole state graph of `cars`; returns {states, dist} with dist = optimal moves to a goal state.
  function analyse(cars) {
    const start = toPos(cars);
    const seen = new Map([[key(start), 0]]);
    const states = [start], adj = [];
    for (let h = 0; h < states.length; h++) {
      if (states.length > CAP) return null;
      const s = states[h], list = [];
      neighbors(cars, s, (i, p) => {
        const ns = s.slice(); ns[i] = p;
        const k = key(ns);
        let id = seen.get(k);
        if (id === undefined) { id = states.length; seen.set(k, id); states.push(ns); }
        list.push(id);
      });
      adj.push(list);
    }
    const dist = new Int16Array(states.length).fill(-1);
    const q = [];
    states.forEach((s, i) => { if (isGoal(s)) { dist[i] = 0; q.push(i); } });
    if (!q.length) return null;
    for (let h = 0; h < q.length; h++) for (const n of adj[q[h]]) if (dist[n] < 0) { dist[n] = dist[q[h]] + 1; q.push(n); }
    return { states, dist };
  }

  const target = lv => Math.min(18, 3 + Math.floor((Math.max(1, lv) - 1) * 0.5));

  // One candidate layout for (level, trial): the exact-optimum state closest to the level's target depth.
  function tryTrial(lv, trial) {
    const want = target(lv);
    const count = Math.min(13, 6 + Math.floor(lv / 4));
    const r = rng(lv * 7919 + trial * 131 + 5);
    const cars = randomLayout(r, count);
    if (cars.length < 4) return null;
    const A = analyse(cars);
    if (!A) return null;
    let maxD = 0;
    for (const d of A.dist) if (d > maxD) maxD = d;
    if (maxD < 1) return null;
    const goal = Math.min(want, maxD);
    const idx = [];
    A.dist.forEach((d, i) => { if (d >= goal && d <= goal + 1) idx.push(i); });
    const pick = idx[Math.floor(r() * idx.length)];
    const d = A.dist[pick];
    return { cars: withPos(cars, A.states[pick]), par: d, want, trial, score: -Math.abs(d - want) - (d < want ? 0.5 : 0) };
  }

  // Search used by tools and as a fallback: best of up to `tries` trials.
  function search(lv, tries) {
    let best = null;
    for (let t = 0; t < tries; t++) {
      const c = tryTrial(lv, t);
      if (!c) continue;
      if (!best || c.score > best.score) best = c;
      if (c.par >= c.want && c.par <= c.want + 1) break;
    }
    return best;
  }

  // Trial index per level found offline with search(); keeps generate() to a single state-graph walk.
  const SEEDS = /*SEEDS*/[1,0,1,1,1,3,8,0,35,20,10,61,7,12,30,38,5,203,33,44,52,22,8,36,50,113,92,15,23,51,201,35,132,240,158,36,93,36,56,169,1,226,110,102,22,185,219,123,192,39,131,216,96,71,204,230,51,4,12,140];

  const cache = {};
  function generate(levelNo) {
    const lv = Math.max(1, Math.floor(levelNo));
    if (cache[lv]) return JSON.parse(JSON.stringify(cache[lv]));
    const base = lv <= SEEDS.length ? lv : SEEDS.length ? SEEDS.length - 20 + ((lv - SEEDS.length - 1) % 20) + 1 : lv;
    let c = SEEDS.length && SEEDS[base - 1] !== undefined ? tryTrial(base, SEEDS[base - 1]) : null;
    if (!c) c = search(base, 10) || search(1, 10);
    const out = { cars: c.cars, par: c.par, level: lv, want: target(lv) };
    cache[lv] = out;
    return JSON.parse(JSON.stringify(out));
  }

  const api = { N, EXIT_X, HERO_ROW, generate, solve, search, tryTrial, target, range, occupancy, toPos, withPos, isGoal };
  root.ParkGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
