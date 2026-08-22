// system-watch.js inactivité veille batterie

'use strict';

const { powerMonitor } = require('electron');
const hub = require('./hub');

const IDLE_THRESHOLD_S = 300;
const POLL_MS = 20000;

let timer = null;
let idle = false;

function poll() {
  let seconds = 0;
  try {
    seconds = powerMonitor.getSystemIdleTime();
  } catch (err) {
    return;
  }
  if (!idle && seconds >= IDLE_THRESHOLD_S) {
    idle = true;
    hub.toOverlay('system:event', { type: 'idle', seconds });
  } else if (idle && seconds < 5) {
    idle = false;
    hub.toOverlay('system:event', { type: 'active' });
  }
}

function start() {
  if (timer) return;
  timer = setInterval(poll, POLL_MS);
  powerMonitor.on('suspend', () => hub.toOverlay('system:event', { type: 'suspend' }));
  powerMonitor.on('resume', () => hub.toOverlay('system:event', { type: 'resume' }));
  powerMonitor.on('lock-screen', () => hub.toOverlay('system:event', { type: 'lock' }));
  powerMonitor.on('unlock-screen', () => hub.toOverlay('system:event', { type: 'unlock' }));
  powerMonitor.on('on-battery', () => hub.toOverlay('system:event', { type: 'on-battery' }));
  powerMonitor.on('on-ac', () => hub.toOverlay('system:event', { type: 'on-ac' }));
}

function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

module.exports = { start, stop };
