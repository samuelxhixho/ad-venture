// Windows desktop wrapper: a portrait window that loads the game.
const { app, BrowserWindow, screen, globalShortcut } = require('electron');
const path = require('path');

function createWindow() {
  const area = screen.getPrimaryDisplay().workAreaSize;
  const h = Math.min(960, Math.floor(area.height * 0.92));
  const w = Math.round(h * 9 / 16);
  const win = new BrowserWindow({
    width: w,
    height: h,
    minWidth: 270,
    minHeight: 480,
    useContentSize: true,
    backgroundColor: '#120d26',
    autoHideMenuBar: true,
    title: 'AD-VENTURE',
    icon: path.join(__dirname, '..', 'assets', 'icon-256.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: true },
  });
  win.setMenu(null);
  win.loadFile(path.join(__dirname, '..', 'index.html'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (input.key === 'Escape' && win.isFullScreen()) win.setFullScreen(false);
  });
  // links never open new windows
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
