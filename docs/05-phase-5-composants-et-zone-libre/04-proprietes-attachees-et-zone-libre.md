# 04 — Théorie : propriétés attachées et zone libre

## 1. Le problème : « qu'il reste où on s'arrête »

Depuis la phase 2 (D35), la mise en page est **en flux** : un conteneur range ses enfants les uns après les autres (en colonne ou en ligne). La position d'un élément **découle de son rang**. Glisser un élément, en phase 3, voulait donc dire : **changer son rang** (avant, après, dedans). On ne pouvait pas le laisser « là où on s'arrête », parce que cette notion n'existait pas dans le modèle.

Pour qu'un élément reste où on le lâche, il faut **stocker sa position** : x et y, en pixels, par rapport à un parent qui accepte ce mode de placement. C'est le **positionnement absolu** (CSS `position: absolute`).

## 2. Où ranger x et y ? Trois possibilités

| Possibilité | Exemple | Problème |
|---|---|---|
| (a) x et y deviennent des propriétés de **tous** les composants | `Bouton.x` | Un Bouton dans une Ligne aurait un x **qui ne sert à rien**, et qui pourrait même contredire la mise en page. Le modèle contiendrait des valeurs dénuées de sens |
| (b) x et y deviennent des **champs du nœud** dans le métamodèle (`Noeud.position`) | `{ id, composant, position: {x, y}, … }` | Il faut changer la forme du document (`versionMetamodele: 2`), donc écrire une migration. Et le champ reste dénué de sens hors d'une zone libre |
| (c) **Propriétés attachées** : x et y sont **définies par le parent** (la Zone libre), et **stockées dans l'enfant** | La Zone libre déclare `proprietesEnfants: [x, y]` | Aucun des deux problèmes. **Choisie** (D82) |

![Une propriété attachée](diagrammes/02-proprietes-attachees.png)

### L'idée des propriétés attachées

Une position n'est pas une caractéristique de **l'élément** (comme son libellé), mais de **la relation entre l'élément et son parent**. Le même bouton, déplacé dans une Ligne, n'a plus de position x / y : c'est la Ligne qui le place.

Le parent **fournit** donc à chacun de ses enfants des propriétés supplémentaires, valables tant que l'enfant est chez lui. C'est un patron connu :

| Technologie | Nom | Exemple |
|---|---|---|
| WPF / XAML (Microsoft, 2006) | *attached properties* | `<Button Canvas.Left="40" Canvas.Top="72"/>` : `Left` est défini par `Canvas`, posé sur le bouton |
| Flutter | `Positioned` dans un `Stack` | `Positioned(left: 40, top: 72, child: …)` |
| CSS Grid | propriétés de l'enfant **lues par la grille** | `grid-column: 2` n'a de sens que si le parent est une grille |
| Notre métamodèle | `proprietesEnfants` | `ZoneLibre.proprietesEnfants = [x, y]` ; le nœud Bouton porte `x: 40, y: 72` |

### Au niveau M2 (métamodèle)

```ts
type DefinitionComposant = {
  …
  proprietes: DefinitionPropriete[];           // les propriétés du composant lui-même
  proprietesEnfants?: DefinitionPropriete[];   // les propriétés qu'il ATTACHE à chaque enfant
};
```

Le `Catalogue` répond à une seule question, en O(1) : **quelle est la définition de la propriété `nom` pour un nœud de type `composant` dont le parent est de type `parent` ?** (`proprieteDuNoeud`). La réponse est la propriété du composant, sinon celle attachée par le parent, sinon rien. Validation, commandes, rendu et panneau posent tous cette question, au lieu de lire directement la liste des propriétés.

Une précaution : une propriété attachée ne peut pas porter le nom d'une propriété **propre** d'un composant. Sinon « `x` » serait ambigu. Le constructeur du catalogue le refuse.

## 3. Une règle qui dépend du contexte

La règle R5 devient **R5 bis** : *chaque propriété d'un nœud doit être une propriété de son composant, **ou une propriété attachée par son parent***. Si une propriété attachée apparaît là où le parent ne la fournit pas (un `x` dans une Ligne), le code d'erreur est spécifique : `PROPRIETE_ATTACHEE_HORS_CONTEXTE`. C'est plus clair pour l'auteur que « propriété inconnue ».

R5 bis est une contrainte **contextuelle** : la validité d'une valeur dépend d'un **autre** nœud (le parent). C'est exactement la famille de règles que JSON Schema ne sait pas exprimer **à plat** ([phase 3 › 03 §4](../03-phase-3-deplacement-et-json-schema/03-json-schema-et-ses-limites.md)).

| | Format à plat | Format imbriqué (phase 4) |
|---|---|---|
| Le parent est-il visible localement ? | **Non** : un nœud n'a qu'un `parentId`, une référence | **Oui** : on est **dans** les `enfants` du parent |
| JSON Schema | Permet x / y partout ; le noyau tranche (R5 bis) | **Exact** : `ZoneLibre.enfants.items → Noeud_dans_ZoneLibre`, des définitions avec x / y ; ailleurs, x / y sont refusés |
| Preuve | Test « NOUVELLE LIMITE » : le schéma accepte, le noyau refuse | Test : x dans un Conteneur refusé par le schéma **et** par l'import |

