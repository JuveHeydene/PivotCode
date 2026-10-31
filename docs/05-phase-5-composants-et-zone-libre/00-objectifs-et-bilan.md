# Phase 5 — 23 composants et la zone libre : objectifs et bilan

| | |
|---|---|
| **Période** | 29 octobre 2026 (close le 29/10/2026, travail réalisé pendant la nuit, sans interruption) |
| **Origine** | Demande de l'auteur : « notre interface est très pauvre ». Il propose une liste de 28 composants (« tu peux retirer ce qui ne convient pas et ajouter ce qui n'y figure pas »). Il signale aussi un problème : « je veux qu'on puisse déplacer les éléments et qu'ils restent où on s'arrête, comme un glisser sur un éditeur ». |
| **Correspond à** | Lots **P1** (métamodèle : propriétés attachées) et **P2** (éditeur : palette, placement) de la [proposition de conception](../00-analyse-et-conception/02-proposition-de-conception-et-phases.md). La phase « composant par plugin », prévue en 5, devient la phase 6 |
| **Objectifs du projet servis** | **OG1** (construire une vraie interface), **OG2** (parité React / Vue sur tous les composants), OQ2, OQ3, OQ4 |
| **Plan suivi** | [01-guide-de-la-phase.md](01-guide-de-la-phase.md) |
| **Première décision de la phase** | D79 |

---

## 1. Objectifs de la phase (fixés au début)

### Objectif principal
> **Donner à la plateforme une vraie palette de composants, rangée par rubriques, et permettre de poser un élément exactement là où on le lâche.**

### Objectifs détaillés

| N° | Objectif | Critère de réussite |
|---|---|---|
| O1 | Trier la liste proposée : garder, regrouper, reporter, **en argumentant** | Chaque composant écarté ou transformé a sa raison (D79, D80) |
| O2 | Ajouter les composants retenus au **catalogue**, avec des valeurs par défaut valides | Les anciens documents restent valides ; chaque composant s'ajoute d'un clic |
| O3 | Une **règle de rendu** par composant, commune au canevas, à React et à Vue | Tous les composants ont une règle ; aucun n'est « inconnu » |
| O4 | **Palette par rubriques** (Conteneurs, Typographie, Formulaires, Actions, Données, Structure) | Lue dans le catalogue, aucun nom en dur |
| O5 | **Placement libre** : un élément glissé reste là où on le lâche | Recette Chrome avec une vraie souris, position vérifiée au pixel |
| O6 | Une **alternative sans souris** au placement libre | Saisie de x / y dans le panneau ; flèches du clavier |
| O7 | Le **métamodèle** exprime la position sans casser ses principes (validation complète, commandes, annuler) | Tests du noyau ; Ctrl+Z annule un placement |
| O8 | **Parité** canevas = React = Vue sur **tous** les composants | Recette d'export sur un document qui utilise les 23 composants |
| O9 | **JSON Schema** (à plat et imbriqué) à jour, cohérent avec le noyau | 0 contradiction sur 1 000 documents corrompus, dans chaque format |
| O10 | Aucune régression | Toutes les recettes précédentes passent |

---

## 2. Bilan

| N° | Atteint ? | Preuve |
|---|---|---|
| O1 | ✅ | 23 composants retenus sur 28 proposés : 3 reportés (Modale, Notification, Onglets), 2 transformés (Étiquette, Bouton radio), 2 devenus des **variantes** (Ligne, Colonne) ; **1 ajouté** (Zone libre). Voir [03](03-catalogue-des-composants.md) et D79 |
| O2 | ✅ | `composants-base.ts` : 23 définitions ; les documents des phases 1 à 4 restent valides (tests inchangés) |
| O3 | ✅ | `rendu-web` : 23 règles ; test « chaque composant du catalogue a une règle » (23 cas) |
| O4 | ✅ | 6 rubriques, 25 entrées (dont « Ligne » et « Colonne ») ; test d'interface |
| O5 | ✅ | Recette P5-3 : bouton tenu à 6 px de son coin, lâché en (326, 214), il est posé en **(320, 208)**, et sa position à l'écran est vérifiée. P5-4 : depuis la palette |
| O6 | ✅ | Panneau « Position dans : Zone libre » ; flèches 8 px, Maj 1 px (recette P5-5) |
| O7 | ✅ | **Propriétés attachées** (D82), nouvelle règle R5 bis, commandes étendues (D84) ; 25 tests du noyau de plus ; Ctrl+Z testé |
| O8 | ✅ | Recette d'export : **87 éléments × 40 critères**, React et Vue, y compris l'**état** des champs (valeur, case cochée) ; 0 écart après correction (P5-06) |
| O9 | ✅ | À plat : 847 / 85 / 68 / **0 contradiction** ; imbriqué : 821 / 94 / 85 / **0** ; schéma imbriqué **exact** pour x / y (D92) |
| O10 | ✅ | Recette Chrome **26/26** (dont 21 anciennes) ; recette d'export **23/23** (démo et vitrine) |

