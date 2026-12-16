// MERGE ARMY: buy units, merge equal ones (stronger), then an automatic battle.
// Pure logic (no DOM) so balance can be tested in Node.
'use strict';

(function (root) {
  const COLS = 5, ROWS = 3;
  const STEP = 1 / 60;
  const MERGE_MULT = 2.2;
  const TYPES = {
    sword: { hp: 100, dmg: 22, range: 42, cd: 0.8, speed: 70 },
    bow: { hp: 60, dmg: 16, range: 230, cd: 1.0, speed: 55 },
    giant: { hp: 280, dmg: 14, range: 46, cd: 1.2, speed: 45 },
  };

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

  const mult = lvl => Math.pow(MERGE_MULT, lvl - 1);
  function stats(type, lvl) {
    const b = TYPES[type];
    return { hp: b.hp * mult(lvl), dmg: b.dmg * mult(lvl), range: b.range, cd: b.cd, speed: b.speed };
  }
  // Rough strength for balancing: hp * dps.
  const power = (type, lvl) => { const s = stats(type, lvl); return Math.sqrt(s.hp * s.dmg / s.cd); };

  function price(type, bought) {
    return type === 'sword' ? 10 + bought * 3 : type === 'bow' ? 14 + bought * 4 : 30 + bought * 8;
  }

  // Cell centre in screen space. side 'me' is bottom, 'foe' top.
  function cellPos(side, c, r) {
    const x = 70 + c * 100;
    const y = side === 'me' ? 590 + r * 90 : 380 - r * 90;
    return [x, y];
  }

  // ----- level generation -----
  // Builds an enemy army, then weakens it until the simple greedy player wins (checked by simulation).
  function generate(levelNo) {
    const budget = 60 + levelNo * 28;
    const mine = greedyArmy(budget);
    let k = Math.min(1.0, 0.7 + levelNo * 0.02);
    for (let attempt = 0; attempt < 14; attempt++) {
      const foe = buildFoe(levelNo, budget, k, attempt);
      const B = simulate(mine, foe);
      if (B.result === 'win') return { levelNo, budget, foe };
      k *= 0.88;
    }
    return { levelNo, budget, foe: [{ type: 'sword', lvl: 1, c: 2, r: 0 }] };
  }

  function buildFoe(levelNo, budget, factor, attempt) {
    const r = rng(levelNo * 4019 + 17 + attempt * 7);
    // the enemy gets a share of what the budget could buy, merged
    const foe = [];
    let target = greedyPower(budget) * factor;
    let p = 0;
    const slots = [];
    for (let rr = 0; rr < ROWS; rr++) for (let c = 0; c < COLS; c++) slots.push([c, rr]);
    for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    let guard = 0;
    while (p < target && foe.length < COLS * ROWS && guard++ < 100) {
      const roll = r();
      const type = levelNo >= 6 && roll < 0.15 ? 'giant' : roll < 0.65 ? 'sword' : 'bow';
      const maxL = Math.max(1, Math.min(6, 1 + Math.floor(levelNo / 4)));
      let lvl = 1 + Math.floor(r() * maxL);
      while (lvl > 1 && p + power(type, lvl) > target * 1.1) lvl--;
      // swords in front rows, archers behind
      const want = type === 'bow' ? 2 : 0;
      slots.sort((a, b) => Math.abs(a[1] - want) - Math.abs(b[1] - want));
      const [c, rr] = slots.shift();
      foe.push({ type, lvl, c, r: rr });
      p += power(type, lvl);
    }
    return foe;
  }

  // What a simple player could field with this budget (used for balancing).
  function greedyArmy(budget) {
    const bought = { sword: 0, bow: 0 };
    const units = [];
    let money = budget;
    let k = 0;
    for (;;) {
      const type = k % 3 === 2 ? 'bow' : 'sword';
      const cost = price(type, bought[type]);
      if (cost > money) {
        const other = type === 'sword' ? 'bow' : 'sword';
        const c2 = price(other, bought[other]);
        if (c2 > money) break;
        money -= c2; bought[other]++; units.push({ type: other, lvl: 1 });
      } else { money -= cost; bought[type]++; units.push({ type, lvl: 1 }); }
      k++;
      if (units.length > 60) break;
    }
    // merge equal pairs until nothing merges
    let merged = true;
    while (merged) {
      merged = false;
      units.sort((a, b) => (a.type + a.lvl).localeCompare(b.type + b.lvl));
      for (let i = 0; i + 1 < units.length; i++) {
        if (units[i].type === units[i + 1].type && units[i].lvl === units[i + 1].lvl) {
          units[i].lvl++;
          units.splice(i + 1, 1);
          merged = true;
          break;
        }
      }
    }
    units.sort((a, b) => b.lvl - a.lvl);
    const army = units.slice(0, COLS * ROWS);
    // place: swords front row first, bows at the back
    const swords = army.filter(u => u.type === 'sword'), bows = army.filter(u => u.type === 'bow');
    const placed = [];
    const rowsFor = { sword: [0, 1, 2], bow: [2, 1, 0] };
    const used = new Set();
    for (const [list, type] of [[swords, 'sword'], [bows, 'bow']]) {
      for (const u of list) {
        let done = false;
        for (const rr of rowsFor[type]) {
          for (let c = 0; c < COLS && !done; c++) {
            const key = c + ',' + rr;
            if (!used.has(key)) { used.add(key); placed.push({ type: u.type, lvl: u.lvl, c, r: rr }); done = true; }
          }
          if (done) break;
        }
      }
    }
    return placed;
  }
  function greedyPower(budget) {
    return greedyArmy(budget).reduce((a, u) => a + power(u.type, u.lvl), 0);
  }

  // ----- battle -----
  function makeUnit(side, u, id) {
    const [x, y] = cellPos(side, u.c, u.r);
    const s = stats(u.type, u.lvl);
    return { id, side, type: u.type, lvl: u.lvl, x, y, hp: s.hp, max: s.hp, dmg: s.dmg, range: s.range, cd: s.cd, speed: s.speed, t: ((id * 37) % 10) / 33, alive: true, target: null, swing: 0 };
  }

  function startBattle(mine, foe) {
    let id = 0;
    const units = mine.map(u => makeUnit('me', u, id++)).concat(foe.map(u => makeUnit('foe', u, id++)));
    return { units, shots: [], time: 0, result: null, events: [] };
  }

  function stepBattle(B, dt) {
    if (B.result) return;
    B.time += dt;
    const alive = B.units.filter(u => u.alive);
    for (const u of alive) {
      u.t -= dt;
      if (u.swing > 0) u.swing -= dt;
      // nearest enemy
      let best = null, bd = Infinity;
      for (const v of alive) {
        if (v.side === u.side || !v.alive) continue;
        const d = Math.hypot(v.x - u.x, v.y - u.y);
        if (d < bd) { bd = d; best = v; }
      }
      if (!best) continue;
      u.target = best.id;
      if (bd > u.range) {
        const k = (u.speed * dt) / bd;
        u.x += (best.x - u.x) * k;
        u.y += (best.y - u.y) * k;
      } else if (u.t <= 0) {
        u.t = u.cd;
        u.swing = 0.2;
        if (u.type === 'bow') {
          B.shots.push({ x: u.x, y: u.y, tx: best.x, ty: best.y, t: 0, dur: Math.min(0.4, bd / 600), target: best.id, dmg: u.dmg, side: u.side });
        } else {
          hit(B, best, u.dmg);
        }
      }
    }
    // separation so units don't stack
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i], b = alive[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 34) { const p = (34 - d) / d * 0.5; a.x -= dx * p; a.y -= dy * p; b.x += dx * p; b.y += dy * p; }
      }
    }
    for (const s of B.shots) {
      s.t += dt;
      if (s.t >= s.dur && !s.done) {
        s.done = true;
        const v = B.units.find(u => u.id === s.target);
        if (v && v.alive) hit(B, v, s.dmg);
      }
    }
    B.shots = B.shots.filter(s => !s.done || s.t < s.dur + 0.05);
    const me = B.units.some(u => u.alive && u.side === 'me');
    const foe = B.units.some(u => u.alive && u.side === 'foe');
    if (!foe) B.result = 'win';
    else if (!me) B.result = 'lose';
    else if (B.time > 90) B.result = 'lose';
  }

  function hit(B, v, dmg) {
    v.hp -= dmg;
    B.events.push({ type: 'hit', x: v.x, y: v.y, side: v.side });
    if (v.hp <= 0 && v.alive) {
      v.alive = false;
      B.events.push({ type: 'die', x: v.x, y: v.y, side: v.side, lvl: v.lvl });
    }
  }

  function simulate(mine, foe) {
    const B = startBattle(mine, foe);
    while (!B.result) stepBattle(B, STEP);
    return B;
  }

  const api = { COLS, ROWS, TYPES, MERGE_MULT, stats, power, price, cellPos, generate, greedyArmy, startBattle, stepBattle, simulate };
  root.MergeSim = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
