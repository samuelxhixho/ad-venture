// In-game updater (src/updater.js): version compare, GitHub release parsing, asset picking, URL allow-list.
const U = require('../src/updater.js');
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); };

const SHA_ZIP = '44f5a292fe4b0b3cd931194bf84261157f67e6320b0949016d24f3c4bae4b689';
const SHA_APK = '379ddf23a8ee85c27aaebb3936584e3685d43a10745a0d5d7b6b23f305a21802';
// shaped like GitHub's real /releases/latest reply for this repo (v2.0.0), bumped to a newer tag
const release = (tag = 'v2.1.0', over = {}) => Object.assign({
  url: 'https://api.github.com/repos/samuelxhixho/ad-venture/releases/1', tag_name: tag, name: 'AD-VENTURE ' + tag,
  draft: false, prerelease: false, published_at: '2026-12-20T10:00:00Z',
  assets: [
    { name: 'AD-VENTURE-windows-x64.zip', state: 'uploaded', size: 115634188, content_type: 'application/zip',
      digest: 'sha256:' + SHA_ZIP.toUpperCase(),
      browser_download_url: 'https://github.com/samuelxhixho/ad-venture/releases/download/' + tag + '/AD-VENTURE-windows-x64.zip' },
    { name: 'AD-VENTURE.apk', state: 'uploaded', size: 1606110, content_type: 'application/vnd.android.package-archive',
      digest: 'sha256:' + SHA_APK,
      browser_download_url: 'https://github.com/samuelxhixho/ad-venture/releases/download/' + tag + '/AD-VENTURE.apk' },
  ],
}, over);

// semver
{
  check('parse 2.0.1 and v2.0.1', JSON.stringify(U.parseVersion('2.0.1')) === '[2,0,1]' && JSON.stringify(U.parseVersion('v2.0.1')) === '[2,0,1]');
  check('reject junk versions', ['2.0', '2.0.1.4', 'v2.0.1-beta', '', 'x.y.z', null, '2..1', ' 1.2.3 x'].every(v => U.parseVersion(v) === null));
  check('newer patch / minor / major', U.compareVersions('2.0.2', '2.0.1') === 1 && U.compareVersions('2.1.0', '2.0.9') === 1 && U.compareVersions('3.0.0', '2.9.9') === 1);
  check('numeric, not string, compare (2.0.10 > 2.0.9, 10.0.0 > 9.0.0)', U.compareVersions('2.0.10', '2.0.9') === 1 && U.compareVersions('10.0.0', '9.0.0') === 1);
  check('older and equal', U.compareVersions('2.0.0', '2.0.1') === -1 && U.compareVersions('v2.0.1', '2.0.1') === 0);
  check('invalid side gives null', U.compareVersions('2.0', '2.0.1') === null);
}

// digest
{
  check('digest "sha256:..." parsed and lower-cased', U.parseDigest('sha256:' + SHA_ZIP.toUpperCase()) === SHA_ZIP);
  check('digest without prefix, other algo, short or non-hex rejected',
    [SHA_ZIP, 'sha512:' + SHA_ZIP, 'sha256:abc', 'sha256:' + 'g'.repeat(64), null, undefined].every(d => U.parseDigest(d) === null));
}

// URL allow-list
{
  const ok = 'https://github.com/samuelxhixho/ad-venture/releases/download/v2.1.0/AD-VENTURE.apk';
  check('release download URL of the expected asset allowed', U.isAllowedUrl(ok, 'AD-VENTURE.apk'));
  check('wrong asset name refused', !U.isAllowedUrl(ok, 'AD-VENTURE-windows-x64.zip'));
  check('other repo / other path refused', !U.isAllowedUrl('https://github.com/evil/ad-venture/releases/download/v2.1.0/AD-VENTURE.apk', 'AD-VENTURE.apk')
    && !U.isAllowedUrl('https://github.com/samuelxhixho/ad-venture/raw/main/AD-VENTURE.apk', 'AD-VENTURE.apk')
    && !U.isAllowedUrl('https://github.com/samuelxhixho/ad-venture/releases/download/../x/AD-VENTURE.apk', 'AD-VENTURE.apk')
    && !U.isAllowedUrl('https://github.com/samuelxhixho/ad-venture/releases/download/a/b/AD-VENTURE.apk', 'AD-VENTURE.apk'));
  check('http, userinfo, other port, lookalike host refused', !U.isAllowedUrl(ok.replace('https:', 'http:'), 'AD-VENTURE.apk')
    && !U.isAllowedUrl('https://x@github.com/samuelxhixho/ad-venture/releases/download/v2.1.0/AD-VENTURE.apk')
    && !U.isAllowedUrl('https://github.com:8443/samuelxhixho/ad-venture/releases/download/v2.1.0/AD-VENTURE.apk')
    && !U.isAllowedUrl('https://github.com.evil.io/samuelxhixho/ad-venture/releases/download/v2.1.0/AD-VENTURE.apk')
    && !U.isAllowedUrl('https://evilgithub.com/x') && !U.isAllowedUrl('not a url') && !U.isAllowedUrl('file:///C:/x.apk'));
  check('query string on the first URL refused', !U.isAllowedUrl(ok + '?x=1', 'AD-VENTURE.apk'));
  check('GitHub redirect hosts allowed as later hops', U.isAllowedUrl('https://release-assets.githubusercontent.com/github-production-release-asset/1/abc?sp=r&sig=x')
    && U.isAllowedUrl('https://objects.githubusercontent.com/github-production-release-asset-2e65be/1/abc?X-Amz=1'));
  check('other hosts refused as hops', !U.isAllowedUrl('https://githubusercontent.com.evil.io/x') && !U.isAllowedUrl('https://raw.githubusercontent.com/x'));
}

