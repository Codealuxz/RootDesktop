// pet-store.js les 4 jauges

'use strict';

const { app } = require('electron');
const path = require('path');
const { readJson, writeJson } = require('./json-file');

const DEFAULT_STATE = {
  satiety: 80,
  energy: 85,
  mood: 75,
  affection: 60,
  asleep: false,
  bornAt: 0,
  lastTick: 0,
  stats: { feeds: 0, pets: 0, plays: 0, chats: 0, looks: 0, naps: 0 }
};

const RATES = {
  awake: { satiety: -8, energy: -6, affection: -3 },

  asleep: { satiety: -3, energy: 60, affection: -1.5 }
};
const MOOD_PULL_PER_HOUR = 14;
const OFFLINE_CAP_HOURS = 48;
const STEP_MINUTES = 10;

let state = null;
let dirty = false;

function filePath() {
  return path.join(app.getPath('userData'), 'pet-state.json');
}

function clamp(v) {
  return Math.min(100, Math.max(0, v));
}

function sanitize(raw) {
  const out = structuredClone(DEFAULT_STATE);
  const src = raw && typeof raw === 'object' ? raw : {};
  const stats = src.stats && typeof src.stats === 'object' ? src.stats : {};

  for (const key of ['satiety', 'energy', 'mood', 'affection']) {
    if (Number.isFinite(src[key])) out[key] = clamp(src[key]);
  }
  for (const key of ['bornAt', 'lastTick']) {
    if (Number.isFinite(src[key])) out[key] = src[key];
  }
  for (const key of Object.keys(DEFAULT_STATE.stats)) {
    if (Number.isFinite(stats[key])) out.stats[key] = stats[key];
  }
  if (typeof src.asleep === 'boolean') out.asleep = src.asleep;

  const now = Date.now();
  if (!out.bornAt) out.bornAt = now;
  if (!out.lastTick) out.lastTick = now;
  return out;
}

// décroissance

function moodTarget(s) {
  return clamp(s.satiety * 0.3 + s.energy * 0.25 + s.affection * 0.45);
}

function advance(s, hours) {
  if (hours <= 0) return s;
  const taux = s.asleep ? RATES.asleep : RATES.awake;
  s.satiety = clamp(s.satiety + taux.satiety * hours);
  s.energy = clamp(s.energy + taux.energy * hours);
  s.affection = clamp(s.affection + taux.affection * hours);

  const cible = moodTarget(s);
  const pull = Math.min(1, (MOOD_PULL_PER_HOUR * hours) / 100);
  s.mood = clamp(s.mood + (cible - s.mood) * pull);

  if (!s.asleep && s.energy <= 6) {
    s.asleep = true;
    s.stats.naps += 1;
  } else if (s.asleep && s.energy >= 96) s.asleep = false;
  return s;
}

function catchUp(now) {
  const ecouleMs = Math.max(0, now - state.lastTick);
  const rattrapeMs = Math.min(ecouleMs, OFFLINE_CAP_HOURS * 3600 * 1000);
  let reste = rattrapeMs;
  const trancheMs = STEP_MINUTES * 60 * 1000;
  while (reste > 0) {
    const tranche = Math.min(trancheMs, reste);
    advance(state, tranche / 3600000);
    reste -= tranche;
  }
  state.lastTick = now;
  if (rattrapeMs > 0) dirty = true;
  return rattrapeMs / 3600000;
}

function load() {
  state = sanitize(readJson(filePath()));
  const offlineHours = catchUp(Date.now());
  return { state: get(), offlineHours };
}

function get() {
  if (!state) load();
  return {
    satiety: Math.round(state.satiety),
    energy: Math.round(state.energy),
    mood: Math.round(state.mood),
    affection: Math.round(state.affection),
    asleep: state.asleep,
    bornAt: state.bornAt,
    ageDays: Math.floor((Date.now() - state.bornAt) / 86400000),
    stats: Object.assign({}, state.stats),
    overall: Math.round((state.satiety + state.energy + state.mood + state.affection) / 4)
  };
}

