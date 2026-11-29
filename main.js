// Snejinka — Desktop Snow на работния плот на Windows.
const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execFileSync } = require('child_process');
const { makeIconPng } = require('./icon');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
const DEFAULTS = { paused: false, fall: 'steady', tool: 'glove', wind: { x: 0, y: 0 }, digger: true, trees: true, season: 'winter',
  sizes: { winter: 1, spring: 1, summer: 1, autumn: 1 }, rain: false, lightning: false, thunder: false,
  throwEvery: 'sometimes', firstRun: true };
let settings = { ...DEFAULTS };

function loadSettings() {
  try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')) }; } catch { }
}
let saveTimer = null;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings)); } catch { }
  }, 300);
}

let overlays = []; // { win, display }
let panel = null;
let tray = null;
let helper = null;
let lastState = null;

// ---------- Помощник (C#) ----------
function helperPath() {
  const dir = app.isPackaged ? path.join(process.resourcesPath, 'helper') : path.join(__dirname, 'helper');
  const exe = path.join(dir, 'snejinka-helper.exe');
  if (!fs.existsSync(exe)) {
    const csc = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
    execFileSync(csc, ['/nologo', '/optimize', '/target:exe', '/out:' + exe, path.join(dir, 'helper.cs')]);
  }
  return exe;
}

function startHelper() {
  helper = spawn(helperPath(), [String(process.pid), String(process.pid)], { windowsHide: true });
  let buf = '';
  helper.stdout.setEncoding('utf8');
  helper.stdout.on('data', chunk => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onHelperLine(line);
    }
  });
  helper.on('exit', () => { helper = null; if (!app.isQuitting) setTimeout(startHelper, 1000); });
}

function toDip(l, t, r, b) {
  // физически пиксели → DIP (отчита мащаба на всеки екран)
  const a = screen.screenToDipPoint({ x: l, y: t });
  const z = screen.screenToDipPoint({ x: r, y: b });
  return [a.x, a.y, z.x, z.y];
}

function onHelperLine(line) {
  let s;
  try { s = JSON.parse(line); } catch { return; }
  const wins = s.w.map(([id, l, t, r, b, tb]) => {
    const [L, T, R, B] = toDip(l, t, r, b);
    return { id: String(id), l: L, t: T, r: R, b: B, tb: !!tb };
  });
  const fsRect = s.fs ? toDip(...s.fs) : null;
  lastState = { wins, ctrl: !!s.k, lmb: !!s.m, fs: fsRect };
  if (process.env.SNOW_DEBUG && !onHelperLine.logged) {
    onHelperLine.logged = true;
    console.log('raw', JSON.stringify(s.w), 'dip', JSON.stringify(wins), 'displays', JSON.stringify(screen.getAllDisplays().map(d => [d.bounds, d.scaleFactor])));
  }
  for (const o of overlays) {
    if (o.win.isDestroyed()) continue;
    const d = o.display.bounds;
    o.win.webContents.send('state', {
      wins: wins.map(w => ({ id: w.id, l: w.l - d.x, t: w.t - d.y, r: w.r - d.x, b: w.b - d.y, tb: w.tb })),
      ctrl: lastState.ctrl,
      lmb: lastState.lmb,
      fs: !!(fsRect && fsRect[0] <= d.x + 2 && fsRect[1] <= d.y + 2 && fsRect[2] >= d.x + d.width - 2 && fsRect[3] >= d.y + d.height - 2),
    });
  }
}

// ---------- Курсор (60 пъти/сек) ----------
function startCursorPump() {
  setInterval(() => {
    const p = screen.getCursorScreenPoint();
    for (const o of overlays) {
      if (o.win.isDestroyed()) continue;
      const d = o.display.bounds;
      o.win.webContents.send('cursor', { x: p.x - d.x, y: p.y - d.y });
    }
  }, 16);
}

// ---------- Слоеве със сняг ----------
function createOverlays() {
  for (const o of overlays) if (!o.win.isDestroyed()) o.win.destroy();
  overlays = screen.getAllDisplays().map(display => {
    const b = display.bounds;
    const win = new BrowserWindow({
      x: b.x, y: b.y, width: b.width, height: b.height,
      transparent: true, frame: false, resizable: false, movable: false,
      skipTaskbar: true, focusable: false, hasShadow: false, show: false,
      alwaysOnTop: true, fullscreenable: false, thickFrame: false,
      backgroundColor: '#00000000', title: 'Snejinka — Desktop Snow',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false,
        autoplayPolicy: 'no-user-gesture-required', // за звука на гръмотевиците
      },
    });
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(true);
    win.setBounds(b);
    const primary = display.id === screen.getPrimaryDisplay().id;
    win.loadFile(path.join(__dirname, 'overlay.html'), { query: { primary: primary ? '1' : '0' } });
    win.webContents.on('console-message', (_e, level, msg, line, src) => {
      if (level >= 2) console.error(`[overlay] ${msg} (${path.basename(src || '')}:${line})`);
    });
    win.webContents.on('did-finish-load', () => {
      win.webContents.send('settings', settings);
      win.showInactive();
    });
    return { win, display };
  });
}

// ---------- Панел с настройки ----------
function createPanel() {
  panel = new BrowserWindow({
    width: 316, height: 720, show: false, frame: false, resizable: false,
    transparent: true, skipTaskbar: true, alwaysOnTop: true, fullscreenable: false,
    backgroundColor: '#00000000', title: 'Snejinka',
    webPreferences: { preload: path.join(__dirname, 'preload.js') },
  });
  panel.setAlwaysOnTop(true, 'pop-up-menu');
  panel.loadFile(path.join(__dirname, 'panel.html'));
  panel.on('blur', () => {
    if (panel.webContents.isDevToolsOpened()) return;
    panelHiddenAt = Date.now();
    panel.hide();
  });
  panel.webContents.on('did-finish-load', () => panel.webContents.send('settings', panelSettings()));
  panel.on('will-move', () => { panelMoved = true; }); // потребителят го влачи за заглавието
}

