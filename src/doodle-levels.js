// DOODLE SHIELD levels. walls: [x1,y1,x2,y2]  hero: [x, floorY]  hives: [x, y, beeCount]
// ink: how long the line may be.  sol: a reference stroke that wins (used by the tests).
'use strict';

(function (root) {
  const FLOOR = [0, 880, 540, 880];
  const arc = (cx, cy, r, a0, a1, n = 24) => {
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  };
  const PI = Math.PI;
  const dome = (x, y, r) => arc(x, y, r, PI, 2 * PI);

  const LEVELS = [
    {
      name: 'Bzzzz!', hint: 'Draw a shield around him!',
      walls: [FLOOR], hero: [270, 872], hives: [[100, 260, 8]], ink: 460,
      sol: dome(270, 872, 95),
    },
    {
      name: 'Corner Guy', hint: 'Walls help. Use less ink!',
      walls: [FLOOR, [40, 140, 40, 880]], hero: [95, 872], hives: [[430, 240, 12]], ink: 270,
      sol: arc(40, 872, 135, -PI / 2, 0),
    },
    {
      name: 'Double Trouble', hint: 'Bees from both sides.',
      walls: [FLOOR], hero: [270, 872], hives: [[80, 300, 8], [460, 300, 8]], ink: 380,
      sol: dome(270, 872, 95),
    },
    {
      name: 'Sky Ledge', hint: 'They come from below too.',
      walls: [[150, 600, 390, 600]], hero: [270, 592], hives: [[460, 840, 12]], ink: 340,
      sol: dome(270, 592, 100),
    },
    {
      name: 'Tunnel Vision', hint: 'Small gap, small line.',
      walls: [FLOOR, [40, 140, 40, 880], [40, 700, 330, 700]], hero: [150, 872], hives: [[470, 230, 14]], ink: 230,
      sol: [[330, 700], [330, 880]],
    },
    {
      name: 'Lid on It', hint: 'Close the pit.',
      walls: [FLOOR, [180, 700, 180, 880], [360, 700, 360, 880]], hero: [270, 872], hives: [[70, 200, 10], [470, 200, 10]], ink: 240,
      sol: [[178, 700], [362, 700]],
    },
    {
      name: 'Big Swarm', hint: 'That is a LOT of bees.',
      walls: [FLOOR], hero: [270, 872], hives: [[270, 200, 30]], ink: 330,
      sol: dome(270, 872, 95),
    },
    {
      name: 'Floating Island', hint: 'Mind the edges.',
      walls: [[170, 520, 370, 520]], hero: [270, 512], hives: [[60, 820, 10], [480, 200, 10]], ink: 330,
      sol: dome(270, 512, 100),
    },
    {
      name: 'Back to the Wall', hint: 'Less ink = more stars.',
      walls: [FLOOR, [500, 140, 500, 880], [90, 420, 300, 420]], hero: [445, 872], hives: [[90, 300, 16]], ink: 260,
      sol: arc(500, 872, 135, PI, 1.5 * PI),
    },
    {
      name: 'Final Buzz', hint: 'Everything at once.',
      walls: [FLOOR], hero: [270, 872], hives: [[70, 220, 12], [470, 220, 12], [270, 160, 12]], ink: 330,
      sol: dome(270, 872, 95),
    },
  ];

  function get(n) {
    const i = (n - 1) % LEVELS.length;
    const cycle = Math.floor((n - 1) / LEVELS.length);
    const base = LEVELS[i];
    const lvl = Object.assign({}, base, { seed: n * 13 + 1 });
    lvl.mirror = cycle % 2 === 1;
    if (cycle > 0) {
      lvl.name = base.name + ' ' + '+'.repeat(Math.min(cycle, 3));
      lvl.hives = base.hives.map(h => [h[0], h[1], Math.round(h[2] * (1 + 0.25 * cycle))]);
    }
    return lvl;
  }

  const api = { LEVELS, get, count: LEVELS.length };
  root.DoodleLevels = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
