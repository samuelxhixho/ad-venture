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

  // World and camera. The play field is a big open world (about 3 to 5 screens), the camera zooms out as the hole grows.
  const SPEED = 300;       // px/s on screen that a relaxed player moves the hole (the stick tops out at STICK_MAX)
  const STICK_MAX = 440;
  const zoomFor = r => Math.min(1.25, Math.max(0.45, 1.25 * Math.pow(START_R / r, 0.45)));
  const worldSize = lv => ({ w: 1000 + Math.min(200, lv * 7), h: 1800 + Math.min(400, lv * 14) });

  // Greedy "always swallow the nearest thing that fits" player. `speed` is screen px/s, so world speed is
  // speed / zoom (a big hole sees more world per screen). Returns { t: seconds, left: objects it could not eat }.
  function botTime(objs, speed, world, start) {
    let hx = start ? start.x : 270, hy = start ? start.y : 820, hr = START_R, t = 0;
    const eaten = new Array(objs.length).fill(false);
    for (let guard = 0; guard < 400; guard++) {
      let any = false;
      objs.forEach((o, i) => {
        if (eaten[i]) return;
        if (o.r < hr * FIT && Math.hypot(o.x - hx, o.y - hy) < hr - o.r * 0.35) { eaten[i] = true; hr = grow(hr, o.r); any = true; }
      });
      if (any) continue;
      let best = -1, bd = 1e9;
      objs.forEach((o, i) => {
        if (eaten[i] || o.r >= hr * FIT) return;
        const d = Math.hypot(o.x - hx, o.y - hy);
        if (d < bd) { bd = d; best = i; }
      });
      if (best < 0) break;
      const need = Math.max(0, bd - (hr - objs[best].r * 0.35) + 1);
      t += need / (speed / zoomFor(hr));
      const f = bd > 0 ? need / bd : 0;
      hx += (objs[best].x - hx) * f; hy += (objs[best].y - hy) * f;
    }
    return { t, left: eaten.filter(e => !e).length };
  }

  const KINDS = ['berry', 'apple', 'donut', 'box', 'bush', 'car', 'tree', 'house'];

  function generate(levelNo) {
    const r = rng(levelNo * 5153 + 11);
    const count = Math.min(70, 22 + levelNo * 3);
    const world = worldSize(levelNo);
    const start = { x: world.w / 2, y: world.h - 170 };
    const sizes = [];
    let hole = START_R;
    // sizes in ascending order so each one fits the hole grown so far (with some slack)
    for (let i = 0; i < count; i++) {
      const maxR = hole * FIT * (0.6 + r() * 0.38);
      const minR = Math.max(5, maxR * 0.45);
      const or = Math.min(95, minR + r() * (maxR - minR));
      sizes.push(Math.round(or * 10) / 10);
      hole = grow(hole, or);
    }
    sizes.sort((a, b) => a - b);
    // cluster centres: open space between them; the first is a short walk from the start
    const K = Math.min(9, 5 + Math.floor(levelNo / 4));
    const centers = [{ x: world.w / 2 + (r() - 0.5) * 240, y: world.h - 520 }];
    let gap = 440;
    for (let guard = 0; centers.length < K && guard < 4000; guard++) {
      const x = 230 + r() * (world.w - 460), y = 230 + r() * (world.h - 560);
      if (centers.every(c => Math.hypot(c.x - x, c.y - y) >= gap) && Math.hypot(x - start.x, y - start.y) > 380) centers.push({ x, y });
      if (guard % 300 === 299) gap *= 0.92;
    }
    centers.sort((a, b) => Math.hypot(a.x - start.x, a.y - start.y) - Math.hypot(b.x - start.x, b.y - start.y));
    const placed = [], zones = [];
    const nC = centers.length;
    for (let ci = 0; ci < nC; ci++) {
      const chunk = sizes.slice(Math.floor(ci * count / nC), Math.floor((ci + 1) * count / nC));
      if (!chunk.length) continue;
      const type = ci / nC < 0.4 ? 'park' : ci / nC < 0.7 ? 'street' : 'plaza';
      const area = chunk.reduce((a, rr) => a + Math.PI * (rr + 10) * (rr + 10) * 2.4, 0);
      const Rc = Math.max(110, Math.sqrt(area / Math.PI));
      const mine = [];
      for (const or of chunk.slice().sort((a, b) => b - a)) {
        let best = null;
        for (let t = 0; t < 50; t++) {
          const a = r() * 6.2832, d = Math.sqrt(r()) * Rc;
          const x = Math.min(world.w - or - 16, Math.max(or + 16, centers[ci].x + Math.cos(a) * d));
          const y = Math.min(world.h - or - 16, Math.max(or + 16, centers[ci].y + Math.sin(a) * d));
          let ov = 0;
          for (const p of mine) ov += Math.max(0, p.r + or + 6 - Math.hypot(p.x - x, p.y - y));
          if (!best || ov < best.ov) best = { x, y, ov };
          if (ov === 0) break;
        }
        const kind = type === 'park' ? (or < 10 ? 'berry' : or < 18 ? 'apple' : or < 30 ? 'bush' : 'tree')
          : type === 'street' ? (or < 17 ? 'box' : 'car') : (or < 24 ? 'donut' : or < 42 ? 'box' : 'house');
        const o = { x: best.x, y: best.y, r: or, kind, hue: Math.floor(r() * 360), rot: type === 'street' ? (r() < 0.5 ? 0 : 1.5708) : r() * 6.28 };
        mine.push(o); placed.push(o);
      }
      const x0 = Math.min(...mine.map(o => o.x - o.r)) - 50, x1 = Math.max(...mine.map(o => o.x + o.r)) + 50;
      const y0 = Math.min(...mine.map(o => o.y - o.r)) - 50, y1 = Math.max(...mine.map(o => o.y + o.r)) + 50;
      zones.push({ type, x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
    }
    // timer: what a sensible player needs at a relaxed pace (travel included), with slack that shrinks as levels climb
    const time = Math.round(botTime(placed, SPEED, world, start).t * Math.max(1.7, 2.6 - 0.03 * levelNo) + 5);
    return { objs: placed, time, finalR: check(placed), world, start, zones };
  }
  const W_ = 540;

  const api = { START_R, GROW, FIT, SPEED, STICK_MAX, grow, check, generate, botTime, zoomFor, worldSize };
  root.HoleGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
