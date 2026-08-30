// voice-piper.js synthèse vocale

'use strict';

const { app } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const config = require('./config-store');
const piperPaths = require('./platform/piper');

const MODEL = 'fr_FR-tom-medium.onnx';
const MAX_CHARS = 400;

const DEFAULT_PITCH = 1.12;
const DEFAULT_RATE = 0.88;

const ROOT_DIR = path.join(__dirname, '..', '..');
const SHIPPED_DIR = path.join(process.resourcesPath || '', 'piper');
const VENDOR_DIRS = piperPaths.vendorDirs(ROOT_DIR);

let resolved = null;

function normalise(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_CHARS);
}

function tuning() {
  const cfg = config.get() || {};
  const pitch = Number.isFinite(cfg.voicePitch) ? cfg.voicePitch : DEFAULT_PITCH;
  const rate = Number.isFinite(cfg.voiceRate) ? cfg.voiceRate : DEFAULT_RATE;
  return { pitch, lengthScale: (rate * pitch).toFixed(3) };
}

// moteur piper

function locate() {
  if (resolved !== null) return resolved;

  const cfg = config.get();
  const exeName = piperPaths.binaryName();
  const dirs = [SHIPPED_DIR, ...VENDOR_DIRS, path.join(app.getPath('userData'), 'piper')];
  const candidates = [
    { exe: cfg.piperExe, model: cfg.piperModel },
    ...dirs.map((dir) => ({
      exe: path.join(dir, exeName),
      model: path.join(dir, MODEL)
    }))
  ];

  resolved =
    candidates.find((c) => c.exe && c.model && fs.existsSync(c.exe) && fs.existsSync(c.model)) || false;
  return resolved;
}

// cache des wav

function cacheDir() {
  const dir = path.join(app.getPath('userData'), 'voice-cache');
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch (err) {
    console.error('[voix] cache inaccessible :', err.message);
  }
  return dir;
}

function voicesDir() {
  return path.join(process.resourcesPath || '', 'voices');
}

function voiceKey(text) {
  const { pitch, lengthScale } = tuning();
  return crypto.createHash('sha1').update(`${MODEL}|${lengthScale}|${pitch}|${text}`).digest('hex');
}

function cacheFile(text) {
  const key = voiceKey(text);
  const shipped = path.join(voicesDir(), `${key}.wav`);
  return fs.existsSync(shipped) ? shipped : path.join(cacheDir(), `${key}.wav`);
}

function raisePitch(file, pitch) {
  try {
    const wav = fs.readFileSync(file);
    if (wav.length < 44) return;
    if (wav.toString('ascii', 0, 4) !== 'RIFF') return;
    if (wav.toString('ascii', 8, 12) !== 'WAVE') return;

    wav.writeUInt32LE(Math.round(wav.readUInt32LE(24) * pitch), 24);
    wav.writeUInt32LE(Math.round(wav.readUInt32LE(28) * pitch), 28);
    fs.writeFileSync(file, wav);
  } catch (err) {
    console.error('[voix] pitch non appliqué :', err.message);
  }
}

function asDataUrl(file) {
  try {
    return `data:audio/wav;base64,${fs.readFileSync(file).toString('base64')}`;
  } catch (err) {
    return null;
  }
}

// synthèse

function speak(text, cachedOnly) {
  return new Promise((resolve) => {
    const found = locate();
    const clean = normalise(text);
    if (!found || !clean) {
      resolve(null);
      return;
    }

    const target = cacheFile(clean);
    if (fs.existsSync(target)) {
      resolve(asDataUrl(target));
      return;
    }
    if (cachedOnly) {
      resolve(null);
      return;
    }
    const { pitch, lengthScale } = tuning();
    const child = execFile(
      found.exe,
      ['--model', found.model, '--length_scale', lengthScale, '--output_file', target],
      { windowsHide: true, timeout: 15000 },
      (err) => {
        if (err) {
          resolve(null);
          return;
        }
        try {
          raisePitch(target, pitch);
          resolve(asDataUrl(target));
        } catch (readErr) {
          resolve(null);
        }
      }
    );

    child.on('error', () => resolve(null));
    try {
      child.stdin.end(clean, 'utf8');
    } catch (writeErr) {
      resolve(null);
    }
  });
}

async function prewarm(list) {
  if (!locate() || !Array.isArray(list)) return 0;
  let made = 0;
  for (const text of list) {
    const clean = normalise(text);
    if (!clean || fs.existsSync(cacheFile(clean))) continue;

    const done = await speak(clean);
    if (done) made += 1;

    await new Promise((r) => setTimeout(r, 60));
  }
  return made;
}

function count(dir) {
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith('.wav')).length;
  } catch (err) {
    return 0;
  }
}

function info() {
  const found = locate();
  const { pitch, lengthScale } = tuning();
  const livre =
    found && (found.exe.startsWith(SHIPPED_DIR) || VENDOR_DIRS.some((d) => found.exe.startsWith(d)));
  return {
    available: Boolean(found),
    source: found ? (livre ? 'livré' : 'installé') : 'aucune',
    exe: found ? found.exe : null,
    model: MODEL,
    pitch,
    lengthScale: Number(lengthScale),
    shipped: count(voicesDir()),
    cached: count(cacheDir())
  };
}

module.exports = { speak, prewarm, info };
