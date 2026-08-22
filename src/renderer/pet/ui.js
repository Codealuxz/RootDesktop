// ui.js bulle menu radial jauges

'use strict';

window.RD = window.RD || {};

const el = {};
let handlers = {};
let typeTimer = null;
let hideTimer = null;
let menuOpen = false;

const SVG_ICON = {
  talk: 'px-chat',
  feed: 'px-food',
  pet: 'px-heart',
  play: 'play',
  look: 'screen',
  sleep: 'moon',
  wake: 'sun',
  settings: 'settings'
};

function elem(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeMenuIcon(id) {
  const span = elem('span', 'svgic');
  const url = `url("../../../assets/icons/${SVG_ICON[id] || 'info'}.svg")`;
  span.style.setProperty('-webkit-mask-image', url);
  span.style.setProperty('mask-image', url);
  return span;
}

const MENU = [
  { id: 'talk', label: 'Parler', icon: 'talk' },
  { id: 'feed', label: 'Nourrir', icon: 'feed' },
  { id: 'pet', label: 'Caresser', icon: 'pet' },
  { id: 'play', label: 'Jouer', icon: 'play' },
  { id: 'look', label: "Regarder l'écran", icon: 'look' },
  { id: 'sleep', label: 'Dodo', icon: 'sleep' },
  { id: 'settings', label: 'Réglages', icon: 'settings' }
];

const GAUGES = [
  { key: 'satiety', label: 'Faim' },
  { key: 'energy', label: 'Énergie' },
  { key: 'mood', label: 'Humeur' },
  { key: 'affection', label: 'Affection' }
];

const FOODS = [
  { id: 'berry', label: 'Baie' },
  { id: 'bread', label: 'Pain' },
  { id: 'cake', label: 'Gâteau' },
  { id: 'soup', label: 'Soupe' }
];

function init(options) {
  handlers = options || {};
  el.bubble = document.getElementById('bubble');
  el.bubbleText = document.getElementById('bubble-text');
  el.bubbleTyping = document.getElementById('bubble-typing');
  el.bubbleForm = document.getElementById('bubble-form');
  el.bubbleInput = document.getElementById('bubble-input');
  el.bubbleTail = document.getElementById('bubble-tail');
  el.menu = document.getElementById('menu');
  el.foodMenu = document.getElementById('food-menu');
  el.foodList = document.getElementById('food-list');
  el.hud = document.getElementById('hud');
  el.hudBars = document.getElementById('hud-bars');
  el.hudAge = document.getElementById('hud-age');
  el.hudHandle = document.getElementById('hud-handle');
  el.hudDrawer = document.getElementById('hud-drawer');

  buildMenu();
  buildFoodMenu();
  buildHud();
  initHudDrawer();

  el.bubbleForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = el.bubbleInput.value.trim();
    if (!value) return;
    el.bubbleInput.value = '';
    if (handlers.onSend) handlers.onSend(value);
  });

  el.bubbleInput.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      hideBubble();
    }
  });
}

// construction des menus + jauges

function buildMenu() {
  el.menu.replaceChildren(
    ...MENU.map((item) => {
      const button = elem('button', 'menu-item');
      button.type = 'button';
      button.dataset.id = item.id;
      button.title = item.label;
      button.append(makeMenuIcon(item.id), elem('span', 'menu-label', item.label));
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        if (handlers.onMenu) handlers.onMenu(item.id);
      });
      return button;
    })
  );
}

function foodIcon(id) {
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  canvas.style.width = '24px';
  canvas.style.height = '24px';
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const dessin = window.RD.sprites.foodCanvas(id);
  if (dessin) ctx.drawImage(dessin, 0, 0, 32, 32);
  return canvas;
}

function buildFoodMenu() {
  el.foodList.replaceChildren(
    ...FOODS.map((food) => {
      const button = elem('button', 'food-item');
      button.type = 'button';
      button.append(foodIcon(food.id), elem('span', null, food.label));
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        closeFoodMenu();
        if (handlers.onFeed) handlers.onFeed(food.id);
      });
      return button;
    })
  );
}

function buildHud() {
  el.hudBars.replaceChildren(
    ...GAUGES.map((gauge) => {
      const row = elem('div', 'bar-row');
      const track = elem('div', 'bar-track');
      track.dataset.key = gauge.key;
      track.replaceChildren(...Array.from({ length: 10 }, () => elem('div', 'bar-cell')));
      row.append(elem('span', 'bar-label', gauge.label), track);
      return row;
    })
  );
}

const drawer = {
  offset: 0,
  width: 176,
  dragging: false,
  startX: 0,
  startOffset: 0
};

// tiroir des jauges

function drawerWidth() {
  const measured = el.hud.offsetWidth;
  if (measured > 0) drawer.width = measured;
  return drawer.width;
}

