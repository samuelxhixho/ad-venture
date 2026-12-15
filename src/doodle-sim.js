// DOODLE SHIELD: draw one line, it freezes into a wall, survive the bee swarm.
// Pure logic so levels can be tested in Node with a reference stroke.
'use strict';

(function (root) {
  const STEP = 1 / 120;
  const BEE_R = 6;
  const INK_T = 10;
  const WALL_T = 16;
  const HERO_W = 34, HERO_H = 70;
  const SURVIVE = 7;

  function create(level, opts = {}) {
    const mirror = !!opts.mirror;
    const mx = x => (mirror ? 540 - x : x);
    const S = {
      walls: level.walls.map(w => ({ x1: mx(w[0]), y1: w[1], x2: mx(w[2]), y2: w[3], t: w[4] || WALL_T })),
      hero: { x: mx(level.hero[0]), y: level.hero[1], dead: false },
      hives: level.hives.map(h => ({ x: mx(h[0]), y: h[1], n: h[2] || 10, spawned: 0 })),
      ink: [],          // frozen line segments
      stroke: [],       // points being drawn
      inkMax: level.ink || 500,
      inkUsed: 0,
      bees: [],
      phase: 'draw',    // draw -> swarm -> win/lose
      t: 0,
      left: SURVIVE,
      result: null,
      events: [],
      acc: 0,
      seed: (level.seed || 11) >>> 0,
    };
    return S;
  }

  function rand(S) {
    S.seed = (S.seed + 0x6d2b79f5) >>> 0;
    let t = S.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function closest(s, px, py) {
    const ex = s.x2 - s.x1, ey = s.y2 - s.y1;
    const l2 = ex * ex + ey * ey || 1;
    let k = ((px - s.x1) * ex + (py - s.y1) * ey) / l2;
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    return [s.x1 + ex * k, s.y1 + ey * k];
  }

  function heroBox(S, pad = 0) {
    const h = S.hero;
    return { x0: h.x - HERO_W / 2 - pad, x1: h.x + HERO_W / 2 + pad, y0: h.y - HERO_H - pad, y1: h.y + pad };
  }
  function inBox(b, x, y) { return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1; }

  // ----- drawing -----
  function canDrawAt(S, x, y) {
    if (inBox(heroBox(S, 8), x, y)) return false;
    for (const h of S.hives) if (Math.hypot(x - h.x, y - h.y) < 36) return false;
    return y > 130 && y < 950 && x > 2 && x < 538;
  }

  function beginStroke(S, x, y) {
    if (S.phase !== 'draw' || !canDrawAt(S, x, y)) return false;
    S.stroke = [[x, y]];
    return true;
  }

  // Adds a point; returns false when the stroke has to stop (out of ink / blocked).
  function extendStroke(S, x, y) {
    if (S.phase !== 'draw' || !S.stroke.length) return false;
    const last = S.stroke[S.stroke.length - 1];
    let dx = x - last[0], dy = y - last[1];
    let d = Math.hypot(dx, dy);
    if (d < 4) return true;
    // sub-sample long moves so we can stop exactly at obstacles
    const n = Math.ceil(d / 6);
    for (let i = 1; i <= n; i++) {
      const px = last[0] + (dx * i) / n, py = last[1] + (dy * i) / n;
      const prev = S.stroke[S.stroke.length - 1];
      const step = Math.hypot(px - prev[0], py - prev[1]);
      if (S.inkUsed + step > S.inkMax) return false;
      if (!canDrawAt(S, px, py)) return false;
      if (step >= 5.5 || i === n) {
        S.stroke.push([px, py]);
        S.inkUsed += step;
      }
    }
    return true;
  }

  // Freeze the stroke into ink walls and release the bees.
  function endStroke(S) {
    if (S.phase !== 'draw') return false;
    if (S.stroke.length < 2) { S.stroke = []; return false; }
    for (let i = 1; i < S.stroke.length; i++) {
      const a = S.stroke[i - 1], b = S.stroke[i];
      S.ink.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], t: INK_T });
    }
    S.stroke = [];
    buildField(S);
    S.phase = 'swarm';
    S.events.push({ type: 'release' });
    return true;
  }

  // For tests: draw a whole polyline at once.
  function drawPolyline(S, pts) {
    beginStroke(S, pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) if (!extendStroke(S, pts[i][0], pts[i][1])) break;
    return endStroke(S);
  }

  // ----- pathfinding: BFS distance field from the hero over a coarse grid -----
  const CELL = 15, GW = Math.ceil(540 / CELL) + 2, GH = Math.ceil(1000 / CELL) + 2;
  function buildField(S) {
    const solids = S.walls.concat(S.ink);
    const blocked = new Uint8Array(GW * GH);
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const x = (gx - 1) * CELL + CELL / 2, y = (gy - 1) * CELL + CELL / 2;
        for (const sg of solids) {
          const c = closest(sg, x, y);
          if (Math.hypot(x - c[0], y - c[1]) < BEE_R + sg.t / 2 - 1) { blocked[gy * GW + gx] = 1; break; }
        }
      }
    }
    const dist = new Float32Array(GW * GH).fill(Infinity);
    const q = [];
    const hb = heroBox(S, BEE_R);
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        const x = (gx - 1) * CELL + CELL / 2, y = (gy - 1) * CELL + CELL / 2;
        if (inBox(hb, x, y)) { dist[gy * GW + gx] = 0; q.push(gy * GW + gx); }
      }
    }
    const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.41], [1, -1, 1.41], [-1, 1, 1.41], [-1, -1, 1.41]];
    // Dijkstra-lite: few distinct weights, a simple sorted queue is fine at this size
    let head = 0;
    while (head < q.length) {
      const i = q[head++];
      const gx = i % GW, gy = (i / GW) | 0;
      for (const [ox, oy, w] of nb) {
        const nx = gx + ox, ny = gy + oy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const j = ny * GW + nx;
        if (blocked[j]) continue;
        if (ox && oy && (blocked[gy * GW + nx] || blocked[ny * GW + gx])) continue; // no corner cutting
        const nd = dist[i] + w;
        if (nd < dist[j]) { dist[j] = nd; q.push(j); }
      }
    }
    S.field = { dist, blocked };
  }

  // Direction a bee at (x,y) should go to follow the field, or null if no path.
  function fieldDir(S, x, y) {
    const f = S.field;
    if (!f) return null;
    const gx = Math.floor(x / CELL) + 1, gy = Math.floor(y / CELL) + 1;
    let best = Infinity, bx = 0, by = 0;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const nx = gx + ox, ny = gy + oy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const d = f.dist[ny * GW + nx];
        if (d < best) { best = d; bx = (nx - 1) * CELL + CELL / 2; by = (ny - 1) * CELL + CELL / 2; }
      }
    }
    if (!isFinite(best)) return null;
    const dx = bx - x, dy = by - y, l = Math.hypot(dx, dy);
    if (l < 0.5) return null;
    return [dx / l, dy / l];
  }

  // ----- simulation -----
  function substep(S, dt) {
    S.t += dt;
    const h = S.hero;
    // spawn: each hive releases its bees over the first 1.5s
    for (const hv of S.hives) {
      const want = Math.min(hv.n, Math.ceil(hv.n * Math.min(1, (S.t + 0.05) / 1.5)));
      while (hv.spawned < want) {
        hv.spawned++;
        const a = rand(S) * Math.PI * 2;
        S.bees.push({ x: hv.x + Math.cos(a) * 10, y: hv.y + Math.sin(a) * 10, vx: Math.cos(a) * 80, vy: Math.sin(a) * 80, wob: rand(S) * 6.28, spd: 190 + rand(S) * 80 });
      }
    }
    const solids = S.walls.concat(S.ink);
    const leaving = S.left <= 0;
    for (const b of S.bees) {
      // steer toward the hero (or away once time is up)
      b.wob += dt * (4 + (b.spd % 3));
      let tx = h.x - b.x, ty = (h.y - 40) - b.y;
      if (leaving) { tx = -tx; ty = -Math.abs(ty) - 200; }
      let d = Math.hypot(tx, ty) || 1;
      const fd = leaving ? null : fieldDir(S, b.x, b.y);
      if (fd && d > 40) { tx = fd[0]; ty = fd[1]; d = 1; b.wander = 0; }
      // not getting closer? wander sideways for a moment to find a way around
      b.chk = (b.chk || 0) + dt;
      if (b.wander > 0) {
        b.wander -= dt;
        tx = b.wx; ty = b.wy; d = 1;
      } else if (b.chk > 0.6) {
        if (!fd && b.lastD !== undefined && d > b.lastD - 25 && !leaving) {
          const side = rand(S) < 0.5 ? -1 : 1;
          const px = -ty / d * side, py = tx / d * side;
          const k = 0.35 + rand(S) * 0.5;
          b.wx = px * (1 - k) + (rand(S) - 0.5) * 0.6;
          b.wy = py * (1 - k) - k * Math.sign(ty || 1);
          const l = Math.hypot(b.wx, b.wy) || 1;
          b.wx /= l; b.wy /= l;
          b.wander = 0.5 + rand(S) * 0.7;
        }
        b.lastD = d;
        b.chk = 0;
      }
      const jx = Math.cos(b.wob) * 0.6, jy = Math.sin(b.wob * 1.3) * 0.6;
      const dvx = (tx / d + jx) * b.spd, dvy = (ty / d + jy) * b.spd;
      const k = Math.min(1, dt * 2.5);
      b.vx += (dvx - b.vx) * k;
      b.vy += (dvy - b.vy) * k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      for (const s of solids) {
        const minD = BEE_R + s.t / 2;
        if (b.x < Math.min(s.x1, s.x2) - minD || b.x > Math.max(s.x1, s.x2) + minD ||
            b.y < Math.min(s.y1, s.y2) - minD || b.y > Math.max(s.y1, s.y2) + minD) continue;
        const c = closest(s, b.x, b.y);
        let nx = b.x - c[0], ny = b.y - c[1];
        const dd = Math.hypot(nx, ny);
        if (dd < minD) {
          if (dd < 1e-6) { nx = 0; ny = -1; } else { nx /= dd; ny /= dd; }
          b.x = c[0] + nx * minD;
          b.y = c[1] + ny * minD;
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) { b.vx -= 1.6 * vn * nx; b.vy -= 1.6 * vn * ny; }
          if (s.t === INK_T && Math.random() < 0.02) S.events.push({ type: 'bump', x: b.x, y: b.y });
        }
      }
      if (b.x < -60 || b.x > 600 || b.y < -100 || b.y > 1100) b.gone = true;
      if (!h.dead && !leaving && inBox(heroBox(S, BEE_R - 2), b.x, b.y)) {
        h.dead = true;
        S.events.push({ type: 'sting', x: b.x, y: b.y });
      }
    }
    // light separation so they swarm instead of stacking
    const bees = S.bees;
    for (let i = 0; i < bees.length; i++) {
      for (let j = i + 1; j < bees.length; j++) {
        const a = bees[i], c = bees[j];
        const dx = c.x - a.x, dy = c.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 100 && d2 > 0.01) {
          const d = Math.sqrt(d2), p = (10 - d) / d * 0.25;
          a.x -= dx * p; a.y -= dy * p; c.x += dx * p; c.y += dy * p;
        }
      }
    }
    if (S.bees.some(b => b.gone)) S.bees = S.bees.filter(b => !b.gone);
  }

  function step(S, dt) {
    if (S.phase !== 'swarm') return;
    S.acc += Math.min(dt, 0.05);
    while (S.acc >= STEP) {
      S.acc -= STEP;
      substep(S, STEP);
      if (!S.hero.dead) S.left -= STEP;
      if (S.hero.dead) { S.phase = 'lose'; S.result = 'lose'; S.events.push({ type: 'lose' }); return; }
      if (S.left <= -1.2) { S.phase = 'win'; S.result = 'win'; S.events.push({ type: 'win' }); return; }
    }
  }

  function stars(S) {
    const k = S.inkUsed / S.inkMax;
    return k <= 0.5 ? 3 : k <= 0.8 ? 2 : 1;
  }

  function drainEvents(S) { const e = S.events; S.events = []; return e; }

  const api = { create, step, beginStroke, extendStroke, endStroke, drawPolyline, stars, drainEvents, canDrawAt, SURVIVE, BEE_R, INK_T, HERO_W, HERO_H };
  root.DoodleSim = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
