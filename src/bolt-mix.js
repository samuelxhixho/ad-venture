// BOLT BOARD scene: a shell that plays BoltClassic (bolts and tray) or ScrewKind (screw plates) depending
// on the level number (BoltGen.isScrew: every 3rd level). Mode id, saves and stars stay under 'bolt'.
// On enter the chosen kind's methods are copied onto this object, so Hud and Game keep using one scene.
'use strict';

const BoltScene = {
  _kind: null,
  _own: [],
  enter(level) {
    const n = level || 1;
    const kind = BoltGen.isScrew(n) ? ScrewKind : BoltClassic;
    for (const k of this._own) delete this[k];
    this._own = Object.keys(kind).filter(k => k !== 'enter' && k !== 'icon');
    for (const k of this._own) this[k] = kind[k];
    this._kind = kind;
    kind.enter.call(this, n);
  },
};
