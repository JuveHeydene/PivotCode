# 02 — Journal, tests et code de la phase 12

## 1. Chronologie
1. **Séparateurs** : `Separateur.tsx`, `disposition.ts` ; la grille de l'éditeur suit la disposition ; section des propriétés et section JSON séparées à droite.
2. **Métamodèle** : `presentation` (`liste`, `option`, `tableau`) et `source` ; options, option choisie et contenu du tableau les déclarent ; libellés raccourcis.
3. **Conversions pures** (`outils-donnees.ts`) et leurs 5 tests. Le linter refuse de les laisser dans un fichier de composants (P12-01).
4. **Éditeurs** (`EditeursDonnees.tsx`) et panneau ; en écrivant le test de la liste, découverte des espaces avalées (P12-02) → `useBrouillon` ; un nom de bouton en double (P12-03).
5. **Recette Chrome** : P12-1, P12-2. Huit **anciens** scénarios échouent (P12-04) ; un libellé ambigu (P12-05). Après correction : 39/39.
6. Lecture de la capture : la grille est **coupée à gauche** (P12-06).
7. Vérification complète : deux tests de schéma publié échouent (P12-07) ; une seconde lecture de la capture montre le tableau qui **déborde** de la page (P12-08).
8. Recettes 39/39 et 41/41, documentation, commit.

## 2. Problèmes

### P12-01 — Le linter refuse des fonctions dans un fichier de composants
- **Symptôme** : `oxlint` signale `only-export-components` sur `EditeursDonnees.tsx`.
- **Cause** : le rechargement à chaud de React (Fast Refresh) ne sait recharger un fichier que s'il n'exporte **que** des composants. Les conversions `versListe`, `versGrille`… y étaient exportées pour être testées.
- **Correction** : les conversions vont dans `outils-donnees.ts`, un module **pur** (sans React), testé sans navigateur. C'est aussi un meilleur découpage : la logique d'un côté, l'affichage de l'autre.

### P12-02 — Les espaces disparaissaient pendant la frappe
- **Symptôme** : en tapant « Côte d'Ivoire » dans une option, l'espace après « Côte » disparaissait aussitôt.
- **Cause** : le champ affichait la valeur **relue dans le modèle** ; or une option est stockée sans espaces au bout (`trim`). À l'instant où l'on tape l'espace, la valeur « Côte » revenait.
- **Correction** : un **brouillon** dans chaque éditeur de données (D136), le même principe que le champ texte de la phase 8 (P8-03, D114). Le brouillon suit à nouveau le modèle s'il change **ailleurs** (Ctrl+Z, JSON collé).

### P12-03 — « + Ligne » existait déjà
- **Symptôme** : dans les tests, le bouton « + Ligne » de la grille était ambigu.
- **Cause** : la palette a déjà un bouton « + Ligne » (le composant **Ligne**, rangée horizontale).
- **Correction** : « + Ajouter une ligne » et « + Ajouter une colonne ». C'est aussi plus clair pour l'utilisateur : « Ligne » a deux sens dans l'éditeur.

### P12-04 — Huit anciens scénarios Chrome échouent
- **Symptôme** : des clics dans la section JSON n'aboutissaient pas : Playwright signalait qu'un **autre élément** recevait le clic.
- **Cause** : quand le panneau des propriétés avait beaucoup de champs, il **débordait** sur la section JSON placée en dessous, et ses boutons, dessinés par-dessus, interceptaient les clics. Les tests jsdom ne pouvaient pas le voir : jsdom ne calcule aucune mise en page.
- **Correction** : la section des propriétés prend la place libre (`flex: 1 1 0`) et **défile** (`overflow-y: auto`) ; le côté droit ne déborde plus (`overflow: hidden`). La recette Chrome, avec un vrai moteur de mise en page, reste **indispensable**.

### P12-05 — `getByLabel('Option 4')` trouvait plusieurs éléments
- **Cause** : Playwright cherche le libellé **à l'intérieur** du texte, sans tenir compte des majuscules : « Monter l'option 4 », « Supprimer l'option 4 »… contiennent aussi « option 4 ».
- **Correction** : `{ exact: true }`.

### P12-06 — La grille du tableau était coupée à gauche
- **Constat** sur la capture `35-p12-editeur-tableau.png` : seules « om », « va » et « jouter une ligne » apparaissaient dans la première colonne.
- **Cause** : la grille, plus large que le panneau, faisait défiler **tout le panneau** vers la droite.
- **Correction** : la grille défile **dans son propre cadre** (`overflow-x: auto`, `max-width: 100%`, `min-width: 0` sur son conteneur) ; le panneau ne défile plus qu'en hauteur.
- **Leçon** : la recette passait (39/39). Seule la **lecture** de la capture a montré le défaut : regarder les captures fait partie de la vérification.

