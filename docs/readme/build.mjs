// Génère les visuels du README : node docs/readme/build.mjs
import fs from 'node:fs';
import { C, svg, text, label, title, frame, icon, spriteKit, wrap, measure, anim, ANIMS } from './lib.mjs';

const OUT = new URL('./', import.meta.url);
const ROOT = new URL('../../', import.meta.url);
const W = 1000;
const TILE = 320;

const pkg = JSON.parse(fs.readFileSync(new URL('package.json', ROOT), 'utf8'));
const lines = JSON.parse(fs.readFileSync(new URL('assets/lines.json', ROOT), 'utf8')).categories;
const lineCount = Object.values(lines).filter(Array.isArray).flat().length;
const rootAnims = Object.keys(ANIMS).filter(k => !/^(item|food)_/.test(k));

const THEMES = {
  dark: { bg: C.bg2, fg: C.txt, muted: C.txt2, stroke: C.line2, sunk: C.bg, corner: C.orange },
  light: { bg: C.cream, fg: C.ink, muted: C.creamInk2, stroke: C.creamSunk, sunk: C.creamSunk, corner: C.orange },
  orange: { bg: C.orange, fg: C.ink, muted: '#4a1d05', stroke: C.orangeD, sunk: C.orangeD, corner: C.ink },
};

const write = (name, content) => {
  fs.writeFileSync(new URL(name, OUT), content);
  console.log(`${name.padEnd(22)} ${(content.length / 1024).toFixed(1)} Ko`);
};

// Bulle de l'overlay (style.css : fond #241c14, texte en monospace), texte tapé lettre par lettre.
function bubble(x, y, w, rows, { delay = 0, size = 14, tail = 28 } = {}) {
  const lh = size + 8, pad = 16;
  const h = pad * 2 + rows.length * lh - 6;
  let body = frame(x, y, w, h, { fill: '#241c14', stroke: C.line2, corner: C.orange });
  let t = delay;
  rows.forEach((row, i) => {
    const ty = y + pad + size - 2 + i * lh;
    const tw = measure(row, 'm4', size) + 4;
    const n = [...row].length;
    const dur = n * 0.035;
    body += text(row, { x: x + pad, y: ty, cls: 'm4', size, fill: C.txt });
    body += `<rect x="${x + pad - 1}" y="${ty - size}" width="${tw.toFixed(1)}" height="${lh}" fill="#241c14" style="transform-box:fill-box;transform-origin:right;animation:type ${dur.toFixed(2)}s steps(${n}) ${t.toFixed(2)}s both"/>`;
    t += dur + 0.1;
  });
  const tailSvg = `<g class="px"><rect x="${x + tail}" y="${y + h}" width="12" height="4" fill="${C.line2}"/><rect x="${x + tail + 4}" y="${y + h + 4}" width="4" height="4" fill="${C.line2}"/></g>`;
  return { svg: `<g style="${anim('fade', 0.4, delay - 0.2)}">${body}${tailSvg}</g>`, h, end: t };
}
const TYPE_CSS = '@keyframes type{from{transform:scaleX(1)}to{transform:scaleX(0)}}';

// Jauges segmentées du HUD (ui.js : 10 cases, vert, orange puis rouge quand ça baisse).
function gauge(x, y, value, { cells = 10, cw = 8, ch = 8, gap = 2, empty = C.bg, delay = 0 } = {}) {
  const on = Math.round((value / 100) * cells);
  const col = value >= 45 ? C.good : value >= 20 ? '#e8b52b' : '#d94f2b';
  let out = '';
  for (let i = 0; i < cells; i++) {
    out += `<rect x="${x + i * (cw + gap)}" y="${y}" width="${cw}" height="${ch}" fill="${empty}"/>`;
    if (i < on) out += `<rect x="${x + i * (cw + gap)}" y="${y}" width="${cw}" height="${ch}" fill="${col}" style="${anim('fade', 0.25, delay + i * 0.05)}"/>`;
  }
  return `<g class="px">${out}</g>`;
}