// asset picking
{
  const w = U.pickAsset(release(), 'win'), a = U.pickAsset(release(), 'android');
  check('Windows picks the zip', w && w.name === 'AD-VENTURE-windows-x64.zip' && w.sha256 === SHA_ZIP && w.size === 115634188);
  check('Android picks the APK', a && a.name === 'AD-VENTURE.apk' && a.sha256 === SHA_APK && a.url.endsWith('/v2.1.0/AD-VENTURE.apk'));
  check('web / unknown platform: none', U.pickAsset(release(), 'web') === null && U.pickAsset(release(), 'mac') === null);
  const r1 = release(); r1.assets[1].digest = undefined;
  check('asset without digest refused', U.pickAsset(r1, 'android') === null);
  const r2 = release(); r2.assets[1].browser_download_url = 'https://evil.io/AD-VENTURE.apk';
  check('asset whose URL is not the expected GitHub URL refused', U.pickAsset(r2, 'android') === null);
  const r3 = release(); r3.assets[1].state = 'starter';
  check('asset still uploading refused', U.pickAsset(r3, 'android') === null);
  const r4 = release(); r4.assets[1].size = 500 * 1024 * 1024;
  const r5 = release(); r5.assets[1].size = 0;
  check('oversized or empty asset refused', U.pickAsset(r4, 'android') === null && U.pickAsset(r5, 'android') === null);
  const r6 = release(); r6.assets = [r6.assets[0]];
  check('release missing the platform asset: none', U.pickAsset(r6, 'android') === null && U.pickAsset(r6, 'win') !== null);
}

// whole release JSON
{
  const json = JSON.parse(JSON.stringify(release()));
  const info = U.readRelease(json, '2.0.1', 'android');
  check('newer release found', info && info.version === '2.1.0' && info.tag === 'v2.1.0' && info.sha256 === SHA_APK && info.size === 1606110);
  check('same version: no update', U.readRelease(release('v2.0.1'), '2.0.1', 'win') === null);
  check('older release (the real v2.0.0 latest): no update', U.readRelease(release('v2.0.0'), '2.0.1', 'win') === null);
  check('draft / prerelease ignored', U.readRelease(release('v2.1.0', { draft: true }), '2.0.1', 'win') === null
    && U.readRelease(release('v2.1.0', { prerelease: true }), '2.0.1', 'win') === null);
  check('missing draft/prerelease flags ignored', U.readRelease(release('v2.1.0', { draft: undefined }), '2.0.1', 'win') === null);
  check('tag without v also works', (U.readRelease(release('2.1.0'), '2.0.1', 'win') || {}).version === '2.1.0');
  check('odd tag or installed version: no update', U.readRelease(release('v2.1.0-rc1'), '2.0.1', 'win') === null
    && U.readRelease(release('v2.1.0'), '', 'win') === null && U.readRelease(release('v2.1.0'), 'dev', 'win') === null);
  check('not a release object: no update', [null, undefined, 'x', [], { message: 'Not Found' }].every(x => U.readRelease(x, '2.0.1', 'win') === null));
}

// check throttle
{
  const h = 3600 * 1000, now = Date.parse('2026-12-17T12:00:00Z');
  check('first launch checks', U.shouldCheck(now, undefined) && U.shouldCheck(now, 0));
  check('not again within a few hours', !U.shouldCheck(now, now - 2 * h));
  check('again after the interval', U.shouldCheck(now, now - U.CHECK_EVERY));
  check('clock moved back: checks', U.shouldCheck(now, now + h));
}

console.log(fails ? `\n${fails} FAILED` : '\nall updater checks passed');
process.exit(fails ? 1 : 0);
