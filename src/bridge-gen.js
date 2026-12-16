// BRIDGE DRAW: rules, level generator and a tiny physics sim (no DOM, so Node can test it).
// A car waits on the left cliff. The player draws one polyline (ink limited) that acts as a solid
// bridge; the car then drives right at a constant motor speed and must reach the flag.
// The car is two wheel contacts on a height field built from platforms, hill segments and the drawn line.
'use strict';

(function (root) {
  const R = 12;          // wheel radius
  const HALF = 17;       // wheel base half length
  const GRAV = 1500;
  const SPEED = 120;     // motor target speed px/s
  const MAX_GRADE = 0.9; // steeper than this stalls the car
  const LINE_UP = 5;     // the drawn plank's top sits this many px above the polyline
  const FALL_Y = 1020;
  const H = 1 / 120;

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

  function polyLen(poly) {
    let s = 0;
    for (let i = 1; i < poly.length; i++) s += Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]);
    return s;
  }

  function generate(levelNo) {
    const n = Math.max(1, levelNo | 0);
    const r = rng(n * 7717 + 31);
    const nGaps = n < 7 ? 1 : n < 18 ? 2 : 3;
    const pillarW = 50;
    // every gap must be wider than the car can hop (wheel base 34 plus a margin)
    const span = Math.min(360, Math.max(150 + n * 6, nGaps * 80 + (nGaps - 1) * pillarW));
    const gapW = (span - (nGaps - 1) * pillarW) / nGaps;
    const x1 = Math.max(70, Math.min(540 - 110 - span, 80 + Math.round((r() - 0.5) * 60)));
    const x0 = x1 + span;
    const maxDy = Math.min(110, 10 + n * 4);
    const yL = Math.round(520 + (r() - 0.5) * 60);
    // heights of the platforms after each gap, each step kept gentle (grade <= 0.45 across gap + overlap)
    const ys = [yL];
    for (let i = 0; i < nGaps; i++) {
      const lim = Math.min(maxDy, 0.45 * (gapW + 28));
      const prev = ys[ys.length - 1];
      let y = prev + (r() * 2 - 1) * lim;
      y = Math.max(420, Math.min(640, y));
      ys.push(Math.round(y));
    }
    const platforms = [{ x0: -60, x1, y: yL }];
    const gaps = [];
    let cx = x1;
    for (let i = 0; i < nGaps; i++) {
      const gx0 = cx, gx1 = cx + gapW;
      gaps.push({ x0: gx0, x1: gx1 });
      if (i < nGaps - 1) { platforms.push({ x0: gx1, x1: gx1 + pillarW, y: ys[i + 1] }); cx = gx1 + pillarW; }
      else platforms.push({ x0: gx1, x1: 600, y: ys[i + 1] });
    }
    const yR = ys[ys.length - 1];
    const segs = [];
    if (n >= 10) segs.push([x0 + 22, yR, x0 + 52, yR - 20], [x0 + 52, yR - 20, x0 + 82, yR]);
    // reference bridge: straight spans from edge to edge, resting along each pillar top
    const ref = [[x1 - 14, yL]];
    for (let k = 1; k < platforms.length; k++) {
      const p = platforms[k];
      ref.push([p.x0 + 14, p.y]);
      if (k < platforms.length - 1) ref.push([p.x1 - 14, p.y]);
    }
    const refLen = polyLen(ref);
    const f = Math.max(1.2, 1.75 - n * 0.015);
    return {
      n, platforms, gaps, segs, startX: 38, flagX: x0 + 100, flagY: yR, yL, yR,
      ref, refLen, ink: Math.round(refLen * f), span,
    };
  }

  // ---- simulation ----
  function makeSim(L, poly) {
    const segs = [];
    for (const s of L.segs) segs.push({ x1: s[0], y1: s[1], x2: s[2], y2: s[3], off: 0 });
    for (let i = 1; i < poly.length; i++) {
      segs.push({ x1: poly[i - 1][0], y1: poly[i - 1][1], x2: poly[i][0], y2: poly[i][1], off: LINE_UP });
    }
    const y0 = L.yL - R;
    return { L, segs, x: L.startX, y: y0, vx: 0, vy: 0, ang: 0, t: 0, grounded: true, result: null, reason: '', lastX: L.startX, stallT: 0, events: [], acc: 0, dustT: 0 };
  }

  // top surface y under x, ignoring anything above `thr` (so overhead planks do not catch the car)
  function surf(S, x, thr) {
    let best = Infinity;
    for (const p of S.L.platforms) if (x >= p.x0 && x <= p.x1 && p.y >= thr && p.y < best) best = p.y;
    for (const s of S.segs) {
      const lo = Math.min(s.x1, s.x2), hi = Math.max(s.x1, s.x2);
      if (x < lo || x > hi || hi - lo < 0.01) continue;
      const y = s.y1 + (s.y2 - s.y1) * ((x - s.x1) / (s.x2 - s.x1)) - s.off;
      if (y >= thr && y < best) best = y;
    }
    return best;
  }

  function sub(S) {
    const { L } = S;
    const thr = S.y + R - 22;
    const fy = surf(S, S.x + HALF, thr), ry = surf(S, S.x - HALF, thr);
    const bottom = S.y + R;
    // a wall (surface well above the wheels) just ahead blocks the car
    const ahead = surf(S, S.x + HALF + 7, bottom - 400);
    const blocked = ahead < bottom - 16;
    let target = SPEED;
    if (isFinite(fy) && isFinite(ry)) {
      const up = Math.max(0, (ry - fy) / (2 * HALF));
      target = SPEED * Math.max(0, Math.min(1, 1 - up / MAX_GRADE));
    }
    if (blocked) target = 0;
    if (S.grounded) S.vx += (target - S.vx) * Math.min(1, H * 6);
    if (blocked) S.vx = 0;
    S.x += S.vx * H;
    // vertical
    S.vy += GRAV * H;
    const ny = S.y + S.vy * H;
    const t2 = ny + R - 22;
    const sup = Math.min(surf(S, S.x + HALF, t2), surf(S, S.x - HALF, t2));
    if (isFinite(sup) && (ny + R >= sup || (S.grounded && sup - (S.y + R) <= 10))) {
      if (S.vy > 220) S.events.push({ type: 'land', x: S.x, y: sup, v: S.vy });
      S.y = sup - R; S.vy = 0; S.grounded = true;
    } else { S.y = ny; S.grounded = false; }
    const f2 = surf(S, S.x + HALF, S.y), r2 = surf(S, S.x - HALF, S.y);
    const want = S.grounded && isFinite(f2) && isFinite(r2) ? Math.atan2(f2 - r2, 2 * HALF) : S.vy * 0.0012;
    S.ang += (want - S.ang) * Math.min(1, H * 14);
    S.t += H;
    if (S.x >= L.flagX) { S.result = 'win'; S.events.push({ type: 'win', x: S.x, y: S.y }); return; }
    if (S.y > FALL_Y) { S.result = 'lose'; S.reason = 'The car fell into the pit!'; return; }
    S.stallT += H;
    if (S.stallT >= 4) {
      if (S.x - S.lastX < 3) { S.result = 'lose'; S.reason = 'The car got stuck. Keep the bridge gentle.'; return; }
      S.stallT = 0; S.lastX = S.x;
    }
    if (S.t > 30) { S.result = 'lose'; S.reason = 'Out of time.'; }
  }

  function step(S, dt) {
    S.acc += Math.min(dt, 0.05);
    while (S.acc >= H && !S.result) { S.acc -= H; sub(S); }
  }

  function simulate(L, poly) {
    const S = makeSim(L, poly || []);
    for (let i = 0; i < 40 * 120 && !S.result; i++) sub(S);
    return { result: S.result || 'lose', t: S.t, reason: S.reason };
  }

  // The reference bridge always wins (the generator guarantees it; the test proves it).
  function solve(L) {
    const res = simulate(L, L.ref);
    return { poly: L.ref, ink: polyLen(L.ref), win: res.result === 'win', t: res.t };
  }

  const api = { R, HALF, LINE_UP, generate, makeSim, step, simulate, solve, polyLen, surf };
  root.BridgeGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
