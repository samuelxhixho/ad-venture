// BALL SORT generator + solver. Tubes hold CAP balls (bottom -> top). A move takes the top ball of one tube
// onto another tube that is empty or has a matching top ball and room. Win: every tube empty or one full colour.
// Levels are made by shuffling a solved board with random reverse moves, so each one is solvable.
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

  function params(n) {
    const colors = Math.min(9, 3 + Math.floor((n - 1) / 4));
    const mystery = n < 6 ? 0 : Math.min(0.5, 0.1 + (n - 6) * 0.02);
    return { colors, empty: 2, mystery };
  }

  const canMove = (tubes, a, b) => {
    if (a === b) return false;
    const A = tubes[a], B = tubes[b];
    if (!A.length || B.length >= CAP) return false;
    return !B.length || B[B.length - 1] === A[A.length - 1];
  };

  function solved(tubes) {
    return tubes.every(t => t.length === 0 || (t.length === CAP && t.every(c => c === t[0])));
  }

  // lower bound-ish: balls sitting on top of a mismatch must move at least once
  function heur(tubes) {
    let h = 0;
    for (const t of tubes) {
      let ok = 0;
      while (ok < t.length && t[ok] === t[0]) ok++;
      h += t.length - ok;
    }
    return h;
  }

  const keyOf = tubes => tubes.map(t => t.join('')).sort().join('|');

  // Weighted best-first search. Returns a list of [from, to] moves or null.
  function solve(start, nodeCap) {
    const cap = nodeCap || 120000;
    if (solved(start)) return [];
    const seen = new Map();
    const open = []; // simple binary heap on f
    const push = n => { open.push(n); let i = open.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (open[p].f <= open[i].f) break; [open[p], open[i]] = [open[i], open[p]]; i = p; } };
    const pop = () => { const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < open.length && open[l].f < open[m].f) m = l; if (r < open.length && open[r].f < open[m].f) m = r; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return top; };
    const s0 = start.map(t => t.slice());
    seen.set(keyOf(s0), 0);
    push({ tubes: s0, g: 0, f: 2 * heur(s0), prev: null, mv: null });
    let nodes = 0;
    while (open.length && nodes++ < cap) {
      const n = pop();
      const T = n.tubes;
      for (let a = 0; a < T.length; a++) {
        const A = T[a];
        if (!A.length) continue;
        const mono = A.every(c => c === A[0]);
        for (let b = 0; b < T.length; b++) {
          if (!canMove(T, a, b)) continue;
          if (mono && !T[b].length) continue;       // shuffling a pure tube into an empty one gains nothing
          const nt = T.map(t => t.slice());
          nt[b].push(nt[a].pop());
          const g = n.g + 1;
          const k = keyOf(nt);
          if (seen.has(k) && seen.get(k) <= g) continue;
          seen.set(k, g);
          const node = { tubes: nt, g, f: g + 2 * heur(nt), prev: n, mv: [a, b] };
          if (solved(nt)) {
            const path = [];
            for (let c = node; c.prev; c = c.prev) path.push(c.mv);
            return path.reverse();
          }
          push(node);
        }
      }
    }
    return null;
  }

  function generate(levelNo) {
    const P = params(levelNo);
    for (let attempt = 0; attempt < 30; attempt++) {
      const r = rng(levelNo * 7919 + attempt * 104729 + 13);
      const tubes = [];
      for (let c = 0; c < P.colors; c++) tubes.push(new Array(CAP).fill(c));
      for (let e = 0; e < P.empty; e++) tubes.push([]);
      const steps = 80 + P.colors * 70 + Math.min(levelNo, 40) * 6;
      for (let s = 0; s < steps; s++) {
        // reverse move: take the top of B and put it on A (any A with room); legal if B's new top still matches
        const cand = [];
        for (let b = 0; b < tubes.length; b++) {
          if (!tubes[b].length) continue;
          const c = tubes[b][tubes[b].length - 1];
          const rest = tubes[b].length > 1 ? tubes[b][tubes[b].length - 2] : -1;
          if (rest !== -1 && rest !== c) continue;
          for (let a = 0; a < tubes.length; a++) if (a !== b && tubes[a].length < CAP) cand.push([a, b]);
        }
        if (!cand.length) break;
        const [a, b] = cand[Math.floor(r() * cand.length)];
        tubes[a].push(tubes[b].pop());
      }
      if (solved(tubes)) continue;
      // mystery balls: never the top ball, seeded
      const hidden = tubes.map(t => t.map((_, k) => k < t.length - 1 && r() < P.mystery));
      const sol = solve(tubes, 150000);
      if (!sol) continue;
      return { tubes, hidden, colors: P.colors, cap: CAP, par: sol.length, sol };
    }
    return null;
  }

  const api = { CAP, params, canMove, solved, solve, generate };
  root.BallGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
