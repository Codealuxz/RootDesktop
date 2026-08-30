// settings.js réglages + onboarding

'use strict';

const api = window.settingsApi;

const el = {};
const GAUGES = [
  { key: 'satiety', label: 'Faim' },
  { key: 'energy', label: 'Énergie' },
  { key: 'mood', label: 'Humeur' },
  { key: 'affection', label: 'Affection' }
];
const OB_STEPS = 4;
const KEY_URL = 'https://aistudio.google.com/apikey';
const RESET_LABEL = 'Réinitialiser Root';
const DEFAULT_PITCH = 1.12;
const DEFAULT_RATE = 0.88;

let config = null;
let platform = null;
const sprites = { manifest: null, baseUrl: '' };
const roots = {};
let saveTimer = null;
let resetArmed = false;
let step = 0;

// petits helpers dom

function grab(id) {
  return document.getElementById(id);
}

function on(id, event, fn) {
  grab(id).addEventListener(event, fn);
}

function elem(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function fillCells(track, filled, level) {
  track.replaceChildren(
    ...Array.from({ length: 20 }, (unused, i) =>
      elem('div', i < filled ? `gauge-cell on${level}` : 'gauge-cell')
    )
  );
}

function flash(node, text, back, delay = 2000) {
  node.textContent = text;
  setTimeout(() => {
    node.textContent = back;
  }, delay);
}

function paintIcons(root) {
  (root || document).querySelectorAll('.ic[data-icon]').forEach((node) => {
    const url = `url("../../../assets/icons/${node.dataset.icon}.svg")`;
    node.style.setProperty('-webkit-mask-image', url);
    node.style.setProperty('mask-image', url);
  });
}

// clé api

function maskedKey() {
  if (!config || !config.apiKeyHint) return '';
  return config.apiKeyHint.replace('…', '••••••••••••');
}

function renderKeyState(editing) {
  const saved = Boolean(config && config.hasApiKey) && !editing;
  const text = maskedKey();

  grab('key-saved').classList.toggle('hidden', !saved);
  grab('key-entry').classList.toggle('hidden', saved);
  grab('saved-key').textContent = text;

  grab('ob-saved').classList.toggle('hidden', !saved);
  grab('ob-entry').classList.toggle('hidden', saved);
  grab('ob-saved-key').textContent = text;

  el.keyHint.textContent = saved
    ? 'Elle est stockée uniquement sur ce PC, jamais dans le dépôt.'
    : 'Aucune clé enregistrée pour le moment.';
}

function setStatus(node, text, kind) {
  node.textContent = text || '';
  node.className = `status${kind ? ` ${kind}` : ''}`;
}

function queueSave(patch) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    config = await api.save(patch);
  }, 220);
}

// root animé

const sheets = new Map();

function sheet(name) {
  if (sheets.has(name)) return sheets.get(name);
  const entry = sprites.manifest && sprites.manifest.animations && sprites.manifest.animations[name];
  if (!entry || !sprites.baseUrl) return null;
  const img = new Image();
  img.src = `${sprites.baseUrl}/${entry.file}`;
  const loaded = { img, entry };
  sheets.set(name, loaded);
  return loaded;
}

