// Snejinka — Neve interativa e clima sazonal na área de trabalho do Windows.
const { app, BrowserWindow, Tray, Menu, screen, ipcMain, nativeImage, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execFileSync } = require('child_process');
const { makeIconPng } = require('./icon');
const { t, resolveLang } = require('./i18n');

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json');
const DEFAULTS = {
  lang: 'pt-BR',
  hemisphere: 'south',
  paused: false,
  fall: 'steady',
  tool: 'glove',
  wind: { x: 0, y: 0 },
  gusts: false,
  inertia: 1.0,
  windowBend: true,
  gravity: 1.0,
  digger: true,
  diggerMode: 'edge',
  trees: true,
  season: 'winter',
  sizes: { winter: 1, spring: 1, summer: 1, autumn: 1 },
  opacity: 1,
  solar: { mode: 'auto', intensity: 0.45 },
  audio: { muted: true, rain: 0.55, wind: 0.4, fire: 0.45, birds: 0.4 },
  birds: { enabled: true, maxCount: 4 },
  outdoor: { enabled: true, x: null, y: null, mode: 'auto', text: '' },
  characters: { enabled: true, maxCount: 4, list: [] },
  rain: false,
  lightning: false,
  thunder: false,
  pauseOnFullscreen: true,
  pauseOnBatterySaver: true,
  events: { santa: true, train: true, yeti: true },
  decor: { enabled: false, x: 0.86, y: 0.72, style: 0, lights: true },
  firstRun: true,
};

let settings = {
  ...DEFAULTS,
  wind: { ...DEFAULTS.wind },
  sizes: { ...DEFAULTS.sizes },
  solar: { ...DEFAULTS.solar },
  audio: { ...DEFAULTS.audio },
  birds: { ...DEFAULTS.birds },
  outdoor: { ...DEFAULTS.outdoor },
  characters: { ...DEFAULTS.characters, list: [] },
  events: { ...DEFAULTS.events },
  decor: { ...DEFAULTS.decor },
};

function loadSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8'));
    const rawChars = raw.characters && typeof raw.characters === 'object' ? raw.characters : {};
    settings = {
      ...DEFAULTS,
      ...raw,
      lang: resolveLang(raw.lang),
      wind: { ...DEFAULTS.wind, ...(raw.wind || {}) },
      sizes: { ...DEFAULTS.sizes, ...(raw.sizes || {}) },
      solar: { ...DEFAULTS.solar, ...(raw.solar || {}) },
      audio: { ...DEFAULTS.audio, ...(raw.audio || {}) },
      birds: { ...DEFAULTS.birds, ...(raw.birds || {}) },
      outdoor: { ...DEFAULTS.outdoor, ...(raw.outdoor || {}) },
      characters: {
        ...DEFAULTS.characters,
        ...rawChars,
        list: Array.isArray(rawChars.list) ? rawChars.list : [],
      },
      events: { ...DEFAULTS.events, ...(raw.events || {}) },
      decor: { ...DEFAULTS.decor, ...(raw.decor || {}) },
    };
  } catch { }
}

let saveTimer = null;
function saveSettings() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings)); } catch { }
  }, 300);
}

let overlays = []; // { win, display, suspended }
let panel = null;
let tray = null;
let helper = null;
let lastState = null;
let batterySaver = false;
let cursorTimer = null;

