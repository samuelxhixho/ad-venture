// TIMBER TYCOON 3D renderer: a toon-shaded low-poly three.js view of the same game state that timber.js simulates.
// It owns a WebGL canvas layered UNDER the 2D game canvas (which keeps drawing the HUD, thumbstick,
// popups and projected labels on a transparent background). Every model is built from three.js
// primitives in code; no assets. If WebGL or THREE is missing, `active` stays false and timber.js
// falls back to its 2D renderer. Game logic, economy and saves are untouched.
'use strict';

const Timber3D = (() => {
  const S = 1 / 30;                 // game px -> world units (was 1/40: the world is 1.33x bigger relative to people and buildings)
  const WW = 1900, WH = 1350;
  const API = { ok: false, active: false, noGuard: false };
  let tried = false;
  let renderer, scene, camera, canvas, sun, hemi;
  let lastKey = '', lastT = 0, clock = 0;
  const cam = { x: 0, z: 0, ready: false };
  const geo = {}, mats = {};
  const tex = {};
  let dummy, tmpM, tmpV, tmpC, toonGrad;
  let pines, rounds, decoPines, decoRounds, chars = {}, tileObjs = {}, shopGroups = [], machines = [], goods = [], fogs = [], hut, cashBills, cashGroup, drop3, smoke = [], logPool = [], coinPool = [], billPool = [], parts, partData = [];
  let palms, groundMesh, baseMesh, riverMesh, lastIsland = null, board3 = null, lab3 = null, desk3 = null, trader3 = null, iwork3 = null, boss3 = null, chest3 = null, rainbow3 = null, lavaGlows = [], volcanoFar = null, leafT = 0, winMat, winWarm, glowTex, bgCanvas, bgTex, bgLast = -9, lampBulbs = [], glowSprites = [], flies, fliesData = [], rainMesh, rainData = [], puddles, puddleAmt = 0, festGroup, festLights, festCaps = [], festSnow, festTreeGlow, lastFest = null, lastRainQ = 0, beam = null, decorX, cash3, blobMat, winW = 540, winH = 960, treeBlobs, decor, water, waterRing, butterflies = [], plaid;
  let cashShown = -1, cashBounce = 0, slowT = 0, quality = 1;
  const PART_N = 380;
  const hexRGB = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  const ISL_PAL = {
    home: null,
    tropical: { grass: '#79e0a2', plaza: '#f6e6b0', path: '#fff1c2', sky: '#6fd8ff', water: 0x22d3ee, tint: [0.92, 1.0, 1.02] },
    autumn: { grass: '#c98a3a', plaza: '#e9c58f', path: '#f1d6a0', sky: '#ffd2a0', water: 0x7aa5c9, tint: [1.0, 0.92, 0.82] },
    volcano: { grass: '#4b424f', plaza: '#6a5f70', path: '#8b7f90', sky: '#a85a48', water: 0xff6a2a, tint: [1.0, 0.82, 0.76], lava: true },
  };
  const RAIN_N = 240, FLY_N = 30;
  const POOL_LOG = 64, POOL_COIN = 48, POOL_BILL = 16;
  let vehicles = [], haulTruck = null, crate3 = null, boat3 = null, riverTex = null, gold3 = null, prodMach = {}, dock3 = null, tilePool = {}, tileFrame = 0, treeWood = [], treeSc = [], woodMats = {}, flakeT = 0;
  const N_TREES = 28;

  const col = hex => new THREE.Color(hex);
  function grad() {
    if (!toonGrad) {
      toonGrad = new THREE.DataTexture(new Uint8Array([105, 185, 255]), 3, 1, THREE.RedFormat);
      toonGrad.minFilter = toonGrad.magFilter = THREE.NearestFilter; toonGrad.generateMipmaps = false; toonGrad.needsUpdate = true;
    }
    return toonGrad;
  }
  function toon(opts) { return new THREE.MeshToonMaterial(Object.assign({ gradientMap: grad() }, opts)); }
  function mt(hex, opts) {
    const k = hex + (opts ? JSON.stringify(opts) : '');
    if (!mats[k]) mats[k] = toon(Object.assign({ color: hex }, opts || {}));
    return mats[k];
  }
  function flat(g) { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; }
  function mesh(g, color, sx, sy, sz, x, y, z, cast, parent) {
    const m = new THREE.Mesh(g, typeof color === 'object' ? color : mt(color));
    m.scale.set(sx, sy, sz); m.position.set(x, y, z);
    m.castShadow = !!cast; m.receiveShadow = false;
    if (parent) parent.add(m);
    return m;
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
  const easeOutBounce = k => {
    const n = 7.5625, d = 2.75;
    if (k < 1 / d) return n * k * k;
    if (k < 2 / d) { k -= 1.5 / d; return n * k * k + 0.75; }
    if (k < 2.5 / d) { k -= 2.25 / d; return n * k * k + 0.9375; }
    k -= 2.625 / d; return n * k * k + 0.984375;
  };
  const easeOutBack = k => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };

  // ---------- init ----------
  function init() {
    if (tried) return API.ok;
    tried = true;
    if (typeof THREE === 'undefined') return false;
    try {
      canvas = document.createElement('canvas');
      canvas.id = 'gl';
      canvas.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;display:none';
      const g = document.getElementById('game');
      g.parentNode.insertBefore(canvas, g);
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.2;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); API.ok = false; API.active = false; canvas.style.display = 'none'; });
      dummy = new THREE.Object3D(); tmpM = new THREE.Matrix4(); tmpV = new THREE.Vector3(); tmpC = new THREE.Color();
      build();
      API.ok = true;
    } catch (e) {
      console.warn('Timber3D disabled:', e && e.message);
      API.ok = false;
      if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
    return API.ok;
  }

  // ---------- procedural textures ----------
  function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function blobTex() {
    const c = cvs(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
    g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(0.6, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }
  function blob(parent, sx, sz, x, z, op) {
    const m = new THREE.Mesh(geo.blob, op ? new THREE.MeshBasicMaterial({ map: blobMat.map, transparent: true, opacity: op, depthWrite: false, color: 0x2a2250 }) : blobMat);
    m.scale.set(sx, 1, sz); m.position.set(x || 0, 0.04, z || 0); m.renderOrder = 1;
    parent.add(m); return m;
  }
  function softTex(w, h, rgb) {
    const c = cvs(128, Math.max(16, Math.round(128 * h / w))), x = c.getContext('2d');
    for (let i = 0; i < 16; i++) { const m = i * 3.2; x.fillStyle = 'rgba(' + rgb + ',0.07)'; x.beginPath(); x.roundRect ? x.roundRect(m, m, c.width - m * 2, c.height - m * 2, 22) : x.rect(m, m, c.width - m * 2, c.height - m * 2); x.fill(); }
    return new THREE.CanvasTexture(c);
  }
  function dashTex(w, h) {
    const k = w + 'x' + h;
    if (tex[k]) return tex[k];
    const pw = Math.round(w * 2), ph = Math.round(h * 2), c = cvs(pw, ph), x = c.getContext('2d');
    x.lineWidth = 9; x.strokeStyle = '#fff'; x.setLineDash([34, 22]); x.lineCap = 'round';
    const r = 26, m = 8;
    x.beginPath();
    x.moveTo(m + r, m); x.arcTo(pw - m, m, pw - m, ph - m, r); x.arcTo(pw - m, ph - m, m, ph - m, r); x.arcTo(m, ph - m, m, m, r); x.arcTo(m, m, pw - m, m, r); x.closePath(); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    tex[k] = t;
    return t;
  }
  function plaidTex() {
    const c = cvs(64, 64), x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 64, 64);
    x.fillStyle = 'rgba(0,0,0,0.28)'; for (let i = 0; i < 64; i += 16) { x.fillRect(i + 4, 0, 8, 64); x.fillRect(0, i + 4, 64, 8); }
    x.fillStyle = 'rgba(0,0,0,0.5)'; for (let i = 0; i < 64; i += 16) { x.fillRect(i + 7, 0, 2, 64); x.fillRect(0, i + 7, 64, 2); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1);
    return t;
  }
  function signTexture(text) {
    const c = cvs(256, 64), x = c.getContext('2d');
    x.font = '900 40px "Trebuchet MS", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineJoin = 'round'; x.lineWidth = 8; x.strokeStyle = '#7a3d12'; x.strokeText(text, 128, 34);
    x.fillStyle = '#fff6d0'; x.fillText(text, 128, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function groundTexture(pal) {
    const c = cvs(1536, Math.round(1536 * WH / WW)), x = c.getContext('2d');
    const kx = c.width / WW, ky = c.height / WH, rg = U.rng(7);
    x.fillStyle = (pal && pal.grass) || '#62d24a'; x.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 260; i++) { x.fillStyle = rg() < 0.5 ? 'rgba(40,140,70,0.16)' : 'rgba(255,255,190,0.12)'; x.beginPath(); x.ellipse(rg() * c.width, rg() * c.height, 20 + rg() * 60, 12 + rg() * 30, 0, 0, 7); x.fill(); }
    const rr = (px, py, w, h, r2, fill) => { x.fillStyle = fill; x.beginPath(); x.roundRect ? x.roundRect(px * kx, py * ky, w * kx, h * ky, r2 * kx) : x.rect(px * kx, py * ky, w * kx, h * ky); x.fill(); };
    // snowy mountain, desert canyon, river
    rr(1300, 130, 450, 330, 24, '#f2f8ff');
    for (let i = 0; i < 40; i++) { x.fillStyle = rg() < 0.5 ? 'rgba(160,200,240,0.28)' : 'rgba(255,255,255,0.7)'; x.beginPath(); x.ellipse((1300 + rg() * 450) * kx, (130 + rg() * 330) * ky, (20 + rg() * 50) * kx, (10 + rg() * 24) * ky, 0, 0, 7); x.fill(); }
    rr(1300, 940, 450, 360, 24, '#edcb86');
    for (let i = 0; i < 36; i++) { x.fillStyle = rg() < 0.5 ? 'rgba(200,140,70,0.28)' : 'rgba(255,235,170,0.5)'; x.beginPath(); x.ellipse((1300 + rg() * 450) * kx, (940 + rg() * 360) * ky, (24 + rg() * 60) * kx, (10 + rg() * 20) * ky, 0, 0, 7); x.fill(); }
    rr(1300, 460, 450, 480, 24, '#6fd656');
    x.fillStyle = '#e8d49a'; x.fillRect(1722 * kx, 0, 40 * kx, c.height);
    x.fillStyle = '#3fb2f2'; x.fillRect(1750 * kx, 0, 150 * kx, c.height);
    const path = (pts, wd, colr) => {
      x.strokeStyle = colr; x.lineWidth = wd * kx; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath(); x.moveTo(pts[0][0] * kx, pts[0][1] * ky);
      for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; x.quadraticCurveTo(pts[i][0] * kx, pts[i][1] * ky, mx * kx, my * ky); }
      const l = pts[pts.length - 1]; x.lineTo(l[0] * kx, l[1] * ky); x.stroke();
    };
    const paths = [
      [[560, 640], [620, 700], [700, 690], [800, 680]], [[300, 500], [380, 600], [470, 640], [620, 690]],
      [[690, 560], [700, 610], [740, 640]], [[420, 740], [420, 820], [520, 900], [660, 880]],
      [[300, 760], [380, 740], [450, 700]], [[420, 480], [430, 560], [450, 620]], [[960, 940], [980, 1000], [1000, 1060]],
      [[1250, 700], [1420, 740], [1560, 680], [1700, 690]], [[1530, 520], [1500, 600], [1560, 660]], [[1530, 880], [1500, 780], [1560, 700]],
      [[1080, 330], [1130, 400], [1190, 440], [1250, 520]],
    ];
    for (const pth of paths) path(pth, 60, pal ? pal.plaza : '#d9bf86');
    for (const pth of paths) path(pth, 46, pal ? pal.path : '#f0dfa9');
    rr(730, 580, 570, 350, 34, pal ? pal.path : '#e3c98f');
    rr(742, 592, 546, 326, 30, pal ? pal.plaza : '#f3e2b3');
    rr(930, 596, 370, 44, 20, '#e6c88f');
    rr(1060, 300, 240, 160, 22, '#ecd9a6');
    if (pal && pal.lava) { x.strokeStyle = '#ff7a2a'; x.lineWidth = 3; for (let i = 0; i < 34; i++) { let px = rg() * 1290 * kx, py = rg() * c.height; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (rg() - 0.5) * 60; py += (rg() - 0.5) * 60; x.lineTo(px, py); } x.stroke(); } }
    else for (let i = 0; i < 140; i++) { const fx = rg() * 1290 * kx, fy = rg() * c.height; x.fillStyle = (pal && pal.lava === undefined && pal.grass === '#c98a3a') ? ['#ffb347', '#e25822', '#ffd27a', '#b5451b'][i % 4] : ['#fff6a5', '#ffd1e8', '#ffffff', '#c9e8ff'][i % 4]; x.beginPath(); x.arc(fx, fy, 2.4, 0, 7); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }

  // ---------- trees: pines and round leafy trees, instanced ----------
  function makeTreeSet(count, shadow, type, low) {
    const pine = type === 'pine';
    const defs = type === 'palm' ? [
      { g: geo.cyl, c: '#b08a5a', sx: 0.17, sy: 2.7, sz: 0.17, y: 1.35, rz: 0.08 },
      { g: geo.ico, c: '#3fbf5a', sx: 1.4, sy: 0.12, sz: 0.46, y: 2.75, ry: 0, rz: 0.18 },
      { g: geo.ico, c: '#52d06a', sx: 1.4, sy: 0.12, sz: 0.46, y: 2.8, ry: 1.05, rz: 0.18 },
      { g: geo.ico, c: '#7de08a', sx: 1.4, sy: 0.12, sz: 0.46, y: 2.78, ry: 2.1, rz: 0.18 },
      { g: geo.cyl, c: '#d9a566', sx: 0.34, sy: 0.38, sz: 0.34, y: 0.19 },
    ] : pine ? [
      { g: geo.cyl, c: '#a9703a', sx: 0.24, sy: 1.1, sz: 0.24, y: 0.55 },
      { g: geo.cone, c: '#3fb36b', sx: 1.15, sy: 1.6, sz: 1.15, y: 1.6 },
      { g: geo.cone, c: '#52c97d', sx: 0.9, sy: 1.5, sz: 0.9, y: 2.55 },
      { g: geo.cone, c: '#79e39a', sx: 0.6, sy: 1.4, sz: 0.6, y: 3.45 },
      { g: geo.cyl, c: '#d9a566', sx: 0.34, sy: 0.38, sz: 0.34, y: 0.19 },
    ] : [
      { g: geo.cyl, c: '#9a6232', sx: 0.26, sy: 1.3, sz: 0.26, y: 0.65 },
      { g: low ? geo.ico0 : geo.ico, c: '#4fbf58', sx: 1.25, sy: 1.1, sz: 1.25, y: 2.05 },
      { g: low ? geo.ico0 : geo.ico, c: '#6ed36a', sx: 0.9, sy: 0.85, sz: 0.9, y: 2.75, x: 0.35, z: 0.2 },
      { g: low ? geo.ico0 : geo.ico, c: '#8fe37a', sx: 0.62, sy: 0.55, sz: 0.62, y: 3.15, x: -0.3, z: -0.1 },
      { g: geo.cyl, c: '#d9a566', sx: 0.34, sy: 0.38, sz: 0.34, y: 0.19 },
    ];
    const set = { meshes: [], local: [], count, k: 1 };
    const rg = U.rng(pine ? 5 : 9);
    defs.forEach((d, i) => {
      const m = new THREE.InstancedMesh(d.g, toon({ color: 0xffffff }), count);
      m.castShadow = shadow; m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let j = 0; j < count; j++) {
        tmpC.set(d.c);
        if (i >= 1 && i <= 3) { const hsl = {}; tmpC.getHSL(hsl); tmpC.setHSL(hsl.h + (rg() - 0.5) * 0.06, Math.min(1, hsl.s * (0.85 + rg() * 0.3)), hsl.l * (0.92 + rg() * 0.16)); }
        m.setColorAt(j, tmpC);
      }
      scene.add(m);
      set.meshes.push(m);
      set.local.push(new THREE.Matrix4().compose(new THREE.Vector3(d.x || 0, d.y, d.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, d.ry || 0, d.rz || 0)), new THREE.Vector3(d.sx, d.sy, d.sz)));
    });
    return set;
  }
  function setTreeInstance(set, i, px, pz, tilt, sc, showTree, showStump) {
    dummy.position.set(px, 0, pz); dummy.rotation.set(0, i * 1.3, tilt); dummy.scale.setScalar(Math.max(0.0001, sc * set.k)); dummy.updateMatrix();
    for (let p = 0; p < 4; p++) {
      if (showTree) tmpM.multiplyMatrices(dummy.matrix, set.local[p]); else tmpM.makeScale(0, 0, 0);
      set.meshes[p].setMatrixAt(i, tmpM);
    }
    if (showStump) { dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); dummy.updateMatrix(); tmpM.multiplyMatrices(dummy.matrix, set.local[4]); } else tmpM.makeScale(0, 0, 0);
    set.meshes[4].setMatrixAt(i, tmpM);
  }
  const PINE_WOODS = ['pine', 'redwood', 'ash', 'obsidian'], PALM_WOODS = ['coconut', 'palm'];
  const setFor = i => (PALM_WOODS.indexOf(treeWood[i]) >= 0 ? palms : PINE_WOODS.indexOf(treeWood[i]) >= 0 ? pines : rounds);
  const WOOD_LOOK = {
    oak: ['#9a6232', ['#4fbf58', '#6ed36a', '#8fe37a']], birch: ['#efe6d2', ['#a8dd6a', '#c4ec80', '#d8f59a']], cherry: ['#8a4a3a', ['#ff9ec0', '#ffb4d0', '#ffd0e0']],
    golden: ['#c8921b', ['#ffc940', '#ffd966', '#ffeb99']],
    coconut: ['#b08a5a', ['#3fbf5a', '#52d06a', '#7de08a']], palm: ['#a07a4a', ['#2fae55', '#45c26a', '#6fdc88']],
    maple: ['#7a4a2a', ['#e8782a', '#f0912f', '#f7b13a']], crimson: ['#6a3226', ['#b83232', '#d94444', '#ef6a5a']],
    ash: ['#4a3f4a', ['#4b4252', '#615668', '#8a7e8c']], obsidian: ['#2a2433', ['#1f1a2a', '#2d2540', '#ff7a2a']], pine: ['#7a5a3a', ['#245f6e', '#2f7f88', '#ffffff']], redwood: ['#b4412e', ['#2f7d4a', '#3f9a5b', '#58b573']],
  };
  function colorTrees(defs, fest) {
    treeWood = defs.map(d => d.wood); treeSc = defs.map(d => (d.wood === 'redwood' ? 1.55 : d.wood === 'obsidian' ? 1.25 : (d.wood === 'palm' || d.wood === 'coconut') ? 1.1 : 1));
    defs.forEach((d, i) => {
      const look = WOOD_LOOK[d.wood];
      for (const set of [pines, rounds, palms]) {
        set.meshes[0].setColorAt(i, tmpC.set(look[0]));
        for (let q = 1; q <= 3; q++) { const hsl = {}; tmpC.set(look[1][q - 1]).getHSL(hsl); tmpC.setHSL(hsl.h + ((i * 7 + q) % 5 - 2) * 0.006, hsl.s, Math.min(0.97, hsl.l * (0.94 + ((i * 3 + q) % 5) * 0.025))); if (fest && q >= 2) tmpC.lerp(col('#ffffff'), 0.55); set.meshes[q].setColorAt(i, tmpC); }
      }
    });
    for (const set of [pines, rounds, palms]) for (const m of set.meshes) if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  const woodMat = id => (woodMats[id] || (woodMats[id] = mt(TimberEcon.WOODS[id].color)));

  // ---------- characters ----------
  // o: { shirt, plaid, hat, helmet, hair, skin, maxLogs, beard, axe, bag }
  function makeChar(o) {
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';
    const c = { g, logs: [], rot: 0, sv: 0, sa: 0, lastN: 0, popIdx: -1, popT: 0, bounce: 0 };
    const dark = '#3b3f66', skin = o.skin || '#ffd7b0';
    const shirtMat = o.plaid ? toon({ color: new THREE.Color(o.shirt), map: plaid }) : mt(o.shirt);
    c.legL = new THREE.Group(); c.legR = new THREE.Group();
    c.legL.position.set(0, 0.5, 0.17); c.legR.position.set(0, 0.5, -0.17);
    for (const l of [c.legL, c.legR]) {
      mesh(geo.cyl12, dark, 0.15, 0.46, 0.15, 0, -0.23, 0, false, l);
      mesh(geo.sph, '#2a2d4f', 0.22, 0.13, 0.17, 0.06, -0.5, 0, false, l);
    }
    g.add(c.legL, c.legR);
    c.body = mesh(geo.cyl12, shirtMat, 0.44, 0.74, 0.5, 0, 0.88, 0, true, g);
    mesh(geo.cyl12, '#5a3a1e', 0.46, 0.07, 0.52, 0, 0.6, 0, false, g);
    c.head = mesh(geo.ico, skin, 0.5, 0.48, 0.5, 0.02, 1.7, 0, true, g);
    mesh(geo.sph, '#1d1d2b', 0.07, 0.09, 0.07, 0.46, 1.73, 0.17, false, g);
    mesh(geo.sph, '#1d1d2b', 0.07, 0.09, 0.07, 0.46, 1.73, -0.17, false, g);
    mesh(geo.sph, '#ff9ab0', 0.07, 0.05, 0.05, 0.42, 1.58, 0.28, false, g);
    mesh(geo.sph, '#ff9ab0', 0.07, 0.05, 0.05, 0.42, 1.58, -0.28, false, g);
    if (o.beard) { mesh(geo.ico, '#6b3b1f', 0.3, 0.28, 0.4, 0.3, 1.46, 0, false, g); mesh(geo.box, '#6b3b1f', 0.12, 0.05, 0.3, 0.5, 1.6, 0, false, g); }
    if (o.helmet) {
      mesh(geo.dome, o.hat, 0.58, 0.5, 0.58, 0, 1.76, 0, false, g);
      mesh(geo.box, o.hat, 0.62, 0.06, 0.62, 0.05, 1.77, 0, false, g);
      mesh(geo.box, '#ffffff', 0.5, 0.05, 0.12, 0, 2.27, 0, false, g);
    } else if (o.hair) {
      mesh(geo.dome, o.hair, 0.55, 0.5, 0.55, -0.04, 1.76, 0, false, g);
      mesh(geo.ico, o.hair, 0.4, 0.42, 0.5, -0.22, 1.7, 0, false, g);
      if (o.bun) mesh(geo.sph, o.hair, 0.2, 0.2, 0.2, -0.05, 2.28, 0, false, g);
    } else if (o.hatType === 'beanie') {
      mesh(geo.dome, o.hat, 0.52, 0.46, 0.52, -0.02, 1.84, 0, false, g); mesh(geo.sph, '#ffffff', 0.14, 0.14, 0.14, -0.02, 2.3, 0, false, g);
      mesh(geo.cyl12, '#ffffff', 0.54, 0.08, 0.54, -0.02, 1.88, 0, false, g);
    } else if (o.hatType === 'cowboy') {
      mesh(geo.cyl12, o.hat, 0.86, 0.04, 0.7, 0.04, 1.95, 0, false, g); mesh(geo.dome, o.hat, 0.42, 0.42, 0.42, 0.0, 1.97, 0, false, g); mesh(geo.cyl12, '#f5d060', 0.44, 0.06, 0.44, 0.0, 2.04, 0, false, g);
    } else if (o.hatType === 'viking') {
      mesh(geo.dome, o.hat, 0.55, 0.46, 0.55, 0, 1.84, 0, false, g);
      for (const sz of [-1, 1]) { const h = mesh(geo.cone, '#f1e6c8', 0.12, 0.5, 0.12, 0, 2.16, sz * 0.5, false, g); h.rotation.x = sz * 0.5; }
    } else if (o.hatType === 'wizard') {
      mesh(geo.cyl12, o.hat, 0.78, 0.04, 0.78, 0, 1.95, 0, false, g); mesh(geo.cone, o.hat, 0.46, 1.1, 0.46, 0, 2.5, 0, false, g); mesh(geo.sph, '#ffe27a', 0.1, 0.1, 0.1, 0.0, 3.1, 0, false, g);
    } else if (o.hatType === 'santa') {
      mesh(geo.cyl12, '#ffffff', 0.56, 0.12, 0.56, -0.02, 1.9, 0, false, g);
      const cone = mesh(geo.cone, o.hat, 0.5, 0.9, 0.5, -0.12, 2.3, 0, false, g); cone.rotation.z = 0.35;
      mesh(geo.sph, '#ffffff', 0.15, 0.15, 0.15, -0.5, 2.62, 0, false, g);
    } else if (o.hatType === 'crown') {
      mesh(geo.cyl12, o.hat, 0.4, 0.22, 0.4, 0, 2.04, 0, false, g);
      for (let q = 0; q < 5; q++) { const a2 = q * Math.PI * 2 / 5; mesh(geo.cone, o.hat, 0.1, 0.3, 0.1, Math.cos(a2) * 0.4, 2.3, Math.sin(a2) * 0.4, false, g); }
    } else {
      const cap = mesh(geo.dome, o.hat, 0.44, 0.3, 0.46, -0.1, 1.98, 0, false, g); cap.rotation.z = 0.5;
      const brim = mesh(geo.box, o.hat, 0.3, 0.04, 0.4, 0.2, 2.16, 0, false, g); brim.rotation.z = 0.5;
    }
    if (o.scarf) { mesh(geo.cyl12, '#2f9e55', 0.5, 0.14, 0.56, 0, 1.42, 0, false, g); mesh(geo.box, '#2f9e55', 0.12, 0.6, 0.2, 0.3, 1.1, 0.3, false, g); mesh(geo.box, '#ffffff', 0.13, 0.08, 0.21, 0.3, 1.0, 0.3, false, g); }
    c.armL = new THREE.Group(); c.armR = new THREE.Group();
    c.armL.position.set(0, 1.18, 0.52); c.armR.position.set(0, 1.18, -0.52);
    for (const a2 of [c.armL, c.armR]) {
      mesh(geo.cyl12, shirtMat, 0.12, 0.5, 0.12, 0, -0.22, 0, false, a2);
      mesh(geo.ico, skin, 0.15, 0.15, 0.15, 0, -0.5, 0, false, a2);
    }
    g.add(c.armL, c.armR);
    c.axe = new THREE.Group(); c.axe.position.set(0.05, -0.5, 0); c.armR.add(c.axe);
    mesh(geo.box, '#8b5a2b', 0.07, 0.86, 0.07, 0, 0.3, 0, false, c.axe);
    mesh(geo.box, o.axeGlow ? toon({ color: o.axeColor || '#dfe6ee', emissive: o.axeGlow }) : (o.axeColor || '#dfe6ee'), 0.34, 0.22, 0.05, 0.12, 0.66, 0, true, c.axe);
    mesh(geo.box, '#9aa8b8', 0.1, 0.22, 0.06, -0.04, 0.66, 0, false, c.axe);
    c.axe.scale.setScalar(o.axe || 1);
    c.axe.visible = o.axe !== 0;
    // bag carried by customers who just bought something
    c.bag = new THREE.Group(); c.bag.position.set(0.25, -0.62, 0.05); c.armL.add(c.bag);
    mesh(geo.box, '#ffd24a', 0.3, 0.34, 0.26, 0, 0, 0, false, c.bag);
    mesh(geo.box, '#ff6b81', 0.32, 0.06, 0.28, 0, 0.12, 0, false, c.bag);
    c.bag.visible = false;
    c.stack = new THREE.Group(); c.stack.position.set(-0.52, 0.55, 0); g.add(c.stack);
    for (let i = 0; i < o.maxLogs; i++) {
      const l = mesh(geo.log, '#b87a3d', 1, 1, 1, ((i % 2) ? 0.16 : -0.1), 0.14 + Math.floor(i / 2) * 0.24, 0, true, c.stack);
      l.rotation.x = Math.PI / 2; l.visible = false;
      c.logs.push(l);
    }
    // VIP customers: a gold outline and a crown
    const gm = new THREE.MeshBasicMaterial({ color: 0xffd23f, side: THREE.BackSide });
    c.shell = new THREE.Group();
    const sb = new THREE.Mesh(geo.cyl12, gm); sb.scale.set(0.54, 0.82, 0.6); sb.position.set(0, 0.9, 0); const sh2 = new THREE.Mesh(geo.ico, gm); sh2.scale.set(0.62, 0.58, 0.62); sh2.position.set(0.02, 1.7, 0); c.shell.add(sb, sh2); c.shell.visible = false; g.add(c.shell);
    c.crown = new THREE.Group(); const cm = mt('#ffd23f', { emissive: 0x8a6a00 }); mesh(geo.cyl12, cm, 0.4, 0.2, 0.4, 0, 2.28, 0, false, c.crown); for (let q = 0; q < 5; q++) { const a2 = q * Math.PI * 2 / 5; mesh(geo.cone, cm, 0.09, 0.3, 0.09, Math.cos(a2) * 0.38, 2.52, Math.sin(a2) * 0.38, false, c.crown); } c.crown.visible = false; g.add(c.crown);
    blob(g, 1.5, 1.2, 0, 0, 0.55);
    scene.add(g);
    g.visible = false;
    return c;
  }
  let outfitKey = '', aura = null;
  function makePlayer(o) {
    const M2 = TimberMeta, hat = M2.HATS.find(h => h.id === o.hat) || M2.HATS[0], sh = M2.SHIRTS.find(x => x.id === o.shirt) || M2.SHIRTS[0], ax = M2.AXES.find(x => x.id === o.axe) || M2.AXES[0];
    if (chars.player) scene.remove(chars.player.g);
    chars.player = makeChar({ shirt: sh.color, plaid: !!sh.plaid, hat: hat.color, hatType: hat.type === 'helmet' ? undefined : hat.type, helmet: hat.type === 'helmet', skin: '#ffd7b0', maxLogs: 14, beard: true, axe: 1.35, axeColor: ax.color, axeGlow: ax.glow, scarf: !!sh.scarf });
    aura = new THREE.Group(); aura.visible = false; chars.player.g.add(aura);
    for (const [r0, r1, c4] of [[1.1, 1.5, 0xffd23f], [1.7, 1.95, 0xfff2a0]]) { const rg2 = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: c4, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })); rg2.position.y = 0.09; rg2.renderOrder = 5; aura.add(rg2); }
    const col2 = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 3.4, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); col2.position.y = 1.7; col2.renderOrder = 5; aura.add(col2);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffe27a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.7 })); halo.scale.set(6, 6, 1); halo.position.y = 1.2; halo.renderOrder = 6; aura.add(halo);
    outfitKey = o.hat + '|' + o.shirt + '|' + o.axe;
  }
  // x,z in game px. opt: { hop, lean, faceCam, bag, dt }
  function poseChar(c, x, z, face, walk, moving, swing, carry, scale, vis, opt) {
    const g = c.g;
    g.visible = vis;
    if (!vis) return;
    opt = opt || {};
    const px = x * S, pz = z * S;
    const bob = moving ? Math.abs(Math.sin(walk)) * 0.09 : Math.sin(clock * 2 + px) * 0.012;
    g.position.set(px, bob + (opt.hop || 0), pz);
    let target = face >= 0 ? -0.45 : Math.PI + 0.45;
    if (opt.faceCam && !moving && swing < 0) target = -Math.PI / 2 + 0.35;
    if (opt.dir && swing < 0 && Math.hypot(opt.dir[0], opt.dir[1]) > 30) target = Math.atan2(-opt.dir[1], opt.dir[0]) - 0.2; // turn smoothly towards where we walk
    let d = target - c.rot; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    c.rot += d * (opt.dir ? 0.3 : 0.22); g.rotation.y = c.rot;
    g.rotation.z = moving ? -0.13 : 0; // lean into the run
    const sq = opt.squash || 0;           // squash and stretch (landing / pop-in)
    g.scale.set(scale * (1 + sq * 0.5), scale * (1 - sq), scale * (1 + sq * 0.5));
    const sw = moving ? Math.sin(walk) * 0.75 : 0;
    c.legL.rotation.z = sw; c.legR.rotation.z = -sw;
    c.armL.rotation.z = opt.bag ? -0.9 : -sw * 0.9;
    c.bag.visible = !!opt.bag;
    if (swing >= 0) c.armR.rotation.z = -1.1 + Math.sin(swing) * 1.1; else c.armR.rotation.z = sw * 0.9 - 0.2;
    c.axe.rotation.z = swing >= 0 ? 0.2 : -0.7;
    // back stack: springy wobble, bounce when a log lands, top log pops
    const n = Math.min(c.logs.length, carry | 0);
    if (n > c.lastN) { c.bounce = 1; c.popIdx = n - 1; c.popT = 1; c.sv -= 2.2; }
    c.lastN = n;
    const dt = Math.min(0.05, opt.dt || 0.016);
    const tgt = moving ? Math.sin(walk * 2) * 0.08 : 0;
    c.sv += ((tgt - c.sa) * 140 - c.sv * 9) * dt; c.sa += c.sv * dt;
    c.stack.rotation.z = c.sa;
    if (c.bounce > 0) c.bounce = Math.max(0, c.bounce - dt * 4);
    if (c.popT > 0) c.popT = Math.max(0, c.popT - dt * 5);
    c.stack.scale.set(1 + c.bounce * 0.1, 1 - Math.sin(c.bounce * Math.PI) * 0.12, 1 + c.bounce * 0.1);
    c.shell.visible = c.crown.visible = !!opt.vip;
    c.stack.visible = !opt.noStack;
    for (let i = 0; i < c.logs.length; i++) {
      const l = c.logs[i];
      l.visible = i < n;
      if (opt.woods && i < n) { const wm = woodMat(opt.woods[i] || 'oak'); if (l.material !== wm) l.material = wm; }
      const ps = i === c.popIdx ? 1 + c.popT * 0.7 : 1;
      l.scale.set(ps, ps, ps);
    }
  }

  // ---------- tiles ----------
  function roundedSlab(w, h, r, depth) {
    const s = new THREE.Shape();
    const x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 4 });
  }
  function makeTile(w, h, color) {
    const ww = w * S, hh = h * S, g = new THREE.Group();
    const slab = new THREE.Mesh(roundedSlab(ww, hh, 0.35, 0.1).rotateX(-Math.PI / 2), mt(color));
    slab.receiveShadow = true; slab.position.y = 0.01;
    g.add(slab);
    const fillGeo = new THREE.PlaneGeometry(ww - 0.1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    const fill = new THREE.Mesh(fillGeo, new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.75, depthWrite: false }));
    fill.position.set(0, 0.125, hh / 2 - 0.05); fill.scale.z = 0.0001; fill.renderOrder = 2;
    g.add(fill);
    const bm = new THREE.MeshBasicMaterial({ map: dashTex(w, h), transparent: true, depthWrite: false, color: 0xffffff });
    const border = new THREE.Mesh(new THREE.PlaneGeometry(ww, hh).rotateX(-Math.PI / 2), bm);
    border.position.y = 0.13; border.renderOrder = 3;
    g.add(border);
    scene.add(g);
    return { g, slab, fill, border, bm, hh, w, h };
  }
  function setTile(t, x, z, show, progress, glow, pop) {
    t.g.visible = show;
    if (!show) return;
    t.g.position.set(x * S, 0, z * S);
    t.fill.scale.z = Math.max(0.0001, progress * (t.hh - 0.1));
    const k = glow ? 0.5 + 0.5 * Math.sin(clock * 7) : 0;
    t.bm.color.setRGB(1, 1, 1).lerp(tmpC.set('#ffd23f'), glow ? 0.6 + 0.4 * k : 0);
    const a = pop > 0 ? Math.sin((1 - pop) * Math.PI * 3.2) * pop * 0.28 : 0; // squash and stretch
    t.g.scale.set(1 + a, 1 - a * 0.9, 1 + a);
    t.slab.position.y = 0.01 + (glow ? 0.02 + k * 0.03 : 0);
  }

  // ---------- shops ----------
  function addSign(g, text, x, y, z, w, h, bg) {
    const board = new THREE.Mesh(roundedSlab(w, h, h * 0.35, 0.16), mt(bg));
    board.position.set(x, y, z); board.castShadow = true; g.add(board);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.12, h - 0.1), new THREE.MeshBasicMaterial({ map: signTexture(text), transparent: true }));
    face.position.set(x, y, z + 0.17); g.add(face);
    mesh(geo.cyl, '#7a4a22', 0.05, 0.5, 0.05, x - w / 2 + 0.3, y - h / 2 - 0.2, z + 0.05, false, g);
    mesh(geo.cyl, '#7a4a22', 0.05, 0.5, 0.05, x + w / 2 - 0.3, y - h / 2 - 0.2, z + 0.05, false, g);
  }
  function counter(g) {
    mesh(geo.box, '#a8662c', 4.4, 0.9, 1.2, 0, 0.45, 0.9, true, g);
    mesh(geo.box, '#e8a45a', 4.7, 0.16, 1.4, 0, 0.95, 0.9, true, g);
    mesh(geo.box, '#3a4a66', 0.6, 0.36, 0.5, 1.5, 1.2, 0.9, false, g);
    mesh(geo.box, '#7ae582', 0.4, 0.1, 0.3, 1.5, 1.42, 1.0, false, g);
  }
  function makeShops() {
    const mk = fn => { const g = new THREE.Group(); fn(g); g.visible = false; g.position.set(960 * S, 0, 566 * S); scene.add(g); shopGroups.push(g); };
    mk(g => { // stall
      counter(g);
      for (const [x, z] of [[-2.2, 0.4], [2.2, 0.4], [-2.2, -0.9], [2.2, -0.9]]) mesh(geo.cyl, '#8b5a2b', 0.14, 3.2, 0.14, x, 1.6, z, true, g);
      for (let i = 0; i < 8; i++) { const m = mesh(geo.box, i % 2 ? '#ffffff' : '#ff5d5d', 0.58, 0.16, 2.9, -2.04 + i * 0.58, 3.25, -0.2, true, g); m.rotation.x = -0.18; }
      mesh(geo.box, '#7a4a22', 4.2, 1.5, 0.2, 0, 1.2, -1.0, true, g);
      addSign(g, 'PLANKS', 0, 4.15, 0.95, 2.6, 0.78, '#ffb52e');
    });
    mk(g => { // shop
      counter(g);
      mesh(geo.box, '#e7a867', 4.6, 3.0, 3.0, 0, 1.5, -1.3, true, g);
      const roof = mesh(geo.cone4, '#ef5b5b', 3.5, 1.7, 2.8, 0, 3.8, -1.3, true, g); roof.rotation.y = Math.PI / 4;
      mesh(geo.box, winMat, 1.1, 0.9, 0.08, -1.2, 1.8, 0.22, false, g); mesh(geo.box, winMat, 1.1, 0.9, 0.08, 1.2, 1.8, 0.22, false, g);
      mesh(geo.box, '#8b4a22', 0.9, 1.6, 0.08, 0, 0.8, 0.22, false, g);
      addSign(g, 'FURNITURE', 0, 5.35, -1.3, 2.8, 0.7, '#ffb52e');
    });
    mk(g => { // store
      counter(g);
      mesh(geo.box, '#e08a52', 6.0, 3.9, 3.6, 0, 1.95, -1.6, true, g);
      mesh(geo.box, '#a24a2c', 6.3, 0.35, 3.9, 0, 4.0, -1.6, true, g);
      mesh(geo.box, winMat, 1.9, 1.3, 0.08, -1.7, 2.3, 0.22, false, g); mesh(geo.box, winMat, 1.9, 1.3, 0.08, 1.7, 2.3, 0.22, false, g);
      for (let i = 0; i < 10; i++) { const m = mesh(geo.box, i % 2 ? '#ffffff' : '#35c46a', 0.62, 0.14, 1.4, -2.8 + i * 0.62, 1.95, 0.9, true, g); m.rotation.x = 0.25; }
      addSign(g, 'TIMBER STORE', 0, 5.05, 0.5, 3.8, 0.85, '#ffb52e');
      mesh(geo.box, '#c68642', 0.9, 0.5, 0.9, -2.4, 0.25, 1.6, true, g); mesh(geo.box, '#c68642', 0.9, 0.5, 0.9, 2.4, 0.25, 1.6, true, g);
    });
    mk(g => { // factory
      counter(g);
      mesh(geo.box, '#8a9bb3', 6.6, 3.4, 3.8, 0, 1.7, -1.7, true, g);
      for (let i = 0; i < 4; i++) { const m = mesh(geo.cone4, '#6b7b93', 1.15, 1.0, 2.7, -2.4 + i * 1.6, 3.9, -1.7, true, g); m.rotation.y = Math.PI / 4; }
      mesh(geo.cyl, '#52627a', 0.6, 4.6, 0.6, 2.4, 3.9, -2.8, true, g); mesh(geo.cyl, '#ef5b5b', 0.64, 0.4, 0.64, 2.4, 6.0, -2.8, false, g);
      mesh(geo.cyl, '#52627a', 0.5, 3.6, 0.5, 1.1, 3.4, -2.8, true, g); mesh(geo.cyl, '#ef5b5b', 0.54, 0.35, 0.54, 1.1, 5.1, -2.8, false, g);
      for (let i = 0; i < 4; i++) mesh(geo.box, winWarm, 0.7, 0.55, 0.06, -2.4 + i * 1.0, 2.2, 0.22, false, g);
      mesh(geo.box, '#ffcf3d', 6.7, 0.18, 0.1, 0, 0.9, 0.22, false, g);
      const gear = new THREE.Group(); gear.position.set(-2.6, 1.7, 0.3); g.add(gear);
      const gm = mesh(geo.cyl, '#ffcf3d', 0.55, 0.12, 0.55, 0, 0, 0, false, gear); gm.rotation.x = Math.PI / 2;
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; const t = mesh(geo.box, '#ffcf3d', 0.2, 0.2, 0.12, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0, false, gear); t.rotation.z = a; }
      g.userData.gear = gear;
      addSign(g, 'MEGA FACTORY', 0, 4.45, 0.6, 4.0, 0.85, '#ff7a45');
      mesh(geo.box, '#2b3a52', 4.2, 0.22, 1.0, 0.4, 0.55, 0.9, false, g);
    });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(); g.position.set(960 * S - 1.9 + i * 0.7, 1.05, 566 * S + 0.9); g.visible = false;
      const kinds = [];
      const plank = new THREE.Group(); for (let j = 0; j < 3; j++) mesh(geo.box, j % 2 ? '#f0c58a' : '#d9a566', 0.56, 0.1, 0.34, 0, 0.06 + j * 0.11, 0, true, plank);
      const chair = new THREE.Group(); mesh(geo.box, '#d9a566', 0.34, 0.08, 0.34, 0, 0.3, 0, true, chair); mesh(geo.box, '#d9a566', 0.34, 0.36, 0.07, 0, 0.5, -0.14, true, chair); mesh(geo.box, '#e55', 0.3, 0.05, 0.3, 0, 0.36, 0, false, chair); mesh(geo.box, '#b9824a', 0.06, 0.28, 0.06, 0.12, 0.14, 0.12, false, chair); mesh(geo.box, '#b9824a', 0.06, 0.28, 0.06, -0.12, 0.14, 0.12, false, chair);
      const table = new THREE.Group(); mesh(geo.box, '#b8741f', 0.6, 0.08, 0.42, 0, 0.36, 0, true, table); mesh(geo.box, '#8b5a2b', 0.07, 0.34, 0.07, 0.24, 0.17, 0.14, false, table); mesh(geo.box, '#8b5a2b', 0.07, 0.34, 0.07, -0.24, 0.17, -0.14, false, table);
      const ward = new THREE.Group(); mesh(geo.box, '#a8662c', 0.42, 0.78, 0.32, 0, 0.4, 0, true, ward); mesh(geo.box, '#ffd24a', 0.04, 0.12, 0.04, 0.05, 0.4, 0.17, false, ward); mesh(geo.box, '#ffd24a', 0.04, 0.12, 0.04, -0.05, 0.4, 0.17, false, ward);
      const boat = new THREE.Group(); mesh(geo.box, '#b45309', 0.7, 0.18, 0.3, 0, 0.12, 0, true, boat); mesh(geo.cone4, '#b45309', 0.2, 0.3, 0.2, 0.42, 0.12, 0, false, boat).rotation.z = -Math.PI / 2; mesh(geo.box, '#8b5a2b', 0.04, 0.5, 0.04, 0, 0.45, 0, false, boat); mesh(geo.box, '#ffffff', 0.04, 0.4, 0.3, 0.06, 0.45, 0, false, boat);
      const house = new THREE.Group(); mesh(geo.box, '#f1e0b0', 0.5, 0.34, 0.4, 0, 0.17, 0, true, house); mesh(geo.cone4, '#dc2626', 0.5, 0.3, 0.4, 0, 0.5, 0, false, house).rotation.y = Math.PI / 4; mesh(geo.box, '#7b3f1d', 0.1, 0.18, 0.04, 0, 0.09, 0.21, false, house);
      const surf = new THREE.Group(); mesh(geo.ico, '#ff9ec0', 0.16, 0.5, 0.05, 0, 0.55, 0, true, surf); mesh(geo.box, '#22d3ee', 0.04, 0.8, 0.02, 0, 0.55, 0.04, false, surf);
      const barrel = new THREE.Group(); mesh(geo.cyl12, '#b5651d', 0.24, 0.5, 0.24, 0, 0.28, 0, true, barrel); mesh(geo.cyl12, '#4b2e12', 0.26, 0.05, 0.26, 0, 0.15, 0, false, barrel); mesh(geo.cyl12, '#4b2e12', 0.26, 0.05, 0.26, 0, 0.42, 0, false, barrel);
      const totem = new THREE.Group(); mesh(geo.box, '#241d2e', 0.3, 0.9, 0.3, 0, 0.5, 0, true, totem); mesh(geo.box, '#ff7a2a', 0.34, 0.1, 0.12, 0, 0.7, 0.12, false, totem); mesh(geo.box, '#ff7a2a', 0.34, 0.1, 0.12, 0, 0.4, 0.12, false, totem);
      [plank, chair, table, ward, boat, house, surf, barrel, totem].forEach(k => { k.visible = false; g.add(k); kinds.push(k); });
      g.userData.kinds = kinds;
      scene.add(g); goods.push(g);
    }
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(geo.ico, toon({ color: 0xffffff, transparent: true, opacity: 0.7, depthWrite: false }));
      m.visible = false; scene.add(m); smoke.push(m);
    }
  }
  function makeMachines() {
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      mesh(geo.box, '#566a86', 2.0, 0.7, 1.3, 0, 0.35, 0, true, g);
      mesh(geo.box, '#a9b8cc', 1.8, 0.12, 1.1, 0, 0.76, 0, true, g);
      mesh(geo.box, '#ef5b5b', 0.5, 0.5, 0.5, 0.7, 1.05, 0.3, true, g);
      const pivot = new THREE.Group(); pivot.position.set(-0.15, 1.05, 0); g.add(pivot);
      const blade = mesh(geo.cyl10, '#e8eef6', 0.5, 0.05, 0.5, 0, 0, 0, true, pivot); blade.rotation.x = Math.PI / 2;
      mesh(geo.box, '#3b6df0', 0.5, 0.06, 0.05, 0, 0, 0.02, false, pivot);
      const prog = mesh(geo.box, '#4ade80', 1.6, 0.08, 0.12, 0, 0.9, 0.7, false, g);
      blob(g, 3, 2.2, 0, 0, 0.45);
      g.userData = { pivot, prog };
      scene.add(g); machines.push(g);
    }
  }

  // ---------- world decoration (all instanced) ----------
  const keepOut = (x, y) => (x > 720 && x < 1300 && y > 560 && y < 940) || (x > 620 && x < 780 && y > 430 && y < 700) ||
    (x > 280 && x < 620 && y > 470 && y < 760) || (x > 380 && x < 480 && y > 440 && y < 540) || (x > 230 && x < 330 && y > 690 && y < 820) || (x > 380 && x < 480 && y > 860 && y < 940) ||
    (x > 880 && x < 1120 && y > 1020 && y < 1200);
  function scatter(n, seed, fn) {
    const rg = U.rng(seed), out = [];
    let guard = 0;
    while (out.length < n && guard++ < n * 40) {
      const x = 30 + rg() * (WW - 60), y = 30 + rg() * (WH - 60);
      if (keepOut(x, y)) continue;
      out.push(fn(x, y, rg));
    }
    return out;
  }
  function instanced(g, n, material, cast) {
    const m = new THREE.InstancedMesh(g, material, n);
    m.castShadow = !!cast; m.frustumCulled = false; decor.add(m);
    return m;
  }
  function setInst(m, i, x, y, z, sx, sy, sz, ry, color) {
    dummy.position.set(x, y, z); dummy.rotation.set(0, ry || 0, 0); dummy.scale.set(sx, sy, sz); dummy.updateMatrix();
    m.setMatrixAt(i, dummy.matrix);
    if (color) m.setColorAt(i, tmpC.set(color));
  }
  function buildDecor() {
    decor = new THREE.Group(); scene.add(decor);
    const W1 = toon({ color: 0xffffff });
    const rocks = scatter(26, 21, (x, y, rg) => [x, y, 0.3 + rg() * 0.5, rg() * 6, rg() < 0.5 ? '#a4adbd' : '#bcc1cd']);
    const rm = instanced(geo.ico0, W1, rocks.length, true);
    rocks.forEach((r, i) => setInst(rm, i, r[0] * S, r[2] * 0.4, r[1] * S, r[2] * 1.3, r[2] * 0.8, r[2], r[3], r[4]));
    const fl = scatter(150, 22, (x, y, rg) => [x, y, ['#ffd84a', '#ff7aa8', '#ffffff', '#7ab8ff', '#ff9a4a'][Math.floor(rg() * 5)], rg() * 6]);
    const fm = instanced(geo.sph, W1, fl.length, false);
    fl.forEach((f, i) => setInst(fm, i, f[0] * S, 0.16, f[1] * S, 0.13, 0.1, 0.13, f[3], f[2]));
    const fs = instanced(geo.cyl, W1, fl.length, false);
    fl.forEach((f, i) => setInst(fs, i, f[0] * S, 0.07, f[1] * S, 0.02, 0.14, 0.02, 0, '#2f9e44'));
    const tf = scatter(150, 23, (x, y, rg) => [x, y, rg() * 6, 0.7 + rg() * 0.6, rg() < 0.5 ? '#3fae4a' : '#56c15a']);
    const tm = instanced(geo.cone, W1, tf.length * 2, false);
    tf.forEach((t, i) => { setInst(tm, i * 2, t[0] * S, 0.22 * t[3], t[1] * S, 0.1, 0.45 * t[3], 0.1, t[2], t[4]); setInst(tm, i * 2 + 1, t[0] * S + 0.12, 0.18 * t[3], t[1] * S + 0.05, 0.08, 0.36 * t[3], 0.08, t[2], t[4]); });
    const bs = scatter(24, 24, (x, y, rg) => [x, y, 0.8 + rg() * 0.7, rg() < 0.5 ? '#35a65a' : '#4cc06e']);
    const bm = instanced(geo.ico0, W1, bs.length, true);
    bs.forEach((b, i) => setInst(bm, i, b[0] * S, 0.4 * b[2], b[1] * S, b[2], 0.65 * b[2], b[2], i, b[3]));
    // fences around the shop yard (south and west edges, gaps for the lanes)
    const posts = [];
        // (the south fence was removed: the grass below the yard is walkable now)
    for (let y = 700; y <= 930; y += 46) posts.push([738, y]);
    const pm = instanced(geo.box, W1, posts.length, true);
    posts.forEach((p, i) => setInst(pm, i, p[0] * S, 0.5, p[1] * S, 0.14, 1.0, 0.14, 0, '#c68642'));
    const rails = [];
        for (let y = 700; y < 930; y += 46) rails.push([738, y + 23, 1]);
    const rl = instanced(geo.box, W1, rails.length * 2, false);
    rails.forEach((r, i) => { const hz = r[2] ? [0.08, 0.1, 1.2] : [1.05, 0.1, 0.08]; setInst(rl, i * 2, r[0] * S, 0.38, r[1] * S, hz[0], hz[1], hz[2], 0, '#e0a867'); setInst(rl, i * 2 + 1, r[0] * S, 0.72, r[1] * S, hz[0], hz[1], hz[2], 0, '#e0a867'); });
    for (const m of decor.children) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    // pond with gently animated water
    const pond = new THREE.Group(); pond.position.set(1000 * S, 0, 1110 * S); pond.scale.setScalar(1.3); // radius ~105px = the walk-blocking circle
    const shore = new THREE.Mesh(new THREE.CircleGeometry(3.3, 14).rotateX(-Math.PI / 2), mt('#f0dca0')); shore.position.y = 0.03; pond.add(shore);
    water = new THREE.Mesh(new THREE.CircleGeometry(2.7, 16).rotateX(-Math.PI / 2), toon({ color: 0x1f9cf2, transparent: true, opacity: 1 })); water.position.y = 0.06; pond.add(water);
    waterRing = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.72, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false })); waterRing.position.y = 0.08; pond.add(waterRing);
    for (let i = 0; i < 4; i++) { const l = mesh(geo.cyl10, '#3bb560', 0.36, 0.03, 0.36, Math.cos(i * 1.7) * 1.5, 0.09, Math.sin(i * 1.7) * 1.3, false, pond); l.rotation.y = i; }
    decor.add(pond);
    // butterflies
    for (let i = 0; i < 5; i++) {
      const b = new THREE.Group(), cl = ['#ff8ad0', '#ffd84a', '#8ad0ff', '#ff9a4a', '#c4a3ff'][i];
      const wm = new THREE.MeshBasicMaterial({ color: cl, side: THREE.DoubleSide });
      const w1 = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), wm), w2 = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), wm);
      w1.position.z = 0.17; w2.position.z = -0.17; w1.geometry.translate(0, 0, 0); b.add(w1, w2);
      b.userData = { w1, w2, ax: [300, 520, 880, 1100, 700][i] * S, az: [700, 380, 760, 560, 1000][i] * S, ph: i * 1.7 };
      decor.add(b); butterflies.push(b);
    }
    // low-poly hills and mountains with snow caps ring the world, plus a tree line
    const hills = [], rg = U.rng(31);
    for (let i = 0; i < 44; i++) {
      const side = i % 4, t = rg(), off = 6 + rg() * 16;
      let x, z;
      if (side === 0) { x = t * (WW * S + 40) - 20; z = -off; } else if (side === 1) { x = t * (WW * S + 40) - 20; z = WH * S + off; }
      else if (side === 2) { x = -off; z = t * (WH * S + 40) - 20; } else { x = WW * S + off; z = t * (WH * S + 40) - 20; }
      hills.push([x, z, 4 + rg() * 7, 4 + rg() * 9, rg()]);
    }
    const hm = instanced(geo.cone6, toon({ color: 0xffffff }), hills.length, false), cm = instanced(geo.cone6, toon({ color: 0xffffff }), hills.length, false);
    hills.forEach((h, i) => {
      const tall = h[4] > 0.55, c = tall ? '#8fa6d8' : h[4] > 0.25 ? '#6fc96f' : '#58b968';
      setInst(hm, i, h[0], h[3] * 0.5 - 0.5, h[1], h[2], h[3], h[2], i, c);
      setInst(cm, i, h[0], h[3] * 0.84 - 0.5, h[1], tall ? h[2] * 0.3 : 0.0001, h[3] * 0.34, tall ? h[2] * 0.3 : 0.0001, i, '#ffffff');
    });
    hm.instanceMatrix.needsUpdate = true; cm.instanceMatrix.needsUpdate = true; hm.instanceColor.needsUpdate = true; cm.instanceColor.needsUpdate = true;
  }

  function build() {
    geo.box = new THREE.BoxGeometry(1, 1, 1);
    geo.cyl = flat(new THREE.CylinderGeometry(1, 1, 1, 7));
    geo.cyl10 = flat(new THREE.CylinderGeometry(1, 1, 1, 10));
    geo.cyl12 = flat(new THREE.CylinderGeometry(1, 1, 1, 10));
    geo.cone = flat(new THREE.ConeGeometry(1, 1, 7));
    geo.cone4 = flat(new THREE.ConeGeometry(1, 1, 4));
    geo.cone6 = flat(new THREE.ConeGeometry(1, 1, 6));
    geo.ico = flat(new THREE.IcosahedronGeometry(1, 1));
    geo.ico0 = flat(new THREE.IcosahedronGeometry(1, 0));
    geo.sph = flat(new THREE.SphereGeometry(1, 10, 8));
    geo.dome = flat(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2));
    geo.log = flat(new THREE.CylinderGeometry(0.11, 0.11, 0.6, 7));
    geo.coin = flat(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 10));
    geo.blob = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    blobMat = new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, opacity: 0.5, depthWrite: false, color: 0x2a2250 });
    plaid = plaidTex();
    winMat = toon({ color: 0xaee3ff, emissive: 0x000000 }); winWarm = toon({ color: 0xffe38a, emissive: 0x000000 });
    glowTex = (() => { const c = cvs(64, 64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
    scene = new THREE.Scene();
    const sc = cvs(8, 256), sx = sc.getContext('2d'), gr = sx.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#6fc3ff'); gr.addColorStop(0.55, '#c7ecff'); gr.addColorStop(1, '#f4fbff');
    sx.fillStyle = gr; sx.fillRect(0, 0, 8, 256);
    const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
    scene.background = st; bgCanvas = sc; bgTex = st;
    scene.fog = new THREE.Fog(0xcfeaff, 70, 135);
    // warm golden sun, cool blue-lilac fill from the ground colour
    hemi = new THREE.HemisphereLight(0xd8e8ff, 0x9a90e8, 1.3);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xffe0a0, 2.6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sh = sun.shadow.camera; sh.left = -15; sh.right = 15; sh.top = 15; sh.bottom = -15; sh.near = 1; sh.far = 80;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
    scene.add(sun); scene.add(sun.target);
    camera = new THREE.PerspectiveCamera(34, W / H, 1, 400);
    const base = new THREE.Mesh(new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2), toon({ color: 0x5fcf55 })); baseMesh = base;
    base.position.set(WW * S / 2, -0.03, WH * S / 2); base.receiveShadow = true; scene.add(base);
    const gt = new THREE.Mesh(new THREE.PlaneGeometry(WW * S, WH * S).rotateX(-Math.PI / 2), toon({ color: 0xffffff, map: groundTexture() }));
    gt.position.set(WW * S / 2, 0, WH * S / 2); gt.receiveShadow = true; scene.add(gt); groundMesh = gt;
    // game trees (pines + round trees) and the border tree line
    pines = makeTreeSet(N_TREES, true, 'pine'); rounds = makeTreeSet(N_TREES, true, 'round'); palms = makeTreeSet(N_TREES, true, 'palm');
    pines.k = rounds.k = 0.8; palms.k = 0.9;
    colorTrees(TimberScene.TREE_DEFS, false);
    const rg = U.rng(3), deco = [];
    // a dense forest ring around the island, 14 rows deep (instanced, no shadows); distant rows fade into the scene fog
    const ringW = WW * S, ringH = WH * S;
    for (let row = 0; row < 14; row++) {
      const m = 1 + row * 2.3, per = 2 * (ringW + ringH) + 8 * m, step = 2.9 - row * 0.03, n = Math.floor(per / step);
      for (let k = 0; k < n; k++) {
        let u = (k + rg() * 0.8) * step; const mm = m + rg() * 1.6;
        let x, z;
        if (u < ringW + mm) { x = u - mm / 2; z = -mm; } else if ((u -= ringW + mm) < ringH + mm) { x = ringW + mm; z = u - mm / 2; }
        else if ((u -= ringH + mm) < ringW + mm) { x = ringW - u + mm / 2; z = ringH + mm; } else { u -= ringW + mm; x = -mm; z = ringH - u + mm / 2; }
        deco.push([x, z, 0.65 + rg() * 0.6 + row * 0.03, rg() < 0.4]);
      }
    }
    const dP = deco.filter(d => !d[3]), dR = deco.filter(d => d[3]);
    decoPines = makeTreeSet(dP.length, false, 'pine', true); decoRounds = makeTreeSet(dR.length, false, 'round', true);
    decoPines.k = decoRounds.k = 1;
    dP.forEach((d, i) => setTreeInstance(decoPines, i, d[0], d[1], 0, d[2], true, false));
    dR.forEach((d, i) => setTreeInstance(decoRounds, i, d[0], d[1], 0, d[2], false, false));
    [decoPines, decoRounds].forEach(set => set.meshes.forEach(m => { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }));
    // characters
    makePlayer(TimberMeta.DEFAULT_OUTFIT);
    chars.cashier = makeChar({ shirt: '#25324d', hat: '#ffcf3d', skin: '#ffd7b0', maxLogs: 0, axe: 0 });
    chars.workers = []; chars.custs = [];
    const shirts = ['#ff5d73', '#2fbf71', '#ff9f43', '#22b8cf', '#9775fa', '#f06595', '#94d82d', '#14b8a6'];
    const hardhats = ['#ffd21f', '#ff8a1f', '#fff3b0', '#7ee0ff'];
    for (let i = 0; i < 16; i++) chars.workers.push(makeChar({ shirt: shirts[i % 8], hat: hardhats[i % 4], helmet: true, skin: '#f1c99b', maxLogs: 5 }));
    const cb = ['#f783ac', '#74c0fc', '#a9e34b', '#ffa94d', '#b197fc', '#ffd43b', '#ff8787'];
    const hairs = ['#3a2412', '#d2a24c', '#e05a2c', '#1f1f2e', '#8f5a3a', '#f4d36b', '#c0408f'];
    const skins = ['#f7d3b2', '#e8b98a', '#c98d5e', '#f9dcc4', '#a8714a', '#f0c8a0', '#e3ac7a'];
    for (let i = 0; i < 7; i++) chars.custs.push(makeChar({ shirt: cb[i], hair: hairs[i], bun: i % 3 === 0, skin: skins[i], maxLogs: 0, axe: 0 }));
    makeShops();
    makeMachines();
    shopGroups.forEach(g => blob(g, 8, 6, 0, -0.8, 0.45));
    treeBlobs = new THREE.InstancedMesh(geo.blob, new THREE.MeshBasicMaterial({ map: blobMat.map, transparent: true, opacity: 0.5, depthWrite: false, color: 0x2a2250 }), N_TREES);
    treeBlobs.frustumCulled = false; treeBlobs.renderOrder = 1; scene.add(treeBlobs);
    // upgrade hut
    hut = new THREE.Group();
    mesh(geo.box, '#8f6bf0', 3.0, 2.4, 2.6, 0, 1.2, 0, true, hut);
    const hr = mesh(geo.cone4, '#5a34c8', 2.6, 1.6, 2.6, 0, 3.15, 0, true, hut); hr.rotation.y = Math.PI / 4;
    mesh(geo.box, winWarm, 1.5, 0.9, 0.08, 0, 1.6, 1.32, false, hut);
    mesh(geo.box, '#7b3f1d', 0.8, 1.2, 0.08, 0, 0.6, 1.32, false, hut);
    const sa = new THREE.Group(); sa.position.set(0, 1.6, 1.4); hut.add(sa);
    mesh(geo.box, '#8b5a2b', 0.07, 0.6, 0.07, 0, 0, 0, false, sa); mesh(geo.box, '#dfe6ee', 0.3, 0.2, 0.05, 0.12, 0.25, 0, false, sa);
    sa.rotation.z = -0.4;
    blob(hut, 4.6, 4.2, 0, 0, 0.45);
    hut.position.set(700 * S, 0, 560 * S);
    scene.add(hut);
    // cash: neat grid of tall bill stacks on the CASH tile
    // drop square decoration
    drop3 = new THREE.Group();
    for (let i = 0; i < 6; i++) { const l = mesh(geo.log, '#b87a3d', 1.1, 1.1, 1.1, ((i % 3) - 1) * 0.3, 0.14 + Math.floor(i / 3) * 0.22, 0, true, drop3); l.rotation.x = Math.PI / 2; }
    drop3.position.set(860 * S, 0.1, 700 * S);
    scene.add(drop3);
    buildExtras();
    // pools
    for (let i = 0; i < POOL_LOG; i++) { const m = new THREE.Mesh(geo.log, mt('#b87a3d')); m.visible = false; scene.add(m); logPool.push(m); }
    for (let i = 0; i < POOL_COIN; i++) { const m = new THREE.Mesh(geo.coin, mt('#ffd23f', { emissive: 0x8a6a00 })); m.visible = false; scene.add(m); coinPool.push(m); }
    for (let i = 0; i < POOL_BILL; i++) { const m = new THREE.Mesh(geo.box, mt('#3fcf6f')); m.scale.set(0.5, 0.08, 0.32); m.visible = false; scene.add(m); billPool.push(m); }
    parts = new THREE.InstancedMesh(geo.box, toon({ color: 0xffffff }), PART_N);
    parts.frustumCulled = false; parts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < PART_N; i++) { parts.setColorAt(i, col('#ffffff')); partData.push({ life: 0, t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0.1, rx: 0, rv: 0 }); tmpM.makeScale(0, 0, 0); parts.setMatrixAt(i, tmpM); }
    scene.add(parts);
    buildDecor();
    // glow halos on the shop windows
    for (const g of shopGroups) makeGlow(g, 0, 1.9, 0.9, 6, 0xffd98a, 0.55);
    buildEnv();
    buildR4();
  }


  // ---------- round 1 content: vehicles, product machines, boat/river, golden tree, new areas ----------
  function addLogSlots(v, x0, y0, z0, cols, rows, dx, dy) {
    for (let r2 = 0; r2 < rows; r2++) for (let c2 = 0; c2 < cols; c2++) {
      const l = mesh(geo.log, '#b87a3d', 1, 1, 1, x0 + c2 * dx, y0 + r2 * dy, z0, true, v.g);
      l.rotation.x = Math.PI / 2; l.visible = false; v.logs.push(l);
    }
  }
  function makeVehicleModel(level) {
    const g = new THREE.Group(), v = { g, logs: [], wheels: [] };
    const wheel = (x, y, z, r2) => { const w = mesh(geo.cyl10, '#2f3542', r2, 0.12, r2, x, y, z, false, g); w.rotation.x = Math.PI / 2; v.wheels.push(w); mesh(geo.cyl, '#d0d6e0', r2 * 0.4, 0.14, r2 * 0.4, x, y, z, false, g).rotation.x = Math.PI / 2; };
    if (level === 1) { // wheelbarrow
      mesh(geo.box, '#e0a83a', 1.3, 0.1, 0.9, 0.1, 0.68, 0, true, g);
      mesh(geo.box, '#e0a83a', 1.3, 0.34, 0.08, 0.1, 0.84, 0.46, true, g); mesh(geo.box, '#e0a83a', 1.3, 0.34, 0.08, 0.1, 0.84, -0.46, true, g);
      mesh(geo.box, '#e0a83a', 0.08, 0.34, 0.9, 0.76, 0.84, 0, true, g); mesh(geo.box, '#e0a83a', 0.08, 0.34, 0.9, -0.56, 0.84, 0, true, g);
      wheel(0.85, 0.3, 0, 0.3);
      mesh(geo.box, '#8b5a2b', 1.2, 0.07, 0.07, -0.9, 0.82, 0.3, false, g); mesh(geo.box, '#8b5a2b', 1.2, 0.07, 0.07, -0.9, 0.82, -0.3, false, g);
      mesh(geo.box, '#8b5a2b', 0.07, 0.6, 0.07, -0.2, 0.4, 0.3, false, g); mesh(geo.box, '#8b5a2b', 0.07, 0.6, 0.07, -0.2, 0.4, -0.3, false, g);
      addLogSlots(v, -0.35, 0.86, 0, 6, 2, 0.2, 0.2);
    } else if (level === 2) { // cart
      mesh(geo.box, '#c9853a', 2.0, 0.12, 1.3, 0, 0.75, 0, true, g);
      mesh(geo.box, '#a8662c', 2.0, 0.45, 0.1, 0, 1.0, 0.66, true, g); mesh(geo.box, '#a8662c', 2.0, 0.45, 0.1, 0, 1.0, -0.66, true, g);
      mesh(geo.box, '#a8662c', 0.1, 0.45, 1.3, 1.0, 1.0, 0, true, g); mesh(geo.box, '#a8662c', 0.1, 0.45, 1.3, -1.0, 1.0, 0, true, g);
      wheel(0.3, 0.5, 0.74, 0.5); wheel(0.3, 0.5, -0.74, 0.5);
      mesh(geo.box, '#7a4a22', 1.4, 0.08, 0.08, 1.6, 0.7, 0.3, false, g); mesh(geo.box, '#7a4a22', 1.4, 0.08, 0.08, 1.6, 0.7, -0.3, false, g);
      addLogSlots(v, -0.75, 0.95, 0, 7, 2, 0.24, 0.22);
    } else { // truck
      mesh(geo.box, '#e8553a', 1.1, 0.9, 1.5, 1.3, 1.0, 0, true, g);
      mesh(geo.box, winMat, 0.06, 0.4, 1.1, 1.86, 1.25, 0, false, g);
      mesh(geo.box, '#c9853a', 2.4, 0.14, 1.6, -0.5, 0.78, 0, true, g);
      mesh(geo.box, '#a8662c', 2.4, 0.5, 0.1, -0.5, 1.06, 0.78, true, g); mesh(geo.box, '#a8662c', 2.4, 0.5, 0.1, -0.5, 1.06, -0.78, true, g); mesh(geo.box, '#a8662c', 0.1, 0.5, 1.6, -1.7, 1.06, 0, true, g);
      mesh(geo.box, '#2f3542', 3.6, 0.2, 1.2, 0, 0.58, 0, false, g);
      wheel(1.3, 0.4, 0.8, 0.42); wheel(1.3, 0.4, -0.8, 0.42); wheel(-1.2, 0.4, 0.8, 0.42); wheel(-1.2, 0.4, -0.8, 0.42);
      addLogSlots(v, -1.45, 1.0, 0, 7, 2, 0.34, 0.24);
    }
    blob(g, level === 3 ? 4.6 : 3, level === 3 ? 2.4 : 2, 0, 0, 0.45);
    g.visible = false; scene.add(g);
    v.rot = 0; v.ready = false;
    return v;
  }
  function poseVehicle(v, x, z, face, spin, woods, n, show) {
    v.g.visible = show;
    if (!show) return;
    const tx = x * S, tz = z * S;
    if (!v.ready) { v.g.position.set(tx, 0, tz); v.ready = true; }
    v.g.position.x += (tx - v.g.position.x) * 0.25; v.g.position.z += (tz - v.g.position.z) * 0.25;
    const target = face >= 0 ? -0.1 : Math.PI + 0.1;
    let d = target - v.rot; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    v.rot += d * 0.2; v.g.rotation.y = v.rot;
    for (const w of v.wheels) w.rotation.y = spin;
    for (let i = 0; i < v.logs.length; i++) {
      const l = v.logs[i]; l.visible = i < n;
      if (i < n && woods) { const m = woodMat(woods[i] || 'oak'); if (l.material !== m) l.material = m; }
    }
  }
  function makeProdMachines() {
    const mk = (fn) => { const g = new THREE.Group(); const ud = fn(g); g.userData = ud || {}; blob(g, 4, 3, 0, 0, 0.45); g.visible = false; scene.add(g); return g; };
    prodMach.bench = mk(g => { // carpentry bench with a hand saw
      mesh(geo.box, '#d9a566', 2.3, 0.2, 1.2, 0, 0.95, 0, true, g);
      for (const [x, z] of [[-1, 0.45], [1, 0.45], [-1, -0.45], [1, -0.45]]) mesh(geo.box, '#8b5a2b', 0.15, 0.95, 0.15, x, 0.47, z, true, g);
      mesh(geo.box, '#e55', 0.4, 0.3, 0.4, -0.8, 1.2, 0.3, true, g);
      for (let i = 0; i < 3; i++) mesh(geo.box, i % 2 ? '#f0c58a' : '#d9a566', 0.8, 0.1, 0.35, 0.5, 1.1 + i * 0.1, -0.2, true, g);
      const saw = new THREE.Group(); saw.position.set(0, 1.25, 0.25); g.add(saw);
      mesh(geo.box, '#cfd6e0', 0.9, 0.18, 0.02, 0, 0, 0, true, saw); mesh(geo.box, '#8b5a2b', 0.2, 0.22, 0.08, -0.5, 0.06, 0, false, saw);
      return { spin: saw, mode: 'swing' };
    });
    prodMach.joinery = mk(g => { // joinery workshop with a big band-saw wheel
      mesh(geo.box, '#c28b52', 2.6, 0.2, 1.8, 0, 0.1, 0, false, g);
      mesh(geo.box, '#8f6bf0', 2.6, 2.2, 0.15, 0, 1.2, -0.85, true, g);
      mesh(geo.box, '#8f6bf0', 0.15, 2.2, 1.8, -1.25, 1.2, 0, true, g); mesh(geo.box, '#5a34c8', 2.8, 0.2, 2.0, 0, 2.35, 0, true, g);
      mesh(geo.box, '#566a86', 1.2, 0.8, 0.9, 0.3, 0.6, 0.1, true, g);
      const wheel = new THREE.Group(); wheel.position.set(0.3, 1.3, 0.62); g.add(wheel);
      const wm = mesh(geo.cyl10, '#e8eef6', 0.5, 0.06, 0.5, 0, 0, 0, true, wheel); wm.rotation.x = Math.PI / 2;
      mesh(geo.box, '#3b6df0', 0.5, 0.06, 0.05, 0, 0, 0.03, false, wheel);
      for (let i = 0; i < 3; i++) mesh(geo.box, '#a8662c', 0.5, 0.4, 0.5, -0.6 + i * 0.1, 0.4, 0.7 + i * 0.1, true, g);
      return { spin: wheel, mode: 'rot' };
    });
    prodMach.boatyard = mk(g => { // boat on stocks with a crane
      mesh(geo.box, '#8b5a2b', 3.0, 0.15, 0.2, 0, 0.3, 0.5, true, g); mesh(geo.box, '#8b5a2b', 3.0, 0.15, 0.2, 0, 0.3, -0.5, true, g);
      mesh(geo.box, '#b45309', 2.8, 0.6, 1.1, 0, 0.7, 0, true, g); mesh(geo.cone4, '#b45309', 0.6, 0.8, 0.6, 1.6, 0.7, 0, true, g).rotation.z = -Math.PI / 2;
      for (let i = 0; i < 4; i++) mesh(geo.box, '#e0a867', 0.12, 0.5, 1.2, -1 + i * 0.7, 1.1, 0, false, g);
      mesh(geo.cyl, '#cfa24a', 0.1, 2.6, 0.1, -1.6, 1.3, -0.9, true, g);
      const arm = new THREE.Group(); arm.position.set(-1.6, 2.6, -0.9); g.add(arm);
      mesh(geo.box, '#cfa24a', 1.8, 0.1, 0.1, 0.7, 0, 0, true, arm); mesh(geo.box, '#444', 0.03, 0.7, 0.03, 1.5, -0.35, 0, false, arm);
      return { spin: arm, mode: 'sway' };
    });
    prodMach.builder = mk(g => { // house frame with scaffolding and a crane
      mesh(geo.box, '#e7a867', 2.2, 0.2, 1.8, 0, 0.1, 0, false, g);
      for (const [x, z] of [[-1, 0.8], [1, 0.8], [-1, -0.8], [1, -0.8]]) mesh(geo.cyl, '#cfa24a', 0.08, 2.0, 0.08, x, 1.1, z, true, g);
      mesh(geo.box, '#cfa24a', 2.1, 0.1, 0.1, 0, 2.0, 0.8, true, g); mesh(geo.box, '#cfa24a', 2.1, 0.1, 0.1, 0, 2.0, -0.8, true, g);
      mesh(geo.box, '#f1e0b0', 1.6, 1.0, 1.2, 0, 0.7, 0, true, g); mesh(geo.cone4, '#dc2626', 1.5, 0.6, 1.2, 0, 1.5, 0, true, g).rotation.y = Math.PI / 4;
      mesh(geo.cyl, '#ffcf3d', 0.1, 3.0, 0.1, 1.4, 1.6, -1.0, true, g);
      const arm = new THREE.Group(); arm.position.set(1.4, 3.1, -1.0); g.add(arm);
      mesh(geo.box, '#ffcf3d', 2.0, 0.1, 0.1, -0.8, 0, 0, true, arm); mesh(geo.box, '#444', 0.03, 0.8, 0.03, -1.6, -0.4, 0, false, arm);
      return { spin: arm, mode: 'rot' };
    });
  }

  // ---------- round 2: pets and decorations ----------
  let pets = {}, decoObjs = [];
  function makePets() {
    const mk = fn => { const g = new THREE.Group(); const ud = fn(g); g.userData = ud || {}; blob(g, 1.6, 1.2, 0, 0, 0.5); g.visible = false; scene.add(g); return g; };
    pets.beaver = mk(g => {
      mesh(geo.ico, '#a0693a', 0.5, 0.42, 0.6, 0, 0.5, 0, true, g); mesh(geo.ico, '#b8793f', 0.34, 0.32, 0.36, 0.42, 0.62, 0, true, g);
      mesh(geo.box, '#ffffff', 0.05, 0.1, 0.12, 0.72, 0.5, 0, false, g); mesh(geo.sph, '#222', 0.05, 0.05, 0.05, 0.62, 0.72, 0.14, false, g); mesh(geo.sph, '#222', 0.05, 0.05, 0.05, 0.62, 0.72, -0.14, false, g);
      mesh(geo.sph, '#6b4423', 0.1, 0.1, 0.1, 0.34, 0.94, 0.2, false, g); mesh(geo.sph, '#6b4423', 0.1, 0.1, 0.1, 0.34, 0.94, -0.2, false, g);
      const tail = mesh(geo.box, '#5a3a1e', 0.9, 0.08, 0.5, -0.75, 0.3, 0, true, g); tail.rotation.z = 0.35;
      for (const z of [-0.2, 0.2]) mesh(geo.box, '#6b4423', 0.2, 0.2, 0.14, 0.15, 0.1, z, false, g);
      return { tail };
    });
    pets.dog = mk(g => {
      mesh(geo.ico, '#d9a566', 0.6, 0.38, 0.4, 0, 0.62, 0, true, g); mesh(geo.ico, '#e5b57a', 0.3, 0.3, 0.3, 0.55, 0.85, 0, true, g); mesh(geo.ico, '#c9955a', 0.18, 0.14, 0.2, 0.82, 0.8, 0, false, g);
      mesh(geo.sph, '#222', 0.06, 0.06, 0.06, 0.95, 0.82, 0, false, g); mesh(geo.sph, '#222', 0.05, 0.05, 0.05, 0.72, 0.96, 0.13, false, g); mesh(geo.sph, '#222', 0.05, 0.05, 0.05, 0.72, 0.96, -0.13, false, g);
      for (const z of [-0.2, 0.2]) { const ear = mesh(geo.cone, '#8b5a2b', 0.09, 0.28, 0.09, 0.5, 1.05, z * 1.2, false, g); ear.rotation.x = z * 2; }
      for (const [x, z] of [[0.35, 0.16], [0.35, -0.16], [-0.35, 0.16], [-0.35, -0.16]]) mesh(geo.cyl, '#c9955a', 0.06, 0.42, 0.06, x, 0.21, z, false, g);
      const tail = mesh(geo.cone, '#d9a566', 0.07, 0.4, 0.07, -0.65, 0.85, 0, false, g); tail.rotation.z = 0.8;
      return { tail };
    });
    pets.owl = mk(g => {
      mesh(geo.ico, '#8d8f99', 0.42, 0.55, 0.42, 0, 0.9, 0, true, g); mesh(geo.ico, '#c8c9d1', 0.3, 0.36, 0.3, 0.12, 0.82, 0, false, g);
      for (const z of [-0.16, 0.16]) { mesh(geo.sph, '#ffffff', 0.13, 0.13, 0.13, 0.34, 1.12, z, false, g); mesh(geo.sph, '#111', 0.06, 0.06, 0.06, 0.45, 1.12, z, false, g); }
      mesh(geo.cone, '#f59e0b', 0.07, 0.16, 0.07, 0.46, 1.0, 0, false, g).rotation.z = -Math.PI / 2;
      for (const z of [-0.2, 0.2]) mesh(geo.cone, '#6b6d78', 0.07, 0.22, 0.07, 0.05, 1.45, z, false, g);
      const wl = new THREE.Group(), wr = new THREE.Group(); wl.position.set(0, 0.95, 0.38); wr.position.set(0, 0.95, -0.38); g.add(wl, wr);
      mesh(geo.box, '#6b6d78', 0.4, 0.06, 0.55, 0, 0, 0.25, false, wl); mesh(geo.box, '#6b6d78', 0.4, 0.06, 0.55, 0, 0, -0.25, false, wr);
      return { wl, wr };
    });
  }
  function posePet(T, dt) {
    const pt = T.pet;
    for (const k in pets) pets[k].visible = !!pt && pt.id === k;
    if (!pt) return;
    const g = pets[pt.id], ud = g.userData;
    const hop = pt.id === 'owl' ? 1.5 + Math.sin(clock * 3) * 0.18 : (pt.moving ? Math.abs(Math.sin(clock * 11)) * 0.22 : 0) + (pt.act > 0 ? Math.sin(pt.act * Math.PI) * 0.25 : 0);
    g.position.set(pt.x * S, hop, pt.y * S);
    const target = pt.face >= 0 ? -0.45 : Math.PI + 0.45; let d = target - (g.userData.rot || 0); while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    g.userData.rot = (g.userData.rot || 0) + d * 0.2; g.rotation.y = g.userData.rot;
    g.scale.setScalar(1.5);
    if (ud.tail) ud.tail.rotation.z = (pt.id === 'dog' ? 0.8 : 0.35) + Math.sin(clock * (pt.moving ? 14 : 5)) * 0.35;
    if (ud.wl) { const f = Math.sin(clock * 16) * 0.7 + 0.3; ud.wl.rotation.x = f; ud.wr.rotation.x = -f; }
  }
  function makeGlow(parent, x, y, z, size, color, strength) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0 }));
    sp.scale.set(size, size, 1); sp.position.set(x, y, z); sp.renderOrder = 6; parent.add(sp);
    glowSprites.push({ sp, k: strength || 1 });
    return sp;
  }
  function lampMat(g) {
    const m = toon({ color: 0xfff2a0, emissive: 0x000000 });
    lampBulbs.push(m);
    makeGlow(g, 0, 2.5, 0, 4.2, 0xffd770, 0.9);
    return m;
  }
  function makeDecos() {
    const D2 = TimberMeta.DECOS;
    D2.forEach((dc, i) => {
      const g = new THREE.Group();
      if (dc.id === 'bench') { mesh(geo.box, '#c68642', 1.8, 0.12, 0.6, 0, 0.55, 0, true, g); mesh(geo.box, '#a8662c', 1.8, 0.5, 0.1, 0, 0.9, -0.3, true, g); for (const x of [-0.75, 0.75]) mesh(geo.box, '#5a3a1e', 0.12, 0.55, 0.5, x, 0.27, 0, true, g); }
      else if (dc.id === 'lamp') { mesh(geo.cyl, '#3a3f55', 0.08, 2.4, 0.08, 0, 1.2, 0, true, g); mesh(geo.cyl, '#3a3f55', 0.25, 0.15, 0.25, 0, 0.08, 0, true, g); mesh(geo.sph, lampMat(g), 0.28, 0.3, 0.28, 0, 2.5, 0, false, g); mesh(geo.cone, '#3a3f55', 0.38, 0.22, 0.38, 0, 2.8, 0, false, g); }
      else if (dc.id === 'flowers') { mesh(geo.box, '#8b5a2b', 1.4, 0.3, 0.9, 0, 0.15, 0, true, g); mesh(geo.box, '#5a3a1e', 1.3, 0.1, 0.8, 0, 0.32, 0, false, g); ['#ff7aa8', '#ffd84a', '#ffffff', '#ff9a4a', '#c4a3ff', '#ff7aa8'].forEach((c, k) => { mesh(geo.sph, c, 0.16, 0.16, 0.16, -0.5 + (k % 3) * 0.5, 0.55, k < 3 ? -0.2 : 0.2, false, g); mesh(geo.cyl, '#2f9e44', 0.03, 0.3, 0.03, -0.5 + (k % 3) * 0.5, 0.42, k < 3 ? -0.2 : 0.2, false, g); }); }
      else { mesh(geo.box, '#9aa8b8', 1.0, 0.6, 1.0, 0, 0.3, 0, true, g); mesh(geo.cyl12, '#ffd23f', 0.3, 0.9, 0.3, 0, 1.05, 0, true, g); mesh(geo.ico, '#ffd23f', 0.3, 0.3, 0.3, 0, 1.75, 0, true, g); mesh(geo.box, '#ffd23f', 0.08, 0.8, 0.08, 0.4, 1.2, 0, false, g); mesh(geo.box, '#ffe9a0', 0.3, 0.2, 0.05, 0.5, 1.65, 0, false, g); }
      blob(g, dc.id === 'statue' ? 2.2 : 2.4, 1.6, 0, 0, 0.45);
      const pos = TimberScene.DECO_POS[i]; g.position.set(pos[0] * S, 0, pos[1] * S);
      g.rotation.y = (i % 3) * 0.3 - 0.3;
      g.visible = false; scene.add(g); decoObjs.push(g);
    });
  }

  // ---------- round 3: night glow, fireflies, rain, Winter Festival ----------
  function buildEnv() {
    // fireflies
    flies = new THREE.InstancedMesh(geo.sph, new THREE.MeshBasicMaterial({ color: 0xd8ff7a }), FLY_N);
    flies.frustumCulled = false; flies.visible = false; scene.add(flies);
    const rg = U.rng(91);
    for (let i = 0; i < FLY_N; i++) { const area = rg() < 0.6; fliesData.push({ bx: (area ? 330 + rg() * 900 : 20 + rg() * 1700) * S, bz: (area ? 460 + rg() * 460 : 140 + rg() * 1100) * S, ph: rg() * 6, sp: 0.4 + rg() * 0.6 }); }
    // rain drops and puddles
    rainMesh = new THREE.InstancedMesh(geo.box, new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.55, depthWrite: false }), RAIN_N);
    rainMesh.frustumCulled = false; rainMesh.visible = false; scene.add(rainMesh);
    for (let i = 0; i < RAIN_N; i++) rainData.push({ x: (Math.random() - 0.5) * 26, y: Math.random() * 24, z: (Math.random() - 0.5) * 30, v: 24 + Math.random() * 8 });
    puddles = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0.4, depthWrite: false }), 16);
    puddles.frustumCulled = false; puddles.visible = false; puddles.renderOrder = 2; scene.add(puddles);
    for (let i = 0; i < 16; i++) { const px = (780 + ((i * 97) % 480)) * S, pz = (600 + ((i * 53) % 300)) * S; dummy.position.set(px, 0.12, pz); dummy.rotation.set(0, 0, 0); dummy.scale.set(0.7 + (i % 4) * 0.3, 1, 0.5 + (i % 3) * 0.25); dummy.updateMatrix(); puddles.setMatrixAt(i, dummy.matrix); }
    // Winter Festival
    festGroup = new THREE.Group(); festGroup.visible = false; scene.add(festGroup);
    festSnow = new THREE.Mesh(new THREE.PlaneGeometry(WW * S, WH * S).rotateX(-Math.PI / 2), toon({ color: 0xf4fbff, transparent: true, opacity: 0.6, depthWrite: false }));
    festSnow.position.set(WW * S / 2, 0.045, WH * S / 2); festSnow.renderOrder = 1; festGroup.add(festSnow);
    // snow on the roofs
    const cap = (g, geoX, sx, sy, sz, x, y, z, ry, rx) => { const m = mesh(geoX, '#ffffff', sx, sy, sz, x, y, z, false, g); if (ry) m.rotation.y = ry; if (rx) m.rotation.x = rx; m.visible = false; festCaps.push(m); };
    cap(shopGroups[0], geo.box, 4.6, 0.14, 3.0, 0, 3.4, -0.2, 0, -0.18);
    cap(shopGroups[1], geo.cone4, 3.0, 1.2, 2.4, 0, 3.98, -1.3, Math.PI / 4);
    cap(shopGroups[2], geo.box, 6.3, 0.22, 3.9, 0, 4.22, -1.6);
    for (let i = 0; i < 4; i++) cap(shopGroups[3], geo.cone4, 1.0, 0.5, 2.3, -2.4 + i * 1.6, 4.1, -1.7, Math.PI / 4);
    cap(hut, geo.cone4, 2.3, 1.2, 2.3, 0, 3.3, 0, Math.PI / 4);
    // string lights across the shop front
    festLights = new THREE.InstancedMesh(geo.sph, new THREE.MeshBasicMaterial({ color: 0xffffff }), 18);
    festLights.frustumCulled = false; festGroup.add(festLights);
    const lc = ['#ff4d4d', '#ffd23f', '#4ade80', '#5aa9ff'];
    for (let i = 0; i < 18; i++) festLights.setColorAt(i, tmpC.set(lc[i % 4]));
    festLights.instanceColor.needsUpdate = true;
    // decorated tree
    const ft = new THREE.Group(); const fp = TimberScene.FEST_TREE; ft.position.set(fp[0] * S, 0, fp[1] * S); festGroup.add(ft);
    mesh(geo.cyl, '#7a4a22', 0.3, 1.0, 0.3, 0, 0.5, 0, true, ft);
    [[1.7, 1.5, 1.2], [1.35, 1.4, 2.2], [1.0, 1.3, 3.1], [0.65, 1.1, 3.9]].forEach(c => mesh(geo.cone, '#2f9e55', c[0], c[1], c[0], 0, c[2], 0, true, ft));
    for (let i = 0; i < 4; i++) { const c2 = [[1.7, 1.2], [1.35, 2.2], [1.0, 3.1], [0.65, 3.9]][i]; mesh(geo.cone, '#ffffff', c2[0] * 0.55, 0.45, c2[0] * 0.55, 0, c2[1] + 0.75, 0, false, ft); }
    mesh(geo.ico0, toon({ color: 0xffe27a, emissive: 0xffc400 }), 0.3, 0.3, 0.3, 0, 4.75, 0, false, ft);
    const orn = ['#ff4d4d', '#ffd23f', '#5aa9ff', '#ff7aa8'];
    for (let i = 0; i < 12; i++) { const a = i * 2.4, lvl = i % 4, rad = [1.3, 1.05, 0.78, 0.5][lvl], y = [1.0, 1.9, 2.8, 3.55][lvl]; mesh(geo.sph, toon({ color: orn[i % 4], emissive: 0x220000 }), 0.14, 0.14, 0.14, Math.cos(a) * rad, y, Math.sin(a) * rad, false, ft); }
    for (const [x, z, c3] of [[1.2, 1.1, '#dc2626'], [-1.2, 0.9, '#2563eb'], [0.5, 1.5, '#16a34a']]) { mesh(geo.box, c3, 0.5, 0.45, 0.5, x, 0.22, z, true, ft); mesh(geo.box, '#ffd23f', 0.52, 0.06, 0.1, x, 0.46, z, false, ft); }
    blob(ft, 5, 5, 0, 0, 0.45);
    festTreeGlow = makeGlow(ft, 0, 2.4, 0, 8, 0xffe9a0, 0.5);
  }
  function envUpdate(T, dt) {
    const L = T.light, night = T.night, rain = T.rain, fest = T.festival, low = quality === 0;
    // sun / moon, sky, fog
    sun.color.setRGB(L.sun[0], L.sun[1], L.sun[2]); sun.intensity = L.sunInt * (1 - 0.3 * rain);
    hemi.color.setRGB(L.sky[0], L.sky[1], L.sky[2]); hemi.groundColor.setRGB(L.ground[0], L.ground[1], L.ground[2]); hemi.intensity = L.hemiInt * (1 - 0.12 * rain);
    renderer.toneMappingExposure = L.exposure;
    const pal = ISL_PAL[T.s.island];
    if (pal) { sun.color.r *= pal.tint[0]; sun.color.g *= pal.tint[1]; sun.color.b *= pal.tint[2]; }
    let bgT = L.bgTop, bgB = L.bgBot;
    if (pal) { const sk = hexRGB(pal.sky), kk = 0.5 * (1 - night); bgT = bgT.map((v, i) => v * (1 - kk) + sk[i] * kk); bgB = bgB.map((v, i) => v * (1 - kk * 0.6) + sk[i] * kk * 0.6); }
    const key = Math.round(T.tod * 300) + 1000 * Math.round(rain * 10) + (pal ? 123457 * (1 + (pal.lava ? 2 : pal.grass === '#c98a3a' ? 1 : 0)) : 0);
    if (key !== bgLast) {
      bgLast = key;
      const x = bgCanvas.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256), gray = [0.58, 0.64, 0.74], mk = (c, k) => 'rgb(' + [0, 1, 2].map(i => Math.round(255 * (c[i] * (1 - k) + gray[i] * k * (0.6 + 0.4 * (1 - night))))).join(',') + ')';
      g.addColorStop(0, mk(bgT, rain * 0.55)); g.addColorStop(0.55, mk([(bgT[0] + bgB[0]) / 2, (bgT[1] + bgB[1]) / 2, (bgT[2] + bgB[2]) / 2], rain * 0.55)); g.addColorStop(1, mk(bgB, rain * 0.55));
      x.fillStyle = g; x.fillRect(0, 0, 8, 256); bgTex.needsUpdate = true;
      scene.fog.color.setRGB(bgB[0] * (1 - 0.3 * rain), bgB[1] * (1 - 0.3 * rain), bgB[2] * (1 - 0.3 * rain));
    }
    const ang = L.sunAngle;
    sun.position.set(cam.x + 20 * Math.cos(ang), 12 + 16 * Math.sin(Math.min(ang, Math.PI - 0.2)), cam.z + 10);
    // lamps, windows, halos
    const glowK = low ? 0 : night;
    for (const m of lampBulbs) m.emissive.setRGB(1, 0.82, 0.25).multiplyScalar(0.2 + night * 1.8);
    winMat.emissive.setRGB(1, 0.8, 0.4).multiplyScalar(night * 0.9); winWarm.emissive.setRGB(1, 0.8, 0.4).multiplyScalar(night * 0.9);
    for (const g of glowSprites) { g.sp.visible = glowK > 0.02; g.sp.material.opacity = glowK * 0.85 * g.k; }
    if (festTreeGlow) festTreeGlow.material.opacity = (fest ? 0.35 : 0) + glowK * 0.35;
    // fireflies
    flies.visible = !low && night > 0.25;
    if (flies.visible) for (let i = 0; i < FLY_N; i++) {
      const f = fliesData[i], sc2 = (0.06 + 0.05 * Math.max(0, Math.sin(clock * 3 + f.ph * 5))) * Math.min(1, night * 1.5);
      dummy.position.set(f.bx + Math.sin(clock * f.sp + f.ph) * 1.4, 0.9 + Math.sin(clock * 1.7 + f.ph) * 0.5, f.bz + Math.cos(clock * f.sp * 0.8 + f.ph) * 1.4); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(sc2); dummy.updateMatrix(); flies.setMatrixAt(i, dummy.matrix);
    }
    if (flies.visible) flies.instanceMatrix.needsUpdate = true;
    // rain and puddles
    rainMesh.visible = !low && rain > 0.05;
    if (rainMesh.visible) {
      rainMesh.material.opacity = 0.6 * Math.min(1, rain * 1.5);
      for (let i = 0; i < RAIN_N; i++) {
        const d = rainData[i]; d.y -= d.v * dt;
        if (d.y < 0) { d.y = 20 + Math.random() * 6; d.x = (Math.random() - 0.5) * 26; d.z = (Math.random() - 0.5) * 30; }
        dummy.position.set(cam.x + d.x, d.y, cam.z + d.z); dummy.rotation.set(0, 0, 0.12); dummy.scale.set(0.045, 1.1, 0.045); dummy.updateMatrix(); rainMesh.setMatrixAt(i, dummy.matrix);
      }
      rainMesh.instanceMatrix.needsUpdate = true;
    }
    puddleAmt += ((rain > 0.15 ? 1 : 0) - puddleAmt) * Math.min(1, dt * (rain > 0.15 ? 0.6 : 0.15));
    puddles.visible = !low && puddleAmt > 0.03;
    puddles.material.opacity = puddleAmt * (0.35 + 0.12 * Math.sin(clock * 3));
    // Winter Festival
    if (fest !== lastFest) { lastFest = fest; colorTrees(TimberScene.trees, fest); }
    festGroup.visible = !!fest;
    for (const c of festCaps) c.visible = !!fest;
    if (fest) {
      const px = [-2.7, 2.7];
      for (let i = 0; i < 18; i++) {
        const u = i / 17, x = 960 * S + (px[0] + (px[1] - px[0]) * u), y = 2.75 - Math.sin(u * Math.PI) * 0.35, on = (Math.floor(clock * 2 + i) % 3 !== 0) ? 1 : 0.55;
        dummy.position.set(x, y, 566 * S + 1.7); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(0.1 * on * (low ? 0.8 : 1)); dummy.updateMatrix(); festLights.setMatrixAt(i, dummy.matrix);
      }
      festLights.instanceMatrix.needsUpdate = true;
      festSnow.material.opacity = 0.55;
    }
  }

  // ---------- round 4: order board, lab, manager desk, trader, boss tree, chest, rainbow tree, islands ----------
  const BOSS_LEAF = { forest: ['#2f7d4a', '#3f9a5b', '#58b573', '#79d38e'], snow: ['#bcdcf2', '#d6ecfa', '#ffffff', '#ffffff'], desert: ['#b4412e', '#cf5a3e', '#e8784f', '#ff9a6a'] };
  function buildR4() {
    // order board: two posts, a wooden board with paper notes and a flag when an order is open
    board3 = new THREE.Group(); board3.position.set(590 * S, 0, 540 * S);
    mesh(geo.cyl, '#7a4a22', 0.12, 2.8, 0.12, -1.1, 1.4, 0, true, board3); mesh(geo.cyl, '#7a4a22', 0.12, 2.8, 0.12, 1.1, 1.4, 0, true, board3);
    mesh(geo.box, '#c68642', 2.7, 1.5, 0.14, 0, 2.2, 0.05, true, board3);
    mesh(geo.box, '#8b5a2b', 2.9, 0.12, 0.2, 0, 3.0, 0.05, false, board3);
    mesh(geo.box, '#fff6d0', 0.7, 0.55, 0.04, -0.7, 2.4, 0.15, false, board3).rotation.z = 0.08; mesh(geo.box, '#ffe9a8', 0.7, 0.55, 0.04, 0.2, 2.3, 0.15, false, board3).rotation.z = -0.06; mesh(geo.box, '#d6f5ff', 0.6, 0.5, 0.04, 0.85, 2.0, 0.15, false, board3);
    const flag = mesh(geo.sph, toon({ color: 0xffd23f, emissive: 0xc79a00 }), 0.3, 0.3, 0.3, 0, 3.55, 0.05, false, board3); flag.visible = false; board3.userData.flag = flag;
    blob(board3, 3.2, 1.6, 0, 0.2, 0.45); scene.add(board3);
    // research lab: white lab with a glass dome, pipes and glowing windows
    lab3 = new THREE.Group(); lab3.position.set(1245 * S, 0, 905 * S);
    mesh(geo.box, '#f1f5f9', 2.8, 1.7, 2.0, 0, 0.85, 0, true, lab3); mesh(geo.dome, '#9bd8ff', 1.2, 1.0, 1.2, 0.5, 1.7, 0, true, lab3);
    mesh(geo.box, winWarm, 0.6, 0.6, 0.06, -0.8, 1.0, 1.03, false, lab3); mesh(geo.box, winWarm, 0.6, 0.6, 0.06, 0.2, 1.0, 1.03, false, lab3);
    mesh(geo.cyl, '#64748b', 0.12, 1.6, 0.12, -1.1, 2.4, -0.4, true, lab3); mesh(geo.cyl, '#ef4444', 0.16, 0.2, 0.16, -1.1, 3.2, -0.4, false, lab3);
    mesh(geo.sph, '#8be8a0', 0.22, 0.22, 0.22, -1.1, 3.5, -0.4, false, lab3);
    mesh(geo.cyl, '#cbd5e1', 0.04, 1.2, 0.04, 0.5, 3.1, 0, false, lab3); mesh(geo.sph, '#ff4d4d', 0.1, 0.1, 0.1, 0.5, 3.75, 0, false, lab3);
    addSign(lab3, 'LAB', 0, 2.2, 1.05, 1.5, 0.55, '#3b6df0');
    blob(lab3, 4.2, 3.2, 0, 0, 0.45); lab3.visible = false; scene.add(lab3);
    // manager desk: a wooden desk with a bell and a sign
    desk3 = new THREE.Group(); desk3.position.set(1245 * S, 0, 810 * S);
    mesh(geo.box, '#c9853a', 2.0, 0.9, 0.9, 0, 0.45, 0, true, desk3); mesh(geo.box, '#e8a45a', 2.2, 0.12, 1.05, 0, 0.95, 0, true, desk3);
    mesh(geo.cyl12, '#ffd23f', 0.14, 0.14, 0.14, 0.6, 1.08, 0, false, desk3); mesh(geo.box, '#ffffff', 0.5, 0.04, 0.4, -0.5, 1.03, 0.05, false, desk3);
    mesh(geo.cyl, '#7a4a22', 0.06, 1.6, 0.06, -0.9, 1.8, -0.3, true, desk3); mesh(geo.cyl, '#7a4a22', 0.06, 1.6, 0.06, 0.9, 1.8, -0.3, true, desk3);
    addSign(desk3, 'MANAGERS', 0, 2.5, -0.25, 2.2, 0.6, '#ffb52e');
    blob(desk3, 3, 2, 0, 0, 0.45); desk3.visible = false; scene.add(desk3);
    // travelling trader: a striped market stall and the merchant
    trader3 = new THREE.Group(); trader3.position.set(815 * S, 0, 590 * S);
    mesh(geo.box, '#8f6bf0', 2.4, 0.9, 1.0, 0, 0.45, 0, true, trader3); mesh(geo.box, '#e8a45a', 2.6, 0.1, 1.1, 0, 0.95, 0, true, trader3);
    for (let i = 0; i < 6; i++) { const m = mesh(geo.box, i % 2 ? '#ffd23f' : '#7c3aed', 0.45, 0.1, 1.7, -1.1 + i * 0.44, 2.3, 0.15, true, trader3); m.rotation.x = -0.25; }
    for (const x of [-1.15, 1.15]) mesh(geo.cyl, '#7a4a22', 0.06, 2.3, 0.06, x, 1.15, -0.4, true, trader3);
    mesh(geo.sph, '#ffd23f', 0.2, 0.2, 0.2, -0.7, 1.2, 0.1, false, trader3); mesh(geo.box, '#38bdf8', 0.4, 0.3, 0.4, 0.2, 1.15, 0.1, false, trader3); mesh(geo.box, '#f472b6', 0.35, 0.45, 0.35, 0.8, 1.2, 0.1, false, trader3);
    makeGlow(trader3, 0, 2.2, 0.6, 5, 0xe6c8ff, 0.5); blob(trader3, 3.4, 2.2, 0, 0, 0.45);
    chars.trader = makeChar({ shirt: '#7c4dd6', hat: '#6d28d9', hatType: 'wizard', skin: '#e8b98a', maxLogs: 0, axe: 0 });
    trader3.visible = false; scene.add(trader3);
    // island workshop
    iwork3 = new THREE.Group(); iwork3.position.set(700 * S, 0, 925 * S);
    mesh(geo.box, '#e9d5a6', 2.6, 1.3, 1.8, 0, 0.65, 0, true, iwork3);
    iwork3.userData.roof = mesh(geo.cone4, '#fb7185', 2.4, 1.0, 2.0, 0, 1.8, 0, true, iwork3); iwork3.userData.roof.rotation.y = Math.PI / 4;
    mesh(geo.box, winWarm, 0.6, 0.5, 0.06, -0.6, 0.8, 0.93, false, iwork3); mesh(geo.box, '#7b3f1d', 0.6, 0.9, 0.06, 0.6, 0.45, 0.93, false, iwork3);
    const sawp = new THREE.Group(); sawp.position.set(1.7, 0.7, 0); iwork3.add(sawp); mesh(geo.cyl10, '#e8eef6', 0.45, 0.05, 0.45, 0, 0, 0, true, sawp).rotation.x = Math.PI / 2; iwork3.userData.spin = sawp;
    blob(iwork3, 4, 3, 0, 0, 0.45); iwork3.visible = false; scene.add(iwork3);
    // boss tree: a huge ancient tree with glowing eyes
    boss3 = new THREE.Group(); boss3.userData.mats = [];
    mesh(geo.cyl, '#4a2f1a', 0.9, 3.4, 0.9, 0, 1.7, 0, true, boss3);
    for (const [x, z] of [[1, 0.3], [-1, 0.5], [0.2, -1], [0.5, 1]]) { const root = mesh(geo.box, '#4a2f1a', 0.5, 0.5, 1.4, x * 0.7, 0.2, z * 0.7, true, boss3); root.rotation.y = Math.atan2(x, z); }
    [[3.3, 2.4, 3.6], [2.7, 2.2, 5.5], [2.0, 2.0, 7.2], [1.3, 1.7, 8.7]].forEach((c, i) => { const mm = toon({ color: 0x2f7d4a }); boss3.userData.mats.push(mm); mesh(geo.cone, mm, c[0], c[1], c[0], 0, c[2], 0, true, boss3); });
    mesh(geo.sph, toon({ color: 0xff3b30, emissive: 0xff3b30 }), 0.16, 0.2, 0.16, -0.32, 2.6, 0.82, false, boss3); mesh(geo.sph, toon({ color: 0xff3b30, emissive: 0xff3b30 }), 0.16, 0.2, 0.16, 0.32, 2.6, 0.82, false, boss3);
    mesh(geo.box, '#1a0f08', 0.6, 0.14, 0.1, 0, 1.9, 0.86, false, boss3);
    blob(boss3, 8, 8, 0, 0, 0.5); boss3.visible = false; scene.add(boss3);
    // reward chest
    chest3 = new THREE.Group();
    mesh(geo.box, '#8b5a2b', 1.2, 0.6, 0.8, 0, 0.3, 0, true, chest3); mesh(geo.box, '#a8662c', 1.2, 0.3, 0.8, 0, 0.75, 0, true, chest3);
    mesh(geo.box, '#ffd23f', 0.14, 0.9, 0.84, -0.4, 0.45, 0, false, chest3); mesh(geo.box, '#ffd23f', 0.14, 0.9, 0.84, 0.4, 0.45, 0, false, chest3); mesh(geo.box, '#ffd23f', 0.2, 0.22, 0.1, 0, 0.6, 0.42, false, chest3);
    makeGlow(chest3, 0, 0.8, 0, 5, 0xffe27a, 1); blob(chest3, 2.2, 1.6, 0, 0, 0.45); chest3.visible = false; scene.add(chest3);
    // rainbow tree (Lumber Rush)
    rainbow3 = new THREE.Group();
    mesh(geo.cyl, '#8b5a2b', 0.26, 1.2, 0.26, 0, 0.6, 0, true, rainbow3);
    ['#ff4d4d', '#ff9f43', '#ffd23f', '#4ade80', '#5aa9ff', '#a855f7'].forEach((c, i) => mesh(geo.cone, toon({ color: c, emissive: c, emissiveIntensity: 0.25 }), 1.5 - i * 0.2, 0.9, 1.5 - i * 0.2, 0, 1.3 + i * 0.62, 0, true, rainbow3));
    rainbow3.userData.star = mesh(geo.ico0, toon({ color: 0xffffff, emissive: 0xffe27a }), 0.3, 0.3, 0.3, 0, 5.2, 0, false, rainbow3);
    makeGlow(rainbow3, 0, 2.4, 0, 7, 0xff9ad0, 0.6); blob(rainbow3, 4, 4, 0, 0, 0.5); rainbow3.visible = false; scene.add(rainbow3);
    // volcano ambience (only on the Volcano Island): far volcano and glowing ground
    volcanoFar = new THREE.Group(); mesh(geo.cone6, '#3a3240', 9, 12, 9, 0, 6, 0, false, volcanoFar); mesh(geo.cone6, toon({ color: 0xff7a2a, emissive: 0xff5a10 }), 2.6, 2.2, 2.6, 0, 12.4, 0, false, volcanoFar);
    makeGlow(volcanoFar, 0, 13, 0, 14, 0xff7a2a, 1); volcanoFar.position.set(WW * S - 6, 0, -14); volcanoFar.visible = false; scene.add(volcanoFar);
    for (let i = 0; i < 10; i++) { const g2 = new THREE.Group(); g2.position.set(((i * 173) % 1280 + 40) * S, 0.2, ((i * 211) % 1100 + 140) * S); const sp = makeGlow(g2, 0, 0.2, 0, 5.5, 0xff6a2a, 0.0); lavaGlows.push({ g: g2, sp }); g2.visible = false; scene.add(g2); }
  }
  function applyIsland(T) {
    const isl = T.s.island || 'home', pal = ISL_PAL[isl];
    lastIsland = isl;
    groundMesh.material.map = groundTexture(pal); groundMesh.material.needsUpdate = true;
    baseMesh.material.color.set(pal ? pal.grass : '#5fcf55');
    riverMesh.material.color.set(pal ? pal.water : 0xffffff);
    colorTrees(T.trees, T.festival);
    // decorative border trees follow the island too (original colours are kept for the home island)
    const wl = WOOD_LOOK[TimberEcon.zoneWood(isl, 0)];
    for (const set of [decoPines, decoRounds]) set.meshes.forEach((m, q) => {
      if (!m.instanceColor) return;
      if (!m.userData.orig) m.userData.orig = m.instanceColor.array.slice();
      if (isl === 'home' || q < 1 || q > 3) { m.instanceColor.array.set(m.userData.orig); }
      else for (let i = 0; i < m.count; i++) { const hsl = {}; tmpC.set(wl[1][q - 1]).getHSL(hsl); tmpC.setHSL(hsl.h + ((i * 7 + q) % 5 - 2) * 0.012, hsl.s, Math.min(0.95, hsl.l * (0.9 + ((i * 3 + q) % 5) * 0.04))); m.setColorAt(i, tmpC); }
      m.instanceColor.needsUpdate = true;
    });
    volcanoFar.visible = !!(pal && pal.lava); for (const l of lavaGlows) l.g.visible = !!(pal && pal.lava);
  }
  function renderR4(T, dt) {
    const s = T.s, d = T.d, quality0 = quality === 0;
    if (T.s.island !== lastIsland) applyIsland(T);
    // order board flag
    const fl = board3.userData.flag; fl.visible = !!T.x.order; if (fl.visible) fl.position.y = 3.55 + Math.sin(clock * 4) * 0.12;
    // lab, desk, workshop
    lab3.visible = !!s.lab; if (s.lab) { const pk = T.popT.lab > 0 ? T.popT.lab : 0, a = pk > 0 ? Math.sin((1 - pk) * Math.PI * 3.2) * pk * 0.3 : 0; lab3.scale.set(1 + a, 1 - a, 1 + a); }
    desk3.visible = s.tier >= 1;
    iwork3.visible = !!s.iwork && s.island !== 'home';
    if (iwork3.visible) { const pal = ISL_PAL[s.island]; iwork3.userData.roof.material.color.set(pal ? pal.sky : '#fb7185'); const bz = T.machs.find(q => q.k === 'iwork'); iwork3.userData.spin.rotation.z += dt * (bz && bz.busy ? 20 : 2); }
    // trader
    trader3.visible = !!T.trader; chars.trader.g.visible = !!T.trader;
    if (T.trader) { poseChar(chars.trader, 760, 600, 1, 0, false, -1, 0, 1.25, true, { hop: Math.abs(Math.sin(clock * 2)) * 0.06, dt }); }
    // boss tree
    const b = T.boss; boss3.visible = !!b;
    if (b) {
      let sc = 1.25, tilt = Math.sin(clock * 1.2) * 0.015;
      if (b.state === 'grow') sc *= Math.max(0.05, 0.2 + 0.8 * easeOutBack(Math.min(1, b.t / 1.4)));
      if (b.shake > 0) tilt += Math.sin(b.shake * 70) * 0.05 * (b.shake / 0.18);
      boss3.position.set(b.x * S, 0, b.y * S); boss3.rotation.z = tilt; boss3.scale.setScalar(sc);
      const cols = BOSS_LEAF[b.area] || BOSS_LEAF.forest; boss3.userData.mats.forEach((m, i) => m.color.set(cols[i]));
    }
    const ch = T.chest; chest3.visible = !!ch;
    if (ch) { chest3.position.set(ch.x * S, 0.15 + Math.abs(Math.sin(clock * 3)) * 0.2, ch.y * S); chest3.rotation.y = clock; }
    const rb = T.rainbow; rainbow3.visible = !!rb;
    if (rb) {
      let sc = 1; if (rb.state === 'grow') sc = Math.max(0.05, 0.2 + 0.8 * easeOutBack(Math.min(1, rb.t / 1.4)));
      let tilt = Math.sin(clock * 1.4) * 0.02; if (rb.shake > 0) tilt += Math.sin(rb.shake * 70) * 0.08 * (rb.shake / 0.18);
      rainbow3.position.set(rb.x * S, 0, rb.y * S); rainbow3.rotation.z = tilt; rainbow3.rotation.y = clock * 0.6; rainbow3.scale.setScalar(sc * 0.95); rainbow3.userData.star.position.y = 5.2 + Math.sin(clock * 3) * 0.15;
    }
    // island ambience
    const pal = ISL_PAL[s.island];
    if (pal && pal.lava) for (const l of lavaGlows) { const k = 0.5 + 0.5 * Math.sin(clock * 1.5 + l.g.position.x); l.sp.visible = !quality0; l.sp.material.opacity = (quality0 ? 0 : 0.35 + 0.3 * k); }
    if (quality > 0 && s.island === 'autumn') { leafT -= dt; while (leafT <= 0) { leafT += 0.07; API.flake(T.player.x + (Math.random() - 0.5) * 520, T.player.y + (Math.random() - 0.5) * 360, 200 + Math.random() * 120, ['#e8782a', '#d94444', '#f7b13a'][Math.floor(Math.random() * 3)]); } }
  }
  function makeBoat() {
    const g = new THREE.Group();
    mesh(geo.box, '#8b4a22', 1.6, 0.7, 3.4, 0, 0.45, 0, true, g);
    mesh(geo.cone4, '#8b4a22', 0.8, 1.2, 0.8, 0, 0.45, 2.3, true, g).rotation.x = Math.PI / 2;
    mesh(geo.box, '#e0a867', 1.7, 0.12, 3.5, 0, 0.82, 0, true, g);
    mesh(geo.box, '#f1e0b0', 0.9, 0.6, 0.9, 0, 1.15, -0.9, true, g); mesh(geo.box, '#dc2626', 1.0, 0.12, 1.0, 0, 1.5, -0.9, false, g);
    mesh(geo.cyl, '#8b5a2b', 0.07, 2.6, 0.07, 0, 2.0, 0.5, true, g);
    const sail = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.8), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
    sail.position.set(0.04, 2.1, 1.3); sail.rotation.y = Math.PI / 2; g.add(sail);
    for (let i = 0; i < 3; i++) mesh(geo.box, '#c68642', 0.5, 0.4, 0.5, -0.3 + (i % 2) * 0.6, 1.1, 0.9 + Math.floor(i / 2) * 0.6, true, g);
    blob(g, 3, 5, 0, 0, 0.35);
    g.visible = false; scene.add(g);
    return { g, sail };
  }
  function makeGoldTree() {
    const g = new THREE.Group();
    const gm = toon({ color: 0xffd23f, emissive: 0xb07a00 });
    mesh(geo.cyl, '#c8921b', 0.26, 1.2, 0.26, 0, 0.6, 0, true, g);
    mesh(geo.cone, gm, 1.3, 1.4, 1.3, 0, 1.7, 0, true, g); mesh(geo.cone, gm, 1.0, 1.3, 1.0, 0, 2.5, 0, true, g); mesh(geo.cone, gm, 0.7, 1.2, 0.7, 0, 3.3, 0, true, g);
    const star = mesh(geo.ico0, toon({ color: 0xffffff, emissive: 0xffe27a }), 0.3, 0.3, 0.3, 0, 4.2, 0, false, g);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.4, 1.9, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.7, depthWrite: false }));
    ring.position.y = 0.08; ring.renderOrder = 4; g.add(ring);
    blob(g, 4, 4, 0, 0, 0.5);
    g.visible = false; scene.add(g);
    return { g, star, ring };
  }
  function makeBillStack(x, z) {
    const group = new THREE.Group(); group.position.set(x * S, 0.12, z * S); scene.add(group);
    const m = new THREE.InstancedMesh(geo.box, toon({ color: 0xffffff }), 96);
    m.frustumCulled = false; m.castShadow = true; group.add(m);
    return { group, mesh: m, shown: -1, bounce: 0 };
  }
  function updateBills(o, pile, dt) {
    const nb = Math.min(96, pile < 1 ? 0 : Math.ceil(Math.sqrt(pile) * 1.8));
    if (nb !== o.shown) {
      if (nb > o.shown && o.shown >= 0) o.bounce = 1;
      for (let i = 0; i < 96; i++) {
        const stack = i % 12, row = Math.floor(stack / 4), colm = stack % 4, hh = Math.floor(i / 12);
        if (i < nb) dummy.position.set((colm - 1.5) * 0.6, 0.06 + hh * 0.1, (row - 1) * 0.62); else dummy.position.set(0, -5, 0);
        dummy.rotation.set(0, ((i * 7) % 5 - 2) * 0.04, 0); dummy.scale.set(0.5, 0.085, 0.34); dummy.updateMatrix();
        o.mesh.setMatrixAt(i, dummy.matrix);
        o.mesh.setColorAt(i, tmpC.set(hh % 2 ? '#43d977' : '#2fbf63'));
      }
      o.mesh.instanceMatrix.needsUpdate = true; o.mesh.instanceColor.needsUpdate = true;
      o.shown = nb;
    }
    if (o.bounce > 0) o.bounce = Math.max(0, o.bounce - dt * 4);
    o.group.scale.set(1 + o.bounce * 0.06, 1 - Math.sin(o.bounce * Math.PI) * 0.14, 1 + o.bounce * 0.06);
  }
  // tiles are created on demand, one per (kind, size)
  const TILE_COL = { mgr: '#ffe9a8', labdoor: '#c4e0ff', trader: '#e9d5ff', prestige: '#ffe27a', cash: '#a8eeb0', dockcash: '#a8eeb0', drop: '#ffd98a', booth: '#b9d8ff' };
  function getTile(key, w, h, kind) {
    let t = tilePool[key];
    if (!t) t = tilePool[key] = makeTile(w, h, TILE_COL[kind] || '#f6f1e6');
    t.frame = tileFrame;
    return t;
  }
  function buildExtras() {
    const W1 = toon({ color: 0xffffff });
    decorX = new THREE.Group(); scene.add(decorX);
    // vehicles (player) and the hauling truck
    vehicles = [makeVehicleModel(1), makeVehicleModel(2), makeVehicleModel(3)];
    haulTruck = makeVehicleModel(3);
    makeProdMachines();
    makePets();
    makeDecos();
    crate3 = new THREE.Group();
    mesh(geo.box, '#a8662c', 2.2, 0.15, 1.6, 0, 0.1, 0, true, crate3);
    for (const [x, z, w, d2] of [[1.05, 0, 0.1, 1.6], [-1.05, 0, 0.1, 1.6], [0, 0.75, 2.2, 0.1], [0, -0.75, 2.2, 0.1]]) mesh(geo.box, '#c9853a', w, 0.7, d2, x, 0.45, z, true, crate3);
    crate3.userData.logs = [];
    for (let i = 0; i < 8; i++) { const l = mesh(geo.log, '#b87a3d', 1, 1, 1, -0.7 + (i % 4) * 0.45, 0.5 + Math.floor(i / 4) * 0.22, 0, true, crate3); l.rotation.x = Math.PI / 2; l.visible = false; crate3.userData.logs.push(l); }
    blob(crate3, 3.2, 2.4, 0, 0, 0.45);
    crate3.position.set(640 * S, 0, 790 * S); crate3.visible = false; scene.add(crate3);
    boat3 = makeBoat();
    gold3 = makeGoldTree();
    dock3 = makeBillStack(1590, 660);
    cash3 = makeBillStack(1040, 700);
    // river with moving water, a wooden pier, barrels and crates
    const wc = cvs(64, 256), wx = wc.getContext('2d');
    wx.fillStyle = '#35a9ee'; wx.fillRect(0, 0, 64, 256);
    wx.strokeStyle = 'rgba(255,255,255,0.45)'; wx.lineWidth = 4; wx.lineCap = 'round';
    for (let i = 0; i < 12; i++) { const y = (i * 23) % 256, x0 = (i * 37) % 50; wx.beginPath(); wx.moveTo(x0, y); wx.quadraticCurveTo(x0 + 8, y + 6, x0 + 18, y); wx.stroke(); }
    riverTex = new THREE.CanvasTexture(wc); riverTex.wrapS = riverTex.wrapT = THREE.RepeatWrapping; riverTex.repeat.set(2, 18); riverTex.colorSpace = THREE.SRGBColorSpace;
    const river = new THREE.Mesh(new THREE.PlaneGeometry(150 * S, WH * S).rotateX(-Math.PI / 2), toon({ color: 0xffffff, map: riverTex }));
    river.position.set(1825 * S, 0.03, WH * S / 2); river.receiveShadow = true; scene.add(river); riverMesh = river;
    const pier = new THREE.Group(); pier.position.set(1730 * S, 0, 690 * S); decorX.add(pier);
    for (let i = 0; i < 7; i++) mesh(geo.box, i % 2 ? '#c68642' : '#d9a566', 0.55, 0.12, 1.6, i * 0.58, 0.45, 0, true, pier);
    for (let i = 0; i < 4; i++) for (const z of [-0.75, 0.75]) mesh(geo.cyl, '#7a4a22', 0.1, 1.0, 0.1, i * 1.2, 0.2, z, true, pier);
    const dockProps = new THREE.Group(); dockProps.position.set(1660 * S, 0, 760 * S); decorX.add(dockProps);
    for (const [x, z] of [[0, 0], [0.9, 0.2], [0.4, -0.8]]) mesh(geo.cyl, '#8b5a2b', 0.35, 0.8, 0.35, x, 0.4, z, true, dockProps);
    mesh(geo.box, '#c68642', 0.9, 0.7, 0.9, -1.0, 0.35, 0.1, true, dockProps);
    // desert: cacti and dunes; snow: mounds and rocks (instanced)
    const rg = U.rng(77), mkInst = (g, n, mat) => { const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false; decorX.add(m); return m; };
    const cac = [], dunes = [], mounds = [], srocks = [];
    for (let i = 0; i < 16; i++) cac.push([1330 + rg() * 400, 970 + rg() * 310, 0.8 + rg() * 0.6]);
    for (let i = 0; i < 8; i++) dunes.push([1340 + rg() * 380, 960 + rg() * 320, 1.5 + rg() * 2]);
    for (let i = 0; i < 10; i++) mounds.push([1330 + rg() * 400, 150 + rg() * 290, 0.8 + rg() * 1.0]);
    for (let i = 0; i < 8; i++) srocks.push([1330 + rg() * 400, 150 + rg() * 290, 0.3 + rg() * 0.4]);
    const cb = mkInst(geo.cyl, cac.length, W1), ca = mkInst(geo.cyl, cac.length * 2, W1), dn = mkInst(geo.ico0, dunes.length, W1), mo = mkInst(geo.ico0, mounds.length, W1), sr = mkInst(geo.ico0, srocks.length, W1);
    cac.forEach((c, i) => {
      setInst(cb, i, c[0] * S, c[2] * 0.8, c[1] * S, 0.22 * c[2], 1.6 * c[2], 0.22 * c[2], 0, '#3fae5a');
      setInst(ca, i * 2, c[0] * S + 0.3 * c[2], c[2] * 1.0, c[1] * S, 0.1 * c[2], 0.5 * c[2], 0.1 * c[2], 0, '#3fae5a');
      setInst(ca, i * 2 + 1, c[0] * S - 0.3 * c[2], c[2] * 1.2, c[1] * S, 0.1 * c[2], 0.45 * c[2], 0.1 * c[2], 0, '#3fae5a');
    });
    dunes.forEach((d2, i) => setInst(dn, i, d2[0] * S, 0.1, d2[1] * S, d2[2], 0.5, d2[2] * 0.8, i, '#e6bf78'));
    mounds.forEach((m2, i) => setInst(mo, i, m2[0] * S, 0.1, m2[1] * S, m2[2], 0.45 * m2[2], m2[2] * 0.9, i, '#ffffff'));
    srocks.forEach((r2, i) => setInst(sr, i, r2[0] * S, r2[2] * 0.4, r2[1] * S, r2[2] * 1.3, r2[2] * 0.8, r2[2], i, '#a9b4c6'));
    for (const m2 of [cb, ca, dn, mo, sr]) { m2.instanceMatrix.needsUpdate = true; m2.instanceColor.needsUpdate = true; }
    // fog over every locked area (forests 1-3, river dock 4, snowy mountain 5, desert canyon 6)
    const R = [null, { x: 230, y: 130, w: 420, h: 330 }, { x: 20, y: 460, w: 210, h: 480 }, { x: 230, y: 940, w: 420, h: 360 }, { x: 1300, y: 460, w: 450, h: 480 }, { x: 1300, y: 130, w: 450, h: 330 }, { x: 1300, y: 940, w: 450, h: 360 }];
    const puffMat = toon({ color: 0xffffff, emissive: 0x9aa0c8, transparent: true, opacity: 0.97 });
    for (let i = 1; i < 7; i++) {
      const r2 = R[i], g = new THREE.Group(), rg2 = U.rng(40 + i);
      const w = r2.w * S, h = r2.h * S;
      const tint = new THREE.Mesh(new THREE.PlaneGeometry(w + 1.2, h + 1.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softTex(w, h, '70,80,120'), transparent: true, depthWrite: false, opacity: 1 }));
      tint.position.y = 0.06; tint.renderOrder = 2; g.add(tint);
      const data = [], cell = 0.82, tints = ['#ffffff', '#f6f3ff', '#e9e3ff', '#fbf9ff', '#dfeaff'];
      const ph0 = rg2() * 6, wav = (a, b) => 0.5 * Math.sin(a * 1.3 + ph0) + 0.3 * Math.sin(b * 2.7 + ph0 * 2) + (rg2() - 0.5) * 0.35;
      for (let gx = cell / 2; gx < w + 0.8; gx += cell) for (let gz = cell / 2; gz < h + 0.8; gz += cell) {
        const px = gx - w / 2 + (rg2() - 0.5) * cell * 1.3, pz = gz - h / 2 + (rg2() - 0.5) * cell * 1.3;
        const inx = w / 2 - Math.abs(px) - 0.15 + wav(pz, px), inz = h / 2 - Math.abs(pz) - 0.15 + wav(px, pz);
        if (inx < 0 || inz < 0) continue;
        const edge = Math.min(1, Math.min(w / 2 - Math.abs(px), h / 2 - Math.abs(pz)) / 0.8);
        data.push({ x: px, z: pz, y: 0.35 + rg2() * 1.0 * (0.5 + 0.5 * edge), s: (0.4 + rg2() * 0.75) * (0.6 + 0.4 * edge), ph: rg2() * 6, sp: 0.5 + rg2() * 0.8, sx: 1 + rg2() * 0.4 });
      }
      const puffs = new THREE.InstancedMesh(geo.ico0, puffMat, data.length);
      puffs.frustumCulled = false; puffs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      data.forEach((q, j) => puffs.setColorAt(j, tmpC.set(tints[j % 5])));
      g.add(puffs);
      g.position.set((r2.x + r2.w / 2) * S, 0, (r2.y + r2.h / 2) * S);
      scene.add(g); fogs[i] = { g, puffs, data, tint, n: data.length };
    }
  }

  // ---------- public: projection, particles ----------
  API.project = function (x, z, h) { // game px -> logical 540x960 screen
    tmpV.set(x * S, (h || 0) / 40, z * S).project(camera); // heights keep the old px scale (buildings did not grow)
    return { x: ((tmpV.x + 1) / 2 * winW - Game.offX) / Game.scale, y: ((1 - tmpV.y) / 2 * winH - Game.offY) / Game.scale };
  };
  let partIdx = 0;
  API.chips = function (x, z, h, n, kind) {
    const cols = kind === 'leaf' ? ['#43c66d', '#6fe08f', '#2fa85a'] : kind === 'dust' ? ['#f6efd0', '#ffffff', '#e9dcb0'] : ['#d9a566', '#f0c58a', '#b87a3d'];
    for (let i = 0; i < n; i++) spawn(x * S, h * S, z * S, cols[i % cols.length], kind === 'dust' ? 0.12 + Math.random() * 0.08 : 0.07 + Math.random() * 0.08, kind === 'dust' ? 1.4 : 3.2, kind === 'leaf' ? 0.9 : kind === 'dust' ? 0.55 : 0.7);
  };
  API.burst = function (x, z, h, n, color, speed, size) {
    const cols = color ? [color] : ['#ffd23f', '#ff5d73', '#4ade80', '#5aa9ff', '#ffffff'];
    for (let i = 0; i < n; i++) spawn(x * S, h * S, z * S, cols[i % cols.length], (size || 0.14) * (0.6 + Math.random() * 0.8), speed || 5, 1.1);
  };
  API.flake = function (x, z, h, color) {
    const idx = partIdx; partIdx = (partIdx + 1) % PART_N; const p = partData[idx];
    p.x = x * S; p.y = h * S; p.z = z * S; p.vx = (Math.random() - 0.5) * 0.6; p.vz = (Math.random() - 0.5) * 0.6; p.vy = -1.2 - Math.random(); p.s = 0.07 + Math.random() * 0.05; p.life = 4; p.t = 0; p.rx = 0; p.rv = 2; p.g = 0.3;
    parts.setColorAt(idx, tmpC.set(color || '#ffffff')); parts.instanceColor.needsUpdate = true;
  };
  function spawn(x, y, z, color, size, speed, life) {
    const idx = partIdx; partIdx = (partIdx + 1) % PART_N;
    const p = partData[idx];
    const a = Math.random() * Math.PI * 2, up = 0.5 + Math.random() * 0.9;
    p.x = x; p.y = y; p.z = z; p.vx = Math.cos(a) * speed * (0.3 + Math.random() * 0.7); p.vz = Math.sin(a) * speed * (0.3 + Math.random() * 0.7); p.vy = speed * up;
    p.s = size; p.life = life * (0.6 + Math.random() * 0.6); p.t = 0; p.rx = Math.random() * 6; p.rv = (Math.random() - 0.5) * 12; p.g = 16;
    parts.setColorAt(idx, tmpC.set(color));
    parts.instanceColor.needsUpdate = true;
  }
  function updateParts(dt) {
    for (let i = 0; i < PART_N; i++) {
      const p = partData[i];
      if (p.life <= 0) continue;
      p.t += dt;
      if (p.t >= p.life) { p.life = 0; tmpM.makeScale(0, 0, 0); parts.setMatrixAt(i, tmpM); continue; }
      p.vy -= (p.g === undefined ? 16 : p.g) * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.05 && p.g !== 0.3) { p.y = 0.05; p.vy *= -0.3; p.vx *= 0.7; p.vz *= 0.7; }
      p.rx += p.rv * dt;
      const k = 1 - p.t / p.life, s = p.s * (0.4 + 0.6 * k);
      dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(p.rx, p.rx * 0.7, 0); dummy.scale.set(s, s * 0.7, s); dummy.updateMatrix();
      parts.setMatrixAt(i, dummy.matrix);
    }
    parts.instanceMatrix.needsUpdate = true;
  }

  // ---------- show / resize ----------
  API.show = function (on) {
    if (on && !tried) init();
    API.active = !!(on && API.ok);
    if (canvas) canvas.style.display = API.active ? 'block' : 'none';
    if (API.active) { lastKey = ''; cam.ready = false; }
  };
  function resize() {
    const key = [window.innerWidth, window.innerHeight, Game.offX, Game.offY, Game.scale, Game.dpr].join();
    if (key === lastKey) return;
    lastKey = key;
    winW = Math.max(1, window.innerWidth); winH = Math.max(1, window.innerHeight);
    canvas.style.left = '0px'; canvas.style.top = '0px';
    renderer.setPixelRatio(quality > 0 ? Math.min(2, Game.dpr || 1) : 1);
    renderer.setSize(winW, winH, true);
  }
  // frame-time guard: if frames stay slow for 3 s, drop shadows and decorations
  function guard(dt) {
    if (API.noGuard || quality === 0) return;
    slowT = dt > 0.022 ? slowT + dt : Math.max(0, slowT - dt * 2);
    if (slowT > 3) {
      quality = 0; sun.castShadow = false; if (festLights) festLights.visible = false; decor.visible = false; if (decorX) decorX.visible = false; lastKey = '';
      if (typeof console !== 'undefined') console.info('Timber3D: quality step-down (no shadows, no decorations)');
    }
  }

  // ---------- per frame ----------
  API.render = function (T) {
    if (!API.active) return;
    resize();
    const now = performance.now() / 1000;
    const dt = Math.min(0.05, lastT ? now - lastT : 0.016);
    lastT = now; clock += dt; tileFrame++;
    guard(dt);
    const s = T.s, d = T.d, p = T.player, E = TimberEcon;
    // camera: follows the player; intro sweep and celebration zoom blend on top
    // never aim far past the island edge (the forest ring fills what is beyond)
    let tx = Math.max(6, Math.min(WW * S - 6, p.x * S)), tz = Math.max(4, Math.min(WH * S - 2, p.y * S)), dist = 58, pitchDeg = 55, yaw = 0, follow = 6;
    // slight look-ahead in the walking direction (the velocity itself is already smoothed)
    tx = Math.max(6, Math.min(WW * S - 6, tx + (p.mvx || 0) * S * 0.3)); tz = Math.max(4, Math.min(WH * S - 2, tz + (p.mvy || 0) * S * 0.3));
    const fx = T.camFx;
    if (fx) {
      const k = Math.min(1, fx.t / fx.dur);
      if (fx.kind === 'intro') {
        const b = 1 - easeInOut(k);
        tx = lerp(tx, WW * S * 0.4, b * 0.8); tz = lerp(tz, WH * S * 0.42, b * 0.8);
        dist = 58 + b * 46; pitchDeg = 55 + b * 5; yaw = b * 0.9; follow = 14;
      } else {
        const b = k < 0.28 ? easeInOut(k / 0.28) : k > 0.72 ? easeInOut((1 - k) / 0.28) : 1;
        tx = lerp(tx, fx.x * S, b); tz = lerp(tz, fx.y * S, b); dist = lerp(58, fx.dist, b); pitchDeg = 55 - b * 6; yaw = b * 0.25 * Math.sin(k * Math.PI); follow = 9;
      }
    }
    if (!cam.ready) { cam.x = tx; cam.z = tz; cam.ready = true; }
    cam.x += (tx - cam.x) * Math.min(1, dt * follow); cam.z += (tz - cam.z) * Math.min(1, dt * follow);
    const pitch = pitchDeg * Math.PI / 180;
    let sx = 0, sy = 0;
    if (Game.shakeT > 0) { sx = (Math.random() - 0.5) * Game.shakeMag * 0.05; sy = (Math.random() - 0.5) * Game.shakeMag * 0.05; }
    camera.position.set(cam.x + sx + Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + sy, cam.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    camera.lookAt(cam.x + sx, 0, cam.z);
    camera.aspect = W / H;
    // player at ~47% of the real window height on tall screens (the classic 100px offset elsewhere)
    const tall = Game.ext && (Game.ext.t > 1 || Game.ext.b > 1);
    const dy = tall ? Math.max(0, Math.min(200, H / 2 - (0.47 * winH - Game.offY) / Game.scale)) : 100;
    camera.setViewOffset(W * Game.scale, H * Game.scale, -Game.offX, -Game.offY + dy * Game.scale, winW, winH);
    camera.updateMatrixWorld();
    envUpdate(T, dt);
    sun.target.position.set(cam.x, 0, cam.z);
    sun.target.updateMatrixWorld();

    // trees: wood colours, sway, chop shake, tip-over fall with a bounce, stump, regrow
    for (let i = 0; i < T.trees.length; i++) {
      const tr = T.trees[i], px = tr.x * S, pz = tr.y * S, A = setFor(i), ts = treeSc[i] || 1;
      for (const B of [pines, rounds, palms]) if (B !== A) setTreeInstance(B, i, px, pz, 0, 0.0001, false, false);
      if (!T.isOpen(s, tr.zone)) { setTreeInstance(A, i, px, pz, 0, 0.0001, false, false); continue; }
      let tilt = Math.sin(clock * 1.4 + i * 1.7) * 0.018, sc = ts, tree = true, stump = false;
      if (tr.shake > 0) tilt += Math.sin(tr.shake * 70) * 0.08 * (tr.shake / 0.18);
      if (tr.state === 'fall') {
        tilt = -tr.dir * easeOutBounce(Math.min(1, tr.t / 0.5)) * (Math.PI / 2);
        if (tr.t > 0.34) sc = Math.max(0.0001, ts * (1 - (tr.t - 0.34) / 0.16));
        stump = true;
      } else if (tr.state === 'stump') { tree = false; stump = true; }
      else if (tr.state === 'grow') { const q = Math.min(1, tr.t / 1.4), e = easeOutBack(q); sc = Math.max(0.05, ts * (0.2 + 0.8 * e)); tilt = 0; stump = true; }
      setTreeInstance(A, i, px, pz, tilt, sc, tree, stump);
    }
    for (const set of [pines, rounds, palms]) for (const m of set.meshes) m.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < T.trees.length; i++) {
      const tr = T.trees[i], on = T.isOpen(s, tr.zone) && tr.state !== 'stump';
      const k = !on ? 0.0001 : tr.state === 'grow' ? 0.3 + 0.7 * Math.min(1, tr.t / 1.4) : tr.state === 'fall' ? Math.max(0.0001, 1 - Math.max(0, tr.t - 0.34) / 0.16) : 1;
      dummy.position.set(tr.x * S, 0.04, tr.y * S); dummy.rotation.set(0, 0, 0); dummy.scale.set(2.6 * k * (treeSc[i] || 1), 1, 2.6 * k * (treeSc[i] || 1)); dummy.updateMatrix();
      treeBlobs.setMatrixAt(i, dummy.matrix);
    }
    treeBlobs.instanceMatrix.needsUpdate = true;
    // the golden tree
    const gt = T.gold;
    gold3.g.visible = !!gt;
    if (gt) {
      let sc = 1, tilt = Math.sin(clock * 1.4) * 0.02;
      if (gt.state === 'grow') sc = Math.max(0.05, 0.2 + 0.8 * easeOutBack(Math.min(1, gt.t / 1.4)));
      if (gt.state === 'fall') { tilt = -easeOutBounce(Math.min(1, gt.t / 0.5)) * (Math.PI / 2); if (gt.t > 0.34) sc = Math.max(0.0001, 1 - (gt.t - 0.34) / 0.16); }
      if (gt.state === 'stump') sc = 0.0001;
      if (gt.shake > 0) tilt += Math.sin(gt.shake * 70) * 0.08 * (gt.shake / 0.18);
      gold3.g.position.set(gt.x * S, 0, gt.y * S); gold3.g.rotation.z = tilt; gold3.g.scale.setScalar(Math.max(0.0001, sc * 0.9));
      gold3.star.rotation.y = clock * 2; gold3.star.position.y = 4.2 + Math.sin(clock * 3) * 0.15;
      const pk = 0.5 + 0.5 * Math.sin(clock * 4); gold3.ring.scale.setScalar(1 + pk * 0.25); gold3.ring.material.opacity = 0.35 + pk * 0.4;
    }

    // outfit changes rebuild the lumberjack (rare); boost makes him glow
    const of = T.m.outfit, ok2 = of.hat + '|' + of.shirt + '|' + of.axe;
    if (ok2 !== outfitKey) makePlayer(of);
    const boosted = T.boostOn();
    aura.visible = boosted;
    if (boosted) { aura.rotation.y += dt * 3; aura.scale.setScalar(1 + Math.sin(clock * 8) * 0.1); aura.children[2].material.opacity = 0.16 + Math.sin(clock * 6) * 0.08; }
    posePet(T, dt);
    decoObjs.forEach((g, i) => {
      g.visible = i < s.decos;
      if (g.visible) { const pk = i === s.decos - 1 && T.popT.decos > 0 ? T.popT.decos : 0, a = pk > 0 ? Math.sin((1 - pk) * Math.PI * 3.2) * pk * 0.3 : 0; g.scale.set(1 + a, 1 - a, 1 + a); }
    });
    // characters
    const moving = Math.abs(p.vx) > 5 || T.inputMag() > 0.05;
    poseChar(chars.player, p.x, p.y, p.face, p.walk, moving, p.swing > 0 ? p.swing : -1, p.carry, 1.5, true, { dir: [p.mvx || 0, p.mvy || 0], faceCam: true, dt, squash: T.landSq || 0, woods: p.woods, noStack: s.vehicle > 0 });
    // the player's vehicle trails behind and carries the logs
    for (let lv = 1; lv <= 3; lv++) {
      const v = vehicles[lv - 1], on = s.vehicle === lv, back = lv === 3 ? 100 : lv === 2 ? 78 : 60;
      poseVehicle(v, p.x - p.face * back, p.y + 6, p.face, p.walk * 0.5, p.woods, Math.min(14, p.carry), on);
    }
    for (let i = 0; i < chars.workers.length; i++) {
      const w = T.workers[i];
      if (!w || T.preview) { chars.workers[i].g.visible = false; continue; }
      const q = Math.min(1, w.pop), pop = 0.4 + 0.6 * easeOutBack(q);
      poseChar(chars.workers[i], w.x, w.y, w.face, w.walk, w.st === 'go' || w.st === 'back' || w.st === 'idle', w.st === 'chop' ? w.swing : -1, w.woods.length, 1.3 * pop, true, { dt, squash: q < 1 ? Math.sin(q * Math.PI * 3) * (1 - q) * 0.3 : 0, woods: w.woods });
    }
    for (let i = 0; i < chars.custs.length; i++) {
      const c = T.custs[i];
      if (!c || T.preview) { chars.custs[i].g.visible = false; continue; }
      const hop = c.happy > 0 ? Math.abs(Math.sin(clock * 14)) * 0.25 : 0;
      poseChar(chars.custs[i], c.x, c.y, c.face, c.walk, c.st === 'in' || c.st === 'leave', -1, 0, 1.2, true, { hop, dt, bag: c.st === 'leave' && c.paid && !c.angry, vip: c.vip });
    }
    poseChar(chars.cashier, 1096, 660, -1, 0, false, -1, 0, 1.3, !!s.cashier, { hop: Math.abs(Math.sin(clock * 3)) * 0.05, dt });
    // hauling truck + crate
    const ht = T.truck;
    crate3.visible = !!s.hauler;
    if (s.hauler) { const n = Math.min(8, Math.ceil(d.crate / 4)); crate3.userData.logs.forEach((l, i) => { l.visible = i < n; }); }
    if (ht && s.hauler) {
      poseVehicle(haulTruck, ht.x, ht.y, ht.face, clock * 6, null, Math.min(14, Math.ceil(ht.n / 5)), true);
      haulTruck.g.scale.setScalar(0.4 + 0.6 * easeOutBack(Math.min(1, ht.pop)));
    } else haulTruck.g.visible = false;

    // shop tier + squash-and-stretch pop-in
    for (let i = 0; i < shopGroups.length; i++) {
      const g = shopGroups[i];
      g.visible = i === s.tier;
      if (i === s.tier) {
        if (T.shopPop > 0) {
          const q = 1 - T.shopPop / 1.3, e = easeOutBack(Math.min(1, q * 1.5));
          const wob = 1 + Math.sin(q * 22) * 0.06 * (1 - q);
          g.scale.set(Math.max(0.05, 0.25 + 0.75 * e) * (2 - wob), Math.max(0.05, 0.1 + 0.9 * e) * wob, Math.max(0.05, 0.25 + 0.75 * e) * (2 - wob));
        } else g.scale.set(1, 1, 1);
      }
    }
    const fac = shopGroups[3];
    if (fac.visible && fac.userData.gear) fac.userData.gear.rotation.z = clock * 1.5;
    smoke.forEach((m, i) => {
      m.visible = s.tier === 3;
      if (!m.visible) return;
      const k = ((clock * 0.35) + i / smoke.length) % 1;
      m.position.set(960 * S + 2.4 + Math.sin(k * 6 + i) * 0.3 + k * 0.8, 6.3 + k * 3.2, 566 * S - 2.8);
      m.scale.setScalar(0.35 + k * 0.9); m.material.opacity = (1 - k) * 0.75;
    });
    // goods on the counter: a mix of the products in stock, valuable ones first
    const order = E.PRODUCTS.map((pr, i) => i).sort((a, b) => E.PRODUCTS[b].price - E.PRODUCTS[a].price), slots = [];
    for (const pi of order) { const n = Math.min(d.shelf[E.PRODUCTS[pi].id] || 0, 2); for (let q = 0; q < n && slots.length < 5; q++) slots.push(pi); }
    for (let i = 0; i < goods.length; i++) {
      const g = goods[i], pi = slots[i];
      g.visible = pi !== undefined;
      if (g.visible) { g.userData.kinds.forEach((k, j) => { k.visible = j === pi; }); g.scale.setScalar(pi >= 4 ? 1.5 : 2.0); g.position.set(960 * S - 1.7 + i * 0.85, 1.05, 566 * S + 0.9); }
    }
    // sawmills (shared input) and the product machines
    for (let i = 0; i < machines.length; i++) {
      const g = machines[i], m = T.machs.find(q => q.k === 'saw' && q.i === i);
      g.visible = !!m;
      if (!m) continue;
      const mp = [[800, 470], [800, 520], [800, 570]][i];
      g.position.set(mp[0] * S, 0, mp[1] * S);
      g.rotation.y = Math.PI / 2;
      if (m.busy) g.userData.pivot.rotation.z += dt * 24;
      g.userData.prog.visible = !!m.busy;
      if (m.busy) { const k = Math.min(1, m.t / m.per); g.userData.prog.scale.x = Math.max(0.01, 1.6 * k); g.userData.prog.position.x = -0.8 + 0.8 * k; }
      if (T.popT.mach > 0 && i === s.mach - 1) { const a = Math.sin((1 - T.popT.mach) * Math.PI * 3) * T.popT.mach * 0.3; g.scale.set(1 + a, 1 - a, 1 + a); } else g.scale.set(1, 1, 1);
    }
    for (const k of ['bench', 'joinery', 'boatyard', 'builder']) {
      const g = prodMach[k], m = T.machs.find(q => q.k === k), mp = TimberScene.MACH_POS ? TimberScene.MACH_POS[k] : null;
      g.visible = !!s[k];
      if (!g.visible) continue;
      const pos = { bench: [1130, 335], joinery: [1245, 335], boatyard: [1130, 425], builder: [1245, 425] }[k];
      g.position.set(pos[0] * S, 0, pos[1] * S);
      const busy = m && m.busy, sp = g.userData.spin;
      if (g.userData.mode === 'swing') sp.rotation.x = busy ? Math.sin(clock * 14) * 0.25 : 0;
      else if (g.userData.mode === 'sway') sp.rotation.y = Math.sin(clock * (busy ? 2.2 : 0.6)) * 0.6;
      else sp.rotation.z = (sp.rotation.z || 0) + dt * (busy ? 9 : 1.2);
      if (g.userData.mode === 'rot' && k === 'builder') { sp.rotation.z = 0; sp.rotation.y += dt * (busy ? 1.6 : 0.3); }
      const pk = T.popT[k] > 0 ? T.popT[k] : 0, a = pk > 0 ? Math.sin((1 - pk) * Math.PI * 3.2) * pk * 0.3 : 0;
      g.scale.set(1 + a, 1 - a, 1 + a);
    }

    // tiles (squash and stretch on purchase); created on demand
    const list = T.tiles();
    for (const tl of list) {
      const key = tl.k + (tl.k === 'plots' ? s.plots : tl.k === 'areas' ? s.areas : '') + '_' + tl.w + 'x' + tl.h;
      const t = getTile(key, tl.w, tl.h, tl.k);
      const paid = d.paid[tl.k] || 0, rem = tl.cost - paid;
      setTile(t, tl.x, tl.y, true, tl.special ? 0 : Math.min(1, paid / tl.cost), tl.special || d.cash >= rem * 0.999, T.popT[tl.k] > 0 ? T.popT[tl.k] : 0);
    }
    setTile(getTile('drop', 100, 100, 'drop'), 860, 700, true, 0, false, 0);
    setTile(getTile('cash', 100, 100, 'cash'), 1040, 700, true, 0, d.pile >= 1, 0);
    setTile(getTile('booth', 120, 70, 'booth'), 700, 625, true, 0, false, 0);
    if (s.areas >= 1) setTile(getTile('dockcash', 100, 100, 'dockcash'), 1590, 660, true, 0, d.dockPile >= 1, 0);
    for (const k in tilePool) if (tilePool[k].frame !== tileFrame) tilePool[k].g.visible = false;
    updateBills(cash3, d.pile, dt);
    dock3.group.visible = s.areas >= 1;
    updateBills(dock3, d.dockPile, dt);
    drop3.visible = true;
    // river, boat, water shimmer and butterflies
    riverTex.offset.y -= dt * 0.25;
    const bt = T.boat;
    boat3.g.visible = !!bt;
    if (bt) {
      boat3.g.position.set(bt.x * S, 0.15 + Math.sin(clock * 2 + 1) * 0.06, bt.y * S);
      boat3.g.rotation.z = Math.sin(clock * 1.6) * 0.04; boat3.g.rotation.y = Math.PI;
      boat3.sail.rotation.x = Math.sin(clock * 3) * 0.08;
      boat3.g.scale.setScalar(1);
    }
    water.material.color.setHSL(0.57, 0.9, 0.5 + Math.sin(clock * 1.5) * 0.04);
    if (ISL_PAL[s.island]) water.material.color.set(ISL_PAL[s.island].water);
    const rk = (clock * 0.5) % 1; waterRing.scale.setScalar(1 + rk * 2.8); waterRing.material.opacity = (1 - rk) * 0.5;
    for (let i = 0; i < butterflies.length; i++) {
      const b = butterflies[i], u = b.userData, a = clock * 0.5 + u.ph;
      b.position.set(u.ax + Math.cos(a) * 3.2 + Math.sin(a * 2.3) * 0.8, 1.3 + Math.sin(a * 1.7) * 0.4, u.az + Math.sin(a * 1.1) * 2.4);
      b.rotation.y = -a + Math.PI / 2;
      const f = Math.sin(clock * 22 + i) * 0.9; u.w1.rotation.x = f; u.w2.rotation.x = -f;
    }
    // light snow, only on the snowy mountain
    if (quality > 0 && ((s.areas >= 2 && p.x > 1250 && p.x < 1800 && p.y > 80 && p.y < 520) || T.festival)) {
      flakeT -= dt;
      while (flakeT <= 0) { flakeT += 0.025; API.flake(p.x + (Math.random() - 0.5) * 520, p.y + (Math.random() - 0.5) * 360, 220 + Math.random() * 120); }
    }
    // fog puffs: small, low, bobbing; shrink and drift apart with a poof when an area opens
    for (let i = 1; i < 7; i++) {
      const f = fogs[i], a = T.isOpen(s, i) ? T.fog[i] : 1;
      f.g.visible = a > 0.01;
      if (!f.g.visible) continue;
      f.tint.material.opacity = a;
      for (let j = 0; j < f.n; j++) {
        const q = f.data[j], open = 1 - a;
        const bob = Math.sin(clock * q.sp + q.ph) * 0.14;
        dummy.position.set(q.x * (1 + open * 0.9), q.y + bob + open * 2.5, q.z * (1 + open * 0.9));
        dummy.rotation.set(0, q.ph + clock * 0.05, 0);
        const sc = q.s * Math.max(0.0001, a);
        dummy.scale.set(sc * q.sx, sc * 0.75, sc);
        dummy.updateMatrix();
        f.puffs.setMatrixAt(j, dummy.matrix);
      }
      f.puffs.instanceMatrix.needsUpdate = true;
    }
    // flying logs (wood coloured), coins and bills
    let li = 0, ci = 0, bi = 0;
    const bp = T.backPos();
    for (const f of T.flying) {
      if (f.t < 0) continue;
      const k = Math.min(1, f.t / f.dur);
      const tx2 = f.toPlayer ? bp.x : f.tx, tz2 = f.toPlayer ? p.y : f.ty, h1 = f.toPlayer ? bp.h : (f.h1 || 0);
      const x = f.x0 + (tx2 - f.x0) * k, z = f.y0 + (tz2 - f.y0) * k;
      const h = (f.h0 || 0) + (h1 - (f.h0 || 0)) * k + Math.sin(Math.PI * k) * 40;
      if (f.coin) { if (ci < POOL_COIN) { const m = coinPool[ci++]; m.visible = true; m.position.set(x * S, h * S, z * S); m.rotation.set(clock * 8, 0, clock * 5); } }
      else if (f.bill) { if (bi < POOL_BILL) { const m = billPool[bi++]; m.visible = true; m.position.set(x * S, h * S, z * S); m.rotation.set(clock * 9 + f.spin, clock * 6, 0); } }
      else if (li < POOL_LOG) { const m = logPool[li++]; const wm = woodMat(f.wood || 'oak'); if (m.material !== wm) m.material = wm; m.visible = true; m.position.set(x * S, h * S, z * S); m.rotation.set(f.spin + k * 9, f.spin, 0.3); }
    }
    for (; li < POOL_LOG; li++) logPool[li].visible = false;
    for (; ci < POOL_COIN; ci++) coinPool[ci].visible = false;
    for (; bi < POOL_BILL; bi++) billPool[bi].visible = false;
    renderR4(T, dt);
    updateParts(dt);
    renderer.render(scene, camera);
  };
  API.info = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, quality });
  const E3 = () => TimberEcon;
  return API;
})();
