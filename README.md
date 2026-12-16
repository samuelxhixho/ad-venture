# AD-VENTURE: the games from the ads, actually playable

You know the mobile-game ads: chop trees, sell wood, expand your shop... pull the pin to save the guy,
pick the x2 gate, eat the smaller monster... and then the real game is something else. This one isn't.

The main game is **TIMBER TYCOON**, an idle-arcade lumberjack shop. You only steer with a thumbstick
(WASD/arrows on desktop); everything else happens by walking into things: stand by a tree to auto-chop
(oak, birch, cherry, golden, snow pine and redwood each need a higher axe level), logs stack on your back,
step on the drop square to feed the mill, machines turn logs into planks, chairs, tables, wardrobes, boats
and houses, customers and river boats buy them, step on the cash tile to collect, and stand on dashed
price tiles to pay for forests, lumberjacks, sawmills, machines, a wheelbarrow/cart/truck, a hauling truck,
the River Dock, Snowy Mountain and Desert Canyon, and the next shop tier. A golden tree appears every few
minutes, and once you own the factory you can sell the company for permanent Timber Shares. There are
a daily gift (7-day cycle), 3 daily quests, 2x boost tokens (earned from side-game wins, quests and the
golden tree), a beaver, a dog and an owl that follow you and help, a wardrobe (hats, shirts, axes, pets),
decorations that bring customers, and Timber rewards for beating each side game. The world has an 8-minute day and night cycle with glowing lamps and fireflies, light rain, a Winter Festival (Dec 1 - Jan 6) with snow, lights and a decorated tree, and a folky soundtrack that grows with your shop, calms at night and turns festive in winter. It saves your
progress and pays capped offline earnings. Next to it live **eleven original side games** (one tap from
home); winning a side game level pays bonus cash into Timber Tycoon. Plus a shop, achievements, a daily
wheel, a daily challenge and reward chests.

## Main game

| Mode | What you do | Progress |
|---|---|---|
| **TIMBER TYCOON** | Move with the thumbstick; chop, carry, process, sell and unlock automatically. Goals pay coins. | Idle, no levels. Economy is pure maths in `src/timber-econ.js`, tested by simulating a player |

## Side games (11)

| Mode | What you do | Levels |
|---|---|---|
| **PIN RESCUE** | Pull pins in the right order. Gold to the hero, lava away from him. Water + lava = stone, lava kills goblins. Every 3rd level is a water/lava/stone "Thirsty Hero" puzzle. | 30 classic + water levels mixed 2:1 (then remixed/mirrored, stricter) |
| **GATE RUSH** | Drag to steer a crowd through math gates (+, -, x, ÷), dodge saws, squeeze through gap walls, beat red squads and a boss, climb the bonus stairs. | Endless, generated |
| **POWER TOWER** | Tap rooms to fight what's inside. Only smaller numbers can be beaten. Potions (+/x) and traps (-/÷), boss on top. | Endless, generated + solver-checked |
| **DOODLE SHIELD** | Draw one line; it freezes. Survive a bee swarm for 7 seconds. Bees path-find around walls. Less ink = more stars. | 30 hand-made (then harder remixes) |
| **COLOR SORT** | Pour liquids until every tube is one color. Undo, extra tube. | Endless, generated + solver-checked |
| **JAM BUSTER** | Tap cars to drive them out of a parking jam. Crash 3 times and you lose. | Endless, generated + solvability-checked |
| **MERGE ARMY** | Buy swordsmen and archers, drag equal units together to merge (2.2x stronger), then watch the auto-battle. | Endless, balanced by simulating a simple player |
| **SNIP & SNACK** | Swipe across ropes to cut them; swing and drop the apple into the hero's basket past ramps, pegs, spikes and bombs. | 30 seed-searched layouts (then mirrored remixes), each checked solvable with forgiving timing |
| **BOLT BOARD** | Unscrew bolts that are not covered by a plate into a 5-slot tray; 3 of a color vanish; tray full = lose. Undo and extra slot. Every 3rd level is a screw-plate puzzle: unscrew plates in the right order. | Endless, generated + solver-checked |
| **PERFECT STACK** | Tap to drop the sliding block; only the overlap stays; perfect drops snap and regrow the block. | Endless, tuned by simulating a human with timing noise |
| **HUNGRY HOLE** | Drag a hole around a park, swallow anything smaller than it, grow, clear everything before the timer ends. | Endless, generated (always fully eatable) |

Extras: coins, 12 skins, 3 upgrades, 32 achievements, daily lucky wheel, daily challenge (x3 coins),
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

Publishing (owner only): `node tools/build-web.js` builds `_site/` (and stamps `sw.js` with a content hash
so every change updates the offline cache). Push the contents of `_site/` to the `gh-pages` branch;
GitHub Pages serves that branch.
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
- `src/pin-sim.js` / `pin-levels.js` / `pin2-levels.js` / `pin-water.js` / `pin.js` - particle physics, classic and water levels, scene
- `src/runner-gen.js` / `runner.js` - Gate Rush generator and pseudo-3D scene
- `src/tower-gen.js` / `tower.js` - Power Tower generator + optimal solver, scene
- `src/doodle-sim.js` / `doodle-levels.js` / `doodle.js` - bees with flow-field pathfinding, levels, scene
- `src/sort-gen.js` / `sort.js`, `src/jam-gen.js` / `jam.js` - generators with solvers, scenes
- `src/merge-sim.js` / `merge.js` - unit stats, auto-battle and self-balancing generator, scene
- `src/timber-econ.js` / `timber.js` - Timber Tycoon economy (costs, income, offline earnings, goals; pure) and scene (game logic, 2D HUD/labels, 2D fallback renderer)
- `src/timber-extra.js` - Timber Tycoon round 4 (pure): special orders, managers and cards, research tree, islands, weekend Lumber Rush, boss trees, travelling trader and VIPs.
- `src/timber-meta.js` / `timber-music.js` - Timber's daily gifts, quests, boosts, outfits, day/night, weather, season and soundtrack (pure data and functions)
- `src/timber3d.js` - Timber Tycoon's low-poly three.js view (procedural models, soft shadows, tilted camera) on a WebGL canvas under the 2D one; falls back to the 2D renderer without WebGL
- `src/hole-gen.js` / `hole.js` - Hungry Hole generator and scene
- `src/rope-sim.js` / `rope-levels.js` / `rope.js` - Snip & Snack verlet physics, levels (seeds found by `tools/find-rope-levels.js`), scene
- `src/bolt-gen.js` / `bolt.js` - Bolt Board generator + solver, scene; `src/stack-gen.js` / `stack.js` - Perfect Stack rules, scene
- `sw.js`, `manifest.webmanifest`, `src/pwa.js`, `tools/build-web.js` - PWA
- `src/updater.js` - in-game updater: reads GitHub's latest release, compares versions, checks URLs and the sha256 digest, draws the Home-screen banner; `desktop/updater.js` + `desktop/preload.js` download, verify and swap the Windows install folder; `android/src/.../UpdateBridge.java` downloads, verifies and installs the APK; the PWA just offers "New version ready · Reload"
- `desktop/main.js` - Electron window; `android/` - WebView wrapper app
- `tests/` - headless checks (`pin-ascii.js` draws a pin level as ASCII for debugging)

## Credits

- 3D view uses [three.js](https://threejs.org) r159 (MIT licence, `THREE-LICENSE.txt`), bundled as `src/three.min.js`. All models are generated in code; there are no external assets.