function livingRoot(canvas, first) {
  const ctx = canvas.getContext('2d');
  let anim = first || 'idle';
  let frame = 0;
  let clock = 0;
  let last = performance.now();

  const step = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    const loaded = sheet(anim);
    if (loaded && loaded.img.naturalWidth > 0) {
      const e = loaded.entry;
      const order = Array.isArray(e.order) && e.order.length ? e.order : null;
      const total = order ? order.length : e.frames;
      clock += dt;
      const per = 1 / Math.max(0.5, e.fps || 6);
      while (clock >= per) {
        clock -= per;
        frame += 1;
        if (frame >= total) frame = e.loop === false ? total - 1 : 0;
      }
      const index = Math.min(frame, total - 1);
      const source = order ? order[index] : index;
      const w = e.frameWidth || 20;
      const h = e.frameHeight || 20;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(loaded.img, source * w, 0, w, h, 0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);

  return {
    show(name) {
      if (name === anim) return;
      anim = name;
      frame = 0;
      clock = 0;
    }
  };
}

function moodAnim(state) {
  if (!state) return 'idle';
  if (state.asleep || state.energy <= 8) return 'sleep';
  if (state.satiety < 18) return 'hungry';
  if (state.affection < 18 && state.mood < 40) return 'sulk';
  if (state.mood < 20) return 'sad';
  if (state.mood > 75 && state.energy > 60) return 'happy';
  return 'idle';
}

// onboarding

function renderSteps() {
  el.obSteps.replaceChildren(
    ...Array.from({ length: OB_STEPS }, (unused, i) =>
      elem('div', `ob-dot${i === step ? ' on' : i < step ? ' done' : ''}`)
    )
  );
}

function showStep(next) {
  step = Math.max(0, Math.min(OB_STEPS - 1, next));
  document.querySelectorAll('.ob-page').forEach((page) => {
    page.classList.toggle('hidden', Number(page.dataset.step) !== step);
  });
  el.obBack.classList.toggle('hidden', step === 0);
  el.obSkip.classList.toggle('hidden', step === OB_STEPS - 1);
  el.obNext.textContent = step === OB_STEPS - 1 ? 'Commencer' : 'Continuer';
  renderSteps();
}

async function finishOnboarding() {
  config = await api.save({ onboarded: true });
  grab('onboarding').classList.add('hidden');
  el.shell.classList.remove('hidden');
  syncFromConfig();
}

async function testOnboardingKey() {
  const typed = el.obKey.value.trim();
  if (!typed) {
    setStatus(el.obKeyStatus, 'Colle ta clé avant de vérifier.', 'ko');
    return;
  }
  setStatus(el.obKeyStatus, 'Vérification…', 'pending');
  const result = await api.testKey(typed);
  if (!result.ok) {
    setStatus(el.obKeyStatus, result.error || 'Clé refusée.', 'ko');
    return;
  }
  config = await api.save({ geminiApiKey: typed });
  el.obKey.value = '';
  renderKeyState(false);
  setStatus(el.obKeyStatus, `Clé valide, ${result.models.length} modèles disponibles. Je peux parler.`, 'ok');
  setTimeout(() => showStep(step + 1), 700);
}

// modèles gemini + compteur d'appels

function fillModels(models, selected) {
  el.model.replaceChildren();
  const seen = new Set();
  const add = (id, label) => {
    if (!id || seen.has(id)) return;
    seen.add(id);
    const option = document.createElement('option');
    option.value = id;
    option.textContent = label || id;
    if (id === selected) option.selected = true;
    el.model.appendChild(option);
  };
  add(selected, selected);
  if (!models || !models.length) return;

  const clean = models.filter((m) => !/thinking|exp|preview/i.test(m.id));
  clean
    .filter((m) => /flash/i.test(m.id))
    .slice(0, 8)
    .forEach((m) => add(m.id, m.id));
  clean
    .filter((m) => !/flash/i.test(m.id))
    .slice(0, 8)
    .forEach((m) => add(m.id, `${m.id} — consomme beaucoup`));
}

const MOODS = {
  sleep: 'Il dort.',
  hungry: 'Il a faim.',
  sulk: 'Il boude.',
  sad: 'Il broie du noir.',
  happy: 'Il est de très bonne humeur.',
  idle: 'Tout va bien.'
};

function renderGauges(state) {
  if (roots.pet) {
    const mood = moodAnim(state);
    roots.pet.show(mood);
    grab('pet-mood').textContent = MOODS[mood] || MOODS.idle;
    const days = Math.floor(state.ageDays || 0);
    grab('pet-age').textContent =
      days < 1
        ? "Il vient d'arriver sur ton bureau."
        : `Sur ton bureau depuis ${days} jour${days > 1 ? 's' : ''}.`;
  }
  const rows = GAUGES.map((gauge) => {
    const value = state[gauge.key];
    const row = elem('div', 'gauge-row');
    const track = elem('div', 'gauge-track');
    fillCells(track, Math.round(value / 5), value < 25 ? ' low' : value < 50 ? ' mid' : '');
    row.append(elem('span', 'gauge-label', gauge.label), track, elem('span', 'gauge-value', String(value)));
    return row;
  });

  const info = elem(
    'p',
    'hint',
    `Âge : ${state.ageDays} jour(s) · repas ${state.stats.feeds}` +
      ` · caresses ${state.stats.pets} · parties ${state.stats.plays}` +
      ` · discussions ${state.stats.chats}${state.asleep ? ' · il dort' : ''}`
  );
  el.gauges.replaceChildren(...rows, info);
}

function renderUsage(usage) {
  if (!usage) return;
  const level =
    usage.remaining < usage.limit * 0.15 ? ' low' : usage.remaining < usage.limit * 0.4 ? ' mid' : '';
  fillCells(grab('quota-track'), Math.round((usage.calls / usage.limit) * 20), level);
  grab('quota-value').textContent = String(usage.calls);
  grab('quota-hint').textContent = usage.quotaHitToday
    ? `Gemini a déjà refusé un appel pour dépassement aujourd'hui. ${usage.calls} appels comptés depuis cette application, ${usage.total} au total.`
    : `${usage.calls} appels aujourd'hui sur environ ${usage.limit} autorisés par jour en gratuit, ${usage.total} depuis l'installation. Google ne publiant pas le quota restant réel, ce chiffre ne compte que les appels partis d'ici.`;
}

// onglets

function selectPanel(name) {
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== name));
  document
    .querySelectorAll('.nav[data-panel]')
    .forEach((b) => b.classList.toggle('on', b.dataset.panel === name));
}

