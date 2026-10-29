# 02 — Conception et architecture de la phase 5

## 1. Ce qui change, paquet par paquet

![Paquets à la fin de la phase 5](diagrammes/01-paquets.png)

| Paquet | Changement | Pourquoi |
|---|---|---|
| `noyau` | 20 composants de plus ; `categorie`, `variantes`, **`proprietesEnfants`** (propriétés attachées), `multiligne` ; R5 bis ; `ajouter-noeud` et `deplacer-noeud` acceptent des `proprietes` ; racine = Zone libre | Le **métamodèle** porte tout : l'éditeur et les générateurs ne font que le lire |
| `rendu-web` | 23 règles ; règle de **placement** ; représentation intermédiaire enrichie ; icônes ; document vitrine | Une seule traduction modèle → web, pour les trois cibles |
| `generateur-react` | Écriture des attributs, sous-éléments, enveloppes, éléments vides ; **`attributsReact`** exporté | React a ses propres noms d'attributs : une seule traduction, partagée avec le canevas |
| `generateur-vue` | Mêmes ajouts, avec les noms HTML | Vue comprend le HTML tel quel |
| `schema-json` | Propriétés attachées dans les deux schémas ; **aiguillage** `if` / `then` | Exactitude (imbriqué) et coût linéaire |
| `format-imbrique` | **Aucun changement** de code | La conversion ne dépend d'aucun composant |
| `editeur` | Palette par rubriques ; canevas générique ; **zone libre** (glisser, repère, grille, flèches) ; panneau (position, multiligne) ; bouton « Charger la vitrine » | L'interface suit le catalogue |

**Le principe des phases précédentes tient** : ajouter un composant = **une définition** (noyau) + **une règle** (rendu-web). Aucun des 20 nouveaux composants n'a demandé une ligne dans l'éditeur, le panneau, la validation, les schémas ou les générateurs.

## 2. La représentation intermédiaire web enrichie (D86)

Jusqu'ici, un nœud du modèle donnait **un** élément HTML, avec un texte. Un champ de formulaire en demande plusieurs :

```html
<label style="display:flex; flex-direction:column; gap:4px">   ← l'élément du NŒUD (sélectionnable, glissable)
  <span style="font-weight:600">Nom *</span>                     ← sous-élément produit par la règle
  <input type="text" placeholder="Votre nom" required …/>        ← sous-élément produit par la règle
</label>
```

![De la règle aux trois cibles](diagrammes/04-representation-intermediaire.png)

Trois ajouts à `ElementWeb`, tous **neutres** (ni React, ni Vue) :

| Champ | Rôle | Exemples |
|---|---|---|
| `attributs` | Attributs HTML, avec leurs **noms HTML** (`value`, `checked`, `stroke-width`) | `href` d'un lien, `type` d'un champ, `src` d'une image, `aria-*` |
| `interne` | **Sous-éléments** produits par la règle elle-même ; ils ne correspondent à aucun nœud du modèle et précèdent les enfants du modèle | étiquette + champ ; `thead` / `tbody` / cellules ; `svg` + `path` d'une icône ; barre intérieure d'une progression |
| `enveloppe` | Chaque **enfant du modèle** est placé dans cet élément | les `<li>` d'une Liste |

Et une constante : `BALISES_VIDES` (`input`, `img`, `hr`, `path`) : ces éléments s'écrivent `<input … />`, sans contenu.

**Le placement** est un quatrième ajout, côté règles : une table `placements` dit comment un parent **place** ses enfants. Seule la Zone libre en a une : elle ajoute `position: absolute; left: x; top: y` au style de chaque enfant. `arbreWeb` transmet donc le composant du parent à chaque enfant.

## 3. Une seule traduction pour React (D87)

React n'écrit pas tout à fait le HTML :

| HTML (`rendu-web`) | React | Pourquoi |
|---|---|---|
| `value="awa@…"` sur un champ | `defaultValue="awa@…"` | `value` rendrait le champ **contrôlé** : React exigerait un `onChange` et un état |
| `checked` | `defaultChecked` | idem |
| `<option selected>` | `defaultValue` sur le `<select>` | React refuse `selected` sur une option |
| texte d'un `<textarea>` | `defaultValue` | React refuse des enfants dans un `<textarea>` |
| `stroke-width` | `strokeWidth` | JSX écrit les attributs SVG en camelCase (sauf `aria-*`, `data-*`) |

Cette traduction est écrite **une seule fois**, dans `attributsReact` (`generateur-react`). Le **générateur** l'utilise pour écrire le JSX, et le **canevas** pour créer ses éléments React. Les deux ne peuvent donc pas diverger. Vue, lui, comprend le HTML : ses attributs sont écrits tels quels, échappés.

La recette de parité vérifie le résultat **dans le navigateur** : pour chaque champ, la valeur affichée et l'état coché sont comparés entre le canevas, React et Vue ([08 §4](08-tests-et-recette.md)).

## 4. Le canevas en mode édition (D88)

Un canevas d'édition n'est pas une application : cliquer sur une case doit **sélectionner** la case, pas la cocher, et cliquer sur un lien ne doit pas quitter l'éditeur.