function applyDrawer() {
  const width = drawerWidth();
  drawer.offset = Math.max(0, Math.min(width, drawer.offset));
  el.hudDrawer.style.transform = `translateX(${Math.round(drawer.offset)}px)`;
}

function initHudDrawer() {
  drawer.offset = drawer.width;
  applyDrawer();
  window.addEventListener('resize', applyDrawer);

  el.hudHandle.addEventListener('mousedown', (event) => {
    event.preventDefault();
    event.stopPropagation();
    drawerWidth();
    drawer.dragging = true;
    drawer.startX = event.clientX;
    drawer.startOffset = drawer.offset;
  });

  window.addEventListener('mousemove', (event) => {
    if (!drawer.dragging) return;
    const delta = event.clientX - drawer.startX;
    drawer.offset = Math.max(0, Math.min(drawer.width, drawer.startOffset + delta));
    applyDrawer();
  });

  window.addEventListener('mouseup', () => {
    if (!drawer.dragging) return;
    drawer.dragging = false;
    const moved = Math.abs(drawer.offset - drawer.startOffset);

    if (moved < 4) drawer.offset = drawer.startOffset > drawer.width / 2 ? 0 : drawer.width;
    else drawer.offset = drawer.offset < drawer.width / 2 ? 0 : drawer.width;
    applyDrawer();
  });
}

function drawerBusy() {
  return drawer.dragging;
}

function setHud(state, visible) {
  el.hudDrawer.classList.toggle('hidden', !visible);
  if (!visible) return;

  applyDrawer();
  el.hudAge.textContent = `${state.ageDays} j`;
  GAUGES.forEach((gauge) => {
    const track = el.hudBars.querySelector(`[data-key="${gauge.key}"]`);
    if (!track) return;
    const value = state[gauge.key];
    const filled = Math.round(value / 10);
    const level = value < 25 ? ' low' : value < 50 ? ' mid' : '';
    Array.from(track.children).forEach((cell, index) => {
      cell.className = index < filled ? `bar-cell on${level}` : 'bar-cell';
    });
  });
}

// bulle de dailogue

function clampToScreen(node, x, y) {
  const margin = 8;
  return {
    x: Math.max(margin, Math.min(window.innerWidth - node.offsetWidth - margin, x)),
    y: Math.max(margin, Math.min(window.innerHeight - node.offsetHeight - margin, y))
  };
}

function positionBubble(rootRect) {
  if (!bubbleVisible()) return;
  const desiredX = rootRect.x + rootRect.w / 2 - 34;
  const desiredY = rootRect.y - el.bubble.offsetHeight - 14;
  const pos = clampToScreen(el.bubble, desiredX, desiredY);
  el.bubble.style.left = `${Math.round(pos.x)}px`;
  el.bubble.style.top = `${Math.round(pos.y)}px`;
  const tailX = Math.max(10, Math.min(el.bubble.offsetWidth - 20, rootRect.x + rootRect.w / 2 - pos.x - 4));
  el.bubbleTail.style.left = `${Math.round(tailX)}px`;
}

function showBubble(text, options = {}) {
  clearTimeout(hideTimer);
  clearInterval(typeTimer);

  el.bubble.classList.remove('hidden');
  el.bubbleTyping.classList.add('hidden');
  el.bubbleForm.classList.toggle('hidden', !options.input);

  el.bubble.classList.toggle('interactive', Boolean(options.input));

  const full = String(text || '');
  if (options.instant || !full) {
    el.bubbleText.textContent = full;
    if (handlers.onTypingDone) handlers.onTypingDone();
  } else {
    el.bubbleText.textContent = '';
    let i = 0;
    typeTimer = setInterval(() => {
      i += 1;
      el.bubbleText.textContent = full.slice(0, i);
      if (handlers.onBubbleResize) handlers.onBubbleResize();
      if (i >= full.length) {
        clearInterval(typeTimer);
        if (handlers.onTypingDone) handlers.onTypingDone();
      }
    }, 22);
  }

  if (options.input) setTimeout(() => el.bubbleInput.focus(), 30);
  if (options.duration) hideTimer = setTimeout(() => hideBubble(), options.duration);
  if (handlers.onBubbleResize) handlers.onBubbleResize();
}

function showThinking(text) {
  clearTimeout(hideTimer);
  clearInterval(typeTimer);
  el.bubble.classList.remove('hidden');
  el.bubbleText.textContent = String(text || '');
  el.bubbleTyping.classList.remove('hidden');
  if (handlers.onBubbleResize) handlers.onBubbleResize();
}

function hideBubble() {
  clearTimeout(hideTimer);
  clearInterval(typeTimer);
  el.bubble.classList.add('hidden');
  el.bubble.classList.remove('interactive');
  el.bubbleTyping.classList.add('hidden');
  el.bubbleForm.classList.add('hidden');
  el.bubbleInput.blur();
  if (handlers.onTypingDone) handlers.onTypingDone();
}