function platformMessage() {
  if (!platform || platform.os !== 'linux') return '';
  if (platform.session === 'wayland') {
    return (
      'Session Wayland détectée. Root vit sur le bureau, mais il ne peut ni lire ni déplacer les fenêtres ' +
      'des autres applications : Wayland ne l’autorise pas. Pour retrouver ces interactions, choisis une ' +
      'session Xorg à l’écran de connexion.'
    );
  }
  if (platform.session !== 'x11') {
    return 'Aucun serveur graphique détecté : Root ne verra pas les fenêtres ouvertes.';
  }
  if (platform.tiling) {
    return (
      'Gestionnaire de fenêtres en mosaïque détecté. Root peut marcher sur les fenêtres, mais les pousser ' +
      'ne donnera rien : le gestionnaire les replace aussitôt.'
    );
  }
  return 'Session Xorg détectée. Root lit et déplace les fenêtres normalement.';
}

function showPlatformNote() {
  const message = platformMessage();
  grab('platform-card').classList.toggle('hidden', !message);
  grab('platform-note').textContent = message;
}

// voix

function showVoiceTuning() {
  const pitch = Number(grab('voice-pitch').value);
  const rate = Number(grab('voice-rate').value);
  grab('voice-pitch-val').textContent =
    pitch === 1 ? 'normale' : `${pitch > 1 ? '+' : ''}${Math.round((pitch - 1) * 100)} %`;
  grab('voice-rate-val').textContent = `${Math.round((1 / rate) * 100)} %`;
}

async function refreshVoiceInfo() {
  const info = await api.voiceInfo();
  const engine = grab('voice-engine');
  if (!info.available) {
    engine.textContent =
      platform && platform.os === 'linux'
        ? 'Moteur neuronal introuvable : Root se rabat sur les répliques déjà livrées en voix.'
        : 'Moteur neuronal introuvable : Root parle avec la voix de Windows.';
  } else if (info.source === 'livré') {
    engine.textContent = "Voix neuronale livrée avec l'application. Rien à installer.";
  } else {
    engine.textContent = `Voix neuronale trouvée sur ce poste : ${info.exe}`;
  }
  grab('voice-cache').textContent =
    `${info.shipped} répliques livrées en voix, ${info.cached} calculées sur ce poste.`;
}

let voiceSample = null;

async function testVoice() {
  setStatus(grab('voice-status'), 'Synthèse en cours…', 'pending');
  const result = await api.voiceTest();
  if (!result.ok || !result.url) {
    setStatus(grab('voice-status'), "Le moteur neuronal n'a pas répondu.", 'ko');
    return;
  }
  if (voiceSample) voiceSample.pause();
  voiceSample = new Audio(result.url);
  voiceSample.volume = 0.95;
  if (roots.voice) {
    roots.voice.show('talk');
    voiceSample.addEventListener('ended', () => roots.voice.show('idle'));
  }
  voiceSample.play().catch(() => {
    if (roots.voice) roots.voice.show('idle');
  });
  setStatus(grab('voice-status'), `« ${result.text} »`, 'ok');
  refreshVoiceInfo();
}

