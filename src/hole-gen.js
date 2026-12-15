// HUNGRY HOLE: generator. Objects can be eaten when smaller than the hole; the hole grows by
// a share of each object's area. The generator replays "eat smallest first" so every object
// is reachable, and sets the timer from the object count.
'use strict';

(function (root) {
  const START_R = 24;
  const GROW = 0.2;      // share of eaten area added to the hole
  const FIT = 0.92;       // object radius must be < hole radius * FIT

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

  const grow = (r, objR) => Math.sqrt(r * r + GROW * objR * objR);

  // Max hole radius reachable eating in ascending order; returns -1 if some object never fits.
  function check(objs) {
    let r = START_R;
    for (const o of objs.slice().sort((a, b) => a.r - b.r)) {
      if (o.r >= r * FIT) return -1;
      r = grow(r, o.r);
    }
    return r;
  }

  const KINDS = ['berry', 'apple', 'donut', 'box', 'bush', 'car', 'tree', 'house'];

  function generate(levelNo) {
    const r = rng(levelNo * 5153 + 11);
    const count = Math.min(70, 22 + levelNo * 3);
    const objs = [];
    let hole = START_R;
    // build in ascending order so each one fits the hole grown so far (with some slack)
    for (let i = 0; i < count; i++) {
      const maxR = hole * FIT * (0.6 + r() * 0.38);
      const minR = Math.max(5, maxR * 0.45);
      const or = Math.min(95, minR + r() * (maxR - minR));
      objs.push({ r: Math.round(or * 10) / 10 });
      hole = grow(hole, or);
    }
    // place without heavy overlap, big ones first
    const placed = [];
    objs.sort((a, b) => b.r - a.r);
    for (const o of objs) {
      let best = null;
      for (let t = 0; t < 40; t++) {
        const x = 30 + o.r + r() * (W_ - 60 - 2 * o.r), y = 170 + o.r + r() * (790 - 2 * o.r);
        let ov = 0;
        for (const p of placed) ov += Math.max(0, p.r + o.r + 4 - Math.hypot(p.x - x, p.y - y));
        if (!best || ov < best.ov) best = { x, y, ov };
        if (ov === 0) break;
      }
      const sizeRank = Math.min(KINDS.length - 1, Math.floor(Math.log2(o.r / 5 + 1) * 2.2));
      placed.push({ x: best.x, y: best.y, r: o.r, kind: KINDS[sizeRank], hue: Math.floor(r() * 360), rot: r() * 6.28 });
    }
    const time = Math.round(12 + count * 0.5);
    return { objs: placed, time, finalR: check(placed) };
  }
  const W_ = 540;

  const api = { START_R, GROW, FIT, grow, check, generate };
  root.HoleGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
