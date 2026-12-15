// COLOR SORT: generator + solver. A tube is an array of color ids, bottom first.
// Pour: move the top run of one color onto a tube that is empty or has the same top color, as much as fits.
'use strict';

(function (root) {
  const CAP = 4;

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

  const top = t => (t.length ? t[t.length - 1] : -1);
  function topRun(t) {
    if (!t.length) return 0;
    const c = top(t);
    let n = 0;
    for (let i = t.length - 1; i >= 0 && t[i] === c; i--) n++;
    return n;
  }

  function canPour(tubes, a, b, cap = CAP) {
    if (a === b) return false;
    const A = tubes[a], B = tubes[b];
    if (!A.length || B.length >= cap) return false;
    return !B.length || top(B) === top(A);
  }

  // Returns how many units moved.
  function pour(tubes, a, b, cap = CAP) {
    if (!canPour(tubes, a, b, cap)) return 0;
    const A = tubes[a], B = tubes[b];
    const n = Math.min(topRun(A), cap - B.length);
    for (let i = 0; i < n; i++) B.push(A.pop());
    return n;
  }

  function solved(tubes, cap = CAP) {
    return tubes.every(t => !t.length || (t.length === cap && t.every(c => c === t[0])));
  }

  const key = tubes => tubes.map(t => t.join(',')).sort().join('|');

  // Depth-first search with a visited set. Returns a list of [from,to] moves, or null.
  function solve(start, cap = CAP, limit = 200000) {
    const seen = new Set();
    const path = [];
    let nodes = 0;
    const tubes = start.map(t => t.slice());
    function moves(ts) {
      const out = [];
      for (let a = 0; a < ts.length; a++) {
        const A = ts[a];
        if (!A.length) continue;
        const run = topRun(A);
        const uniform = run === A.length;
        if (uniform && A.length === cap) continue; // finished tube
        let emptyDone = false;
        for (let b = 0; b < ts.length; b++) {
          if (!canPour(ts, a, b, cap)) continue;
          const B = ts[b];
          if (!B.length) {
            if (uniform || emptyDone) continue; // pointless or symmetric
            emptyDone = true;
          }
          // prefer moves that build on same color and fit entirely
          const score = (B.length ? 10 : 0) + (run <= cap - B.length ? 5 : 0) + B.length;
          out.push([score, a, b]);
        }
      }
      out.sort((x, y) => y[0] - x[0]);
      return out;
    }
    function dfs() {
      if (solved(tubes, cap)) return true;
      if (++nodes > limit) return false;
      const k = key(tubes);
      if (seen.has(k)) return false;
      seen.add(k);
      for (const [, a, b] of moves(tubes)) {
        const n = pour(tubes, a, b, cap);
        path.push([a, b]);
        if (dfs()) return true;
        path.pop();
        for (let i = 0; i < n; i++) tubes[a].push(tubes[b].pop());
      }
      return false;
    }
    return dfs() ? path.slice() : null;
  }

  function generate(levelNo) {
    const colors = Math.min(10, 3 + Math.floor((levelNo - 1) / 2));
    const empties = levelNo >= 18 && levelNo % 3 === 0 ? 1 : 2;
    for (let attempt = 0; attempt < 60; attempt++) {
      const r = rng(levelNo * 9176 + attempt * 31 + 7);
      const units = [];
      for (let c = 0; c < colors; c++) for (let i = 0; i < CAP; i++) units.push(c);
      for (let i = units.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [units[i], units[j]] = [units[j], units[i]];
      }
      const tubes = [];
      for (let c = 0; c < colors; c++) tubes.push(units.slice(c * CAP, c * CAP + CAP));
      for (let e = 0; e < empties; e++) tubes.push([]);
      // avoid freebies: no tube may start already solved or with 3 of a kind on top
      if (tubes.some(t => t.length && topRun(t) >= 3)) continue;
      const sol = solve(tubes, CAP, 150000);
      if (!sol) continue;
      // mystery layers: from level 12 on, lower layers of some tubes start hidden
      const hidden = tubes.map(t => t.map((_, k) => levelNo >= 12 && k < t.length - 1 && r() < Math.min(0.75, 0.3 + levelNo * 0.015)));
      return { tubes, cap: CAP, colors, par: sol.length, sol, hidden };
    }
    // fallback: easy level with 2 empties
    return generate(Math.max(1, levelNo - 2));
  }

  const api = { CAP, generate, solve, pour, canPour, solved, topRun, top };
  root.SortGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
