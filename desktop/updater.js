// Windows updater (Electron main process). The page only asks "check / download / install"; the URL,
// digest and size always come from GitHub's release JSON read here, never from the page.
//   check:    GET api.github.com/.../releases/latest -> newer version with AD-VENTURE-windows-x64.zip?
//   download: https only, GitHub hosts only (every redirect hop), exact size, sha256 == the asset's digest
//   install:  extract next to the install folder, check it holds AD-VENTURE.exe of the new version, then a
//             PowerShell helper waits for this process to exit, swaps the folders, restarts the game.
//             Any failure keeps (or puts back) the old version.
'use strict';
const { app, ipcMain } = require('electron');
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, spawn } = require('child_process');
const U = require('../src/updater.js');

const EXE = 'AD-VENTURE.exe';
let release = null; // what the last check found
let busy = false;

function get(url, onResponse, onError) {
  const req = https.get(url, { headers: { 'User-Agent': 'AD-VENTURE-updater', Accept: 'application/vnd.github+json' }, timeout: 20000 }, onResponse);
  req.on('timeout', () => req.destroy(new Error('timeout')));
  req.on('error', onError);
  return req;
}

function fetchRelease() {
  return new Promise((resolve, reject) => {
    get(U.API_URL, res => {
      if (res.statusCode === 404) { res.resume(); return resolve(null); } // no release yet
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('Could not reach GitHub (' + res.statusCode + ')')); }
      const parts = []; let n = 0;
      res.on('data', d => { n += d.length; if (n > 2 * 1024 * 1024) res.destroy(new Error('reply too big')); else parts.push(d); });
      res.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch (e) { reject(e); } });
      res.on('error', reject);
    }, reject);
  });
}

function sha256File(file) {
  return new Promise(resolve => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(file).on('data', d => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', () => resolve(''));
  });
}

async function isVerified(file, info) {
  try { if (fs.statSync(file).size !== info.size) return false; } catch (e) { return false; }
  return (await sha256File(file)) === info.sha256;
}

// Downloads info.url to `dest`, following up to 5 redirects that stay on GitHub hosts, and keeps it only
// if the size and sha256 match. Exported so it can be exercised outside Electron.
function downloadVerified(info, dest, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    if (!U.isAllowedUrl(info.url, info.name)) return reject(new Error('Download URL not allowed'));
    const part = dest + '.part';
    let done = false;
    const fail = err => {
      if (done) return;
      done = true;
      setTimeout(() => { try { fs.rmSync(part, { force: true }); } catch (e) { /* ignore */ } }, 200);
      reject(err);
    };
    const hop = (url, left) => {
      if (!U.isAllowedUrl(url)) return fail(new Error('Redirect to a host that is not GitHub'));
      get(url, res => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
          res.resume();
          if (!left || !res.headers.location) return fail(new Error('Too many redirects'));
          let next;
          try { next = new URL(res.headers.location, url).href; } catch (e) { return fail(new Error('Bad redirect')); }
          return hop(next, left - 1);
        }
        if (res.statusCode !== 200) { res.resume(); return fail(new Error('Download failed (' + res.statusCode + ')')); }
        const len = Number(res.headers['content-length']);
        if (len && len !== info.size) { res.resume(); return fail(new Error('Download has the wrong size')); }
        const hash = crypto.createHash('sha256');
        const out = fs.createWriteStream(part);
        let got = 0, lastPct = -1, bad = null;
        res.on('data', d => {
          got += d.length;
          if (got > info.size) { bad = new Error('Download is too big'); res.unpipe(out); out.destroy(); res.destroy(); fail(bad); return; }
          hash.update(d);
          const pct = Math.floor(got * 100 / info.size);
          if (pct !== lastPct) { lastPct = pct; onProgress(pct); }
        });
        res.on('error', e => { bad = bad || e; out.destroy(); fail(bad); });
        res.pipe(out);
        out.on('error', e => { res.destroy(); fail(e); });
        out.on('finish', () => {
          if (bad || done) return;
          if (got !== info.size) return fail(new Error('Download was cut short'));
          if (hash.digest('hex') !== info.sha256) return fail(new Error('Download failed verification'));
          try { fs.rmSync(dest, { force: true }); fs.renameSync(part, dest); } catch (e) { return fail(e); }
          done = true;
          resolve(dest);
        });
      }, fail);
    };
    hop(info.url, 5);
  });
}