const GAUGES = [['Faim', 64], ['Énergie', 78], ['Humeur', 71], ['Affection', 55]];

// ---------- Bannière ----------

function hero() {
  const kit = spriteKit();
  const h = 470;
  const sx = 500, sy = 36, sw = 464, sh = 398;
  const t = title(['Root vit sur', 'ton bureau.'], { x: 40, y: 172, size: 60, lh: 64, accent: new Set(['bureau']), delay: 0.2 });
  const sub = wrap('La mascotte pixel art de MakersHub se promène sur tes fenêtres, réclame à manger et discute avec toi grâce à Gemini.', 's4', 18, 410)
    .map((l, i) => text(l, { x: 40, y: 292 + i * 28, size: 18, fill: C.txt2, style: anim('rise', 0.8, t.end + i * 0.05) })).join('');

  let cx = 40;
  const chips = [['px-chat', 'Chat Gemini'], ['px-heart', 'Tamagotchi'], ['px-voice', 'Voix locale']].map(([ic, l], i) => {
    const w = 44 + measure(l, 's5', 14);
    const out = `<g style="${anim('rise', 0.7, t.end + 0.25 + i * 0.07)}">${frame(cx, 376, w, 40, { fill: C.bg2, stroke: C.line2, corner: null })}${icon(ic, { x: cx + 14, y: 388, size: 16, color: C.orange })}${text(l, { x: cx + 38, y: 401, size: 14, cls: 's5' })}</g>`;
    cx += w + 10;
    return out;
  }).join('');

  const win = (x, y, w, hh, d, fill) => `<g style="${anim('rise', 0.8, d)}">${frame(x, y, w, hh, { fill, stroke: C.line2, corner: null })}<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="22" fill="${C.bg4}" class="px"/>${[0, 1, 2].map(i => `<rect x="${x + w - 18 - i * 14}" y="${y + 10}" width="8" height="6" fill="${C.line2}" class="px"/>`).join('')}${[0, 1, 2].map(i => `<rect x="${x + 16}" y="${y + 42 + i * 18}" width="${[0.62, 0.48, 0.55][i] * (w - 32)}" height="6" fill="${C.line}" class="px"/>`).join('')}</g>`;

  const taskY = sy + sh - 36;
  const task = `<rect x="${sx + 2}" y="${taskY}" width="${sw - 4}" height="34" fill="${C.bg}" class="px"/><rect x="${sx + 2}" y="${taskY}" width="${sw - 4}" height="2" fill="${C.line2}" class="px"/>${[0, 1, 2, 3, 4].map(i => `<rect x="${sx + 196 + i * 18}" y="${taskY + 12}" width="10" height="10" fill="${i === 2 ? C.orange : C.line2}" class="px"/>`).join('')}`;

  const rootX = 772, rootY = 178 - 60;
  const b = bubble(682, 40, 266, ['Je reprends mon poste.', 'Tu peux continuer.'], { delay: 1.3, tail: rootX + 24 - 682 });

  const hud = (() => {
    const x = 520, y = 230;
    let out = frame(x, y, 132, 144, { fill: '#241c14', stroke: C.line2, corner: C.orange });
    out += text('ROOT', { x: x + 14, y: y + 24, cls: 'm5', size: 12, fill: C.orange, tracking: 0.1 }) + text('12 J', { x: x + 118, y: y + 24, cls: 'm4', size: 12, fill: C.txt2, anchor: 'end' });
    GAUGES.forEach(([l, v], i) => {
      out += text(l, { x: x + 14, y: y + 48 + i * 24, cls: 'm4', size: 11, fill: C.txt2 });
      out += gauge(x + 14, y + 53 + i * 24, v, { cw: 8, ch: 5, gap: 2, empty: C.bg, delay: 1 + i * 0.12 });
    });
    return `<g style="${anim('rise', 0.8, 0.8)}">${out}</g>`;
  })();

  const body = `${frame(0, 0, W, h, { fill: C.bg, stroke: C.line, corner: C.orange })}
<g style="${anim('rise', 0.7, 0)}">${kit.sprite('pose_face', { x: 36, y: 28, scale: 2 })}${text('RootDesktop', { x: 86, y: 54, size: 22, cls: 's5', fill: C.orange, tracking: -0.01 })}${text(`v${pkg.version}`, { x: 86 + measure('RootDesktop', 's5', 22) + 10, y: 54, cls: 'm4', size: 13, fill: C.txt3 })}</g>
${t.svg}${sub}${chips}
<g style="${anim('fade', 0.8, 0.1)}">${frame(sx, sy, sw, sh, { fill: C.bg2, stroke: C.line2, corner: C.orange })}</g>
${win(520, 64, 236, 150, 0.35, C.bg3)}
${win(664, 178, 280, 158, 0.5, C.bg3)}
<g style="${anim('fade', 0.6, 0.6)}">${task}</g>
${hud}
<g style="${anim('pop', 0.6, 0.9)};transform-origin:${rootX + 30}px ${rootY + 60}px">${kit.sprite('idle', { x: rootX, y: rootY, scale: 3 })}</g>
${b.svg}`;
  write('hero.svg', svg(W, h, body, { css: TYPE_CSS + kit.css(), defs: kit.defs(), title: 'RootDesktop : Root, la mascotte pixel art, vit sur ton bureau, par-dessus tes fenêtres' }));
}

