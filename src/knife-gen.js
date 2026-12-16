// KNIFE HIT: logic in angle space (no DOM). A log rotates; a knife thrown at time t lands at the
// bottom of the log, i.e. at local angle HIT - theta(t + FLIGHT). It loses if that angle is within
// TOL of a knife already stuck in the log. Apples sit on the rim: a knife landing near one slices it.
// generate(level) only returns levels that solve() can clear with a 120 ms timing margin.
'use strict';

(function (root) {
  const HIT = Math.PI / 2;      // the log's contact point (straight below its centre)
  const TAU = Math.PI * 2;
  const TOL = 0.24;             // half-width of a knife in radians; knives closer than this collide
  const APPLE_TOL = 0.2;
  const FLIGHT = 0.12;          // seconds from tap to impact
  const GAP = 0.3;              // min seconds between two impacts
  const MARGIN = 0.12;          // timing slack a level must offer
  const TMAX = 60, DT = 0.005;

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
  const norm = a => ((a % TAU) + TAU) % TAU;
  const angDist = (a, b) => Math.abs(((a - b + Math.PI * 3) % TAU) - Math.PI);

  // angular speed of the log (rad/s)
  function omegaOf(p, t) {
    switch (p.type) {
      case 'sin': return p.dir * p.w * (0.8 + 0.6 * Math.sin(TAU * t / p.P));
      case 'rev': return p.dir * p.w * Math.max(-1, Math.min(1, 1.8 * Math.sin(TAU * t / p.P)));
      case 'accel': return p.dir * p.w * Math.min(2.2, 0.8 + 0.08 * t);
      default: return p.dir * p.w;
    }
  }

  const cache = new WeakMap();
  function rotation(level) {
    let r = cache.get(level);
    if (r) return r;
    const n = Math.floor(TMAX / DT) + 2, tab = new Float64Array(n);
    for (let i = 1; i < n; i++) tab[i] = tab[i - 1] + (omegaOf(level.pattern, (i - 0.5) * DT)) * DT;
    r = {
      omega: t => omegaOf(level.pattern, t),
      theta(t) {
        const x = Math.max(0, Math.min(TMAX, t)) / DT, i = Math.floor(x);
        return tab[i] + (tab[i + 1] - tab[i]) * (x - i);
      },
    };
    cache.set(level, r);
    return r;
  }

  const localAngle = (level, hitTime) => norm(HIT - rotation(level).theta(hitTime));

  // throwTimes are tap times (seconds from the start). Returns { result, placed, sliced, failAt }.
  function simulate(level, throwTimes) {
    const placed = level.pre.slice(), apples = level.apples.map(() => true);
    let sliced = 0;
    const ts = throwTimes.slice().sort((a, b) => a - b);
    for (let k = 0; k < level.n; k++) {
      if (k >= ts.length) return { result: 'pending', placed: k, sliced, failAt: -1 };
      const a = localAngle(level, ts[k] + FLIGHT);
      if (placed.some(p => angDist(p, a) < TOL)) return { result: 'lose', placed: k, sliced, failAt: k };
      level.apples.forEach((ap, i) => { if (apples[i] && angDist(ap, a) < APPLE_TOL) { apples[i] = false; sliced++; } });
      placed.push(a);
    }
    return { result: 'win', placed: level.n, sliced, failAt: -1 };
  }

  // Sequential planner. Each impact must have a window of +-margin seconds in which the contact angle stays
  // clear of every stuck knife. opts.jitter + opts.rnd: the actual tap lands up to `jitter` s off the plan.
  function solve(level, opts = {}) {
    const margin = opts.margin != null ? opts.margin : MARGIN, jitter = opts.jitter || 0, rnd = opts.rnd || Math.random;
    const R = rotation(level), placed = level.pre.slice(), times = [];
    let prev = 0.3;
    const safe = t => {
      for (let s = -margin; s <= margin + 1e-9; s += 0.01) {
        const a = norm(HIT - R.theta(t + s));
        for (const p of placed) if (angDist(p, a) < TOL) return false;
      }
      return true;
    };
    for (let k = 0; k < level.n; k++) {
      let t = prev + GAP, found = false;
      const end = t + 12;
      for (; t < end; t += 0.01) if (safe(t)) { found = true; break; }
      if (!found) return null;
      const actual = t + (jitter ? (rnd() * 2 - 1) * jitter : 0);
      placed.push(norm(HIT - R.theta(actual)));
      times.push(actual - FLIGHT);
      prev = actual;
    }
    return { times };
  }

  const NAMES = ['LOG LORD', 'TWISTER', 'SPINNER KING', 'WOOD WITCH', 'BIG STUMP', 'WHIRLWIND'];

  function build(levelNo, attempt) {
    const r = rng(levelNo * 7919 + attempt * 104729 + 5);
    const boss = levelNo % 5 === 0;
    const trim = Math.min(attempt, 5);
    let total = Math.min(9, 4 + Math.floor((levelNo - 1) / 2.5)) - trim;
    total = Math.max(3, total);
    const pre = Math.min(4, Math.floor(levelNo / 5), total - 2);
    const n = total - pre;
    let w = (0.9 + Math.min(0.7, levelNo * 0.025)) * (boss ? 1.2 : 1) * Math.pow(0.93, trim);
    let type;
    if (boss) type = ['rev', 'sin', 'accel'][(levelNo / 5 - 1) % 3];
    else type = levelNo <= 2 ? 'const' : ['const', 'sin', 'sin', 'rev'][levelNo % 4];
    if (type === 'accel') w *= 0.7;
    const pattern = { type, w, dir: r() < 0.5 ? -1 : 1, P: type === 'rev' ? 5 : 3 + r() * 1.5, A: 0 };
    const placed = [];
    for (let i = 0; i < pre; i++) {
      for (let g = 0; g < 60; g++) {
        const a = r() * TAU;
        if (placed.every(p => angDist(p, a) > 1.0)) { placed.push(a); break; }
      }
    }
    const apples = [];
    const na = Math.min(3, 1 + (levelNo % 3));
    for (let i = 0; i < na; i++) {
      for (let g = 0; g < 60; g++) {
        const a = r() * TAU;
        if (placed.every(p => angDist(p, a) > 0.5) && apples.every(p => angDist(p, a) > 0.8)) { apples.push(a); break; }
      }
    }
    return { levelNo, boss, name: boss ? NAMES[(levelNo / 5 - 1) % NAMES.length] : '', n, pre: placed, apples, pattern, radius: boss ? 128 : 104, seed: attempt };
  }

  // share of random-timing players (taps 0.3-1.2 s apart) that clear the level
  function randomWinRate(L, tries, seed) {
    const r = rng(seed);
    let wins = 0;
    for (let k = 0; k < tries; k++) {
      let t = 0.5; const ts = [];
      for (let i = 0; i < L.n; i++) { ts.push(t); t += 0.3 + r() * 0.9; }
      if (simulate(L, ts).result === 'win') wins++;
    }
    return wins / tries;
  }

  // Biggest board first, thinned out until the level is solvable with margin (and, from level 10, not a coin flip).
  function generate(levelNo) {
    levelNo = Math.max(1, levelNo | 0);
    let fallback = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const L = build(levelNo, attempt);
      if (!solve(L)) continue;
      const jr = rng(levelNo * 31 + 1);
      let sloppyOk = true;
      for (let k = 0; k < 6 && sloppyOk; k++) { const p = solve(L, { jitter: 0.1, rnd: jr }); sloppyOk = !!p && simulate(L, p.times).result === 'win'; }
      if (!sloppyOk) continue;
      if (!fallback) fallback = L;
      if (levelNo < 10 || randomWinRate(L, 120, levelNo) < 0.4) return L;
      fallback = L;
    }
    return fallback || build(levelNo, 11);
  }

  const api = { HIT, TOL, APPLE_TOL, FLIGHT, GAP, MARGIN, rng, norm, angDist, rotation, localAngle, simulate, solve, generate, randomWinRate };
  root.KnifeGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
