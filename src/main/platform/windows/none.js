// none.js aucune gestion des fenêtres (Wayland, sans serveur X)

'use strict';

const hub = require('../../hub');

let sent = false;

function start() {
  if (sent) return;
  sent = true;
  setTimeout(() => hub.toOverlay('windows:list', []), 500);
}

function stop() {
  sent = false;
}

function move() {
  return false;
}

function act() {}

module.exports = { start, stop, act, move };
