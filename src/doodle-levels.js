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
    {
      name: 'Pillar Pal', hint: 'Bees climb up the pillar too.',
      walls: [FLOOR, [170, 640, 370, 640], [270, 640, 270, 880]], hero: [270, 632],
      hives: [[70, 300, 12], [470, 300, 12], [110, 820, 10]], ink: 360,
      sol: dome(270, 640, 100),
    },
    {
      name: 'Funnel Vision', hint: 'Draw low, where the funnel is narrow.',
      walls: [FLOOR, [60, 430, 200, 880], [480, 430, 340, 880]], hero: [270, 872],
      hives: [[70, 200, 12], [470, 200, 12], [270, 170, 12]], ink: 245,
      sol: [[165, 790], [375, 790]],
    },
    {
      name: 'Two Doors', hint: 'One line, two entrances.',
      walls: [FLOOR, [60, 740, 480, 740], [60, 740, 60, 810], [480, 740, 480, 810]], hero: [270, 872],
      hives: [[25, 600, 10], [515, 600, 10], [270, 200, 10]], ink: 270,
      sol: [[236, 868], [236, 788], [304, 788], [304, 868]],
    },
    {
      name: 'Keyhole', hint: 'Tiny gap, tiny line.',
      walls: [FLOOR, [180, 700, 180, 880], [360, 700, 360, 880], [180, 700, 310, 700]], hero: [270, 872],
      hives: [[70, 200, 12], [470, 200, 14]], ink: 72,
      sol: [[300, 700], [362, 700]],
    },
    {
      name: 'Jailbreak', hint: 'Lock the bees in, not you out.',
      walls: [FLOOR, [40, 720, 40, 880], [150, 720, 150, 880], [390, 720, 390, 880], [500, 720, 500, 880]], hero: [270, 872],
      hives: [[95, 840, 16], [445, 840, 16]], ink: 520,
      sol: [[40, 720], [500, 720]],
    },
    {
      name: 'Swarm Alert', hint: 'Forty-eight bees. Use the shelf.',
      walls: [FLOOR, [40, 140, 40, 880], [40, 740, 230, 740]], hero: [95, 872],
      hives: [[300, 200, 16], [480, 400, 16], [480, 800, 16]], ink: 160,
      sol: [[140, 740], [140, 876]],
    },
    {
      name: 'Floating Floor', hint: 'Open on top AND underneath.',
      walls: [[170, 380, 170, 780], [370, 380, 370, 780], [170, 600, 340, 600]], hero: [255, 592],
      hives: [[270, 190, 12], [270, 880, 12], [60, 500, 8], [480, 500, 8]], ink: 360,
      sol: [[172, 490], [355, 490], [355, 612]],
    },
    {
      name: 'Skylight', hint: 'Two holes, one stroke.',
      walls: [[40, 140, 40, 880], [40, 600, 230, 600], [40, 470, 140, 470], [180, 470, 230, 470]], hero: [95, 592],
      hives: [[480, 300, 14], [300, 160, 12], [480, 800, 12]], ink: 270,
      sol: [[236, 600], [236, 466], [136, 470]],
    },
    {
      name: 'Switchback', hint: 'Bees must zigzag. Cut the maze.',
      walls: [FLOOR, [0, 540, 380, 540], [160, 700, 540, 700]], hero: [270, 872],
      hives: [[270, 200, 14], [330, 620, 14]], ink: 190,
      sol: [[230, 540], [230, 700]],
    },
    {
      name: 'Queen Bee', hint: 'Sixty bees. One diagonal.',
      walls: [FLOOR, [120, 560, 120, 880], [120, 560, 240, 560], [420, 700, 420, 880], [330, 700, 420, 700]], hero: [270, 872],
      hives: [[60, 200, 15], [270, 170, 15], [480, 200, 15], [480, 500, 15]], ink: 190,
      sol: [[238, 560], [332, 700]],
    },
    {
      name: 'Tiny House', hint: 'Walls up, roof on. Not an inch to waste.',
      walls: [[200, 500, 340, 500]], hero: [270, 492],
      hives: [[50, 500, 22], [490, 500, 22], [270, 860, 24]], ink: 250,
      sol: [[243, 500], [243, 410], [297, 410], [297, 500]],
    },
    {
      name: 'Crooked Roof', hint: 'The pit is not level. Neither is the lid.',
      walls: [FLOOR, [200, 560, 200, 880], [340, 700, 340, 880]], hero: [270, 872],
      hives: [[60, 300, 30], [480, 300, 30]], ink: 220,
      sol: [[200, 560], [340, 700]],
    },
    {
      name: 'Window Shopping', hint: 'One window is low, one is high. Bend your line.',
      walls: [FLOOR, [170, 600, 370, 600], [170, 600, 170, 790], [170, 850, 170, 880], [370, 600, 370, 640], [370, 700, 370, 880]],
      hero: [270, 872], hives: [[60, 400, 25], [480, 400, 25], [270, 200, 25]], ink: 300,
      sol: [[172, 850], [172, 790], [368, 700]],
    },
    {
      name: 'Cell Block', hint: 'The hive is locked in... with a back door.',
      walls: [FLOOR, [40, 140, 40, 880], [40, 740, 150, 740], [200, 700, 200, 790], [200, 840, 200, 880], [300, 700, 300, 880]],
      hero: [95, 872], hives: [[250, 850, 30], [460, 300, 25], [270, 200, 25]], ink: 155,
      sol: [[135, 740], [135, 878]],
    },
    {
      name: 'Zigzag Ceiling', hint: 'Two cracks, different heights. One stroke, three turns.',
      walls: [FLOOR, [130, 680, 130, 880], [410, 680, 410, 880], [130, 680, 230, 680], [250, 740, 350, 740], [370, 680, 410, 680]],
      hero: [270, 872], hives: [[50, 400, 25], [490, 400, 25], [270, 200, 30]], ink: 255,
      sol: [[228, 680], [250, 740], [350, 740], [372, 680]],
    },
    {
      name: 'Booth', hint: 'Only one door. Make it a wall.',
      walls: [[150, 600, 360, 600], [200, 500, 300, 500], [300, 500, 300, 600]], hero: [270, 592],
      hives: [[50, 560, 20], [490, 560, 15], [270, 300, 20], [270, 860, 15]], ink: 125,
      sol: [[152, 600], [202, 500]],
    },
    {
      name: 'Corner Office', hint: 'Up, then over. Two walls are free.',
      walls: [FLOOR, [530, 140, 530, 880], [380, 700, 530, 700], [270, 780, 380, 780]], hero: [490, 692],
      hives: [[40, 300, 20], [40, 840, 20], [270, 170, 15], [330, 850, 15]], ink: 178,
      sol: [[462, 700], [462, 606], [530, 606]],
    },
    {
      name: 'Split the Room', hint: 'Cut the room in two, floor to shelf.',
      walls: [FLOOR, [40, 140, 40, 880], [530, 140, 530, 880], [40, 720, 440, 720], [100, 600, 530, 600]], hero: [95, 872],
      hives: [[270, 660, 30], [480, 820, 25], [270, 200, 25]], ink: 175,
      sol: [[300, 720], [300, 878]],
    },
    {
      name: 'Roof Over Ledge', hint: 'Bees below, bees beside, bees above. Build the roof first.',
      walls: [[40, 140, 40, 880], [40, 600, 200, 600]], hero: [95, 592],
      hives: [[480, 300, 20], [480, 560, 15], [270, 860, 20], [270, 160, 15]], ink: 290,
      sol: [[42, 508], [213, 508], [213, 600]],
    },
    {
      name: 'Buzzmageddon', hint: 'Eighty bees. Think like a bee.',
      walls: [FLOOR, [200, 430, 200, 880], [340, 540, 340, 880]], hero: [270, 872],
      hives: [[60, 300, 20], [60, 700, 15], [480, 300, 20], [480, 700, 15], [270, 170, 10]], ink: 195,
      sol: [[200, 430], [340, 540]],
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