- Les **sous-éléments** reçoivent la classe `interne`, et le CSS `.canevas:not(.mode-apercu) .interne { pointer-events: none }` : le clic traverse le champ et atteint l'élément du **nœud** (l'étiquette), qui est sélectionné.
- Le clic sur un nœud appelle `preventDefault()` : une étiquette ne coche plus sa case, un lien ne navigue pas.
- En **aperçu**, tout fonctionne comme dans l'application exportée, sauf un lien, qui ne fait jamais quitter l'éditeur.
- Les repères d'édition sont lus dans le **catalogue**, sans nom en dur : un composant qui accepte des enfants reçoit `apercu-conteneur` (toujours visible même vide) ; un composant qui attache x et y reçoit `apercu-libre` (grille de points tous les 8 px).

**Une leçon de la phase** : le CSS de l'éditeur ne doit **jamais** atteindre le contenu du canevas. Deux règles générales (`h2 { … }` et `input { font: inherit }`) le faisaient. La première se voyait sur une capture ; la seconde a été trouvée par la recette de parité (P5-05, P5-06, D95).

## 5. Le glisser-déposer libre (D85)

![Un élément glissé dans une zone libre](diagrammes/03-sequence-glisser-zone-libre.png)

Le principe de la phase 3 est conservé : des **règles pures** décident (`regles-depot.ts`), un **hook mince** lit la souris (`use-glisser-deposer.ts`), et le noyau reste le dernier rempart.

| Règle pure (nouvelle) | Rôle |
|---|---|
| `estLibre(index, composant)` | Un parent est « libre » s'il **attache x et y** à ses enfants (lu dans le catalogue) |
| `positionLibre(cadre, bordure, souris, prise)` | Coordonnées dans la zone, moins la bordure et l'endroit où l'élément est tenu ; arrondies à la **grille de 8 px** ; jamais négatives |
| `positionEnCascade(document, parent)` | Position proposée sans souris (clic dans la palette, dépôt dans l'arbre) : 44 px plus bas à chaque élément, nouvelle colonne tous les 10 |

Ce que fait le hook, dans une zone libre :
1. **`dragstart`** : il retient la **prise**, c'est-à-dire où l'élément est tenu, depuis son coin, marge comprise. Sans elle, l'élément « sauterait » pour mettre son coin sous la souris.
2. **`dragover`** sur la zone, **ou sur un de ses enfants** : la zone s'allume (`depot-libre`), et un **repère** en pointillés, avec ses coordonnées, montre l'emplacement exact. Exception : au milieu d'un conteneur posé dans la zone, on dépose **dedans**, comme en phase 3.
3. **`drop`** : `deplacer-noeud` avec `proprietes: { x, y }`. Si l'élément est déjà dans la zone, il **garde son rang** : seule sa position change. Depuis la palette : `ajouter-noeud` avec `proprietes: { x, y }` (et les valeurs d'une variante).

**Sans souris** (D85) : x et y se saisissent dans le panneau (section « Position dans : Zone libre »), et les **flèches** déplacent l'élément sélectionné de 8 px (1 px avec Maj). Chaque appui est une commande `modifier-propriete`, donc annulable.

## 6. Le catalogue, la palette et les variantes (D80, D81)

![Le catalogue par rubriques](diagrammes/05-catalogue-par-rubriques.png)

- `categorie` range chaque composant dans une rubrique ; la palette les affiche dans l'ordre Conteneurs, Typographie, Formulaires, Actions, Affichage de données, Structure. Seuls les **titres** des rubriques sont dans l'éditeur.
- `variantes` ajoute des entrées de palette **pour un même composant** : « Ligne » et « Colonne » sont des Conteneurs dont `direction` est déjà choisie. Le constructeur du catalogue vérifie que chaque valeur de variante est permise.
- Un ajout par variante est **une seule commande** (`ajouter-noeud` avec `proprietes`), donc **un seul** Ctrl+Z.

## 7. Les JSON Schema (D92, D93)

![Propriétés attachées dans les deux formats](diagrammes/06-schemas-proprietes-attachees.png)

- **À plat** : la définition d'un Bouton ne voit pas son parent. On y permet donc x et y **pour tous les composants**, et le noyau vérifie le contexte (R5 bis). C'est une **nouvelle limite** du format à plat, de la même famille que celles de la phase 3 : une règle qui relie deux nœuds.
- **Imbriqué** : le parent **est connu localement** (on est dans ses `enfants`). La Zone libre déclare `enfants.items → Noeud_dans_ZoneLibre`, dont les définitions (`Bouton_dans_ZoneLibre`…) ont x et y, alors que `Bouton` ne les a pas. Le schéma est **exact**. C'est une nouvelle preuve de l'argument de la phase 4.
- **Aiguillage** (révise D65) : `Noeud` n'est plus un `oneOf` mais une suite de `if: { composant = X } then: { $ref: X }`. Avec `oneOf`, un validateur essaie les 23 définitions, et, en imbriqué, **recommence pour chaque enfant de chaque essai** : 23^profondeur. Le test de cohérence imbriqué prenait 56 s ; il prend maintenant moins d'une seconde (P5-07).
