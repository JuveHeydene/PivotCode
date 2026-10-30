# Phase 14 — Des poignées sur tous les côtés

| | |
|---|---|
| **Période** | 30 octobre 2026 |
| **Origine** | Retour de l'auteur : « c'est bien, mais les cadres de redimensionnement sont juste du côté droit ; mets-les aussi du côté gauche. » |
| **Révise** | Phase 7 (D103 : « pas de poignées gauche / haut, pour l'instant ») ; phase 10 (D125 : cadre pour tout élément, toujours trois poignées) |
| **Première décision** | D146 |
| **Note** | Phase courte, comme la phase 6. Les plugins passent en phase 15, la logique en phase 16 ([plan](../00-analyse-et-conception/00-objectifs-du-projet.md)). |

## 1. Ce qui change

Le cadre de l'élément sélectionné a maintenant **huit poignées** au lieu de trois : une au milieu de chaque bord (haut, bas, gauche, droite) et une à chaque coin.

```
  nw ──── n ──── ne
  │               │
  w    élément    e
  │               │
  sw ──── s ──── se
```

- **Bords droit et bas** (e, s, se) : comme avant, tirer vers l'extérieur agrandit.
- **Bords gauche et haut** (w, n, nw, ne, sw) : tirer vers la gauche, ou vers le haut, agrandit aussi. C'est le **bord opposé qui reste en place**.
  - Pour un élément **placé librement** (dans une page ou une zone libre), sa position x / y change donc en même temps que sa taille. Les deux partent dans **une seule** commande, donc un seul Ctrl+Z.
  - Le bord gauche ou haut s'arrête au bord du parent (x et y ne deviennent jamais négatifs).
  - Pour un élément **en flux** (dans un Conteneur, une Ligne…), c'est la mise en page qui le place. Le bord gauche change la largeur, et l'élément reste à sa place dans le flux.

## 2. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | Huit poignées sur tout élément redimensionnable | ✅ | Test d'interface (`nw, n, ne, e, se, s, sw, w`) ; capture |
| O2 | Bord gauche ou haut : le bord opposé ne bouge pas **à l'écran** | ✅ | Recette **P14-1** (vraie souris) : bord gauche −40 px, puis coin haut gauche ; bords droit et bas mesurés immobiles |
| O3 | Taille et position en **une** commande | ✅ | P14-1 et test d'interface : un seul Ctrl+Z rend la taille **et** la position |
| O4 | Jamais hors du parent, jamais sous la taille minimale ; la grille de 8 px s'applique | ✅ | Tests de la règle pure |
| O5 | En flux : la largeur change, aucune position n'est écrite | ✅ | Test d'interface |
| O6 | Aucune régression | ✅ | 509 tests ; recette Chrome 42/42 (P7-1 et P7-2 inchangés) |

**Chiffres** : **509 tests** (503 avant) ; recette Chrome **42/42** ; 2 décisions (D146, D147). Le rendu et les générateurs ne changent pas : la recette d'export reste celle de la phase 13 (55/55).

## 3. Décisions

### D146 — Huit poignées, nommées par les points cardinaux (révise D103, complète D125)
- **Décision** : `Sens = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'`. Une poignée change la largeur si son nom contient `e` ou `w`, la hauteur s'il contient `n` ou `s` (`changeLargeur`, `changeHauteur`).
- **Arguments** : c'est le vocabulaire habituel (les curseurs CSS s'appellent `nwse-resize`, `ew-resize`…) ; une seule règle sert pour les huit poignées, sans cas particuliers.

### D147 — Bord gauche ou haut : le bord opposé reste en place
- **Décision** : la règle pure `redimensionner(sens, départ, déplacement, pas, position?)` renvoie la nouvelle taille **et** le `decalage` du coin haut gauche. Le cadre l'applique à x / y quand l'élément est placé librement : son parent lui **attache** x et y, ce qui est lu dans le catalogue, comme pour le glisser-déposer. La commande `modifier-proprietes` (D101) enregistre alors `largeur`, `hauteur`, `x` et `y` ensemble.
- **Alternative** : agrandir vers la droite même en tirant à gauche. C'est déroutant : la poignée ne suivrait pas la souris.
- **Limites** :
  - `position` borne le bord gauche ou haut à 0 ;
  - en flux, aucune position n'est écrite. C'est la mise en page (flex) qui place l'élément, et seule la largeur peut changer.

## 4. Tests et fichiers
- `regles-redimensionnement.test.ts` (+4) : bords gauche et haut, coins `ne` et `sw`, taille minimale et grille, borne à 0.
- `Editeur.test.tsx` (+2, 2 mis à jour) : huit poignées ; bord gauche et coin haut gauche d'un élément placé (taille, position, un seul « Annuler », borne à 0) ; bord gauche en flux.
- Recette Chrome **P14-1** ; capture [captures/40-p14-poignees.png](captures/40-p14-poignees.png).
- Fichiers :
  - `apps/editeur/src/glisser-deposer/regles-redimensionnement.ts` (`Sens`, `SENS`, `redimensionner`) ;
  - `src/composants/CadreRedimensionnement.tsx` (huit poignées, prop `position`, aperçu de left / top pendant le geste) ;
  - `src/composants/Canevas.tsx` (position d'un élément placé librement) ;
  - `src/editeur.css` (placement et curseurs des poignées) ;
  - `recette/recette.mjs`.

## 5. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 14 | Révisé en | Lien |
|---|---|---|
| **D147** : le bord opposé reste en place (sans rotation) | Phase 17 (**D161**) : pour un élément tourné, le déplacement est lu dans ses axes et la position compense la rotation | [phase 17](../17-phase-17-rotation/00-objectifs-et-bilan.md) |
