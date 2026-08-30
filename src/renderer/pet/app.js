// app.js la scène la boucle et la souris

'use strict';

const api = window.root;
const lines = window.RD.lines;
const ui = window.RD.ui;

const stage = document.getElementById('stage');
const ctx = stage.getContext('2d');

const app = {
  config: null,
  gauges: {
    satiety: 80,
    energy: 80,
    mood: 70,
    affection: 60,
    asleep: false,
    ageDays: 0
  },
  display: null,
  platform: null,
  pet: null,
  dpr: 1,
  interactive: false,
  pointer: { x: -1, y: -1 },
  pressing: false,
  pressStart: null,
  dragging: false,
  food: null,
  draggingFood: false,
  ball: null,
  ballScore: 0,
  draggingBall: false,
  petMode: 0,
  petDistance: 0,
  particles: [],
  dirty: true,
  busyWithGemini: false,
  wasIdle: false,
  menuAwaySince: 0,
  lastLocalLine: 0,
  lastHungerNag: 0,
  lastLonelyNag: 0,
  lastTiredNag: 0,
  lastLateNight: 0,
  lastBatteryWarn: 0,
  lastRescue: 0,
  windows: [],
  windowPlatforms: [],
  lastRealPointer: 0,
  boardPlatform: null,
  boardTimer: null,
  scene: null,
  screenOffset: { x: 0, y: 0 },
  pushed: {},
  pushSent: 0
};

// taille du canvas + limites

function layout() {
  const dpr = window.devicePixelRatio || 1;
  app.dpr = dpr;
  stage.width = Math.round(window.innerWidth * dpr);
  stage.height = Math.round(window.innerHeight * dpr);
  stage.style.width = `${window.innerWidth}px`;
  stage.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = false;
  app.dirty = true;
}

function groundLine() {
  const d = app.display;
  if (!d) return window.innerHeight;
  const bottom = d.workArea.y + d.workArea.height - d.bounds.y;
  return Math.min(window.innerHeight, Math.max(120, bottom));
}

function bounds() {
  return { left: 0, right: window.innerWidth, ground: groundLine() };
}

function itemRect(item) {
  return item ? { x: item.x, y: item.y, w: item.size, h: item.size } : null;
}

function hits(rect, px, py, pad = 0) {
  return (
    Boolean(rect) &&
    px >= rect.x - pad &&
    px <= rect.x + rect.w + pad &&
    py >= rect.y - pad &&
    py <= rect.y + rect.h + pad
  );
}

function touchesRoot(item) {
  const r = app.pet.rect;
  return item.x + item.size > r.x && item.x < r.x + r.w && item.y + item.size > r.y && item.y < r.y + r.h;
}

const foodContains = (px, py, pad) => hits(itemRect(app.food), px, py, pad);
const ballContains = (px, py, pad) => hits(itemRect(app.ball), px, py, pad);

function spriteSize() {
  const scale = (app.config && app.config.scale) || 6;
  return window.RD.sprites.artSize() * scale;
}

// dessin

function draw() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  if (!app.pet) return;

  window.RD.sprites.draw(
    ctx,
    app.pet.anim,
    app.pet.frame,
    app.pet.x,
    app.pet.y,
    app.pet.size,
    app.pet.facing === -1
  );

  if (app.pet.anim === 'sleep') {
    const zzz = window.RD.sprites.roleFrame('zzz', app.pet.frame);
    if (zzz) {
      const s = app.pet.size * 0.4;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        zzz.img,
        zzz.sx,
        zzz.sy,
        zzz.sw,
        zzz.sh,
        Math.round(app.pet.x + app.pet.size * 0.62),
        Math.round(app.pet.y - s * 0.35),
        s,
        s
      );
      ctx.restore();
    }
  }

  drawFood();
  drawBall();
  app.particles.forEach((p) => drawParticle(p));
}

function drawParticle(p) {
  const alpha = Math.min(1, p.life / 0.4);
  ctx.save();
  ctx.globalAlpha = alpha;
  const s = p.size;
  const heart = p.type === 'heart' ? window.RD.sprites.roleFrame('heart', Math.floor(p.life * 8)) : null;
  if (heart) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      heart.img,
      heart.sx,
      heart.sy,
      heart.sw,
      heart.sh,
      Math.round(p.x),
      Math.round(p.y),
      s * 5,
      s * 5
    );
  } else if (p.type === 'heart') {
    ctx.fillStyle = '#e84a5f';
    ctx.fillRect(p.x, p.y + s, s, s * 2);
    ctx.fillRect(p.x + s * 3, p.y + s, s, s * 2);
    ctx.fillRect(p.x, p.y + s * 2, s * 4, s * 2);
    ctx.fillRect(p.x + s, p.y + s * 4, s * 2, s);
    ctx.fillRect(p.x + s * 1.5, p.y + s * 5, s, s);
  } else if (p.type === 'dust') {
    ctx.fillStyle = p.tone;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), s, s);
  } else if (p.type === 'crumb') {
    ctx.fillStyle = '#c98a3c';
    ctx.fillRect(p.x, p.y, s, s);
  } else {
    ctx.fillStyle = '#ff7a18';
    ctx.fillRect(p.x, p.y, s, s);
  }
  ctx.restore();
}

// particules (poussière coeurs etincelles)

function spawnDust(power) {
  if (!app.pet) return;
  const strength = Math.max(0, Math.min(1, power / 900));
  const count = 4 + Math.round(strength * 10);
  const feetY = app.pet.y + app.pet.size - app.pet.size * 0.06;
  const cx = app.pet.x + app.pet.size / 2;
  const unit = Math.max(2, Math.round(app.pet.size / 20));

  for (let i = 0; i < count; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const spread = 0.35 + Math.random() * 0.65;
    app.particles.push({
      type: 'dust',
      x: cx + side * spread * app.pet.size * 0.18,
      y: feetY - Math.random() * unit * 2,
      vx: side * (60 + strength * 220) * spread,
      vy: -(30 + Math.random() * 90) * (0.4 + strength),
      life: 0.35 + Math.random() * 0.35,
      size: unit,
      tone: Math.random() < 0.5 ? '#ff9c46' : '#d32002'
    });
  }
  app.dirty = true;
}