**Chiffres** : **383 tests** (279 avant), en 7 s environ ; recette Chrome 26/26 ; recette d'export 23/23 ; 17 décisions (D79 à D95) ; 12 problèmes consignés (P5-01 à P5-12, dont 5 erreurs de ma part, corrigées).

**Hors objectifs, mais fait** :
- un **document vitrine** qui utilise les 23 composants (bouton « Charger la vitrine ») ;
- la recette de parité compare aussi l'**état des champs** et 9 propriétés CSS de plus ;
- la validation par JSON Schema a un coût **linéaire** au lieu d'exponentiel (aiguillage, D93) : le test de cohérence imbriqué passe de 56 s à moins d'une seconde.

**Reporté** :
- Modale, Notification et Onglets, qui demandent des événements et un état : phase « logique » ;
- le **redimensionnement** à la souris dans la zone libre ;
- l'**alignement magnétique** sur les autres éléments (seule la grille de 8 px existe) ;
- une zone libre **adaptée aux petits écrans** (voir [04 §5](04-proprietes-attachees-et-zone-libre.md)).

### Ce qu'il faut retenir de la phase en 5 phrases

1. **Ajouter un composant n'a demandé aucun changement de l'éditeur** : une définition dans le catalogue et une règle de rendu suffisent. La palette, le panneau, la validation, les deux schémas et les deux générateurs suivent.
2. **Une position n'appartient pas à l'élément, mais à la relation avec son parent.** C'est une **propriété attachée** : définie par la Zone libre, stockée dans l'enfant, valable seulement là.
3. Cette règle **dépend du parent**. Le format à plat ne peut donc pas la vérifier localement (le noyau la vérifie, R5 bis), alors que le format **imbriqué** l'exprime **exactement** : la confirmation de la phase 4.
4. La représentation web commune s'est enrichie (attributs, sous-éléments, enveloppes), et la traduction des attributs pour React est **écrite une seule fois**, partagée par le générateur et le canevas. La parité est restée **totale**.
5. Les tests ont trouvé de **vrais défauts** : le CSS de l'éditeur débordait dans le canevas (P5-05, P5-06), et la validation par JSON Schema avait un coût exponentiel (P5-07).

---

## 3. Les documents de la phase, dans l'ordre de lecture

| N° | Document | Contenu | Temps |
|---|---|---|---|
| 01 | [01-guide-de-la-phase.md](01-guide-de-la-phase.md) | Le plan, en 9 étapes | 5 min |
| 02 | [02-conception-architecture.md](02-conception-architecture.md) | Ce qui change dans chaque paquet ; la représentation intermédiaire enrichie ; la traduction React partagée (6 diagrammes) | 20 min |
| 03 | [03-catalogue-des-composants.md](03-catalogue-des-composants.md) | **Les 23 composants** : propriétés, rendu HTML ; ce qui a été retiré, transformé, ajouté, et pourquoi | 25 min |
| 04 | [04-proprietes-attachees-et-zone-libre.md](04-proprietes-attachees-et-zone-libre.md) | **La théorie** : propriétés attachées, contrainte qui dépend du contexte, à plat ou imbriqué, positionnement absolu et ses limites | 25 min |
| 05 | [05-decisions.md](05-decisions.md) | D79 à D95, argumentées | 30 min |
| 06 | [06-structures-patrons-et-complexite.md](06-structures-patrons-et-complexite.md) | Structures de données, complexité, patrons de conception | 10 min |
| 07 | [07-journal-de-bord.md](07-journal-de-bord.md) | Chronologie et **12 problèmes** | 20 min |
| 08 | [08-tests-et-recette.md](08-tests-et-recette.md) | 383 tests, répartitions mesurées, 5 scénarios Chrome, parité sur 87 éléments | 15 min |
| 09 | [09-visite-guidee-du-code.md](09-visite-guidee-du-code.md) | Fichiers ajoutés et modifiés ; un glisser libre suivi dans le code | 15 min |

