// gemini.js api google

'use strict';

const { app } = require('electron');
const path = require('path');
const { readJson, writeJson } = require('./json-file');
const { pick: line } = require('./lines');
const prompts = require('./prompts');
const config = require('./config-store');
const pet = require('./pet-store');

const API_ROOT = 'https://generativelanguage.googleapis.com/v1beta';
const MIN_INTERVAL_MS = 400;
const REQUEST_TIMEOUT_MS = 30000;
const MAX_HISTORY = 40;

let queue = Promise.resolve();
let lastCallAt = 0;
let history = null;

const unavailable = new Set();

const FREE_TIER = { perDay: 200 };
let usage = null;

// compteur d'appels du jour

function usagePath() {
  return path.join(app.getPath('userData'), 'usage.json');
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function loadUsage() {
  if (!usage || typeof usage !== 'object') {
    usage = readJson(usagePath(), null) || {
      day: today(),
      calls: 0,
      total: 0,
      lastQuotaError: 0
    };
  }
  if (usage.day !== today()) {
    usage.day = today();
    usage.calls = 0;
  }
  return usage;
}

function bumpUsage(quotaError) {
  const u = loadUsage();
  u.calls += 1;
  u.total = (u.total || 0) + 1;
  if (quotaError) u.lastQuotaError = Date.now();
  writeJson(usagePath(), u, false);
}

function getUsage() {
  const u = loadUsage();
  return {
    day: u.day,
    calls: u.calls,
    total: u.total || 0,
    limit: FREE_TIER.perDay,
    remaining: Math.max(0, FREE_TIER.perDay - u.calls),
    quotaHitToday: Boolean(
      u.lastQuotaError && new Date(u.lastQuotaError).toISOString().slice(0, 10) === u.day
    )
  };
}

// historique de conversation

function historyPath() {
  return path.join(app.getPath('userData'), 'history.json');
}

function loadHistory() {
  if (!history) {
    const raw = readJson(historyPath(), null);
    history = Array.isArray(raw) ? raw.slice(-MAX_HISTORY) : [];
  }
  return history;
}

function saveHistory() {
  writeJson(historyPath(), loadHistory());
}

function pushHistory(role, text) {
  const h = loadHistory();
  h.push({ role, parts: [{ text }] });
  history = h.slice(-MAX_HISTORY);
  saveHistory();
}

function clearHistory() {
  history = [];
  saveHistory();
}

// build du system prompt

function matchesRule(rule, value) {
  if (rule.is !== undefined) return value === rule.is;
  if (rule.below !== undefined) return value < rule.below;
  if (rule.above !== undefined) return value > rule.above;
  return false;
}

function moodFlavour() {
  const s = pet.get();
  const { intro, rules } = prompts.all().mood;
  const bouts = Object.entries(rules || {})
    .map(([gauge, list]) => (list.find((rule) => matchesRule(rule, s[gauge])) || {}).text)
    .filter(Boolean);
  return bouts.length ? `${intro} ${bouts.join(' ')}` : '';
}

function systemPrompt(extra) {
  const vars = {
    etat: pet.describe(),
    humeur: moodFlavour(),
    age: pet.get().ageDays
  };
  return prompts
    .all()
    .system.map((bloc) => prompts.fill(bloc, vars))
    .concat(extra || '')
    .filter(Boolean)
    .join('\n\n');
}

function hasKey() {
  return Boolean(config.get().geminiApiKey);
}

// appel http + lecture de la rep

async function callApi(model, body, apiKey) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_ROOT}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {
        'x-goog-api-key': apiKey,
        'content-type': 'application/json'
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch (err) {
      json = null;
    }
    return { status: res.status, ok: res.ok, json, raw: text };
  } finally {
    clearTimeout(timer);
  }
}

function extractText(json) {
  const candidate = json && json.candidates && json.candidates[0];
  if (!candidate) return '';
  const parts = (candidate.content && candidate.content.parts) || [];
  return parts
    .map((p) => p.text || '')
    .join('')
    .trim();
}

function friendlyError(status, json) {
  const message = (json && json.error && json.error.message) || '';
  if (status === 400 && /API key not valid/i.test(message)) return line('errKey');
  if (status === 401 || status === 403) return line('errAccess');
  if (status === 404) return line('errModel');
  if (status === 429) return line('errQuota');
  if (status >= 500) return line('errSlow');
  return message ? `Souci avec Gemini : ${message}` : line('errReach');
}

