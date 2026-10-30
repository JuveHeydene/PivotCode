# Phase 10 — Propriétés communes : taille et fond pour tous les éléments

| | |
|---|---|
| **Période** | 30 octobre 2026 |
| **Origine** | Retour de l'auteur : « on doit être capable de redimensionner **n'importe quel** élément avec la souris, et même avec les chiffres du panneau ; il y a des choses communes à tout le monde : la couleur de fond, on doit pouvoir mettre une couleur sur chaque élément. » |
| **Révise** | Phase 7 (D100, D103 : redimensionnement réservé à la zone libre) ; phase 2 (D36 : couleurs limitées à la palette) |
| **Première décision** | D121 |

## 1. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | **Largeur, hauteur, couleur de fond** pour tous les composants visibles | ✅ | Propriétés communes (D121) ; test « tout composant visible les a » |
| O2 | Redimensionner **n'importe quel** élément à la souris, en flux comme en zone libre | ✅ | Recette **P10-1** : un bouton dans une ligne, +60 × +20 px **à l'écran** |
| O3 | … et par les **chiffres** du panneau | ✅ | P10-1 : largeur saisie 200, l'élément mesure 200 px ; section « Taille et fond » |
| O4 | Une couleur **libre** (pas seulement la palette) | ✅ | Type `couleur` (D122) ; recette **P10-2** : fond `#ffcc00` sur un texte |
| O5 | Les anciens documents restent utilisables | ✅ | **Première migration** du métamodèle, v1 → v2 (D124) ; 7 tests |
| O6 | Même rendu dans le code exporté | ✅ | Recette d'export 41/41, parité intacte |

**Chiffres** : **471 tests** (461 avant) ; recette Chrome **37/37** ; recette d'export **41/41** ; 6 décisions (D121 à D126).

## 2. À retenir en 4 phrases
1. Certaines propriétés appartiennent à **tous** les composants : elles sont écrites **une fois** (`communes()`), ajoutées à chaque définition, et rendues par **une seule** fonction (`styleCommun`), après la règle propre du composant.
2. Une couleur est désormais un **nom de la palette** (qui suit le thème) **ou** une couleur libre `#rrggbb` : un type de propriété à part (`couleur`), validé et exprimé en JSON Schema (`anyOf`).
3. La taille du cadre de la phase 7 (`largeurCadre`) devient la taille commune (`largeur`) : la **forme** des documents change, donc la version du métamodèle passe à **2**, avec une **migration** automatique.
4. La migration est appliquée à **chaque entrée** (stockage, JSON collé, import imbriqué) **avant** la validation. Le schéma, lui, n'accepte que la version 2 : strict dans ce qu'on produit, tolérant dans ce qu'on accepte.

## 3. Documents
- [01-conception-et-decisions.md](01-conception-et-decisions.md) : propriétés communes, type couleur, migration ; D121 à D126.
- [02-journal-tests-et-code.md](02-journal-tests-et-code.md) : chronologie, problèmes, tests, fichiers.
- Capture : [captures/34-p10-taille-et-fond.png](captures/34-p10-taille-et-fond.png) (cadre sur un texte en flux, section « Taille et fond », couleur personnalisée).

## 4. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 10 | Révisé en | Lien |
|---|---|---|
| **D124** : version 2 du métamodèle | Phase 18 (**D165**) : **version 3** (liaisons `{ … }`), migration v2 → v3 enchaînée après v1 → v2 | [phase 18](../18-phase-18-logique-variables-actions/00-objectifs-et-bilan.md) |
| **D125** : un cadre pour tout élément, toujours avec trois poignées | Phase 14 (**D146, D147**) : huit poignées, sur tous les côtés | [phase 14](../14-phase-14-poignees-sur-tous-les-cotes/00-objectifs-et-bilan.md) |
