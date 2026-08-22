// entity.js physique + décisions

'use strict';

window.RD = window.RD || {};

// réglages physiques

const GRAVITY = 2400;
const BOUNCE = 0.26;
const GROUND_FRICTION = 0.86;
const AIR_DRAG = 0.999;
const THROW_THRESHOLD = 620;
const CLING_CHANCE = 0.55;
const CLIMB_SPEED = 0.5;
const WALL_INSET = 0.18;
const CLIMB_TOP = 0;
const CLIMB_URGE = 0.03;

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}
function rand(min, max) {
  return min + Math.random() * (max - min);
}

class Root {
  constructor(options) {
    this.size = options.size;
    this.bounds = options.bounds;
    this.x = options.x;
    this.y = this.bounds.ground - this.size;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.pendingFacing = 0;
    this.grounded = true;
    this.held = false;

    this.baseAnim = 'idle';
    this.busyAnim = null;
    this.busyUntil = 0;
    this.busyThen = null;
    this.talking = false;

    this.frame = 0;
    this.frameClock = 0;
    this.nextDecision = 0;
    this.walkUntil = 0;
    this.target = null;
    this.climbing = 0;
    this.climbUntil = 0;
    this.clingBlockedUntil = 0;
    this.climbDir = -1;
    this.wallGoal = 0;
    this.pushing = false;
    this.scripted = false;
    this.platforms = [];
    this.floorId = null;
    this.gauges = {
      satiety: 80,
      energy: 80,
      mood: 70,
      affection: 60,
      asleep: false
    };
    this.onLand = null;
    this.onCling = null;
    this.onClimbUrge = null;
  }

  resize(size, bounds) {
    const ratio = size / this.size;
    this.size = size;
    this.bounds = bounds;
    this.x = clamp(this.x * ratio, bounds.left, bounds.right - size);
    if (this.grounded) this.y = bounds.ground - size;
    else this.y = clamp(this.y, 0, bounds.ground - size);
  }

  setGauges(state) {
    this.gauges = state;
  }

  get rect() {
    const inset = this.size * 0.12;
    return {
      x: this.x + inset,
      y: this.y + inset,
      w: this.size - inset * 2,
      h: this.size - inset
    };
  }

  contains(px, py, pad = 0) {
    const r = this.rect;
    return px >= r.x - pad && px <= r.x + r.w + pad && py >= r.y - pad && py <= r.y + r.h + pad;
  }

  get centerX() {
    return this.x + this.size / 2;
  }

  get chasing() {
    return this.target !== null && this.target !== undefined;
  }

  get signature() {
    return `${Math.round(this.x)}|${Math.round(this.y)}|${this.anim}|${this.frame}|${this.facing}`;
  }

  settle(anim, now, delay) {
    this.baseAnim = anim;
    this.walkUntil = 0;
    this.nextDecision = now + delay;
  }

  play(anim, durationMs, then) {
    if (this.pendingFacing && anim !== 'turn') {
      this.facing = this.pendingFacing;
      this.pendingFacing = 0;
    }
    this.busyAnim = anim;
    this.busyUntil = performance.now() + durationMs;
    this.busyThen = then || null;
    this.frame = 0;
    this.frameClock = 0;
  }

  stopBusy() {
    this.busyAnim = null;
    this.busyUntil = 0;
    const then = this.busyThen;
    this.busyThen = null;
    if (then) then();
  }

  // grab + lancer

  grab(pointerX, pointerY) {
    this.held = true;
    this.climbing = 0;
    this.wallGoal = 0;
    this.grabDX = pointerX - this.x;
    this.grabDY = pointerY - this.y;
    this.grounded = false;
    this.vx = 0;
    this.vy = 0;
    this.shaking = false;
    this.busyAnim = null;
    this.lastPointer = { x: pointerX, y: pointerY, t: performance.now() };
  }