C'est une **deuxième confirmation** de la thèse de la phase 4 : une structure imbriquée rend expressibles des règles qu'un format à base de références ne peut confier qu'à un algorithme.

## 4. Les commandes et les propriétés attachées

| Commande | Comportement (D84) |
|---|---|
| `ajouter-noeud` + `proprietes` | Valeurs de départ : celles d'une **variante** (« Ligne ») ou la **position** dans une zone libre. Chacune est vérifiée (propre ou attachée, valeur permise). **Une seule** commande, donc **un seul** Ctrl+Z |
| `deplacer-noeud` + `proprietes` | Seulement des propriétés **attachées par le nouveau parent** (x, y). Dans la même zone, le **rang ne change pas**, seule la position change. Même rang et même position = **le même document**, sans événement (comme D18) |
| `deplacer-noeud` hors d'une zone libre | Le nœud **perd** les propriétés attachées que le nouveau parent ne fournit pas. Sortir d'une zone libre retire x et y : le document reste valide |
| `modifier-propriete` | Accepte une propriété attachée (saisie de x dans le panneau, flèches du clavier) |

**Annuler** fonctionne sans aucun code supplémentaire, comme pour toutes les commandes depuis la phase 1.

## 5. Positionnement absolu : ce qu'on gagne, ce qu'on perd

La phase 2 avait écarté les coordonnées absolues (D35) : « elles cassent sur un autre écran et génèrent du code qu'aucun développeur n'écrirait ». **Cet argument reste vrai.** La phase 5 ne le contredit pas ; elle **ajoute un choix** (D83).

| | Flux (Conteneur, Ligne, Colonne, Grille) | Zone libre |
|---|---|---|
| Position | Découle de l'ordre et des règles du parent | Stockée : x, y |
| Écran plus petit | S'adapte (les éléments se rangent) | **Ne s'adapte pas** : un élément en x = 600 sort d'un écran de 400 px |
| Texte plus long | Pousse les éléments suivants | **Chevauche** les éléments voisins |
| Hauteur du parent | Suit le contenu | **Fixe** (hauteur minimale) : un élément posé plus bas déborde |
| Code exporté | `display: flex`, `gap`… | `position: relative` / `absolute`, `left`, `top` |
| Prise en main | Il faut comprendre « avant / après / dedans » | Immédiate : on pose, ça reste |

**Ce que j'ai choisi** :
1. La Zone libre est un **composant**, pas un mode global : on peut mettre une Ligne dans une Zone libre, ou une Zone libre dans une Colonne. Chaque partie de la page choisit son mode.
2. La **racine d'un nouveau document** est une Zone libre, parce que c'est ce que l'auteur a demandé pour l'expérience de départ. Les documents existants (exemple, démo) gardent leur racine Conteneur.
3. Le code exporté est **honnête** : il contient `position: absolute`, exactement ce qu'on voit. La recette de parité le vérifie (`position`, `left`, `top` font partie des critères).

**Pour plus tard** : des contraintes de réadaptation (ancrer un élément à droite, largeur en pourcentage), ou la conversion d'une zone libre en grille. Ce sont des sujets connus (Figma *constraints*, Bubble), mais hors du périmètre de cette phase.

## 6. Le glisser-déposer libre, en géométrie

Quand on lâche un élément dans une zone, sa position est :

```
x = arrondi₈( souris.x − zone.gauche − bordure.gauche − prise.x )
y = arrondi₈( souris.y − zone.haut   − bordure.haut   − prise.y )
arrondi₈(v) = max(0, 8 × round(v / 8))
```

- `zone.gauche` : le bord de la zone à l'écran (`getBoundingClientRect`). `left: 0` d'un enfant absolu commence **à l'intérieur de la bordure**, d'où la bordure retirée (`clientLeft`).
- `prise` : où l'élément était **tenu**, depuis le coin de sa **marge** (`left` positionne le bord de la marge). Sans elle, l'élément sauterait pour mettre son coin sous la souris. Depuis la palette, la prise vaut (0, 0).
- **Grille de 8 px** (*snapping*) : des positions régulières, faciles à aligner, et la même grille que les points affichés dans la zone.
- **Jamais négatif** : x, y ≥ 0 dans le catalogue (`min: 0`) ; le noyau refuserait de toute façon.

**Exemple vérifié dans Chrome** (recette P5-3) : bouton tenu à 6 px de son coin, lâché à (326, 214) dans la zone, donc 326 − 6 = 320 et 214 − 6 = 208, déjà des multiples de 8. Le bouton est en **(320, 208)**, dans le modèle **et** à l'écran.

## 7. Lectures

- Microsoft, *Attached Properties Overview* (WPF) : <https://learn.microsoft.com/dotnet/desktop/wpf/properties/attached-properties-overview>.
- Flutter, *Stack* et *Positioned* : <https://api.flutter.dev/flutter/widgets/Positioned-class.html>.
- W3C, *CSS Positioned Layout Module Level 3* (`position: absolute`, bloc conteneur).
- Figma, *Constraints* (réadaptation d'éléments positionnés) : le sujet de la suite.
