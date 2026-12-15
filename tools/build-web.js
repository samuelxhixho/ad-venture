// Builds the static web/PWA version into _site/ (what GitHub Pages serves):
//   node tools/build-web.js [outDir]
// Copies the game, then stamps sw.js with a content hash + the exact precache list.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const out = path.resolve(process.argv[2] || path.join(root, '_site'));
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const WEB_ASSETS = /^(apple-touch-icon.*|pwa-.*|icon-(32|192|512))\.png$/;
const files = ['index.html', 'manifest.webmanifest'];
for (const f of fs.readdirSync(path.join(root, 'src')).sort()) if (f.endsWith('.js')) files.push('src/' + f);
for (const f of fs.readdirSync(path.join(root, 'assets')).sort()) if (WEB_ASSETS.test(f)) files.push('assets/' + f);

const hash = crypto.createHash('sha1').update(fs.readFileSync(path.join(root, 'sw.js')));
for (const f of files) {
  const dst = path.join(out, f);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(path.join(root, f), dst);
  hash.update(f).update(fs.readFileSync(path.join(root, f)));
}
const build = hash.digest('hex').slice(0, 10);
let sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
sw = sw.replace("'__BUILD__'", JSON.stringify(build)).replace(/'__FILES__'.*$/m, 'FILES_PLACEHOLDER');
sw = sw.replace('FILES_PLACEHOLDER', 'FILES = ' + JSON.stringify(['./'].concat(files)) + ';').replace('const FILES = FILES = ', 'const FILES = ');
fs.writeFileSync(path.join(out, 'sw.js'), sw);
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log(`web build ${build}: ${files.length} files -> ${out}`);
