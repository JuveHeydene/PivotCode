# 05 — Journal de bord de la phase 8

> Nuit du 29 au 30 octobre 2026. Problèmes numérotés `P8-xx`. Aucune nouvelle bibliothèque.

## 1. Chronologie

1. **Métamodèle** : `enfantsPermis`, `parentsPermis`, `enfantPermis`, `racinePermise` ; type `reference` ; `unique`, `motif` ; vérification des noms cités dans le catalogue ; Application et Page ; `versPage` sur le Bouton et le Lien ; document initial à deux nœuds.
2. **Validation** (R3 bis, R6 bis, R9, R10) et **commandes** (imbrication, références, unicité, vidage à la suppression). 14 tests anciens échouent, comme prévu (P8-01).
3. **Tests** : 12 tests dédiés ; tests par propriétés : document de départ à deux pages, puis **mesure** (P8-02).
4. `pagesDuDocument`, `pageDuNoeud`.
5. **Rendu** : règles Page et Application, `navigation`, contexte, `arbreWebPage`, document « site » ; un test de la vitrine à préciser (P8-08).
6. **Générateurs** React et Vue à plusieurs pages ; anciennes sorties inchangées ; une expression régulière de test trop stricte (Vue : balise longue sur plusieurs lignes).
7. **Schémas** : motif, références, imbrication exacte en imbriqué ; cohérence sur le site.
8. **Éditeur** : barre des pages, page courante, palette, panneau, aperçu qui navigue. En écrivant un test, découverte d'un problème de saisie (P8-03). Deux erreurs dans mes tests (P8-07).
9. **Recette Chrome** : 4 scénarios ajoutés ; les anciens scénarios supposaient une racine sans pages (P8-04) ; barre d'outils trop longue (P8-05). 34/34.
10. **Recette d'export** : navigation dans les applications générées ; une mesure faite trop tôt (P8-06). 41/41.
11. Vérification complète, documentation, commit.

## 2. Problèmes rencontrés et corrections

### P8-01 — 14 tests du noyau échouent, comme prévu
- **Cause** : le document initial contient maintenant **deux** nœuds (Application, Page), et une Application **refuse** tout ce qui n'est pas une page. Les tests qui ajoutaient un Texte « dans la racine » sont refusés (`ENFANT_NON_PERMIS`) : c'est exactement la nouvelle règle.
- **Correction** : ces tests ajoutent dans la **page** (`pageDe(document)`) ; les identifiants attendus sont décalés (`n3` au lieu de `n2`).

### P8-02 — Les tests aléatoires n'exerçaient ni l'unicité ni les références valides
- **Constat** (mesure, D67) : `VALEUR_EN_DOUBLE` n'apparaissait **jamais**. Les ajouts de Page recevaient presque toujours une position x / y (refusée dans une Application) avant d'atteindre la vérification des chemins. Et aucune commande ne posait une référence.
- **Correction** : deux intentions de plus : « nouvelle page » (chemin pris dans un **petit** ensemble, donc souvent déjà pris) et « lier » (un bouton vers un nœud au hasard). Le document de départ a deux pages et un bouton qui mène de l'une à l'autre.
- **Résultat** : 98 chemins en double refusés, 120 pages ajoutées, 41 liens valides, 202 références invalides refusées, 22 références vidées par une suppression.

### P8-03 — On ne pouvait pas taper un nouveau chemin
- **Découverte** : en écrivant le test « chemin déjà pris », j'ai voulu effacer le champ puis taper. Effacer donne « », une forme refusée : le champ, relié directement au modèle, **revenait** à « /contact », et la frappe suivante s'ajoutait à l'ancien texte.
- **Cause** : toute contrainte sur la valeur **finale** bloque les valeurs **intermédiaires** de la saisie.
- **Correction** : un champ texte à **brouillon** (D114). Deux tests d'interface et un scénario Chrome (P8-4) le vérifient.
- **Leçon** : chaque nouvelle contrainte du métamodèle doit être essayée **à la main**, comme un utilisateur la rencontrera, et pas seulement par des commandes isolées.

### P8-04 — Les anciens scénarios Chrome supposaient une racine sans pages
- **Symptômes** : 9 scénarios des phases 1, 5, 6 et 7 échouent (« un seul nœud attendu », éléments introuvables).
- **Cause** : ils prenaient « le premier enfant de la racine » pour l'élément ajouté ; c'est maintenant la page.
- **Correction** : une fonction `pageDe(doc)` dans la recette ; S0 vérifie l'Application et sa page.

### P8-05 — La barre d'outils sur deux lignes
- **Constat** sur une capture : avec « Charger le site », « ⤓ JSON Schema » passait à la ligne.
- **Correction** : boutons de la barre plus compacts.

### P8-06 — La recette d'export mesurait une page détachée
- **Symptôme** : `[site] React : navigation vers /contact — 404 écart(s)`, avec des styles **vides** côté application générée.
- **Cause** : un lien `href="#/contact"` change l'adresse **immédiatement** ; React ne réaffiche la page qu'après l'événement `hashchange`. La recette lisait la page **avant** ce rendu : un élément retiré du document, sans style calculé.
- **Correction** : attendre deux images (`requestAnimationFrame`) avant de mesurer. **Ce n'était pas un défaut du code généré**, mais de la recette.

### P8-07 — Deux erreurs dans mes tests
- Le libellé d'une propriété obligatoire se termine par « * » : `getByLabelText('Chemin (adresse)')` ne le trouvait pas ; il faut une expression régulière.
- `exact` n'existe pas dans les options `getByRole` de Testing Library (c'est une option de Playwright).

### P8-08 — « La vitrine utilise tout le catalogue » n'était plus vrai
- **Cause** : le catalogue contient maintenant Application et Page, qui ne sont pas dans la palette.
- **Correction** : la vitrine utilise les **23 composants de la palette** (ceux sans parent imposé).
