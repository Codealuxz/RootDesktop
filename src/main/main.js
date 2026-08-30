// main.js lance l'app et les 2 fenêtres

'use strict';

const { app, BrowserWindow, Tray, Menu, nativeImage, screen } = require('electron');
const path = require('path');
const fs = require('fs');

const hub = require('./hub');
const { readJson } = require('./json-file');
const config = require('./config-store');
const pet = require('./pet-store');
const ipc = require('./ipc');
const systemWatch = require('./system-watch');
const platform = require('./platform');

const ROOT_DIR = path.join(__dirname, '..', '..');
const TICK_MS = 60000;
const SAVE_MS = 120000;

let quitting = false;
let tickTimer = null;
let saveTimer = null;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else if (process.argv.includes('--quit')) {
  app.quit();
} else {
  app.on('second-instance', (event, argv) => {
    if (Array.isArray(argv) && argv.includes('--quit')) quitApp();
    else openSettings();
  });
}

const early = readJson(path.join(app.getPath('userData'), 'config.json'), {});
if (early.disableHardwareAcceleration || process.argv.includes('--no-gpu')) {
  app.disableHardwareAcceleration();
}

const OVERLAY_DELAY_MS = process.platform === 'linux' ? 150 : 0;
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('enable-transparent-visuals');
}

// overlay

function createOverlay() {
  const { x, y, width, height } = ipc.targetDisplay().bounds;

  const win = new BrowserWindow({
    x,
    y,
    width,
    height,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    hasShadow: false,
    alwaysOnTop: true,
    acceptFirstMouse: true,
    backgroundColor: '#00000000',
    show: false,
    title: 'RootDesktop',
    icon: iconPath(),
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'pet.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      backgroundThrottling: false,
      spellcheck: false
    }
  });

  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true, platform.mouseOptions());
  win.loadFile(path.join(__dirname, '..', 'renderer', 'pet', 'index.html'));

  win.once('ready-to-show', () => {
    win.showInactive();
    win.setAlwaysOnTop(true, 'screen-saver');
    win.setIgnoreMouseEvents(true, platform.mouseOptions());
    setTimeout(() => {
      if (!win.isDestroyed()) win.setIgnoreMouseEvents(true, platform.mouseOptions());
    }, 400);
  });

  win.on('close', (event) => {
    if (!quitting) event.preventDefault();
  });

  hub.setOverlay(win);
}

function relocateOverlay() {
  const win = hub.getOverlay();
  if (!win) return;
  const { x, y, width, height } = ipc.targetDisplay().bounds;
  win.setBounds({ x, y, width, height });
  hub.toOverlay('config:changed', config.publicView());
}

// fenêtre réglages