### P12-07 — Le schéma publié n'était plus à jour… et perdait une information
- **Symptôme** : les deux tests « le fichier publié est à jour avec le catalogue » échouent.
- **Cause** : les libellés courts (« Options ») sont repris comme `title` dans les schémas. Le test a bien joué son rôle : sans lui, le schéma publié aurait décrit l'ancien catalogue.
- **Correction** : régénérer les schémas. En lisant la différence, une perte apparaît : le format (« une par ligne », « séparées par ; ») n'était écrit **que** dans le libellé. Le générateur ajoute donc une `description` déduite de `presentation` (« Une valeur par ligne (séparées par \n). »…). Quelqu'un qui lit le document hors de l'éditeur sait toujours comment l'écrire.

### P12-08 — Un tableau « pleine largeur » débordait de la page
- **Constat** sur la même capture : la bordure droite du tableau dépassait de la page.
- **Cause** : depuis la phase 8, une page place ses enfants à x / y (`position: absolute`). Avec `width: 100%`, l'élément mesure toute la largeur de la page **à partir de x** : il déborde de x pixels. Le défaut existait dans le canevas **et** dans le code exporté, puisque les deux viennent de la même représentation : la parité était donc vraie, et elle ne pouvait pas le voir.
- **Correction** : D135, `width: calc(100% - xpx)` dans `placementLibre` ; un test.
- **Leçon** : la parité prouve que les rendus sont **identiques**, pas qu'ils sont **justes**. Il faut aussi regarder le résultat.

## 3. Tests (+10)

| Paquet | Tests |
|---|---|
| `editeur` (`outils-donnees.test.ts`, nouveau) | Liste : une option par ligne, lignes vides ignorées, retour à la ligne → espace ; grille : chaque ligne a autant de cellules que d'en-têtes ; `;` dans une cellule → virgule ; aller-retour **50 lignes × 12 colonnes** ; `borner` |
| `editeur` (`Editeur.test.tsx`) | Options : ajouter, modifier, déplacer, supprimer ; option choisie dans la liste ; tableau : ajouter une ligne, une colonne, saisir une cellule, **un seul Ctrl+Z par action** ; séparateurs au clavier, disposition écrite dans le stockage |
| `rendu-web` | Placé à x, « pleine largeur » s'arrête au bord droit ; x = 0, largeur choisie et placement en flux inchangés |

Recette Chrome :
- **P12-1** : les trois séparateurs tirés à la **vraie souris** ; la palette grandit de 80 px, les propriétés de 120 px, le JSON de 100 px, mesurés à l'écran.
- **P12-2** : un tableau reçoit une ligne et une colonne, une cellule est saisie ; le modèle (`Nom;Rôle;Ville;Colonne 4`, `;;;Douala`) et le canevas (3 lignes) sont vérifiés ; une option « Côte d'Ivoire » est ajoutée à une liste déroulante.

Totaux : **483 tests** ; recette Chrome **39/39** ; recette d'export **41/41** ; types et linter sans erreur.

## 4. Fichiers

| Fichier | Changement |
|---|---|
| `apps/editeur/src/composants/Separateur.tsx` | **Nouveau** : séparateur à tirer (souris, clavier, ARIA) |
| `apps/editeur/src/adaptateurs/disposition.ts` | **Nouveau** : `lireDisposition`, `ecrireDisposition` (stockage du navigateur) |
| `apps/editeur/src/outils-donnees.ts` | **Nouveau** : `versListe`, `depuisListe`, `versGrille`, `depuisGrille`, `sansSeparateur`, `borner` |
| `apps/editeur/src/composants/EditeursDonnees.tsx` | **Nouveau** : `useBrouillon`, `EditeurListe`, `EditeurTableau` |
| `apps/editeur/src/composants/PanneauProprietes.tsx` | Présentations `liste`, `option`, `tableau` ; `entetes` éditée par la grille ; `onModifierPlusieurs` |
| `apps/editeur/src/Editeur.tsx` | État `disposition` ; trois séparateurs ; sections propriétés et JSON ; `modifier-proprietes` pour la grille |
| `apps/editeur/src/editeur.css` | Séparateurs ; défilement du panneau et de la grille ; styles des éditeurs |
| `packages/noyau/src/domaine/composant.ts` | `presentation` : `liste`, `option`, `tableau` ; `source` |
| `packages/noyau/src/domaine/composants-base.ts` | Options, option choisie, contenu du tableau : présentation déclarée ; libellés |
| `packages/rendu-web/src/regles.ts` | `placementLibre` reçoit le style : « pleine largeur » jusqu'au bord droit (D135) |
| `packages/schema-json/src/generer-schema.ts` | `formatDuTexte` : description du format d'après `presentation` |
| `packages/schema-json/schema/*.json` | Régénérés |
| `apps/editeur/recette/recette.mjs` | P12-1, P12-2 |
