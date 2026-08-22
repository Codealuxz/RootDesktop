# Composants tiers embarqués

Ce dossier contient le moteur de synthèse vocale qui donne sa voix à Root. Rien ici n'est
de moi, et rien n'est couvert par la licence MIT de RootDesktop. Chaque composant garde la
sienne, dont le texte complet est dans `licences/`.

| Composant | Fichiers | Licence | Source |
|---|---|---|---|
| Piper | `piper.exe`, `piper_phonemize.dll` | MIT | [rhasspy/piper](https://github.com/rhasspy/piper) |
| espeak-ng | `espeak-ng.dll`, `espeak-ng-data/` | **GPL v3** | [espeak-ng/espeak-ng](https://github.com/espeak-ng/espeak-ng) |
| ONNX Runtime | `onnxruntime.dll`, `onnxruntime_providers_shared.dll` | MIT | [microsoft/onnxruntime](https://github.com/microsoft/onnxruntime) |
| Voix fr_FR-tom | `fr_FR-tom-medium.onnx` et son `.json` | MIT | [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices) |

## À propos de la GPL v3

espeak-ng est sous GPL v3. Il est redistribué ici sous forme binaire, sans modification du
code ni des binaires, aux côtés de RootDesktop qui reste sous licence MIT. Son code source
complet est disponible au dépôt indiqué ci-dessus.

Seul le contenu de `espeak-ng-data/` a été réduit : Root ne parle que français, donc les
dictionnaires des autres langues ont été retirés. Il ne reste que `fr_dict` (la langue de la
voix) et `en_dict` (requis par espeak-ng comme langue de repli, son absence fait planter la
synthèse). Pour retrouver toutes les langues, reprendre `espeak-ng-data/` complet depuis la
distribution officielle liée ci-dessus.

Si cette cohabitation te pose problème pour ton usage, supprime ce dossier : l'application
fonctionne sans, elle utilise alors la synthèse vocale de Windows.
