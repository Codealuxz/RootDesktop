// prompts.js instructions gemini

'use strict';

const path = require('path');
const { readJson } = require('./json-file');

const FILE = path.join(__dirname, '..', '..', 'assets', 'prompts.json');

const FALLBACK = {
  system: [
    'Tu es Root, la mascotte pixel art qui vit sur le bureau de ton humain. Réponds en français, en deux phrases maximum, sans liste ni markdown.'
  ],
  mood: { intro: 'Ton humeur du moment :', rules: {} },
  look: {
    prompt: "Regarde cette capture de l'écran de ton humain et réagis en une phrase.",
    system: '',
    historyEntry: "[Root a regardé l'écran]"
  },
  spontaneous: 'Dis spontanément une petite phrase à ton humain. Contexte : {contexte}.'
};

let cache = null;

function all() {
  if (!cache) {
    const raw = readJson(FILE, null);
    if (!raw) console.error('[prompts] assets/prompts.json illisible, repli minimal utilisé');
    cache = Object.assign({}, FALLBACK, raw || {});
  }
  return cache;
}

function fill(text, vars) {
  return Object.entries(vars || {}).reduce(
    (out, [nom, valeur]) => out.split(`{${nom}}`).join(String(valeur)),
    String(text || '')
  );
}

module.exports = { all, fill };
