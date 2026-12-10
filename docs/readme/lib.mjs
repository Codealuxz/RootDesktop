// Briques des visuels du README, calées sur la DA de l'app (src/renderer/settings/settings.css).
import fs from 'node:fs';
import zlib from 'node:zlib';

const ROOT = new URL('../../', import.meta.url);
const FONTS = new URL('./fonts/', import.meta.url);

export const C = {
  bg: '#141110',
  bg2: '#1c1917',
  bg3: '#241f1c',
  bg4: '#2c2521',
  line: '#332c29',
  line2: '#463d38',
  ink: '#0d0a09',
  txt: '#f2ece8',
  txt2: '#a89d97',
  txt3: '#7a6f69',
  orange: '#f56218',
  orange2: '#ff9c46',
  orangeD: '#c14a0e',
  red: '#d32002',
  good: '#6fbf4a',
  cream: '#f2ece8',
  creamSunk: '#e4dcd5',
  creamInk2: '#5c4f47',
};

export const EASE = 'cubic-bezier(0.22,1,0.36,1)';

const metrics = JSON.parse(fs.readFileSync(new URL('metrics.json', FONTS), 'utf8'));
const FONT_FILES = { s4: 'Geist-Regular', s5: 'Geist-Medium', m4: 'GeistMono-Regular', m5: 'GeistMono-Medium' };
const fontData = Object.fromEntries(
  Object.entries(FONT_FILES).map(([k, f]) => [k, fs.readFileSync(new URL(`${f}.woff2`, FONTS)).toString('base64')]),
);

export const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function measure(str, cls = 's4', size = 16, tracking = 0) {
  const m = metrics[FONT_FILES[cls]];
  let w = 0;
  for (const ch of str) w += ((m.adv[ch] ?? m.adv.n) / m.upm) * size;
  return w + tracking * size * Math.max(0, [...str].length - 1);
}

