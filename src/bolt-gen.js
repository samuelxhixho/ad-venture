// BOLT BOARD generator + solver. Plates are stacked in layers, held by colored bolts. A bolt can be
// unscrewed only if no plate above it still covers it. Unscrewed bolts drop into a 5-slot tray;
// three of one color vanish. Tray full = lose. A plate with no bolts left falls away.
// Generation keeps only layouts the solver can clear, so every level is winnable.
'use strict';

(function (root) {
  const CAP = 5;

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

  // is point (px,py) under plate p? (rotated rectangle grown by pad)
  function covers(p, px, py, pad) {
    const dx = px - p.x, dy = py - p.y;
    const c = Math.cos(-p.a), s = Math.sin(-p.a);
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    return Math.abs(lx) <= p.w / 2 + pad && Math.abs(ly) <= p.h / 2 + pad;
  }

  function params(n) {
    const m = Math.min(10, 2 + Math.floor((n - 1) / 3));     // triples
    const colors = Math.min(6, 2 + Math.floor((n + 1) / 5));
    const N = m * 3;
    const plates = Math.max(Math.ceil(N / 3.6), Math.min(9, 2 + Math.floor(n / 3)));
    return { N, colors: Math.min(colors, m), plates: Math.min(plates, 10) };
  }

  function build(n, seed) {
    const r = rng(seed);
    const P = params(n);
    const plates = [];
    const counts = new Array(P.plates).fill(2);
    let left = P.N - 2 * P.plates;
    let guard = 0;
    while (left > 0 && guard++ < 500) {
      const i = Math.floor(r() * P.plates);
      if (counts[i] < 4) { counts[i]++; left--; }
    }
    for (let i = 0; i < P.plates; i++) {
      const w = counts[i] === 4 ? 250 + r() * 50 : counts[i] === 3 ? 200 + r() * 70 : 130 + r() * 90;
      const a = (r() - 0.5) * (n < 3 ? 0.5 : 1.7);
      let x, y;
      if (!plates.length) { x = 270; y = 430; }
      else {
        const o = plates[Math.floor(r() * plates.length)];
        x = o.x + (r() - 0.5) * 220; y = o.y + (r() - 0.5) * 190;
      }
      const hw = Math.abs(Math.cos(a)) * w / 2 + Math.abs(Math.sin(a)) * 24, hh = Math.abs(Math.sin(a)) * w / 2 + Math.abs(Math.cos(a)) * 24;
      x = Math.max(24 + hw, Math.min(516 - hw, x));
      y = Math.max(215 + hh, Math.min(655 - hh, y));
      plates.push({ x, y, w, h: 48, a, layer: i, n: counts[i], hue: Math.floor(r() * 6) });
    }
    // bolts: spread along each plate's long axis
    const slots = { 2: [-0.36, 0.36], 3: [-0.38, 0, 0.38], 4: [-0.4, -0.14, 0.14, 0.4] };
    const bolts = [];
    for (const p of plates) {
      for (const f of slots[p.n]) {
        const lx = f * p.w;
        bolts.push({ id: bolts.length, plate: p.layer, x: p.x + Math.cos(p.a) * lx, y: p.y + Math.sin(p.a) * lx, color: 0 });
      }
    }
    // colors in triples
    const cols = [];
    for (let k = 0; k < P.N / 3; k++) {
      const c = k < P.colors ? k : Math.floor(r() * P.colors);
      cols.push(c, c, c);
    }
    for (let i = cols.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cols[i], cols[j]] = [cols[j], cols[i]]; }
    bolts.forEach((b, i) => { b.color = cols[i]; });
    // which plates cover each bolt
    for (const b of bolts) b.blockers = plates.filter(p => p.layer > b.plate && covers(p, b.x, b.y, 16)).map(p => p.layer);
    return { plates, bolts, colors: P.colors, cap: CAP, n };
  }

  // ---- solver: DFS with memo; returns the list of bolt ids to tap, or null ----
  function solve(L, removed0, tray0, nodeCap) {
    const bolts = L.bolts, N = bolts.length;
    const left = new Int16Array(L.plates.length);
    const removed = new Uint8Array(N);
    for (const b of bolts) left[b.plate]++;
    if (removed0) for (const id of removed0) { removed[id] = 1; left[bolts[id].plate]--; }
    const tray = new Int8Array(L.colors + 1);
    if (tray0) for (let c = 0; c < tray0.length; c++) tray[c] = tray0[c];
    let size = 0; for (let c = 0; c < tray.length; c++) size += tray[c];
    const seen = new Set();
    let nodes = 0;
    const path = [];
    const cap = nodeCap || 40000;
    const key = () => {
      let k = '';
      for (let i = 0; i < N; i++) k += removed[i];
      return k + '|' + Array.prototype.join.call(tray, '');
    };
    function dfs(remaining) {
      if (!remaining) return true;
      if (++nodes > cap) return false;
      const k = key();
      if (seen.has(k)) return false;
      seen.add(k);
      const free = [];
      for (const b of bolts) {
        if (removed[b.id]) continue;
        let ok = true;
        for (const q of b.blockers) if (left[q] > 0) { ok = false; break; }
        if (ok) free.push(b);
      }
      // try bolts that complete a triple first, then colors already in the tray, then the rest
      free.sort((a, b) => (tray[b.color] - tray[a.color]) || (a.id - b.id));
      for (const b of free) {
        const c = b.color;
        const willClear = tray[c] === 2;
        if (!willClear && size >= CAP) continue;
        removed[b.id] = 1; left[b.plate]--;
        if (willClear) { tray[c] = 0; size -= 2; } else { tray[c]++; size++; }
        path.push(b.id);
        if (dfs(remaining - 1)) return true;
        path.pop();
        if (willClear) { tray[c] = 2; size += 2; } else { tray[c]--; size--; }
        removed[b.id] = 0; left[b.plate]++;
        if (nodes > cap) return false;
      }
      return false;
    }
    const rem = N - (removed0 ? removed0.length : 0);
    return dfs(rem) ? path.slice() : null;
  }

  // random playouts: share of games a "tap any free bolt" player clears
  function randomWinRate(L, runs, seed) {
    const r = rng(seed);
    let wins = 0;
    for (let g = 0; g < runs; g++) {
      const removed = new Uint8Array(L.bolts.length);
      const left = new Int16Array(L.plates.length);
      for (const b of L.bolts) left[b.plate]++;
      const tray = new Int8Array(L.colors + 1);
      let size = 0, ok = true;
      for (let step = 0; step < L.bolts.length; step++) {
        const free = L.bolts.filter(b => !removed[b.id] && b.blockers.every(q => left[q] === 0));
        const b = free[Math.floor(r() * free.length)];
        removed[b.id] = 1; left[b.plate]--;
        if (++tray[b.color] === 3) { tray[b.color] = 0; size -= 2; } else size++;
        if (size > CAP) { ok = false; break; }
      }
      if (ok) wins++;
    }
    return wins / runs;
  }

  // a sensible player: finish triples, feed colors already waiting, avoid starting new colors when the tray is filling
  function smartWinRate(L, runs, seed) {
    const r = rng(seed);
    let wins = 0;
    for (let g = 0; g < runs; g++) {
      const removed = new Uint8Array(L.bolts.length), left = new Int16Array(L.plates.length);
      for (const b of L.bolts) left[b.plate]++;
      const tray = new Int8Array(L.colors + 1);
      let size = 0, ok = true;
      for (let step = 0; step < L.bolts.length && ok; step++) {
        const free = L.bolts.filter(b => !removed[b.id] && b.blockers.every(q => left[q] === 0));
        const fc = {};
        for (const b of free) fc[b.color] = (fc[b.color] || 0) + 1;
        let best = null, bs = -1e9;
        for (const b of free) {
          let sc;
          if (tray[b.color] === 2) sc = 100;
          else if (tray[b.color] === 1) sc = 40 + (fc[b.color] >= 2 ? 10 : -30);
          else if (size >= 3) sc = -20;
          else sc = fc[b.color] >= 3 ? 10 : 0;
          sc += r() * 5;
          if (sc > bs) { bs = sc; best = b; }
        }
        removed[best.id] = 1; left[best.plate]--;
        if (++tray[best.color] === 3) { tray[best.color] = 0; size -= 2; } else size++;
        if (size > CAP) ok = false;
      }
      if (ok) wins++;
    }
    return wins / runs;
  }

  function generate(n) {
    const maxRate = n < 4 ? 1.01 : n < 10 ? 0.6 : n < 20 ? 0.3 : 0.12;
    let fallback = null;
    for (let attempt = 0; attempt < 300; attempt++) {
      const L = build(n, n * 1009 + attempt * 7 + 3);
      const blocked = L.bolts.filter(b => b.blockers.length).length;
      if (n >= 3 && blocked < L.bolts.length * 0.3) continue;
      const sol = solve(L, null, null, 30000);
      if (!sol) continue;
      L.sol = sol;
      L.attempt = attempt;
      if (!fallback) fallback = L;
      if (randomWinRate(L, 60, attempt + 5) <= maxRate && (n < 4 || smartWinRate(L, 60, attempt + 9) >= 0.12)) return L;
    }
    return fallback;
  }

  // Bolt Board mixes both kinds: every 3rd level (3, 6, 9...) is a screw-plate level (ScrewGen), the rest are bolt levels.
  const isScrew = n => n % 3 === 0;
  const screwIndex = n => n / 3;                 // 1-based index for ScrewGen.generate
  const boltIndex = n => n - Math.floor(n / 3);  // 1-based index for BoltGen.generate

  const api = { generate, isScrew, screwIndex, boltIndex, solve, build, covers, CAP, randomWinRate, smartWinRate };
  if (typeof module !== 'undefined') module.exports = api; else root.BoltGen = api;
})(typeof window !== 'undefined' ? window : globalThis);
