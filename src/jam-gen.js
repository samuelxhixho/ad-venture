// JAM BUSTER: cars on a grid drive straight in the direction they face when tapped.
// A car leaves if nothing blocks its way to the edge. Clear every car.
// Removing a free car never hurts, so a level is solvable iff greedy removal clears it.
'use strict';

(function (root) {
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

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

  // Cells a car covers. Car: {x, y, len, dir}; (x,y) is its rear-most cell.
  function cells(c) {
    const [dx, dy] = DIRS[c.dir];
    const out = [];
    for (let i = 0; i < c.len; i++) out.push([c.x + dx * i, c.y + dy * i]);
    return out;
  }

  function occupancy(L, cars) {
    const g = new Int16Array(L.w * L.h).fill(-1);
    cars.forEach((c, i) => {
      if (c.gone) return;
      for (const [x, y] of cells(c)) g[y * L.w + x] = i;
    });
    return g;
  }

  // Index of the first car blocking car i, or -1 if the way out is clear.
  function blocker(L, cars, i, occ) {
    const c = cars[i];
    const g = occ || occupancy(L, cars);
    const [dx, dy] = DIRS[c.dir];
    let x = c.x + dx * (c.len - 1) + dx, y = c.y + dy * (c.len - 1) + dy;
    while (x >= 0 && y >= 0 && x < L.w && y < L.h) {
      const o = g[y * L.w + x];
      if (o >= 0 && o !== i) return o;
      x += dx; y += dy;
    }
    return -1;
  }

  // Number of greedy "rounds" needed, or -1 if stuck.
  function solveDepth(L) {
    const cars = L.cars.map(c => Object.assign({}, c));
    let left = cars.length, rounds = 0;
    while (left) {
      const occ = occupancy(L, cars);
      const free = [];
      cars.forEach((c, i) => { if (!c.gone && blocker(L, cars, i, occ) < 0) free.push(i); });
      if (!free.length) return -1;
      for (const i of free) cars[i].gone = true;
      left -= free.length;
      rounds++;
    }
    return rounds;
  }

  function generate(levelNo) {
    const w = Math.min(8, 5 + Math.floor(levelNo / 6));
    const h = Math.min(10, 7 + Math.floor(levelNo / 5));
    const target = Math.min(Math.floor(w * h * (0.38 + Math.min(0.14, levelNo * 0.006)) / 2), 5 + levelNo);
    const wantDepth = Math.min(7, 2 + Math.floor(levelNo / 3));
    let best = null, bestDepth = -1;
    for (let attempt = 0; attempt < 300; attempt++) {
      const r = rng(levelNo * 7331 + attempt * 101 + 5);
      const L = { w, h, cars: [] };
      const g = new Int16Array(w * h).fill(-1);
      let tries = 0;
      while (L.cars.length < target && tries++ < 600) {
        const dir = ['up', 'down', 'left', 'right'][Math.floor(r() * 4)];
        const len = r() < 0.2 && levelNo > 3 ? 3 : 2;
        const x = Math.floor(r() * w), y = Math.floor(r() * h);
        const c = { x, y, len, dir, color: Math.floor(r() * 8) };
        const cs = cells(c);
        if (cs.some(([cx, cy]) => cx < 0 || cy < 0 || cx >= w || cy >= h || g[cy * w + cx] >= 0)) continue;
        L.cars.push(c);
        for (const [cx, cy] of cs) g[cy * w + cx] = L.cars.length - 1;
        if (solveDepth(L) < 0) {
          L.cars.pop();
          for (const [cx, cy] of cs) g[cy * w + cx] = -1;
        }
      }
      const d = solveDepth(L);
      if (d < 0 || L.cars.length < target * 0.8) continue;
      if (d >= wantDepth) return Object.assign(L, { depth: d });
      if (d > bestDepth) { best = L; bestDepth = d; }
    }
    return Object.assign(best, { depth: bestDepth });
  }

  const api = { DIRS, cells, blocker, occupancy, solveDepth, generate };
  root.JamGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
