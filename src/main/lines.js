// lines.js répliques locales

'use strict';

const path = require('path');
const { readJson } = require('./json-file');

const FILE = path.join(__dirname, '..', '..', 'assets', 'lines.json');

let bank = null;

function all() {
  if (!bank) bank = (readJson(FILE, {}) || {}).categories || {};
  return bank;
}

function pick(category) {
  const list = all()[category];
  if (!Array.isArray(list) || !list.length) return 'Je bloque.';
  return list[Math.floor(Math.random() * list.length)];
}

function speakable() {
  return Object.values(all())
    .filter(Array.isArray)
    .flat()
    .filter((t) => !String(t).includes('{'));
}

module.exports = { all, pick, speakable };
