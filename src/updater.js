// In-game updater (mirrors LAN Card Room's release updater).
// Pure part (also used by desktop/main.js and tests/updater.test.js): read the GitHub "latest release"
// JSON, pick this platform's asset, compare versions, check download URLs and the sha256 digest.
// Browser part: a small banner on the Home screen. Windows downloads/installs in the Electron main
// process (window.adventureDesktop, see desktop/preload.js), Android in Java (window.AdventureAndroid),
// the web/iPhone PWA just reloads when the service worker has a new version (see src/pwa.js).
// Without network nothing is shown and the game works exactly the same.
'use strict';
(function (root) {
  const REPO = 'samuelxhixho/ad-venture';
  const API_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';
  const DOWNLOAD_BASE = 'https://github.com/' + REPO + '/releases/download/';
  const ASSETS = { win: 'AD-VENTURE-windows-x64.zip', android: 'AD-VENTURE.apk' };
  const MAX_BYTES = { win: 400 * 1024 * 1024, android: 100 * 1024 * 1024 };
  // github.com answers release downloads with a redirect to one of these
  const HOSTS = ['github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com'];
  const CHECK_EVERY = 6 * 3600 * 1000;

  // "2.0.1" or "v2.0.1" -> [2, 0, 1]; anything else (pre-releases, 4 parts, junk) -> null
  function parseVersion(v) {
    if (typeof v !== 'string') return null;
    const m = /^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/i.exec(v.trim());
    return m ? [+m[1], +m[2], +m[3]] : null;
  }
  // -1 / 0 / 1 like a sort comparator; null if either side is not a valid version
  function compareVersions(a, b) {
    const x = parseVersion(a), y = parseVersion(b);
    if (!x || !y) return null;
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i] ? 1 : -1;
    return 0;
  }
  // "sha256:ABC..." -> "abc..." (64 hex chars) or null
  function parseDigest(d) {
    if (typeof d !== 'string' || !d.startsWith('sha256:')) return null;
    const h = d.slice(7).toLowerCase();
    return /^[0-9a-f]{64}$/.test(h) ? h : null;
  }
  function validTag(tag) { return typeof tag === 'string' && /^[A-Za-z0-9._-]{1,40}$/.test(tag) && !tag.includes('..'); }
  function expectedUrl(tag, name) { return DOWNLOAD_BASE + tag + '/' + name; }
  // https on a GitHub host only. The first URL must be exactly this repo's release download of the
  // expected asset; later redirect hops only need an allowed host.
  function isAllowedUrl(url, name) {
    let u;
    try { u = new URL(url); } catch (e) { return false; }
    if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
    if (!HOSTS.includes(u.hostname.toLowerCase())) return false;
    if (name === undefined) return true;
    const pre = DOWNLOAD_BASE;
    if (!url.startsWith(pre) || u.search || u.hash) return false;
    const rest = url.slice(pre.length).split('/');
    return rest.length === 2 && validTag(rest[0]) && rest[1] === name;
  }
  // the platform's asset from a release, or null
  function pickAsset(release, platform) {
    const name = ASSETS[platform];
    if (!name || !release || !Array.isArray(release.assets) || !validTag(release.tag_name)) return null;
    const a = release.assets.find(x => x && x.name === name);
    if (!a || a.state !== 'uploaded') return null;
    const url = expectedUrl(release.tag_name, name);
    const sha256 = parseDigest(a.digest);
    const size = Number(a.size);
    if (a.browser_download_url !== url || !isAllowedUrl(url, name) || !sha256) return null;
    if (!Number.isInteger(size) || size <= 0 || size > MAX_BYTES[platform]) return null;
    return { name, url, sha256, size };
  }
  // parsed /releases/latest JSON -> { version, tag, name, url, sha256, size } if it is newer than installed
  function readRelease(release, installed, platform) {
    if (!release || typeof release !== 'object' || release.draft !== false || release.prerelease !== false) return null;
    const tag = release.tag_name;
    if (!validTag(tag) || !parseVersion(tag) || compareVersions(tag, installed) !== 1) return null;
    const asset = pickAsset(release, platform);
    if (!asset) return null;
    return Object.assign({ version: parseVersion(tag).join('.'), tag }, asset);
  }
  function shouldCheck(now, lastAt, every = CHECK_EVERY) {
    return !(lastAt > 0) || now < lastAt || now - lastAt >= every;
  }

  const api = { REPO, API_URL, DOWNLOAD_BASE, ASSETS, MAX_BYTES, HOSTS, CHECK_EVERY,
    parseVersion, compareVersions, parseDigest, expectedUrl, isAllowedUrl, pickAsset, readRelease, shouldCheck };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }

  // ---------------- browser: state + Home-screen banner ----------------
  const KEY = 'adventure-update';
  const desk = root.adventureDesktop, droid = root.AdventureAndroid;
  const platform = desk ? 'win' : droid ? 'android' : 'web';
  const U = Object.assign(api, {
    platform, state: 'idle', pct: 0, msg: '', info: null, installed: null, btn: null,

    async init() {
      if (platform === 'web') return; // src/pwa.js calls webReady() when a new version is cached
      try { this.installed = desk ? await desk.getVersion() : String(droid.getVersion()); } catch (e) { return; }
      if (!parseVersion(this.installed)) return;
      const c = this.cache();
      // an update found by an earlier check (re-validated) shows even offline
      if (c.found) {
        this.info = readRelease({ draft: false, prerelease: false, tag_name: c.found.tag, assets: [c.found.asset] }, this.installed, platform);
        if (this.info) this.set('available');
      }
      if (shouldCheck(Date.now(), c.at)) this.check(true);
    },
    cache() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } },
    remember(info) {
      const found = info ? { tag: info.tag, asset: { name: info.name, state: 'uploaded', size: info.size,
        digest: 'sha256:' + info.sha256, browser_download_url: info.url } } : null;
      try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), found })); } catch (e) { /* private mode */ }
    },
    set(state, extra) { this.state = state; Object.assign(this, { msg: '' }, extra || {}); },

    async check(silent) {
      if (this.state === 'checking') return;
      const before = this.state;
      if (!silent) this.set('checking');
      try {
        let info;
        if (desk) {
          const r = await desk.check();
          if (!r || !r.ok) throw new Error('check');
          info = r.release || null;
        } else {
          const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
          const timer = setTimeout(() => ctl && ctl.abort(), 12000);
          try {
            const res = await fetch(API_URL, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store', signal: ctl && ctl.signal });
            if (res.status === 404) info = null;
            else if (!res.ok) throw new Error('http ' + res.status);
            else info = readRelease(await res.json(), this.installed, platform);
          } finally { clearTimeout(timer); }
        }
        this.remember(info);
        this.info = info;
        // don't disturb a download the player started while a silent check was still running
        if (['checking', 'idle', 'available', 'error'].includes(this.state)) this.set(info ? 'available' : 'idle');
      } catch (e) {
        // offline or GitHub unreachable: stay quiet on the silent launch check
        if (silent) { if (this.state === 'checking') this.set(before); }
        else this.set('error', { msg: 'Could not check for updates', retry: 'check' });
      }
    },

    async start() {
      if (!this.info) return this.check(false);
      this.set('downloading', { pct: 0 });
      if (desk) {
        try {
          const r = await desk.download();
          if (!r || !r.ok) return this.set('error', { msg: (r && r.error) || 'Download failed', retry: 'start' });
          this.set('installing');
          const i = await desk.install();
          if (!i || !i.ok) this.set('error', { msg: (i && i.error) || 'Could not install', retry: 'start' });
        } catch (e) { this.set('error', { msg: 'Download failed', retry: 'start' }); }
      } else {
        let ok = false;
        try { ok = droid.startUpdate(this.info.url, this.info.sha256); } catch (e) { ok = false; }
        if (!ok) this.set('error', { msg: 'Could not start the download', retry: 'start' });
      }
    },
    // progress from the main process / Java: { state, pct?, error? }
    onNative(p) {
      if (!p || typeof p !== 'object') return;
      if (p.state === 'downloading') this.set('downloading', { pct: Math.max(0, Math.min(100, p.pct | 0)) });
      else if (p.state === 'verifying') this.set('verifying');
      else if (p.state === 'installing') this.set('installing');
      else if (p.state === 'permission') this.set('permission');
      else if (p.state === 'error') this.set('error', { msg: String(p.error || 'Update failed').slice(0, 60), retry: 'start' });
    },
    webReady() { this.set('webready'); },

    label() {
      switch (this.state) {
        case 'available': return 'Update to v' + this.info.version;
        case 'checking': return 'Checking for updates…';
        case 'downloading': return 'Downloading update · ' + this.pct + '%';
        case 'verifying': return 'Verifying update…';
        case 'installing': return platform === 'win' ? 'Installing · the game will restart' : 'Opening installer…';
        case 'permission': return 'Allow installs, then tap Install update';
        case 'error': return this.msg + ' · Retry';
        case 'webready': return 'New version ready · Reload';
        default: return '';
      }
    },
    tappable() { return ['available', 'permission', 'error', 'webready'].includes(this.state); },
    // Home screen: a pill between the level bar and the SHOP/HOW? buttons
    draw(ctx, cx, y, t) {
      const text = this.label();
      if (!text) { this.btn = null; return; }
      ctx.font = '900 15px "Trebuchet MS", Arial, sans-serif';
      const w = Math.min(500, ctx.measureText(text).width + 44), h = 28, x = cx - w / 2;
      this.btn = { x, y: y - 4, w, h: h + 6 }; // stays clear of the level bar and the SHOP button
      const hot = this.tappable();
      const glow = hot ? 0.75 + 0.25 * Math.sin(t * 4) : 1;
      D.rr(ctx, x, y + 3, w, h, 14); ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
      D.rr(ctx, x, y, w, h, 14);
      ctx.fillStyle = this.state === 'error' ? '#be123c' : hot ? `rgba(245,158,11,${glow})` : '#334155'; ctx.fill();
      if (this.state === 'downloading') {
        ctx.save(); D.rr(ctx, x, y, w, h, 14); ctx.clip();
        ctx.fillStyle = 'rgba(34,197,94,0.75)'; ctx.fillRect(x, y, w * this.pct / 100, h);
        ctx.restore();
      }
      D.text(ctx, text, cx, y + h / 2 + 1, 15, '#fff', 'center', null);
    },
    // true if the tap was on the banner
    down(x, y) { this.pressed = !!this.btn && D.hit(this.btn, x, y); },
    tap(x, y) {
      const pressed = this.pressed;
      this.pressed = false;
      if (!pressed || !this.btn || !D.hit(this.btn, x, y)) return false;
      if (this.state === 'webready') { location.reload(); return true; }
      if (this.state === 'error' && this.retry === 'check') { this.check(false); return true; }
      if (this.tappable()) this.start();
      return true;
    },
  });
  if (desk && desk.onProgress) desk.onProgress(p => U.onNative(p));
  root.Updater = U;
  root.__advUpdate = p => U.onNative(p); // called by the Android activity
  root.addEventListener('load', () => setTimeout(() => U.init(), 1500));
})(typeof window !== 'undefined' ? window : globalThis);