// ---------- Tuiles de fonctionnalités ----------

const MINI = {
  chat: (t, kit) => {
    const dots = [0, 1, 2].map(i => `<rect x="${(136 + measure('Root réfléchit', 'm4', 12) + i * 10).toFixed(1)}" y="56" width="6" height="6" fill="${C.txt}" class="px" style="animation:pulse 1.2s ease-in-out ${(0.6 + i * 0.2).toFixed(1)}s infinite"/>`).join('');
    return `<g style="${anim('rise', 0.7, 0.2)}">${frame(112, 30, 186, 104, { fill: '#241c14', stroke: C.line2 })}
${text('Root réfléchit', { x: 128, y: 63, cls: 'm4', size: 12, fill: C.txt2 })}${dots}
<rect x="128" y="82" width="118" height="34" fill="#150f0a" stroke="${C.orange}" stroke-width="2" class="px"/>${text('Dis quelque…', { x: 138, y: 104, cls: 'm4', size: 12, fill: C.txt3 })}
<rect x="252" y="82" width="34" height="34" fill="${C.orange}" class="px"/><path d="M262 91 L278 99 L262 107 L265 99 Z" fill="${C.ink}"/></g>
${kit.sprite('think', { x: 26, y: 114, scale: 3, style: anim('pop', 0.6, 0.1) })}`;
  },

  look: (t, kit) => `<g style="${anim('rise', 0.7, 0.2)}"><rect x="110" y="28" width="186" height="118" fill="${C.ink}" class="px"/>
${[0, 1, 2, 3].map(i => `<rect x="126" y="${48 + i * 18}" width="${[120, 92, 140, 70][i]}" height="7" fill="${i === 2 ? C.orange2 : '#3a2a20'}" class="px"/>`).join('')}
<rect x="112" y="30" width="182" height="4" fill="${C.orange}" class="px" style="animation:scan 2.6s ease-in-out 1s infinite"/>
<rect x="188" y="146" width="30" height="12" fill="${C.ink}" class="px"/><rect x="168" y="158" width="70" height="6" fill="${C.ink}" class="px"/></g>
${kit.sprite('look_screen', { x: 26, y: 114, scale: 3, style: anim('pop', 0.6, 0.1) })}`,

  gauges: t => GAUGES.map(([l, v], i) => `<g style="${anim('rise', 0.6, 0.15 + i * 0.08)}">${text(l, { x: 26, y: 54 + i * 34, size: 15, fill: t.muted })}${gauge(124, 43 + i * 34, v, { cw: 14, ch: 12, gap: 3, empty: t.sunk, delay: 0.5 + i * 0.12 })}</g>`).join(''),

  physics: (t, kit) => `<rect x="24" y="176" width="272" height="2" fill="${t.stroke}" class="px"/>
<rect x="294" y="24" width="2" height="154" fill="${t.stroke}" class="px"/>
<g style="animation:drop 2.4s cubic-bezier(.5,0,.9,.6) .4s infinite">${kit.sprite('fall', { x: 60, y: 116, scale: 3 })}</g>
<g style="animation:climb 3.2s linear .4s infinite">${kit.sprite('climb', { x: 234, y: 116, scale: 3 })}</g>
`,

  windows: (t, kit) => {
    const win = (x, y, w, hh) => `${frame(x, y, w, hh, { fill: '#ffffff', stroke: t.stroke, corner: null })}<rect x="${x + 2}" y="${y + 2}" width="${w - 4}" height="14" fill="${t.stroke}" class="px"/>`;
    return `<g style="${anim('rise', 0.7, 0.15)}">${win(20, 120, 180, 62)}</g>
<g style="animation:shove 4s ease-in-out .8s infinite">${win(206, 70, 96, 112)}</g>
<g style="animation:walk 4s ease-in-out .8s infinite">${kit.sprite('walk', { x: 40, y: 60, scale: 3 })}</g>`;
  },

  voice: (t, kit) => {
    const bars = [0.4, 0.8, 0.55, 1, 0.65, 0.9, 0.45, 0.7, 0.35].map((s, i) => `<rect x="${130 + i * 18}" y="${Math.round(170 - 110 * s)}" width="10" height="${Math.round(110 * s)}" fill="${C.ink}" class="px fb" style="transform-origin:bottom;animation:eq ${(0.7 + (i % 3) * 0.17).toFixed(2)}s ease-in-out ${(i * 0.09).toFixed(2)}s infinite alternate"/>`).join('');
    return `<g style="${anim('fade', 0.6, 0.3)}">${bars}</g>${icon('px-voice', { x: 30, y: 36, size: 32, color: C.ink, style: anim('pop', 0.6, 0.2) })}
${kit.sprite('talk', { x: 26, y: 114, scale: 3, style: anim('pop', 0.6, 0.1) })}`;
  },
};

