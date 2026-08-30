// build-voices.js pré calcule les répliques en wav
// usage npm run voices

'use strict';

const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const piperPaths = require('../src/main/platform/piper');

const ROOT = path.join(__dirname, '..');
const MODEL = 'fr_FR-tom-medium.onnx';
const PITCH = 1.12;
const LENGTH_SCALE = (0.88 * PITCH).toFixed(3);
const OUT = path.join(ROOT, 'voices');

function locate() {
  const candidates = [];
  if (process.env.PIPER_EXE) {
    candidates.push({
      exe: process.env.PIPER_EXE,
      model: process.env.PIPER_MODEL || path.join(path.dirname(process.env.PIPER_EXE), MODEL)
    });
  }
  for (const dir of piperPaths.vendorDirs(ROOT)) {
    candidates.push({
      exe: path.join(dir, piperPaths.binaryName()),
      model: path.join(dir, MODEL)
    });
  }

  for (const c of candidates) {
    if (fs.existsSync(c.exe) && fs.existsSync(c.model)) return c;
  }
  return null;
}

function key(text) {
  return crypto.createHash('sha1').update(`${MODEL}|${LENGTH_SCALE}|${PITCH}|${text}`).digest('hex');
}

function raisePitch(file) {
  const wav = fs.readFileSync(file);
  if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF') return;
  wav.writeUInt32LE(Math.round(wav.readUInt32LE(24) * PITCH), 24);
  wav.writeUInt32LE(Math.round(wav.readUInt32LE(28) * PITCH), 28);
  fs.writeFileSync(file, wav);
}

const piper = locate();
if (!piper) {
  console.error(`Piper introuvable dans vendor/ (il faut ${piperPaths.binaryName()} et ${MODEL}).`);
  console.error(
    'Pour pointer une autre installation : PIPER_EXE=... PIPER_MODEL=... node scripts/build-voices.js'
  );
  process.exit(1);
}

const bank = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'lines.json'), 'utf8'));
const lines = Object.values(bank.categories)
  .flat()
  .map((t) => String(t).replace(/\s+/g, ' ').trim())
  .filter((t) => t && !t.includes('{'));

fs.mkdirSync(OUT, { recursive: true });

const wanted = new Set(lines.map((t) => `${key(t)}.wav`));
let dropped = 0;
for (const file of fs.readdirSync(OUT)) {
  if (file.endsWith('.wav') && !wanted.has(file)) {
    fs.unlinkSync(path.join(OUT, file));
    dropped += 1;
  }
}

let index = 0;
let made = 0;
const started = Date.now();

(function next() {
  if (index >= lines.length) {
    const size = fs.readdirSync(OUT).reduce((sum, f) => sum + fs.statSync(path.join(OUT, f)).size, 0);
    console.log(`${lines.length} répliques, ${made} générées, ${dropped} obsolètes retirées`);
    console.log(
      `${(size / 1024 / 1024).toFixed(1)} Mo dans voices/, en ${((Date.now() - started) / 1000).toFixed(0)} s`
    );
    return;
  }

  const text = lines[index];
  index += 1;
  const target = path.join(OUT, `${key(text)}.wav`);
  if (fs.existsSync(target)) {
    next();
    return;
  }

  made += 1;
  const child = execFile(
    piper.exe,
    ['--model', piper.model, '--length_scale', LENGTH_SCALE, '--output_file', target],
    { windowsHide: true, timeout: 20000 },
    (err) => {
      if (!err && fs.existsSync(target)) raisePitch(target);
      next();
    }
  );
  child.on('error', (err) => {
    console.error('[voix] piper injoignable :', err.message);
    next();
  });
  try {
    child.stdin.end(text, 'utf8');
  } catch (err) {
    console.error('[voix] texte non transmis à piper :', err.message);
  }
})();