function spawnParticles(type, count) {
  if (!app.pet) return;
  const cx = app.pet.x + app.pet.size / 2;
  const cy = app.pet.y + app.pet.size * 0.35;
  for (let i = 0; i < count; i += 1) {
    app.particles.push({
      type,
      x: cx + (Math.random() - 0.5) * app.pet.size * 0.5,
      y: cy + (Math.random() - 0.5) * app.pet.size * 0.2,
      vx: (Math.random() - 0.5) * 26,
      vy: type === 'crumb' ? 40 + Math.random() * 40 : -26 - Math.random() * 22,
      life: 1 + Math.random() * 0.6,
      size: Math.max(2, Math.round(app.pet.size / 32))
    });
  }
  app.dirty = true;
}

function updateParticles(dt) {
  if (!app.particles.length) return false;
  app.particles = app.particles.filter((p) => {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.type === 'crumb' ? 260 : p.type === 'dust' ? 900 : 12) * dt;
    if (p.type === 'dust') {
      p.vx *= Math.pow(0.86, dt * 60);
      const floor = bounds().ground;
      if (p.y > floor) {
        p.y = floor;
        p.vy = 0;
        p.vx *= 0.5;
      }
    }
    return p.life > 0;
  });
  return true;
}

// boucle 32hz + dessin

const LOGIC_HZ = 32;
let lastTime = performance.now();
let drawQueued = false;

const DRAW_TIMEOUT = 250;
let drawSince = 0;

function paint() {
  drawQueued = false;
  drawSince = 0;
  try {
    draw();
    if (ui.bubbleVisible() && app.pet) ui.positionBubble(app.pet.rect);
  } catch (err) {
    console.error('[Root] dessin impossible, retour au repos', err);
    if (app.pet) {
      app.pet.baseAnim = 'idle';
      app.pet.busyAnim = null;
      app.pet.frame = 0;
    }
  }
  app.dirty = false;
}

function requestDraw() {
  if (drawQueued) return;
  drawQueued = true;
  drawSince = performance.now();
  requestAnimationFrame(paint);
}

function drawWatchdog(now) {
  if (!drawQueued || !drawSince) return;
  if (now - drawSince < DRAW_TIMEOUT) return;
  paint();
}

// poussage de fenettre

const PUSH_REACH = 14;
const PUSH_RATE = 33;

function windowAhead() {
  const pet = app.pet;
  const nez = pet.facing > 0 ? pet.x + pet.size : pet.x;
  const top = pet.y + pet.size * 0.25;
  const bottom = pet.y + pet.size;
  const sousLui = pet.floorId || null;

  return (
    app.windows.find((win) => {
      if (win.zoomed) return false;
      if (win.id === sousLui) return false;
      if (win.y + win.h < top || win.y > bottom) return false;
      const bordProche = pet.facing > 0 ? win.x : win.x + win.w;
      const ecart = (bordProche - nez) * pet.facing;
      return ecart > -4 && ecart < PUSH_REACH;
    }) || null
  );
}

function updatePush(now) {
  const pet = app.pet;
  if (!pet || pet.held || pet.climbing || !pet.grounded || pet.anim !== 'walk') {
    pet.pushing = false;
    return false;
  }

  const win = windowAhead();
  if (!win) {
    pet.pushing = false;
    return false;
  }

  const nez = pet.facing > 0 ? pet.x + pet.size : pet.x;
  const targetX = pet.facing > 0 ? nez : nez - win.w;

  const limit =
    pet.facing > 0 ? targetX + win.w <= window.innerWidth + win.w * 0.35 : targetX >= -win.w * 0.35;
  if (!limit) {
    pet.pushing = false;
    pet.turnTo(pet.facing * -1);
    return false;
  }

  pet.pushing = true;
  win.x = targetX;
  app.pushed[win.id] = { x: targetX, at: now };

  if (now - app.pushSent >= PUSH_RATE) {
    app.pushSent = now;
    api.windowMove(win.id, targetX + app.screenOffset.x, win.y + app.screenOffset.y);
  }
  return true;
}

// filet de sécurité

function watchdog(now) {
  if (!app.pet || app.pet.held) return;
  if (now - app.lastRescue < 1500) return;

  const b = bounds();
  const margeVisible = app.pet.size * 0.4;
  const perdu =
    app.pet.x + app.pet.size < margeVisible ||
    app.pet.x > window.innerWidth - margeVisible ||
    app.pet.y + app.pet.size < 0 ||
    app.pet.y > b.ground + app.pet.size ||
    !Number.isFinite(app.pet.x) ||
    !Number.isFinite(app.pet.y);
  if (!perdu) return;

  app.lastRescue = now;
  bringHome();
}

function bringHome(silent) {
  const pet = app.pet;
  pet.stopBusy();
  Object.assign(pet, {
    climbing: 0,
    wallGoal: 0,
    pushing: false,
    clingBlockedUntil: 0,
    floorId: null,
    held: false,
    target: null,
    grounded: true,
    vx: 0,
    vy: 0,
    x: Math.round(window.innerWidth / 2 - pet.size / 2),
    y: bounds().ground - pet.size,
    baseAnim: 'idle',
    frame: 0,
    frameClock: 0,
    pendingFacing: 0,
    nextDecision: 0
  });
  app.dirty = true;
  paint();
  if (!silent) {
    app.pet.play('wave', 900);
    sayLocal('rescued', { duration: 3500 });
  }
}

// tick principal

function tick() {
  const now = performance.now();
  const dt = Math.min(0.06, (now - lastTime) / 1000);
  lastTime = now;

  let changed = false;
  if (app.pet) changed = app.pet.update(dt, now) || changed;
  changed = updateFood(dt) || changed;
  changed = updateBall(dt, now) || changed;
  changed = updateParticles(dt) || changed;

  if (app.petMode && now > app.petMode) {
    app.petMode = 0;
    app.pet.stopBusy();
    refreshInteractive();
  }

  changed = updateBoardScene(now) || changed;
  changed = updatePush(now) || changed;
  watchdog(now);

  if (ui.isMenuOpen()) ui.layoutMenu(app.pet.rect, app.pet.climbing);

  if (ui.isMenuOpen() && !ui.isMenuClosing() && app.menuAwaySince && now - app.menuAwaySince > 1400) {
    ui.closeAll();
    app.menuAwaySince = 0;
    refreshInteractive();
  }

  if (changed || app.dirty) requestDraw();
  drawWatchdog(now);
}

