// index.js choisit la couche système selon l'OS et la session

'use strict';

const cursor = require('./cursor');

const TILING = [
  'i3',
  'sway',
  'bspwm',
  'awesome',
  'dwm',
  'xmonad',
  'herbstluftwm',
  'qtile',
  'river',
  'hyprland',
  'spectrwm'
];

function desktopNames() {
  return [process.env.XDG_CURRENT_DESKTOP, process.env.XDG_SESSION_DESKTOP, process.env.DESKTOP_SESSION]
    .filter(Boolean)
    .join(':')
    .toLowerCase()
    .split(/[:;\s]+/)
    .filter(Boolean);
}

function detect() {
  if (process.platform === 'win32') {
    return { os: 'win32', session: 'windows', backend: 'win32', canMove: true, tiling: false };
  }
  if (process.platform !== 'linux') {
    return { os: process.platform, session: 'inconnue', backend: 'none', canMove: false, tiling: false };
  }
  if (String(process.env.XDG_SESSION_TYPE || '').toLowerCase() === 'wayland' || process.env.WAYLAND_DISPLAY) {
    return { os: 'linux', session: 'wayland', backend: 'none', canMove: false, tiling: false };
  }
  if (!process.env.DISPLAY) {
    return { os: 'linux', session: 'aucune', backend: 'none', canMove: false, tiling: false };
  }
  const tiling = desktopNames().some((name) => TILING.includes(name));
  return { os: 'linux', session: 'x11', backend: 'linux-x11', canMove: !tiling, tiling };
}

const current = detect();

function loadWindows() {
  if (current.backend === 'win32') return require('./windows/win32');
  if (current.backend === 'linux-x11') {
    try {
      return require('./windows/linux-x11');
    } catch (err) {
      console.error('[plateforme] sonde X11 indisponible :', err.message);
      current.backend = 'none';
      current.canMove = false;
    }
  }
  return require('./windows/none');
}

const backend = loadWindows();

const windows = {
  start: () => backend.start(),
  stop: () => backend.stop(),
  act: (command, id) => backend.act(command, id),
  move: (id, x, y) => (current.canMove ? backend.move(id, x, y) : false)
};

function mouseOptions() {
  return current.os === 'linux' ? {} : { forward: true };
}

function usesCursorPolling() {
  return current.os === 'linux';
}

function info() {
  return {
    os: current.os,
    session: current.session,
    backend: current.backend,
    canMove: current.canMove,
    tiling: current.tiling,
    managesWindows: current.backend !== 'none'
  };
}

module.exports = { info, windows, cursor, mouseOptions, usesCursorPolling };