function runPs(script, args, timeout) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script, ...args],
      { windowsHide: true, timeout, cwd: os.tmpdir() }, (err, _out, stderr) => (err ? reject(new Error(String(stderr || err.message).trim().slice(0, 300))) : resolve()));
  });
}

// rm -rf that also deletes app.asar files (Electron's fs would treat them as folders)
function rmTree(p) {
  const was = process.noAsar;
  process.noAsar = true;
  try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) { /* ignore */ } finally { process.noAsar = was; }
}

const EXTRACT_PS = `param([string]$Zip, [string]$Dest)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::ExtractToDirectory($Zip, $Dest)
`;

// Runs detached after the game quits. Keeps the old version unless the new one is fully in place.
const HELPER_PS = `param([int]$AppPid, [string]$Install, [string]$New, [string]$Staging, [string]$Zip, [string]$Log)
$ErrorActionPreference = 'Stop'
function Write-Log([string]$m) { try { Add-Content -LiteralPath $Log -Value ((Get-Date -Format s) + ' ' + $m) } catch {} }
$exe = Join-Path $Install '${EXE}'
$old = $Install + '.old'
for ($i = 0; $i -lt 150 -and (Get-Process -Id $AppPid -ErrorAction SilentlyContinue); $i++) { Start-Sleep -Milliseconds 200 }
if (Get-Process -Id $AppPid -ErrorAction SilentlyContinue) { Write-Log 'the game did not close; update skipped'; exit 1 }
Start-Sleep -Milliseconds 700
try {
  if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Recurse -Force }
  $moved = $false
  for ($i = 0; $i -lt 30 -and -not $moved; $i++) {
    try { Move-Item -LiteralPath $Install -Destination $old; $moved = $true } catch { Start-Sleep -Milliseconds 500 }
  }
  if (-not $moved) { throw 'could not move the old version aside' }
  try { Move-Item -LiteralPath $New -Destination $Install }
  catch { $e = $_; Move-Item -LiteralPath $old -Destination $Install; throw ('could not move the new version in: ' + $e) }
  Write-Log 'updated'
  try { Remove-Item -LiteralPath $Zip -Force } catch {}
} catch {
  Write-Log ('update failed, old version kept: ' + $_)
}
# the old copy stays in <install>.old until the new version has started once (desktop/updater.js removes it)
if (-not (Test-Path -LiteralPath $exe) -and (Test-Path -LiteralPath (Join-Path $old '${EXE}'))) { $exe = Join-Path $old '${EXE}' }
Start-Process -FilePath $exe -WorkingDirectory (Split-Path -Parent $exe)
try { if (Test-Path -LiteralPath $Staging) { Remove-Item -LiteralPath $Staging -Recurse -Force } } catch {}
try { Remove-Item -LiteralPath (Split-Path -Parent $PSCommandPath) -Recurse -Force } catch {}
`;

function readAsarVersion(root) {
  try { return JSON.parse(fs.readFileSync(path.join(root, 'resources', 'app.asar', 'package.json'), 'utf8')).version; } catch (e) { return null; }
}