export function wrap(str, cls, size, maxW) {
  const lines = [];
  let cur = '';
  for (const word of str.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && measure(next, cls, size) > maxW) {
      lines.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

const FAMILY = { s4: ['G', 400], s5: ['G', 500], m4: ['M', 400], m5: ['M', 500] };
const fontCss = used =>
  [...used].map(k => `@font-face{font-family:'${FAMILY[k][0]}';font-weight:${FAMILY[k][1]};src:url(data:font/woff2;base64,${fontData[k]}) format('woff2')}`).join('');

const BASE_CSS = `
.s4{font-family:'G',Helvetica,Arial,sans-serif;font-weight:400}
.s5{font-family:'G',Helvetica,Arial,sans-serif;font-weight:500}
.m4{font-family:'M',ui-monospace,monospace;font-weight:400}
.m5{font-family:'M',ui-monospace,monospace;font-weight:500}
.fb{transform-box:fill-box}
.px{shape-rendering:crispEdges}
@keyframes rise{from{opacity:0;transform:translateY(16px)}}
@keyframes fade{from{opacity:0}}
@keyframes pop{from{opacity:0;transform:scale(.4)}}
@keyframes wipe{from{transform:scaleX(0)}}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.25}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
`;

export function svg(w, h, body, { css = '', defs = '', title = '' } = {}) {
  const used = new Set([...body.matchAll(/class="(s4|s5|m4|m5)\b/g)].map(m => m[1]));
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" role="img"${title ? ` aria-label="${esc(title)}"` : ''}>
${title ? `<title>${esc(title)}</title>` : ''}<defs><style>${fontCss(used)}${BASE_CSS}${css}</style>${defs}</defs>
${body}
</svg>
`;
}

export const anim = (name, dur, delay = 0, extra = 'both') => `animation:${name} ${dur}s ${EASE} ${delay.toFixed(3)}s ${extra}`;

export function text(str, { x = 0, y = 0, cls = 's4', size = 16, fill = C.txt, tracking = 0, anchor = 'start', style = '' } = {}) {
  const ls = tracking ? ` letter-spacing="${(tracking * size).toFixed(2)}"` : '';
  const an = anchor !== 'start' ? ` text-anchor="${anchor}"` : '';
  const st = style ? ` style="${style}"` : '';
  return `<text x="${x}" y="${y}" class="${cls}" font-size="${size}" fill="${fill}"${ls}${an}${st}>${esc(str)}</text>`;
}

// Label en Geist Mono majuscules, comme les intertitres des réglages (« CLÉ GEMINI »).
export const label = (str, o = {}) => text(str.toUpperCase(), { cls: 'm5', size: 12, tracking: 0.14, fill: C.txt3, ...o });

// Titre en Geist Medium, apparition mot par mot. Un seul style, l'accent ne change que la couleur.
export function title(lines, { x, y, size, lh, fill = C.txt, accent = null, accentFill = C.orange, delay = 0, step = 0.06 }) {
  const tracking = -0.03;
  const space = measure(' ', 's5', size) * 0.9;
  let out = '';
  let i = 0;
  lines.forEach((line, li) => {
    let cx = x;
    for (const word of line.split(' ')) {
      const hot = accent && accent.has(word.replace(/[.,!?:]/g, ''));
      out += text(word, { x: cx.toFixed(1), y: y + li * lh, size, cls: 's5', fill: hot ? accentFill : fill, tracking, style: anim('rise', 0.8, delay + i * step) });
      cx += measure(word, 's5', size, tracking) + space;
      i++;
    }
  });
  return { svg: out, end: delay + i * step };
}

// Cadre pixel des fenêtres de l'app : bord de 2 px et coins orange.
export function frame(x, y, w, h, { fill = C.bg2, stroke = C.line2, corner = C.orange, sw = 2 } = {}) {
  const c = 4;
  return `<g class="px"><rect x="${x + sw / 2}" y="${y + sw / 2}" width="${w - sw}" height="${h - sw}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>${corner ? `<rect x="${x}" y="${y}" width="${c}" height="${c}" fill="${corner}"/><rect x="${x + w - c}" y="${y + h - c}" width="${c}" height="${c}" fill="${corner}"/>` : ''}</g>`;
}

// Icônes pixel de l'app (assets/icons, 16 x 16).
const ICONS = Object.fromEntries(
  fs.readdirSync(new URL('assets/icons/', ROOT)).filter(f => f.endsWith('.svg')).map(f => {
    const src = fs.readFileSync(new URL(`assets/icons/${f}`, ROOT), 'utf8');
    return [f.replace('.svg', ''), [...src.matchAll(/<path d="([^"]+)"/g)].map(m => m[1])];
  }),
);

export function icon(name, { x, y, size = 16, color = C.txt, style = '' }) {
  if (!ICONS[name]) throw new Error(`Icône inconnue : ${name}`);
  return `<g class="px" transform="translate(${x} ${y}) scale(${size / 16})"${style ? ` style="${style}"` : ''}>${ICONS[name].map(d => `<path d="${d}" fill="${color}"/>`).join('')}</g>`;
}

// ---------- Sprites : lecture des planches PNG de assets/sprites ----------

function decodePng(buf) {
  let pos = 8;
  let width = 0, height = 0, colorType = 0, depth = 0, interlace = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') idat.push(data);
    pos += 12 + len;
  }
  if (depth !== 8 || colorType !== 6 || interlace) throw new Error('PNG attendu en RGBA 8 bits non entrelacé');
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = 4, stride = width * bpp;
  const px = Buffer.alloc(height * stride);
  for (let yy = 0; yy < height; yy++) {
    const f = raw[yy * (stride + 1)];
    const line = raw.subarray(yy * (stride + 1) + 1, (yy + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? px[yy * stride + i - bpp] : 0;
      const b = yy ? px[(yy - 1) * stride + i] : 0;
      const c = yy && i >= bpp ? px[(yy - 1) * stride + i - bpp] : 0;
      let v = line[i];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[yy * stride + i] = v & 255;
    }
  }
  return { width, height, px };
}

const hex = n => n.toString(16).padStart(2, '0');

// Une planche devient un chemin par couleur, en segments horizontaux.
function sheetPaths(file) {
  const { width, height, px } = decodePng(fs.readFileSync(new URL(`assets/sprites/${file}`, ROOT)));
  const byColor = new Map();
  for (let y = 0; y < height; y++) {
    let x = 0;
    while (x < width) {
      const i = (y * width + x) * 4;
      if (px[i + 3] < 128) { x++; continue; }
      const col = `#${hex(px[i])}${hex(px[i + 1])}${hex(px[i + 2])}`;
      let run = 1;
      while (x + run < width) {
        const j = (y * width + x + run) * 4;
        if (px[j + 3] < 128 || `#${hex(px[j])}${hex(px[j + 1])}${hex(px[j + 2])}` !== col) break;
        run++;
      }
      byColor.set(col, (byColor.get(col) || '') + `M${x} ${y}h${run}v1h-${run}z`);
      x += run;
    }
  }
  return { width, height, paths: [...byColor].map(([col, d]) => `<path d="${d}" fill="${col}"/>`).join('') };
}

const MANIFEST = JSON.parse(fs.readFileSync(new URL('assets/sprites/manifest.json', ROOT), 'utf8')).animations;
export const ANIMS = MANIFEST;

// Collecte les planches et les keyframes réellement utilisées dans un SVG.
export function spriteKit() {
  const sheets = new Map();
  const frames = new Set();

  const ensure = name => {
    const a = MANIFEST[name];
    if (!a) throw new Error(`Animation inconnue : ${name}`);
    if (!sheets.has(name)) sheets.set(name, sheetPaths(a.file));
    return a;
  };

  // Joue l'animation comme sprites.js : fps et ordre des frames du manifest.
  const sprite = (name, { x, y, scale = 4, frame: still = null, flip = false, style = '', fps = null }) => {
    const a = ensure(name);
    const fw = a.frameWidth, fh = a.frameHeight;
    const order = Array.isArray(a.order) && a.order.length ? a.order : [...Array(a.frames).keys()];
    let inner = `<use href="#sh-${name}" xlink:href="#sh-${name}"/>`;
    if (still !== null) inner = `<g transform="translate(${-still * fw} 0)">${inner}</g>`;
    else if (order.length > 1) {
      const key = `sp-${name}`;
      frames.add([key, order, fw]);
      const dur = order.length / (fps || a.fps);
      inner = `<g style="animation:${key} ${dur.toFixed(3)}s step-end infinite">${inner}</g>`;
    }
    const w = fw * scale, h = fh * scale;
    const flipT = flip ? ` transform="translate(${2 * x + w} 0) scale(-1 1)"` : '';
    return `<g${flipT}${style ? ` style="${style}"` : ''}><svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${fw} ${fh}" overflow="hidden" class="px">${inner}</svg></g>`;
  };

  const defs = () => [...sheets].map(([name, s]) => `<g id="sh-${name}" class="px">${s.paths}</g>`).join('');
  const css = () => {
    const seen = new Set();
    return [...frames].filter(([k]) => !seen.has(k) && seen.add(k)).map(([k, order, fw]) =>
      `@keyframes ${k}{${order.map((f, i) => `${((i / order.length) * 100).toFixed(3)}%{transform:translateX(${-f * fw}px)}`).join('')}100%{transform:translateX(${-order[order.length - 1] * fw}px)}}`,
    ).join('');
  };
  return { sprite, defs, css };
}
