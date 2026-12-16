# AD-VENTURE: the games from the ads, actually playable

You know the mobile-game ads: pull the pin to save the guy, pick the x2 gate, eat the smaller monster...
and then the real game is something else. This one isn't. Eleven original mini-games built on those ad
mechanics, with a shop, achievements, a daily wheel, a daily challenge and reward chests.

## Modes

| Mode | What you do | Levels |
|---|---|---|
| **PIN RESCUE** | Pull pins in the right order. Gold to the hero, lava away from him. Water + lava = stone, lava kills goblins. | 30 hand-made (then remixed/mirrored, stricter) |
| **GATE RUSH** | Drag to steer a crowd through math gates (+, -, x, ÷), dodge saws, squeeze through gap walls, beat red squads and a boss, climb the bonus stairs. | Endless, generated |
| **POWER TOWER** | Tap rooms to fight what's inside. Only smaller numbers can be beaten. Potions (+/x) and traps (-/÷), boss on top. | Endless, generated + solver-checked |
| **DOODLE SHIELD** | Draw one line; it freezes. Survive a bee swarm for 7 seconds. Bees path-find around walls. Less ink = more stars. | 30 hand-made (then harder remixes) |
| **COLOR SORT** | Pour liquids until every tube is one color. Undo, extra tube. | Endless, generated + solver-checked |
| **JAM BUSTER** | Tap cars to drive them out of a parking jam. Crash 3 times and you lose. | Endless, generated + solvability-checked |
| **MERGE ARMY** | Buy swordsmen and archers, drag equal units together to merge (2.2x stronger), then watch the auto-battle. | Endless, balanced by simulating a simple player |
| **SNIP & SNACK** | Swipe across ropes to cut them; swing and drop the apple into the hero's basket past ramps, pegs, spikes and bombs. | 30 seed-searched layouts (then mirrored remixes), each checked solvable with forgiving timing |
| **BOLT BOARD** | Unscrew bolts that are not covered by a plate into a 5-slot tray; 3 of a color vanish; tray full = lose. Undo and extra slot. | Endless, generated + solver-checked |
| **PERFECT STACK** | Tap to drop the sliding block; only the overlap stays; perfect drops snap and regrow the block. | Endless, tuned by simulating a human with timing noise |
| **HUNGRY HOLE** | Drag a hole around a park, swallow anything smaller than it, grow, clear everything before the timer ends. | Endless, generated (always fully eatable) |

Extras: coins, 12 skins, 3 upgrades, 25 achievements, daily lucky wheel, daily challenge (x3 coins),
reward chest every 5 wins, hint button (free on levels 1-3), star ratings, level select per mode,
Gate Rush gap walls + recruits + five named bosses, Color Sort mystery layers, Merge Army giants,
a kitten to rescue in Power Tower, player level (XP), color-symbol option for color-blind players,
chiptune music, sound/music/vibration settings, first-launch intro - and exactly one ad: a
skippable ad for this very game (every 7th win, +15 coins if you sit through 3 seconds).

## Play it

- **Windows:** `dist\AD-VENTURE-win32-x64\AD-VENTURE.exe` (whole folder is the app; F11 = fullscreen;
  remembers its window). There is also an `AD-VENTURE` shortcut on the Desktop.
- **Android:** `dist\AD-VENTURE.apk` - copy to the phone and install (allow "unknown sources").
- **iPhone / iPad (no App Store):** see "Install on iPhone" below.
- **Browser:** open `index.html` (or `python tools/serve.py` and go to http://127.0.0.1:8765).

Keyboard (desktop): R = restart level, Esc = back, arrows/A-D steer in Gate Rush, Z = undo in Color Sort.

## Install on iPhone (no App Store, no 7-day expiry)

The game is a PWA. Once it is hosted, on the iPhone:

1. Open https://samuelxhixho.github.io/ad-venture/ in **Safari** (it must be Safari).
2. Tap **Share** -> **Add to Home Screen** -> **Add**.
3. Launch it from the new AD-VENTURE icon: full screen, works offline, no expiry.

Notes: progress is saved in the app's own storage, so it does not carry over from a Safari tab to the
installed icon. Sound needs the iPhone ringer switch off silent. Updates download in the background and
apply the next time the app is opened.

Publishing (owner only): the workflow `.github/workflows/pages.yml` builds `_site/` with
`node tools/build-web.js` (which stamps `sw.js` with a content hash so every change updates the offline cache).
One-time: repo Settings -> Pages -> Source: **GitHub Actions**; then `git push` deploys it.
Local check: `node tools/build-web.js && node tools/serve-subpath.js _site 8790` and open
http://127.0.0.1:8790/ad-venture/ .

## Build

```
npm install          # once (Electron tooling)
npm test             # level/generator checks for all modes
node tools/pack-win.js   # -> dist/AD-VENTURE-win32-x64
bash android/build.sh    # -> dist/AD-VENTURE.apk (uses the SDK in C:/Users/samue/android-tools/sdk)
build-all.bat        # all of the above
```

The APK is built without Gradle (aapt2 -> javac -> d8 -> zipalign -> apksigner) and signed with a local
key `android/adventure.jks` (created on first build, not in git). Keep that file: updates must be signed
with the same key.

## Code map

- `src/main.js` - game shell (canvas scaling, input, scenes), home, mode hub, shop, settings, results, daily, intro
- `src/util.js` - drawing helpers, hero/goblin art, skins, save data, sound effects
- `src/music.js` - chiptune engine + vibration; `src/meta.js` - stats, achievements, lucky wheel
- `src/pin-sim.js` / `pin-levels.js` / `pin.js` - particle physics, levels, scene
- `src/runner-gen.js` / `runner.js` - Gate Rush generator and pseudo-3D scene
- `src/tower-gen.js` / `tower.js` - Power Tower generator + optimal solver, scene
- `src/doodle-sim.js` / `doodle-levels.js` / `doodle.js` - bees with flow-field pathfinding, levels, scene
- `src/sort-gen.js` / `sort.js`, `src/jam-gen.js` / `jam.js` - generators with solvers, scenes
- `src/merge-sim.js` / `merge.js` - unit stats, auto-battle and self-balancing generator, scene
- `src/hole-gen.js` / `hole.js` - Hungry Hole generator and scene
- `src/rope-sim.js` / `rope-levels.js` / `rope.js` - Snip & Snack verlet physics, levels (seeds found by `tools/find-rope-levels.js`), scene
- `src/bolt-gen.js` / `bolt.js` - Bolt Board generator + solver, scene; `src/stack-gen.js` / `stack.js` - Perfect Stack rules, scene
- `sw.js`, `manifest.webmanifest`, `src/pwa.js`, `tools/build-web.js` - PWA
- `desktop/main.js` - Electron window; `android/` - WebView wrapper app
- `tests/` - headless checks (`pin-ascii.js` draws a pin level as ASCII for debugging)
