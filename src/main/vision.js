// vision.js capture d'écran

'use strict';

const { desktopCapturer, screen } = require('electron');
const hub = require('./hub');
const platform = require('./platform');

const MAX_WIDTH = 1280;

function targetSize(display) {
  const { width, height } = display.size;
  const scale = Math.min(1, MAX_WIDTH / Math.max(1, width));
  return {
    width: Math.max(320, Math.round(width * scale)),
    height: Math.max(180, Math.round(height * scale))
  };
}

// détection capture noire (pc shadow)

function looksBlank(image) {
  try {
    const mini = image.resize({ width: 32, quality: 'good' });
    const pixels = mini.toBitmap();
    let somme = 0;
    let lumi_max = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const lumi = (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
      somme += lumi;
      if (lumi > lumi_max) lumi_max = lumi;
    }
    const moyene = somme / (pixels.length / 4);
    return {
      blank: lumi_max < 8,
      avg: Math.round(moyene),
      max: Math.round(lumi_max)
    };
  } catch (err) {
    return { blank: false, avg: -1, max: -1 };
  }
}

function blankReason() {
  if (platform.info().session === 'wayland') {
    return (
      'La capture est revenue entièrement noire. Sous Wayland, elle passe par le portail du bureau : ' +
      'vérifie que xdg-desktop-portal et PipeWire sont installés, et autorise le partage quand il est demandé.'
    );
  }
  return "La capture est revenue entièrement noire. L'accélération matérielle ou le pilote d'affichage bloque la capture.";
}

async function capture() {
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const size = targetSize(display);
  const overlay = hub.getOverlay();

  if (overlay && overlay.isVisible()) {
    overlay.hide();
    await new Promise((r) => setTimeout(r, 140));
  }

  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: size,
      fetchWindowIcons: false
    });
    if (!sources.length) return { ok: false, error: "Aucune source d'écran disponible." };

    let source = sources.find((s) => String(s.display_id) === String(display.id)) || sources[0];
    let test = looksBlank(source.thumbnail);

    if (test.blank) {
      for (const autre of sources) {
        if (autre === source) continue;
        const autreTest = looksBlank(autre.thumbnail);
        if (!autreTest.blank) {
          source = autre;
          test = autreTest;
          break;
        }
      }
    }

    if (test.blank) {
      return { ok: false, error: blankReason() };
    }

    const image = source.thumbnail;
    const jpeg = image.toJPEG(72);
    return {
      ok: true,
      base64: jpeg.toString('base64'),
      mimeType: 'image/jpeg',
      width: image.getSize().width,
      height: image.getSize().height,
      bytes: jpeg.length,
      sourceName: source.name
    };
  } catch (err) {
    return { ok: false, error: `Capture impossible : ${err.message}` };
  } finally {
    if (overlay && !overlay.isDestroyed() && !overlay.isVisible()) {
      overlay.showInactive();
      overlay.setAlwaysOnTop(true, 'screen-saver');
    }
  }
}

module.exports = { capture };
