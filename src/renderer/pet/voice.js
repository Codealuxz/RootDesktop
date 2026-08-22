// voice.js lecture des repliques

'use strict';

window.RD = window.RD || {};

const voiceState = {
  voice: null,
  enabled: true,
  ready: false,
  audio: null,
  ticket: 0
};

function score(voice) {
  const name = `${voice.name} ${voice.voiceURI}`.toLowerCase();
  let points = 0;
  if (/natural/.test(name)) points += 100;
  if (/denise|vivienne|eloise/.test(name)) points += 50;
  if (/henri|remy|rémy|yves/.test(name)) points += 45;
  if (/julie|hortense|paul/.test(name)) points += 10;
  if (!voice.localService) points += 20;
  if (/fr-fr/.test(voice.lang.toLowerCase())) points += 15;
  return points;
}

function pickVoice() {
  const all = window.speechSynthesis.getVoices() || [];
  const french = all.filter((v) => /^fr/i.test(v.lang));
  const pool = french.length ? french : all;
  if (!pool.length) return null;
  return pool.slice().sort((a, b) => score(b) - score(a))[0];
}

function init(enabled) {
  voiceState.enabled = enabled !== false;
  if (!('speechSynthesis' in window)) return;

  const refresh = () => {
    const picked = pickVoice();
    if (picked) {
      voiceState.voice = picked;
      voiceState.ready = true;
    }
  };
  refresh();

  window.speechSynthesis.addEventListener('voiceschanged', refresh);
}

function setEnabled(value) {
  voiceState.enabled = Boolean(value);
  if (!voiceState.enabled) cancel();
}

function cancel() {
  voiceState.ticket += 1;
  if (voiceState.audio) {
    voiceState.audio.pause();
    voiceState.audio = null;
  }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

// lecture

function speak(text, options) {
  if (!voiceState.enabled || !text) return;
  const clean = String(text).replace(/\s+/g, ' ').trim();
  if (!clean) return;

  const cachedOnly = Boolean(options && options.cachedOnly);

  cancel();
  const ticket = voiceState.ticket;

  const fallback = () => {
    if (!cachedOnly) speakSystem(clean);
  };

  if (window.root && window.root.speak) {
    window.root
      .speak(clean, cachedOnly)
      .then((url) => {
        if (ticket !== voiceState.ticket || !voiceState.enabled) return;
        if (!url) {
          fallback();
          return;
        }
        const audio = new Audio(url);
        audio.volume = 0.95;
        voiceState.audio = audio;
        audio.play().catch(fallback);
      })
      .catch(fallback);
    return;
  }
  fallback();
}

function speakSystem(clean) {
  if (!('speechSynthesis' in window)) return;
  const utterance = new SpeechSynthesisUtterance(clean);
  if (voiceState.voice) {
    utterance.voice = voiceState.voice;
    utterance.lang = voiceState.voice.lang;
  } else {
    utterance.lang = 'fr-FR';
  }
  utterance.pitch = 1.35;
  utterance.rate = 1.06;
  utterance.volume = 0.9;
  window.speechSynthesis.speak(utterance);
}

window.RD.voice = { init, speak, cancel, setEnabled };