const FEATURE_CSS = `@keyframes scan{0%,100%{transform:translateY(0)}50%{transform:translateY(108px)}}
@keyframes drop{0%{transform:translateY(-110px);opacity:0}10%{opacity:1}55%,85%{transform:translateY(0);opacity:1}100%{transform:translateY(0);opacity:0}}
@keyframes climb{0%{transform:translateY(0);opacity:0}8%{opacity:1}80%{transform:translateY(-84px);opacity:1}100%{transform:translateY(-84px);opacity:0}}
@keyframes walk{0%{transform:translateX(0);opacity:0}8%{opacity:1}40%{transform:translateX(106px)}85%{transform:translateX(160px);opacity:1}100%{transform:translateX(160px);opacity:0}}
@keyframes shove{0%,40%{transform:translateX(0);opacity:1}85%{transform:translateX(54px);opacity:1}100%{transform:translateX(54px);opacity:0}}
@keyframes eq{from{transform:scaleY(.25)}to{transform:scaleY(1)}}`;

const FEATURES = [
  { slug: 'chat', title: 'Il discute', sub: 'Avec Gemini et son caractère', theme: 'dark' },
  { slug: 'look', title: "Il regarde l'écran", sub: 'Sur demande, ou de lui-même', theme: 'orange' },
  { slug: 'gauges', title: 'Quatre jauges', sub: "Elles baissent même app fermée", theme: 'light' },
  { slug: 'physics', title: 'Attrapé, lancé', sub: 'Il tombe, rebondit et grimpe', theme: 'dark' },
  { slug: 'windows', title: 'Sur tes fenêtres', sub: 'Il marche dessus et les pousse', theme: 'light' },
  { slug: 'voice', title: 'Une voix locale', sub: 'Piper, rien ne sort du PC', theme: 'orange' },
];

