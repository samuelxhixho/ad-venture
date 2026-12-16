// SNIP & SNACK levels. A level is built from (difficulty index, seed). The seeds in SEEDS were found by
// tools/find-rope-levels.js, which keeps only layouts that are solvable AND forgiving (a winning cut
// plan still wins when each cut is 0.08s early or late), so nothing needs pixel-perfect timing.
'use strict';

(function (root) {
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

  // idx: 0-based difficulty position. Returns the raw level geometry.
  function build(idx, seed, mirror) {
    const r = rng(seed * 7919 + idx * 104729 + 17);
    const between = (a, b) => a + (b - a) * r();
    const ropeN = idx < 5 ? 1 : idx < 14 ? (r() < 0.5 ? 1 : 2) : (r() < 0.45 ? 2 : 3);
    const ball = [between(150, 390), between(330, 430)];
    const ropes = [];
    for (let i = 0; i < ropeN; i++) {
      // spread the anchors around the ball (upper half plane), at least ~40 degrees apart
      const base = ropeN === 1 ? -Math.PI / 2 + between(-0.7, 0.7) : -Math.PI + (i + 0.5) / ropeN * Math.PI + between(-0.25, 0.25);
      const len = between(150, 290);
      let ax = ball[0] + Math.cos(base) * len, ay = ball[1] + Math.sin(base) * len;
      ax = Math.max(30, Math.min(510, ax));
      ay = Math.max(130, Math.min(ball[1] - 90, ay));
      ropes.push([ax, ay]);
    }
    const segs = [], pegs = [], spikes = [], bombs = [];
    const gx = between(110, 430);
    const bw = 60;
    const goal = [gx - 50, 845, 100, 55];
    segs.push([gx - bw, 805, gx - bw, 900], [gx + bw, 805, gx + bw, 900]);
    const nRamps = Math.min(5, 1 + Math.floor(idx / 6) + (r() < 0.4 ? 1 : 0));
    for (let i = 0; i < nRamps; i++) {
      const len = between(90, 190);
      const ang = (r() < 0.5 ? -1 : 1) * between(0.25, 0.7);
      const cx = between(90, 450), cy = 470 + (i + r() * 0.8) * (300 / nRamps);
      if (Math.hypot(cx - ball[0], cy - ball[1]) < 110) { i--; continue; }
      segs.push([cx - Math.cos(ang) * len / 2, cy - Math.sin(ang) * len / 2, cx + Math.cos(ang) * len / 2, cy + Math.sin(ang) * len / 2]);
      if (segs.length > 14) break;
    }
    const nPegs = idx < 6 ? 0 : Math.min(4, Math.floor((idx - 4) / 5));
    for (let i = 0; i < nPegs; i++) pegs.push([between(70, 470), between(480, 760), between(10, 16)]);
    const nSpikes = idx < 3 ? 0 : idx < 10 ? 1 : 2;
    for (let i = 0; i < nSpikes; i++) {
      const w = between(70, 110);
      const x = r() < 0.5 ? between(10, Math.max(12, gx - bw - w - 14)) : between(gx + bw + 14, 530 - w);
      if (x < gx - bw - w - 4 || x > gx + bw + 4) spikes.push([x, 872, w, 28]);
    }
    if (idx >= 18) bombs.push([between(80, 460), between(520, 740), 18]);
    const L = { ball, ropes, segs, pegs, spikes, bombs, goal, hero: [gx, 900], idx };
    if (mirror) {
      const mx = v => 540 - v;
      L.ball[0] = mx(L.ball[0]);
      L.ropes = L.ropes.map(a => [mx(a[0]), a[1]]);
      L.segs = L.segs.map(s => [mx(s[0]), s[1], mx(s[2]), s[3]]);
      L.pegs = L.pegs.map(c => [mx(c[0]), c[1], c[2]]);
      L.spikes = L.spikes.map(h => [mx(h[0] + h[2]), h[1], h[2], h[3]]);
      L.bombs = L.bombs.map(c => [mx(c[0]), c[1], c[2]]);
      L.goal = [mx(L.goal[0] + L.goal[2]), L.goal[1], L.goal[2], L.goal[3]];
      L.hero = [mx(L.hero[0]), L.hero[1]];
    }
    return L;
  }

  // SEEDS[i] = { seed, sol: [[rope, seconds], ...] } for the i-th base level; filled in by the search tool.
  const SEEDS = [
    { seed: 1, sol: [[0,0]] },
    { seed: 5, sol: [[0,0]] },
    { seed: 2, sol: [[0,0.7]] },
    { seed: 1, sol: [[0,0]] },
    { seed: 3, sol: [[0,0]] },
    { seed: 3, sol: [[0,0]] },
    { seed: 31, sol: [[0,0.35],[1,0.7]] },
    { seed: 11, sol: [[0,0.7],[1,0.7]] },
    { seed: 4, sol: [[0,0],[1,0.7]] },
    { seed: 55, sol: [[0,1.2]] },
    { seed: 4, sol: [[0,0],[1,0.7]] },
    { seed: 7, sol: [[0,0.35],[1,0.35]] },
    { seed: 19, sol: [[1,0],[0,1.2]] },
    { seed: 31, sol: [[0,0.7]] },
    { seed: 11, sol: [[2,0],[0,0.35],[1,0.7]] },
    { seed: 5, sol: [[0,0],[2,0],[1,1.2]] },
    { seed: 11, sol: [[0,0],[1,0.35],[2,1.2]] },
    { seed: 5, sol: [[0,0],[1,1.2]] },
    { seed: 15, sol: [[0,0],[1,0.35],[2,0.7]] },
    { seed: 28, sol: [[1,0],[0,1.2],[2,1.2]] },
    { seed: 10, sol: [[0,0],[1,0.35]] },
    { seed: 5, sol: [[0,0],[2,0],[1,0.35]] },
    { seed: 7, sol: [[2,0],[0,0.35],[1,0.35]] },
    { seed: 6, sol: [[0,0.35],[1,1.2],[2,1.2]] },
    { seed: 10, sol: [[2,0],[0,0.7],[1,0.7]] },
    { seed: 2, sol: [[0,0],[2,0],[1,0.35]] },
    { seed: 11, sol: [[0,0],[1,0],[2,0.35]] },
    { seed: 1, sol: [[0,0],[1,0],[2,0.35]] },
    { seed: 13, sol: [[0,0],[2,0],[1,0.7]] },
    { seed: 15, sol: [[0,0],[1,0],[2,0.35]] },
  ];

  function generate(levelNo) {
    const n = SEEDS.length;
    const i = (levelNo - 1) % n, lap = Math.floor((levelNo - 1) / n);
    const e = SEEDS[i];
    const L = build(i, e.seed, lap % 2 === 1);
    L.sol = lap % 2 === 1 ? e.sol : e.sol; // same rope order; mirrored geometry keeps the rope indices
    L.min = e.sol.length;
    L.levelNo = levelNo;
    return L;
  }

  const api = { build, generate, SEEDS, get count() { return SEEDS.length; } };
  if (typeof module !== 'undefined') module.exports = api; else root.RopeLevels = api;
})(typeof window !== 'undefined' ? window : globalThis);
