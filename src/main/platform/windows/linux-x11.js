// linux-x11.js les fenêtres ouvertes lues via EWMH

'use strict';

const x11 = require('x11');
const hub = require('../../hub');

const ATOM_NAMES = [
  '_NET_CLIENT_LIST_STACKING',
  '_NET_CLIENT_LIST',
  '_NET_WM_WINDOW_TYPE',
  '_NET_WM_WINDOW_TYPE_NORMAL',
  '_NET_WM_STATE',
  '_NET_WM_STATE_HIDDEN',
  '_NET_WM_STATE_SKIP_TASKBAR',
  '_NET_WM_STATE_MAXIMIZED_VERT',
  '_NET_WM_NAME',
  '_NET_FRAME_EXTENTS',
  '_NET_WM_PID',
  '_NET_MOVERESIZE_WINDOW',
  'WM_CHANGE_STATE'
];

const SCAN_MS = 150;
const RETRY_MS = 4000;
const REJECT_TTL = 2000;
const MIN_W = 120;
const MIN_H = 80;
const OWN_TITLE = 'RootDesktop';
const ICONIC_STATE = 3;
const SOURCE_PAGER = 2;
const MOVE_FLAGS = (1 << 8) | (1 << 9) | (SOURCE_PAGER << 12);
const SEND_MASK = x11.eventMask.SubstructureNotify | x11.eventMask.SubstructureRedirect;
const QUIET_ERRORS = [3, 9];

let client = null;
let root = 0;
let atoms = null;
let timer = null;
let retry = null;
let scanning = false;
let stopped = true;
let stable = new Map();
let frames = new Map();

function ask(name, args) {
  return new Promise((resolve) => {
    if (!client) {
      resolve(null);
      return;
    }
    let done = false;
    const settle = (value) => {
      if (!done) {
        done = true;
        resolve(value);
      }
      return true;
    };
    try {
      client[name](...args, (err, res) => (err ? settle(null) : settle(res)));
    } catch (err) {
      settle(null);
    }
  });
}

function prop(wid, atom, length) {
  return ask('GetProperty', [0, wid, atom, 0, 0, length || 1024]);
}

function cards(reply) {
  const out = [];
  if (!reply || !reply.data || reply.format !== 32) return out;
  for (let i = 0; i + 4 <= reply.data.length; i += 4) out.push(reply.data.readUInt32LE(i));
  return out;
}

function text(reply) {
  if (!reply || !reply.data || !reply.data.length) return '';
  return reply.data.toString('utf8').replace(/\0+$/, '').trim();
}

async function describe(wid, now) {
  const cached = stable.get(wid);
  if (cached && (cached.usable || now - cached.at < REJECT_TTL)) return cached.usable;

  const [attrs, type, pid, named] = await Promise.all([
    ask('GetWindowAttributes', [wid]),
    prop(wid, atoms._NET_WM_WINDOW_TYPE, 32),
    prop(wid, atoms._NET_WM_PID, 4),
    prop(wid, atoms._NET_WM_NAME, 256)
  ]);

  let name = text(named);
  if (!name) name = text(await prop(wid, client.atoms.WM_NAME, 256));

  const types = cards(type);
  const owners = cards(pid);
  const usable = Boolean(
    attrs &&
    !attrs.overrideRedirect &&
    name &&
    name !== OWN_TITLE &&
    (!types.length || types.includes(atoms._NET_WM_WINDOW_TYPE_NORMAL)) &&
    (!owners.length || owners[0] !== process.pid)
  );

  stable.set(wid, { usable, at: now });
  return usable;
}

async function decorated(wid) {
  const cached = frames.get(wid);
  if (cached !== undefined) return cached;

  let current = wid;
  for (let hop = 0; hop < 8; hop += 1) {
    const tree = await ask('QueryTree', [current]);
    if (!tree || !tree.parent || tree.parent === tree.root) break;
    current = tree.parent;
  }
  frames.set(wid, current);
  return current;
}

async function outerBox(wid, geom, frame) {
  if (frame.length >= 4) {
    const origin = await ask('TranslateCoordinates', [wid, root, 0, 0]);
    if (!origin) return null;
    return {
      x: origin.destX - frame[0],
      y: origin.destY - frame[2],
      w: geom.width + frame[0] + frame[1],
      h: geom.height + frame[2] + frame[3]
    };
  }

  const outer = await decorated(wid);
  if (outer !== wid) {
    const [shell, corner] = await Promise.all([
      ask('GetGeometry', [outer]),
      ask('TranslateCoordinates', [outer, root, 0, 0])
    ]);
    if (shell && corner && shell.width > 0 && shell.height > 0) {
      return { x: corner.destX, y: corner.destY, w: shell.width, h: shell.height };
    }
  }

  const origin = await ask('TranslateCoordinates', [wid, root, 0, 0]);
  if (!origin) return null;
  return { x: origin.destX, y: origin.destY, w: geom.width, h: geom.height };
}