function feature(f) {
  const kit = spriteKit();
  const t = THEMES[f.theme], h = 290, pad = 24;
  const head = title([f.title], { x: pad, y: 236, size: 26, lh: 28, fill: t.fg, delay: 0.35 });
  const body = `${frame(0, 0, TILE, h, { fill: t.bg, stroke: t.stroke, corner: t.corner })}${MINI[f.slug](t, kit)}${head.svg}${text(f.sub, { x: pad, y: 264, size: 15, fill: t.muted, style: anim('rise', 0.7, head.end) })}`;
  write(`feature-${f.slug}.svg`, svg(TILE, h, body, { css: FEATURE_CSS + kit.css(), defs: kit.defs(), title: `${f.title} : ${f.sub}` }));
}

// ---------- Chiffres ----------

function stat(file, value, caption, theme) {
  const t = THEMES[theme], h = 170;
  const body = `${frame(0, 0, TILE, h, { fill: t.bg, stroke: t.stroke, corner: t.corner })}${text(String(value), { x: 24, y: 96, size: 64, cls: 's5', fill: t.fg, tracking: -0.04, style: anim('rise', 0.9, 0.2) })}${text(caption, { x: 26, y: 136, size: 15, fill: t.muted, style: anim('rise', 0.8, 0.35) })}`;
  write(file, svg(TILE, h, body, { title: `${value} ${caption}` }));
}

// ---------- Schéma ----------

function flow() {
  const kit = spriteKit();
  const h = 470;
  const head = title(['Qui fait quoi'], { x: 40, y: 64, size: 30, lh: 30 });
  const box = (x, y, w, hh, name, items, { ic, d, accent = false, path = '', size = 14 }) => {
    let out = frame(x, y, w, hh, { fill: accent ? C.orange : C.bg2, stroke: accent ? C.orangeD : C.line2, corner: accent ? C.ink : C.orange });
    out += icon(ic, { x: x + 20, y: y + 22, size: 18, color: accent ? C.ink : C.orange });
    out += text(name, { x: x + 48, y: y + 37, size: 19, cls: 's5', fill: accent ? C.ink : C.txt, tracking: -0.02 });
    items.forEach((it, i) => {
      out += text(it, { x: x + 20, y: y + 70 + i * 26, size, fill: accent ? '#4a1d05' : C.txt2 });
    });
    if (path) out += text(path, { x: x + 20, y: y + hh - 22, cls: 'm4', size: 12, fill: C.txt3 });
    return `<g style="${anim('rise', 0.8, d)}">${out}</g>`;
  };
  const overlay = box(40, 110, 270, 290, 'Overlay', ['Canvas transparent plein écran', 'Sprites, physique, particules', 'Bulle, menu, jauges', 'Clics traversants hors de Root'], { ic: 'widget', d: 0.2, path: 'src/renderer/pet/' });
  const main = box(380, 110, 260, 290, 'Processus principal', ['Jauges et sauvegarde', 'Réglages et clé API', 'Veille, inactivité, verrou', 'Icône de la barre système'], { ic: 'settings', d: 0.32, path: 'src/main/' });
  const right = [
    ['API Gemini', ['Chat, capture, phrases spontanées'], 'px-chat', true],
    ['Piper', ['Voix française calculée en local'], 'px-voice', false],
    ['Fenêtres du système', ['PowerShell sous Windows, X11'], 'screen', false],
  ].map(([n, it, ic, acc], i) => box(700, 110 + i * 100, 260, 90, n, it, { ic, d: 0.44 + i * 0.08, accent: acc, size: 13.5 })).join('');

  let wires = '';
  [210, 290].forEach((y, i) => {
    wires += `<rect x="312" y="${y}" width="66" height="2" fill="${C.line2}" class="px"/>`;
    wires += `<rect x="${i ? 372 : 312}" y="${y - 2}" width="6" height="6" fill="${i ? C.orange2 : C.orange}" class="px" style="animation:${i ? 'left' : 'right'} 1.6s linear ${(1 + i * 0.5).toFixed(1)}s infinite"/>`;
  });
  wires += text('IPC', { x: 345, y: 256, cls: 'm5', size: 12, fill: C.txt3, anchor: 'middle', style: anim('fade', 0.6, 0.8) });
  [155, 255, 355].forEach((y, i) => {
    wires += `<rect x="642" y="${y}" width="56" height="2" fill="${C.line2}" class="px"/>`;
    wires += `<rect x="642" y="${y - 2}" width="6" height="6" fill="${C.orange}" class="px" style="animation:out 1.6s linear ${(1.2 + i * 0.35).toFixed(2)}s infinite"/>`;
  });
  const foot = label('La clé API reste dans le processus principal, jamais dans la fenêtre de Root', { x: 40, y: 440, style: anim('fade', 0.6, 1) });
  const body = `${frame(0, 0, W, h, { fill: C.bg, stroke: C.line, corner: C.orange })}${head.svg}
${label('Electron · JS natif · sans SDK', { x: W - 40, y: 60, anchor: 'end', style: anim('fade', 0.6, 0.3) })}
${overlay}${main}${right}${wires}${foot}
${kit.sprite('idle', { x: 234, y: 316, scale: 3, style: anim('pop', 0.6, 0.6) })}`;
  const css = '@keyframes right{from{transform:translateX(0);opacity:0}15%,85%{opacity:1}to{transform:translateX(60px);opacity:0}}@keyframes out{from{transform:translateX(0);opacity:0}15%,85%{opacity:1}to{transform:translateX(50px);opacity:0}}@keyframes left{from{transform:translateX(0);opacity:0}15%,85%{opacity:1}to{transform:translateX(-60px);opacity:0}}';
  write('flow.svg', svg(W, h, body, { css: css + kit.css(), defs: kit.defs(), title: "L'overlay dessine Root, le processus principal gère les jauges et la clé, et parle à Gemini, à Piper et aux fenêtres du système" }));
}

