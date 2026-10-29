# 01 — Guide de la phase 5

> Phase demandée le soir du 29/10/2026, réalisée d'une traite pendant la nuit. Le plan ci-dessous a été fixé avant d'écrire le code ; il est consigné ici à la fin, pour garder l'ossature commune des phases.

## Point de départ

- **3 composants** seulement : Texte, Bouton, Conteneur.
- Le glisser-déposer de la phase 3 range les éléments **dans l'ordre** (avant, après, dedans). Il ne peut pas « laisser l'élément où on le lâche » : dans une mise en page en flux, la position **découle** de l'ordre.
- La représentation web commune (`rendu-web`) ne connaît qu'**un élément HTML par nœud**, avec un texte. Un champ de formulaire (étiquette + zone de saisie), un tableau ou une icône ne tiennent pas dans ce moule.

## Les étapes

| N° | Étape | Vérification |
|---|---|---|
| 1 | **Trier** la liste proposée (garder, regrouper, reporter, ajouter) | Raisons écrites (D79, D80) |
| 2 | **Métamodèle** : rubriques, variantes, **propriétés attachées**, texte multiligne ; règle R5 bis ; commandes avec `proprietes` ; racine = Zone libre | Tests du noyau, dont tests par propriétés **mesurés** |
| 3 | **Catalogue** : 23 définitions | Le constructeur vérifie défauts, variantes et noms |
| 4 | **Représentation intermédiaire** : attributs, sous-éléments, enveloppe ; 23 règles ; règle de placement ; icônes ; document vitrine | Un test par composant ; vitrine valide |
| 5 | **Générateurs** : React (`attributsReact`, partagé) et Vue (noms HTML, éléments vides) | Ancienne sortie identique à l'octet ; nouvelles constructions testées |
| 6 | **JSON Schema** : propriétés attachées (à plat : partout ; imbriqué : exactes) | Cohérence sur 1 000 corruptions de la vitrine |
| 7 | **Éditeur** : palette par rubriques, canevas générique, zone libre (glisser, repère, grille, flèches), panneau | Tests d'interface (jsdom) |
| 8 | **Recettes** : 5 scénarios à la souris ; parité étendue à la vitrine | 26/26 et 23/23 |
| 9 | **Documentation** : cette phase, « Évolutions ultérieures » des phases 1 à 4, `reference/` | Liens vérifiés ; diagrammes rendus |

## Ce qu'on ne fait pas

- Des composants qui ont besoin d'**événements** (ouvrir, fermer, changer d'onglet) : il n'y a pas encore de logique dans le modèle (D79).
- Remplacer la mise en page en flux : la zone libre est un composant **de plus**, pas un nouveau mode pour tout le document (D83).
