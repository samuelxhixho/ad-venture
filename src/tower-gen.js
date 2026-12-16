// POWER TOWER generator + solver. Pure logic, testable in Node.
// Rules: the hero must clear every room of the current tower (any order) before moving on.
// Enemy: needs power > enemy, then absorbs it.  Potions: +v or xv.  Traps: -v or ÷v.
'use strict';

(function (root) {
  function rng(seed) {
    let a = seed >>> 0;
    const f = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return f;
  }

  // Returns new power, or -1 if the hero dies.
  function enter(p, room) {
    switch (room.kind) {
      case 'enemy': return p > room.v ? p + room.v : -1;
      case 'plus': return p + room.v;
      case 'mult': return p * room.v;
      case 'minus': return p - room.v > 0 ? p - room.v : -1;
      case 'div': return Math.max(1, Math.floor(p / room.v));
    }
    return p;
  }

  // Best power after clearing a whole tower, or -1 if impossible.
  function bestTower(p0, rooms) {
    const n = rooms.length;
    const best = new Array(1 << n).fill(-1);
    best[0] = p0;
    for (let m = 0; m < 1 << n; m++) {
      const p = best[m];
      if (p < 0) continue;
      for (let i = 0; i < n; i++) {
        if (m & (1 << i)) continue;
        const q = enter(p, rooms[i]);
        if (q > best[m | (1 << i)]) best[m | (1 << i)] = q;
      }
    }
    return best[(1 << n) - 1];
  }

  // One optimal order for a tower (for hints/tests).
  function bestOrder(p0, rooms) {
    const n = rooms.length;
    const best = new Array(1 << n).fill(-1), from = new Array(1 << n).fill(-1);
    best[0] = p0;
    for (let m = 0; m < 1 << n; m++) {
      const p = best[m];
      if (p < 0) continue;
      for (let i = 0; i < n; i++) {
        if (m & (1 << i)) continue;
        const q = enter(p, rooms[i]);
        const mm = m | (1 << i);
        if (q > best[mm]) { best[mm] = q; from[mm] = i; }
      }
    }
    const order = [];
    let m = (1 << n) - 1;
    if (best[m] < 0) return null;
    while (m) { const i = from[m]; order.unshift(i); m &= ~(1 << i); }
    return order;
  }

  function solve(level) {
    let p = level.start;
    for (const t of level.towers) {
      p = bestTower(p, t);
      if (p < 0) return -1;
    }
    return p;
  }

  // "Naive" play: take rooms bottom to top.
  function naive(level) {
    let p = level.start;
    for (const t of level.towers) {
      for (const r of t) { p = enter(p, r); if (p < 0) return -1; }
    }
    return p;
  }

  // Greedy play: potions now, then the weakest enemy you can beat.
  function greedy(level) {
    let p = level.start;
    for (const t of level.towers) {
      const left = t.slice();
      while (left.length) {
        let pick = left.findIndex(r => r.kind === 'plus' || r.kind === 'mult');
        if (pick < 0) {
          let bi = -1;
          left.forEach((r, i) => { if (r.kind === 'enemy' && r.v < p && (bi < 0 || r.v < left[bi].v)) bi = i; });
          pick = bi >= 0 ? bi : 0;
        }
        p = enter(p, left[pick]);
        left.splice(pick, 1);
        if (p < 0) return -1;
      }
    }
    return p;
  }

  const nice = v => (v < 20 ? Math.max(1, Math.round(v)) : v < 200 ? Math.round(v / 5) * 5 : Math.round(v / 10) * 10);

  function makeTower(r, P, size, level, last) {
    const rooms = [];
    let plan = P;
    // enemies sorted ascending in plan, then shuffled for display
    for (let i = 0; i < size; i++) {
      const roll = r();
      let room;
      if (level >= 2 && roll < 0.18) {
        room = r() < 0.5 && level >= 3 ? { kind: 'mult', v: 2 } : { kind: 'plus', v: nice(plan * (0.2 + r() * 0.4) + 2) };
      } else if (level >= 4 && roll < 0.28) {
        room = r() < 0.6 ? { kind: 'minus', v: nice(plan * (0.15 + r() * 0.2) + 1) } : { kind: 'div', v: 2 };
      } else {
        const v = nice(plan * (0.35 + r() * 0.6));
        room = { kind: 'enemy', v: Math.max(1, Math.min(v, plan - 1)) };
      }
      rooms.push(room);
      if (room.kind === 'enemy') plan += room.v;
      else if (room.kind === 'plus') plan += room.v;
      else if (room.kind === 'mult') plan *= 2;
    }
    // shuffle
    for (let i = rooms.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [rooms[i], rooms[j]] = [rooms[j], rooms[i]];
    }
    return rooms;
  }

  function generate(levelNo) {
    const towersN = levelNo < 3 ? 2 : levelNo < 8 ? 3 : 4;
    const size = Math.min(5, 2 + Math.floor((levelNo + 1) / 3));
    for (let attempt = 0; attempt < 400; attempt++) {
      const r = rng(levelNo * 4241 + attempt * 977 + 3);
      const start = 5 + Math.floor(r() * 6) + Math.floor(levelNo / 2);
      const towers = [];
      let P = start;
      let ok = true;
      for (let t = 0; t < towersN; t++) {
        const last = t === towersN - 1;
        const sz = Math.max(2, size - (t === 0 ? 1 : 0) - (last ? 1 : 0));
        const rooms = makeTower(r, P, sz, levelNo, last);
        const b = bestTower(P, rooms);
        if (b < 0) { ok = false; break; }
        if (last) {
          // boss on top, beatable only with (near) optimal play
          const k = levelNo < 3 ? 0.7 : 0.88 + r() * 0.08;
          rooms.push({ kind: 'enemy', v: Math.max(1, Math.floor(b * k) - 1), boss: true });
        }
        towers.push(rooms);
        P = bestTower(P, rooms);
        if (P < 0) { ok = false; break; }
      }
      if (!ok) continue;
      const level = { start, towers };
      if (solve(level) < 0) continue;
      const hard = levelNo >= 3 && attempt < 300;
      if (hard && (naive(level) >= 0 || greedy(level) >= 0)) continue;
      if (levelNo >= 2 && attempt < 300 && naive(level) >= 0) continue;
      return level;
    }
    // fallback: trivially solvable
    return { start: 10, towers: [[{ kind: 'enemy', v: 3 }, { kind: 'enemy', v: 8 }], [{ kind: 'enemy', v: 15, boss: true }]] };
  }

  const api = { generate, solve, naive, greedy, bestTower, bestOrder, enter };
  root.TowerGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
