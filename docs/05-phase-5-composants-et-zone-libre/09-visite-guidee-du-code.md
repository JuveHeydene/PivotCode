# 09 — Visite guidée du code (ajouts et changements de la phase 5)

## 1. Noyau (`packages/noyau/`)

| Fichier | Changement |
|---|---|
| `src/domaine/composant.ts` | Types `Categorie`, `Variante`, `ProprieteTrouvee` ; `DefinitionComposant.categorie`, `proprietesEnfants`, `variantes` ; texte `multiligne`. `Catalogue` : `#attachees`, `#nomsAttaches`, **`proprieteDuNoeud`**, `proprietesAttachees`, `estNomAttache` ; vérification des noms et des variantes ; fonction `indexer` |
| `src/domaine/composants-base.ts` | **23 définitions** ; `ICONES`, `IMAGE_PAR_DEFAUT` ; propriétés réutilisées (`marge`, `fond`, `couleur(…)`, `options`…) |
| `src/domaine/validation.ts` | R5 bis : `proprieteDuNoeud` avec le composant du parent ; code `PROPRIETE_ATTACHEE_HORS_CONTEXTE` |
| `src/domaine/erreur.ts` | Code `PROPRIETE_ATTACHEE_HORS_CONTEXTE` |
| `src/domaine/commandes.ts` | `proprietes` dans `ajouter-noeud` et `deplacer-noeud` ; **`verifierProprietes`** ; nettoyage des propriétés attachées ; `modifier-propriete` lit le parent |
| `src/domaine/document-initial.ts` | `COMPOSANT_RACINE = 'ZoneLibre'` |
| `src/index.ts` | Exporte les nouveaux types, `ICONES`, `IMAGE_PAR_DEFAUT` |

**Lecture commentée de `deplacerNoeud` (la partie nouvelle)** :

```ts
// Le placement fourni doit être fait de propriétés ATTACHÉES par le nouveau parent.
const placement = verifierProprietes(catalogue, noeud.composant, nouveauParent.composant, proprietes ?? {}, true);
if (Array.isArray(placement)) return echec(...placement);

// En changeant de parent, on ne garde que les propriétés encore valables
// (sortir d'une Zone libre retire x et y), puis on applique le placement.
const garder = (nom) => catalogue.proprieteDuNoeud(noeud.composant, nouveauParent.composant, nom) !== undefined;
const proprietesFinales = { ...filtrer(noeud.proprietes, (nom) => memeParent || garder(nom)), ...placement };

// Même rang ET mêmes propriétés : le même document, sans événement (D18).
if (memeParent && index === ancienIndex && !proprietesChangent) return { succes: true, document, evenements: [] };
```

## 2. `packages/rendu-web/`

| Fichier | Changement |
|---|---|
| `src/element-web.ts` | `Balise` (33 balises) ; **`attributs`**, **`interne`**, **`enveloppe`** ; `BALISES_VIDES` ; type `Attributs` |
| `src/regles.ts` | `Lecteur` exporté, avec le composant du parent (valeurs par défaut attachées), `id`, `lignes()` ; **23 règles** ; morceaux partagés (`decor`, `STYLE_SAISIE`, `champ`) ; table **`placements`** ; `decrireNoeud(noeud, catalogue, composantParent?)` |
| `src/arbre-web.ts` | Transmet le composant du parent à chaque enfant |
| `src/icones.ts` | **Nouveau** : 14 tracés SVG |
| `src/document-vitrine.ts` | **Nouveau** : la vitrine, construite à partir d'un arbre de descriptions |
| `test/composants.test.ts` | **Nouveau** : 43 tests |

## 3. Générateurs

| Fichier | Changement |
|---|---|
| `generateur-react/src/jsx.ts` | **`attributsReact`**, `texteReact` (exportés) ; écriture des attributs (expression `{…}` si `"` ou `&`) ; sous-éléments, enveloppe, éléments vides ; style omis s'il est vide |
| `generateur-vue/src/template.ts` | Attributs HTML échappés ; sous-éléments, enveloppe ; éléments vides `<input … />` |

## 4. `packages/schema-json/`