// click-through

const HOVER_PADDING = 24;
const REAL_POINTER_MS = 250;

function refreshInteractive() {
  const nearRoot = app.pet ? app.pet.contains(app.pointer.x, app.pointer.y, HOVER_PADDING) : false;
  const onRoot = app.pet ? app.pet.contains(app.pointer.x, app.pointer.y) : false;
  const nearFood = foodContains(app.pointer.x, app.pointer.y, HOVER_PADDING);
  const nearBall = ballContains(app.pointer.x, app.pointer.y, HOVER_PADDING);
  const overUi = ui.hitTest(app.pointer.x, app.pointer.y);
  const overBoard = window.RD.board.contains(app.pointer.x, app.pointer.y);
  const want = Boolean(
    overBoard ||
    nearRoot ||
    nearFood ||
    nearBall ||
    overUi ||
    app.dragging ||
    app.draggingFood ||
    app.draggingBall ||
    app.pressing ||
    ui.inputFocused() ||
    app.petMode ||
    ui.drawerBusy()
  );
  if (want !== app.interactive) {
    app.interactive = want;
    api.setInteractive(want);
  }
  if (overBoard) document.body.style.cursor = 'pointer';
  else {
    document.body.style.cursor = onRoot || foodContains(app.pointer.x, app.pointer.y, 0) ? 'grab' : 'default';
  }
}

// il parle

function say(text, options) {
  if (!text) return;
  window.RD.voice.speak(text, options);
  app.pet.talking = true;
  ui.showBubble(text, Object.assign({ duration: 5200 + text.length * 45 }, options || {}));
  app.dirty = true;
}

function sayLocal(category, options) {
  const now = Date.now();
  if (now - app.lastLocalLine < 1200) return;
  app.lastLocalLine = now;
  say(lines.pick(category), options);
}

async function doAction(type, payload) {
  const result = await api.action(type, payload);
  if (result && result.state) applyState(result.state);
  return result;
}

// nourriture

function dropFood(id) {
  const size = Math.round(app.pet.size * 0.6);
  const side = app.pet.x + app.pet.size / 2 < window.innerWidth / 2 ? 1 : -1;
  const x = Math.max(
    6,
    Math.min(
      window.innerWidth - size - 6,
      app.pet.x + app.pet.size / 2 + side * app.pet.size * 1.2 - size / 2
    )
  );

  app.food = {
    id,
    size,
    x,
    y: -size,
    vy: 0,
    held: false,
    grabDX: 0,
    grabDY: 0
  };
  app.pet.target = x + size / 2;
  sayLocal('foodDropped', { duration: 3500 });
  app.dirty = true;
  refreshInteractive();
}

async function eatFood() {
  const f = app.food;
  if (!f) return;
  app.food = null;
  app.pet.target = null;
  app.pet.play('eat', 1300);
  spawnParticles('crumb', 6);
  refreshInteractive();

  const result = await doAction('feed', { food: f.id });
  if (result && result.note === 'full') sayLocal('full');
  else sayLocal('fed');
}

function updateFood(dt) {
  const f = app.food;
  if (!f) return false;

  if (!f.held) {
    const ground = bounds().ground;
    f.vy += 2200 * dt;
    f.y += f.vy * dt;
    if (f.y + f.size >= ground) {
      f.y = ground - f.size;
      f.vy = 0;
    }
  }
  app.pet.target = f.x + f.size / 2;
  if (touchesRoot(f)) eatFood();
  return true;
}

function drawFood() {
  const f = app.food;
  if (!f) return;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const icone = window.RD.sprites.foodCanvas(f.id);
  if (icone) ctx.drawImage(icone, Math.round(f.x), Math.round(f.y), f.size, f.size);
  ctx.restore();
}

function handlePetMode() {
  app.petMode = performance.now() + 9000;
  app.pet.play('pet', 9000);
  spawnParticles('heart', 2);
  sayLocal('petted');
  refreshInteractive();
}

// balle

const BALL_GRID = [
  '..####..',
  '.######.',
  '########',
  '########',
  '########',
  '########',
  '.######.',
  '..####..'
];

function togglePlay() {
  if (app.ball) {
    app.ball = null;
    app.pet.target = null;
    const done = app.ballScore;
    say(done > 0 ? lines.pick('ballScore', { n: done }) : lines.pick('ballEnd'), {
      duration: 4500,
      instant: true
    });
    refreshInteractive();
    return;
  }
  const size = Math.round(app.pet.size * 0.45);
  app.ballScore = 0;
  app.ball = {
    x: Math.max(6, Math.min(window.innerWidth - size - 6, app.pet.x + app.pet.size * 1.4)),
    y: -size,
    vx: 0,
    vy: 0,
    size,
    held: false,
    grabDX: 0,
    grabDY: 0,
    restUntil: 0
  };
  app.pet.play('happy', 900);
  say(lines.pick('ballStart'), { duration: 4000, instant: true });
  refreshInteractive();
}

function updateBall(dt, now) {
  const b = app.ball;
  if (!b) return false;
  const ground = bounds().ground;

  if (!b.held) {
    b.vy += 2200 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vx *= Math.pow(0.995, dt * 60);

    if (b.x < 0) {
      b.x = 0;
      b.vx = -b.vx * 0.6;
    }
    if (b.x > window.innerWidth - b.size) {
      b.x = window.innerWidth - b.size;
      b.vx = -b.vx * 0.6;
    }
    if (b.y + b.size >= ground) {
      b.y = ground - b.size;
      b.vy = Math.abs(b.vy) > 90 ? -b.vy * 0.55 : 0;
      b.vx *= 0.86;
    }
  }

  const posee = !b.held && Math.abs(b.vy) < 40 && b.y + b.size >= ground - 2;
  app.pet.target = posee && now >= b.restUntil ? b.x + b.size / 2 : null;

  if (touchesRoot(b) && !b.held && !b.pendingThrow && now >= b.restUntil) {
    app.ballScore += 1;
    b.restUntil = now + 800;
    b.pendingThrow = true;
    b.vx = 0;
    b.vy = 0;
    b.y = ground - b.size;
    app.pet.target = null;
    app.pet.play('happy', 800);
    spawnParticles('spark', 5);
    doAction('play');
  }

  if (b.pendingThrow) {
    b.x = app.pet.x + app.pet.size / 2 - b.size / 2;
    b.y = app.pet.y + app.pet.size * 0.55;
    if (now >= b.restUntil) {
      b.pendingThrow = false;
      const vise = app.pointer.x >= 0 ? app.pointer.x : window.innerWidth / 2;
      const dx = vise - (b.x + b.size / 2);
      b.vx = Math.max(-1000, Math.min(1000, dx * 1.7));
      b.vy = -(480 + Math.random() * 240);

      b.restUntil = now + 650;
      app.pet.facing = dx >= 0 ? 1 : -1;
      app.pet.play('wave', 600);
      spawnParticles('spark', 3);
    }
  }
  return true;
}