function syncFromConfig() {
  renderKeyState(false);
  grab('voice-enabled').checked = config.voiceEnabled !== false;
  grab('spontaneous-chat').checked = config.spontaneousChat;
  grab('spontaneous-cooldown').value = config.spontaneousCooldownMinutes;
  grab('spontaneous-vision').checked = config.spontaneousVision;
  grab('vision-cooldown').value = config.visionCooldownMinutes;
  grab('voice-pitch').value = config.voicePitch;
  grab('voice-rate').value = config.voiceRate;
  showVoiceTuning();
  grab('scale').value = config.scale;
  grab('scale-value').textContent = `${config.scale * 20} px`;
  grab('status-panel').checked = config.showStatusPanel;
  grab('no-gpu').checked = config.disableHardwareAcceleration;
  fillModels(null, config.model);
  if (config.hasApiKey) {
    api.listModels().then((r) => {
      if (r.ok) fillModels(r.models, config.model);
    });
  }
}

async function testKey() {
  const typed = el.apiKey.value.trim();
  if (!typed && !config.hasApiKey) {
    setStatus(el.keyStatus, 'Colle une clé API avant de tester.', 'ko');
    return;
  }
  setStatus(el.keyStatus, 'Test en cours…', 'pending');
  const result = await api.testKey(typed);
  if (!result.ok) {
    setStatus(el.keyStatus, result.error || 'Clé refusée.', 'ko');
    return;
  }
  config = typed ? await api.save({ geminiApiKey: typed }) : config;
  el.apiKey.value = '';
  fillModels(result.models, config.model);
  renderKeyState(false);
  setStatus(el.keyStatus, `Clé valide. ${result.models.length} modèle(s) disponibles.`, 'ok');
}

async function testCapture() {
  setStatus(el.captureStatus, 'Capture en cours…', 'pending');
  el.capturePreview.classList.add('hidden');
  const result = await api.testCapture();
  if (!result.ok) {
    setStatus(el.captureStatus, result.error || 'Échec de la capture.', 'ko');
    return;
  }
  setStatus(el.captureStatus, `Capture réussie : ${result.info}`, 'ok');
  el.capturePreview.src = result.preview;
  el.capturePreview.classList.remove('hidden');
}

function onEnter(fn) {
  return (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      fn();
    }
  };
}

function resetVoiceTuning() {
  grab('voice-pitch').value = DEFAULT_PITCH;
  grab('voice-rate').value = DEFAULT_RATE;
  showVoiceTuning();
  queueSave({ voicePitch: DEFAULT_PITCH, voiceRate: DEFAULT_RATE });
}

function onRecenter(e) {
  api.recenterPet();
  flash(e.target, 'Root est revenu', "Ramener Root au centre de l'écran", 1800);
}

async function onClearHistory(e) {
  await api.clearHistory();
  flash(e.target, 'Historique effacé', "Effacer l'historique de conversation");
}

async function onResetPet() {
  if (!resetArmed) {
    resetArmed = true;
    el.resetPet.textContent = 'Confirmer la réinitialisation';
    setTimeout(() => {
      resetArmed = false;
      el.resetPet.textContent = RESET_LABEL;
    }, 4000);
    return;
  }
  resetArmed = false;
  el.resetPet.textContent = RESET_LABEL;
  renderGauges(await api.resetPet());
}

const CHECKBOXES = {
  'voice-enabled': 'voiceEnabled',
  'spontaneous-chat': 'spontaneousChat',
  'spontaneous-vision': 'spontaneousVision',
  'status-panel': 'showStatusPanel',
  'no-gpu': 'disableHardwareAcceleration',
  'ob-chat': 'spontaneousChat',
  'ob-vision': 'spontaneousVision'
};

const NUMBER_FIELDS = {
  'spontaneous-cooldown': 'spontaneousCooldownMinutes',
  'vision-cooldown': 'visionCooldownMinutes'
};

// démarrage

