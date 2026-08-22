# RootDesktop

Compagnon de bureau Windows avec Root, la mascotte pixel art de MakersHub by Aywen.

Root se déplace au-dessus des fenêtres, réagit à ce qui se passe sur le PC, et discute via l'API
Gemini. C'est aussi un tamagotchi avec quatre jauges qui descendent en temps réel, même application
fermée.

![Démonstration de RootDesktop](docs/demo.gif)

## Ce qu'il fait

- Chat en bulle propulsé par Gemini. Sa personnalité est écrite dans `assets/prompts.json`.
- Capture d'écran envoyée à Gemini pour qu'il commente ce qui est affiché. Sur demande, ou de
  lui-même si l'option est activée.
- Quatre jauges : faim, énergie, humeur, affection. Elles changent ses animations et le ton de ses
  réponses.
- On peut le nourrir, le caresser, jouer à la balle avec lui, le faire dormir.
- Physique : on l'attrape à la souris, il tombe, rebondit, s'accroche aux bords de l'écran et grimpe.
- Il marche sur le bord haut des fenêtres ouvertes, les pousse, et tombe si on les réduit.
- Voix neuronale calculée en local par Piper. Aucun son ne sort du PC.
- Réactions sans appel API : heure tardive, batterie faible, inactivité, session verrouillée.

## Installation

Il faut Windows et Node.js.

```
npm install
npm start
```

Au premier lancement, une fenêtre demande une clé Gemini. Elle est gratuite sur
[aistudio.google.com/apikey](https://aistudio.google.com/apikey).

Sans clé, Root tourne quand même. Il se déplace, mange, joue et réclame des caresses. Il ne parle
juste pas.

## Configuration

Les réglages vivent dans `%APPDATA%/RootDesktop/config.json`. Un exemple est fourni dans
`config.example.json`.

| Réglage | Défaut | Description |
|---|---|---|
| `model` | `gemini-2.5-flash` | modèle principal |
| `fallbackModel` | `gemini-3.5-flash` | pris si le principal échoue |
| `spontaneousChat` | `true` | phrases spontanées |
| `spontaneousVision` | `false` | captures d'écran de sa propre initiative |
| `spontaneousCooldownMinutes` | `10` | délai minimum entre deux phrases |
| `scale` | `3` | taille du sprite |
| `voiceEnabled` | `true` | synthèse vocale |

Ses répliques locales sont dans `assets/lines.json` et ses instructions Gemini dans
`assets/prompts.json`. Les deux fichiers sont relus au démarrage, il n'y a pas de code à toucher.

## Voix

Le moteur Piper est livré dans `vendor/piper`, soit 72 Mo. Rien à installer. S'il manque, Root
bascule sur la synthèse vocale de Windows.

Ses répliques locales peuvent être calculées d'avance en `.wav` pour sortir sans latence :

```
npm run voices
```

Ce cache pèse une centaine de mégaoctets et n'est pas versionné. Sans lui, chaque réplique est
synthétisée à la première écoute.

## Vie privée

Aucune capture d'écran n'est prise sans action de votre part, sauf si vous activez le mode spontané
dans les réglages.

Les captures ne touchent jamais le disque. Elles sont réduites en mémoire, envoyées à Gemini, puis
oubliées.

L'API Gemini est le seul service contacté. Il n'y a ni compte, ni serveur tiers, ni télémétrie.

La clé API reste dans `%APPDATA%/RootDesktop/config.json`. Elle ne descend jamais dans le renderer.

## Build

```
npm run dist
```

Sort un installeur NSIS et un exécutable portable dans `dist/`. Le binaire n'est pas signé, donc
Windows affiche un avertissement au premier lancement : « Informations complémentaires » puis
« Exécuter quand même ».

## Développement

```
npm run dev                       # avec les outils de développement
npm run format                    # Prettier
electron scripts/smoke-test.js    # test de fumée des deux fenêtres
```

Les sprites viennent d'exports Pixilart :

```
electron scripts/import-pixil.js [dossier source]
```

## Stack

Electron et JavaScript natif, sans dépendance d'exécution. Les appels Gemini passent par `fetch`,
sans SDK. Les animations sont des planches PNG découpées sur un canvas, décrites par
`assets/sprites/manifest.json`. Les fenêtres ouvertes sont lues par un script PowerShell
(`scripts/win-probe.ps1`) qui interroge l'API Win32.

## Crédits

![Les animations de Root](docs/apercu-sprites.png)

Tout le pixel art de Root est dessiné à la main dans Pixilart.

Les binaires de `vendor/piper` ne sont pas de moi et gardent leurs licences, détaillées dans
`vendor/piper/NOTICE.md`. Espeak-ng est en GPL v3.

## Licence

MIT
