// GATE RUSH level generator. Pure logic, testable in Node.
// The generator tracks the crowd size you'd have with the best choices and sizes
// enemies and the boss from it, so good choices win and careless ones lose.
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
    f.int = (lo, hi) => lo + Math.floor(f() * (hi - lo + 1));
    return f;
  }

  function apply(g, n) {
    switch (g.op) {
      case '+': return n + g.v;
      case '-': return Math.max(0, n - g.v);
      case 'x': return n * g.v;
      case '/': return Math.floor(n / g.v);
    }
    return n;
  }

  function label(g) {
    return { '+': '+', '-': '-', 'x': 'x', '/': '÷' }[g.op] + g.v;
  }

  const nice = v => {
    if (v < 10) return Math.max(1, Math.round(v));
    if (v < 50) return Math.round(v / 5) * 5;
    if (v < 200) return Math.round(v / 10) * 10;
    return Math.round(v / 50) * 50;
  };

  function makeGates(r, best, level) {
    const goods = [];
    goods.push({ op: '+', v: nice(best * (0.4 + r() * 0.6) + 4) });
    if (best < 400) goods.push({ op: 'x', v: best < 30 && r() < 0.3 ? 3 : 2 });
    const good = goods[Math.floor(r() * goods.length)];
    let other;
    const roll = r();
    if (roll < 0.55) {
      // a plain bad gate
      other = r() < 0.5 || best < 6
        ? { op: '-', v: nice(best * (0.3 + r() * 0.4) + 1) }
        : { op: '/', v: r() < 0.7 ? 2 : 3 };
    } else {
      // two good gates: the "obvious" one is sometimes the worse one
      if (good.op === 'x') {
        const target = apply(good, best);
        const delta = (r() < 0.5 ? -1 : 1) * Math.max(2, Math.round(best * 0.25));
        other = { op: '+', v: Math.max(1, nice(target - best + delta)) };
      } else {
        other = { op: '+', v: Math.max(1, nice(good.v * (0.4 + r() * 0.4))) };
      }
      if (level < 3) other = { op: '-', v: nice(best * 0.4 + 1) };
    }
    if (apply(other, best) === apply(good, best)) other = { op: '-', v: Math.max(1, nice(best * 0.3)) };
    const swap = r() < 0.5;
    return { left: swap ? other : good, right: swap ? good : other };
  }

  function generate(level, start) {
    const r = rng(level * 7919 + 13);
    let best = start;
    const items = [];
    const segs = 5 + Math.min(10, Math.floor(level * 0.8));
    let z = 500;
    let lastType = '';
    const diff = Math.min(1, 0.75 + level * 0.025);
    for (let i = 0; i < segs; i++) {
      let type;
      if (i < 2) type = 'gates';
      else {
        const roll = r();
        type = roll < 0.45 ? 'gates' : roll < 0.78 ? 'squad' : 'saw';
        if (type === 'saw' && level < 3) type = 'gates';
        if (type === lastType && type !== 'gates') type = 'gates';
      }
      if (type === 'gates') {
        const g = makeGates(r, best, level);
        items.push({ type, z, left: g.left, right: g.right });
        best = Math.max(apply(g.left, best), apply(g.right, best));
      } else if (type === 'squad') {
        const n = Math.max(1, Math.floor(best * (0.3 + r() * 0.25) * diff));
        items.push({ type, z, n });
        best -= n;
      } else if (level >= 5 && r() < 0.5) {
        // wall with a gap: runners that don't fit through are lost
        const gap = 110 + Math.floor(r() * 50);
        const gx = Math.round((r() * 2 - 1) * (160 - gap / 2 - 10));
        items.push({ type: 'gapwall', z, gx, gap });
        best = Math.floor(best * 0.85);
      } else {
        items.push({ type, z, amp: 70 + r() * 50, speed: 1.6 + r() * 1.2 + level * 0.04, phase: r() * 6.28 });
        best = Math.floor(best * 0.88);
      }
      lastType = type;
      // gray recruits waiting by the road between obstacles (optional bonus)
      if (i > 0 && r() < 0.45) {
        items.push({ type: 'recruits', z: z + 180, x: Math.round((r() * 2 - 1) * 110), n: Math.max(2, Math.floor(best * (0.08 + r() * 0.1))) });
      }
      z += 360 + Math.floor(r() * 80);
    }
    const bossHp = Math.max(4, Math.floor(best * (0.5 + r() * 0.2) * diff));
    const bossZ = z + 150;
    return { items, best, bossHp, bossZ, stairsZ: bossZ + 260, stepCost: 1 + Math.floor(level / 3), level };
  }

  const api = { generate, apply, label };
  root.RunnerGen = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
