// WATER PINS levels. Each level is a tower of 3-4 chambers held back by horizontal pins above a funnel
// into the hero room. What fills each chamber (water, lava, gold or nothing) comes from a seed, and the
// seeds in SEEDS were found by tools/find-pin2-levels.js, which plays every pin order headlessly and
// keeps only layouts with at least one winning order AND at least one losing order.
// Level n (1-based) beyond the table repeats mirrored and stricter, like Pin Rescue.
'use strict';

(function (root) {
  const FRAME = [[40, 140, 40, 888], [500, 140, 500, 888], [40, 880, 500, 880]];
  const FLOOR = 872;
  const COLUMN = [[170, 140, 170, 610], [370, 140, 370, 610], [170, 610, 222, 680], [370, 610, 318, 680], [222, 680, 222, 880], [318, 680, 318, 880]];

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

  // k pins (3 or 4) from a seed. Deterministic.
  function build(seed, k) {
    const r = rng(seed * 7919 + k * 104729 + 5);
    const ys = k === 3 ? [290, 430, 570] : [250, 360, 470, 580];
    const hs = [56, 70, 84];
    const types = ['water', 'water', 'lava', 'lava', 'gold', 'empty'];
    const chambers = [];
    for (let i = 0; i < k; i++) chambers.push(types[Math.floor(r() * types.length)]);
    const hasW = chambers.includes('water'), hasG = chambers.includes('gold');
    const collect = hasW && (!hasG || r() < 0.4) ? 'water' : 'gold';
    const pins = [], fills = [];
    for (let i = 0; i < k; i++) {
      const y = ys[i];
      pins.push(r() < 0.5 ? [170, y, 528, y] : [370, y, 12, y]);
      if (chambers[i] !== 'empty') { const h = hs[Math.floor(r() * 3)]; fills.push([chambers[i], 186, y - 6 - h, 168, h]); }
    }
    return {
      name: collect === 'water' ? 'Thirsty Hero' : 'Hot Treasure', hint: collect === 'water' ? 'Get water to the hero. Lava burns!' : 'Water cools lava. Gold is the goal.',
      walls: [...FRAME, ...COLUMN], pins, fills, hero: [270, FLOOR],
      collect, goal: 'gold', need: collect === 'water' ? 0.3 : 0.5, seed: seed >>> 0, k, chambers,
    };
  }

  // [seed, k, win orders, lose orders]  (filled in by tools/find-pin2-levels.js)
  const SEEDS = [
    [1, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // water water/water/lava wins 3/6
    [13, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // water water/water/lava wins 3/6
    [22, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // water empty/water/lava wins 3/6
    [24, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // water water/water/lava wins 3/6
    [28, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // gold gold/water/lava wins 3/6
    [36, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // water water/water/lava wins 3/6
    [44, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // gold gold/water/lava wins 3/6
    [45, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // water water/water/lava wins 3/6
    [46, 3, [[0,2,1],[2,0,1]], [[0,1,2],[1,0,2],[1,2,0]]], // gold lava/lava/gold wins 3/6
    [54, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // water lava/water/lava wins 3/6
    [56, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // water empty/water/lava wins 3/6
    [59, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // water water/water/lava wins 3/6
    [62, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // gold gold/lava/water wins 3/6
    [71, 3, [[0,1,2],[1,0,2]], [[0,2,1],[2,0,1],[2,1,0]]], // gold gold/water/lava wins 3/6
  ];

  const LEVELS = SEEDS.map(([seed, k, win, lose], i) => {
    const l = build(seed, k);
    l.win = win; l.lose = lose; l.name = l.name + ' ' + (i + 1);
    return l;
  });

  function get(n) {
    const i = (n - 1) % LEVELS.length;
    const cycle = Math.floor((n - 1) / LEVELS.length);
    const lvl = Object.assign({}, LEVELS[i]);
    lvl.mirror = cycle % 2 === 1;
    if (cycle > 0) lvl.need = Math.min(0.7, lvl.need + 0.05 * cycle);
    return lvl;
  }

  // Pin Rescue mixes both kinds: every 3rd level (3, 6, 9...) is a water level, the others are classic levels.
  const isWater = n => n % 3 === 0;
  const waterIndex = n => n / 3;                 // 1-based index into Pin2Levels.get
  const pinIndex = n => n - Math.floor(n / 3);   // 1-based index into PinLevels.get

  const api = { LEVELS, SEEDS, build, get, isWater, waterIndex, pinIndex, count: LEVELS.length };
  root.Pin2Levels = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