// ---------- Galerie des animations ----------

function gallery() {
  const kit = spriteKit();
  const names = [...rootAnims, 'item_heart', 'item_zzz'];
  const cols = 9, cw = 92, gap = (W - 80 - cols * cw) / (cols - 1), top = 104, rh = 128;
  const rows = Math.ceil(names.length / cols);
  const h = top + rows * rh + 16;
  const head = title([`${rootAnims.length} animations dessinées à la main`], { x: 40, y: 64, size: 28, lh: 28 });
  const cells = names.map((n, i) => {
    const x = 40 + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * rh;
    const d = 0.2 + i * 0.025;
    return `<g style="${anim('rise', 0.6, d)}">${frame(x, y, cw, cw, { fill: C.bg2, stroke: C.line, corner: null })}${kit.sprite(n, { x: x + 16, y: y + 16, scale: 3 })}${text(n, { x: x + cw / 2, y: y + cw + 20, cls: 'm4', size: 11, fill: C.txt3, anchor: 'middle' })}</g>`;
  }).join('');
  const body = `${frame(0, 0, W, h, { fill: C.bg, stroke: C.line, corner: C.orange })}${head.svg}${label('Pixilart · 20 x 20 px · assets/sprites', { x: W - 40, y: 60, anchor: 'end', style: anim('fade', 0.6, 0.3) })}${cells}`;
  write('sprites.svg', svg(W, h, body, { css: kit.css(), defs: kit.defs(), title: `Les ${rootAnims.length} animations de Root, jouées depuis les planches de assets/sprites` }));
}

hero();
FEATURES.forEach(feature);
stat('stat-lines.svg', lineCount, "répliques locales, sans appel à l'API", 'orange');
stat('stat-anims.svg', rootAnims.length, 'animations dessinées à la main', 'dark');
stat('stat-offline.svg', '48 h', 'de rattrapage maximum, app fermée', 'dark');
flow();
gallery();