function drawBall() {
  const b = app.ball;
  if (!b) return;
  const unit = b.size / 8;
  ctx.save();
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      if (BALL_GRID[y][x] !== '#') continue;
      ctx.fillStyle = y < 3 && x < 4 ? '#ff9c46' : y > 5 ? '#d32002' : '#f56218';
      ctx.fillRect(Math.round(b.x + x * unit), Math.round(b.y + y * unit), Math.ceil(unit), Math.ceil(unit));
    }
  }
  ctx.restore();
}

// dodo chat capture d'écran

function wakeUp() {
  app.pet.play('surprised', 700);
  sayLocal('wakeUp');
  return doAction('wake');
}

async function handleSleepToggle() {
  if (app.gauges.asleep) return wakeUp();
  await doAction('sleep');
  sayLocal('sleeping', { duration: 2600 });
}

function openChat() {
  const greeting = app.config && app.config.hasApiKey ? lines.pick('hello') : lines.pick('noKey');
  say(greeting, { input: true, duration: 0, instant: true });
  refreshInteractive();
}

async function sendChat(text) {
  if (!app.config || !app.config.hasApiKey) {
    say(lines.pick('noKey'), { input: true, duration: 0, instant: true });
    return;
  }
  app.busyWithGemini = true;
  app.pet.talking = true;
  app.pet.play('think', 60000);
  ui.showThinking(lines.pick('thinking'));
  const result = await api.chat(text);
  app.busyWithGemini = false;
  app.pet.stopBusy();
  say(result && result.text ? result.text : lines.pick('emptyReply'), {
    input: true,
    duration: 0
  });
}

async function handleLook() {
  if (!app.config || !app.config.hasApiKey) {
    say(lines.pick('noKey'), { duration: 6000, instant: true });
    return;
  }
  if (app.busyWithGemini) return;
  app.busyWithGemini = true;
  app.pet.play('look_screen', 60000);
  say(lines.pick('looking'), { duration: 2000, instant: true });
  setTimeout(() => ui.showThinking(lines.pick('thinking')), 700);

  const result = await api.look({});
  app.busyWithGemini = false;
  app.pet.stopBusy();
  if (result && result.silent) {
    ui.hideBubble();
    return;
  }
  say(result && result.text ? result.text : lines.pick('emptyLook'), {
    duration: 9000
  });
}

// tableau (scène scriptée)

const BOARD_GAP = 30;
const BOARD_PULL_SPEED = 130;
const BOARD_PUSH_SPEED = 110;
const BOARD_APPROACH_MS = 6000;
const BOARD_GRAB_MS = 420;
const BOARD_SIT_MS = 800;
const BOARD_LIFT_MS = 2000;
const BOARD_CLIMB_MS = 560;
const BOARD_HOP_MS = 480;
const BOARD_PRESS_MS = 1500;
const BOARD_STAY_MS = 14000;

function boardApproachGoal(side) {
  const half = app.pet.size / 2;
  if (side === 'left') return half + 2;
  if (side === 'right') return window.innerWidth - half - 2;
  return app.pet.centerX;
}

function groundBoardCenter(width) {
  const dir = app.pet.centerX < window.innerWidth / 2 ? 1 : -1;
  return app.pet.centerX + dir * (app.pet.size / 2 + width / 2 + BOARD_GAP);
}

function syncPlatforms() {
  if (!app.pet) return;
  const list = app.windowPlatforms ? app.windowPlatforms.slice() : [];
  if (app.boardPlatform) list.push(app.boardPlatform);
  app.pet.platforms = list;
}

function beginScripted() {
  const pet = app.pet;
  pet.target = null;
  pet.busyAnim = null;
  pet.busyThen = null;
  pet.climbing = 0;
  pet.wallGoal = 0;
  pet.vx = 0;
  pet.vy = 0;
  pet.grounded = true;
  pet.scripted = true;
}

function endScripted(now) {
  const pet = app.pet;
  pet.scripted = false;
  pet.baseAnim = 'idle';
  pet.walkUntil = 0;
  pet.vx = 0;
  pet.nextDecision = now + 900;
}

function dropBoardPlatform() {
  app.boardPlatform = null;
  syncPlatforms();
}

function hideBoard() {
  if (app.boardTimer) clearTimeout(app.boardTimer);
  app.boardTimer = null;
  app.scene = null;
  dropBoardPlatform();
  if (app.pet && app.pet.scripted) endScripted(performance.now());
  window.RD.board.setClickable(false);
  window.RD.board.collapse(420);
  app.dirty = true;
}

function showBoard(options) {
  const o = options || {};
  if (!app.pet || app.pet.held) return;

  const side = ['left', 'right', 'ground'].includes(o.side)
    ? o.side
    : app.pet.centerX < window.innerWidth / 2
      ? 'left'
      : 'right';

  hideBoard();

  const goal = boardApproachGoal(side);
  app.scene = {
    mode: 'pull',
    side,
    opts: o,
    phase: 'approach',
    goal,
    until: performance.now() + BOARD_APPROACH_MS
  };
  app.pet.target = goal;
  app.pet.nextDecision = 0;
}

function stashBoard() {
  const board = window.RD.board;
  if (!app.pet || !board.visible()) return;
  if (app.scene && app.scene.mode === 'stash') return;
  if (app.boardTimer) clearTimeout(app.boardTimer);
  app.boardTimer = null;
  board.setClickable(false);

  const geo = board.geometry();
  const half = app.pet.size / 2;
  const onBoard = app.pet.floorId === 'board';
  const goal =
    geo.side === 'left' ? geo.x + geo.w + half : geo.side === 'right' ? geo.x - half : app.pet.centerX;

  app.scene = {
    mode: 'stash',
    side: geo.side,
    geo,
    phase: geo.side === 'ground' && onBoard ? 'hop' : 'approach',
    goal,
    until: performance.now() + BOARD_APPROACH_MS
  };

  if (app.scene.phase === 'hop') {
    startBoardHop(app.scene, performance.now());
    return;
  }

  app.pet.target = goal;
  app.pet.nextDecision = 0;
}

