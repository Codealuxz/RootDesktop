'use strict';

window.RD = window.RD || {};

const FALLBACK = {
  hello: ['Me revoilà.'],
  noKey: ['Sans clé Gemini je ne peux pas parler. Ouvre les réglages.']
};

function load() {
  let file = null;
  try {
    file = window.root && window.root.lines ? window.root.lines() : null;
  } catch (err) {
    file = null;
  }
  if (!file || typeof file !== 'object') return FALLBACK;

  const merged = Object.assign({}, FALLBACK);
  for (const [key, list] of Object.entries(file)) {
    if (Array.isArray(list) && list.length) merged[key] = list;
  }
  return merged;
}

const BANK = load();
const lastPick = {};

function pick(category, vars) {
  const list = BANK[category];
  if (!list || !list.length) return '';
  let index = 0;
  if (list.length > 1) {
    index = Math.floor(Math.random() * list.length);
    if (lastPick[category] === index) index = (index + 1) % list.length;
  }
  lastPick[category] = index;
  let texte = list[index];
  if (vars) {
    for (const [nom, valeur] of Object.entries(vars)) {
      texte = texte.split(`{${nom}}`).join(String(valeur));
    }
  }
  return texte;
}

window.RD.lines = { pick };
