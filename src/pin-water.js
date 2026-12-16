// Water, lava and stone ("Thirsty Hero") levels inside PIN RESCUE: every 3rd Pin Rescue level is one
// (see Pin2Levels.isWater). PinScene delegates the few water-specific bits here.
'use strict';

const PinWater = {
  bars: ['#0c4a6e', '#082f49'],

  // water collected by the thirsty hero splashes blue instead of sparkling gold; true = handled
  onEvent(sc, e) {
    if (e.type === 'coin' && sc.S.collect === 'water') {
      Sfx.limited('drink', 60, () => Sfx.tone(600 + Math.random() * 200, 0.06, 'sine', 0.07, 200));
      D.burst(sc.fx, e.x, e.y, '#7dd3fc', 3, 160, 4);
      if (sc.S.hero.gold === sc.S.need) D.floater(sc.floats, sc.S.hero.x, sc.S.hero.y - 120, 'ENOUGH!', '#7dd3fc', 32);
      return true;
    }
    return false;
  },

  stars(S) {
    const ratio = S.goldTotal ? S.hero.gold / S.goldTotal : 1;
    return ratio >= 0.7 ? 3 : ratio >= 0.45 ? 2 : 1;
  },
};
