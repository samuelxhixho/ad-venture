// Pull-the-pin physics: circle particles (gold, lava, water, stone) against thick
// line segments (walls and pins). No DOM here so levels can be tested in Node.
'use strict';

(function (root) {
  const R = 7;            // particle radius
  const GRAV = 1500;
  const STEP = 1 / 120;
  const PIN_T = 12;       // pin thickness
  const WALL_T = 16;
  const HERO_W = 34, HERO_H = 70;
  const ENEMY_W = 40, ENEMY_H = 58;
  const ENEMY_SPEED = 110;

  function seg(a) {
    return { x1: a[0], y1: a[1], x2: a[2], y2: a[3], t: a[4] || WALL_T };
  }

  function create(level, opts = {}) {
    const mirror = !!opts.mirror;
    const mx = x => (mirror ? 540 - x : x);
    const S = {
      walls: level.walls.map(w => {
        const s = seg(w);
        s.x1 = mx(s.x1); s.x2 = mx(s.x2);
        return s;
      }),
      pins: level.pins.map((p, i) => {
        const x1 = mx(p[0]), y1 = p[1];
        // keep the handle ring on screen: pins end just inside the outer frame
        const x2 = Math.max(37, Math.min(503, mx(p[2]))), y2 = Math.min(925, p[3]);
        const len = Math.hypot(x2 - x1, y2 - y1);
        return {
          id: i, ox1: x1, oy1: y1, ox2: x2, oy2: y2, x1, y1, x2, y2,
          t: PIN_T, dx: (x2 - x1) / len, dy: (y2 - y1) / len, len,
          state: 'in', off: 0,
        };
      }),
      parts: [],
      hero: { x: mx(level.hero[0]), y: level.hero[1], dead: false, gold: 0, deadT: 0, cause: '' },
      enemies: (level.enemies || []).map(e => ({ x: mx(e[0]), y: e[1], alive: true, attackT: 0, walkT: 0, dir: 1, deadT: 0 })),
      goal: level.goal || 'gold',
      collect: level.collect || 'gold', // particle type the hero wants ('water' = thirsty hero)
      goldTotal: 0,
      need: 0,
      time: 0,
      calmT: 0,
      result: null,  // 'win' | 'lose'
      events: [],
      acc: 0,
    };
    const rnd = mkRand(level.seed || 7);
    for (const f of level.fills) {
      const x0 = mirror ? 540 - f[1] - f[3] : f[1];
      const cols = Math.floor(f[3] / (R * 2));
      const rows = Math.floor(f[4] / (R * 2));
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = x0 + R + c * R * 2 + (r % 2 ? R * 0.5 : 0) + (rnd() - 0.5);
          const y = f[2] + R + r * R * 2 + (rnd() - 0.5);
          S.parts.push({ x, y, px: x, py: y, vx: 0, vy: 0, type: f[0], wave: 0, dead: false });
          if (f[0] === S.collect) S.goldTotal++;
        }
      }
    }
    S.need = level.goal === 'kill' ? 0 : Math.max(1, Math.ceil(S.goldTotal * (level.need || 0.5)));
    return S;
  }

  function mkRand(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Closest point on segment.
  function closest(s, px, py) {
    const ex = s.x2 - s.x1, ey = s.y2 - s.y1;
    const l2 = ex * ex + ey * ey || 1;
    let k = ((px - s.x1) * ex + (py - s.y1) * ey) / l2;
    k = k < 0 ? 0 : k > 1 ? 1 : k;
    return [s.x1 + ex * k, s.y1 + ey * k];
  }

  function segDist(s, px, py) {
    const c = closest(s, px, py);
    return Math.hypot(px - c[0], py - c[1]);
  }

  // Do segments a-b and c-d intersect (with tolerance t)?
  function segHits(ax, ay, bx, by, s) {
    const d = (bx - ax) * (s.y2 - s.y1) - (by - ay) * (s.x2 - s.x1);
    if (Math.abs(d) > 1e-9) {
      const u = ((s.x1 - ax) * (s.y2 - s.y1) - (s.y1 - ay) * (s.x2 - s.x1)) / d;
      const v = ((s.x1 - ax) * (by - ay) - (s.y1 - ay) * (bx - ax)) / d;
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return true;
    }
    // near-misses count as blocked (thick segments)
    const tol = s.t / 2 + 2;
    return segDist(s, ax, ay) < tol || segDist(s, bx, by) < tol ||
      distSegSeg(ax, ay, bx, by, s) < tol;
  }
  function distSegSeg(ax, ay, bx, by, s) {
    const a = { x1: ax, y1: ay, x2: bx, y2: by };
    return Math.min(segDist(a, s.x1, s.y1), segDist(a, s.x2, s.y2));
  }

  function solids(S) {
    const out = S.walls.slice();
    for (const p of S.pins) if (p.state !== 'gone') out.push(p);
    return out;
  }

  function pull(S, id) {
    const p = S.pins[id];
    if (!p || p.state !== 'in' || S.result) return false;
    p.state = 'out';
    S.events.push({ type: 'pull', x: p.x2, y: p.y2 });
    return true;
  }

  // Pin under a point (for taps), or -1.
  function pinAt(S, x, y, slop = 26) {
    let best = -1, bd = slop;
    for (const p of S.pins) {
      if (p.state !== 'in') continue;
      const hx = p.x2 + p.dx * 16, hy = p.y2 + p.dy * 16;
      const d = Math.min(segDist(p, x, y), Math.hypot(x - hx, y - hy) - 6);
      if (d < bd) { bd = d; best = p.id; }
    }
    return best;
  }

  function heroBox(S) {
    const h = S.hero;
    return { x0: h.x - HERO_W / 2, x1: h.x + HERO_W / 2, y0: h.y - HERO_H, y1: h.y };
  }
  function enemyBox(e) {
    return { x0: e.x - ENEMY_W / 2, x1: e.x + ENEMY_W / 2, y0: e.y - ENEMY_H, y1: e.y };
  }

  // Push particle out of a box; returns true if touching.
  function boxCollide(p, b, push) {
    const cx = p.x < b.x0 ? b.x0 : p.x > b.x1 ? b.x1 : p.x;
    const cy = p.y < b.y0 ? b.y0 : p.y > b.y1 ? b.y1 : p.y;
    let dx = p.x - cx, dy = p.y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= R + 1) return false;
    if (!push) return true;
    if (d < 1e-6) { // centre inside: push up
      p.y = b.y0 - R;
      return true;
    }
    const k = (R - d) / d;
    p.x += dx * k; p.y += dy * k;
    return true;
  }

  // Hero has gravity and stands on walls or on piles of stone/water.
  function heroFall(S, sol, dt) {
    const h = S.hero;
    h.vy = (h.vy || 0) + GRAV * dt;
    if (h.vy > 900) h.vy = 900;
    h.y += h.vy * dt;
    const FR = 12;
    for (const s of sol) {
      const fy = h.y - FR;
      const c = closest(s, h.x, fy);
      const dx = h.x - c[0], dy = fy - c[1];
      const d = Math.hypot(dx, dy);
      const minD = FR + s.t / 2;
      if (d < minD && c[1] >= fy - 2) {
        h.y -= minD - d;
        if (h.vy > 0) h.vy = 0;
      }
    }
  }

  function heroContact(S, p) {
    const h = S.hero;
    const b = heroBox(S);
    if (p.x < b.x0 - R || p.x > b.x1 + R || p.y < b.y0 - R || p.y > b.y1 + R) return;
    if (p.y > h.y - 10 && p.x > b.x0 && p.x < b.x1) {
      const over = h.y - (p.y - R);
      if (over > 0) {
        h.y -= over * 0.6;
        p.y += over * 0.4;
        if (h.vy > 0) h.vy = 0;
      }
      return;
    }
    boxCollide(p, b, true);
  }

  function canReach(S, e) {
    const h = S.hero;
    if (Math.abs(e.y - h.y) > 24) return false;
    const y = Math.min(e.y, h.y) - 22;
    for (const s of solids(S)) {
      if (segHits(e.x, y, h.x, y, s)) return false;
    }
    return true;
  }

  function substep(S, dt) {
    const parts = S.parts;
    const sol = solids(S);

    // pins sliding out
    for (const p of S.pins) {
      if (p.state === 'out') {
        p.off += dt * 1100;
        if (p.off > p.len + 30) { p.state = 'gone'; }
        p.x1 = p.ox1 + p.dx * p.off; p.y1 = p.oy1 + p.dy * p.off;
        p.x2 = p.ox2 + p.dx * p.off; p.y2 = p.oy2 + p.dy * p.off;
      }
    }

    // integrate
    for (const p of parts) {
      p.px = p.x; p.py = p.y;
      p.vy += GRAV * dt;
      p.vx *= 0.999;
      const sp = Math.hypot(p.vx, p.vy);
      if (sp > 900) { p.vx *= 900 / sp; p.vy *= 900 / sp; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.wave > 0) p.wave -= dt;
    }

    // spatial hash
    const CELL = R * 2;
    const grid = new Map();
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const k = ((p.x / CELL) | 0) * 1000 + ((p.y / CELL) | 0);
      let a = grid.get(k);
      if (!a) grid.set(k, (a = []));
      a.push(i);
    }

    heroFall(S, sol, dt);
    for (let it = 0; it < 3; it++) {
      // particle-particle
      for (let i = 0; i < parts.length; i++) {
        const a = parts[i];
        const gx = (a.x / CELL) | 0, gy = (a.y / CELL) | 0;
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const cell = grid.get((gx + ox) * 1000 + gy + oy);
            if (!cell) continue;
            for (const j of cell) {
              if (j <= i) continue;
              const b = parts[j];
              let dx = b.x - a.x, dy = b.y - a.y;
              const d2 = dx * dx + dy * dy;
              if (d2 >= 4 * R * R) continue;
              const d = Math.sqrt(d2) || 0.01;
              if (d2 < 0.0001) { dx = 0.01; dy = 0; }
              const k = (2 * R - d) / d * 0.5;
              a.x -= dx * k; a.y -= dy * k;
              b.x += dx * k; b.y += dy * k;
              if (it === 0) react(S, a, b);
            }
          }
        }
      }
      // walls & pins
      for (const p of parts) {
        for (const s of sol) {
          const minD = R + s.t / 2;
          // cheap bbox reject
          if (p.x < Math.min(s.x1, s.x2) - minD || p.x > Math.max(s.x1, s.x2) + minD ||
              p.y < Math.min(s.y1, s.y2) - minD || p.y > Math.max(s.y1, s.y2) + minD) continue;
          const c = closest(s, p.x, p.y);
          let dx = p.x - c[0], dy = p.y - c[1];
          const d = Math.hypot(dx, dy);
          if (d < minD) {
            if (d < 1e-6) { dx = 0; dy = -1; } else { dx /= d; dy /= d; }
            p.x = c[0] + dx * minD;
            p.y = c[1] + dy * minD;
          }
        }
        // hero & enemies act as solid boxes; piles under the hero lift him up
        if (p.type !== S.collect && p.type !== 'lava') heroContact(S, p);
        for (const e of S.enemies) {
          if (e.alive) boxCollide(p, enemyBox(e), p.type !== 'lava');
        }
        // screen bounds
        if (p.x < R) p.x = R;
        if (p.x > 540 - R) p.x = 540 - R;
      }
    }

    // velocities from positions
    for (const p of parts) {
      p.vx = (p.x - p.px) / dt;
      p.vy = (p.y - p.py) / dt;
    }

    // interactions with characters
    const h = S.hero;
    const hb = heroBox(S);
    hb.x0 -= 4; hb.x1 += 4; hb.y0 -= 4;
    for (const p of parts) {
      if (p.dead) continue;
      if (p.y > 1100) { p.dead = true; continue; }
      if (boxCollide(p, hb, false)) {
        if (p.type === S.collect && !h.dead) {
          p.dead = true;
          h.gold++;
          S.events.push({ type: 'coin', x: p.x, y: p.y });
        } else if (p.type === 'lava' && !h.dead) {
          killHero(S, 'lava');
        } else if (p.type === 'stone' || p.type === 'water') {
          // the hero smashes rocks and shakes off water, so he never gets buried
          p.dead = true;
          S.events.push({ type: p.type === 'stone' ? 'crumble' : 'splash', x: p.x, y: p.y });
        }
      }
      for (const e of S.enemies) {
        if (e.alive && p.type === 'lava' && boxCollide(p, enemyBox(e), false)) {
          e.alive = false;
          S.events.push({ type: 'enemyDie', x: e.x, y: e.y - 30 });
        }
      }
    }
    if (parts.some(p => p.dead)) S.parts = parts.filter(p => !p.dead);

    // enemies walk to the hero when nothing is in the way
    for (const e of S.enemies) {
      if (!e.alive) { e.deadT += dt; continue; }
      if (h.dead) continue;
      if (canReach(S, e)) {
        const dx = h.x - e.x;
        e.dir = Math.sign(dx) || 1;
        if (Math.abs(dx) > (HERO_W + ENEMY_W) / 2 + 2) {
          e.x += e.dir * ENEMY_SPEED * dt;
          e.walkT += dt;
        } else {
          e.attackT += dt;
          if (e.attackT > 0.35) killHero(S, 'enemy');
        }
      }
    }
    if (h.dead) h.deadT += dt;
  }

  function killHero(S, cause) {
    if (S.hero.dead) return;
    S.hero.dead = true;
    S.hero.cause = cause;
    S.events.push({ type: 'heroDie', cause, x: S.hero.x, y: S.hero.y - 40 });
  }

  function react(S, a, b) {
    const ta = a.type, tb = b.type;
    if ((ta === 'lava' && tb === 'water') || (ta === 'water' && tb === 'lava')) {
      a.type = b.type = 'stone';
      a.wave = b.wave = 0.08;
      S.events.push({ type: 'steam', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    } else if (ta === 'lava' && tb === 'stone' && b.wave > 0) {
      a.type = 'stone'; a.wave = 0.08;
      S.events.push({ type: 'steam', x: a.x, y: a.y });
    } else if (tb === 'lava' && ta === 'stone' && a.wave > 0) {
      b.type = 'stone'; b.wave = 0.08;
      S.events.push({ type: 'steam', x: b.x, y: b.y });
    }
  }

  function step(S, dt) {
    S.acc += Math.min(dt, 0.05);
    while (S.acc >= STEP) {
      S.acc -= STEP;
      substep(S, STEP);
      S.time += STEP;
    }
    evaluate(S, dt);
  }

  function evaluate(S, dt) {
    if (S.result) return;
    const h = S.hero;
    if (h.dead) {
      if (h.deadT > 0.8) { S.result = 'lose'; S.reason = h.cause === 'lava' ? 'Burned by lava!' : 'Caught by the goblin!'; }
      return;
    }
    let maxV = 0;
    for (const p of S.parts) {
      const v = Math.abs(p.vx) + Math.abs(p.vy);
      if (v > maxV) maxV = v;
    }
    const moving = S.pins.some(p => p.state === 'out') ||
      S.enemies.some(e => e.alive && canReach(S, e));
    if (maxV < 60 && !moving) S.calmT += dt; else S.calmT = 0;
    if (S.calmT < 0.6) return;

    const enemiesLeft = S.enemies.filter(e => e.alive).length;
    const goalMet = (S.goal === 'gold' || enemiesLeft === 0) && (S.goal === 'kill' || h.gold >= S.need);
    if (goalMet) { S.result = 'win'; return; }
    const pinsLeft = S.pins.some(p => p.state === 'in');
    if (!pinsLeft) {
      S.result = 'lose';
      S.reason = S.goal === 'kill' ? 'The goblin got away!' : S.collect === 'water' ? 'Not enough water!' : 'Not enough gold!';
    }
  }

  function drainEvents(S) {
    const e = S.events;
    S.events = [];
    return e;
  }

  const api = { R, HERO_W, HERO_H, ENEMY_W, ENEMY_H, create, step, pull, pinAt, drainEvents, canReach };
  root.PinSim = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
