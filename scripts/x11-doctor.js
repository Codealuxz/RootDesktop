// x11-doctor.js diagnostic de la session graphique avant de blamer le code
// usage electron scripts/x11-doctor.js

'use strict';

const { app, screen } = require('electron');

const NEEDED = [
  '_NET_CLIENT_LIST_STACKING',
  '_NET_MOVERESIZE_WINDOW',
  '_NET_WM_STATE_HIDDEN',
  '_NET_WM_STATE_MAXIMIZED_VERT',
  '_NET_WM_WINDOW_TYPE',
  '_NET_FRAME_EXTENTS'
];

const verdicts = [];

function line(label, value) {
  console.log(`  ${String(label).padEnd(34)} ${value}`);
}

function verdict(ok, message) {
  verdicts.push({ ok, message });
  console.log(`  ${ok ? 'OK   ' : 'ALERTE'} ${message}`);
}

function ask(client, name, args) {
  return new Promise((resolve) => {
    try {
      client[name](...args, (err, res) => {
        if (err) {
          resolve(null);
          return true;
        }
        resolve(res);
        return true;
      });
    } catch (err) {
      resolve(null);
    }
  });
}

function cards(reply) {
  const out = [];
  if (!reply || !reply.data || reply.format !== 32) return out;
  for (let i = 0; i + 4 <= reply.data.length; i += 4) out.push(reply.data.readUInt32LE(i));
  return out;
}

function text(reply) {
  if (!reply || !reply.data || !reply.data.length) return '';
  return reply.data.toString('utf8').replace(/\0+$/, '').trim();
}

async function inspectX11() {
  let x11 = null;
  try {
    x11 = require('x11');
  } catch (err) {
    verdict(false, `la lib x11 est absente (${err.message}) — lance npm install`);
    return;
  }

  const display = await new Promise((resolve) => {
    x11.createClient((err, dpy) => resolve(err ? null : dpy));
  });

  if (!display) {
    verdict(
      false,
      "impossible de se connecter au serveur X — DISPLAY absent, ou l'autorisation Xauthority est refusée"
    );
    return;
  }

  const client = display.client;
  client.on('error', () => {});
  const root = display.screen[0].root;
  verdict(true, `connexion au serveur X établie (racine ${root})`);

  const atom = async (name) => (await ask(client, 'InternAtom', [false, name])) || 0;

  console.log('\n--- gestionnaire de fenêtres ---');
  const checkAtom = await atom('_NET_SUPPORTING_WM_CHECK');
  const owner = cards(await ask(client, 'GetProperty', [0, root, checkAtom, 0, 0, 4]))[0];
  if (owner) {
    const nameAtom = await atom('_NET_WM_NAME');
    const wmName = text(await ask(client, 'GetProperty', [0, owner, nameAtom, 0, 0, 64]));
    verdict(true, `gestionnaire EWMH détecté : ${wmName || 'sans nom'}`);
  } else {
    verdict(false, 'aucun gestionnaire EWMH ne se déclare — Root ne verra aucune fenêtre');
  }

  const supportedAtom = await atom('_NET_SUPPORTED');
  const supported = new Set(cards(await ask(client, 'GetProperty', [0, root, supportedAtom, 0, 0, 4096])));

  console.log('\n--- fonctions dont Root a besoin ---');
  for (const name of NEEDED) {
    const id = await atom(name);
    const has = supported.has(id);
    if (name === '_NET_MOVERESIZE_WINDOW') {
      verdict(
        has,
        has
          ? `${name} supporté : Root pourra pousser les fenêtres`
          : `${name} absent : Root marchera sur les fenêtres mais ne pourra pas les pousser`
      );
    } else if (name === '_NET_FRAME_EXTENTS') {
      line(name, has ? 'déclaré' : 'non déclaré (repli sur la fenêtre cadre)');
    } else {
      verdict(has, has ? `${name} supporté` : `${name} absent, comportement dégradé`);
    }
  }

  console.log('\n--- compositeur (transparence de Root) ---');
  const cmAtom = await atom('_NET_WM_CM_S0');
  const compositor = await ask(client, 'GetSelectionOwner', [cmAtom]);
  if (compositor) {
    verdict(true, `un compositeur tourne (fenêtre ${compositor}) : la transparence devrait marcher`);
  } else {
    verdict(
      false,
      "aucun compositeur : l'overlay risque de sortir en rectangle noir — lance picom, ou coche « désactiver l'accélération matérielle » dans les réglages"
    );
  }

  console.log('\n--- ce que la sonde voit ---');
  const stackAtom = await atom('_NET_CLIENT_LIST_STACKING');
  let wins = cards(await ask(client, 'GetProperty', [0, root, stackAtom, 0, 0, 4096]));
  if (!wins.length) {
    const listAtom = await atom('_NET_CLIENT_LIST');
    wins = cards(await ask(client, 'GetProperty', [0, root, listAtom, 0, 0, 4096]));
  }
  line('fenêtres listées par le gestionnaire', wins.length);

  const nameAtom = await atom('_NET_WM_NAME');
  const extentsAtom = await atom('_NET_FRAME_EXTENTS');
  let withExtents = 0;

  for (const wid of wins.slice().reverse().slice(0, 8)) {
    const [geom, origin, named, ext] = await Promise.all([
      ask(client, 'GetGeometry', [wid]),
      ask(client, 'TranslateCoordinates', [wid, root, 0, 0]),
      ask(client, 'GetProperty', [0, wid, nameAtom, 0, 0, 64]),
      ask(client, 'GetProperty', [0, wid, extentsAtom, 0, 0, 4])
    ]);
    const frame = cards(ext);
    if (frame.length >= 4) withExtents += 1;
    if (!geom || !origin) continue;
    const title = (text(named) || '(sans titre)').slice(0, 34);
    const deco = frame.length >= 4 ? `cadre ${frame.join('/')}` : 'sans cadre publié';
    line(title, `${geom.width}x${geom.height} en ${origin.destX},${origin.destY} — ${deco}`);
  }

  if (wins.length && !withExtents) {
    verdict(
      false,
      'aucune fenêtre ne publie _NET_FRAME_EXTENTS : le repli sur la fenêtre cadre sera utilisé, à vérifier visuellement (Root doit marcher SUR la barre de titre, pas dessous)'
    );
  } else if (withExtents) {
    verdict(true, `${withExtents} fenêtre(s) publient leurs marges de décoration`);
  }

  client.terminate();
}

