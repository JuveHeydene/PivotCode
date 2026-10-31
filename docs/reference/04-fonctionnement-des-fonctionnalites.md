# Fonctionnement des fonctionnalités, de l'écran jusqu'au code

> 🟢 **Document de RÉFÉRENCE : il décrit l'état ACTUEL du système.**
> Dernière mise à jour : **31/10/2026, état à la fin de la phase 21**.
>
> Pour **chaque fonctionnalité** :
> 1. **ce que voit l'utilisateur** ;
> 2. **le chemin** à travers les fichiers ;
> 3. **le code**, extrait et commenté ;
> 4. **les cas limites** et les protections ;
> 5. **les tests** qui le prouvent.
>
> Les chemins de fichiers sont relatifs à la racine du dépôt. Garde le code ouvert à côté.

## Sommaire

| N° | Fonctionnalité | Sens |
|---|---|---|
| [F0](#f0--la-carte--quel-fichier-appelle-quel-fichier) | La carte : quel fichier appelle quel fichier | — |
| [F1](#f1--démarrage-de-lapplication) | Démarrage de l'application | — |
| [F2](#f2--affichage-synchronisé-canevas-arbre-json) | Affichage synchronisé (canevas, arbre, JSON) | modèle → écran |
| [F3](#f3--le-rendu-du-canevas-linterprète) | Le rendu du canevas (l'interprète) | modèle → écran |
| [F4](#f4--la-sélection) | La sélection | état de l'éditeur |
| [F5](#f5--ajouter-un-composant-depuis-la-palette) | Ajouter un composant depuis la palette | éditeur → modèle |
| [F6](#f6--modifier-une-propriété-formulaire-généré) | Modifier une propriété (formulaire généré) | éditeur → modèle |
| [F7](#f7--supprimer-un-élément) | Supprimer un élément | éditeur → modèle |
| [F8](#f8--éditer-le-modèle-pivot-en-json) | Éditer le modèle pivot en JSON | modèle → éditeur |
| [F9](#f9--la-validation-le-garde-fou) | La validation (le garde-fou) | — |
| [F10](#f10--la-persistance) | La persistance | — |
| [F11](#f11--annuler--rétablir) | Annuler / rétablir | — |
| [F12](#f12--charger-lexemple--nouveau-document) | Charger l'exemple / nouveau document / la démo | — |
| [F13](#f13--le-mode-aperçu) | Le mode aperçu *(phase 2)* | modèle → écran |
| [F14](#f14--exporter-en-react-ou-en-vue) | Exporter en React ou en Vue *(phase 2)* | modèle → code |
| [F15](#f15--déplacer-un-élément--monter--descendre) | Déplacer un élément ; Monter / Descendre *(phase 3)* | éditeur → modèle |
| [F16](#f16--le-glisser-déposer) | Le glisser-déposer *(phase 3)* | éditeur → modèle |
| [F17](#f17--le-json-schema-du-métamodèle) | Le JSON Schema du métamodèle *(phase 3)* | métamodèle → standard |
| [F18](#f18--le-format-déchange-imbriqué) | Le format d'échange imbriqué *(phase 4)* | modèle ↔ extérieur |
| [F19](#f19--les-23-composants-et-la-palette-par-rubriques) | Les 23 composants et la palette par rubriques *(phase 5)* | éditeur → modèle → web |
| [F20](#f20--la-zone-libre--poser-un-élément-où-lon-veut) | La zone libre : poser un élément où l'on veut *(phase 5)* | éditeur → modèle |
| [F21](#f21--redimensionner-en-tirant) | Redimensionner en tirant *(phase 7)* | éditeur → modèle |
| [F22](#f22--plusieurs-pages-et-la-navigation) | Plusieurs pages et la navigation *(phase 8)* | éditeur → modèle → code |
| [F23](#f23--le-thème-de-lapplication) | Le thème de l'application *(phase 9)* | éditeur → modèle → code |
| [F24](#f24--taille-et-fond-de-tout-élément) | Taille et fond de tout élément *(phase 10)* | éditeur → modèle → code |
| [F25](#f25--panneaux-à-étirer-listes-doptions-et-tableaux) | Panneaux à étirer ; listes d'options et tableaux *(phase 12)* | éditeur → modèle |
| [F26](#f26--téléverser-et-cadrer-une-image) | Téléverser et cadrer une image *(phase 13)* | éditeur → modèle → code |
| [F27](#f27--mettre-en-forme-le-texte) | Mettre en forme le texte *(phase 15)* | éditeur → modèle → code |
| [F28](#f28--les-formes) | Les formes *(phase 16)* | éditeur → modèle → code |
| [F29](#f29--la-logique--variables-liaisons-actions) | La logique : variables, liaisons, actions *(phase 18)* | éditeur → modèle → code |
| [F30](#f30--formulaires-reliés-affichage-conditionnel-modale-onglets) | Formulaires reliés, affichage conditionnel, modale, onglets *(phase 19)* | éditeur → modèle → code |
| [F31](#f31--listes-répétées-et-données) | Listes répétées et données *(phase 20)* | éditeur → modèle → code |
| [F32](#f32--appeler-une-api) | Appeler une API *(phase 21)* | éditeur → modèle → code → réseau |

---

## F0 — La carte : quel fichier appelle quel fichier

```mermaid
flowchart LR
    subgraph EDITEUR["apps/editeur/src"]
        main["main.tsx"]
        Ed["Editeur.tsx"]
        Pal["composants/Palette.tsx"]
        Arb["composants/Arbre.tsx"]
        Can["composants/Canevas.tsx"]
        PP["composants/PanneauProprietes.tsx"]
        VMP["composants/VueModelePivot.tsx"]
        out["outils-editeur.ts"]
        hook["adaptateurs/use-document.ts"]
        uuid["adaptateurs/generateur-uuid.ts"]
        ls["adaptateurs/depot-local-storage.ts"]
        tel["adaptateurs/telechargement.ts"]
        gd["glisser-deposer/ (regles-depot + hook)"]
    end
    subgraph LECTEURS["packages : lecteurs du modèle"]
        rw["rendu-web : arbreWeb, regles"]
        gr["generateur-react"]
        gv["generateur-vue"]
        sj["schema-json"]
        fi["format-imbrique"]
    end
    subgraph NOYAU["packages/noyau/src"]
        idx["index.ts"]
        EA["application/editeur-applicatif.ts"]
        cmd["domaine/commandes.ts"]
        val["domaine/validation.ts"]
        comp["domaine/composant.ts"]
        init["domaine/document-initial.ts"]
        nd["domaine/noeud.ts"]
    end
    main --> Ed & uuid & ls & idx
    Can --> rw
    Ed -- "exporter" --> gr & gv
    Ed --> tel
    gr & gv --> rw
    rw -- "types, catalogue" --> idx
    Ed --> gd
    gd -- "service.executer (via Editeur)" --> idx
    Ed -- "JSON Schema" --> sj
    sj -- "catalogue" --> idx
    Ed --> hook & Pal & Arb & Can & PP & VMP & out
    VMP -- "service.executer" --> idx
    VMP -- "versImbrique / depuisImbrique" --> fi
    fi -- "validerDocument" --> idx
    sj --> fi
    Ed -- "service.executer / annuler" --> idx
    hook -- "service.abonner / lireDocument" --> idx
    idx --> EA
    EA --> cmd & val & init
    cmd --> val & comp & nd
    val --> comp & nd
```

**À retenir** : l'éditeur ne parle au noyau que par `index.ts`, et en pratique seulement par l'objet `service` (le port `ServiceEditeur`). Aucun fichier de l'éditeur n'importe `commandes.ts` ou `validation.ts` directement. Les **lecteurs** du modèle (`rendu-web` et les générateurs) n'utilisent que les **types** et le **catalogue** : ils ne modifient jamais rien.

---

## F1 — Démarrage de l'application

**Ce que voit l'utilisateur** : la page s'ouvre. Il retrouve son dernier document ou, la première fois, une racine vide.

**Chemin** : `index.html` → `main.tsx` → `new EditeurApplicatif(...)` → `DepotLocalStorage.charger()` → `validerDocument()` → React monte `<Editeur>`.

**Le code**, dans `apps/editeur/src/main.tsx` :

```ts
const catalogue = new Catalogue(composantsDeBase);                    // 1. le vocabulaire (Texte, Bouton, Conteneur)
const service = new EditeurApplicatif(                                // 2. le cœur, avec SES adaptateurs :
  catalogue,
  new GenerateurUuid(),                                               //    les identifiants viendront de crypto.randomUUID()
  new DepotLocalStorage(CLE_STOCKAGE),                                //    le stockage sera le localStorage
);
createRoot(racine).render(<StrictMode><Editeur service={service} /></StrictMode>);  // 3. l'interface reçoit le service
```

Puis dans le constructeur, `packages/noyau/src/application/editeur-applicatif.ts` :

```ts
const charge = depot.charger();                                       // unknown : on ne sait PAS ce qu'il y a dedans
if (charge !== null && validerDocument(charge, catalogue).length === 0) {
  this.#document = copierDocumentValide(charge);                      // valide → on le reprend (copie propre)
} else {
  this.#document = creerDocumentInitial(catalogue, () => identifiants.nouveau());  // sinon document neuf
  depot.enregistrer(this.#document);                                  // enregistré tout de suite (D25)
}
```

**Cas limites** :

| Situation | Ce qui se passe |
|---|---|
| Premier lancement (rien dans le stockage) | `charger()` renvoie `null` et on crée un document neuf |
| Stockage corrompu (JSON cassé) | `DepotLocalStorage.charger()` attrape l'erreur de `JSON.parse` et renvoie `null`, donc on crée un document neuf |
| Stockage lisible mais **invalide** (modifié à la main, ancienne version) | `validerDocument` renvoie des erreurs, donc on crée un document neuf. **L'application ne plante jamais au démarrage** |
| Stockage bloqué par le navigateur | Exception attrapée, comme pour un stockage corrompu |

**Tests** : `editeur-applicatif.test.ts` (« démarrage » : dépôt vide, valide, invalide) ; `depot-local-storage.test.ts` ; `Editeur.test.tsx` (« document corrompu ignoré au démarrage »).

---

## F2 — Affichage synchronisé (canevas, arbre, JSON)

**Ce que voit l'utilisateur** : le canevas, l'arbre et le JSON montrent **toujours** la même chose. Quand l'un change, tous changent.

**Le principe** : ils ne se parlent **pas** entre eux. Ils lisent tous **le même objet** `document`, fourni par un seul hook.

**Le code**, dans `apps/editeur/src/adaptateurs/use-document.ts` :

```ts
export function useDocument(service: ServiceEditeur): DocumentPivot {
  const abonner = useCallback(
    (prevenirReact: () => void) => service.abonner(() => prevenirReact()),  // (a)
    [service],
  );
  return useSyncExternalStore(abonner, () => service.lireDocument());     // (b)
}
```

- **(a)** `useSyncExternalStore` donne à React une fonction `prevenirReact`. On l'enregistre comme **écouteur** du service (patron Observateur). `service.abonner` renvoie la fonction de désabonnement, que React appellera quand le composant disparaîtra.
- **(b)** À chaque notification, React rappelle `lireDocument()` et **compare le résultat au précédent avec `Object.is`**, c'est-à-dire **par référence**. Si la référence est différente, il réaffiche.

**Pourquoi ça marche** : le document est **immuable** (D7). Une commande réussie crée un **nouvel** objet ; une commande refusée ou sans effet ne change rien. La référence change donc **si et seulement si** le contenu a changé. Si on modifiait l'objet sur place, React recevrait **le même** objet et **n'afficherait rien**.

Dans `Editeur.tsx`, le même `document` est ensuite passé aux trois vues :

```tsx
const document = useDocument(service);
<Arbre document={document} … />
<Canevas document={document} … />
<VueModelePivot document={document} … />     // affiche JSON.stringify(document, null, 2)
```

**Tests** : « lireDocument renvoie le MÊME objet tant que rien ne change, un AUTRE après » (`editeur-applicatif.test.ts`) ; « le canevas, l'arbre et le JSON montrent le même document » (`Editeur.test.tsx`).

---

## F3 — Le rendu du canevas (l'interprète)

**Ce que voit l'utilisateur** : l'interface conçue (`<p>`, `<button>`, conteneurs en flex), avec ses styles (couleurs, alignements, marges…), cliquable en mode édition.

**Depuis la phase 2, deux étapes** :

**1. Le modèle devient un arbre web** (`packages/rendu-web`) : c'est le **même** code que pour les générateurs.

```ts
const arbre = arbreWeb(document, catalogue, { inconnu: 'remplacer' });
// arbre = { id: 'page', balise: 'div', style: { display: 'flex', … }, enfants: [ { balise: 'p', texte: '…', … }, … ] }
```

Pour chaque nœud, `decrireNoeud` choisit la **règle** de son composant dans une table (patron Stratégie). Le `Lecteur` donne la valeur de chaque propriété : celle du nœud, sinon le défaut du **catalogue**.

| Composant | Balise | Styles produits (extraits) |
|---|---|---|
| `Texte` | `<p>` | `fontSize` (taille), `fontWeight` (gras), `color` (palette), `textAlign`, `margin` |
| `Bouton` | `<button>` | `backgroundColor` / `color` / `border` selon `variante` et `couleur` ; `opacity` et `cursor` si désactivé ; `width: 100%` si pleine largeur |
| `Conteneur` | `<div>` | `display: flex`, `flexDirection`, `gap`, `alignItems`, `justifyContent`, `padding`, `margin`, `backgroundColor`, `border`, `borderRadius` |

**2. Le canevas affiche cet arbre** (`apps/editeur/src/composants/Canevas.tsx`), sans connaître aucun composant :

```tsx
function RenduWeb({ noeud, selectionId, onSelectionner, apercu }) {
  const attributs = { 'data-noeud-id': noeud.id, style: noeud.style };
  if (noeud.balise === 'button') attributs.type = 'button';
  if (apercu) {
    if (noeud.desactive) attributs.disabled = true;          // rendu exact
  } else {
    if (noeud.desactive) attributs['aria-disabled'] = true;  // reste sélectionnable (D29)
    attributs.className = `apercu apercu-${noeud.balise}${noeud.id === selectionId ? ' selectionne' : ''}`;
    attributs.onClick = (e) => { e.stopPropagation(); onSelectionner(noeud.id); };
  }
  const enfants = noeud.enfants.map((enfant) => <RenduWeb key={enfant.id} noeud={enfant} … />);
  return createElement(noeud.balise, attributs, noeud.texte, ...enfants);
}
```

**Détails importants** :
- `key={enfant.id}` : React identifie chaque enfant par son **identifiant stable**. Quand on insère un nœud au milieu, React ne recrée pas les autres.
- `e.stopPropagation()` : sans lui, un clic sur un Bouton **remonterait** jusqu'à la racine, et la sélection finirait toujours sur la racine.
- Les règles CSS des boutons de l'**éditeur** ne s'appliquent pas aux éléments du canevas (`button:not([data-noeud-id])`, D48) : tout leur style vient des règles.
- Un composant sans règle donne un encadré « Composant inconnu », au lieu de faire planter l'éditeur (D46).

**Tests** : « le canevas applique les nouvelles propriétés » ; « un conteneur en ligne est rendu en flex row » ; `rendu-web.test.ts` (17 tests) ; parité mesurée par la recette d'export.

---

## F4 — La sélection

**Ce que voit l'utilisateur** : un contour bleu sur l'élément choisi (canevas) et une ligne surlignée (arbre). Le panneau de propriétés affiche cet élément.

**Où vit la sélection** : **pas** dans le modèle pivot, mais dans un `useState` d'`Editeur.tsx` (D27). Elle décrit ce que fait **l'utilisateur de l'éditeur**, pas l'application conçue.

```tsx
const [selectionBrute, setSelection] = useState<NoeudId | null>(null);
// Sélection DÉRIVÉE : si le nœud n'existe plus (supprimé, annulé, JSON remplacé), elle vaut null.
const selectionId = selectionBrute !== null && trouverNoeud(document, selectionBrute) ? selectionBrute : null;
```

**Pourquoi « dérivée »** : plutôt que de surveiller chaque suppression avec un `useEffect`, on **recalcule** à chaque affichage si la sélection est encore valable. On a une seule source de vérité (le document) et aucun état incohérent possible.

**Synchronisation arbre ↔ canevas** : les deux reçoivent la même `selectionId` et la même fonction `setSelection`. Cliquer dans l'un met à jour l'état d'`Editeur`, et les deux se réaffichent.

**Tests** : « l'arbre et le canevas partagent la sélection ».

---

## F5 — Ajouter un composant depuis la palette

**Ce que voit l'utilisateur** : il clique sur « + Bouton ». Le bouton apparaît au bon endroit, il est sélectionné, et le JSON contient un nouveau nœud.

**Chemin** : `Palette.tsx` → `Editeur.ajouter` → `cibleAjout` (où ?) → `service.executer` → `appliquerCommande` → `ajouterNoeud` → nouveau document → notification → réaffichage → sélection du nouveau nœud.

**1. La palette** (`composants/Palette.tsx`) ne connaît aucun composant en dur :
```tsx
{definitions.map((d) => <button key={d.nom} onClick={() => onAjouter(d.nom)}>+ {d.libelle}</button>)}
```

**2. Où insérer ?** (`outils-editeur.ts` → `cibleAjout`, fonction pure) :

| Sélection actuelle | Résultat |
|---|---|
| aucune | `{ parentId: racine }`, à la fin |
| un nœud qui **accepte des enfants** (Conteneur) | `{ parentId: ce nœud }`, à la fin, **dedans** |
| un nœud **sans enfants** (Texte, Bouton) | `{ parentId: son parent, position: son index + 1 }`, **juste après** lui |

**3. L'envoi de la commande et la sélection du nouveau nœud** (`Editeur.tsx`) :
```tsx
function ajouter(composant: string) {
  const resultat = executer({ type: 'ajouter-noeud', composant, ...cibleAjout(document, selectionId, index) });
  if (resultat.succes) {
    const ajout = resultat.evenements.find((e) => e.type === 'noeud-ajoute');   // l'identifiant est généré par le NOYAU,
    if (ajout !== undefined) setSelection(ajout.id);                            // on l'apprend par l'événement (D22)
  }
}
```

**4. Le domaine** (`packages/noyau/src/domaine/commandes.ts` → `ajouterNoeud`), dans l'ordre :
1. le parent existe ? sinon `NOEUD_INTROUVABLE` ;
2. il accepte des enfants ? sinon `ENFANTS_INTERDITS` ;
3. le composant existe dans le catalogue ? sinon `COMPOSANT_INCONNU` ;
4. `id = nouvelId()` : déjà utilisé ? sinon `IDENTIFIANT_DEJA_UTILISE` (D19) ;
5. la position est ramenée dans `[0, nombre d'enfants]` ;
6. construction du **nouveau** document :
```ts
const enfants = [...parent.enfants.slice(0, index), id, ...parent.enfants.slice(index)];
const nouveau = { id, composant, proprietes: valeursParDefaut(definition), parentId, enfants: [] };
return { succes: true,
  document: { ...document, noeuds: { ...document.noeuds, [parentId]: { ...parent, enfants }, [id]: nouveau } },
  evenements: [{ type: 'noeud-ajoute', id, parentId }] };
```
Seuls **3 objets** sont recréés : le parent, la table `noeuds` et le document. Tous les autres nœuds sont **partagés** avec l'ancien document.

**5. Le service** (`EditeurApplicatif.executer`) : historique, `#document = nouveau`, enregistrement, notification (voir F2, F10, F11).

**Tests** : `commandes.test.ts` (« ajouter-noeud », 9 tests) ; `outils-editeur.test.ts` (`cibleAjout`, 4 tests) ; S1 et « ajouter dans un conteneur sélectionné » (`Editeur.test.tsx`).

---

## F6 — Modifier une propriété (formulaire généré)

**Ce que voit l'utilisateur** : un formulaire adapté à l'élément sélectionné. Chaque frappe met à jour le canevas et le JSON.

**Le formulaire est généré** (`composants/PanneauProprietes.tsx`). Pour chaque `DefinitionPropriete` du composant, `Champ` choisit le contrôle selon le `type` :

```tsx
switch (definition.type) {
  case 'texte':   champ = <input type="text" value={…} onChange={(e) => onModifier(e.target.value)} />; break;
  case 'nombre':  champ = <ChampNombre … />; break;
  case 'booleen': champ = <input type="checkbox" checked={…} onChange={(e) => onModifier(e.target.checked)} />; break;
  case 'choix':   champ = <select value={…}>{definition.choix.map(…<option>)}</select>; break;
}
```

`onModifier(valeur)` remonte jusqu'à `Editeur.tsx`, qui envoie :
```ts
executer({ type: 'modifier-propriete', id: selection.id, nom, valeur })
```

**Le cas du champ nombre** (`ChampNombre`, D30) : un nombre en cours de saisie peut être temporairement **invalide** (champ vidé, « - »). Si le champ était directement lié au document, effacer « 8 » donnerait `NaN`. La commande serait refusée et le champ **reviendrait à 8** : impossible de taper « 24 ». La solution est un **brouillon local** :

```tsx
const [brouillon, setBrouillon] = useState(String(valeur));       // ce qui est affiché
const [valeurConnue, setValeurConnue] = useState(valeur);         // la dernière valeur du document
if (valeur !== valeurConnue) {                                    // le document a changé AILLEURS (annuler, JSON…)
  setValeurConnue(valeur); setBrouillon(String(valeur));          // → on resynchronise
}
// onChange : on met toujours à jour le brouillon, mais on n'envoie la commande que si c'est un nombre fini
```

**Côté domaine** (`modifierPropriete`) : le nœud existe ? la propriété est déclarée (`catalogue.trouverPropriete`, O(1)) ? la valeur est correcte (`verifierValeur`, **la même fonction que la validation R5**) ? Si la valeur ne change pas, le **même** document est renvoyé, sans événement : pas de réaffichage, pas d'enregistrement, pas d'entrée d'historique (D18).

**Tests** : `commandes.test.ts` (« modifier-propriete », 9 tests) ; S2 ; « le formulaire est généré : un select pour un choix, un nombre, une case à cocher ».

---

## F7 — Supprimer un élément

**Ce que voit l'utilisateur** : il sélectionne un élément et clique sur « Supprimer ». L'élément **et tout ce qu'il contient** disparaissent. Le bouton est grisé pour la racine.

**Le code** (`commandes.ts` → `supprimerNoeud`) :

```ts
// 1. Collecter le sous-arbre avec une PILE (parcours en profondeur itératif) : O(taille du sous-arbre)
const aSupprimer = new Set<NoeudId>();
const pile: NoeudId[] = [id];
while (pile.length > 0) {
  const courant = pile.pop() as NoeudId;
  aSupprimer.add(courant);
  for (const enfantId of trouverNoeud(document, courant)?.enfants ?? []) pile.push(enfantId);
}
// 2. Nouvelle table SANS ces nœuds, et le parent sans l'identifiant supprimé : O(n)
const noeuds = {
  ...Object.fromEntries(Object.entries(document.noeuds).filter(([cle]) => !aSupprimer.has(cle))),
  [parent.id]: { ...parent, enfants: parent.enfants.filter((enfantId) => enfantId !== id) },
};
```

**Protections** : la racine ne peut pas être supprimée (`SUPPRESSION_RACINE`), ni dans le domaine ni dans l'interface (bouton désactivé). Un nœud inexistant donne `NOEUD_INTROUVABLE`. Après la suppression, la sélection devient automatiquement `null` (F4).

**Tests** : « supprime aussi tous les descendants », « refuse de supprimer la racine » ; S7.

---

## F8 — Éditer le modèle pivot en JSON

**Ce que voit l'utilisateur** : il clique sur « Modifier » et le JSON devient éditable. « Appliquer » met à jour le canevas et l'arbre, ou affiche des erreurs. « Abandonner » revient sans rien changer. Depuis la phase 4, le JSON peut être présenté et collé **à plat** ou **imbriqué** (F18).

**Le composant** (`composants/VueModelePivot.tsx`) a deux états, décrits par une **union discriminée** :

```ts
type Etat =
  | { mode: 'lecture' }
  | { mode: 'edition'; brouillon: string; erreurSyntaxe: string | null; erreurs: readonly ErreurModele[] };
```

- **Lecture** : le `<pre>` affiche `JSON.stringify(document, null, 2)` et suit donc le document en direct (F2).
- **Édition** : le `<textarea>` affiche `brouillon`, une **copie** prise au moment du clic. Il ne suit **plus** le document, sinon la saisie serait écrasée à chaque changement.

**« Appliquer », en deux contrôles successifs** :

```ts
function appliquer(brouillon: string) {
  let valeur: unknown;
  try { valeur = JSON.parse(brouillon); }                        // CONTRÔLE 1 : la SYNTAXE (virgule, accolade…)
  catch (e) { setEtat({ …, erreurSyntaxe: e.message }); return; }
  const resultat = service.executer({ type: 'remplacer-document', document: valeur });   // CONTRÔLE 2 : le MÉTAMODÈLE
  if (resultat.succes) setEtat({ mode: 'lecture' });
  else setEtat({ …, erreurs: resultat.erreurs });                // liste : code + message + lien « voir »
}
```

**Côté domaine** (`remplacerDocument`) : `validerDocument(candidat)` (F9). S'il n'y a **aucune** erreur, `copierDocumentValide(candidat)` produit une copie qui ne partage rien avec l'objet reçu et ne garde que les champs du métamodèle (D17).

**L'idée centrale** : le canevas n'a **aucun code** pour ce sens. `remplacer-document` passe par `executer`, exactement comme « + Bouton ». Le service notifie, `useDocument` relit, et tout se réaffiche (F2).

**Limite connue** : si le document change pendant l'édition (par exemple un clic sur la palette), le brouillon ne le voit pas. « Appliquer » écraserait alors ce changement, qui resterait toutefois récupérable par « Annuler ».

**Tests** : S3, S4, S5a, S5b, « Abandonner le brouillon » ; `commandes.test.ts` (« remplacer-document », 5 tests).

---

## F9 — La validation (le garde-fou)

**Rôle** : vérifier qu'une valeur **quelconque** (`unknown`) est un document conforme au métamodèle. La fonction est **pure** et **ne lève jamais d'exception**.

**Où elle est appelée** :

| Appelant | Moment |
|---|---|
| `EditeurApplicatif` (constructeur) | Au démarrage, sur le contenu du stockage (F1) |
| `remplacerDocument` | Quand on applique un JSON (F8) ou qu'on charge l'exemple / un nouveau document (F12) |
| Les **tests** de commandes | Sur **chaque** document produit, comme filet de sécurité |

**Comment elle avance** (`packages/noyau/src/domaine/validation.ts`) :

1. **R1** : est-ce un objet `{ versionMetamodele: 1, racineId, noeuds }` ? Si non, **arrêt**.
2. **R2** : chaque nœud a-t-il la bonne forme, et `clé = id` ? Les nœuds corrects sont rangés dans une `Map`. S'il y a la moindre erreur, **arrêt** (pour éviter les erreurs en cascade).
3. **R3** : la racine existe-t-elle et n'a-t-elle pas de parent ?
4. Pour chaque nœud, **R4** (composant connu), **R5** (propriétés), **R6** (enfants autorisés) et **R7** (liens cohérents).
5. **R8** : parcours en profondeur depuis la racine, avec une **pile** et un `Set` des nœuds vus. Un nœud rencontré deux fois signale un cycle ou un partage. Un nœud jamais rencontré est orphelin.
6. On renvoie **toutes** les erreurs. Un tableau vide signifie que le document est valide.

Les **gardes de type** (`estObjet`, `estTexte`, `estTableauDeTextes`) permettent de passer de `unknown` à des types précis sans jamais planter. Toutes les recherches utilisent `Map` ou `Object.hasOwn`, ce qui évite les pièges des clés héritées comme `toString` ou `__proto__` (D15).

Complexité totale : **O(n + e + p)**, linéaire. Détails : [phase 1 › 06](../01-phase-1-modele-pivot-et-editeur/06-structures-de-donnees-et-complexite.md) et [02-metamodele.md](02-metamodele.md).

**Tests** : `validation.test.ts` (35 tests, au moins un par règle).

---

## F10 — La persistance

**Ce que voit l'utilisateur** : après un rechargement de la page, son travail est toujours là.

**Le code** (`apps/editeur/src/adaptateurs/depot-local-storage.ts`) implémente le port `DepotDocument` :

```ts
charger(): unknown {
  try {
    const texte = this.#stockage.getItem(this.#cle);                  // clé « plateforme.document »
    return texte === null ? null : JSON.parse(texte);
  } catch { return null; }                                           // JSON corrompu ou stockage bloqué
}
enregistrer(document: DocumentPivot): void {
  try { this.#stockage.setItem(this.#cle, JSON.stringify(document)); }
  catch (e) { console.error('Impossible d’enregistrer le document :', e); }   // quota dépassé : on continue
}
```

**Quand enregistre-t-on ?** À chaque changement réel du document, dans `EditeurApplicatif.#changer` : après une commande réussie, ou après une annulation ou un rétablissement. Une commande **refusée** ou **sans effet** n'enregistre rien.

**Pourquoi un port ?** Le noyau ne sait pas que le `localStorage` existe. Demain, un `DepotHttp` enregistrera sur un serveur **sans modifier une ligne du noyau**. Dans les tests, `DepotMemoire` le remplace (D10).

**Pour voir le stockage** : dans Chrome, F12 → onglet *Application* → *Local Storage* → `http://localhost:5173` → clé `plateforme.document`.

**Tests** : `depot-local-storage.test.ts` (4 tests) ; S6.

---

## F11 — Annuler / rétablir

**Ce que voit l'utilisateur** : les boutons « ↶ Annuler » et « ↷ Rétablir » (grisés quand c'est impossible), ou Ctrl+Z / Ctrl+Y (et Ctrl+Maj+Z).

**Le mécanisme** (`EditeurApplicatif`) : deux **piles** de documents, `#passe` et `#futur`.

```
Action réussie :  passe.push(courant) ; futur = [] ; courant = nouveau
Annuler        :  futur.push(courant) ; courant = passe.pop()
Rétablir       :  passe.push(courant) ; courant = futur.pop()
```

- **Pourquoi c'est presque gratuit** : chaque document **partage** la plupart de ses nœuds avec le précédent (immuabilité). Garder 100 documents ne coûte que les quelques objets réellement modifiés à chaque étape.
- **Borne** : 100 documents au maximum (`TAILLE_HISTORIQUE`). Au-delà, le plus ancien est retiré (`shift`).
- **Une nouvelle action efface le futur**, comme dans tous les éditeurs.

**Les raccourcis clavier** (`Editeur.tsx`, `useEffect`) : un écouteur `keydown` sur `window`, **ignoré** quand le focus est dans un `input`, un `textarea` ou un `select`. Là, Ctrl+Z doit garder son sens habituel (annuler la frappe dans le champ). Le `useEffect` renvoie une fonction qui **retire** l'écouteur quand l'éditeur disparaît.

**Les boutons grisés** : `disabled={!service.peutAnnuler()}` est relu à chaque affichage. C'est correct, car tout changement de l'historique s'accompagne d'un changement de document, donc d'un réaffichage (F2).

**Tests** : « annuler / rétablir » (4 tests du service) ; « annuler / rétablir par boutons et par Ctrl+Z / Ctrl+Y » (interface) ; scénario bonus dans Chrome.

---

## F12 — Charger l'exemple / nouveau document

**Ce que voit l'utilisateur** : trois boutons de la barre du haut, pratiques pour une démonstration : « Charger l'exemple », « Nouveau document » et, depuis la phase 2, « Charger la démo ».

**Le code** (`Editeur.tsx`) : les deux passent par **la même commande** que l'édition du JSON :

```tsx
executer({ type: 'remplacer-document', document: documentExemple })                 // le document de l'étape 2
executer({ type: 'remplacer-document', document: documentVide(index, nouvelId()) }) // une racine Conteneur seule
executer({ type: 'remplacer-document', document: documentDemonstration })           // phase 2 : toutes les propriétés de style
```

`documentDemonstration` vient du paquet `rendu-web`. C'est le même document que celui des tests des générateurs et de la recette de parité (D52).

`documentExemple` et `documentVide` sont dans `outils-editeur.ts`. `documentVide` construit les valeurs par défaut **à partir du catalogue**, et utilise la constante `COMPOSANT_RACINE` exportée par le noyau : le nom du composant racine n'est écrit qu'à un seul endroit.

Comme ces boutons passent par une commande, ils sont **validés**, **enregistrés** et **annulables**.

**Tests** : « « Nouveau document » et « Charger l'exemple » passent par la commande remplacer-document ».

---

## F13 — Le mode aperçu

**Ce que voit l'utilisateur** : il clique sur « 👁 Aperçu » au-dessus du canevas. Les pointillés et les contours disparaissent ; on voit **exactement** ce que donnera l'application exportée. Un nouveau clic sur « ✎ Revenir à l'édition » restaure les repères.

**Le code** : un simple état `apercu` dans `Editeur.tsx`, passé au `Canevas`. En aperçu, `RenduWeb` n'ajoute **ni classe, ni gestionnaire de clic**, et un bouton désactivé reçoit le vrai attribut `disabled`, comme dans le code généré (voir F3).

**Pourquoi** : c'est l'état que la recette compare aux applications générées (parité). C'est aussi utile au concepteur, pour juger le résultat sans les repères d'édition.

**Tests** : « le mode aperçu retire les repères d'édition et désactive vraiment les boutons ».

---

## F14 — Exporter en React ou en Vue

**Ce que voit l'utilisateur** : il clique sur « ⤓ Exporter React » (ou Vue) et reçoit `application-generee-react.zip`. Après décompression, `npm install` puis `npm run dev` lancent une application qui affiche **le même rendu** que le canevas.

**Chemin** : `Editeur.exporter` → `genererProjetReact` → `arbreWeb` (rendu-web) → `lignesJsx` → 7 fichiers → `telecharger` → `creerZip` → téléchargement.

**1. L'éditeur** (`Editeur.tsx`) :
```ts
function exporter(cible: 'react' | 'vue') {
  let fichiers;
  try {
    fichiers = cible === 'react'
      ? genererProjetReact(document, catalogue, { nom: 'Application générée' })
      : genererProjetVue(document, catalogue, { nom: 'Application générée' });
  } catch (e) {
    setErreurExport(e.message);       // EXPORT_IMPOSSIBLE : par exemple, un composant sans règle
    return;
  }
  telecharger(`application-generee-${cible}`, fichiers);   // adaptateur injecté (D49)
}
```

**2. Le générateur** (`packages/generateur-react/src/generer.ts`) : `arbreWeb(…, { inconnu: 'erreur' })`, puis `lignesJsx(arbre, 2)`, qui écrit le JSX :
- une balise sur une ligne si elle tient en 100 caractères, sinon un attribut par ligne ;
- les styles sous la forme `style={{ fontSize: '1.6rem', … }}` ;
- un texte contenant `{ } < > &` sous la forme d'une expression `{"…"}`.

Le générateur assemble ensuite `package.json` (versions fixées), `index.html`, `vite.config.js`, `src/main.jsx`, `src/App.jsx`, `src/index.css` (= `CSS_DE_BASE`) et `README.md`.
Pour Vue : `lignesTemplate`, styles `style="font-size: 1.6rem; …"`, texte échappé en entités HTML (accolades comprises) et **collé** aux balises.

**3. Le zip** (`adaptateurs/telechargement.ts`) : `creerZip` range chaque fichier sous `application-generee-react/…`, avec une **date fixe** (même modèle ⇒ même zip). `telechargerZip` crée un `Blob`, une URL temporaire et un lien `<a download>`, puis le clique.

**Le noyau n'est pas appelé** : l'export ne fait que **lire** le document déjà obtenu. Il ne le modifie jamais.

**Garanties** : déterministe, complet (test de complétude), sûr (échappement), fidèle (parité mesurée sur 7 éléments × 30 critères). Théorie : [phase 2 › 03](../02-phase-2-generateurs-react-vue/03-transformation-modele-vers-code.md).

**Tests** : `generateur-react.test.ts` (18), `generateur-vue.test.ts` (14), `telechargement.test.ts` (2), tests « Exporter React / Vue » de l'éditeur, recette `pnpm recette:export`.

---

## F15 — Déplacer un élément ; Monter / Descendre

**Ce que voit l'utilisateur** : il sélectionne un élément, puis clique sur « ↑ Monter » ou « ↓ Descendre » : l'élément échange sa place avec son voisin. Les boutons sont grisés pour le premier ou le dernier élément, et pour la racine.

**La commande** (noyau, `commandes.ts` → `deplacerNoeud`) : `{ type: 'deplacer-noeud', id, nouveauParentId, position? }`.
1. Vérifications : le nœud existe et n'est pas la racine (`RACINE_IMMOBILE`) ; le nouveau parent existe et accepte des enfants ; **pas de cycle** (`DEPLACEMENT_CYCLIQUE`).
2. **Contrôle de cycle** : `estDansSousArbre(document, id, nouveauParentId)` **remonte** les `parentId` depuis le nouveau parent. Coût **O(profondeur)**, grâce à la double liaison de la phase 1.
3. La position est comptée **sans** le nœud. Ainsi « Monter » = `rang − 1` et « Descendre » = `rang + 1` (`Editeur.tsx` → `deplacerDe`).
4. Même place : **même** document, aucun événement. Sinon : nouveau document (ancien parent, nouveau parent, `parentId` du nœud), et événement `noeud-deplace`.

**Annuler** fonctionne sans aucun code supplémentaire : c'est une commande comme les autres (F11).

**Tests** : 13 tests de `deplacer-noeud` ; tests par propriétés (574 déplacements acceptés, 149 cycles refusés) ; « Descendre puis Monter » (interface et Chrome).

---

## F16 — Le glisser-déposer

**Ce que voit l'utilisateur** : il glisse un bouton de la **palette** (pour créer), ou un élément du **canevas** ou de l'**arbre** (pour déplacer). Pendant le glissement, une **ligne** bleue indique « avant » ou « après », et un **contour en pointillés** indique « dedans ». Rien ne s'affiche si le dépôt est interdit.

**Deux couches** (`apps/editeur/src/glisser-deposer/`) :

1. **Règles pures** (`regles-depot.ts`) :
   - `axeDesEnfants` : vertical si le parent est en colonne, horizontal s'il est en ligne (toujours vertical dans l'arbre) ;
   - `zoneDepot(rect, souris, axe, accepteEnfants)` : pour un conteneur, bords = avant / après, milieu = dedans ; pour un élément simple, moitiés ;
   - `cibleDepot(document, cible, zone, idDeplace)` donne `{ parentId, position }`, avec une position comptée **sans** l'élément déplacé (comme F15). Avant ou après la racine devient « dedans » ;
   - `depotPermis` : le parent accepte des enfants, et il n'y a pas de cycle (`estDansSousArbre`).
2. **Le hook** (`use-glisser-deposer.ts`), branché sur les événements HTML5 :
   - `dragstart` mémorise **ce qui est glissé** dans l'état React. Le navigateur cache `dataTransfer` pendant le survol ; on y écrit quand même un texte pour Firefox ;
   - `dragover` appelle les règles. Si le dépôt est permis, `preventDefault()` et indication ; sinon, rien, et le curseur affiche « interdit » ;
   - `drop` envoie `ajouter-noeud` (depuis la palette) ou `deplacer-noeud`, puis sélectionne l'élément.

**Double protection** : même si l'interface laissait passer un dépôt cyclique, le noyau le refuserait.

**Où c'est désactivé** : en mode **aperçu**, et pour la **racine**, qui peut recevoir mais pas être déplacée.

**Tests** : 15 tests des règles pures ; 7 tests d'interface ; 6 scénarios dans un vrai Chrome (P3-1 à P3-6). Détails : [phase 3 › 02 §4](../03-phase-3-deplacement-et-json-schema/02-conception-architecture.md).

---

## F17 — Le JSON Schema du métamodèle

**Ce que voit l'utilisateur** : le bouton « ⤓ JSON Schema » télécharge `document-pivot.v1.schema.json`.

**Le code** : `genererSchemaJson(catalogue)` (`packages/schema-json/src/generer-schema.ts`) traduit le catalogue en JSON Schema *draft 2020-12* :

| Catalogue | JSON Schema |
|---|---|
| `texte` | `"type": "string"` |
| `nombre`, `min` / `max` | `"type": "number"`, `"minimum"` / `"maximum"` |
| `booleen` | `"type": "boolean"` |
| `choix` | `"enum": [...]` |
| `obligatoire` | `"required"` |
| `accepteEnfants: false` | `"enfants": { "maxItems": 0 }` |
| un composant | une définition `$defs`, avec `"composant": { "const": … }` |

Le téléchargement passe par l'adaptateur injecté `telechargerUnFichier` (comme l'export). Le même schéma est **publié** dans `packages/schema-json/schema/`, et un test vérifie qu'il est à jour.

**Ce que le schéma ne vérifie pas** : clé = id, racine existante, liens cohérents, arbre sans cycle. Ces contraintes ne sont pas exprimables en JSON Schema ; le noyau les vérifie (voir [02-metamodele.md §7 bis](02-metamodele.md)).

**Tests** : 21 tests du schéma, dont 6 limites ; cohérence avec le noyau sur 1 000 documents aléatoires (0 contradiction) ; test du bouton dans l'éditeur.

---

## F18 — Le format d'échange imbriqué

**Ce que voit l'utilisateur** : au-dessus du JSON, deux boutons accolés, « À plat » et « Imbriqué ». « Imbriqué » montre le même document en poupées russes : chaque conteneur contient ses enfants, sans `parentId` ni `racineId`. ⤓ télécharge le JSON **affiché** (`interface.pivot.json` ou `interface.imbrique.json`). « Modifier » ouvre le brouillon dans le format affiché, et « Appliquer » accepte **les deux** formats. Un document imbriqué collé peut même ne contenir **aucun** identifiant.

**Le code** (`composants/VueModelePivot.tsx`) :

```ts
const json = JSON.stringify(format === 'plat' ? document : versImbrique(document), null, 2);
// …
if (estFormatImbrique(valeur)) {                       // champ format === "pivot-imbrique"
  const conversion = depuisImbrique(valeur, catalogue);  // pile, identifiants, construction, validerDocument
  if (!conversion.succes) { /* afficher les erreurs, avec leur chemin */ return; }
  valeur = conversion.document;
}
service.executer({ type: 'remplacer-document', document: valeur }); // le noyau revalide ; annulable
```

**Ce que fait l'import** (`packages/format-imbrique`) : il parcourt l'arbre avec une pile, vérifie la forme de chaque nœud, refuse un identifiant en double ou un objet partagé, fabrique `n1`, `n2`… pour les nœuds sans identifiant, calcule `parentId` et `enfants`, puis appelle `validerDocument`. Les messages d'erreur indiquent le **chemin** du nœud, par exemple `(racine.enfants[1].enfants[0])`.

**Pourquoi** : le format imbriqué n'a pas de référence entre nœuds. Liens cassés, cycles et orphelins y sont donc impossibles, et son JSON Schema (`document-imbrique.v1.schema.json`) vérifie tout sauf l'unicité des identifiants. Voir [02-metamodele.md §7 ter](02-metamodele.md).

**Tests** : 24 tests du paquet (dont l'aller-retour exact sur 300 documents aléatoires et un arbre de 50 000 niveaux) ; 14 tests du schéma imbriqué (dont la cohérence sur 1 000 corruptions, 0 contradiction) ; 4 tests d'interface ; recette Chrome P4-1 à P4-3. Détails : [phase 4](../04-phase-4-format-d-echange-imbrique/00-objectifs-et-bilan.md).

---

## F19 — Les 23 composants et la palette par rubriques

**Ce que voit l'utilisateur** : la palette est rangée en six rubriques (Conteneurs, Typographie, Formulaires, Actions, Affichage de données, Structure), avec 25 entrées : les 23 composants, plus « Ligne » et « Colonne ». « Charger la vitrine » affiche une page qui les utilise tous.

**Le code** :
- `composants-base.ts` (noyau) : une définition par composant, avec sa `categorie` et, pour le Conteneur, ses `variantes`. Le catalogue vérifie les valeurs par défaut et celles des variantes.
- `Palette.tsx` : groupe les définitions par `categorie`, et ajoute une entrée par variante. Un clic sur « + Ligne » envoie **une** commande : `ajouter-noeud` avec `proprietes: { direction: 'ligne' }`.
- `regles.ts` (rendu-web) : une règle par composant. Elle peut produire des **sous-éléments** (étiquette et champ, cellules d'un tableau, dessin d'une icône) et une **enveloppe** (les `<li>` d'une Liste).
- `Canevas.tsx` : crée ces éléments sans connaître aucun composant, avec la même traduction des attributs que le générateur React (`attributsReact`). En **édition**, les sous-éléments sont inertes : cliquer sur une case la **sélectionne** sans la cocher, et un lien ne navigue pas.
- `PanneauProprietes.tsx` : un texte `multiligne` (options, lignes d'un tableau) s'édite dans une zone de texte.

**Tests** : un test de rendu par composant ; ajout des 25 entrées de la palette ; champs inertes ; vitrine et export ; parité canevas = React = Vue sur **87 éléments**, y compris l'état des champs. Détails : [phase 5 › 03](../05-phase-5-composants-et-zone-libre/03-catalogue-des-composants.md).

---

## F20 — La zone libre : poser un élément où l'on veut

**Ce que voit l'utilisateur** : la racine d'un nouveau document est une **Zone libre**. On glisse un élément (depuis la palette ou depuis le canevas) : la zone s'allume et un repère en pointillés affiche les coordonnées. On lâche, et l'élément **reste là, au pixel près** (phase 6). Le bouton **« ⌗ Grille 8 px »** active l'alignement sur une grille (ses points apparaissent), et **Alt** inverse ce réglage pendant un glissement. Le panneau montre « Position dans : Zone libre » (X, Y modifiables), et les **flèches** déplacent l'élément de 1 px (8 px avec Maj).

**Le modèle** : x et y sont des **propriétés attachées**. La Zone libre les définit (`proprietesEnfants`), et chaque enfant les porte dans ses `proprietes`. Hors d'une zone libre, elles sont refusées (`PROPRIETE_ATTACHEE_HORS_CONTEXTE`), et un élément qui sort d'une zone libre les perd automatiquement.

**Le code** :

```ts
// regles-depot.ts (pur) : position dans la zone, prise retirée, arrondie au pas, jamais négative
positionLibre(cadreDeLaZone, bordure, souris, prise, pas)       // pas = 1 (au pixel) ou 8 (grille)
// use-glisser-deposer.ts : au lâcher
executer({ type: 'deplacer-noeud', id, nouveauParentId: zone, position: rangActuel, proprietes: { x, y } });
// rendu-web : la règle de PLACEMENT de la Zone libre
{ position: 'absolute', left: '320px', top: '208px' }
```

**Tests** : 14 tests de commandes, 4 de validation, 4 des règles pures, 8 d'interface ; recette Chrome à la **vraie souris** (position vérifiée au pixel, à l'écran ; glissement de 3 px ; grille et Alt : phase 6, [D96 à D98](../06-phase-6-placement-fin/01-conception-et-decisions.md)). Théorie (propriétés attachées, contrainte qui dépend du parent, limites du positionnement absolu) : [phase 5 › 04](../05-phase-5-composants-et-zone-libre/04-proprietes-attachees-et-zone-libre.md).

---

## F21 — Redimensionner en tirant

**Ce que voit l'utilisateur** : un élément sélectionné est entouré d'un **cadre** avec **huit poignées** *(phase 14)* et, au-dessus, une **poignée ronde de rotation** *(phase 17 : Maj par 15° ; le cadre tourne avec l'élément ; redimensionner un élément tourné se fait dans ses axes)* : les quatre bords et les quatre coins. Tirer le bord gauche ou haut agrandit vers la gauche ou le haut : le bord opposé reste en place, et un élément placé librement voit sa position x / y suivre. On tire : l'élément suit la souris (au pixel, ou par 8 px avec la grille ; Alt inverse). On lâche : la taille est enregistrée, et **un seul** Ctrl+Z l'annule. Le panneau affiche « Largeur (px) » et « Hauteur (px) » (0 = taille automatique).

**Le code** : `regles-redimensionnement.ts` (règle pure) ; `CadreRedimensionnement.tsx` (calque, Pointer Events, aperçu direct pendant le geste) ; au lâcher, `executer({ type: 'modifier-proprietes', id, valeurs: { largeurCadre, hauteurCadre } })`. Dans le modèle, ce sont deux **propriétés attachées** de la Zone libre, traduites en `width` / `height` par la règle de placement de `rendu-web`.

**Tests** : 4 de commande, 1 de rendu, 3 de la règle pure, 5 d'interface ; recette Chrome P7-1, P7-2 (taille vérifiée à l'écran). Détails : [phase 7](../07-phase-7-redimensionnement/00-objectifs-et-bilan.md).

---

## F22 — Plusieurs pages et la navigation

**Ce que voit l'utilisateur** : au-dessus du canevas, un onglet par page (titre et chemin) et « + Page ». Cliquer un onglet affiche la page et la sélectionne (titre, chemin, hauteur, fond, Supprimer dans le panneau). Un Bouton ou un Lien a « Aller à la page » : une liste des pages. En **aperçu**, cliquer un tel bouton affiche la page visée. « Charger le site » ouvre une application de trois pages.

**Le modèle** : la racine est une **Application**, ses enfants sont des **Pages** (règles d'imbrication). `versPage` est une **référence** (l'identifiant d'une Page, vérifié par R9) ; le **chemin** d'une page est unique (R10) et de forme imposée. Supprimer une page vide les références vers elle.

**Le code** :
- `pagesDuDocument`, `pageDuNoeud` (noyau) ; `Editeur.pageCourante` ; `BarrePages.tsx` ; `Canevas` avec `pageId` (`arbreWebPage`) et `onNaviguer` ;
- `rendu-web` : la règle du Bouton transforme `versPage` en `navigation: '/services'` grâce au contexte (`cheminDePage`) ;
- générateurs (phase 11) : **un fichier par page** (`src/pages/Accueil.jsx` ou `.vue`), `App` = table des routes, `src/navigation.js` (`naviguer`, `useChemin`) ; navigation par l'adresse `#/chemin`. Voir [phase 11](../11-phase-11-un-fichier-par-page/00-objectifs-et-bilan.md).

**Tests** : 12 du noyau, 7 du rendu, 8 des générateurs, 8 des schémas, 15 de l'éditeur ; recette Chrome P8-1 à P8-4 ; recette d'export avec **clics réels** et « précédent ». Détails : [phase 8](../08-phase-8-pages-et-navigation/00-objectifs-et-bilan.md).

---

## F23 — Le thème de l'application

**Ce que voit l'utilisateur** : « 🎨 Thème », dans la barre des pages, sélectionne l'application ; le panneau montre son nom et 8 sélecteurs de couleur. Changer la couleur primaire recolore aussitôt tous les boutons, bandeaux et fonds « primaires », sur toutes les pages, dans l'éditeur et dans le code exporté.

**Le code** : propriétés `couleurPrimaire`… de l'Application (noyau) ; `contexteDu(document)` construit la palette (défaut + thème) ; chaque règle demande `l.couleur(nom)`. Le panneau présente ces propriétés avec `<input type="color">`.

**Tests** : 9 tests ; recette Chrome P9-1 ; parité du site **avec son thème** en React et en Vue. Détails : [phase 9](../09-phase-9-theme/00-objectifs-et-bilan.md).

---

## F24 — Taille et fond de tout élément

**Ce que voit l'utilisateur** : n'importe quel élément sélectionné (sauf la page) a un cadre à poignées ; on tire pour changer sa taille, en flux comme en zone libre. Le panneau a une section « Taille et fond » : largeur, hauteur (0 = automatique) et couleur de fond (une couleur de la palette, ou « Personnalisée… » avec le sélecteur de couleur).

**Le code** : propriétés communes ajoutées par `communes()` (noyau) ; `styleCommun` (rendu-web) ; `CadreRedimensionnement` écrit `largeur` / `hauteur` ; `ChampCouleur`. Les anciens documents sont migrés (version 2). Détails : [phase 10](../10-phase-10-proprietes-communes/00-objectifs-et-bilan.md).

---

## F25 — Panneaux à étirer, listes d'options et tableaux

**Ce que voit l'utilisateur** :
- trois **barres** fines se tirent à la souris : entre la palette et le canevas, entre le canevas et les propriétés, et au-dessus du modèle pivot (JSON). Au clavier, on y va avec Tab, puis les flèches (16 px). La disposition est retrouvée à la visite suivante ;
- une **liste déroulante** ou des **boutons radio** montrent leurs options une par ligne, avec ↑ ↓ ✕ et « + Ajouter une option » ; l'option choisie au départ se prend dans une liste ;
- un **tableau** montre une grille : une case par en-tête et par cellule, « + Ajouter une ligne », « + Ajouter une colonne », ✕ pour en retirer. Il n'y a pas de limite. Une grille large défile dans son cadre.

**Le code** :
- `Separateur.tsx` (Pointer Events, clavier, `role="separator"`) change l'état `disposition` d'`Editeur.tsx`, qui règle la grille de la page (`gridTemplateColumns`) et la hauteur du JSON ; `disposition.ts` la range dans le stockage du navigateur, **hors** du document ;
- le panneau lit `presentation` dans le métamodèle (`liste`, `option`, `tableau`) et affiche `EditeurListe` ou `EditeurTableau` (`EditeursDonnees.tsx`). Les conversions texte ↔ liste ↔ grille sont des fonctions pures (`outils-donnees.ts`) ;
- la valeur stockée reste un **texte** (une option par ligne ; cellules séparées par `;`) : le rendu, les schémas et les générateurs n'ont pas changé ;
- la grille envoie **une** commande `modifier-proprietes` avec `entetes` et `lignes` : un seul Ctrl+Z.

Détails : [phase 12](../12-phase-12-ergonomie/00-objectifs-et-bilan.md).

---

## F26 — Téléverser et cadrer une image

**Ce que voit l'utilisateur** : dans le panneau d'une Image ou d'un Avatar, « ⤒ Téléverser une image… » (ou un fichier lâché sur le champ, ou sur l'image dans le canevas) ; une grande photo est réduite à 1 600 px ; la section « Cadrage » montre l'image entière : un clic ou un glisser choisit le point qui reste visible, le curseur règle le zoom. Le panneau JSON abrège les images ; si le navigateur ne peut plus enregistrer le document, un message `STOCKAGE_PLEIN` prévient.

**Le code** :
- le modèle range l'image dans sa propriété, en adresse `data:` (`presentation: 'image'`) ; le cadrage est fait de trois nombres facultatifs (`cadrageX`, `cadrageY`, `zoom`) ;
- `preparer-image.ts` lit et réduit le fichier ; `EditeursImage.tsx` (`ChampImage`, `EditeurCadrage`) ; `Canevas` reçoit les fichiers lâchés ;
- rendu : un cadre `overflow: hidden` et un `img` avec `object-position` et `transform: scale` ;
- export : `extraireImages` (rendu-web) remplace chaque adresse `data:` par un fichier `src/assets/image-N.ext`, importé par la page (`src={image1}`, `:src="image1"`).

Détails : [phase 13](../13-phase-13-images/00-objectifs-et-bilan.md).

---

## F27 — Mettre en forme le texte

**Ce que voit l'utilisateur** : pour un Texte, un Titre, un Lien, un Bouton ou un Badge, une section « Mise en forme du texte » : les boutons **G I S ab** (gras, italique, souligné, barré), la police, la taille, la couleur du texte, l'interligne, l'espacement des lettres et la casse. Dans le contenu d'un Texte, on sélectionne des mots puis G, I, S, ab (ou Ctrl+B, Ctrl+I, Ctrl+U) : seul ce passage est mis en forme.

**Le code** :
- noyau : `typographie()` ajoute le groupe aux composants de `TYPOGRAPHIE` ; un booléen avec `bouton` s'affiche en bouton bascule ; le contenu du Texte a `presentation: 'texte-riche'` ;
- rendu-web : `styleTypographie` (après la règle, seulement ce qui change) ; `analyserTexteRiche` découpe le texte en passages, `elementDePassage` en fait `strong`, `em`, `u`, `s` ;
- éditeur : `BarreMiseEnForme`, `ChampTexteRiche` ; `basculerMarque` (fonction pure) entoure ou libère la sélection.

Détails : [phase 15](../15-phase-15-mise-en-forme-du-texte/00-objectifs-et-bilan.md).

---

## F28 — Les formes

**Ce que voit l'utilisateur** : une rubrique « Formes » dans la palette (« + Forme », « + Cercle », « + Étoile »…). Dans le panneau, la forme se choisit sur une grille d'aperçus (26 formes) ; on règle le remplissage (uni, dégradé linéaire, radial, conique), le contour, l'ombre, la rotation, l'opacité et un texte centré.

**Le code** :
- noyau : composant `Forme`, `NOMS_FORMES`, variantes ; pas de « fond » commun ;
- rendu-web : `DESSINS_FORMES` (un `clip-path` par forme, en pourcentages) ; la règle produit un cadre (contour en `drop-shadow`, rotation, opacité) et la forme découpée ;
- éditeur : `ChoixForme` (aperçus découpés par le même dessin).

Détails : [phase 16](../16-phase-16-formes/00-objectifs-et-bilan.md).

---

## F29 — La logique : variables, liaisons, actions

**Ce que voit l'utilisateur** : « + Variable » (barre des pages) crée une variable (nom, type, valeur de départ). Un texte peut l'afficher (« Insérer une variable » → `{{ nom }}`). Un bouton a une section « Au clic » : une ligne par action (« Modifier une variable », « Afficher une notification »). En aperçu, les clics font évoluer l'état ; en édition, on voit les valeurs de départ.

**Le code** :
- noyau : `expressions.ts` (langage), `logique.ts` (variables, R11), validation et commandes ;
- rendu-web : `texteLie` et `actions` dans la représentation intermédiaire ; `logique-js.ts` (traduction en JavaScript, aides communes) ;
- générateurs : `src/logique.js`, `Notifications` ;
- éditeur : `logique-canevas.ts` (interprète), `EditeursLogique.tsx`.

Détails : [phase 18](../18-phase-18-logique-variables-actions/00-objectifs-et-bilan.md).

---

## F30 — Formulaires reliés, affichage conditionnel, modale, onglets

**Ce que voit l'utilisateur** : un champ a « Relié à la variable » ; tout élément a « Visible si » (section Logique) ; la rubrique Conteneurs propose une **Modale** (ouverte par une variable booléenne, fermée par ✕) et des **Onglets** (reliés à une variable ; l'enfant n° i est le contenu de l'onglet n° i). En édition, un élément caché est estompé ; une modale fermée apparaît quand on la sélectionne.

**Le code** : `lieA`, `visibleSi`, Modale, Onglets (noyau) ; `champLie`, `visibleSi`, `styleSi`, `visibiliteEnfants` (représentation intermédiaire) ; React : champs contrôlés, `cond ? (…) : null`, styles étalés ; Vue : `v-model`, `v-if`, `:style` (en dernier).

Détails : [phase 19](../19-phase-19-logique-formulaires-modale-onglets/00-objectifs-et-bilan.md).

---

## F31 — Listes répétées et données

**Ce que voit l'utilisateur** : une variable de type liste ; un conteneur avec « Répéter pour » (ses enfants sont un modèle, où `element` et `index` désignent l'élément courant) ; un tableau avec « Données ». Des actions modifient la liste : `ajouter(…)`, `sans(liste, index)`.

**Le code** : `repeterPour`, `donnees`, objets et fonctions de liste (noyau, R11 avec noms locaux) ; `repeter` dans la représentation intermédiaire ; React `.map` + Fragment, Vue `<template v-for>` ; canevas : un contexte par élément.

Détails : [phase 20](../20-phase-20-listes-repetees/00-objectifs-et-bilan.md).

---

## F32 — Appeler une API

**Ce que voit l'utilisateur** : « + Requête » (méthode, adresse avec `{{ … }}`, corps, variable de la réponse, « extraire », variables « en cours » et « erreur ») ; l'action « Appeler une requête » ; la section « Au chargement de la page ». En aperçu, les requêtes partent vraiment.

**Le code** : `Requete`, action `appeler`, `auChargement` (noyau, R11) ; `requetesJs`, `APPELS_JS`, `L.suite` (rendu-web) ; `useEffect` / `onMounted` (générateurs) ; interprète asynchrone et `appelerRequete` avec réseau injecté (éditeur).

Détails : [phase 21](../21-phase-21-api/00-objectifs-et-bilan.md).
