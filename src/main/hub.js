// hub.js refs des fenêtres

'use strict';

const refs = {
  overlay: null,
  settings: null,
  tray: null
};

function setOverlay(win) {
  refs.overlay = win;
}
function getOverlay() {
  return refs.overlay && !refs.overlay.isDestroyed() ? refs.overlay : null;
}

function setSettings(win) {
  refs.settings = win;
}
function getSettings() {
  return refs.settings && !refs.settings.isDestroyed() ? refs.settings : null;
}

function setTray(tray) {
  refs.tray = tray;
}

function toOverlay(channel, payload) {
  const win = getOverlay();
  if (win) win.webContents.send(channel, payload);
}

function toSettings(channel, payload) {
  const win = getSettings();
  if (win) win.webContents.send(channel, payload);
}

function broadcast(channel, payload) {
  toOverlay(channel, payload);
  toSettings(channel, payload);
}

module.exports = {
  setOverlay,
  getOverlay,
  setSettings,
  getSettings,
  setTray,
  toOverlay,
  toSettings,
  broadcast
};