async function boot() {
  el.shell = grab('shell');
  el.obSteps = grab('ob-steps');
  el.obBack = grab('ob-back');
  el.obNext = grab('ob-next');
  el.obSkip = grab('ob-skip');
  el.obKey = grab('ob-key');
  el.obKeyStatus = grab('ob-key-status');
  el.apiKey = grab('api-key');
  el.keyHint = grab('key-hint');
  el.keyStatus = grab('key-status');
  el.model = grab('model');
  el.gauges = grab('gauges');
  el.captureStatus = grab('capture-status');
  el.capturePreview = grab('capture-preview');
  el.display = grab('display');
  el.resetPet = grab('reset-pet');

  paintIcons();

  const data = await api.get();
  config = data.config;
  platform = data.platform || null;
  sprites.manifest = data.manifest;
  sprites.baseUrl = data.assetsUrl;

  if (sprites.manifest) {
    roots.title = livingRoot(grab('title-sprite'), 'idle');
    roots.onboarding = livingRoot(grab('ob-sprite'), 'wave');
    roots.pet = livingRoot(grab('pet-root'), 'idle');
    roots.voice = livingRoot(grab('voice-root'), 'idle');
  }

  grab('version').textContent = `v${data.version}`;
  grab('config-path').textContent = data.configPath;
  showPlatformNote();
  refreshVoiceInfo();

  el.display.replaceChildren();
  data.displays.forEach((display) => {
    const option = document.createElement('option');
    option.value = String(display.id);
    option.textContent = `${display.label}${display.primary ? ' · principal' : ''}`;
    if (String(config.displayId) === String(display.id)) option.selected = true;
    el.display.appendChild(option);
  });

  renderGauges(data.pet);
  renderUsage(data.usage);
  api.onPetState(renderGauges);
  setInterval(() => api.usage().then(renderUsage), 20000);
  syncFromConfig();
  selectPanel('brain');

  if (!config.onboarded) {
    grab('onboarding').classList.remove('hidden');
    grab('ob-chat').checked = config.spontaneousChat;
    grab('ob-vision').checked = config.spontaneousVision;
    showStep(0);
  } else {
    el.shell.classList.remove('hidden');
  }

  for (const [id, key] of Object.entries(CHECKBOXES)) {
    on(id, 'change', (e) => queueSave({ [key]: e.target.checked }));
  }
  for (const [id, key] of Object.entries(NUMBER_FIELDS)) {
    on(id, 'change', (e) => queueSave({ [key]: Number(e.target.value) }));
  }
  document.querySelectorAll('.nav[data-panel]').forEach((btn) => {
    btn.addEventListener('click', () => selectPanel(btn.dataset.panel));
  });

  on('ob-test', 'click', testOnboardingKey);
  on('ob-skip', 'click', finishOnboarding);
  on('ob-getkey', 'click', () => api.openExternal(KEY_URL));
  on('ob-edit', 'click', () => {
    renderKeyState(true);
    el.obKey.focus();
  });
  on('ob-close', 'click', api.close);
  on('ob-min', 'click', api.minimize);
  on('key-edit', 'click', () => {
    renderKeyState(true);
    el.apiKey.focus();
  });
  on('get-key', 'click', () => api.openExternal(KEY_URL));
  on('test-key', 'click', testKey);
  on('test-capture', 'click', testCapture);
  on('voice-test', 'click', testVoice);
  on('voice-reset', 'click', resetVoiceTuning);
  on('open-folder', 'click', api.openConfigFolder);
  on('quit-app', 'click', api.quitApp);
  on('close', 'click', api.close);
  on('minimize', 'click', api.minimize);
  on('recenter', 'click', onRecenter);
  on('clear-history', 'click', onClearHistory);
  on('reset-pet', 'click', onResetPet);

  el.obNext.addEventListener('click', () => {
    if (step === OB_STEPS - 1) finishOnboarding();
    else showStep(step + 1);
  });
  el.obBack.addEventListener('click', () => showStep(step - 1));
  el.obKey.addEventListener('keydown', onEnter(testOnboardingKey));
  el.apiKey.addEventListener('keydown', onEnter(testKey));
  el.model.addEventListener('change', () => queueSave({ model: el.model.value }));
  el.display.addEventListener('change', () => queueSave({ displayId: Number(el.display.value) }));

  on('toggle-key', 'click', (e) => {
    const shown = el.apiKey.type === 'text';
    el.apiKey.type = shown ? 'password' : 'text';
    e.target.textContent = shown ? 'Voir' : 'Cacher';
  });
  on('voice-pitch', 'input', (e) => {
    showVoiceTuning();
    queueSave({ voicePitch: Number(e.target.value) });
  });
  on('voice-rate', 'input', (e) => {
    showVoiceTuning();
    queueSave({ voiceRate: Number(e.target.value) });
  });
  on('scale', 'input', (e) => {
    const value = Number(e.target.value);
    grab('scale-value').textContent = `${value * 20} px`;
    queueSave({ scale: value });
  });
}

boot().catch((err) => console.error('[réglages] démarrage impossible', err));
