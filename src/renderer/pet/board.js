// board.js le panneau du bord

'use strict';

window.RD = window.RD || {};

const SIDES = ['left', 'right', 'ground'];
const EDGE = 8;

const box = {};
let side = 'right';
let progress = 0;
let ground = 0;
let current = { w: 0, h: 0 };
let anim = null;

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function init() {
  box.clip = document.getElementById('board-clip');
  box.panel = document.getElementById('board');
  box.text = document.getElementById('board-text');
}

function stopAnim() {
  if (anim) cancelAnimationFrame(anim);
  anim = null;
}

function left() {
  return parseFloat(box.clip.style.left) || 0;
}

// mesure + mise en place

function measure() {
  box.clip.style.visibility = 'hidden';
  box.clip.style.width = 'max-content';
  box.clip.style.height = 'auto';
  box.panel.style.position = 'static';
  box.panel.style.transform = 'none';

  const rect = box.panel.getBoundingClientRect();
  const size = { w: Math.ceil(rect.width), h: Math.ceil(rect.height) };

  box.panel.style.position = '';
  box.clip.style.width = `${size.w}px`;
  box.clip.style.height = `${size.h}px`;
  box.clip.style.visibility = '';
  return size;
}

function mount(options) {
  const o = options || {};
  side = SIDES.includes(o.side) ? o.side : 'right';
  ground = o.ground || window.innerHeight;
  stopAnim();

  box.text.textContent = '';
  if (o.node) box.text.appendChild(o.node);
  else box.text.textContent = o.text || '';

  box.clip.className = `board-clip ${side}`;
  box.clip.style.bottom = `${Math.max(0, window.innerHeight - ground)}px`;
  box.clip.style.left = '0px';
  current = measure();

  if (side === 'right') {
    box.clip.style.left = `${window.innerWidth - current.w}px`;
  } else if (side === 'ground') {
    const raw = typeof o.centerX === 'function' ? o.centerX(current.w) : o.centerX;
    const x = Math.round((raw || window.innerWidth / 2) - current.w / 2);
    box.clip.style.left = `${clamp(x, EDGE, Math.max(EDGE, window.innerWidth - current.w - EDGE))}px`;
  }

  setProgress(0);
  return geometry();
}

// sortie + rangement

function setProgress(value) {
  progress = clamp(value, 0, 1);
  const hidden = (1 - progress) * 100;
  if (side === 'left') box.panel.style.transform = `translateX(${-hidden}%)`;
  else if (side === 'right') box.panel.style.transform = `translateX(${hidden}%)`;
  else box.panel.style.transform = `translateY(${hidden}%)`;
}

function geometry() {
  return {
    x: left(),
    y: ground - current.h,
    w: current.w,
    h: current.h,
    side,
    ground
  };
}

function platform(id) {
  if (side !== 'ground' || progress < 0.99) return null;
  return {
    id: id || 'board',
    x: left() + 6,
    y: ground - current.h,
    w: current.w - 12
  };
}

function setClickable(on) {
  box.panel.classList.toggle('interactive', Boolean(on));
}

function contains(x, y) {
  if (!visible() || !box.panel.classList.contains('interactive')) return false;
  const r = box.panel.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

function stow() {
  stopAnim();
  setClickable(false);
  setProgress(0);
  box.clip.classList.add('hidden');
}

function visible() {
  return Boolean(box.clip) && !box.clip.classList.contains('hidden');
}

function collapse(durationMs, done) {
  if (!visible()) {
    if (done) done();
    return;
  }
  stopAnim();
  const from = progress;
  const ms = Math.max(1, durationMs || 420);
  const start = performance.now();

  const step = (now) => {
    const t = Math.min(1, (now - start) / ms);
    setProgress(from * (1 - t * t));
    if (t < 1) {
      anim = requestAnimationFrame(step);
      return;
    }
    anim = null;
    box.clip.classList.add('hidden');
    if (done) done();
  };

  anim = requestAnimationFrame(step);
}

window.RD.board = {
  init,
  mount,
  setProgress,
  geometry,
  platform,
  visible,
  contains,
  setClickable,
  stow,
  collapse
};
