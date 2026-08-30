// cursor.js sonde le curseur, faute de forward sur Linux

'use strict';

const { screen } = require('electron');
const hub = require('../hub');

const FAST_MS = 16;
const IDLE_MS = 120;
const RESYNC_MS = 400;

let timer = null;
let period = 0;
let running = false;
let lastX = null;
let lastY = null;
let lastSent = 0;

function poll() {
  const win = hub.getOverlay();
  if (!win || win.isDestroyed()) return;

  let point = null;
  let bounds = null;
  try {
    point = screen.getCursorScreenPoint();
    bounds = win.getBounds();
  } catch (err) {
    return;
  }

  const x = point.x - bounds.x;
  const y = point.y - bounds.y;
  const now = Date.now();
  if (x === lastX && y === lastY && now - lastSent < RESYNC_MS) return;
  lastX = x;
  lastY = y;
  lastSent = now;
  hub.toOverlay('cursor:move', { x, y });
}

function arm(ms) {
  if (timer && period === ms) return;
  if (timer) clearInterval(timer);
  period = ms;
  timer = setInterval(poll, ms);
}

function start() {
  if (running) return;
  running = true;
  arm(FAST_MS);
}

function stop() {
  running = false;
  if (timer) clearInterval(timer);
  timer = null;
  period = 0;
  lastX = null;
  lastY = null;
}

function setInteractive(interactive) {
  if (!running) return;
  arm(interactive ? IDLE_MS : FAST_MS);
  lastX = null;
  lastY = null;
}

module.exports = { start, stop, setInteractive };
