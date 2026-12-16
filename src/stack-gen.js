// PERFECT STACK rules + level parameters. A block slides over the tower; tap to drop it.
// Only the overlap stays. Land within PERFECT px and it snaps exactly (no loss); three perfects
// in a row grow the block back a little. Reach the target height to win. Pure functions, so the
// tests can replay a "human" with noisy timing.
'use strict';

(function (root) {
  const MIN_W = 14;       // narrower than this and the stack is over
  const BH = 38;          // block height (px)

  function params(level) {
    const l = Math.max(1, level);
    return {
      target: Math.min(40, 8 + Math.floor(l * 0.8)),       // blocks to place
      w0: Math.max(170, Math.round(232 - l * 2)),        // starting width
      v0: Math.min(250, 150 + l * 3.5),                      // px/s at the first block
      ramp: 1.01,                                         // speed multiplier per block
      vMax: 320,
      perfect: l < 8 ? 12 : l < 20 ? 10 : 9,               // px of forgiveness
      grow: 10,                                             // regrowth after 3 perfects in a row
    };
  }

  const speed = (L, k) => Math.min(L.vMax, L.v0 * Math.pow(L.ramp, k));

  // top = {x, w} centre/width of the tower's top block; cur = {x, w} of the dropped block.
  // streak = perfects in a row so far. Returns {ok, perfect, block, cut, streak}.
  function land(L, top, cur, streak) {
    const off = cur.x - top.x;
    if (Math.abs(off) <= L.perfect) {
      streak++;
      const w = streak >= 3 ? Math.min(L.w0, top.w + L.grow) : top.w;
      return { ok: true, perfect: true, block: { x: top.x, w }, cut: null, streak };
    }
    const left = Math.max(cur.x - cur.w / 2, top.x - top.w / 2);
    const right = Math.min(cur.x + cur.w / 2, top.x + top.w / 2);
    const w = right - left;
    if (w < MIN_W) return { ok: false, perfect: false, block: null, cut: { x: cur.x, w: cur.w }, streak: 0 };
    const block = { x: (left + right) / 2, w };
    // the overhang that falls off
    const cutLeft = cur.x - cur.w / 2 < left;
    const cut = cutLeft ? { x: (cur.x - cur.w / 2 + left) / 2, w: left - (cur.x - cur.w / 2) }
      : { x: (right + cur.x + cur.w / 2) / 2, w: cur.x + cur.w / 2 - right };
    return { ok: true, perfect: false, block, cut, streak: 0 };
  }

  // Headless player: aims at the tower's centre with Gaussian timing error `sigma` seconds.
  function simulate(L, sigma, rnd) {
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
    let top = { x: 270, w: L.w0 }, streak = 0, perfects = 0;
    for (let k = 0; k < L.target; k++) {
      const cur = { x: top.x + speed(L, k) * sigma * gauss(), w: top.w };
      const r = land(L, top, cur, streak);
      if (!r.ok) return { win: false, placed: k, perfects };
      if (r.perfect) perfects++;
      streak = r.streak;
      top = r.block;
    }
    return { win: true, placed: L.target, perfects };
  }

  const api = { params, speed, land, simulate, MIN_W, BH, generate: params };
  if (typeof module !== 'undefined') module.exports = api; else root.StackGen = api;
})(typeof window !== 'undefined' ? window : globalThis);