  dragTo(pointerX, pointerY) {
    if (!this.held) return;
    const now = performance.now();
    const nx = clamp(
      pointerX - this.grabDX,
      this.bounds.left - this.size * 0.3,
      this.bounds.right - this.size * 0.7
    );
    const ny = clamp(pointerY - this.grabDY, -this.size * 0.2, this.bounds.ground - this.size * 0.35);
    if (this.lastPointer) {
      const dt = Math.max(8, now - this.lastPointer.t) / 1000;
      this.vx = (pointerX - this.lastPointer.x) / dt;
      this.vy = (pointerY - this.lastPointer.y) / dt;
    }
    this.x = nx;
    this.y = ny;
    this.lastPointer = { x: pointerX, y: pointerY, t: now };
    this.shaking = Math.hypot(this.vx, this.vy) > 900;
    if (Math.abs(this.vx) > 30) this.facing = this.vx > 0 ? 1 : -1;
  }

  release() {
    if (!this.held) return;
    this.held = false;
    this.shaking = false;
    this.vx = clamp(this.vx * 0.6, -900, 900);
    this.vy = clamp(this.vy * 0.5, -900, 900);
    this.grounded = false;
  }

  // demi tours + pivots

  turnTo(facing) {
    if (!facing || facing === this.facing) return 0;

    const occupe = Boolean(this.busyAnim) && this.busyAnim !== 'turn';
    const def = window.RD.sprites.def('turn');

    if (this.held || !this.grounded || occupe || !def || def.frames < 2) {
      this.facing = facing;
      this.pendingFacing = 0;
      return 0;
    }

    const dureeTour = Math.round((def.frames / Math.max(0.5, def.fps)) * 1000);
    this.pendingFacing = facing;
    this.play('turn', dureeTour, () => {
      if (this.pendingFacing) this.facing = this.pendingFacing;
      this.pendingFacing = 0;
    });

    if (this.baseAnim === 'walk' && this.walkUntil > performance.now()) this.walkUntil += dureeTour;

    return dureeTour;
  }

  pivot(anim) {
    const def = window.RD.sprites.def(anim);
    if (!def || def.frames < 2 || this.busyAnim) return 0;
    const duration = Math.round((def.frames / Math.max(0.5, def.fps)) * 1000);
    this.play(anim, duration);
    return duration;
  }

  // sol + plateformes

  get floorPlatform() {
    if (!this.floorId) return null;
    const cx = this.centerX;
    return this.platforms.find((p) => p.id === this.floorId && cx >= p.x && cx <= p.x + p.w) || null;
  }

  floorY() {
    const p = this.floorPlatform;
    return p ? p.y : this.bounds.ground;
  }

  crossedPlatform(prevBottom, nextBottom) {
    const cx = this.centerX;
    let best = null;
    for (const p of this.platforms) {
      if (cx < p.x + 6 || cx > p.x + p.w - 6) continue;
      if (p.y < prevBottom - 2 || p.y > nextBottom) continue;
      if (!best || p.y < best.y) best = p;
    }
    return best;
  }

  // choix du comprotement

