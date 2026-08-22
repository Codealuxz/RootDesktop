// sprites.js planches png + frames

'use strict';

window.RD = window.RD || {};

const state = {
  manifest: null,
  baseUrl: '',
  images: new Map(),
  roles: {},
  bubbleSlice: 8,
  artSize: 32
};

const FOOD_SPRITE = {
  berry: 'item_food',
  bread: 'food_bread',
  cake: 'food_cake',
  soup: 'food_soup'
};

function loadImage(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function entry(anim) {
  return (state.manifest && state.manifest.animations && state.manifest.animations[anim]) || null;
}

function def(anim) {
  const e = entry(anim);
  if (!e) return { frames: 1, fps: 1, loop: true, order: null };
  const order = Array.isArray(e.order) && e.order.length ? e.order : null;
  return {
    frames: order ? order.length : e.frames || 1,
    fps: e.fps || 6,
    loop: e.loop !== undefined ? e.loop : true,
    order
  };
}

// chargement

async function init(manifest, assetsUrl) {
  state.manifest = manifest;
  state.baseUrl = String(assetsUrl || '').replace(/\/$/, '');
  if (!manifest || !state.baseUrl) return;

  state.roles = Object.assign(
    {
      heart: 'item_heart',
      zzz: 'item_zzz',
      bubble: 'item_bubble'
    },
    manifest.roles || {}
  );
  state.bubbleSlice = state.roles.bubbleSlice || 8;

  await Promise.all(
    Object.entries(manifest.animations || {}).map(async ([anim, e]) => {
      if (!e || !e.file) return;
      const img = await loadImage(`${state.baseUrl}/${e.file}`);
      if (img) state.images.set(anim, img);
    })
  );

  const bubble = state.images.get(state.roles.bubble);
  if (bubble) applyBubbleSkin(bubble.src, state.bubbleSlice);

  detectArtSize();
}

function detectArtSize() {
  const candidates = ['idle', 'pose_face', 'walk', 'sit'];
  for (const anim of candidates) {
    const img = state.images.get(anim);
    if (img) {
      state.artSize = frameSizeOf(anim, img).h;
      return;
    }
  }
  const e = state.manifest && state.manifest.animations && state.manifest.animations.idle;
  if (e && e.frameHeight) state.artSize = e.frameHeight;
}

function artSize() {
  return state.artSize || 32;
}

function applyBubbleSkin(url, slice) {
  const css = `
    .frame {
      border-image: url("${url}") ${slice} fill / ${slice}px / 0 repeat;
      border-width: ${slice}px;
      border-style: solid;
      outline: none;
      clip-path: none;
      background: transparent;
      image-rendering: pixelated;
    }
  `;
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  } catch (err) {
    console.warn('[sprites] habillage 9-slice ignoré', err);
  }
}

// dessin

function frameSizeOf(anim, img) {
  const e = entry(anim);
  if (e && e.frameWidth) return { w: e.frameWidth, h: e.frameHeight || e.frameWidth };
  const frames = (e && e.frames) || 1;
  return { w: Math.round(img.naturalWidth / frames), h: img.naturalHeight };
}

function draw(ctx, anim, frameIndex, x, y, size, flip) {
  const d = def(anim);
  const index = ((Math.floor(frameIndex) % d.frames) + d.frames) % d.frames;
  const img = state.images.get(anim);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (flip) {
    ctx.translate(Math.round(x) + size, Math.round(y));
    ctx.scale(-1, 1);
  } else {
    ctx.translate(Math.round(x), Math.round(y));
  }

  if (img) {
    const f = frameSizeOf(anim, img);
    const source = d.order ? d.order[index] : index;
    ctx.drawImage(img, source * f.w, 0, f.w, f.h, 0, 0, size, size);
  }
  ctx.restore();
}

function roleFrame(role, index) {
  const anim = state.roles[role];
  if (!anim) return null;
  const img = state.images.get(anim);
  if (!img) return null;
  const d = def(anim);
  const f = frameSizeOf(anim, img);
  const i = ((Math.floor(index) % d.frames) + d.frames) % d.frames;
  return { img, sx: i * f.w, sy: 0, sw: f.w, sh: f.h };
}

function foodCanvas(name) {
  return state.images.get(FOOD_SPRITE[name] || '') || null;
}

window.RD.sprites = { init, draw, def, foodCanvas, roleFrame, artSize };
