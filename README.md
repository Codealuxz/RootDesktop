<p align="center">
  <img src="docs/readme/hero.svg" alt="RootDesktop : Root, la mascotte pixel art, vit sur ton bureau, par-dessus tes fenêtres" width="100%">
</p>

<p align="center">
  <b>Root, la mascotte pixel art de MakersHub, vit sur ton bureau : compagnon animé, tamagotchi et bavard grâce à Gemini.</b><br>
  Il se promène au-dessus des fenêtres, réagit à ce qui se passe sur le PC, réclame à manger et parle avec une voix calculée en local.
</p>

<p align="center">
  <code>Electron 42</code>&nbsp;&nbsp;<code>JS natif</code>&nbsp;&nbsp;<code>Canvas</code>&nbsp;&nbsp;<code>API Gemini</code>&nbsp;&nbsp;<code>Piper</code>&nbsp;&nbsp;<code>Windows</code>&nbsp;&nbsp;<code>Linux X11</code>
</p>

<p align="center">
  <a href="https://github.com/Codealuxz/RootDesktop/releases/latest"><b>Télécharger la dernière version</b></a> (v1.1.0, Windows et Linux)
</p>

<p align="center">
  <img src="docs/screens/discussion.png" alt="Root sous une bulle de discussion avec le champ de saisie, et le tiroir des quatre jauges ouvert à droite" width="100%"><br>
  <sub>Un clic sur Root, « Parler » : la bulle attend ta question, le tiroir des jauges est ouvert à droite</sub>
</p>

---

## Ce que ça fait

<p align="center">
  <img src="docs/readme/feature-chat.svg" alt="Il discute : avec Gemini et son caractère" width="32%">&nbsp;<img src="docs/readme/feature-look.svg" alt="Il regarde l'écran : sur demande, ou de lui-même" width="32%">&nbsp;<img src="docs/readme/feature-gauges.svg" alt="Quatre jauges : elles baissent même app fermée" width="32%">
  <img src="docs/readme/feature-physics.svg" alt="Attrapé, lancé : il tombe, rebondit et grimpe" width="32%">&nbsp;<img src="docs/readme/feature-windows.svg" alt="Sur tes fenêtres : il marche dessus et les pousse" width="32%">&nbsp;<img src="docs/readme/feature-voice.svg" alt="Une voix locale : Piper, rien ne sort du PC" width="32%">
</p>

| | |
|---|---|
| **Discussion** | Bulle de chat propulsée par Gemini, sans SDK (`fetch` direct). Les 40 derniers messages sont gardés comme historique. Sa personnalité, ses règles de format et l'effet de ses jauges sur son ton sont écrits dans `assets/prompts.json` |
| **Regard sur l'écran** | « Regarder l'écran » capture l'écran sous la souris, réduit l'image à 1280 px de large en JPEG, en mémoire, et l'envoie à Gemini pour qu'il commente. Root se cache pendant la prise. En option, il le fait de lui-même, avec un délai minimum réglable |
| **Phrases spontanées** | De temps en temps, Root lance une petite phrase générée selon l'heure et ses jauges. Désactivable, avec un délai minimum entre deux phrases (10 min par défaut) |
| **Tamagotchi** | Faim, énergie, humeur, affection. Les jauges baissent en temps réel, et sont rattrapées au lancement suivant (48 h au maximum). Sous 6 d'énergie il s'endort, au-dessus de 96 il se réveille |
| **Soins** | Le nourrir (baie, pain, gâteau, soupe : la nourriture tombe et il va la chercher), le caresser en passant la souris sur lui, jouer à la balle (il la rapporte et compte les points), le faire dormir |
| **Physique** | On l'attrape à la souris et on le lance : il tombe, rebondit, s'accroche aux bords de l'écran et grimpe |
| **Fenêtres** | Il marche sur le bord haut des fenêtres ouvertes, pousse celles qu'il croise et tombe quand on les réduit. Quand il grimpe de lui-même le bord droit de l'écran, il réduit la fenêtre du premier plan. Sous Windows via `scripts/win-probe.ps1`, sous Linux via X11 (EWMH) |
| **Réactions locales** | 345 répliques sans appel à l'API dans `assets/lines.json` : faim, fatigue, solitude, heure tardive, batterie faible, inactivité, retour de veille, session déverrouillée, atterrissage brutal |
| **Voix** | Voix française neuronale calculée en local par Piper (`fr_FR-tom-medium`), hauteur et débit réglables, avec un cache `.wav`. Sans Piper, la synthèse vocale du système prend le relais |
| **Barre système** | Parler, regarder l'écran, nourrir, caresser, dormir, afficher les jauges, recentrer Root, sortir un tableau, réglages. Un sous-menu « Debug » force les animations, les jauges et les événements |