  decide(now) {
    const g = this.gauges;

    if (g.asleep || g.energy <= 8) return this.settle('sleep', now, rand(6000, 12000));

    if (this.chasing) {
      const dx = this.target - this.centerX;
      if (Math.abs(dx) <= this.size * 0.3) return this.settle('idle', now, 350);
      this.baseAnim = 'walk';
      this.walkUntil = now + 2500 + this.turnTo(dx > 0 ? 1 : -1);
      this.nextDecision = now + 350;
      return;
    }

    if (this.wallGoal) {
      if (this.atWall(this.wallGoal)) {
        if (this.tryCling(this.wallGoal, now, true)) return;
        this.wallGoal = 0;
      } else {
        this.baseAnim = 'walk';
        this.walkUntil = now + 2000 + this.turnTo(this.wallGoal);
        this.nextDecision = now + 300;
        return;
      }
    }

    if (g.affection < 18 && g.mood < 40) return this.settle('sulk', now, rand(4000, 8000));
    if (g.satiety < 18) return this.settle('hungry', now, rand(3500, 7000));
    if (g.mood < 20) return this.settle('sad', now, rand(3500, 7000));

    const enforme = g.energy > 45 && g.mood > 45;
    const tirage = Math.random();
    const chanceMarche = enforme ? 0.55 : 0.28;

    if (
      enforme &&
      !this.floorId &&
      now >= this.clingBlockedUntil &&
      tirage < CLIMB_URGE &&
      window.RD.sprites.def('climb')
    ) {
      const side = this.centerX < (this.bounds.left + this.bounds.right) / 2 ? -1 : 1;
      const marchait = this.baseAnim === 'walk';
      this.wallGoal = side;
      this.baseAnim = 'walk';
      const tempsTour = this.turnTo(side);
      const temps_pivot = marchait || tempsTour ? 0 : this.pivot('face_to_side');
      this.walkUntil = now + 4000 + tempsTour + temps_pivot;
      this.nextDecision = now + 300 + tempsTour + temps_pivot;
      if (this.onClimbUrge) this.onClimbUrge(side);
      return;
    }

    if (tirage < chanceMarche) {
      let dir = Math.random() < 0.5 ? -1 : 1;
      if (this.x <= this.bounds.left + 8) dir = 1;
      if (this.x >= this.bounds.right - this.size - 8) dir = -1;
      const marchait = this.baseAnim === 'walk';
      this.baseAnim = 'walk';
      const tempsTour = this.turnTo(dir);

      const temps_pivot = marchait || tempsTour ? 0 : this.pivot('face_to_side');
      this.walkUntil = now + rand(1400, 4200) + tempsTour + temps_pivot;
      this.nextDecision = this.walkUntil;
    } else if (tirage < chanceMarche + 0.25) {
      const temps_pivot = this.baseAnim === 'walk' ? this.pivot('side_to_face') : 0;
      this.settle('sit', now, rand(3000, 9000) + temps_pivot);
    } else {
      const temps_pivot = this.baseAnim === 'walk' ? this.pivot('side_to_face') : 0;
      this.settle('idle', now, rand(2000, 6000) + temps_pivot);
      if (!temps_pivot && Math.random() < 0.3) this.turnTo(this.facing * -1);
    }
  }

  // murs + escalade

  atWall(side) {
    return side < 0 ? this.x <= this.bounds.left + 2 : this.x >= this.bounds.right - this.size - 2;
  }

  tryCling(side, now, deliberate) {
    if (this.climbing || this.held) return false;
    if (now < this.clingBlockedUntil) return false;

    if (!deliberate) {
      if (Math.abs(this.vx) < 180) return false;
      if (Math.random() > CLING_CHANCE) return false;
    }

    const def = window.RD.sprites.def('climb');
    if (!def || def.frames < 2) return false;

    this.wallGoal = 0;
    this.climbing = side;
    this.climbDir = -1;
    this.facing = side;
    this.grounded = false;
    this.vx = 0;
    this.vy = 0;
    this.busyAnim = null;
    this.pendingFacing = 0;
    this.climbUntil = now + rand(3000, 7000);
    if (this.onCling) this.onCling(side, Boolean(deliberate));

    const margin = this.size * WALL_INSET;
    this.x = side < 0 ? this.bounds.left - margin : this.bounds.right - this.size + margin;
    return true;
  }

  letGo() {
    if (!this.climbing) return;
    const side = this.climbing;
    this.climbing = 0;
    this.climbDir = -1;

    this.clingBlockedUntil = performance.now() + 700;
    this.vx = -side * rand(260, 620);
    this.vy = -rand(120, 340);
    this.grounded = false;
  }

  // anim courante

  get anim() {
    if (this.held) return this.shaking ? 'drag_shake' : 'grabbed';

    if (this.climbing) {
      return this.climbDir < 0 && this.y <= CLIMB_TOP + 0.5 ? 'pose_side' : 'climb';
    }
    if (!this.grounded) return 'fall';
    if (this.busyAnim) return this.busyAnim;
    if (this.talking && this.baseAnim !== 'sleep') return 'talk';
    return this.baseAnim;
  }

  // boucle physique + frames