function openSettings() {
  const existing = hub.getSettings();
  if (existing) {
    existing.show();
    existing.focus();
    return;
  }

  const win = new BrowserWindow({
    width: 940,
    height: 600,
    minWidth: 820,
    minHeight: 520,
    frame: false,
    resizable: true,
    backgroundColor: '#141110',
    title: 'RootDesktop — Réglages',
    icon: iconPath(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'settings.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  });

  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, '..', 'renderer', 'settings', 'index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('closed', () => hub.setSettings(null));
  hub.setSettings(win);
}

function iconPath() {
  const png = path.join(ROOT_DIR, 'assets', 'icon.png');
  return fs.existsSync(png) ? png : undefined;
}

// tray

function setupTray() {
  const trayFile = path.join(ROOT_DIR, 'assets', 'tray.png');
  const source = fs.existsSync(trayFile) ? trayFile : iconPath();
  let image = source ? nativeImage.createFromPath(source) : nativeImage.createEmpty();
  if (!image.isEmpty()) image = image.resize({ width: 16, height: 16 });

  let tray = null;
  try {
    tray = new Tray(image);
  } catch (err) {
    console.error('[barre système] icône indisponible sur ce bureau :', err.message);
    return;
  }
  tray.setToolTip('RootDesktop — Root vit sur ton bureau');

  const command = (type, value) => () => hub.toOverlay('root:command', { type, value });
  const separator = { type: 'separator' };

  const anims = [
    'wave',
    'happy',
    'sad',
    'sulk',
    'hungry',
    'surprised',
    'eat',
    'pet',
    'think',
    'talk',
    'land',
    'fall',
    'sleep',
    'look_screen',
    'climb',
    'turn'
  ];

  const debugMenu = {
    label: 'Debug',
    submenu: [
      {
        label: 'Tableau',
        submenu: [
          { label: 'Sortir à gauche', click: command('board-left') },
          { label: 'Sortir à droite', click: command('board-right') },
          { label: 'Sortir du sol', click: command('board-ground') },
          { label: 'Le ranger', click: command('hide-board') }
        ]
      },
      {
        label: 'Jouer une animation',
        submenu: anims.map((name) => ({ label: name, click: command('debug-anim', name) }))
      },
      {
        label: 'Forcer les jauges',
        submenu: [
          { label: 'Tout au max', click: command('debug-gauges', 'full') },
          { label: 'Tout à zéro', click: command('debug-gauges', 'empty') },
          separator,
          { label: 'Affamé', click: command('debug-gauges', 'hungry') },
          { label: 'Épuisé', click: command('debug-gauges', 'tired') },
          { label: 'Boudeur', click: command('debug-gauges', 'sulk') }
        ]
      },
      {
        label: 'Événement système',
        submenu: [
          { label: 'Inactivité', click: command('debug-system', 'idle') },
          { label: 'Retour du joueur', click: command('debug-system', 'active') },
          { label: 'Déverrouillage', click: command('debug-system', 'unlock') },
          { label: 'Sortie de veille', click: command('debug-system', 'resume') }
        ]
      },
      separator,
      { label: "Le lancer en l'air", click: command('debug-throw') },
      { label: 'Grimper le mur gauche', click: command('debug-cling', -1) },
      { label: 'Grimper le mur droit', click: command('debug-cling', 1) },
      separator,
      { label: 'Faire tomber une baie', click: command('debug-food', 'berry') },
      { label: 'Faire tomber une soupe', click: command('debug-food', 'soup') },
      { label: 'Balle', click: command('debug-ball') }
    ]
  };

  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Parler à Root', click: command('open-chat') },
      { label: "Root regarde l'écran", click: command('look') },
      separator,
      { label: 'Nourrir', click: command('feed') },
      { label: 'Caresser', click: command('pet') },
      { label: 'Le faire dormir', click: command('sleep') },
      separator,
      {
        label: 'Afficher les jauges',
        type: 'checkbox',
        checked: config.get().showStatusPanel,
        click: (item) => {
          config.set({ showStatusPanel: item.checked });
          hub.toOverlay('config:changed', config.publicView());
        }
      },
      { label: 'Recentrer Root', click: command('recenter') },
      {
        label: 'Sortir un tableau',
        submenu: [
          { label: 'À gauche', click: command('board-left') },
          { label: 'À droite', click: command('board-right') },
          { label: 'Du sol', click: command('board-ground') },
          { label: 'Ranger', click: command('hide-board') }
        ]
      },
      separator,
      debugMenu,
      separator,
      { label: 'Réglages…', click: openSettings },
      { label: 'Quitter', click: quitApp }
    ])
  );

  if (process.platform !== 'linux') {
    tray.on('click', command('open-chat'));
    tray.on('double-click', openSettings);
  }
  hub.setTray(tray);
}

function quitApp() {
  quitting = true;
  pet.save(true);
  const overlay = hub.getOverlay();
  if (overlay) overlay.destroy();
  app.quit();
}

// démarrage + arrêt

app.whenReady().then(async () => {
  config.load();
  const loaded = pet.load();
  pet.save(true);

  if (OVERLAY_DELAY_MS) await new Promise((resolve) => setTimeout(resolve, OVERLAY_DELAY_MS));

  createOverlay();
  setupTray();
  systemWatch.start();
  platform.windows.start();
  if (platform.usesCursorPolling()) platform.cursor.start();
  ipc.register({ openSettings, quitApp, relocateOverlay });

  setTimeout(() => {
    ipc.warmVoices();
  }, 4000);
  setTimeout(() => {
    ipc.checkModels();
  }, 2000);

  tickTimer = setInterval(() => {
    const state = pet.tick();
    hub.broadcast('pet:state', state);
  }, TICK_MS);

  saveTimer = setInterval(() => pet.save(), SAVE_MS);

  screen.on('display-metrics-changed', relocateOverlay);
  screen.on('display-added', relocateOverlay);
  screen.on('display-removed', relocateOverlay);

  const overlay = hub.getOverlay();
  const afterOverlayLoad = () => {
    if (loaded.offlineHours > 0.5) {
      hub.toOverlay('root:command', {
        type: 'welcome-back',
        hours: loaded.offlineHours
      });
    }
    if (!config.get().onboarded || !config.get().geminiApiKey) {
      setTimeout(() => openSettings(), 900);
    }
  };
  if (overlay.webContents.isLoading()) overlay.webContents.once('did-finish-load', afterOverlayLoad);
  else afterOverlayLoad();
});

app.on('window-all-closed', (event) => {
  if (!quitting) event.preventDefault();
});

app.on('before-quit', () => {
  quitting = true;
  if (tickTimer) clearInterval(tickTimer);
  if (saveTimer) clearInterval(saveTimer);
  systemWatch.stop();
  platform.windows.stop();
  platform.cursor.stop();
  pet.save(true);
});
