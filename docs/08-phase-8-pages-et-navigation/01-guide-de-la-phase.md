# 01 — Guide de la phase 8

> Plan fixé avant d'écrire le code, consigné ici pour garder l'ossature des phases.

## Point de départ

- Un document décrit **une seule page** : sa racine est un Conteneur ou une Zone libre.
- Aucune propriété ne peut **désigner un autre nœud** : un bouton ne sait pas « aller » quelque part.
- Les générateurs produisent **un** composant `App` qui affiche un seul arbre.

## L'idée directrice

**Ne pas changer la forme du document.** Une page est un **nœud** ; une application est la **racine** qui contient les pages. Tout ce qui a été construit (arbre, commandes, annuler, glisser-déposer, format imbriqué, validation) continue de fonctionner. Il faut seulement apprendre au métamodèle trois choses nouvelles : **qui peut contenir qui**, **qui désigne qui**, et **ce qui doit être unique**.

## Les étapes

| N° | Étape | Vérification |
|---|---|---|
| 1 | **Métamodèle** : `enfantsPermis` / `parentsPermis`, type **référence**, `unique`, `motif` ; composants Application et Page ; propriété `versPage` (Bouton, Lien) ; document initial | Le constructeur du catalogue vérifie les noms cités |
| 2 | **Validation** : R3 bis, R6 bis, R9, R10 ; **commandes** : mêmes règles, vidage des références à la suppression | Tests dédiés ; tests par propriétés **mesurés** |
| 3 | **Rendu** : règles Page et Application, `navigation` dans la représentation intermédiaire, `arbreWebPage`, contexte de rendu ; document « site » | Tests |
| 4 | **Générateurs** : une fonction par page (React), une chaîne `v-if` (Vue), navigation par l'adresse | Sortie d'une seule page **inchangée** ; tests |
| 5 | **Schémas** : `pattern`, références, imbrication exacte en imbriqué | Cohérence sur 1 000 corruptions du site |
| 6 | **Éditeur** : barre des pages, page courante, palette, panneau (liste des pages), aperçu qui navigue | Tests d'interface |
| 7 | **Recettes** : 4 scénarios Chrome ; parité **après navigation** dans les applications générées | 34/34 et 41/41 |
| 8 | **Documentation**, commit | Liens vérifiés |