  update(dt, now) {
    const before = this.signature;

    if (this.busyAnim && now >= this.busyUntil) this.stopBusy();

    if (!this.held && !this.scripted) {
      if (this.climbing) {
        const wallFloor = this.bounds.ground - this.size;
        if (this.climbDir < 0) {
          if (this.y > CLIMB_TOP) {
            this.y = Math.max(CLIMB_TOP, this.y - CLIMB_SPEED * this.size * dt);

            if (this.y <= CLIMB_TOP) this.climbUntil = now + rand(2500, 6000);
          } else if (now >= this.climbUntil) {
            if (Math.random() < 0.5) this.climbDir = 1;
            else this.letGo();
          }
        } else {
          this.y = Math.min(wallFloor, this.y + CLIMB_SPEED * this.size * dt);
          if (this.y >= wallFloor) {
            this.climbing = 0;
            this.climbDir = -1;
            this.y = wallFloor;
            this.x = clamp(this.x, this.bounds.left, this.bounds.right - this.size);
            this.vx = 0;
            this.vy = 0;
            this.grounded = true;
            this.nextDecision = now + 300;
            this.clingBlockedUntil = now + 700;
          }
        }
      } else if (!this.grounded) {
        const prevBottom = this.y + this.size;
        this.vy += GRAVITY * dt;
        this.vx *= AIR_DRAG;
        this.x += this.vx * dt;
        this.y += this.vy * dt;

        if (this.x < this.bounds.left) {
          this.x = this.bounds.left;
          if (!this.tryCling(-1, now)) this.vx = -this.vx * 0.4;
        }
        const maxX = this.bounds.right - this.size;
        if (this.x > maxX) {
          this.x = maxX;
          if (!this.tryCling(1, now)) this.vx = -this.vx * 0.4;
        }

        const fenetre_traverse = this.vy > 0 ? this.crossedPlatform(prevBottom, this.y + this.size) : null;
        if (fenetre_traverse) this.floorId = fenetre_traverse.id;
        else if (this.y + this.size >= this.bounds.ground) this.floorId = null;

        const hauteurSol = (fenetre_traverse ? fenetre_traverse.y : this.bounds.ground) - this.size;
        if (this.y >= hauteurSol) {
          const vitesse_chute = this.vy;
          this.y = hauteurSol;
          if (vitesse_chute > 260) {
            this.vy = -vitesse_chute * BOUNCE;
            this.grounded = this.vy > -90;
            if (this.grounded) this.vy = 0;
          } else {
            this.vy = 0;
            this.grounded = true;
          }
          if (this.grounded) {
            this.vx *= GROUND_FRICTION;
            this.play('land', 260);
            this.nextDecision = now + 400;
            if (this.onLand) this.onLand(vitesse_chute, vitesse_chute >= THROW_THRESHOLD);
          }
        }
      } else {
        if (this.baseAnim === 'walk' && !this.busyAnim && now < this.walkUntil) {
          const effort = this.pushing ? 0.42 : 1;
          const speed = this.size * (this.chasing ? 2.1 : 0.95) * effort;
          this.x += this.facing * speed * dt;

          if (this.x <= this.bounds.left) {
            this.x = this.bounds.left;
            if (this.wallGoal !== -1 || !this.tryCling(-1, now, true)) this.turnTo(1);
          }
          const maxX = this.bounds.right - this.size;
          if (this.x >= maxX) {
            this.x = maxX;
            if (this.wallGoal !== 1 || !this.tryCling(1, now, true)) this.turnTo(-1);
          }
        } else if (Math.abs(this.vx) > 2) {
          this.x += this.vx * dt;
          this.vx *= Math.pow(GROUND_FRICTION, dt * 60);
          this.x = clamp(this.x, this.bounds.left, this.bounds.right - this.size);
        }

        const platf = this.floorPlatform;
        if (this.floorId && !platf) {
          this.floorId = null;
          this.grounded = false;
        } else if (platf) {
          const cx = this.centerX;
          const bord = platf;
          if (cx < bord.x + 4 || cx > bord.x + bord.w - 4) {
            this.floorId = null;
            this.grounded = false;
          } else {
            const y_cible = platf.y - this.size;

            if (y_cible > this.y + 6) {
              this.floorId = null;
              this.grounded = false;
            } else {
              this.y = y_cible;
            }
          }
        } else {
          this.y = this.bounds.ground - this.size;
        }

        if (this.grounded && !this.busyAnim && now >= this.nextDecision) this.decide(now);
      }
    }

    const current = this.anim;
    const def = window.RD.sprites.def(current);
    this.frameClock += dt;
    const step = 1 / Math.max(0.5, def.fps);
    while (this.frameClock >= step) {
      this.frameClock -= step;
      const next = this.frame + 1;
      if (!def.loop && next >= def.frames) this.frame = def.frames - 1;
      else this.frame = next % def.frames;
    }

    return this.signature !== before;
  }
}

window.RD.Root = Root;
