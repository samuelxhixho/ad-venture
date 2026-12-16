// Builds dist/AD-VENTURE-win32-x64 by hand (the packager's unzip step dies silently on Node 26):
// unzip cached Electron -> rename exe -> pack app.asar -> set icon + version info with resedit.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const electronVersion = require(path.join(root, 'node_modules/electron/package.json')).version;
const out = path.join(root, 'dist', 'AD-VENTURE-win32-x64');

async function findZip() {
  const { downloadArtifact } = require('@electron/get');
  return downloadArtifact({ version: electronVersion, platform: 'win32', arch: 'x64', artifactName: 'electron' });
}

function copyApp(dst) {
  const files = ['index.html', 'package.json', 'src', 'assets', 'desktop'];
  for (const f of files) fs.cpSync(path.join(root, f), path.join(dst, f), { recursive: true });
  // the packaged app needs no devDependencies
  const p = JSON.parse(fs.readFileSync(path.join(dst, 'package.json'), 'utf8'));
  delete p.devDependencies;
  delete p.scripts;
  p.version = pkg.version; // app.getVersion() reads this; the in-game updater compares it with GitHub's latest release
  fs.writeFileSync(path.join(dst, 'package.json'), JSON.stringify(p, null, 2));
}

async function main() {
  const zip = await findZip();
  console.log('electron zip:', zip);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  execFileSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${out}' -Force`], { stdio: 'inherit' });
  fs.renameSync(path.join(out, 'electron.exe'), path.join(out, 'AD-VENTURE.exe'));
  fs.rmSync(path.join(out, 'resources', 'default_app.asar'), { force: true });

  const staging = path.join(root, 'dist', '.app-staging');
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  copyApp(staging);
  const asar = require('@electron/asar');
  await asar.createPackage(staging, path.join(out, 'resources', 'app.asar'));
  fs.rmSync(staging, { recursive: true, force: true });

  // icon + version info
  const ResEdit = require('resedit');
  const exePath = path.join(out, 'AD-VENTURE.exe');
  const exe = ResEdit.NtExecutable.from(fs.readFileSync(exePath), { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(exe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(root, 'assets', 'icon.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const groupId = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groupId, lang, ico.icons.map(i => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) {
    const [a, b, c] = pkg.version.split('.').map(Number);
    vi.setFileVersion(a, b, c, 0, 1033);
    vi.setProductVersion(a, b, c, 0, 1033);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, {
      ProductName: 'AD-VENTURE', FileDescription: 'AD-VENTURE', CompanyName: 'AD-VENTURE',
      OriginalFilename: 'AD-VENTURE.exe', InternalName: 'AD-VENTURE', LegalCopyright: '',
    });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log('OK', out);
}

main().catch(e => { console.error('ERR', e); process.exit(1); });
