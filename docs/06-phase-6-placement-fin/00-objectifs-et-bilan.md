# Phase 6 — Le placement fin dans la zone libre : objectifs et bilan

| | |
|---|---|
| **Période** | 29 octobre 2026 (close le 29/10/2026) |
| **Origine** | Retour de l'auteur après la phase 5 : « on n'a pas la possibilité de déplacer les éléments d'une très infime position, ou alors de les arrêter et de les glisser un peu sur le côté ». |
| **Correspond à** | Correction de la phase 5 ([D85](../05-phase-5-composants-et-zone-libre/05-decisions.md)). La phase « composant par plugin » devient la phase 7 |
| **Objectifs du projet servis** | OG1 (construire une interface précise), OQ3 |
| **Première décision de la phase** | D96 |

---

## 1. Le problème, mesuré avant de corriger

Une sonde dans Chrome, avec une vraie souris, sur un bouton posé en (16, 16) :

| Glissement | Position obtenue | Ce que l'utilisateur attend |
|---|---|---|
| 3 px à droite, 2 px en bas | **(16, 16)** : rien ne bouge | (19, 18) |
| 5 px à droite | **(24, 16)** : saut de 8 px | (21, 16) |
| 12 px à droite, 7 px en bas | **(40, 24)** : saut de 16 et 8 px | (36, 23) |

**Cause** : le magnétisme de 8 px, que j'avais rendu **obligatoire** en phase 5 (D85). Toute position était arrondie au multiple de 8 le plus proche : un petit déplacement retombait sur la même case de la grille, ou sautait d'une case entière. Les flèches du clavier allaient aussi de 8 px par défaut.

## 2. Objectifs

| N° | Objectif | Critère de réussite |
|---|---|---|
| O1 | Un glissement de quelques pixels déplace **exactement** de ces pixels | Recette Chrome : 3 px et 2 px, dans le modèle **et** à l'écran |
| O2 | Garder la grille de 8 px **en option**, pour aligner proprement | Bouton « ⌗ Grille 8 px » ; points visibles quand elle est active |
| O3 | Passer de l'un à l'autre **sans quitter le geste** | Touche Alt pendant le glissement |
| O4 | Le clavier pour l'ajustement le plus fin | Flèche : 1 px ; Maj + flèche : 8 px |
| O5 | Aucune régression | Toutes les recettes |

## 3. Bilan

| N° | Atteint ? | Preuve |
|---|---|---|
| O1 | ✅ | Recette **P6-1** (vraie souris) : +3 px, +2 px, exactement, à l'écran ; test d'interface « un tout petit glissement » |
| O2 | ✅ | Recette **P6-2** : avec la grille, positions multiples de 8 ; capture `26-p6-grille-active.png` |
| O3 | ✅ | P6-2 : avec Alt, au pixel malgré la grille ; test d'interface |
| O4 | ✅ | Recette P5-5 mise à jour (→ → Maj+↑ : +2 px, −8 px) ; test d'interface |
| O5 | ✅ | **387 tests** ; recette Chrome **28/28** ; recette d'export **23/23** |

**Hors objectifs, mais fait** : dans l'arbre, une Image affichait son adresse (`data:image/svg+xml,…`) comme résumé. Le résumé saute désormais les adresses et montre la **description** (D99).

**Limite qui reste** : le navigateur ne démarre un glissement qu'après **quelques pixels** de mouvement (seuil du système). Pour bouger de 1 ou 2 px, on s'éloigne puis on revient, ou on utilise les **flèches**, qui restent le moyen le plus précis.

### À retenir en 3 phrases
1. Un magnétisme **imposé** empêche la précision : il doit être une **aide** qu'on active, pas une contrainte.
2. La grille est un **réglage de l'éditeur**, pas une donnée du modèle : elle ne change que la façon de poser, pas ce qui est enregistré.
3. Le défaut a été **mesuré avant d'être corrigé** (une sonde dans Chrome), puis vérifié à la souris après.

## 4. Documents

| N° | Document | Contenu |
|---|---|---|
| 01 | [01-conception-et-decisions.md](01-conception-et-decisions.md) | Ce qui change, et D96 à D99 |
| 02 | [02-journal-tests-et-code.md](02-journal-tests-et-code.md) | Chronologie, un problème trouvé par les tests, tests, recette, fichiers modifiés |

Phase courte : le guide, la conception et les décisions sont réunis dans le 01 ; le journal, les tests et la visite du code dans le 02.

## 5. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 6 | Révisé en | Lien |
|---|---|---|
| *(aucune révision pour l'instant)* | | |