function tick() {
  if (!state) load();
  const now = Date.now();
  advance(state, Math.max(0, now - state.lastTick) / 3600000);
  state.lastTick = now;
  dirty = true;
  return get();
}

// actions

const FOODS = {
  berry: { satiety: 18, mood: 4, energy: 0, label: 'baie' },
  bread: { satiety: 30, mood: 3, energy: 4, label: 'pain' },
  cake: { satiety: 22, mood: 14, energy: 16, label: 'gâteau' },
  soup: { satiety: 38, mood: 6, energy: 24, label: 'soupe' }
};

function applyAction(type, payload) {
  if (!state) load();
  tick();
  const result = { type, ok: true, note: null };

  switch (type) {
    case 'feed': {
      const food = FOODS[(payload && payload.food) || 'berry'] || FOODS.berry;
      if (state.satiety > 94) {
        state.mood = clamp(state.mood - 8);
        result.note = 'full';
      } else {
        state.satiety = clamp(state.satiety + food.satiety);
        state.mood = clamp(state.mood + food.mood);
        state.energy = clamp(state.energy + (food.energy || 0));
        state.stats.feeds += 1;
      }
      result.food = food.label;
      if (state.asleep) state.asleep = false;
      break;
    }
    case 'pet': {
      state.affection = clamp(state.affection + 1.6);
      state.mood = clamp(state.mood + 1.1);
      state.stats.pets += 1;
      break;
    }
    case 'play': {
      if (state.energy < 12) {
        result.ok = false;
        result.note = 'tired';
        break;
      }
      state.mood = clamp(state.mood + 13);
      state.affection = clamp(state.affection + 5);
      state.energy = clamp(state.energy - 7);
      state.stats.plays += 1;
      if (state.asleep) state.asleep = false;
      break;
    }
    case 'sleep': {
      state.asleep = true;
      break;
    }
    case 'wake': {
      state.asleep = false;
      break;
    }
    case 'chat': {
      state.stats.chats += 1;
      state.mood = clamp(state.mood + 1.5);
      state.affection = clamp(state.affection + 0.8);
      break;
    }
    case 'look': {
      state.stats.looks += 1;
      state.mood = clamp(state.mood + 1);
      break;
    }
    case 'throw': {
      state.mood = clamp(state.mood - 3);
      break;
    }
    default:
      result.ok = false;
      result.note = 'unknown';
  }

  dirty = true;
  result.state = get();
  return result;
}

// debug

function debugSet(patch) {
  if (!state) load();
  const src = patch && typeof patch === 'object' ? patch : {};
  for (const key of ['satiety', 'energy', 'mood', 'affection']) {
    if (Number.isFinite(src[key])) state[key] = clamp(src[key]);
  }
  if (typeof src.asleep === 'boolean') state.asleep = src.asleep;
  state.lastTick = Date.now();
  dirty = true;
  return get();
}

function reset() {
  state = sanitize(null);
  dirty = true;
  save(true);
  return get();
}

function save(force) {
  if (!state || (!dirty && !force)) return;
  if (writeJson(filePath(), state)) dirty = false;
}

// résumé envoye a gemni

function describe() {
  const s = get();
  const niveau = (v) => (v >= 75 ? 'élevé' : v >= 45 ? 'moyen' : v >= 20 ? 'bas' : 'critique');
  return [
    `faim: ${100 - s.satiety}/100 (satiété ${s.satiety}, ${niveau(s.satiety)})`,
    `énergie: ${s.energy}/100 (${niveau(s.energy)})`,
    `humeur: ${s.mood}/100 (${niveau(s.mood)})`,
    `affection: ${s.affection}/100 (${niveau(s.affection)})`,
    s.asleep ? 'il somnole' : 'il est éveillé',
    `âge: ${s.ageDays} jour(s)`
  ].join(', ');
}

module.exports = { load, get, tick, applyAction, save, reset, describe, debugSet };