function bubbleVisible() {
  return !el.bubble.classList.contains('hidden');
}

function inputFocused() {
  return document.activeElement === el.bubbleInput;
}

// menu radial

const MENU_DURATION = 250;
const MENU_STAGGER = 30;
const menuAnim = { openedAt: 0, closing: false };

let menuSurface = 0;

function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function updateSleepItem(asleep) {
  const node = el.menu.querySelector('[data-id="sleep"]');
  if (!node) return;
  const icon = node.querySelector('.svgic');
  if (icon) node.replaceChild(makeMenuIcon(asleep ? 'wake' : 'sleep'), icon);
  const label = node.querySelector('.menu-label');
  if (label) label.textContent = asleep ? 'Réveiller' : 'Dodo';
  node.title = asleep ? 'Réveiller' : 'Dodo';
}

function layoutMenu(rootRect, surface) {
  if (!menuOpen) return;
  if (surface !== undefined) menuSurface = surface;

  const now = performance.now();
  const items = Array.from(el.menu.children);
  const cx = rootRect.x + rootRect.w / 2;
  const cy = rootRect.y + rootRect.h * 0.35;

  const radius = Math.max(96, rootRect.w * 1.0);

  const spread = Math.PI;

  const mid = menuSurface === -1 ? 0 : menuSurface === 1 ? Math.PI : -Math.PI / 2;
  const start = mid - spread / 2;

  let animating = false;

  items.forEach((node, index) => {
    const rank = menuAnim.closing ? items.length - 1 - index : index;
    const raw = (now - menuAnim.openedAt - rank * MENU_STAGGER) / MENU_DURATION;
    const t = Math.max(0, Math.min(1, raw));
    if (t < 1) animating = true;

    const progress = menuAnim.closing ? 1 - t : t;
    const eased = menuAnim.closing ? progress * progress : easeOutBack(progress);

    const angle = start + (spread * index) / Math.max(1, items.length - 1);
    const x = cx + Math.cos(angle) * radius * eased;
    const y = cy + Math.sin(angle) * radius * eased;

    node.style.left = `${Math.round(Math.max(26, Math.min(window.innerWidth - 26, x)))}px`;
    node.style.top = `${Math.round(Math.max(26, Math.min(window.innerHeight - 26, y)))}px`;
    node.style.transform = `scale(${Math.max(0, eased).toFixed(3)})`;
    node.style.opacity = Math.max(0, Math.min(1, progress * 1.8)).toFixed(2);
    node.style.pointerEvents = menuAnim.closing ? 'none' : 'auto';
  });

  if (menuAnim.closing && !animating) {
    menuOpen = false;
    menuAnim.closing = false;
    el.menu.classList.add('hidden');
  }
}

function openMenu(rootRect, asleep, surface) {
  menuOpen = true;
  menuAnim.closing = false;
  menuAnim.openedAt = performance.now();
  el.menu.classList.remove('hidden');
  updateSleepItem(asleep);
  layoutMenu(rootRect, surface || 0);
}

function closeMenu(immediate) {
  if (!menuOpen) return;
  if (immediate) {
    menuOpen = false;
    menuAnim.closing = false;
    el.menu.classList.add('hidden');
    return;
  }
  if (menuAnim.closing) return;
  menuAnim.closing = true;
  menuAnim.openedAt = performance.now();
}

function toggleMenu(rootRect, asleep, surface) {
  if (menuOpen && !menuAnim.closing) closeMenu();
  else openMenu(rootRect, asleep, surface);
  return menuOpen && !menuAnim.closing;
}

// menu bouffe + zones cliquables

function openFoodMenu(rootRect) {
  el.foodMenu.classList.remove('hidden');
  const pos = clampToScreen(el.foodMenu, rootRect.x + rootRect.w + 10, rootRect.y - 20);
  el.foodMenu.style.left = `${Math.round(pos.x)}px`;
  el.foodMenu.style.top = `${Math.round(pos.y)}px`;
}

function closeFoodMenu() {
  el.foodMenu.classList.add('hidden');
}

function closeAll(immediate) {
  closeMenu(immediate);
  closeFoodMenu();
}

function hitTest(x, y) {
  const node = document.elementFromPoint(x, y);
  return Boolean(node && node.closest('.interactive, .menu-item'));
}

window.RD.ui = {
  init,
  setHud,
  showBubble,
  showThinking,
  hideBubble,
  positionBubble,
  bubbleVisible,
  inputFocused,
  toggleMenu,
  closeMenu,
  layoutMenu,
  openFoodMenu,
  closeFoodMenu,
  closeAll,
  hitTest,
  drawerBusy,
  isMenuOpen: () => menuOpen,
  isMenuClosing: () => menuAnim.closing
};