<p align="center">
  <img src="docs/screens/menu.png" alt="Le menu circulaire autour de Root : parler, nourrir, caresser, jouer, regarder l'écran, dormir, réglages" width="32%">&nbsp;<img src="docs/screens/caresse.png" alt="Root caressé, des cœurs au-dessus de la tête" width="32%">&nbsp;<img src="docs/screens/dodo.png" alt="Root endormi" width="32%"><br>
  <sub>Le menu au clic, une caresse, la sieste</sub>
</p>

<p align="center">
  <img src="docs/screens/repas.png" alt="Un gâteau vient de tomber à côté de Root, qui annonce qu'il arrive" width="49%">&nbsp;<img src="docs/screens/balle.png" alt="Root à côté de la balle, prêt à jouer" width="49%"><br>
  <sub>Un gâteau tombe, il va le chercher. La balle, il la rapporte</sub>
</p>

<p align="center">
  <img src="docs/readme/stat-lines.svg" alt="345 répliques locales, sans appel à l'API" width="32%">&nbsp;<img src="docs/readme/stat-anims.svg" alt="25 animations dessinées à la main" width="32%">&nbsp;<img src="docs/readme/stat-offline.svg" alt="48 h de rattrapage maximum, app fermée" width="32%">
</p>

## Comment ça marche

<p align="center">
  <img src="docs/readme/flow.svg" alt="L'overlay dessine Root, le processus principal gère les jauges et la clé, et parle à Gemini, à Piper et aux fenêtres du système" width="100%">
</p>

1. **L'overlay** est une fenêtre Electron transparente, sans bord, toujours au premier plan, de la taille de l'écran. Un canvas y dessine Root à partir des planches PNG décrites par `assets/sprites/manifest.json`. La souris la traverse, sauf au-dessus de Root et de ses menus.
2. **Le processus principal** tient les jauges (`pet-state.json`), les réglages (`config.json`) et l'historique, recalcule les jauges chaque minute et sauvegarde toutes les deux minutes. Il écoute la veille, l'inactivité (5 min), le verrouillage et la batterie.
3. **Gemini** n'est appelé que par le processus principal. Si le modèle principal échoue, un deuxième essai part avec le raisonnement activé, puis le modèle de secours. Les modèles disparus chez Google sont remplacés automatiquement par le meilleur « flash » disponible.
4. **Piper** synthétise chaque réplique en `.wav`, mise en cache. Les répliques locales sont préparées en arrière-plan au démarrage.
5. **Les fenêtres** des autres applications sont lues en continu (position, taille, réduites ou non) pour que Root puisse marcher dessus et les pousser.

## Installer

