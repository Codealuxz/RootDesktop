// config-store.js les réglages

'use strict';

const { app } = require('electron');
const path = require('path');
const { readJson, writeJson } = require('./json-file');

const DEFAULTS = {
  geminiApiKey: '',
  model: 'gemini-2.5-flash',
  fallbackModel: 'gemini-3.5-flash',
  spontaneousChat: true,
  spontaneousCooldownMinutes: 10,
  spontaneousVision: false,
  visionCooldownMinutes: 10,
  scale: 3,
  showStatusPanel: true,
  voiceEnabled: true,
  voicePitch: 1.12,
  voiceRate: 0.88,
  piperExe: '',
  piperModel: '',
  disableHardwareAcceleration: false,
  displayId: null,
  onboarded: false
};

const RANGES = {
  scale: [2, 14],
  spontaneousCooldownMinutes: [1, 240],
  visionCooldownMinutes: [1, 240],
  voicePitch: [0.85, 1.4],
  voiceRate: [0.6, 1.3]
};

let cache = null;

function filePath() {
  return path.join(app.getPath('userData'), 'config.json');
}

// relecture du json

function accepts(fallback, value) {
  if (fallback === null) return value === null || Number.isFinite(value) || typeof value === 'string';
  if (typeof fallback === 'number') return Number.isFinite(value);
  return typeof value === typeof fallback;
}

function sanitize(raw) {
  const out = Object.assign({}, DEFAULTS);
  const src = raw && typeof raw === 'object' ? raw : {};
  for (const [key, fallback] of Object.entries(DEFAULTS)) {
    if (accepts(fallback, src[key])) out[key] = src[key];
  }
  for (const [key, [min, max]] of Object.entries(RANGES)) {
    out[key] = Math.min(max, Math.max(min, out[key]));
  }
  if (!out.model) out.model = DEFAULTS.model;
  return out;
}

function load() {
  cache = sanitize(readJson(filePath()));
  return cache;
}

function get() {
  return cache || load();
}

function set(patch) {
  cache = sanitize(Object.assign({}, get(), patch || {}));
  writeJson(filePath(), cache);
  return cache;
}

function publicView() {
  const { geminiApiKey, ...view } = get();
  view.hasApiKey = Boolean(geminiApiKey);
  view.apiKeyHint = geminiApiKey ? `${geminiApiKey.slice(0, 6)}…${geminiApiKey.slice(-4)}` : '';
  return view;
}

module.exports = { get, set, load, publicView, filePath };