app.whenReady().then(async () => {
  console.log('--- session ---');
  line('plateforme', process.platform);
  line('XDG_SESSION_TYPE', process.env.XDG_SESSION_TYPE || '(vide)');
  line('XDG_CURRENT_DESKTOP', process.env.XDG_CURRENT_DESKTOP || '(vide)');
  line('DISPLAY', process.env.DISPLAY || '(vide)');
  line('WAYLAND_DISPLAY', process.env.WAYLAND_DISPLAY || '(vide)');

  const platform = require('../src/main/platform');
  line('vu par RootDesktop', JSON.stringify(platform.info()));

  console.log('\n--- écrans ---');
  screen.getAllDisplays().forEach((d, i) => {
    line(
      `écran ${i}${d.internal ? ' (interne)' : ''}`,
      `${d.bounds.width}x${d.bounds.height} en ${d.bounds.x},${d.bounds.y} — échelle ${d.scaleFactor}`
    );
  });
  const scaled = screen.getAllDisplays().some((d) => d.scaleFactor !== 1);
  if (process.platform === 'linux') {
    if (scaled) {
      verdict(
        false,
        "un écran n'est pas à l'échelle 1 : X11 donne des pixels physiques et Root raisonne en points logiques, donc il risque de marcher à côté des fenêtres. Signale-le, la conversion n'est pas encore posée"
      );
    } else {
      verdict(true, "tous les écrans sont à l'échelle 1, pas de conversion de coordonnées à craindre");
    }
  }

  if (platform.info().session === 'wayland') {
    console.log('');
    verdict(
      false,
      'session Wayland : Root vivra sur le bureau mais ne verra aucune fenêtre. Reconnecte-toi en choisissant une session Xorg pour tester la suite.'
    );
  } else if (process.platform === 'linux') {
    console.log('');
    await inspectX11();
  } else {
    console.log('\n  Ce diagnostic ne sert que sur Linux.');
  }

  const alerts = verdicts.filter((v) => !v.ok);
  console.log('\n--- verdict ---');
  if (!alerts.length) {
    console.log("  Rien à signaler : la session a tout ce qu'il faut à RootDesktop.");
  } else {
    alerts.forEach((v) => console.log(`  ALERTE ${v.message}`));
    console.log(`\n  ${alerts.length} point(s) à surveiller.`);
  }

  app.exit(0);
});
