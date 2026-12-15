// Pull-the-pin levels. Coordinates are in the 540x960 play space.
// walls: [x1,y1,x2,y2]   pins: [x1,y1,x2,y2] (handle is at x2,y2, pin slides that way)
// fills: [type, x, y, w, h]   hero/enemies: [x, floorY]
// goal: 'gold' (collect need% of gold), 'kill' (all goblins dead), 'all' (both)
'use strict';

(function (root) {
  const FRAME = [[40, 140, 40, 888], [500, 140, 500, 888], [40, 880, 500, 880]];
  const FLOOR = 872;
  // funnel into a narrow hero room
  const FUNNEL = (y0, y1) => [[40, y0, 222, y1], [500, y0, 318, y1], [222, y1, 222, 880], [318, y1, 318, 880]];

  const LEVELS = [
    {
      name: 'Easy Money',
      hint: 'Tap a pin to pull it!',
      walls: [...FRAME, ...FUNNEL(560, 660)],
      pins: [[40, 420, 528, 420]],
      fills: [['gold', 100, 300, 340, 110]],
      hero: [270, FLOOR],
      need: 0.5,
      win: [[0]], lose: [],
    },
    {
      name: 'Hot or Not',
      hint: 'Lava burns. Gold is good.',
      walls: [...FRAME, [270, 140, 270, 430], ...FUNNEL(560, 660)],
      pins: [[270, 440, 12, 440], [270, 440, 528, 440]],
      fills: [['lava', 56, 300, 200, 126], ['gold', 286, 300, 200, 126]],
      hero: [270, FLOOR],
      need: 0.5,
      win: [[1]], lose: [[0]],
    },
    {
      name: 'Cool It Down',
      hint: 'Water turns lava into stone.',
      walls: [...FRAME, [170, 140, 170, 610], [370, 140, 370, 610],
        [170, 610, 222, 680], [370, 610, 318, 680], [222, 680, 222, 880], [318, 680, 318, 880]],
      pins: [[170, 330, 528, 330], [370, 590, 12, 590]],
      fills: [['water', 186, 180, 170, 140], ['lava', 186, 450, 170, 70], ['gold', 186, 520, 170, 62]],
      hero: [270, FLOOR],
      need: 0.6,
      win: [[0, 1]], lose: [[1]],
    },
    {
      name: 'Goblin Next Door',
      hint: 'Deal with the goblin first.',
      goal: 'all',
      walls: [...FRAME, [270, 140, 270, 636]],
      pins: [[270, 642, 12, 642], [270, 642, 528, 642], [270, 650, 270, 930]],
      fills: [['gold', 56, 470, 200, 154], ['lava', 286, 500, 200, 126]],
      hero: [150, FLOOR],
      enemies: [[400, FLOOR]],
      need: 0.3,
      win: [[1, 0], [0, 1]], lose: [[2]],
    },
    {
      name: 'Hot Bath',
      hint: 'Some pins only work in the right order.',
      walls: [...FRAME,
        [230, 140, 230, 330],                    // water chamber wall
        [40, 380, 262, 470],                     // slope from water into pool
        [260, 140, 260, 400], [420, 140, 420, 640], [240, 470, 240, 640], // gold + pool column
        [440, 690, 190, 770], [190, 770, 190, 880], // slope into hero room
      ],
      pins: [[230, 340, 12, 340], [260, 420, 528, 420], [420, 650, 12, 650]],
      fills: [['water', 56, 190, 104, 140], ['gold', 276, 260, 136, 150], ['lava', 256, 560, 156, 70]],
      hero: [110, FLOOR],
      need: 0.4,
      win: [[0, 1, 2], [0, 2, 1]], lose: [[2], [1, 2]],
    },
    {
      name: 'Pick a Side',
      hint: 'Which half of the floor should go?',
      goal: 'all',
      walls: [...FRAME, [140, 140, 140, 340], [400, 140, 400, 340], [270, 356, 270, 636]],
      pins: [[270, 350, 12, 350], [270, 350, 528, 350], [270, 620, 12, 620], [270, 650, 270, 930]],
      fills: [['lava', 156, 220, 236, 116], ['gold', 56, 510, 200, 98]],
      hero: [150, FLOOR],
      enemies: [[400, FLOOR]],
      need: 0.3,
      win: [[1, 2], [2, 1]], lose: [[0, 2], [3]],
    },
    {
      name: 'Double Goblin',
      hint: 'Two goblins, one lava pool.',
      goal: 'kill',
      walls: [...FRAME, [190, 140, 190, 380], [350, 140, 350, 380],
        [270, 410, 150, 480], [270, 410, 390, 480],
        [190, 450, 190, 645], [350, 450, 350, 645]],
      pins: [[190, 250, 528, 250], [350, 370, 12, 370], [190, 650, 190, 930], [350, 650, 350, 930]],
      fills: [['water', 206, 150, 136, 90], ['lava', 206, 270, 136, 90]],
      hero: [270, FLOOR],
      enemies: [[110, FLOOR], [430, FLOOR]],
      win: [[1]], lose: [[0, 1], [2], [3]],
    },
    {
      name: 'Rock Bottom',
      hint: 'Make a floor out of lava.',
      walls: [...FRAME, [150, 140, 150, 640], [390, 140, 390, 420], [390, 520, 390, 640],
        [500, 450, 390, 520], [40, 700, 222, 780], [500, 700, 318, 780], [222, 780, 222, 880], [318, 780, 318, 880]],
      pins: [[390, 650, 12, 650], [150, 330, 528, 330], [390, 410, 528, 410]],
      fills: [['lava', 166, 560, 216, 80], ['gold', 166, 200, 216, 126], ['water', 406, 250, 88, 150]],
      hero: [270, FLOOR],
      need: 0.4,
      win: [[2, 1, 0], [2, 0, 1]], lose: [[0], [1, 0]],
    },
    {
      name: 'Hot Mess',
      hint: 'Careful: water is not always your friend.',
      goal: 'all',
      walls: [...FRAME, [140, 140, 140, 340], [400, 140, 400, 340], [270, 356, 270, 636]],
      pins: [[270, 350, 12, 350], [270, 350, 528, 350], [270, 620, 12, 620], [270, 650, 270, 930], [140, 250, 528, 250]],
      fills: [['water', 156, 160, 236, 84], ['lava', 156, 264, 236, 80], ['gold', 56, 510, 200, 98]],
      hero: [150, FLOOR],
      enemies: [[400, FLOOR]],
      need: 0.3,
      win: [[1, 2]], lose: [[0, 2], [3], [4, 1, 2]],
    },
    {
      name: 'Final Exam',
      hint: 'Everything you learned. No pressure.',
      goal: 'all',
      walls: [...FRAME, [190, 140, 190, 380], [350, 140, 350, 380],
        [270, 410, 150, 480], [270, 410, 390, 480],
        [190, 450, 190, 645], [350, 450, 350, 645]],
      pins: [[190, 250, 528, 250], [350, 370, 12, 370], [190, 650, 190, 930], [350, 650, 350, 930], [350, 600, 12, 600]],
      fills: [['water', 206, 150, 136, 90], ['lava', 206, 270, 136, 90], ['gold', 206, 480, 136, 110]],
      hero: [270, FLOOR],
      enemies: [[110, FLOOR], [430, FLOOR]],
      need: 0.35,
      win: [[1, 4], [4, 1]], lose: [[0, 1], [2], [3]],
    },

    // ---- levels 11-20 ----
    {
      name: 'Triple Shelf',
      hint: 'Not every shelf holds treasure.',
      walls: [...FRAME, [180, 140, 180, 430], [360, 140, 360, 430], ...FUNNEL(560, 660)],
      pins: [[180, 440, 37, 440], [180, 440, 360, 440], [360, 440, 503, 440]],
      fills: [['gold', 56, 340, 110, 90], ['lava', 196, 340, 150, 90], ['gold', 376, 340, 110, 90]],
      hero: [270, FLOOR],
      need: 0.6,
      win: [[0, 2], [2, 0]], lose: [[1], [0, 1]],
    },
    {
      name: 'Goblin Gate',
      hint: 'Let the lava do the talking.',
      goal: 'kill',
      walls: [...FRAME, [270, 140, 270, 640]],
      pins: [[270, 650, 270, 930], [270, 430, 503, 430]],
      fills: [['lava', 286, 330, 200, 90]],
      hero: [130, FLOOR],
      enemies: [[400, FLOOR]],
      win: [[1]], lose: [[0]],
    },
    {
      name: 'Layer Cake',
      hint: 'Work from the middle out.',
      walls: [...FRAME, [170, 140, 170, 610], [370, 140, 370, 610],
        [170, 610, 222, 680], [370, 610, 318, 680], [222, 680, 222, 880], [318, 680, 318, 880]],
      pins: [[170, 290, 528, 290], [370, 420, 12, 420], [170, 550, 528, 550]],
      fills: [['gold', 178, 240, 184, 42], ['water', 178, 336, 184, 76], ['lava', 178, 490, 184, 56]],
      hero: [270, FLOOR],
      need: 0.5,
      win: [[1, 2, 0], [0, 1, 2]], lose: [[2], [0, 2]],
    },
    {
      name: 'Lava Dam',
      hint: 'Cool the lava before you open the neck.',
      walls: [...FRAME, [200, 140, 200, 290], [340, 140, 340, 290], ...FUNNEL(560, 660)],
      pins: [[200, 300, 37, 300], [340, 300, 503, 300], [200, 300, 340, 300], [222, 700, 503, 700]],
      fills: [['lava', 56, 220, 136, 70], ['water', 356, 160, 136, 126], ['gold', 216, 220, 110, 70]],
      hero: [270, FLOOR],
      need: 0.5,
      win: [[0, 1, 3, 2], [1, 0, 3, 2]], lose: [[3], [0, 3]],
    },
    {
      name: 'Dont Cool It',
      hint: 'Sometimes you want the fire.',
      goal: 'all',
      walls: [...FRAME, [270, 140, 270, 640]],
      pins: [[270, 650, 270, 930], [270, 330, 503, 330], [270, 520, 503, 520], [270, 520, 37, 520]],
      fills: [['water', 286, 190, 200, 130], ['lava', 286, 420, 200, 90], ['gold', 56, 430, 200, 80]],
      hero: [130, FLOOR],
      enemies: [[400, FLOOR]],
      need: 0.3,
      win: [[2, 3], [3, 2]], lose: [[0], [1, 2]],
    },
    {
      name: 'Slippery Slope',
      hint: 'Gold rolls, lava drops.',
      walls: [...FRAME, [200, 140, 200, 400], [300, 140, 300, 400], [40, 480, 250, 560], ...FUNNEL(640, 720)],
      pins: [[200, 410, 37, 410], [300, 410, 503, 410], [300, 300, 503, 300]],
      fills: [['gold', 56, 300, 136, 98], ['lava', 316, 342, 176, 56], ['water', 316, 222, 176, 70]],
      hero: [270, FLOOR],
      need: 0.5,
      win: [[0], [2, 1, 0]], lose: [[1], [0, 1]],
    },
    {
      name: 'Two Fronts',
      hint: 'Goblins on both sides. Keep the doors shut.',
      goal: 'all',
      walls: [...FRAME, [190, 140, 190, 640], [350, 140, 350, 640]],
      pins: [[190, 650, 190, 930], [350, 650, 350, 930], [190, 500, 37, 500], [350, 500, 503, 500], [190, 520, 503, 520]],
      fills: [['lava', 48, 400, 134, 92], ['lava', 358, 400, 134, 92], ['gold', 198, 440, 144, 70]],
      hero: [270, FLOOR],
      enemies: [[110, FLOOR], [430, FLOOR]],
      need: 0.4,
      win: [[2, 3, 4], [4, 3, 2]], lose: [[0], [1], [2, 3, 0]],
    },
    {
      name: 'Pit Stop',
      hint: 'Aim the lava, not the hero.',
      goal: 'all',
      walls: [...FRAME, [190, 140, 190, 430], [330, 140, 330, 430], [40, 600, 170, 690],
        [222, 560, 222, 880], [318, 720, 318, 880], [500, 640, 318, 720]],
      pins: [[190, 440, 37, 440], [330, 440, 503, 440], [190, 330, 37, 330]],
      fills: [['lava', 48, 376, 134, 56], ['water', 48, 236, 134, 84], ['gold', 346, 340, 146, 92]],
      hero: [270, FLOOR],
      enemies: [[190, FLOOR]],
      need: 0.4,
      win: [[0, 1], [1, 0]], lose: [[2, 0, 1], [1]],
    },
    {
      name: 'Cake Walk',
      hint: 'Water first, but do not forget the goblin.',
      goal: 'all',
      walls: [...FRAME, [170, 140, 170, 610], [370, 140, 370, 610],
        [170, 610, 222, 680], [370, 610, 318, 680], [222, 680, 222, 880], [318, 680, 318, 880]],
      pins: [[170, 290, 528, 290], [370, 420, 12, 420], [170, 550, 528, 550], [370, 450, 503, 450]],
      fills: [['gold', 178, 240, 184, 42], ['water', 178, 336, 184, 76], ['lava', 178, 490, 184, 56], ['lava', 386, 380, 106, 62]],
      hero: [270, FLOOR],
      enemies: [[435, FLOOR]],
      need: 0.5,
      win: [[3, 1, 2, 0], [1, 2, 0, 3]], lose: [[2], [3, 0, 2]],
    },
    {
      name: 'Grand Finale',
      hint: 'Four steps. Pins have a proper order.',
      goal: 'all',
      walls: [...FRAME, [170, 140, 170, 610], [370, 140, 370, 610],
        [170, 610, 222, 680], [370, 610, 318, 680], [222, 680, 222, 880], [318, 680, 318, 880]],
      pins: [[170, 290, 528, 290], [370, 420, 12, 420], [170, 550, 528, 550], [370, 450, 503, 450], [170, 450, 37, 450]],
      fills: [['gold', 178, 240, 184, 42], ['water', 178, 336, 184, 76], ['lava', 178, 490, 184, 56],
        ['lava', 386, 380, 106, 62], ['lava', 48, 380, 114, 62]],
      hero: [270, FLOOR],
      enemies: [[105, FLOOR], [435, FLOOR]],
      need: 0.5,
      win: [[3, 4, 1, 2, 0], [1, 2, 0, 3, 4]], lose: [[2], [3, 4, 0, 2]],
    },

    // ---- levels 21-30 ----
    {
      name: 'Wet Sandwich',
      hint: 'The layers fall in a certain order. So should your pins.',
      walls: [...FRAME, [170, 140, 170, 610], [370, 140, 370, 610],
        [170, 610, 222, 680], [370, 610, 318, 680], [222, 680, 222, 880], [318, 680, 318, 880]],
      pins: [[170, 290, 528, 290], [370, 420, 12, 420], [170, 550, 528, 550]],
      fills: [['water', 178, 220, 184, 56], ['gold', 178, 344, 184, 70], ['lava', 178, 490, 184, 56]],
      hero: [270, FLOOR],
      need: 0.4,
      win: [[0, 1, 2]], lose: [[2], [1]],
    },
  ];

  // Level n (1-based). After the hand-made set, levels repeat mirrored and stricter.
  function get(n) {
    const i = (n - 1) % LEVELS.length;
    const cycle = Math.floor((n - 1) / LEVELS.length);
    const base = LEVELS[i];
    const lvl = Object.assign({}, base);
    lvl.mirror = cycle % 2 === 1;
    if (cycle > 0) {
      lvl.name = base.name + ' ' + '+'.repeat(Math.min(cycle, 3));
      lvl.need = Math.min(0.75, (base.need || 0.5) + 0.05 * cycle);
    }
    return lvl;
  }

  const api = { LEVELS, get, count: LEVELS.length };
  root.PinLevels = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