function buildAttempts(cfg) {
  const seen = new Set();
  return [
    { model: cfg.model, thinking: false },
    { model: cfg.model, thinking: true },
    { model: cfg.fallbackModel, thinking: false }
  ].filter((a) => {
    const signature = `${a.model}|${a.thinking}`;
    if (!a.model || unavailable.has(a.model) || seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
}

// envoi et retry sur les autres modèles

function generate({ parts, extraSystem, useHistory = true, maxOutputTokens = 220, temperature = 1 }) {
  const run = async () => {
    const cfg = config.get();
    if (!cfg.geminiApiKey)
      return {
        ok: false,
        error: 'no-key',
        text: "Je n'ai pas encore de clé Gemini. Ouvre les réglages pour m'en donner une."
      };

    const attente = Math.max(0, MIN_INTERVAL_MS - (Date.now() - lastCallAt));
    if (attente > 0) await new Promise((r) => setTimeout(r, attente));
    lastCallAt = Date.now();

    const contents = [];
    if (useHistory) contents.push(...loadHistory());
    contents.push({ role: 'user', parts });

    const baseBody = {
      systemInstruction: { parts: [{ text: systemPrompt(extraSystem) }] },
      contents,
      generationConfig: {
        temperature,
        maxOutputTokens,
        topP: 0.95
      },
      safetySettings: []
    };

    let essais = buildAttempts(cfg);
    if (!essais.length) {
      unavailable.clear();
      essais = buildAttempts(cfg);
    }
    if (!essais.length) return { ok: false, error: 'no-model', text: line('errModel') };

    let derniereRep = null;
    try {
      for (let i = 0; i < essais.length; i += 1) {
        const attempt = essais[i];
        if (unavailable.has(attempt.model)) continue;

        if (i > 0 && derniereRep && ![200, 400, 403, 404].includes(derniereRep.status)) break;

        const body = structuredClone(baseBody);
        if (!attempt.thinking) body.generationConfig.thinkingConfig = { thinkingBudget: 0 };

        const res = await callApi(attempt.model, body, cfg.geminiApiKey);
        derniereRep = res;

        if (res.status === 404) {
          unavailable.add(attempt.model);
          continue;
        }
        bumpUsage(res.status === 429);

        if (res.ok) {
          const text = extractText(res.json);
          if (!text) {
            const reason =
              res.json &&
              res.json.candidates &&
              res.json.candidates[0] &&
              res.json.candidates[0].finishReason;
            if (reason === 'SAFETY') return { ok: false, error: 'safety', text: line('errRefused') };
            continue;
          }
          return { ok: true, text, model: attempt.model };
        }

        const message = (res.json && res.json.error && res.json.error.message) || '';

        if (res.status === 403 && /model/i.test(message)) {
          unavailable.add(attempt.model);
          continue;
        }
        if (res.status === 400 && /thinking/i.test(message)) continue;
        break;
      }
    } catch (err) {
      if (err.name === 'AbortError') return { ok: false, error: 'timeout', text: line('errTimeout') };
      return { ok: false, error: 'network', text: line('errNetwork') };
    }

    return {
      ok: false,
      error: 'api',
      status: derniereRep ? derniereRep.status : 0,
      text: friendlyError(derniereRep ? derniereRep.status : 0, derniereRep ? derniereRep.json : null)
    };
  };

  queue = queue.then(run, run);
  return queue;
}

// chat vision et phrases spontanées

async function chat(userText) {
  const result = await generate({ parts: [{ text: userText }] });
  if (result.ok) {
    pushHistory('user', userText);
    pushHistory('model', result.text);
  }
  return result;
}

async function look(imageBase64, mimeType, userText) {
  const spec = prompts.all().look;
  const result = await generate({
    parts: [
      { text: (userText && userText.trim()) || spec.prompt },
      { inlineData: { mimeType: mimeType || 'image/jpeg', data: imageBase64 } }
    ],
    extraSystem: spec.system,
    useHistory: false
  });
  if (result.ok) {
    pushHistory('user', spec.historyEntry);
    pushHistory('model', result.text);
  }
  return result;
}

async function spontaneous(context) {
  return generate({
    parts: [{ text: prompts.fill(prompts.all().spontaneous, { contexte: context }) }],
    useHistory: false,
    maxOutputTokens: 120,
    temperature: 1.2
  });
}

async function listModels(apiKeyOverride) {
  const apiKey = apiKeyOverride || config.get().geminiApiKey;
  if (!apiKey) return { ok: false, error: 'no-key', models: [] };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(`${API_ROOT}/models?pageSize=200`, {
      headers: { 'x-goog-api-key': apiKey },
      signal: controller.signal
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, error: friendlyError(res.status, json), models: [] };
    const models = ((json && json.models) || [])
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => ({
        id: String(m.name || '').replace(/^models\//, ''),
        label: m.displayName || '',
        inputTokens: m.inputTokenLimit || 0
      }))
      .filter((m) => m.id && !/embedding|aqa|imagen|veo|tts/i.test(m.id))
      .sort((a, b) => a.id.localeCompare(b.id));
    return { ok: true, models };
  } catch (err) {
    return { ok: false, error: 'Impossible de joindre Gemini.', models: [] };
  } finally {
    clearTimeout(timer);
  }
}

async function testKey(apiKey) {
  const res = await listModels(apiKey);
  if (!res.ok) return { ok: false, error: res.error || 'Clé refusée.' };
  return { ok: true, models: res.models };
}

function bestFlash(ids, exclude) {
  const pool = ids
    .filter((id) => /flash/i.test(id) && !/lite|image|preview|thinking|exp/i.test(id))
    .filter((id) => id !== exclude)
    .sort();
  return pool.find((id) => id === 'gemini-flash-latest') || pool[pool.length - 1] || '';
}

async function syncModels() {
  if (!hasKey()) return { ok: false, error: 'no-key' };

  const res = await listModels();
  if (!res.ok) return { ok: false, error: res.error };

  const ids = res.models.map((m) => m.id);
  const known = new Set(ids);
  for (const id of [...unavailable]) {
    if (known.has(id)) unavailable.delete(id);
  }

  const cfg = config.get();
  const patch = {};
  if (!known.has(cfg.model)) patch.model = bestFlash(ids, null);
  const model = patch.model || cfg.model;
  if (cfg.fallbackModel && !known.has(cfg.fallbackModel)) patch.fallbackModel = bestFlash(ids, model);

  const changed = Object.keys(patch).length ? patch : null;
  if (changed) {
    config.set(patch);
    console.warn('[gemini] modèle introuvable chez Google, remplacé :', changed);
  }
  return { ok: true, changed, available: ids.length };
}

module.exports = {
  chat,
  look,
  spontaneous,
  listModels,
  testKey,
  syncModels,
  hasKey,
  clearHistory,
  getUsage
};