function startBoardHop(scene, now) {
  const pet = app.pet;
  const geo = scene.geo;
  beginScripted();
  dropBoardPlatform();
  pet.floorId = null;
  pet.grounded = false;

  const toLeft = pet.centerX < geo.x + geo.w / 2;
  const raw = toLeft ? geo.x - pet.size - 12 : geo.x + geo.w + 12;
  scene.fromX = pet.x;
  scene.fromY = pet.y;
  scene.toX = Math.max(0, Math.min(window.innerWidth - pet.size, raw));
  scene.toY = bounds().ground - pet.size;
  pet.facing = toLeft ? 1 : -1;
  pet.baseAnim = 'idle';
  scene.phase = 'hop';
  scene.startAt = now;
}

function mountBoard(scene) {
  return window.RD.board.mount({
    side: scene.side,
    text: scene.opts.text,
    node: scene.opts.node,
    ground: bounds().ground,
    centerX: scene.side === 'ground' ? groundBoardCenter : 0
  });
}

function finishBoard(scene, now) {
  endScripted(now);
  app.scene = null;
  window.RD.board.setClickable(true);
  const stay = Number.isFinite(scene.opts && scene.opts.duration)
    ? scene.opts.duration
    : scene.side === 'ground'
      ? 0
      : BOARD_STAY_MS;
  if (stay > 0) app.boardTimer = setTimeout(stashBoard, stay);
}

function updatePullScene(scene, now) {
  const pet = app.pet;
  const board = window.RD.board;

  if (scene.phase === 'approach') {
    if (Math.abs(pet.centerX - scene.goal) > 26 && now < scene.until) return false;
    beginScripted();

    if (scene.side === 'ground') {
      scene.geo = mountBoard(scene);
      pet.facing = scene.geo.x > pet.centerX ? 1 : -1;
      pet.baseAnim = 'sit';
      scene.phase = 'sit';
      scene.until = now + BOARD_SIT_MS;
      return true;
    }

    pet.x = scene.side === 'left' ? 0 : window.innerWidth - pet.size;
    pet.y = bounds().ground - pet.size;
    pet.facing = scene.side === 'left' ? -1 : 1;
    pet.baseAnim = 'idle';
    scene.geo = mountBoard(scene);
    scene.startX = pet.x;
    scene.pullMs = Math.round((scene.geo.w / BOARD_PULL_SPEED) * 1000);
    scene.phase = 'grab';
    scene.until = now + BOARD_GRAB_MS;
    return true;
  }

  if (scene.phase === 'grab') {
    if (now < scene.until) return false;
    pet.baseAnim = 'walk';
    scene.phase = 'pull';
    scene.startAt = now;
    return true;
  }

  if (scene.phase === 'pull') {
    const t = Math.min(1, (now - scene.startAt) / scene.pullMs);
    const travel = scene.geo.w * t;
    pet.x = scene.side === 'left' ? scene.startX + travel : scene.startX - travel;
    board.setProgress(t);
    if (t >= 1) finishBoard(scene, now);
    return true;
  }

  if (scene.phase === 'sit') {
    if (now < scene.until) return false;
    scene.phase = 'lift';
    scene.startAt = now;
    return true;
  }

  if (scene.phase === 'lift') {
    const t = Math.min(1, (now - scene.startAt) / BOARD_LIFT_MS);
    board.setProgress(t);
    if (t < 1) return true;

    const geo = scene.geo;
    const fromLeft = pet.centerX < geo.x + geo.w / 2;
    scene.fromX = pet.x;
    scene.fromY = pet.y;
    scene.toX = fromLeft ? geo.x + 10 : geo.x + geo.w - pet.size - 10;
    scene.toY = geo.y - pet.size;
    pet.facing = fromLeft ? 1 : -1;
    pet.baseAnim = 'idle';
    pet.grounded = false;
    scene.phase = 'climb';
    scene.startAt = now;
    return true;
  }

  if (scene.phase === 'climb') {
    const t = Math.min(1, (now - scene.startAt) / BOARD_CLIMB_MS);
    pet.x = scene.fromX + (scene.toX - scene.fromX) * t;
    pet.y = scene.fromY + (scene.toY - scene.fromY) * t - Math.sin(Math.PI * t) * 30;
    if (t < 1) return true;

    pet.x = scene.toX;
    pet.y = scene.toY;
    pet.grounded = true;
    app.boardPlatform = board.platform('board');
    syncPlatforms();
    pet.floorId = 'board';
    pet.play('land', 260);
    finishBoard(scene, now);
    return true;
  }

  return false;
}

function updateStashScene(scene, now) {
  const pet = app.pet;
  const board = window.RD.board;
  const geo = scene.geo;

  if (scene.phase === 'approach') {
    if (Math.abs(pet.centerX - scene.goal) > 26 && now < scene.until) return false;
    beginScripted();

    if (scene.side === 'ground') {
      pet.facing = geo.x > pet.centerX ? 1 : -1;
      pet.baseAnim = 'pet';
      scene.phase = 'press';
      scene.startAt = now;
      return true;
    }

    pet.x = scene.side === 'left' ? geo.w : geo.x - pet.size;
    pet.y = bounds().ground - pet.size;
    pet.facing = scene.side === 'left' ? -1 : 1;
    pet.baseAnim = 'walk';
    scene.startX = pet.x;
    scene.pushMs = Math.round((geo.w / BOARD_PUSH_SPEED) * 1000);
    scene.phase = 'push';
    scene.startAt = now;
    return true;
  }

  if (scene.phase === 'hop') {
    const t = Math.min(1, (now - scene.startAt) / BOARD_HOP_MS);
    pet.x = scene.fromX + (scene.toX - scene.fromX) * t;
    pet.y = scene.fromY + (scene.toY - scene.fromY) * t - Math.sin(Math.PI * t) * 24;
    if (t < 1) return true;

    pet.x = scene.toX;
    pet.y = scene.toY;
    pet.grounded = true;
    pet.play('land', 260);
    pet.facing = geo.x > pet.centerX ? 1 : -1;
    pet.baseAnim = 'pet';
    scene.phase = 'press';
    scene.startAt = now;
    return true;
  }

  if (scene.phase === 'push') {
    const t = Math.min(1, (now - scene.startAt) / scene.pushMs);
    const travel = geo.w * t;
    pet.x = scene.side === 'left' ? scene.startX - travel : scene.startX + travel;
    board.setProgress(1 - t);
    if (t < 1) return true;

    board.stow();
    endScripted(now);
    app.scene = null;
    return true;
  }

  if (scene.phase === 'press') {
    const t = Math.min(1, (now - scene.startAt) / BOARD_PRESS_MS);
    board.setProgress(1 - t);
    if (t < 1) return true;

    board.stow();
    endScripted(now);
    app.scene = null;
    return true;
  }

  return false;
}

