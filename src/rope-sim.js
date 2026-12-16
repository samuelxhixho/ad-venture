// SNIP & SNACK physics: a heavy fruit hangs from ropes (verlet chains). Cut ropes, let it fall,
// bounce it off ramps and pegs into the hero's basket; spikes and the floor lose.
// Deterministic fixed-step sim so tests can replay strategies headlessly.
'use strict';

(function (root) {
  const DT = 1 / 120;          // physics step
  const GRAV = 1500;           // px/s^2
  const BALL_R = 16;
  const SEG = 26;              // rope segment length
  const ITER = 14;
  const FLOOR = 900;
  const GOAL_HOLD = 0.25;      // seconds inside the basket to count

  function make(L) {
    const S = {
      L, t: 0, result: null, why: '', goalT: 0, stillT: 0,
      ball: { x: L.ball[0], y: L.ball[1], px: L.ball[0], py: L.ball[1] },
      ropes: [], dangling: [], events: [],
    };
    L.ropes.forEach((a, i) => {
      const dx = S.ball.x - a[0], dy = S.ball.y - a[1];
      const d = Math.hypot(dx, dy);
      const n = Math.max(2, Math.round(d / SEG));
      const pts = [];
      for (let k = 0; k <= n; k++) {
        const x = a[0] + dx * k / n, y = a[1] + dy * k / n;
        pts.push({ x, y, px: x, py: y });
      }
      S.ropes.push({ id: i, pts, len: d / n, cut: false });
    });
    return S;
  }

  function nearestOnSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    const l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
    return [ax + dx * t, ay + dy * t];
  }

  function collide(S) {
    const b = S.ball, L = S.L;
    const hit = (nx, ny, pen, rest) => {
      b.x += nx * pen; b.y += ny * pen;
      let vx = b.x - b.px, vy = b.y - b.py;
      const vn = vx * nx + vy * ny;
      if (vn < 0) {
        vx -= (1 + rest) * vn * nx; vy -= (1 + rest) * vn * ny;
        // friction along the surface
        const tx = -ny, ty = nx, vt = vx * tx + vy * ty;
        vx -= vt * 0.02 * tx; vy -= vt * 0.02 * ty;
        if (-vn > 2.2) S.events.push({ type: 'bump', x: b.x - nx * BALL_R, y: b.y - ny * BALL_R, s: -vn });
      }
      b.px = b.x - vx; b.py = b.y - vy;
    };
    for (const s of L.segs) {
      const [qx, qy] = nearestOnSeg(b.x, b.y, s[0], s[1], s[2], s[3]);
      const dx = b.x - qx, dy = b.y - qy;
      const d = Math.hypot(dx, dy);
      if (d < BALL_R && d > 1e-6) hit(dx / d, dy / d, BALL_R - d, 0.35);
    }
    for (const c of L.pegs) {
      const dx = b.x - c[0], dy = b.y - c[1];
      const d = Math.hypot(dx, dy);
      if (d < BALL_R + c[2] && d > 1e-6) hit(dx / d, dy / d, BALL_R + c[2] - d, 0.55);
    }
    if (b.y > FLOOR - BALL_R) hit(0, -1, b.y - (FLOOR - BALL_R), 0.2);
    if (b.x < BALL_R) hit(1, 0, BALL_R - b.x, 0.3);
    if (b.x > 540 - BALL_R) hit(-1, 0, b.x - (540 - BALL_R), 0.3);
  }

  function step(S) {
    if (S.result) return;
    const b = S.ball, L = S.L;
    // integrate ball
    let vx = (b.x - b.px) * 0.9993, vy = (b.y - b.py) * 0.9993;
    b.px = b.x; b.py = b.y;
    b.x += vx; b.y += vy + GRAV * DT * DT;
    // integrate rope points
    const all = S.ropes.concat(S.dangling);
    for (const r of all) {
      for (let k = 1; k < r.pts.length; k++) {
        if (k === r.pts.length - 1 && !r.cut) continue; // the last point is the ball
        const p = r.pts[k];
        const wx = (p.x - p.px) * 0.995, wy = (p.y - p.py) * 0.995;
        p.px = p.x; p.py = p.y;
        p.x += wx; p.y += wy + GRAV * DT * DT;
      }
    }
    // constraints (ball is heavy: inverse mass 0.2)
    const live = S.ropes.filter(r => !r.cut);
    for (let it = 0; it < ITER; it++) {
      for (const r of live) {
        const pts = r.pts, n = pts.length;
        pts[n - 1].x = b.x; pts[n - 1].y = b.y;
        for (let k = 0; k < n - 1; k++) {
          const a = pts[k], c = pts[k + 1];
          const dx = c.x - a.x, dy = c.y - a.y;
          const d = Math.hypot(dx, dy) || 1e-6;
          const diff = (d - r.len) / d;
          const wa = k === 0 ? 0 : 1;
          const wc = k + 1 === n - 1 ? 0.2 : 1;
          const ws = wa + wc;
          if (wa) { a.x += dx * diff * wa / ws; a.y += dy * diff * wa / ws; }
          if (k + 1 === n - 1) { b.x -= dx * diff * wc / ws; b.y -= dy * diff * wc / ws; pts[n - 1].x = b.x; pts[n - 1].y = b.y; }
          else { c.x -= dx * diff * wc / ws; c.y -= dy * diff * wc / ws; }
        }
      }
    }
    for (const r of S.dangling) {
      for (let it = 0; it < 6; it++) {
        for (let k = 0; k < r.pts.length - 1; k++) {
          const a = r.pts[k], c = r.pts[k + 1];
          const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 1e-6, diff = (d - r.len) / d;
          if (k === 0) { c.x -= dx * diff; c.y -= dy * diff; }
          else { a.x += dx * diff / 2; a.y += dy * diff / 2; c.x -= dx * diff / 2; c.y -= dy * diff / 2; }
        }
      }
    }
    collide(S);
    for (const r of S.dangling) r.age = (r.age || 0) + DT;
    S.dangling = S.dangling.filter(r => r.age < 1.2);
    S.t += DT;

    // win / lose
    const g = L.goal;
    if (b.x > g[0] && b.x < g[0] + g[2] && b.y > g[1] && b.y < g[1] + g[3]) S.goalT += DT; else S.goalT = 0;
    if (S.goalT >= GOAL_HOLD) { S.result = 'win'; return; }
    for (const h of L.spikes) {
      if (b.x > h[0] - BALL_R * 0.6 && b.x < h[0] + h[2] + BALL_R * 0.6 && b.y > h[1] - BALL_R * 0.6) {
        S.result = 'lose'; S.why = 'spikes'; return;
      }
    }
    for (const h of L.bombs || []) {
      if (Math.hypot(b.x - h[0], b.y - h[1]) < BALL_R + h[2] - 2) { S.result = 'lose'; S.why = 'bomb'; return; }
    }
    // resting on the floor outside the basket with nothing holding it
    const held = S.ropes.some(r => !r.cut);
    const sp = Math.hypot(b.x - b.px, b.y - b.py) / DT;
    if (!held && sp < 14) S.stillT += DT; else S.stillT = 0;
    if (S.stillT > 1.2) { S.result = 'lose'; S.why = 'stuck'; }
  }

  function cut(S, i) {
    const r = S.ropes[i];
    if (!r || r.cut || S.result) return false;
    r.cut = true;
    // the loose rope keeps falling for a moment (visual only)
    S.dangling.push({ pts: r.pts.map(p => ({ x: p.x, y: p.y, px: p.px, py: p.py })), cut: true, len: r.len, age: 0 });
    S.events.push({ type: 'cut', x: r.pts[Math.floor(r.pts.length / 2)].x, y: r.pts[Math.floor(r.pts.length / 2)].y });
    return true;
  }

  // Replay cuts [[ropeIndex, seconds], ...] and run to the end. Returns the final state.
  function run(L, cuts, maxT) {
    const S = make(L);
    const list = cuts.slice().sort((a, b) => a[1] - b[1]);
    let k = 0;
    const end = maxT || (list.length ? list[list.length - 1][1] : 0) + 6;
    while (!S.result && S.t < end) {
      while (k < list.length && S.t >= list[k][1] - 1e-9) cut(S, list[k++][0]);
      step(S);
    }
    if (!S.result) S.result = 'lose', S.why = 'timeout';
    return S;
  }

  // Which ropes does the swipe segment (ax,ay)-(bx,by) cross? Returns rope indices.
  function swipe(S, ax, ay, bx, by, slop) {
    const out = [];
    for (const r of S.ropes) {
      if (r.cut) continue;
      for (let k = 0; k < r.pts.length - 1; k++) {
        const p = r.pts[k], q = r.pts[k + 1];
        if (segDist(ax, ay, bx, by, p.x, p.y, q.x, q.y) < slop) { out.push(r.id); break; }
      }
    }
    return out;
  }
  function segDist(ax, ay, bx, by, cx, cy, dx, dy) {
    if (segCross(ax, ay, bx, by, cx, cy, dx, dy)) return 0;
    const d = [
      Math.hypot(...[ax, ay].map((v, i) => v - nearestOnSeg(ax, ay, cx, cy, dx, dy)[i])),
      Math.hypot(...[bx, by].map((v, i) => v - nearestOnSeg(bx, by, cx, cy, dx, dy)[i])),
      Math.hypot(...[cx, cy].map((v, i) => v - nearestOnSeg(cx, cy, ax, ay, bx, by)[i])),
      Math.hypot(...[dx, dy].map((v, i) => v - nearestOnSeg(dx, dy, ax, ay, bx, by)[i])),
    ];
    return Math.min(...d);
  }
  function segCross(ax, ay, bx, by, cx, cy, dx, dy) {
    const o = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
    return o(ax, ay, bx, by, cx, cy) * o(ax, ay, bx, by, dx, dy) < 0 && o(cx, cy, dx, dy, ax, ay) * o(cx, cy, dx, dy, bx, by) < 0;
  }

  const api = { make, step, cut, run, swipe, DT, BALL_R, FLOOR, GOAL_HOLD };
  if (typeof module !== 'undefined') module.exports = api; else root.RopeSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