// ---------- Helper Nativo (C#) ----------
function helperPath() {
  const dir = app.isPackaged ? path.join(process.resourcesPath, 'helper') : path.join(__dirname, 'helper');
  const exe = path.join(dir, 'snejinka-helper.exe');
  if (!fs.existsSync(exe)) {
    const netDir = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319');
    const csc = path.join(netDir, 'csc.exe');
    const wpfDir = path.join(netDir, 'WPF');
    execFileSync(csc, [
      '/nologo', '/optimize', '/target:exe',
      '/r:' + path.join(wpfDir, 'WindowsBase.dll'),
      '/r:' + path.join(wpfDir, 'UIAutomationClient.dll'),
      '/r:' + path.join(wpfDir, 'UIAutomationTypes.dll'),
      '/out:' + exe, path.join(dir, 'helper.cs'),
    ]);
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

function toDip(l, tY, r, b) {
  const a = screen.screenToDipPoint({ x: l, y: tY });
  const z = screen.screenToDipPoint({ x: r, y: b });
  return [a.x, a.y, z.x, z.y];
}

function updateCursorPump() {
  const allSuspended = overlays.length === 0 || overlays.every(o => o.suspended);
  if (allSuspended && cursorTimer) {
    clearInterval(cursorTimer);
    cursorTimer = null;
  } else if (!allSuspended && !cursorTimer) {
    cursorTimer = setInterval(() => {
      const p = screen.getCursorScreenPoint();
      for (const o of overlays) {
        if (o.win.isDestroyed() || o.suspended) continue;
        const d = o.display.bounds;
        o.win.webContents.send('cursor', { x: p.x - d.x, y: p.y - d.y });
      }
    }, 16);
  }
}

function onHelperLine(line) {
  let s;
  try { s = JSON.parse(line); } catch { return; }

  const prevBs = batterySaver;
  batterySaver = !!s.bs;
  const fsRect = s.fs ? toDip(...s.fs) : null;
  const globalPaused = !!settings.paused || (!!settings.pauseOnBatterySaver && batterySaver);

  let wins = null;
  let icons = [];
  if (!globalPaused) {
    wins = s.w.map(item => {
      const [id, l, tY, r, b, tb, vx = 0, vy = 0, ax = 0, ay = 0] = item;
      const [L, T, R, B] = toDip(l, tY, r, b);
      let sf = 1;
      if (vx || vy || ax || ay) {
        sf = screen.getDisplayNearestPoint({ x: Math.round(L), y: Math.round(T) }).scaleFactor || 1;
      }
      return {
        id: String(id), l: L, t: T, r: R, b: B, tb: !!tb,
        vx: vx / sf, vy: vy / sf, ax: ax / sf, ay: ay / sf,
      };
    });
    if (Array.isArray(s.d)) {
      icons = s.d.map(([l, tY, r, b]) => {
        const [L, T, R, B] = toDip(l, tY, r, b);
        return { l: L, t: T, r: R, b: B };
      });
    }
  }

  lastState = { wins: wins || [], icons, ctrl: !!s.k, lmb: !!s.m, fs: fsRect, bs: batterySaver };
  if (prevBs !== batterySaver) {
    updateTrayMenu();
    if (panel && !panel.isDestroyed()) panel.webContents.send('settings', panelSettings());
  }

  for (const o of overlays) {
    if (o.win.isDestroyed()) continue;
    const d = o.display.bounds;
    const inFullscreen = !!(fsRect && fsRect[0] <= d.x + 2 && fsRect[1] <= d.y + 2 && fsRect[2] >= d.x + d.width - 2 && fsRect[3] >= d.y + d.height - 2);
    const shouldSuspend = globalPaused || (!!settings.pauseOnFullscreen && inFullscreen);
    const wasSuspended = !!o.suspended;
    o.suspended = shouldSuspend;

    if (shouldSuspend && wasSuspended) continue;

    o.win.webContents.send('state', {
      wins: shouldSuspend ? [] : wins.map(w => ({
        id: w.id, l: w.l - d.x, t: w.t - d.y, r: w.r - d.x, b: w.b - d.y, tb: w.tb,
        vx: w.vx, vy: w.vy, ax: w.ax, ay: w.ay,
      })),
      icons: shouldSuspend ? [] : icons
        .filter(ic => ic.r > d.x && ic.l < d.x + d.width && ic.b > d.y && ic.t < d.y + d.height)
        .map(ic => ({ l: ic.l - d.x, t: ic.t - d.y, r: ic.r - d.x, b: ic.b - d.y })),
      ctrl: shouldSuspend ? false : lastState.ctrl,
      lmb: shouldSuspend ? false : lastState.lmb,
      fs: inFullscreen,
      bs: batterySaver,
    });
  }
  updateCursorPump();
}

// ---------- Camadas de Overlay ----------
function createOverlays() {
  for (const o of overlays) if (!o.win.isDestroyed()) o.win.destroy();
  overlays = screen.getAllDisplays().map(display => {
    const b = display.bounds;
    const win = new BrowserWindow({
      x: b.x, y: b.y, width: b.width, height: b.height,
      transparent: true, frame: false, resizable: false, movable: false,
      skipTaskbar: true, focusable: false, hasShadow: false, show: false,
      alwaysOnTop: true, fullscreenable: false, thickFrame: false,
      backgroundColor: '#00000000', title: t(settings.lang, 'appTitle'),
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false,
        autoplayPolicy: 'no-user-gesture-required',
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
    return { win, display, suspended: false };
  });
  updateCursorPump();
}

// ---------- Painel de Configurações ----------
const PANEL_WIDTH = 376;
function createPanel() {
  panel = new BrowserWindow({
    width: PANEL_WIDTH, height: 640, show: false, frame: false, resizable: false,
    transparent: true, skipTaskbar: true, alwaysOnTop: true, fullscreenable: false,
    backgroundColor: '#00000000', title: t(settings.lang, 'panelTitle'),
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
  panel.on('will-move', () => { panelMoved = true; });
}

let panelContentH = 580;
let panelHiddenAt = 0;
let panelAnchor = null;

function panelSettings() {
  return {
    ...settings,
    autostart: app.getLoginItemSettings(loginOpts()).openAtLogin,
    batterySaver,
  };
}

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
  const pw = PANEL_WIDTH;
  const ph = Math.max(200, Math.min(panelContentH, wa.height - 16));
  let x = Math.round(a.x - pw / 2);
  let y;
  if (a.y >= wa.y + wa.height - 4) y = wa.y + wa.height - ph - 8;
  else if (a.y + a.h <= wa.y + 4) y = wa.y + 8;
  else y = Math.round(a.y - ph - 8);
  x = Math.max(wa.x + 8, Math.min(x, wa.x + wa.width - pw - 8));
  y = Math.max(wa.y + 8, Math.min(y, wa.y + wa.height - ph - 8));
  panel.setBounds({ x, y, width: pw, height: ph });
}

function togglePanel() {
  if (panel.isVisible()) { panel.hide(); return; }
  if (Date.now() - panelHiddenAt < 250) return;
  panelAnchor = null;
  panelMoved = false;
  placePanel();
  panel.webContents.send('settings', panelSettings());
  panel.show();
  panel.focus();
}

function broadcast() {
  const globalPaused = !!settings.paused || (!!settings.pauseOnBatterySaver && batterySaver);
  for (const o of overlays) {
    if (o.win.isDestroyed()) continue;
    o.suspended = globalPaused;
    o.win.setTitle(t(settings.lang, 'appTitle'));
    o.win.webContents.send('settings', settings);
  }
  if (panel && !panel.isDestroyed()) panel.webContents.send('settings', panelSettings());
  updateCursorPump();
  updateTrayMenu();
  saveSettings();
}

function loginOpts() {
  return app.isPackaged ? {} : { path: process.execPath, args: [path.resolve(__dirname)] };
}

// ---------- Bandeja do Sistema (Tray) ----------
function updateTrayMenu() {
  if (!tray) return;
  const lang = resolveLang(settings.lang);
  const pausedByBattery = !settings.paused && settings.pauseOnBatterySaver && batterySaver;
  const tipKey = settings.paused ? 'trayPaused' : pausedByBattery ? 'trayBatteryPaused' : 'traySnowing';
  tray.setToolTip(t(lang, tipKey));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: t(lang, 'traySettings'), click: () => togglePanel() },
    {
      label: t(lang, settings.paused ? 'trayResume' : 'trayPause'),
      accelerator: 'CommandOrControl+Alt+S',
      click: () => { settings.paused = !settings.paused; broadcast(); },
    },
    { label: t(lang, 'trayClear'), accelerator: 'CommandOrControl+Alt+C', click: () => clearAll() },
    { label: t(lang, 'diggerSpawnBtn'), click: () => spawnDiggerNow() },
    {
      label: t(lang, 'trayEvents'),
      submenu: [
        { label: t(lang, 'eventSanta'), click: () => triggerEvent('santa') },
        { label: t(lang, 'eventTrain'), click: () => triggerEvent('train') },
        { label: t(lang, 'eventYeti'), click: () => triggerEvent('yeti') },
      ],
    },
    { type: 'separator' },
    {
      label: t(lang, 'trayLanguage'),
      submenu: [
        {
          label: 'Português (Brasil)',
          type: 'radio',
          checked: lang === 'pt-BR',
          click: () => { settings.lang = 'pt-BR'; broadcast(); },
        },
        {
          label: 'English',
          type: 'radio',
          checked: lang === 'en',
          click: () => { settings.lang = 'en'; broadcast(); },
        },
      ],
    },
    { type: 'separator' },
    { label: t(lang, 'trayQuit'), click: () => { app.isQuitting = true; app.quit(); } },
  ]));
}

function spawnDiggerNow() {
  if (!settings.digger) { settings.digger = true; broadcast(); }
  for (const o of overlays) if (!o.win.isDestroyed()) o.win.webContents.send('spawn-digger');
}

function triggerEvent(kind) {
  for (const o of overlays) if (!o.win.isDestroyed()) o.win.webContents.send('event', kind);
}

function clearAll() {
  for (const o of overlays) if (!o.win.isDestroyed()) o.win.webContents.send('clear');
}

// ---------- IPC ----------
ipcMain.on('set', (_e, patch) => {
  if (!patch || typeof patch !== 'object') return;
  if ('autostart' in patch) {
    app.setLoginItemSettings({ openAtLogin: !!patch.autostart, ...loginOpts() });
    delete patch.autostart;
  }
  if ('lang' in patch) patch.lang = resolveLang(patch.lang);
  settings = {
    ...settings,
    ...patch,
    wind: patch.wind ? { ...settings.wind, ...patch.wind } : settings.wind,
    sizes: patch.sizes ? { ...settings.sizes, ...patch.sizes } : settings.sizes,
    solar: patch.solar ? { ...settings.solar, ...patch.solar } : settings.solar,
    audio: patch.audio ? { ...settings.audio, ...patch.audio } : settings.audio,
    birds: patch.birds ? { ...settings.birds, ...patch.birds } : settings.birds,
    outdoor: patch.outdoor ? { ...settings.outdoor, ...patch.outdoor } : settings.outdoor,
    characters: patch.characters ? { ...settings.characters, ...patch.characters } : settings.characters,
    events: patch.events ? { ...settings.events, ...patch.events } : settings.events,
    decor: patch.decor ? { ...settings.decor, ...patch.decor } : settings.decor,
  };
  broadcast();
});
ipcMain.on('clear', () => clearAll());
ipcMain.on('spawn-digger', () => {
  if (panel) panel.hide();
  setTimeout(spawnDiggerNow, 120);
});
ipcMain.on('trigger-event', (_e, kind) => {
  if (panel) panel.hide();
  setTimeout(() => triggerEvent(kind), 150);
});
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

function registerShortcuts() {
  const shortcuts = [
    ['CommandOrControl+Alt+S', () => { settings.paused = !settings.paused; broadcast(); }],
    ['CommandOrControl+Alt+C', () => clearAll()],
  ];
  for (const [accel, fn] of shortcuts) {
    try { globalShortcut.register(accel, fn); } catch { }
  }
}

// ---------- Inicialização ----------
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
  updateCursorPump();
  registerShortcuts();

  screen.on('display-added', createOverlays);
  screen.on('display-removed', createOverlays);
  screen.on('display-metrics-changed', createOverlays);

  if (settings.firstRun) {
    settings.firstRun = false;
    saveSettings();
    tray.displayBalloon({
      iconType: 'info',
      title: t(settings.lang, 'balloonTitle'),
      content: t(settings.lang, 'balloonContent'),
    });
  }
});

app.on('second-instance', () => togglePanel());
app.on('before-quit', () => { app.isQuitting = true; if (helper) helper.kill(); });
app.on('will-quit', () => { globalShortcut.unregisterAll(); });
app.on('window-all-closed', () => { /* permanece ativo na bandeja */ });
