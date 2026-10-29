# 04 — Registre des décisions de la phase 8 (D104 à D116)

> Format ADR : contexte, décision, alternatives écartées, arguments. La phase 7 s'arrête à D103.

## Récapitulatif

| N° | Décision |
|---|---|
| D104 | Une page est un **nœud** : racine Application, enfants Pages ; aucune migration |
| D105 | Règles d'imbrication dans le catalogue : `enfantsPermis`, `parentsPermis` ; R3 bis, R6 bis |
| D106 | Type de propriété **référence** (avec sa cible) ; règle R9 |
| D107 | Supprimer une page **vide** les références vers elle (`ON DELETE SET NULL`) |
| D108 | `unique` (R10) et `motif` sur les propriétés texte ; le chemin d'une page |
| D109 | Une page place ses enfants librement ; un nouveau document = Application + page « Accueil » (révise D83) |
| D110 | Navigation générée par l'**adresse** (`#/chemin`), sans bibliothèque ; première page = accueil |
| D111 | Représentation intermédiaire : champ `navigation`, contexte de rendu, `arbreWebPage` |
| D112 | Éditeur : barre des pages, page courante, palette sans Application ni Page |
| D113 | En aperçu, la navigation change la page de l'éditeur ; en édition, elle ne fait rien |
| D114 | Champ texte à **brouillon** dans le panneau |
| D115 | Schémas : `pattern` ; imbrication exacte en imbriqué ; références et unicité inexprimables |
| D116 | Recette de parité **avec navigation** (clics réels, bouton « précédent ») |

---

