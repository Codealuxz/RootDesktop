// win32.js les fenêtres ouvertes lues par win-probe.ps1

'use strict';

const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const hub = require('../../hub');

const PROBE = path
  .join(__dirname, '..', '..', '..', '..', 'scripts', 'win-probe.ps1')
  .replace(`${path.sep}app.asar${path.sep}`, `${path.sep}app.asar.unpacked${path.sep}`);
const PS_ARGS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass'];
const CMD_FILE = path.join(os.tmpdir(), `rootdesktop-cmd-${process.pid}.txt`);

let child = null;
let buffer = '';

function normalise(payload) {
  const raw = payload && payload.wins;
  if (!raw) return [];
  const list = Array.isArray(raw) ? raw : [raw];
  return list
    .filter((w) => w && Number.isFinite(w.x) && Number.isFinite(w.y) && w.w > 0 && w.h > 0)
    .map((w) => ({
      id: String(w.id),
      x: w.x,
      y: w.y,
      w: w.w,
      h: w.h,
      zoomed: Boolean(w.z)
    }));
}

// cmd to win-probe.ps1

function drop_cmd_file() {
  try {
    fs.unlinkSync(CMD_FILE);
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('[fenêtres] fichier de commandes verrouillé :', err.message);
  }
}

function send(line) {
  const tmp = `${CMD_FILE}.tmp`;
  try {
    fs.writeFileSync(tmp, `${line}\n`, 'utf8');
    fs.renameSync(tmp, CMD_FILE);
    return true;
  } catch (err) {
    console.error('[fenêtres] commande non transmise :', err.message);
    return false;
  }
}

// start stop win-probe.ps1

function start() {
  if (child) return;
  drop_cmd_file();

  try {
    child = spawn('powershell.exe', PS_ARGS.concat(['-File', PROBE, '120', CMD_FILE]), { windowsHide: true });
  } catch (err) {
    console.error('[fenêtres] sonde impossible à lancer :', err.message);
    child = null;
    return;
  }

  child.stdout.on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i).trim();
      buffer = buffer.slice(i + 1);
      if (!line) continue;
      try {
        hub.toOverlay('windows:list', normalise(JSON.parse(line)));
      } catch (err) {
        console.error('[fenêtres] ligne de sonde illisible :', err.message);
      }
    }
    if (buffer.length > 64000) buffer = '';
  });

  child.on('exit', () => {
    child = null;
  });
  child.on('error', (err) => {
    console.error('[fenêtres] sonde interrompue :', err.message);
    child = null;
  });
}

function stop() {
  if (!child) return;
  try {
    child.kill();
  } catch (err) {
    console.error('[fenêtres] arrêt de la sonde :', err.message);
  }
  child = null;
  drop_cmd_file();
}

// actions sur une fenêtre

function move(id, x, y) {
  if (!child) return false;
  return send(`move ${Number(id)} ${Math.round(x)} ${Math.round(y)}`);
}

function act(command, id) {
  if (command !== 'minimize') return;
  if (child && send(`minimize ${Number(id)}`)) return;

  const inline = [
    "Add-Type -Namespace RW -Name U -MemberDefinition '",
    '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int c);\';'
  ].join('');

  execFile(
    'powershell.exe',
    PS_ARGS.concat(['-Command', `${inline}[void][RW.U]::ShowWindow([IntPtr][int64]${Number(id)},6)`]),
    { windowsHide: true },
    (err) => {
      if (err) console.error('[fenêtres] réduction impossible :', err.message);
    }
  );
}

module.exports = { start, stop, act, move };