La [dernière version](https://github.com/Codealuxz/RootDesktop/releases/latest) fournit un installeur NSIS et un exécutable portable pour Windows, et un AppImage pour Linux. Les binaires ne sont pas signés : Windows affiche un avertissement au premier lancement, « Informations complémentaires » puis « Exécuter quand même ».

<p align="center">
  <img src="docs/screens/bienvenue.png" alt="L'écran d'accueil de la fenêtre de réglages : Salut, moi c'est Root" width="100%"><br>
  <sub>Au premier lancement, la fenêtre de réglages présente Root puis demande une clé Gemini</sub>
</p>

La clé Gemini est gratuite sur [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Sans clé, Root tourne quand même : il marche, mange, joue et réclame des caresses. Il ne parle juste pas.

### Linux

- Une session **X11** est nécessaire pour qu'il voie et pousse les fenêtres. Sous **Wayland**, il vit sur le bureau mais ne voit aucune fenêtre, et la capture d'écran passe par le portail du bureau (`xdg-desktop-portal` et PipeWire).
- Sous un gestionnaire en mosaïque (i3, sway, bspwm, Hyprland…), il lit les fenêtres mais ne les déplace pas.
- `npm run doctor` diagnostique la session graphique (atomes EWMH, échelle des écrans).
- Piper n'est pas livré pour Linux : `vendor/piper-linux-x64/` est vide. Y déposer le binaire `piper` et la voix `fr_FR-tom-medium.onnx`, ou renseigner `piperExe` et `piperModel`, sinon la synthèse vocale du système est utilisée.

## Lancer depuis le code

Il faut **Node.js** et **npm**.

```bash
npm install
```

```bash
npm start
```

| Commande | Rôle |
|---|---|
| `npm start` | Lance l'app |
| `npm run dev` | Lance l'app avec `--dev` |
| `npm run voices` | Précalcule les répliques locales en `.wav` dans `voices/` (une centaine de mégaoctets, non versionné) |
| `npm run doctor` | Diagnostic de la session X11 sous Linux |
| `npm run format` / `format:check` | Prettier sur `src/`, `scripts/` et `assets/*.json` |
| `npm run dist` | Installeur NSIS et exécutable portable Windows dans `dist/` |
| `npm run dist:linux` | AppImage et `.deb` dans `dist/` |

Options de lancement : `--no-gpu` coupe l'accélération matérielle, `--quit` ferme l'instance déjà ouverte.

## Configuration

Tout se règle dans la fenêtre de réglages. Les valeurs sont écrites dans `config.json`, dans le dossier de données de l'app (`%APPDATA%/RootDesktop/` sous Windows, l'équivalent dans `~/.config/` sous Linux). Modèle sans valeur secrète dans [`config.example.json`](config.example.json).

<p align="center">
  <img src="docs/screens/comportement.png" alt="Réglages, onglet Comportement : phrases spontanées et regards sur l'écran" width="49%">&nbsp;<img src="docs/screens/etat.png" alt="Réglages, onglet État de Root : les quatre jauges et les compteurs" width="49%"><br>
  <sub>Les onglets Comportement et État de Root</sub>
</p>

| Champ | Défaut | Rôle |
|---|---|---|
| `geminiApiKey` | vide | Clé de l'API Gemini. Reste dans le processus principal : la fenêtre de Root n'en reçoit qu'un aperçu masqué |
| `model` | `gemini-2.5-flash` | Modèle principal |
| `fallbackModel` | `gemini-3.5-flash` | Modèle de secours si le principal échoue |
| `spontaneousChat` | `true` | Phrases spontanées |
| `spontaneousCooldownMinutes` | `10` | Délai minimum entre deux phrases spontanées (1 à 240) |
| `spontaneousVision` | `false` | Captures d'écran de sa propre initiative |
| `visionCooldownMinutes` | `10` | Délai minimum entre deux regards spontanés (1 à 240) |
| `scale` | `3` | Taille du sprite, en multiple de ses 20 px (2 à 14) |
| `showStatusPanel` | `true` | Poignée du tiroir des jauges |
| `voiceEnabled` | `true` | Voix |
| `voicePitch` | `1.12` | Hauteur de la voix (0,85 à 1,4) |
| `voiceRate` | `0.88` | Débit de la voix (0,6 à 1,3) |
| `piperExe` / `piperModel` | vide | Chemins vers un Piper et une voix installés ailleurs |
| `disableHardwareAcceleration` | `false` | À activer si l'overlay s'affiche noir ou reste invisible (redémarrage nécessaire) |
| `displayId` | `null` | Écran où vit Root, l'écran principal par défaut |
| `onboarded` | `false` | Passe à `true` après l'écran d'accueil |

Ses répliques locales sont dans `assets/lines.json` et ses instructions Gemini dans `assets/prompts.json`. Les deux fichiers sont relus au démarrage, sans code à toucher.

## Vie privée

- Aucune capture n'est prise sans action de ta part, sauf si le mode spontané est activé.
- Les captures ne touchent jamais le disque : réduites en mémoire, envoyées à Gemini, puis oubliées.
- L'API Gemini est le seul service contacté. Ni compte, ni serveur tiers, ni télémétrie.
- Sur la machine restent `config.json` (avec la clé), `pet-state.json`, `history.json` (la conversation, effaçable dans les réglages), `usage.json` (le compteur d'appels du jour) et le cache des voix.

## Structure

| Dossier | Rôle |
|---|---|
| `src/main/main.js` | Point d'entrée : fenêtres, icône de la barre système, minuteries des jauges |
| `src/main/ipc.js` | Canaux entre les fenêtres et le processus principal, délais anti-spam |
| `src/main/gemini.js` | Appels Gemini, essais successifs, historique, compteur d'appels |
| `src/main/pet-store.js` | Les quatre jauges, leur décroissance et le rattrapage hors ligne |
| `src/main/vision.js` | Capture d'écran, détection des captures noires |
| `src/main/voice-piper.js` | Synthèse Piper et cache des `.wav` |
| `src/main/system-watch.js` | Inactivité, veille, verrouillage, batterie |
| `src/main/platform/` | Couche système : fenêtres sous Windows et X11, curseur sous Linux, chemins de Piper |
| `src/renderer/pet/` | L'overlay : boucle, physique, sprites, bulle, menus, tableau |
| `src/renderer/settings/` | La fenêtre de réglages et l'écran d'accueil |
| `assets/sprites/` | Les planches PNG et leur manifest |
| `scripts/` | Sonde PowerShell des fenêtres, précalcul des voix, diagnostic X11 |
| `vendor/piper/` | Moteur Piper pour Windows et sa voix française |

## Crédits

<p align="center">
  <img src="docs/readme/sprites.svg" alt="Les 25 animations de Root, jouées depuis les planches de assets/sprites" width="100%">
</p>

Tout le pixel art de Root est dessiné à la main dans Pixilart.

Les binaires de `vendor/piper` ne sont pas de moi et gardent leurs licences, détaillées dans [`vendor/piper/NOTICE.md`](vendor/piper/NOTICE.md). espeak-ng est sous GPL v3.

## Licence

[MIT](LICENSE).

---

<p align="center">
  <sub>Conçu et développé par <a href="https://codealuxz.fr">Codealuxz</a>. Les visuels de ce README sont générés par <code>node docs/readme/build.mjs</code> (polices Geist sous licence OFL, dans <code>docs/readme/fonts/</code>). Les captures sont des rendus de l'interface (<code>src/renderer</code>) dans Chromium, avec des données de démonstration.</sub>
</p>