### D104 — Une page est un nœud
- **Contexte** : il faut plusieurs pages, sans perdre ce qui a été construit.
- **Décision** : un composant **Application** (la racine) contient des composants **Page**. Le document garde sa forme (`{ versionMetamodele: 1, racineId, noeuds }`).
- **Alternatives** : (a) un document `versionMetamodele: 2` avec un champ `pages: [{ racineId, chemin }]`, ce qui demande une migration, une seconde notion d'arbre, et de revoir commandes, schémas, format imbriqué et éditeur ; (b) un document par page, ce qui fait perdre les références entre pages et l'annulation commune.
- **Arguments** : arbre, commandes, annuler, glisser-déposer (réordonner les pages dans l'arbre), format imbriqué et validation fonctionnent **tels quels**. Les anciens documents restent valides : ce sont des documents d'une page.

### D105 — Les règles d'imbrication dans le catalogue
- **Décision** : `enfantsPermis` (les seuls enfants acceptés) et `parentsPermis` (les seuls parents possibles ; `[]` = racine seulement). Une fonction `enfantPermis(parent, enfant)` combine `accepteEnfants` et ces deux listes. Nouvelles règles **R3 bis** (`RACINE_NON_PERMISE`) et **R6 bis** (`ENFANT_NON_PERMIS`), appliquées par la validation, les commandes, le glisser-déposer, la palette et les schémas.
- **Alternative** : des règles écrites en dur pour « Application » et « Page ». Les autres outils (palette, schémas) ne sauraient pas les lire.
- **Arguments** : une notion **générale** du métamodèle (comme les `<li>` d'un `<ul>` en HTML, ou les contraintes de composition des métamodèles UML) ; une future « Ligne de tableau » ou un « Onglet » s'en serviront.

### D106 — Le type de propriété « référence »
- **Décision** : `{ type: 'reference', cible: 'Page', defaut: '' }` : la valeur est l'identifiant d'un nœud du composant `cible`, ou `''`. Règle **R9** (`REFERENCE_INVALIDE`).
- **Alternatives** : (a) une propriété texte contenant le **chemin** (« /contact ») : renommer un chemin casserait tous les boutons, sans que rien ne le signale ; (b) un type `page` particulier, moins général.
- **Arguments** : l'identifiant est **stable**, et le chemin peut changer librement : le rendu le retrouve au moment de générer (`cheminDePage`). C'est le principe d'une clé étrangère.

### D107 — Supprimer une page vide les références
- **Décision** : `supprimer-noeud` met à `''` toute propriété `reference` qui visait un nœud supprimé, et émet `propriete-modifiee`.
- **Alternatives** : refuser (`RESTRICT`) ou supprimer aussi les boutons (`CASCADE`). Voir [03 §3](03-theorie-imbrication-references-unicite.md).
- **Arguments** : document toujours valide, rien de perdu, un seul Ctrl+Z.

### D108 — Valeurs uniques et forme imposée
- **Décision** : une propriété texte peut être `unique` (parmi les nœuds du même composant, **R10**, `VALEUR_EN_DOUBLE`) et avoir un `motif` (expression régulière, vérifiée par `verifierValeur`). Le **chemin** d'une page : `^/[a-z0-9/-]*$`, unique.
- **Alternative** : générer les chemins automatiquement à partir des titres, sans les laisser modifier. Moins de liberté, et les adresses ne seraient pas choisies par l'auteur.
- **Arguments** : un chemin est une **adresse** : deux pages au même chemin rendraient la navigation ambiguë. La forme imposée garantit des adresses valides dans une URL.

### D109 — La page place librement ; le nouveau document (révise D83)
- **Décision** : une Page **attache** x, y et la taille du cadre à ses enfants, comme une Zone libre. Un nouveau document est une Application avec une page « Accueil » (chemin « / ») ; `COMPOSANT_RACINE = 'Application'`.
- **Alternative** : une page en flux, qui contiendrait une Zone libre. Un niveau de plus dans l'arbre, et une étape de plus pour l'utilisateur.
- **Arguments** : on garde l'expérience de la phase 5 (on pose les éléments où l'on veut), et une page peut toujours contenir une Colonne ou une Grille.

### D110 — La navigation par l'adresse, sans bibliothèque
- **Décision** : `#/chemin`. React : `useState` + `hashchange`, une fonction `PageN` par page, un `switch`. Vue : `ref` + `hashchange`, une chaîne `v-if`. Bouton : `naviguer('/…')` ; lien : `href="#/…"`. La première page est la page d'accueil, et la page par défaut pour un chemin inconnu.
- **Alternatives** : (a) React Router et Vue Router, qui ajoutent une dépendance et une version à suivre dans chaque projet généré, et du code plus long ; (b) l'API History (`/contact` sans `#`), qui demande que le **serveur** renvoie `index.html` pour toutes les adresses, donc une configuration de plus pour l'utilisateur ; (c) un simple état sans adresse, ce qui casse le bouton « précédent » et les favoris.
- **Arguments** : zéro dépendance, fonctionne sur n'importe quel hébergement statique, « précédent » et favoris fonctionnent. Les routeurs pourront venir plus tard, comme option du générateur.

### D111 — Navigation dans la représentation intermédiaire
- **Décision** : `ElementWeb.navigation` (un chemin) ; `ContexteRendu.cheminDePage` passé aux règles ; `arbreWebPage` pour traduire une page.
- **Arguments** : les règles restent indépendantes de la cible ; chaque cible écrit la navigation à sa façon (D39, D86).

### D112 — L'éditeur à plusieurs pages
- **Décision** : barre d'onglets ; page courante = page de la sélection, sinon page choisie, sinon première ; « + Page » (« Page N », « /page-N ») ; la palette ajoute dans la page courante et n'affiche pas Application ni Page ; la dernière page ne se supprime pas ; liste des pages pour une référence ; « Charger le site ».
- **Alternative** : un panneau « Pages » séparé, ou des pages seulement dans l'arbre. Les onglets montrent toujours **où** l'on est.

### D113 — Aperçu : on navigue ; édition : on sélectionne
- **Décision** : en aperçu, cliquer un bouton ou un lien vers une page affiche cette page dans l'éditeur (son adresse ne change pas) ; en édition, le clic sélectionne (D88).

### D114 — Le champ texte à brouillon
- **Contexte** : P8-03 : impossible de taper un nouveau chemin.
- **Décision** : `ChampTexte` garde un brouillon, envoie la commande à chaque frappe, garde le brouillon affiché si elle est refusée, et reprend la valeur du modèle en quittant le champ.
- **Alternative** : n'envoyer la commande qu'en quittant le champ. On perdrait la mise à jour en direct du canevas et du JSON, qui est le principe de l'éditeur depuis la phase 1.
- **Arguments** : le modèle n'est jamais invalide, et la saisie est libre. Même idée que `ChampNombre` (D20).

### D115 — JSON Schema
- **Décision** : `pattern` pour le motif ; une référence est une chaîne (avec sa description) ; en imbriqué, `Racine` (sans Page) et `Noeud_dans_Application` (seulement des Pages), donc une imbrication **exacte**. À plat, aucune des trois nouvelles règles n'est exprimable.
- **Preuve** : tests des deux formats ; cohérence sur 1 000 corruptions du site (684 / 111 / 205 / 0).

### D116 — La parité avec navigation
- **Décision** : la recette d'export charge le site, compare la page d'accueil, puis **clique** (bouton, lien) dans le canevas en aperçu **et** dans les applications générées, et compare chaque page atteinte ; elle vérifie aussi le bouton « précédent ».
- **Arguments** : la navigation est un **comportement**. Seul un vrai navigateur, avec de vrais clics, prouve qu'elle est la même partout.