async function measure(wid) {
  const [geom, state, extents] = await Promise.all([
    ask('GetGeometry', [wid]),
    prop(wid, atoms._NET_WM_STATE, 32),
    prop(wid, atoms._NET_FRAME_EXTENTS, 4)
  ]);
  if (!geom || geom.width < 1 || geom.height < 1) return null;

  const flags = cards(state);
  if (flags.includes(atoms._NET_WM_STATE_HIDDEN)) return null;
  if (flags.includes(atoms._NET_WM_STATE_SKIP_TASKBAR)) return null;

  const box = await outerBox(wid, geom, cards(extents));
  if (!box || box.w < MIN_W || box.h < MIN_H) return null;

  return {
    id: String(wid),
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    zoomed: flags.includes(atoms._NET_WM_STATE_MAXIMIZED_VERT)
  };
}

async function listWindows() {
  let stacking = cards(await prop(root, atoms._NET_CLIENT_LIST_STACKING, 4096));
  if (!stacking.length) stacking = cards(await prop(root, atoms._NET_CLIENT_LIST, 4096));
  if (!stacking.length) return [];

  const live = new Set(stacking);
  for (const wid of stable.keys()) {
    if (!live.has(wid)) stable.delete(wid);
  }
  for (const wid of frames.keys()) {
    if (!live.has(wid)) frames.delete(wid);
  }

  const now = Date.now();
  const ordered = stacking.slice().reverse();
  const keep = await Promise.all(ordered.map((wid) => describe(wid, now)));
  const wanted = ordered.filter((wid, i) => keep[i]);
  const measured = await Promise.all(wanted.map((wid) => measure(wid)));
  return measured.filter(Boolean);
}

async function scan() {
  if (scanning || stopped || !client || !atoms) return;
  scanning = true;
  try {
    const list = await listWindows();
    if (!stopped) hub.toOverlay('windows:list', list);
  } catch (err) {
    console.error('[fenêtres] scan X11 interrompu :', err.message);
  } finally {
    scanning = false;
  }
}

function toRoot(wid, messageType, data) {
  if (!client || !atoms) return false;
  try {
    client.SendEvent(root, 0, SEND_MASK, {
      name: 'ClientMessage',
      format: 32,
      seq: 0,
      wid,
      message_type: messageType,
      data
    });
    return true;
  } catch (err) {
    console.error('[fenêtres] message X11 non transmis :', err.message);
    return false;
  }
}

function move(id, x, y) {
  const wid = Number(id);
  if (!Number.isFinite(wid) || !wid) return false;
  return toRoot(wid, atoms && atoms._NET_MOVERESIZE_WINDOW, [MOVE_FLAGS, Math.round(x), Math.round(y), 0, 0]);
}

function act(command, id) {
  if (command !== 'minimize') return;
  const wid = Number(id);
  if (!Number.isFinite(wid) || !wid) return;
  toRoot(wid, atoms && atoms.WM_CHANGE_STATE, [ICONIC_STATE, 0, 0, 0, 0]);
}

function planRetry() {
  if (retry || stopped) return;
  retry = setTimeout(() => {
    retry = null;
    if (!stopped) connect();
  }, RETRY_MS);
}

function teardown() {
  if (timer) clearInterval(timer);
  timer = null;
  scanning = false;
  stable = new Map();
  frames = new Map();
  atoms = null;
  const doomed = client;
  client = null;
  if (!doomed) return;
  try {
    doomed.terminate();
  } catch (err) {
    console.error('[fenêtres] fermeture X11 :', err.message);
  }
}

async function resolveAtoms() {
  const found = {};
  for (const name of ATOM_NAMES) {
    const atom = await ask('InternAtom', [false, name]);
    if (!atom) return null;
    found[name] = atom;
  }
  return found;
}

function connect() {
  x11.createClient((err, display) => {
    if (stopped) return;
    if (err || !display) {
      console.error('[fenêtres] serveur X11 injoignable :', (err && err.message) || 'aucun affichage');
      planRetry();
      return;
    }

    client = display.client;
    root = display.screen[0].root;

    client.on('error', (fault) => {
      if (fault && QUIET_ERRORS.includes(fault.error)) return;
      console.error('[fenêtres] erreur X11 :', (fault && fault.message) || fault);
    });
    client.on('end', () => {
      if (stopped) return;
      teardown();
      planRetry();
    });

    resolveAtoms().then((found) => {
      if (stopped || !client) return;
      if (!found) {
        console.error('[fenêtres] atomes EWMH indisponibles, gestion des fenêtres désactivée.');
        teardown();
        return;
      }
      atoms = found;
      timer = setInterval(scan, SCAN_MS);
      scan();
    });
  });
}

function start() {
  if (!stopped) return;
  stopped = false;
  connect();
}

function stop() {
  stopped = true;
  if (retry) clearTimeout(retry);
  retry = null;
  teardown();
}

module.exports = { start, stop, act, move };