function updateBoardScene(now) {
  const scene = app.scene;
  if (!scene || !app.pet) return false;

  if (app.pet.held) {
    hideBoard();
    return true;
  }

  return scene.mode === 'stash' ? updateStashScene(scene, now) : updatePullScene(scene, now);
}

// entrees du menu radial

// debug

const DEBUG_GAUGES = {
  full: { satiety: 100, energy: 100, mood: 100, affection: 100, asleep: false },
  empty: { satiety: 0, energy: 0, mood: 0, affection: 0 },
  hungry: { satiety: 4, asleep: false },
  tired: { energy: 4 },
  sulk: { affection: 4, mood: 8, asleep: false }
};

function debugGauges(preset) {
  const patch = DEBUG_GAUGES[preset];
  if (!patch) return;
  api.debugState(patch).catch((err) => {
    console.error('[debug] jauges non appliquees :', err.message);
  });
}

function debugAnim(name) {
  if (!app.pet || !name) return;
  app.pet.stopBusy();
  app.pet.play(name, 2600);
  app.dirty = true;
}

function debugThrow() {
  const pet = app.pet;
  if (!pet) return;
  pet.stopBusy();
  pet.climbing = 0;
  pet.grounded = false;
  pet.floorId = null;
  pet.vx = (Math.random() < 0.5 ? -1 : 1) * 700;
  pet.vy = -900;
}

function debugCling(side) {
  const pet = app.pet;
  if (!pet) return;
  pet.stopBusy();
  pet.climbing = 0;
  pet.clingBlockedUntil = 0;
  pet.wallGoal = side;
  pet.baseAnim = 'walk';
  pet.nextDecision = 0;
}

// entrees du menu radial

const ACTIONS = {
  talk: openChat,
  'open-chat': openChat,
  feed: () => ui.openFoodMenu(app.pet.rect),
  pet: handlePetMode,
  play: togglePlay,
  look: handleLook,
  sleep: handleSleepToggle,
  settings: () => api.openSettings(),
  recenter: () => bringHome(),
  board: () => showBoard({ text: lines.pick('hello') }),
  'board-left': () => showBoard({ side: 'left', text: lines.pick('hello') }),
  'board-right': () => showBoard({ side: 'right', text: lines.pick('hello') }),
  'board-ground': () => showBoard({ side: 'ground', text: lines.pick('hello') }),
  'hide-board': stashBoard,
  'debug-anim': debugAnim,
  'debug-gauges': debugGauges,
  'debug-system': (type) => onSystemEvent({ type }),
  'debug-throw': debugThrow,
  'debug-cling': debugCling,
  'debug-food': dropFood,
  'debug-ball': togglePlay,
  'welcome-back': () => {
    app.pet.play('wave', 1600);
    sayLocal('welcomeBack', { duration: 6000 });
  }
};

function runAction(id, value) {
  const action = ACTIONS[id];
  if (action) action(value);
  refreshInteractive();
}

function onMenu(id) {
  ui.closeMenu();
  app.menuAwaySince = 0;
  runAction(id);
}

// souris

function grabItem(item, event) {
  item.held = true;
  item.grabDX = event.clientX - item.x;
  item.grabDY = event.clientY - item.y;
  item.last = { x: event.clientX, y: event.clientY, t: performance.now() };
  ui.closeAll();
  refreshInteractive();
}

function dragItem(item, event, keepVelocity) {
  const now = performance.now();
  item.x = Math.max(0, Math.min(window.innerWidth - item.size, event.clientX - item.grabDX));
  item.y = Math.max(0, Math.min(bounds().ground - item.size, event.clientY - item.grabDY));
  if (keepVelocity && item.last) {
    const dt = Math.max(8, now - item.last.t) / 1000;
    item.vx = (event.clientX - item.last.x) / dt;
    item.vy = (event.clientY - item.last.y) / dt;
  }
  item.last = { x: event.clientX, y: event.clientY, t: now };
  app.dirty = true;
  refreshInteractive();
}

function onCursor(point) {
  if (!point) return;
  if (app.interactive && performance.now() - app.lastRealPointer < REAL_POINTER_MS) return;
  app.pointer.x = point.x;
  app.pointer.y = point.y;
  refreshInteractive();
}

