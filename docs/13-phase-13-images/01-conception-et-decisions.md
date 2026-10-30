# 01 — Conception et décisions de la phase 13

## 1. Le plan

| N° | Étape | Vérification |
|---|---|---|
| 1 | **Métamodèle** : `presentation: 'image'` (Image, Avatar) ; propriétés facultatives `cadrageX`, `cadrageY`, `zoom` (groupe « Cadrage ») | Aucun ancien document à migrer |
| 2 | **Rendu** : l'Image devient un cadre (`div`, `overflow: hidden`) qui contient l'`img` cadrée | Tests de rendu |
| 3 | **Export** : `extraireImages` (rendu-web) ; fichiers `src/assets/` en React et en Vue ; fichiers binaires dans le zip | Tests des générateurs |
| 4 | **Éditeur** : champ image (téléverser, lâcher, adresse), dépôt sur le canevas, éditeur de cadrage, JSON abrégé, stockage plein | Tests d'interface |
| 5 | **Recettes** : P13-1, P13-2 dans Chrome ; un document « images » construit dans l'éditeur, exporté, construit, comparé | 41/41 et 55/55 |
| 6 | Documentation, commit | Liens vérifiés |

## 2. Où ranger une image téléversée ?

Trois possibilités ont été comparées :

| Possibilité | Avantages | Inconvénients |
|---|---|---|
| **A. Dans la propriété**, en adresse `data:` (retenue) | Le document reste **un seul fichier** complet ; aucune forme nouvelle, aucune migration ; schémas, format imbriqué, historique inchangés | Le document grossit ; une image utilisée deux fois est stockée deux fois |
| B. Dans une **table de ressources** du document (`ressources: { id → image }`), la propriété ne contenant que `ressource:id` | Pas de doublon ; le JSON des nœuds reste court | Nouvelle forme de document (version 3, migration), nouvelle règle référentielle (comme R9), schémas, format imbriqué, commandes à revoir |
| C. **Hors du document** (base du navigateur, serveur) | Document très léger | Le document n'est plus complet : l'exporter ou l'envoyer **perd** les images ; il faut un serveur ou un stockage à part |

La possibilité A répond à la demande sans casser ce qui existe. Son coût, le poids, est **contenu** (D138, D143, D144). La possibilité B reste ouverte : elle deviendra utile avec un vrai stockage (backend) ou des images très réutilisées, et le passage de A à B serait une **migration** comme celle de la phase 10.

## 3. Le cadrage, sans modifier l'image

```
        image entière (le point visible ●)              le cadre (ce qu'on voit)
  ┌────────────────────────────────────────┐          ┌───────────────┐
  │        ●                               │   ──►    │     ●  ×zoom  │
  │                                        │          └───────────────┘
  └────────────────────────────────────────┘    overflow: hidden coupe le reste
```

