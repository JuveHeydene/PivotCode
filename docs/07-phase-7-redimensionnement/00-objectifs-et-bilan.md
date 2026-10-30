# Phase 7 — Redimensionner un élément en le tirant : objectifs et bilan

| | |
|---|---|
| **Période** | Nuit du 29 au 30 octobre 2026 (close le 30/10/2026) |
| **Origine** | Demande de l'auteur : « redimensionner un élément est important, l'agrandir en tirant par exemple ». |
| **Correspond à** | Complément de la zone libre (phases 5 et 6). La phase « plusieurs pages et navigation » suit (phase 8) |
| **Objectifs du projet servis** | OG1 (construire une interface précise), OQ3 |
| **Première décision de la phase** | D100 |

---

## 1. Objectifs

| N° | Objectif | Critère de réussite |
|---|---|---|
| O1 | **Tirer** un élément sélectionné d'une zone libre pour changer sa taille | Poignées visibles ; recette Chrome à la vraie souris |
| O2 | Largeur seule, hauteur seule, ou les deux | Trois poignées : bord droit, bord bas, coin |
| O3 | **Un geste = une étape d'annulation** | Un seul Ctrl+Z remet largeur **et** hauteur |
| O4 | Même précision que le placement : au pixel, grille en option, Alt | Tests de la règle pure |
| O5 | Une alternative sans souris | Champs « Largeur » et « Hauteur » dans le panneau ; 0 = taille automatique |
| O6 | Le code exporté a la même taille | Règle de placement commune ; parité inchangée |

## 2. Bilan

| N° | Atteint ? | Preuve |
|---|---|---|
| O1 | ✅ | Recette **P7-1** : coin tiré de (+80, +30), l'élément grandit de **80 × 30 px à l'écran** |
| O2 | ✅ | Recette **P7-2** : bord droit tiré de (+57, +40), seule la largeur change ; tests d'interface |
| O3 | ✅ | Nouvelle commande `modifier-proprietes` (D101) ; P7-1 vérifie l'annulation en un Ctrl+Z |
| O4 | ✅ | `tailleRedimensionnee` : au pixel, grille, taille minimale 8 px (3 tests) |
| O5 | ✅ | Propriétés attachées `largeurCadre`, `hauteurCadre` (D100), affichées dans le panneau |
| O6 | ✅ | `rendu-web` ajoute `width` / `height` au style de placement ; recette d'export 23/23 |

**Chiffres** : **400 tests** (387 avant) ; recette Chrome **30/30** ; recette d'export **23/23** ; 4 décisions (D100 à D103) ; 2 problèmes (P7-01, P7-02).

**Reporté** : poignées à **gauche** et en **haut**, qui changent aussi la position (D103) ; redimensionner hors d'une zone libre (D103) ; conserver les proportions avec Maj.

### À retenir en 3 phrases
1. La taille dans une zone libre est, comme la position, une **propriété attachée** : elle n'a de sens que là, et elle disparaît si l'élément en sort.
2. Pendant le geste, **seul l'affichage** change ; au lâcher, **une** commande enregistre le résultat : l'historique ne contient pas 60 étapes intermédiaires.
3. Le cadre est un **calque** au-dessus du canevas, pas un enfant de l'élément : une image ou un champ ne peuvent pas contenir d'autres éléments.

## 3. Documents

| N° | Document | Contenu |
|---|---|---|
| 01 | [01-conception-et-decisions.md](01-conception-et-decisions.md) | Le geste, la commande, la règle pure ; D100 à D103 |
| 02 | [02-journal-tests-et-code.md](02-journal-tests-et-code.md) | Chronologie, problèmes, tests, recette, fichiers |

Capture : [captures/27-p7-redimensionnement.png](captures/27-p7-redimensionnement.png) : le cadre, ses trois poignées, et la nouvelle taille dans le panneau.

## 4. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 7 | Révisé en | Lien |
|---|---|---|
| **D100, D103** : taille attachée (`largeurCadre`), seulement en zone libre | Phase 10 (**D121, D124, D125**) : la taille est **commune** à tous les éléments (`largeur`, `hauteur`), redimensionnables partout ; migration v1 → v2 | [phase 10 › 01](../10-phase-10-proprietes-communes/01-conception-et-decisions.md) |
| **D103** : trois poignées (droite, bas, coin bas droit) ; pas de poignées gauche / haut | Phase 14 (**D146, D147**) : **huit** poignées ; tirer le bord gauche ou haut déplace aussi x / y, le bord opposé reste en place | [phase 14](../14-phase-14-poignees-sur-tous-les-cotes/00-objectifs-et-bilan.md) |