| Fichier | Changement |
|---|---|
| `src/generer-schema.ts` | `schemaProprietes(d, attachees)` ; `toutesLesAttachees` (à plat) ; `refEnfants`, définitions `Noeud_dans_<Parent>` et `<X>_dans_<Parent>` (imbriqué) ; **`aiguillage`** (`if` / `then`) |
| `schema/*.schema.json` | Régénérés (à plat : 68 Ko ; imbriqué : 111 Ko) |
| `test/*` | Attachées, nouvelle limite, cohérence sur la vitrine |

## 5. Éditeur (`apps/editeur/`)

| Fichier | Changement |
|---|---|
| `src/glisser-deposer/regles-depot.ts` | `Glisse.nouveau.proprietes` (variante) ; zone `'libre'` ; **`estLibre`**, **`positionLibre`**, **`positionEnCascade`**, `GRILLE` |
| `src/glisser-deposer/use-glisser-deposer.ts` | État `prise` ; `calculer` en trois cas (zone libre survolée, enfant d'une zone libre, cas général) ; `placement` ; **`marqueur`** ; garde contre `NaN` |
| `src/composants/Canevas.tsx` | Rendu **générique** : `propsReact` (via `attributsReact`), `RenduInterne`, enveloppe, éléments vides ; inertie en édition ; lien sans navigation ; classes `apercu-conteneur` et `apercu-libre` lues dans le catalogue ; repère |
| `src/composants/Palette.tsx` | Rubriques ; variantes ; `onAjouter(composant, proprietes?)` |
| `src/composants/PanneauProprietes.tsx` | Section « Position dans : … » (propriétés attachées) ; zone de texte pour `multiligne` |
| `src/outils-editeur.ts` | `cibleAjout` ajoute une position en cascade dans une zone libre |
| `src/Editeur.tsx` | `ajouter(composant, depart)` ; « Charger la vitrine » ; propriétés attachées du parent ; **flèches** |
| `src/editeur.css` | Palette par rubriques ; `apercu-conteneur`, `apercu-libre` (grille de points) ; `.interne` inerte ; `depot-libre`, `marqueur-libre` ; CSS de l'éditeur **limité** à ses éléments (D95) |
| `recette/recette.mjs` | P5-1 à P5-5 ; recherches exactes dans la palette |
| `recette/export.mjs` | Deux documents (démo, vitrine) ; état des champs ; 9 propriétés CSS de plus |

## 6. Un glisser libre suivi à travers le code

**Action** : dans une zone libre `z`, l'utilisateur tient le bouton `b` à 6 px de son coin et le lâche à (326, 214) dans la zone.

1. **`dragstart` sur `b`** (`Canevas.tsx`) appelle `glisser.debuter({ type: 'deplacer', id: 'b' }, e)`. Le hook mesure le bouton (`getBoundingClientRect`, marge) : **prise** = (6, 6), taille du bouton retenue pour le repère.
2. **`dragover` sur `z`** appelle `calculer('z', 'canevas', e)` :
   - `estLibre(index, 'ZoneLibre')` est vrai (le catalogue dit que la Zone libre attache x et y) ;
   - `enZoneLibre` : `depotPermis` (accepte des enfants, pas de cycle) puis `positionLibre(cadre de z, bordure 0, souris, prise)`, soit (326 − 6, 214 − 6) = (320, 208), déjà sur la grille ;
   - rang : `b` est déjà dans `z`, il **garde** son rang ;
   - `setSurvol({ zone: 'libre', parentId: 'z', point })`. React réaffiche `z` avec `depot-libre` et le **repère** « 320, 208 ».
3. **`drop`** : nouveau calcul, puis `executer({ type: 'deplacer-noeud', id: 'b', nouveauParentId: 'z', position: rang, proprietes: { x: 320, y: 208 } })`.
4. **Le noyau** : `verifierProprietes` (x et y sont attachées par `ZoneLibre`, valeurs ≥ 0) ; même parent, donc rien à retirer ; nouveau document ; enregistré, historique, abonnés prévenus.
5. **Le rendu** : `arbreWeb` transmet `ZoneLibre` comme parent de `b` ; la règle de placement ajoute `position: absolute; left: 320px; top: 208px`. Le canevas, l'arbre et le JSON se mettent à jour. **Ctrl+Z** remet le bouton en (16, 16).
