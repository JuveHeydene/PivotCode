# Phase 12 — Ergonomie de l'éditeur : panneaux à étirer, listes et tableaux

| | |
|---|---|
| **Période** | 30 octobre 2026 |
| **Origine** | Retour de l'auteur : « on doit avoir la possibilité d'étirer le panneau des propriétés, ainsi que la palette : elle est statique ; on aimerait bien voir les schémas, mais on ne peut pas étirer leur conteneur ; les choix ne sont pas bien faits pour entrer les options, c'est complexe ; est-on capable d'entrer autant de lignes qu'on le souhaite dans une table, ou de colonnes ? » |
| **Révise** | Phase 5 (D90 : les données saisies **à la main** dans une zone de texte) ; phase 8 (D109 : placement libre dans une page, cas « pleine largeur ») |
| **Première décision** | D130 |
| **Plan suivi** | [01-conception-et-decisions.md §1](01-conception-et-decisions.md) |

## 1. Les réponses aux questions de l'auteur

**« Peut-on étirer les panneaux ? »** Oui. Trois **séparateurs** se tirent à la souris : entre la palette et le canevas, entre le canevas et les propriétés, et entre les propriétés et le modèle pivot (JSON), qu'on peut donc agrandir vers le haut pour le lire. Ils se règlent aussi au clavier (flèches, 16 px par appui). La disposition est **retenue** d'une visite à l'autre.

**« Les options, c'est complexe. »** Avant, il fallait taper les options dans une zone de texte, une par ligne. Maintenant, chaque option est **une ligne du panneau**, avec ses boutons ↑ ↓ ✕ et « + Ajouter une option ». L'option choisie au départ se prend dans une **liste** de ces options, au lieu d'être retapée.

**« Autant de lignes et de colonnes qu'on veut dans un tableau ? »** **Oui, sans limite.** Le tableau s'édite comme une **grille** : une case par cellule, une case par en-tête, « + Ajouter une ligne », « + Ajouter une colonne », et ✕ pour supprimer une ligne ou une colonne. Un test fait l'aller-retour avec 50 lignes et 12 colonnes. Si la grille est plus large que le panneau, elle **défile dans son cadre** ; on peut aussi élargir le panneau.

## 2. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | Étirer la **palette**, le **panneau des propriétés** et le **JSON** à la souris | ✅ | Recette **P12-1** : +80 px, +120 px, +100 px mesurés à l'écran |
| O2 | … au **clavier** aussi, et **retenu** au rechargement | ✅ | Test d'interface : flèches de 16 px ; la disposition est écrite dans le stockage du navigateur (`plateforme.disposition`), relue au démarrage par `lireDisposition` |
| O3 | Saisir les **options** une par une (ajouter, modifier, déplacer, supprimer) | ✅ | Test d'interface ; recette P12-2 (« Côte d'Ivoire » ajoutée) |
| O4 | Choisir l'option de départ **dans la liste** | ✅ | Test d'interface |
| O5 | Éditer un **tableau** comme une grille, sans limite de lignes ni de colonnes | ✅ | Tests des conversions (50 × 12) ; test d'interface ; recette P12-2 (4 colonnes, 3 lignes, canevas à jour) |
| O6 | **Un seul Ctrl+Z** pour une action sur la grille (ajouter une colonne change deux propriétés) | ✅ | Une seule commande `modifier-proprietes` (D134) ; test d'interface |
| O7 | Le modèle, les schémas et les générateurs **ne changent pas** de forme | ✅ | Pas de migration ; recette d'export 41/41 |
| O8 | Aucune régression | ✅ | 483 tests ; recette Chrome 39/39 ; recette d'export 41/41 |

**Chiffres** : **483 tests** (473 avant) ; recette Chrome **39/39** (37 avant) ; recette d'export **41/41** ; 7 décisions (D130 à D136) ; 8 problèmes (P12-01 à P12-08).

**Corrigé en passant** : un élément « pleine largeur » placé dans une page **débordait** à droite d'autant de pixels que sa position x (P12-08, D135). Le défaut existait depuis la phase 8, dans le canevas **et** dans le code exporté, ce qui explique que la parité ne l'ait pas vu.

## 3. À retenir en 4 phrases
1. **Ce qu'on stocke** et **ce qu'on montre** sont deux choses différentes : les options restent un texte (une par ligne) dans le modèle, mais le panneau les montre comme une liste. Améliorer l'interface n'a donc demandé **aucune migration**.
2. C'est le **métamodèle** qui dit comment présenter une propriété (`presentation: 'liste' | 'option' | 'tableau'`, `source`) : le panneau reste **piloté par les métadonnées** et ne connaît le nom d'aucun composant.
3. Une action de l'utilisateur = **une** commande, même quand elle change deux propriétés (en-têtes et lignes) : c'est ce qui donne **un seul** Ctrl+Z.
4. La disposition des panneaux est une **préférence de l'éditeur**, pas une donnée de l'application conçue : elle est rangée à part, et n'entre ni dans le modèle ni dans l'historique.

## 4. Documents
- [01-conception-et-decisions.md](01-conception-et-decisions.md) : le plan, l'idée directrice (stocker / montrer), les séparateurs, les éditeurs de données ; D130 à D136.
- [02-journal-tests-et-code.md](02-journal-tests-et-code.md) : chronologie, 8 problèmes, tests, fichiers.
- Capture : [captures/35-p12-editeur-tableau.png](captures/35-p12-editeur-tableau.png) (la grille du tableau dans le panneau : une ligne et une colonne ajoutées, une cellule saisie, le canevas à jour).

## 5. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 12 | Révisé en | Lien |
|---|---|---|
| *(aucune révision pour l'instant)* | | |