async function install(info, zip, send) {
  if (!app.isPackaged || process.platform !== 'win32') throw new Error('Updates install only in the packaged Windows app');
  const installDir = path.dirname(process.execPath);
  if (path.basename(process.execPath).toLowerCase() !== EXE.toLowerCase() || path.parse(installDir).root === installDir) throw new Error('Unexpected install folder');
  if (!(await isVerified(zip, info))) throw new Error('Update failed verification');
  // the new copy is unpacked next to the game folder so the final swap is a same-drive rename
  const staging = installDir + '.update-' + process.pid;
  try { fs.writeFileSync(staging + '.test', ''); fs.rmSync(staging + '.test'); } catch (e) { throw new Error('The game folder is read-only'); }
  rmTree(staging);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'adventure-update-'));
  const extractPs = path.join(tmp, 'extract.ps1');
  fs.writeFileSync(extractPs, EXTRACT_PS);
  send({ state: 'installing' });
  try {
    await runPs(extractPs, ['-Zip', zip, '-Dest', staging], 5 * 60 * 1000);
    const nested = path.join(staging, 'AD-VENTURE-win32-x64');
    const newRoot = fs.existsSync(path.join(nested, EXE)) ? nested : staging;
    if (!fs.existsSync(path.join(newRoot, EXE))) throw new Error('The update has no ' + EXE);
    if (readAsarVersion(newRoot) !== info.version) throw new Error('The update has the wrong version');
    const helper = path.join(tmp, 'apply-update.ps1');
    fs.writeFileSync(helper, HELPER_PS);
    const log = path.join(app.getPath('userData'), 'update-log.txt');
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', helper,
      '-AppPid', String(process.pid), '-Install', installDir, '-New', newRoot, '-Staging', staging, '-Zip', zip, '-Log', log],
      { detached: true, stdio: 'ignore', windowsHide: true, cwd: os.tmpdir() });
    await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject); });
    child.unref();
  } catch (e) {
    rmTree(staging);
    rmTree(tmp);
    throw e;
  }
  setTimeout(() => app.quit(), 400);
}

function setup(getWindow) {
  // the previous version is kept in <install>.old until this (new) version has started fine
  if (app.isPackaged && process.platform === 'win32') {
    const old = path.dirname(process.execPath) + '.old';
    setTimeout(() => { if (fs.existsSync(path.join(old, EXE))) rmTree(old); }, 15000);
  }
  const own = e => { const w = getWindow(); return w && !w.isDestroyed() && e.sender === w.webContents; };
  const send = p => { const w = getWindow(); if (w && !w.isDestroyed()) w.webContents.send('upd:progress', p); };
  const check = async () => { release = U.readRelease(await fetchRelease(), app.getVersion(), 'win'); return release; };
  const zipPath = () => path.join(app.getPath('userData'), 'updates', U.ASSETS.win);

  ipcMain.handle('upd:version', e => (own(e) ? app.getVersion() : null));
  ipcMain.handle('upd:check', async e => {
    if (!own(e)) return { ok: false };
    try { return { ok: true, release: await check() }; } catch (err) { return { ok: false, error: 'Could not check for updates' }; }
  });
  ipcMain.handle('upd:download', async e => {
    if (!own(e) || busy) return { ok: false, error: 'Busy' };
    busy = true;
    try {
      const info = release || (await check());
      if (!info) return { ok: false, error: 'No update found' };
      const zip = zipPath();
      fs.mkdirSync(path.dirname(zip), { recursive: true });
      if (!(await isVerified(zip, info))) await downloadVerified(info, zip, pct => send({ state: 'downloading', pct }));
      send({ state: 'verifying' });
      if (!(await isVerified(zip, info))) return { ok: false, error: 'Download failed verification' };
      return { ok: true };
    } catch (err) {
      return { ok: false, error: String(err.message || 'Download failed').slice(0, 60) };
    } finally { busy = false; }
  });
  ipcMain.handle('upd:install', async e => {
    if (!own(e) || busy || !release) return { ok: false, error: 'Nothing to install' };
    busy = true;
    try { await install(release, zipPath(), send); return { ok: true }; } catch (err) {
      busy = false;
      return { ok: false, error: String(err.message || 'Could not install').slice(0, 60) };
    }
  });
}

module.exports = { setup, downloadVerified, HELPER_PS, EXTRACT_PS };
