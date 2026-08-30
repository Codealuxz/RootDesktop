// ipc.js les canaux

'use strict';

const { ipcMain, shell, screen, app } = require('electron');
const path = require('path');
const { readJson } = require('./json-file');
const lines = require('./lines');
const hub = require('./hub');
const config = require('./config-store');
const pet = require('./pet-store');
const gemini = require('./gemini');
const vision = require('./vision');
const voicePiper = require('./voice-piper');
const platform = require('./platform');

const SPRITES_DIR = path.join(__dirname, '..', '..', 'assets', 'sprites');

const cooldowns = {
  spontaneousChat: 0,
  spontaneousVision: 0,
  manualVision: 0
};

function appVersion() {
  const own = readJson(path.join(__dirname, '..', '..', 'package.json'), {});
  return (own && own.version) || app.getVersion();
}

function readManifest() {
  const baseUrl = `file:///${SPRITES_DIR.replace(/\\/g, '/')}`;
  const manifest = readJson(path.join(SPRITES_DIR, 'manifest.json'));
  return {
    manifest: manifest && manifest.animations ? manifest : null,
    baseUrl
  };
}

function targetDisplay() {
  const wanted = String(config.get().displayId);
  return screen.getAllDisplays().find((d) => String(d.id) === wanted) || screen.getPrimaryDisplay();
}

function displayInfo() {
  const { id, bounds, workArea, scaleFactor } = targetDisplay();
  return { id, bounds, workArea, scaleFactor };
}