let panelContentH = 640;   // височината на съдържанието, панелът я съобщава сам
let panelHiddenAt = 0;
let panelAnchor = null;

function panelSettings() {
  return { ...settings, autostart: app.getLoginItemSettings(loginOpts()).openAtLogin };
}

// Къде да се появи панелът: до иконата в трея, а ако Windows не казва къде е тя
// (например когато е скрита под стрелката ^), до курсора.
function placePanel() {
  let a = panelAnchor;
  if (!a) {
    const tb = tray.getBounds();
    a = tb && tb.width > 0 && tb.height > 0
      ? { x: tb.x + tb.width / 2, y: tb.y, h: tb.height }
      : { ...screen.getCursorScreenPoint(), h: 0 };
    panelAnchor = a;
  }
  const disp = screen.getDisplayNearestPoint({ x: Math.round(a.x), y: Math.round(a.y) });
  const wa = disp.workArea;
  const pw = 316;
  const ph = Math.max(200, Math.min(panelContentH, wa.height - 16));
  let x = Math.round(a.x - pw / 2);
  let y;
  if (a.y >= wa.y + wa.height - 4) y = wa.y + wa.height - ph - 8;   // лента долу
  else if (a.y + a.h <= wa.y + 4) y = wa.y + 8;                       // лента горе
  else y = Math.round(a.y - ph - 8);
  x = Math.max(wa.x + 8, Math.min(x, wa.x + wa.width - pw - 8));
  y = Math.max(wa.y + 8, Math.min(y, wa.y + wa.height - ph - 8));
  panel.setBounds({ x, y, width: pw, height: ph });
}

function togglePanel() {
  if (panel.isVisible()) { panel.hide(); return; }
  if (Date.now() - panelHiddenAt < 250) return; // кликът по иконата току-що го скри
  panelAnchor = null;
  panelMoved = false;
  placePanel();
  panel.webContents.send('settings', panelSettings());
  panel.show();
  panel.focus();
}

function broadcast() {
  for (const o of overlays) if (!o.win.isDestroyed()) o.win.webContents.send('settings', settings);
  if (panel && !panel.isDestroyed()) panel.webContents.send('settings', panelSettings());
  updateTrayMenu();
  saveSettings();
}

function loginOpts() {
  return app.isPackaged ? {} : { path: process.execPath, args: [path.resolve(__dirname)] };
}

// ---------- Трей ----------
function updateTrayMenu() {
  if (!tray) return;
  tray.setToolTip(settings.paused ? 'Snejinka — paused' : 'Snejinka — snowing');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Settings…', click: () => togglePanel() },
    { label: settings.paused ? 'Resume snow' : 'Pause', click: () => { settings.paused = !settings.paused; broadcast(); } },
    { label: 'Clear snow', click: () => clearAll() },
    { label: 'Throw a surprise', click: () => throwNow() },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } },
  ]));
}

function throwNow() {
  for (const o of overlays) if (!o.win.isDestroyed()) o.win.webContents.send('throw');
}

function clearAll() {
  for (const o of overlays) if (!o.win.isDestroyed()) o.win.webContents.send('clear');
}

// ---------- IPC ----------
ipcMain.on('set', (_e, patch) => {
  if ('autostart' in patch) {
    app.setLoginItemSettings({ openAtLogin: !!patch.autostart, ...loginOpts() });
    delete patch.autostart;
  }
  settings = { ...settings, ...patch };
  broadcast();
});
ipcMain.on('clear', () => clearAll());
ipcMain.on('throw-now', () => { if (panel) panel.hide(); setTimeout(throwNow, 150); });
ipcMain.on('mouse', (e, want) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (win && !win.isDestroyed()) win.setIgnoreMouseEvents(!want);
});
ipcMain.on('quit', () => { app.isQuitting = true; app.quit(); });
ipcMain.on('hide-panel', () => panel && panel.hide());
ipcMain.on('panel-height', (_e, h) => {
  if (!(h > 100) || Math.abs(h - panelContentH) < 2) return;
  panelContentH = Math.ceil(h);
  if (panel && panel.isVisible() && !panelMoved) placePanel();
});
let panelMoved = false;
ipcMain.on('status', (_e, text) => panel && !panel.isDestroyed() && panel.webContents.send('status', text));

// ---------- Старт ----------
app.whenReady().then(() => {
  app.setAppUserModelId('bg.snejinka.app');
  loadSettings();

  const icon = nativeImage.createFromBuffer(makeIconPng(32), { scaleFactor: 1 });
  icon.addRepresentation({ scaleFactor: 2, buffer: makeIconPng(64) });
  tray = new Tray(icon);
  tray.on('click', () => togglePanel());
  updateTrayMenu();

  createOverlays();
  createPanel();
  startHelper();
  startCursorPump();

  screen.on('display-added', createOverlays);
  screen.on('display-removed', createOverlays);
  screen.on('display-metrics-changed', createOverlays);

  if (settings.firstRun) {
    settings.firstRun = false;
    saveSettings();
    tray.displayBalloon({
      iconType: 'info',
      title: 'Snejinka is snowing',
      content: 'Snow settles on windows. Sweep it with the pointer, or hold Ctrl to roll a snowball. Open settings from this tray icon.',
    });
  }
});

app.on('second-instance', () => togglePanel());
app.on('before-quit', () => { app.isQuitting = true; if (helper) helper.kill(); });
app.on('window-all-closed', () => { /* живеем в трея */ });
