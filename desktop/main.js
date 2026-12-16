// Windows desktop wrapper: a portrait window that loads the game.
const { app, BrowserWindow, screen, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const updater = require('./updater');
let mainWin = null;

// remember window size/position between runs
const boundsFile = () => path.join(app.getPath('userData'), 'window.json');
function loadBounds() {
  try { return JSON.parse(fs.readFileSync(boundsFile(), 'utf8')); } catch (e) { return null; }
}
function saveBounds(win) {
  if (win.isFullScreen()) { // keep the windowed size, just remember fullscreen
    const old = loadBounds();
    if (old) { try { fs.writeFileSync(boundsFile(), JSON.stringify({ ...old, full: true })); } catch (e) { /* ignore */ } }
    return;
  }
  try { fs.writeFileSync(boundsFile(), JSON.stringify({ x: win.getBounds().x, y: win.getBounds().y, width: win.getContentBounds().width, height: win.getContentBounds().height, full: win.isFullScreen() })); } catch (e) { /* ignore */ }
}

function createWindow() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  const h = Math.min(960, Math.floor(area.height * 0.92));
  const w = Math.round(h * 9 / 16);
  const saved = loadBounds();
  const onScreen = saved && screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return saved.x >= a.x - 50 && saved.y >= a.y - 50 && saved.x < a.x + a.width && saved.y < a.y + a.height;
  });
  const win = new BrowserWindow({
    width: onScreen ? saved.width : w,
    height: onScreen ? saved.height : h,
    x: onScreen ? saved.x : undefined,
    y: onScreen ? saved.y : undefined,
    minWidth: 270,
    minHeight: 480,
    useContentSize: true,
    backgroundColor: '#120d26',
    autoHideMenuBar: true,
    title: 'AD-VENTURE',
    icon: path.join(__dirname, '..', 'assets', 'icon-256.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: true, preload: path.join(__dirname, 'preload.js') },
  });
  mainWin = win;
  win.setMenu(null);
  if (onScreen && saved.full) win.setFullScreen(true);
  win.on('close', () => saveBounds(win));
  win.loadFile(path.join(__dirname, '..', 'index.html'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === 'Escape' && win.isFullScreen()) win.setFullScreen(false);
  });
  // links never open new windows
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // the page (which can reach the updater API) never navigates away from the bundled game
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) e.preventDefault(); });
}

app.whenReady().then(() => { updater.setup(() => mainWin); createWindow(); });
app.on('window-all-closed', () => app.quit());