function onMouseMove(event) {
  app.lastRealPointer = performance.now();
  if (event.buttons === 0 && (app.pressing || app.dragging || app.draggingFood || app.draggingBall)) {
    app.pressing = false;
    app.dragging = false;
    app.draggingFood = false;
    app.draggingBall = false;
    if (app.food) app.food.held = false;
    if (app.ball) app.ball.held = false;
  }
  app.pointer.x = event.clientX;
  app.pointer.y = event.clientY;

  if (app.draggingBall && app.ball) {
    dragItem(app.ball, event, true);
    return;
  }
  if (app.draggingFood && app.food) {
    dragItem(app.food, event, false);
    return;
  }

  if (app.pressing && !app.dragging && app.pressStart) {
    const dx = event.clientX - app.pressStart.x;
    const dy = event.clientY - app.pressStart.y;
    if (Math.hypot(dx, dy) > 6) {
      app.dragging = true;
      if (app.scene) hideBoard();
      ui.closeAll();
      app.pet.grab(event.clientX, event.clientY);
      if (Math.random() < 0.5) sayLocal('grabbed', { duration: 1800 });
    }
  }

  if (app.dragging) {
    app.pet.dragTo(event.clientX, event.clientY);
    app.dirty = true;
  }

  if (app.petMode && app.pet.contains(event.clientX, event.clientY)) {
    app.petDistance += Math.hypot(event.movementX || 0, event.movementY || 0);
    if (app.petDistance > 55) {
      app.petDistance = 0;
      spawnParticles('heart', 1);
      doAction('pet');
      if (Math.random() < 0.25) sayLocal('petted', { duration: 1800 });
    }
  }

  if (ui.isMenuOpen()) {
    const near = ui.hitTest(event.clientX, event.clientY) || app.pet.contains(event.clientX, event.clientY);
    const cx = app.pet.x + app.pet.size / 2;
    const cy = app.pet.y + app.pet.size / 2;
    const far = Math.hypot(event.clientX - cx, event.clientY - cy) > app.pet.size * 1.9;
    if (!near && far) {
      if (!app.menuAwaySince) app.menuAwaySince = performance.now();
    } else {
      app.menuAwaySince = 0;
    }
  }

  refreshInteractive();
}

function onMouseDown(event) {
  const onBoard = window.RD.board.contains(event.clientX, event.clientY);
  const overOwnUi =
    app.pet.contains(event.clientX, event.clientY) || (ui.hitTest(event.clientX, event.clientY) && !onBoard);

  if (ui.bubbleVisible() && !overOwnUi) {
    ui.hideBubble();
    ui.closeAll();
    refreshInteractive();
  }

  if (event.button === 2) {
    if (app.pet.contains(event.clientX, event.clientY)) {
      event.preventDefault();
      const visible = !app.config.showStatusPanel;
      app.config.showStatusPanel = visible;
      ui.setHud(app.gauges, visible);
    }
    return;
  }
  if (event.button !== 0) return;

  if (onBoard) {
    stashBoard();
    refreshInteractive();
    return;
  }

  if (ballContains(event.clientX, event.clientY, 6)) {
    app.draggingBall = true;
    grabItem(app.ball, event);
    return;
  }

  if (foodContains(event.clientX, event.clientY, 4)) {
    app.draggingFood = true;
    grabItem(app.food, event);
    return;
  }

  if (!app.pet.contains(event.clientX, event.clientY)) return;
  app.pressing = true;
  app.pressStart = { x: event.clientX, y: event.clientY, t: performance.now() };
  refreshInteractive();
}

function onMouseUp(event) {
  if (app.draggingBall) {
    app.draggingBall = false;
    if (app.ball) {
      app.ball.held = false;
      app.ball.vx = Math.max(-1400, Math.min(1400, app.ball.vx * 0.7));
      app.ball.vy = Math.max(-1400, Math.min(1400, app.ball.vy * 0.7));
      app.ball.restUntil = 0;
    }
    refreshInteractive();
    return;
  }
  if (app.draggingFood) {
    app.draggingFood = false;
    if (app.food) app.food.held = false;
    refreshInteractive();
    return;
  }
  if (!app.pressing) return;
  const wasDragging = app.dragging;
  app.pressing = false;
  app.dragging = false;

  if (wasDragging) {
    app.pet.release();
  } else if (app.pressStart && app.pet.contains(event.clientX, event.clientY)) {
    if (app.gauges.asleep) {
      wakeUp();
    } else {
      ui.closeFoodMenu();
      ui.toggleMenu(app.pet.rect, app.gauges.asleep, app.pet.climbing);
      app.menuAwaySince = 0;
    }
  }
  app.pressStart = null;
  refreshInteractive();
}

// vie autonome (local + gemini)

function context() {
  const g = app.gauges;
  const hour = new Date().getHours();
  return `heure ${hour}h, satiété ${g.satiety}, énergie ${g.energy}, humeur ${g.mood}, affection ${g.affection}`;
}

const TIRED_NAG_MS = 480000;

function localHeartbeat() {
  const now = Date.now();
  const g = app.gauges;
  const hour = new Date().getHours();
  const busy = ui.bubbleVisible() || app.busyWithGemini || app.dragging;

  if (busy) return;

  if (g.satiety < 18 && now - app.lastHungerNag > 240000) {
    app.lastHungerNag = now;
    sayLocal(g.satiety < 8 ? 'starving' : 'hungry', { duration: 5000 });
    return;
  }
  if (g.satiety < 38 && now - app.lastHungerNag > 900000) {
    app.lastHungerNag = now;
    sayLocal('hungry', { duration: 4500 });
    return;
  }
  if (g.affection < 22 && now - app.lastLonelyNag > 600000) {
    app.lastLonelyNag = now;
    sayLocal('lonely', { duration: 5000 });
    return;
  }
  if (!g.asleep && g.energy < 22 && now - app.lastTiredNag > TIRED_NAG_MS && Math.random() < 0.3) {
    app.lastTiredNag = now;
    sayLocal('tired', { duration: 4200 });
    return;
  }
  if ((hour >= 23 || hour < 5) && now - app.lastLateNight > 3600000) {
    app.lastLateNight = now;
    app.pet.play('sit', 2500);
    sayLocal('lateNight', { duration: 6000 });
    return;
  }

  maybeSpontaneous();
}

async function maybeSpontaneous() {
  if (!app.config || !app.config.hasApiKey || !app.config.spontaneousChat) return;
  if (app.busyWithGemini || ui.bubbleVisible() || app.gauges.asleep) return;
  if (Math.random() > 0.35) return;

  if (app.config.spontaneousVision && Math.random() < 0.35) {
    const shot = await api.look({ spontaneous: true });
    if (shot && shot.ok && shot.text) say(shot.text, { duration: 9000 });
    return;
  }

  const result = await api.spontaneous(context());
  if (result && result.ok && result.text) say(result.text, { duration: 8000 });
}

function watchBattery() {
  if (!navigator.getBattery) return;
  navigator
    .getBattery()
    .then((battery) => {
      const check = () => {
        const now = Date.now();
        if (!battery.charging && battery.level < 0.2 && now - app.lastBatteryWarn > 1800000) {
          app.lastBatteryWarn = now;
          app.pet.play('surprised', 800);
          sayLocal('batteryLow', { duration: 6000 });
        }
      };
      battery.addEventListener('levelchange', check);
      battery.addEventListener('chargingchange', () => {
        if (battery.charging && Date.now() - app.lastBatteryWarn < 1800000)
          sayLocal('batteryCharging', { duration: 4000 });
        check();
      });
      check();
    })
    .catch((err) => {
      console.error('[batterie] état indisponible :', err.message);
    });
}