- **Le point visible** (`cadrageX`, `cadrageY`, en % de l'image) devient `object-position: X% Y%`. Avec `object-fit: cover`, quand le cadre n'a pas les proportions de l'image, le navigateur garde ce point dans la partie visible.
- **Le zoom** (100 à 400 %) devient `transform: scale(z)` avec `transform-origin: X% Y%` : l'image grandit **autour du point choisi**, qui reste donc en place.
- **Le cadre** est un `div` avec `overflow: hidden` : la partie agrandie qui dépasse est coupée. Sa taille vient des propriétés communes (phase 10) : on la règle aux poignées ou par les chiffres.

Ce modèle « point d'intérêt + zoom » est **indépendant de la taille du cadre** : si l'on agrandit ou rétrécit l'image plus tard, le point choisi reste visible. Un rectangle de découpe, au contraire, demanderait de connaître les dimensions réelles de l'image et déformerait le résultat si le cadre change de proportions.

## 4. Les décisions

### D137 — Une image téléversée est rangée dans sa propriété, en adresse `data:` (étend D91)
- **Décision** : la propriété `source` (Image) ou `image` (Avatar) contient soit une adresse web, soit l'image elle-même, en adresse `data:image/…`. Le métamodèle le déclare par `presentation: 'image'`.
- **Alternatives** : une table de ressources ; un stockage hors du document (§2).
- **Arguments** : le document pivot reste complet et autonome ; aucune migration ; D91 utilisait déjà une adresse `data:` pour l'image par défaut.

### D138 — Préparer l'image au téléversement
- **Décision** :
  - formats acceptés : PNG, JPEG, WebP, GIF, SVG, AVIF ;
  - fichier de plus de 20 Mo refusé d'emblée ;
  - photo de plus de **1 600 px** redessinée à 1 600 px (`<canvas>`), en gardant son format : un PNG reste PNG (transparence), et passe en WebP s'il reste trop lourd ;
  - SVG et GIF (animé) gardés tels quels ;
  - adresse finale limitée à **1,5 million de caractères** (environ 1,1 Mo d'image) ; au-delà, un message explique le refus.
- **Arguments** : le stockage du navigateur ne contient que quelques Mo ; une photo d'appareil (4 000 px, 5 Mo) n'apporte rien de plus à l'écran.
- **Découpage** : les règles (formats, limites, dimensions) sont des fonctions **pures** (`outils-images.ts`), testées sans navigateur ; le travail avec le navigateur (lire, redessiner) est un **adaptateur** (`preparer-image.ts`).

### D139 — Un cadrage non destructif : point visible et zoom
- **Décision** : trois propriétés **facultatives** de l'Image : `cadrageX`, `cadrageY` (0 à 100 %, défaut 50) et `zoom` (100 à 400 %, défaut 100), dans un groupe « Cadrage ». Rendu : `object-position` et `transform: scale`, de même origine (§3).
- **Alternatives** : découper les pixels au téléversement (on perd l'original, on ne peut plus revenir en arrière) ; un rectangle de découpe (dépend des dimensions réelles de l'image et des proportions du cadre).
- **Arguments** : on peut changer d'avis à tout moment ; le résultat reste juste quelle que soit la taille du cadre ; c'est du CSS standard, identique en React et en Vue. Les propriétés étant facultatives avec une valeur par défaut, les anciens documents sont valides **sans migration**.

### D140 — L'Image devient un cadre qui contient l'image (révise la règle de rendu de D91)
- **Décision** : la règle de l'Image produit un `div` (taille, marge, arrondi, `overflow: hidden`) et, en sous-élément, l'`img` (100 % du cadre, ajustement, cadrage).
- **Argument** : un `img` seul ne peut pas couper sa propre partie agrandie par `transform`. Les propriétés communes (taille, fond) s'appliquent naturellement au cadre.

### D141 — À l'export, chaque image intégrée devient un fichier importé
- **Décision** :
  - `extraireImages` (rendu-web, commun aux deux générateurs) parcourt l'arbre web de chaque page ;
  - chaque `src` en adresse `data:` est décodé (base64, ou encodage d'adresse pour un SVG) et remplacé par une **ressource** (`ressources: { src: 'image1' }`) ;
  - un **registre** partagé par toutes les pages évite les doublons et numérote les images dans l'ordre où on les rencontre, donc de façon déterministe ;
  - React écrit `src={image1}`, Vue écrit `:src="image1"` ; chaque page importe ses images depuis `../assets/` ;
  - le fichier `src/assets/image-1.jpg` est rangé dans le zip en **octets** (un fichier généré peut maintenant être binaire).
- **Alternatives** :
  - laisser l'adresse `data:` dans le JSX : des fichiers de plusieurs centaines de Ko, illisibles, et des images que le navigateur ne peut pas mettre en cache ;
  - un dossier `public/` avec des chemins absolus (`/images/a.jpg`) : ils cassent si l'application est publiée dans un sous-dossier.
- **Arguments** : c'est la façon habituelle d'utiliser une image dans un projet Vite ; Vite donne au fichier un nom avec empreinte (cache) et un chemin juste quel que soit le dossier de publication. L'image par défaut (SVG) suit la même règle : il n'y a **aucune** exception.

### D142 — Le champ image et le dépôt sur le canevas
- **Décision** :
  - `presentation: 'image'` affiche une miniature, « ⤒ Téléverser une image… » et, pour une adresse web, un champ texte ;
  - une image téléversée affiche son **poids** à la place de son adresse ; l'image d'exemple est signalée comme telle ;
  - on peut lâcher un fichier sur le champ, ou sur tout élément du canevas dont le composant a une propriété `image` (lu dans le catalogue) ;
  - un fichier lâché ailleurs est retenu par l'éditeur (le navigateur l'aurait ouvert, faisant quitter l'éditeur).
- **Arguments** : la demande était de « téléverser une image **dans cette zone** » ; le canevas reste piloté par le métamodèle.

### D143 — Le panneau JSON abrège les images à l'affichage
- **Décision** : en lecture, une adresse `data:` de plus de 1 000 caractères est montrée sous la forme `data:image/png;base64,iVBORw0KGgo… (312 Ko)`, avec une note. « ⤓ » et « Modifier » donnent le JSON **complet**.
- **Argument** : une photo occupe des centaines de milliers de caractères et rendrait le panneau illisible ; la vue abrège, le modèle n'est pas touché (même principe que D132 : montrer n'est pas stocker).

### D144 — Prévenir quand le document ne peut plus être enregistré
- **Décision** : `DepotLocalStorage.surveiller` signale l'échec (puis le retour) de l'enregistrement ; l'éditeur affiche `STOCKAGE_PLEIN` et conseille de télécharger le modèle ou d'exporter.
- **Avant** : l'échec n'était écrit que dans la console, et l'utilisateur pouvait perdre son travail en fermant la page sans le savoir.

### D145 — Ctrl+Z annule aussi depuis un curseur, une case ou un sélecteur
- **Décision** : le raccourci n'est ignoré que dans les champs où l'on **tape du texte** (`textarea`, `input` texte et nombre), qui ont leur propre « annuler ». Depuis un curseur (`range`), une case, un bouton radio, un sélecteur de couleur ou de fichier, il annule la dernière commande.
- **Contexte** : découvert par la recette P13-1. Après avoir tiré le zoom, Ctrl+Z ne faisait rien, parce que le curseur, un `input`, avait gardé le focus.