function register({ openSettings, quitApp, relocateOverlay }) {
  ipcMain.handle('app:bootstrap', () => {
    const sprites = readManifest();
    return {
      config: config.publicView(),
      pet: pet.get(),
      manifest: sprites.manifest,
      assetsUrl: sprites.baseUrl,
      display: displayInfo(),
      platform: platform.info()
    };
  });

  ipcMain.on('overlay:interactive', (event, interactive) => {
    const win = hub.getOverlay();
    if (!win) return;
    win.setIgnoreMouseEvents(!interactive, platform.mouseOptions());
    platform.cursor.setInteractive(Boolean(interactive));
  });

  // jauges et actions du tamagotchi

  ipcMain.handle('pet:state', () => pet.get());

  ipcMain.handle('pet:action', (event, payload) => {
    const result = pet.applyAction(payload && payload.type, payload);
    pet.save();
    hub.toSettings('pet:state', result.state);
    return result;
  });

  // parole vision phrases spontanées

  ipcMain.handle('pet:debug', (event, patch) => {
    const state = pet.debugSet(patch);
    hub.broadcast('pet:state', state);
    return state;
  });

  ipcMain.handle('chat:send', async (event, payload) => {
    const text = String((payload && payload.text) || '')
      .trim()
      .slice(0, 2000);
    if (!text) return { ok: false, text: '' };
    pet.applyAction('chat');
    const result = await gemini.chat(text);
    hub.toSettings('pet:state', pet.get());
    return result;
  });

  ipcMain.handle('vision:look', async (event, payload) => {
    const now = Date.now();
    const spontaneous = Boolean(payload && payload.spontaneous);
    const cfg = config.get();

    if (spontaneous) {
      if (!cfg.spontaneousVision) return { ok: false, error: 'disabled', silent: true };
      if (now - cooldowns.spontaneousVision < cfg.visionCooldownMinutes * 60000) {
        return { ok: false, error: 'cooldown', silent: true };
      }
      cooldowns.spontaneousVision = now;
    } else {
      if (now - cooldowns.manualVision < 8000) return { ok: false, error: 'cooldown', silent: true };
      cooldowns.manualVision = now;
    }

    const shot = await vision.capture();
    if (!shot.ok) return { ok: false, text: shot.error, error: 'capture' };

    pet.applyAction('look');
    const result = await gemini.look(shot.base64, shot.mimeType, payload && payload.prompt);
    hub.toSettings('pet:state', pet.get());
    return result;
  });

  ipcMain.handle('root:spontaneous', async (event, payload) => {
    const cfg = config.get();
    const now = Date.now();
    if (!cfg.spontaneousChat) return { ok: false, error: 'disabled', silent: true };
    if (!gemini.hasKey()) return { ok: false, error: 'no-key', silent: true };
    if (now - cooldowns.spontaneousChat < cfg.spontaneousCooldownMinutes * 60000) {
      return { ok: false, error: 'cooldown', silent: true };
    }
    cooldowns.spontaneousChat = now;
    return gemini.spontaneous(String((payload && payload.context) || 'rien de spécial'));
  });

  // fenêtres windows

  ipcMain.on('windows:action', (event, payload) => {
    if (!payload || !payload.command) return;
    platform.windows.act(payload.command, payload.id);
  });

  ipcMain.on('windows:move', (event, payload) => {
    if (!payload || !Number.isFinite(payload.x) || !Number.isFinite(payload.y)) return;
    platform.windows.move(payload.id, payload.x, payload.y);
  });

  ipcMain.handle('voice:speak', (event, payload) =>
    voicePiper.speak(payload && payload.text, Boolean(payload && payload.cachedOnly))
  );

  ipcMain.on('lines:read', (event) => {
    event.returnValue = lines.all();
  });

  ipcMain.on('settings:open', () => openSettings());
  ipcMain.on('app:quit', () => quitApp());

  // fenêtre réglages

  ipcMain.handle('settings:get', () => {
    const sprites = readManifest();
    return {
      config: config.publicView(),
      pet: pet.get(),
      displays: screen.getAllDisplays().map((d) => ({
        id: d.id,
        label: `${d.size.width}x${d.size.height}${d.internal ? ' (interne)' : ''}`,
        primary: d.id === screen.getPrimaryDisplay().id
      })),
      configPath: config.filePath(),
      usage: gemini.getUsage(),
      version: appVersion(),
      manifest: sprites.manifest,
      assetsUrl: sprites.baseUrl,
      platform: platform.info()
    };
  });

  ipcMain.handle('settings:usage', () => gemini.getUsage());

  ipcMain.handle('settings:save', (event, patch) => {
    const previousDisplay = config.get().displayId;
    const clean = Object.assign({}, patch);
    if (typeof clean.geminiApiKey === 'string' && clean.geminiApiKey.trim() === '') delete clean.geminiApiKey;
    const next = config.set(clean);
    hub.toOverlay('config:changed', config.publicView());
    if (String(previousDisplay) !== String(next.displayId)) relocateOverlay();
    if (clean.geminiApiKey) checkModels();
    return config.publicView();
  });

  ipcMain.handle('settings:test-key', async (event, payload) => {
    const key = String((payload && payload.apiKey) || '').trim();
    return gemini.testKey(key || undefined);
  });

  ipcMain.handle('settings:list-models', async () => gemini.listModels());

  ipcMain.handle('settings:reset-pet', () => {
    const state = pet.reset();
    hub.toOverlay('pet:state', state);
    return state;
  });

  ipcMain.handle('settings:clear-history', () => {
    gemini.clearHistory();
    return { ok: true };
  });

  ipcMain.handle('settings:test-capture', async () => {
    const shot = await vision.capture();
    if (!shot.ok) return { ok: false, error: shot.error };
    return {
      ok: true,
      preview: `data:${shot.mimeType};base64,${shot.base64}`,
      info: `${shot.width}x${shot.height} · ${Math.round(shot.bytes / 1024)} Ko · source "${shot.sourceName}"`
    };
  });

  ipcMain.handle('settings:voice-info', () => voicePiper.info());

  ipcMain.handle('settings:voice-test', async () => {
    const echantillon = lines.all().voiceSample;
    const phrase = (Array.isArray(echantillon) && echantillon[0]) || "Salut, c'est moi.";
    const url = await voicePiper.speak(phrase);
    return { ok: Boolean(url), url, text: phrase, info: voicePiper.info() };
  });

  ipcMain.on('settings:open-config-folder', () => {
    shell.showItemInFolder(config.filePath());
  });

  ipcMain.on('settings:open-external', (event, url) => {
    const safe = String(url || '');
    if (/^https:\/\//i.test(safe)) shell.openExternal(safe);
  });

  ipcMain.on('settings:close', () => {
    const win = hub.getSettings();
    if (win) win.close();
  });

  ipcMain.on('settings:recenter-pet', () => hub.toOverlay('root:command', { type: 'recenter' }));

  ipcMain.on('settings:minimize', () => {
    const win = hub.getSettings();
    if (win) win.minimize();
  });
}

function warmVoices() {
  if (!config.get().voiceEnabled) return Promise.resolve(0);
  return voicePiper.prewarm(lines.speakable()).catch(() => 0);
}

function checkModels() {
  return gemini
    .syncModels()
    .then((res) => {
      if (res && res.changed) hub.broadcast('config:changed', config.publicView());
      return res;
    })
    .catch((err) => {
      console.error('[modèles] synchronisation impossible :', err.message);
      return null;
    });
}

module.exports = { register, warmVoices, checkModels, targetDisplay };
