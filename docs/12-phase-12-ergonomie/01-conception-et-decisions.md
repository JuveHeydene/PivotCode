# 01 — Conception et décisions de la phase 12

## 1. Le plan

| N° | Étape | Vérification |
|---|---|---|
| 1 | **Séparateurs** : composant `Separateur` (souris et clavier), disposition retenue (`disposition.ts`), grille de l'éditeur pilotée par la disposition | Test d'interface ; recette P12-1 à la vraie souris |
| 2 | **Métamodèle** : `presentation` (`liste`, `option`, `tableau`) et `source` sur les propriétés texte, sans changer les valeurs | Le catalogue se construit ; aucun ancien test ne change |
| 3 | **Conversions pures** texte ↔ liste, texte ↔ grille (`outils-donnees.ts`) | 5 tests, dont 50 lignes × 12 colonnes |
| 4 | **Éditeurs** de liste et de tableau dans le panneau ; champ « option » | 3 tests d'interface |
| 5 | **Recette Chrome** : P12-1, P12-2 ; anciens scénarios intacts | 39/39 |
| 6 | Vérification complète (tests, types, lint, recette d'export), **documentation**, commit | 41/41 ; liens vérifiés |

## 2. L'idée directrice : ce qu'on stocke, ce qu'on montre

En phase 5, les données d'une liste déroulante ou d'un tableau ont été rangées dans le modèle sous forme de **texte** (D90) : une option par ligne, des cellules séparées par `;`. Ce choix gardait le métamodèle simple (une propriété est un texte, un nombre ou un booléen), et il reste bon pour le **stockage**. Le défaut était dans la **saisie** : on demandait à l'utilisateur d'écrire lui-même ce format.

La phase 12 sépare donc les deux niveaux :

```mermaid
flowchart LR
    M["Modèle pivot : deux TEXTES<br/>entetes = Nom;Rôle;Ville<br/>lignes (une ligne par ligne) =<br/>Awa;Développeuse;Dakar<br/>Koffi;Designer;Abidjan"]
    G["Panneau : une GRILLE<br/>[Nom | Rôle | Ville]<br/>[Awa | Développeuse | Dakar]<br/>[Koffi | Designer | Abidjan]"]
    M -- "versGrille (lecture)" --> G
    G -- "depuisGrille → UNE commande<br/>modifier-proprietes {entetes, lignes}" --> M
```

- Le **modèle ne change pas** : pas de version 3, pas de migration, et les schémas, le format imbriqué, le rendu et les générateurs restent tels quels.
- Le **panneau** traduit dans les deux sens, avec des fonctions **pures** (sans React), testées à part.
- C'est le **métamodèle** qui dit quelle présentation employer. Le panneau lit `presentation` et ne connaît ni la Liste déroulante ni le Tableau : un futur composant (un plugin, par exemple) aura les mêmes éditeurs en déclarant la même présentation.

C'est la distinction classique entre **modèle** et **vue** : la vue peut devenir bien plus riche sans toucher au modèle.

## 3. Les séparateurs

```
┌──────────┬┬────────────────────────┬┬──────────────┐
│ Palette  ││        Canevas         ││ Propriétés   │
│          ││                        ││              │
│ Arbre    ││                        │├══════════════┤ ← séparateur horizontal
│          ││                        ││ Modèle (JSON)│
└──────────┴┴────────────────────────┴┴──────────────┘
           ↑ séparateurs verticaux    ↑
```

- La page de l'éditeur est une **grille CSS** à 3 colonnes. Ses largeurs viennent de l'état `disposition` : `gridTemplateColumns: "<gauche>px minmax(0, 1fr) <droite>px"`. Le canevas prend le reste.
- À droite, les propriétés prennent la place libre, et le JSON a une hauteur fixe (`flex: 0 0 <json>px`).
- Un séparateur se tire avec les **Pointer Events** et la **capture du pointeur** (`setPointerCapture`), comme le cadre de redimensionnement de la phase 7 : le geste continue même si la souris va plus vite que la barre.
- **Bornes** : palette de 160 à 560 px, propriétés de 260 à 760 px, JSON de 120 à 1 200 px. On ne peut ni faire disparaître un panneau, ni écraser le canevas.

## 4. Les décisions

### D130 — Des séparateurs à tirer, accessibles au clavier
- **Décision** : un composant `Separateur` (`role="separator"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax`, `tabIndex`), entre chaque paire de panneaux. Souris : Pointer Events. Clavier : flèches, 16 px par appui. Un paramètre `sens` (+1 ou −1) dit si tirer vers la droite (ou le bas) agrandit ou rétrécit le panneau. C'est ce qui permet d'utiliser le même composant à gauche et à droite.
- **Alternatives** : une bibliothèque de panneaux (une dépendance pour 60 lignes) ; la propriété CSS `resize` (une seule poignée, dans un coin, ni accessible ni bornée).
- **Arguments** : aucune dépendance ; le même schéma de geste que la phase 7, déjà éprouvé ; utilisable au clavier et lisible par un lecteur d'écran.

### D131 — La disposition est une préférence de l'éditeur
- **Décision** : `disposition.ts` range `{ gauche, droite, json }` dans le stockage du navigateur, sous une clé **à part** (`plateforme.disposition`). Une valeur absente, illisible ou incomplète redonne la valeur par défaut (240, 360, 320).
- **Alternative** : la ranger dans le document pivot.
- **Arguments** : la largeur d'un panneau ne décrit pas l'application conçue. Dans le document, elle partirait à l'export, entrerait dans l'historique (un Ctrl+Z rétrécirait le panneau) et serait partagée avec quiconque reçoit le fichier. C'est la même règle que pour la sélection (phase 1) : **l'état de l'éditeur n'est pas dans le modèle**.

### D132 — Présenter sans changer la valeur (précise D90)
- **Décision** : deux attributs facultatifs des propriétés texte : `presentation` (`'liste'`, `'option'`, `'tableau'`, en plus de `'couleur'` de la phase 9) et `source` (la propriété liée). La **valeur** reste un texte, au format de D90.
- **Alternative** : de vrais tableaux dans le modèle (`ValeurPropriete` = liste ou objet), avec une version 3 du métamodèle et une migration.
- **Arguments** : le problème était la **saisie**, pas le stockage ; le changer coûtait une migration, deux schémas, le format imbriqué et les générateurs, sans rien apporter à l'utilisateur. Les vrais tableaux viendront avec la liaison de données, qui en aura besoin.
- **Conséquence pour les schémas** : le libellé ne décrit plus le format (« Options » au lieu de « Options (une par ligne) »). Le générateur de schéma écrit donc une **description** du format à partir de `presentation` (P12-07), pour qui lit le document hors de l'éditeur.

### D133 — L'éditeur de liste et le champ « option »
- **Décision** : `presentation: 'liste'` affiche une ligne par option : une case de texte, ↑, ↓, ✕, et « + Ajouter une option ». `presentation: 'option'` affiche une liste déroulante des lignes de la propriété `source`, plus « (aucune) ».
- **Arguments** : on ne tape plus de format ; on ne peut plus choisir au départ une option qui n'existe pas (avant, il fallait retaper exactement son texte).
- **Détail** : une option vide est ignorée, comme au rendu ; un retour à la ligne collé dans une option devient une espace (il créerait une deuxième option).

### D134 — L'éditeur de tableau : une grille, une commande par action
- **Décision** : `presentation: 'tableau'` (sur `lignes`, avec `source: 'entetes'`) affiche une grille : une case par en-tête, une case par cellule, ✕ pour une ligne ou une colonne, « + Ajouter une ligne », « + Ajouter une colonne ». La propriété `entetes` n'a plus son propre champ : la grille l'édite. Chaque action envoie **une** commande `modifier-proprietes` avec les **deux** propriétés.
- **Alternative** : deux commandes `modifier-propriete` (en-têtes, puis lignes).
- **Arguments** : ajouter une colonne change les deux propriétés. Avec deux commandes, il faudrait **deux** Ctrl+Z, et entre les deux, le document aurait des en-têtes et des lignes de largeurs différentes. La commande groupée existe depuis la phase 7 (D101).
- **Pas de limite** : ni de lignes, ni de colonnes. Le test d'aller-retour en utilise 50 × 12.
- **Limites** :
  - un `;` tapé dans une cellule devient une virgule (D90 : il séparerait deux cellules) ;
  - une ligne qui avait **plus** de cellules que d'en-têtes (écrite à la main dans le JSON) est ramenée au nombre de colonnes à la première modification par la grille. Le rendu ne montrait déjà que les colonnes qui ont un en-tête.

### D135 — Placé à x, « pleine largeur » va jusqu'au bord droit (précise D109)
- **Contexte** : une page place ses enfants librement (`position: absolute; left: x`). Un tableau « pleine largeur » (`width: 100%`) placé à x = 16 mesurait toute la largeur de la page **à partir de x**, et débordait donc de 16 px (P12-08).
- **Décision** : dans `placementLibre` (rendu-web), un élément dont la largeur calculée est `100%` et qui est placé à x ≠ 0 reçoit `width: calc(100% - xpx)`. Une largeur choisie (phase 10) n'est pas touchée.
- **Arguments** : la règle est dans la représentation intermédiaire **partagée** ; le canevas, React et Vue changent donc ensemble, et la parité reste vraie (41/41).

### D136 — Les brouillons dans les éditeurs de données
- **Décision** : chaque case d'une liste ou d'une grille garde un **brouillon** pendant la frappe (`useBrouillon`). Le modèle reçoit la valeur à chaque frappe, mais la case n'est pas réécrite avec la valeur **normalisée** (sans espaces au bout, `;` changé) tant qu'on tape.
- **Arguments** : sans cela, l'espace tapée entre « Côte » et « d'Ivoire » disparaissait aussitôt, parce que le modèle stocke les options sans espaces au bout (P12-02). C'est le même principe que le champ texte de la phase 8 (D114) : **une saisie passe par des états intermédiaires** qu'il ne faut pas « corriger » pendant qu'on tape.