// messages venant du main

function applyState(state) {
  app.gauges = state;
  if (app.pet) app.pet.setGauges(state);
  ui.setHud(state, Boolean(app.config && app.config.showStatusPanel));
  app.dirty = true;
}

function applyConfig(config) {
  const previousScale = app.config ? app.config.scale : null;
  app.config = config;
  if (app.pet && previousScale !== config.scale) {
    app.pet.resize(spriteSize(), bounds());
  }
  window.RD.voice.setEnabled(config.voiceEnabled !== false);
  ui.setHud(app.gauges, Boolean(config.showStatusPanel));
  app.dirty = true;
}

function onSystemEvent(payload) {
  if (!payload) return;
  switch (payload.type) {
    case 'idle':
      app.wasIdle = true;
      if (!app.gauges.asleep) {
        app.pet.baseAnim = 'sleep';
        sayLocal('idleSleep', { duration: 4000 });
      }
      break;
    case 'active':
      if (app.wasIdle) {
        app.wasIdle = false;
        app.pet.play('surprised', 800);
        sayLocal('backFromIdle', { duration: 4000 });
      }
      break;
    case 'unlock':
    case 'resume':
      app.pet.play('wave', 1400);
      sayLocal('hello', { duration: 4500 });
      break;
    default:
      break;
  }
}

function onWindows(list) {
  if (!app.pet || !Array.isArray(list)) return;
  const d = app.display;
  const ox = d ? d.bounds.x : 0;
  const oy = d ? d.bounds.y : 0;
  const ground = bounds().ground;

  const wins = list.map((w) => ({
    id: w.id,
    x: w.x - ox,
    y: w.y - oy,
    w: w.w,
    h: w.h,
    zoomed: w.zoomed
  }));

  const now = performance.now();
  wins.forEach((win) => {
    const held = app.pushed[win.id];
    if (held && now - held.at < 500) win.x = held.x;
  });
  for (const id of Object.keys(app.pushed)) {
    if (now - app.pushed[id].at > 5000) delete app.pushed[id];
  }

  app.windows = wins;
  app.screenOffset = { x: ox, y: oy };
  const platforms = [];

  wins.forEach((win, index) => {
    if (win.y <= 20 || win.y >= ground - 12) return;

    let libres = [{ from: win.x, to: win.x + win.w }];
    for (let j = 0; j < index; j += 1) {
      const audessus = wins[j];
      if (win.y < audessus.y || win.y > audessus.y + audessus.h) continue;
      const reste = [];
      libres.forEach((s) => {
        if (audessus.x + audessus.w <= s.from || audessus.x >= s.to) {
          reste.push(s);
          return;
        }
        if (audessus.x > s.from) reste.push({ from: s.from, to: audessus.x });
        if (audessus.x + audessus.w < s.to) reste.push({ from: audessus.x + audessus.w, to: s.to });
      });
      libres = reste;
      if (!libres.length) break;
    }

    libres.forEach((s) => {
      const larg = s.to - s.from;
      if (larg < 90) return;
      if (s.to <= 0 || s.from >= window.innerWidth) return;
      platforms.push({ id: win.id, x: s.from, y: win.y, w: larg });
    });
  });

  app.windowPlatforms = platforms;
  syncPlatforms();
}

function onCommand(payload) {
  if (payload) runAction(payload.type, payload.value);
}

// démarrage

async function boot() {
  const data = await api.bootstrap();
  app.config = data.config;
  app.display = data.display;
  app.platform = data.platform || null;
  app.gauges = data.pet;

  await window.RD.sprites.init(data.manifest, data.assetsUrl);
  window.RD.voice.init(app.config.voiceEnabled !== false);

  layout();

  app.pet = new window.RD.Root({
    size: spriteSize(),
    bounds: bounds(),
    x: Math.round(window.innerWidth * 0.62)
  });
  app.pet.setGauges(app.gauges);

  app.pet.onCling = (side, deliberate) => {
    if (side !== 1 || deliberate) return;
    const front = app.windows[0];
    if (front) api.windowAction('minimize', front.id);
  };

  app.pet.onClimbUrge = () => {
    if (Math.random() < 0.5) sayLocal('climbUrge', { duration: 2600 });
  };

  app.pet.onLand = (impact, hard) => {
    spawnDust(impact);
    if (hard) {
      doAction('throw');
      sayLocal('thrown', { duration: 4000 });
    } else if (impact > 400) {
      sayLocal('landed', { duration: 2200 });
    }
  };

  window.RD.board.init();
  window.RD.showBoard = showBoard;

  ui.init({
    onMenu,
    onFeed: dropFood,
    onSend: sendChat,
    onBubbleResize: () => {
      if (app.pet) ui.positionBubble(app.pet.rect);
    },
    onTypingDone: () => {
      if (app.pet) app.pet.talking = false;
    }
  });

  applyState(app.gauges);
  applyConfig(app.config);

  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('blur', () => {
    if (ui.inputFocused()) ui.hideBubble();
    ui.closeAll(true);
    app.dragging = false;
    app.pressing = false;
    refreshInteractive();
  });
  window.addEventListener('resize', () => {
    layout();
    app.pet.resize(spriteSize(), bounds());
  });

  api.onPetState(applyState);
  api.onConfig(applyConfig);
  api.onSystem(onSystemEvent);
  api.onCommand(onCommand);
  api.onWindows(onWindows);
  api.onCursor(onCursor);
  api.onSay((payload) => say(payload && payload.text, { duration: 7000 }));

  watchBattery();
  setInterval(localHeartbeat, 45000);
  setInterval(() => api.getState().then(applyState), 60000);

  setTimeout(() => {
    app.pet.play('wave', 1500);

    sayLocal('hello', { duration: 5000, cachedOnly: true });
  }, 1200);

  lastTime = performance.now();
  setInterval(tick, Math.round(1000 / LOGIC_HZ));
  requestDraw();
}

boot().catch((err) => {
  console.error('[RootDesktop] démarrage impossible', err);
});
