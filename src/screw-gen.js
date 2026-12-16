// SCREW PUZZLE logic. Plates are stacked in layers (higher id = on top) and held by screws.
// A screw can be turned only if no plate still on the board covers it. A screw that leaves a plate which
// has other screws left is parked in one of a few spare holes; when a plate's LAST screw comes out the plate
// falls and its parked screws vanish. A parked screw may be put back into any free empty hole of its own plate.
// Clear every plate to win. Pure functions (no DOM) so the tests can solve every level.
'use strict';

(function (root) {
  const BOARD = { x0: 62, x1: 478, y0: 190, y1: 705 };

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

  // ---------- geometry: a plate is a union of parts in local coordinates, rotated by a around (x, y) ----------
  function inPoly(pts, x, y) {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function contains(p, x, y) {
    const dx = x - p.x, dy = y - p.y, c = Math.cos(-p.a), s = Math.sin(-p.a);
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    for (const q of p.parts) {
      if (q.t === 'r') { if (lx >= q.x && lx <= q.x + q.w && ly >= q.y && ly <= q.y + q.h) return true; }
      else if (q.t === 'c') { if (Math.hypot(lx - q.x, ly - q.y) <= q.r) return true; }
      else if (inPoly(q.pts, lx, ly)) return true;
    }
    return false;
  }
  // the screw head (radius ~16) is "covered" if any part of it is under the plate
  function covers(p, x, y) {
    if (contains(p, x, y)) return true;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      if (contains(p, x + Math.cos(a) * 16, y + Math.sin(a) * 16)) return true;
    }
    return false;
  }
  // a screw fits well inside the plate (all around the head)
  function roomy(p, x, y, pad) {
    if (!contains(p, x, y)) return false;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      if (!contains(p, x + Math.cos(a) * pad, y + Math.sin(a) * pad)) return false;
    }
    return true;
  }
  function radius(p) {
    let m = 10;
    for (const q of p.parts) {
      if (q.t === 'r') for (const [x, y] of [[q.x, q.y], [q.x + q.w, q.y], [q.x, q.y + q.h], [q.x + q.w, q.y + q.h]]) m = Math.max(m, Math.hypot(x, y));
      else if (q.t === 'c') m = Math.max(m, Math.hypot(q.x, q.y) + q.r);
      else for (const [x, y] of q.pts) m = Math.max(m, Math.hypot(x, y));
    }
    return m;
  }

  function makeParts(kind, r) {
    const b = (lo, hi) => lo + (hi - lo) * r();
    if (kind === 'bar') { const w = b(170, 260), h = b(46, 64); return [{ t: 'r', x: -w / 2, y: -h / 2, w, h }]; }
    if (kind === 'block') { const w = b(120, 170), h = b(96, 140); return [{ t: 'r', x: -w / 2, y: -h / 2, w, h }]; }
    if (kind === 'circle') return [{ t: 'c', x: 0, y: 0, r: b(56, 82) }];
    if (kind === 'tri') { const w = b(150, 200), h = b(130, 170); return [{ t: 'p', pts: [[-w / 2, h / 2], [w / 2, h / 2], [0, -h / 2]] }]; }
    if (kind === 'L') { const w = b(150, 200), h = b(150, 200), t = 52; return [{ t: 'r', x: -w / 2, y: -h / 2, w: t, h }, { t: 'r', x: -w / 2, y: h / 2 - t, w, h: t }]; }
    const w = b(160, 210), h = b(140, 190), t = 52; // T
    return [{ t: 'r', x: -w / 2, y: -h / 2, w, h: t }, { t: 'r', x: -t / 2, y: -h / 2, w: t, h }];
  }

  function params(n) {
    const plates = Math.min(14, 3 + Math.floor(n * 0.45));
    const maxK = n < 4 ? 3 : 4;
    const kinds = n < 3 ? ['bar', 'block', 'circle'] : n < 7 ? ['bar', 'block', 'circle', 'tri'] : ['bar', 'block', 'circle', 'tri', 'L', 'T'];
    return { plates, maxK, kinds, spares: maxK - 1 };
  }

  function build(n, seed) {
    const r = rng(seed);
    const P = params(n);
    const plates = [], holes = [];
    for (let i = 0; i < P.plates; i++) {
      let placed = null;
      for (let attempt = 0; attempt < 60 && !placed; attempt++) {
        const kind = P.kinds[Math.floor(r() * P.kinds.length)];
        const p = { id: i, kind, parts: makeParts(kind, r), x: 0, y: 0, a: (r() - 0.5) * (kind === 'bar' ? 1.6 : 2.4) };
        const rad = radius(p) * 0.8;
        if (!plates.length || r() < 0.2) { p.x = BOARD.x0 + rad + r() * Math.max(1, BOARD.x1 - BOARD.x0 - 2 * rad); p.y = BOARD.y0 + rad + r() * Math.max(1, BOARD.y1 - BOARD.y0 - 2 * rad); }
        else { const o = plates[Math.floor(r() * plates.length)]; p.x = o.x + (r() - 0.5) * 220; p.y = o.y + (r() - 0.5) * 200; }
        p.x = Math.max(BOARD.x0 + rad * 0.9, Math.min(BOARD.x1 - rad * 0.9, p.x));
        p.y = Math.max(BOARD.y0 + rad * 0.9, Math.min(BOARD.y1 - rad * 0.9, p.y));
        // screws: inside the plate, spaced from each other and from every other screw
        const want = n >= 3 && r() < 0.16 ? 1 : 2 + Math.floor(r() * (P.maxK - 1));
        const mine = [];
        for (let k = 0; k < want; k++) {
          let ok = null;
          for (let t = 0; t < 140 && !ok; t++) {
            const x = p.x + (r() * 2 - 1) * rad * 1.15, y = p.y + (r() * 2 - 1) * rad * 1.15;
            if (!roomy(p, x, y, 18)) continue;
            if (x < BOARD.x0 || x > BOARD.x1 || y < BOARD.y0 || y > BOARD.y1) continue;
            if (mine.some(m => Math.hypot(m.x - x, m.y - y) < (want === 2 ? 70 : 52))) continue;
            if (holes.some(h => Math.hypot(h.x - x, h.y - y) < 40)) continue;
            ok = { x, y };
          }
          if (ok) mine.push(ok);
        }
        if (mine.length >= (want === 1 ? 1 : 2)) { p.mine = mine; placed = p; }
      }
      if (!placed) return null;
      placed.holes = [];
      for (const m of placed.mine) { const h = { id: holes.length, plate: i, x: m.x, y: m.y }; holes.push(h); placed.holes.push(h.id); }
      delete placed.mine;
      plates.push(placed);
    }
    for (const h of holes) h.cover = plates.filter(q => q.id > h.plate && covers(q, h.x, h.y)).map(q => q.id);
    return { n, plates, holes, spares: P.spares, seed };
  }

  // ---------- state & rules ----------
  const newState = L => ({ filled: L.holes.map(() => true), gone: L.plates.map(() => false) });
  const cloneState = st => ({ filled: st.filled.slice(), gone: st.gone.slice() });
  const free = (L, st, h) => L.holes[h].cover.every(q => st.gone[q]);
  const filledCount = (L, st, p) => L.plates[p].holes.reduce((a, h) => a + (st.filled[h] ? 1 : 0), 0);
  function parked(L, st) {
    let n = 0;
    for (const p of L.plates) if (!st.gone[p.id]) n += p.holes.length - filledCount(L, st, p.id);
    return n;
  }
  function canRemove(L, st, h) {
    if (!st.filled[h]) return false;
    const p = L.holes[h].plate;
    if (st.gone[p] || !free(L, st, h)) return false;
    return filledCount(L, st, p) === 1 || parked(L, st) < L.spares;
  }
  // returns true when the plate fell
  function remove(L, st, h) {
    const p = L.holes[h].plate;
    const fell = filledCount(L, st, p) === 1;
    st.filled[h] = false;
    if (fell) st.gone[p] = true;
    return fell;
  }
  const canPut = (L, st, h) => !st.filled[h] && !st.gone[L.holes[h].plate] && free(L, st, h);
  function put(L, st, h) { st.filled[h] = true; }
  const solved = st => st.gone.every(g => g);

  // ---------- solver ----------
  // DFS with memo. Prefers finishing plates, then plates with the fewest screws left. Returns
  // { moves: [{type:'rm'|'put', hole}], spareUses, capped } or null. spareUses = removals that parked a screw
  // (every plate with k screws parks k-1 of them, so it equals the sum of (k-1) without put-backs).
  function solve(L, st0, opts = {}) {
    const st = cloneState(st0 || newState(L));
    const cap = opts.cap || 200000, allowPut = opts.allowPut !== false;
    let nodes = 0, capped = false;
    const seen = new Set(), path = [];
    const key = () => st.filled.map(b => (b ? 1 : 0)).join('');
    function dfs() {
      if (solved(st)) return true;
      if (++nodes > cap) { capped = true; return false; }
      const k = key();
      if (seen.has(k)) return false;
      seen.add(k);
      const mv = [];
      for (const h of L.holes) {
        if (canRemove(L, st, h.id)) mv.push({ type: 'rm', hole: h.id, s: filledCount(L, st, h.plate) === 1 ? -10 + h.plate * 0.01 : filledCount(L, st, h.plate) + h.plate * 0.01 });
        else if (allowPut && canPut(L, st, h.id)) mv.push({ type: 'put', hole: h.id, s: 100 });
      }
      mv.sort((a, b) => a.s - b.s);
      for (const m of mv) {
        const p = L.holes[m.hole].plate;
        let fell = false;
        if (m.type === 'rm') fell = remove(L, st, m.hole); else put(L, st, m.hole);
        path.push({ type: m.type, hole: m.hole });
        if (dfs()) return true;
        path.pop();
        if (m.type === 'rm') { st.filled[m.hole] = true; if (fell) st.gone[p] = false; } else st.filled[m.hole] = false;
        if (capped) return false;
      }
      return false;
    }
    if (!dfs()) return capped ? { moves: null, capped: true } : null;
    return { moves: path.slice(), spareUses: path.filter(m => m.type === 'rm').length - L.plates.length, capped: false };
  }

  // Taps screws in fixed id order (lowest-id removable screw first, never putting back). Returns true if it clears the board.
  function greedyIdOrder(L) {
    const st = newState(L);
    for (let guard = 0; guard < 400; guard++) {
      if (solved(st)) return true;
      const h = L.holes.find(x => canRemove(L, st, x.id));
      if (!h) return false;
      remove(L, st, h.id);
    }
    return false;
  }

  function generate(n) {
    n = Math.max(1, n | 0);
    for (let attempt = 0; attempt < 60; attempt++) {
      const L = build(n, n * 7919 + attempt * 104729 + 13);
      if (!L) continue;
      const s = solve(L, null, { allowPut: false, cap: 60000 });
      if (s && s.moves) { L.sol = s.moves; L.spareUses = s.spareUses; return L; }
    }
    throw new Error('screw level ' + n + ' failed to generate');
  }

  const api = { BOARD, generate, solve, newState, cloneState, free, filledCount, parked, canRemove, remove, canPut, put, solved, greedyIdOrder, contains, covers, params };
  root.ScrewGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