**Images de la phase (figées)** : [captures/](captures/) (vitrine en édition et en aperçu, glissement libre avec son repère, panneau de position, vitrine exportée en React et en Vue) ; [diagrammes/](diagrammes/) (6 diagrammes, en `.png`, `.svg` et `.mmd`).

---

## 4. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 5 | Révisé en | Lien |
|---|---|---|
| **D85** : magnétisme de 8 px **imposé** ; flèches 8 px (Maj : 1 px) | Phase 6 (**D96 à D98**) : au **pixel** par défaut, grille en option (bouton, touche Alt), flèches 1 px (Maj : 8 px). Un petit glissement ne bougeait rien, un moyen sautait de 8 px | [phase 6 › 00](../06-phase-6-placement-fin/00-objectifs-et-bilan.md) |
| `resume` (arbre) : première propriété texte | Phase 6 (**D99**) : les adresses sont ignorées (une Image montre sa description) | [phase 6 › 01 D99](../06-phase-6-placement-fin/01-conception-et-decisions.md) |
| Propriétés attachées de la Zone libre : x et y seulement | Phase 7 (**D100, D101**) : aussi `largeurCadre` et `hauteurCadre` (redimensionner en tirant) ; commande `modifier-proprietes` | [phase 7 › 01](../07-phase-7-redimensionnement/01-conception-et-decisions.md) |
| **D83** : la racine d'un nouveau document est une Zone libre | Phase 8 (**D109**) : une **Application** avec une page « Accueil », qui place librement comme une Zone libre | [phase 8 › 04 D109](../08-phase-8-pages-et-navigation/04-decisions.md) |
| **D90** : données saisies **à la main** en texte (une option par ligne, cellules séparées par `;`) | Phase 12 (**D132 à D134**) : la valeur stockée ne change pas, mais le panneau la présente comme une **liste** d'options et une **grille** de tableau | [phase 12 › 01](../12-phase-12-ergonomie/01-conception-et-decisions.md) |
| **D91** et la règle de l'Image : une adresse seulement ; l'`img` est l'élément lui-même | Phase 13 (**D137 à D141**) : une image **téléversée** est rangée dans la propriété (`data:`), cadrée (point visible, zoom), et devient un fichier `src/assets/` à l'export ; l'Image est un **cadre** qui contient l'`img` | [phase 13 › 01](../13-phase-13-images/01-conception-et-decisions.md) |
| Texte : `gras` seul ; Lien : `souligne` seul ; un texte affiché d'un bloc | Phase 15 (**D148 à D153**) : mise en forme du texte commune (police, taille, italique, barré, casse…), passages mis en forme (`**gras**`…), retours à la ligne | [phase 15](../15-phase-15-mise-en-forme-du-texte/00-objectifs-et-bilan.md) |
| Les textes s'affichent tels quels | Phase 18 (**D165**) : un texte peut contenir des liaisons `{{ expression }}` vers des variables | [phase 18](../18-phase-18-logique-variables-actions/00-objectifs-et-bilan.md) |
| Champs de formulaire : une simple « valeur de départ » ; Modale et Onglets reportés | Phase 19 (**D171, D173, D174**) : champs **reliés** à des variables ; composants Modale et Onglets | [phase 19](../19-phase-19-logique-formulaires-modale-onglets/00-objectifs-et-bilan.md) |
| Un tableau n'a que des lignes écrites à la main | Phase 20 (**D179**) : un tableau peut être alimenté par des **données** (une variable liste) ; un conteneur peut être **répété** (D178) | [phase 20](../20-phase-20-listes-repetees/00-objectifs-et-bilan.md) |
