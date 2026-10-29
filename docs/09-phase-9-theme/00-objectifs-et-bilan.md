# Phase 9 — Le thème de l'application : objectifs et bilan

| | |
|---|---|
| **Période** | Nuit du 29 au 30 octobre 2026 (close le 30/10/2026) |
| **Origine** | « Vas-y pour les multipages, la navigation, **et ce que tu as prévu** » : ma proposition associait aux pages des **couleurs et thèmes modifiables**. |
| **Correspond à** | Lot **P2** (éditeur) et métamodèle (P1). Les plugins deviennent la phase 10, la logique la phase 11 |
| **Objectifs du projet servis** | OG1, OG2 |
| **Première décision de la phase** | D117 |

---

## 1. Objectifs

| N° | Objectif | Critère de réussite |
|---|---|---|
| O1 | Chaque application a un **thème** : la valeur de ses 8 couleurs | Propriétés de l'Application, validées (forme `#rrggbb`) |
| O2 | Les composants **gardent des noms** de couleur (« primaire ») : changer le thème recolore tout | Un seul changement recolore boutons, bandeaux, fonds |
| O3 | Une seule source pour les couleurs **par défaut** | Test : la palette du rendu = celle du catalogue |
| O4 | Le thème choisi dans l'éditeur est **le même** dans le code exporté | Parité du site (thème prune) en React et en Vue |
| O5 | Dans l'éditeur : un accès direct, un vrai sélecteur de couleur | Bouton « 🎨 Thème » ; `<input type="color">` |

## 2. Bilan

| N° | Atteint ? | Preuve |
|---|---|---|
| O1 | ✅ | `couleurPrimaire` … `couleurBlanc` sur l'Application (D117) ; 2 tests du noyau |
| O2 | ✅ | Recette **P9-1** : la couleur primaire change, **le bouton et le bandeau** changent ; Ctrl+Z rend l'ancien thème |
| O3 | ✅ | `PALETTE_PAR_DEFAUT` dans le catalogue ; `PALETTE` du rendu en est l'alias (D118) |
| O4 | ✅ | Le site a maintenant un thème (prune, rose pâle) : **parité 9, 13 et 11 éléments** après navigation, React et Vue |
| O5 | ✅ | Bouton « 🎨 Thème » (D120) ; 2 tests d'interface |

**Chiffres** : **461 tests** (452 avant) ; recette Chrome **35/35** ; recette d'export **41/41** ; 4 décisions (D117 à D120) ; 3 problèmes (P9-01 à P9-03).

**Limite** : la couleur de texte par défaut de la **page** (`body`) d'une application exportée reste celle de la palette par défaut : elle est écrite dans la feuille de style commune (`CSS_DE_BASE`). Les éléments, eux, suivent tous le thème.

**À retenir en 2 phrases** : le modèle ne contient toujours que des **noms** de couleur (D36), et le thème donne leur **valeur**, application par application. Le thème passe par le même **contexte de rendu** que la navigation (phase 8), donc le canevas, React et Vue le reçoivent de la même façon.

## 3. Documents

| N° | Document | Contenu |
|---|---|---|
| 01 | [01-conception-et-decisions.md](01-conception-et-decisions.md) | Le thème dans le modèle et dans le rendu ; D117 à D120 |
| 02 | [02-journal-tests-et-code.md](02-journal-tests-et-code.md) | Chronologie, problèmes, tests, fichiers |

Capture : [captures/33-p9-theme.png](captures/33-p9-theme.png) : le site recoloré en vert sarcelle, et les 8 couleurs du thème dans le panneau.

## 4. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 9 | Révisé en | Lien |
|---|---|---|
| *(aucune révision pour l'instant)* | | |
