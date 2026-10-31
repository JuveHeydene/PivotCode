# Phase 18 — La logique (1) : variables, liaisons, actions

| | |
|---|---|
| **Période** | 30 octobre 2026 |
| **Origine** | Décision de l'auteur, sur ma recommandation : « la suite, c'est la logique, puis les API ; arrête-toi quand il faut commencer l'IA. » La logique applicative minimale fait partie du **socle obligatoire** du projet ([objectifs](../00-analyse-et-conception/00-objectifs-du-projet.md)) ; c'était le seul élément du socle qui manquait. |
| **Révise** | Le plan (la logique passe avant les plugins) ; phase 5 (D90 : tout texte s'affichait tel quel) ; phase 10 (le métamodèle passe en **version 3**) |
| **Première décision** | D162 |
| **Suite** | Phase 19 : formulaires reliés, affichage conditionnel, Modale, Onglets ; phase 20 : listes répétées ; phase 21 : API |

## 1. Ce que l'on peut faire maintenant

Une application **réagit**. Un exemple, construit entièrement à la souris (recette P18-1) :
1. « **+ Variable** » (barre des pages) : une variable `clics`, de type nombre, valeur de départ 0 ;
2. un Texte « Clics : », puis « **Insérer une variable** » → `Clics : {{ clics }}` ;
3. un Bouton « Cliquer », section « **Au clic** » :
   - action 1 : *Modifier une variable* `clics` = `clics + 1` ;
   - action 2 : *Afficher une notification* `"Clic n° " + clics` ;
4. « 👁 Aperçu » : chaque clic augmente le texte, et une notification apparaît en bas à droite.

Le code React et Vue exporté fait exactement la même chose (recette d'export : deux clics dans le canevas, puis dans les deux applications générées, même page ensuite, même notification).

| Notion | Où | Exemple |
|---|---|---|
| **Variable** | Un nœud de l'application (comme une page), visible dans l'arbre | `prenom` (texte) = `Awa` ; `visites` (nombre) = `0` ; `panier` (liste) = `[{"nom": "Pain"}]` |
| **Liaison** | Dans les textes : Texte, Titre, Lien, Bouton, Badge, texte d'une Forme | `Bonjour **{{ prenom }}**, vous avez compté {{ visites }} fois.` |
| **Expression** | Dans les liaisons et les actions | `visites + 1`, `"Merci " + prenom`, `age >= 18 ? "majeur" : "mineur"`, `longueur(panier)` |
| **Action** | « Au clic » d'un bouton, une par ligne, puis la navigation | `définir visites = visites + 1` ; `notifier "Merci " + prenom + " !"` |

## 2. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | Des **variables** d'application, typées, avec une valeur de départ | ✅ | Composant `Variable` (D163) ; tests (types, valeurs, nom réservé) ; « + Variable » |
| O2 | Un **langage d'expressions** sûr | ✅ | Analyse, évaluation, 9 fonctions, erreurs lisibles (D164) ; 13 tests |
| O3 | Des **liaisons** dans les textes, qui suivent les variables | ✅ | `{{ … }}` (D165) ; canevas : valeurs de départ en édition, état vivant en aperçu |
| O4 | Des **actions** au clic : modifier une variable, notifier | ✅ | D166 ; éditeur d'actions sans syntaxe à écrire ; recette P18-1 |
| O5 | Une logique **toujours correcte** dans le modèle | ✅ | Règle **R11** (D167) : expression fausse, variable inconnue refusées ; variable utilisée non supprimable |
| O6 | Le **code généré** a exactement la même logique | ✅ | `src/logique.js` (D168) ; **22 expressions exécutées** en JavaScript et comparées à l'interprète du noyau ; recette d'export **58/58** |
| O7 | Les anciens documents gardent leur sens | ✅ | **Version 3** et migration : un « {{ » ancien est échappé (D165) ; tests |
| O8 | Aucune régression | ✅ | 597 tests ; recette Chrome 46/46 |

**Chiffres** : **597 tests** (544 avant) ; recette Chrome **46/46** ; recette d'export **58/58** ; 9 décisions (D162 à D170) ; 6 problèmes (P18-01 à P18-06).

## 3. À retenir en 5 phrases
1. Une **variable est un nœud** de l'application, comme une page (phase 8) : pas de nouvelle forme de document. L'unicité du nom, l'historique, le format imbriqué et les schémas fonctionnent sans changement.
2. Le langage d'expressions est **le nôtre**, petit et **sûr** : le noyau l'analyse et le valide, l'éditeur l'**interprète**, les générateurs le **traduisent** en JavaScript. Aucun `eval`, aucune chaîne exécutée telle quelle.
3. Une même sémantique a donc **deux implémentations** : l'interprète du noyau et le code généré. Un test exécute le JavaScript produit et le compare à l'interprète, expression par expression.
4. Donner un sens nouveau à `{{` change le sens d'anciens textes : il faut une **version 3** du métamodèle et une **migration**, qui échappe les `{{` existants.
5. La logique reste du **texte dans le modèle** (liaisons, lignes d'actions), comme les listes et les tableaux de la phase 12 ; le panneau en montre une **structure** (insérer une variable, une ligne par action).

## 4. Décisions

### D162 — La logique avant les plugins (révise le plan)
- **Décision** : phases 18 à 20 : la logique ; phase 21 : les API ; puis l'agent IA (modèles à choisir avec l'auteur) ; les plugins ensuite.
- **Arguments** : la « logique applicative minimale » est dans le **socle obligatoire** ; la contribution principale en IA (OG4 : connecter un composant à une API) a besoin de variables, d'actions et d'appels d'API ; les plugins (OG6) sont une « perspective ».

### D163 — Une variable est un nœud non visuel de l'application
- **Décision** : composant `Variable` (catégorie application, `parentsPermis: ['Application']`, `nonVisuel: true`) avec `nom` (forme d'identifiant, **unique**), `type` (texte, nombre, booléen, liste) et `valeur` de départ (un texte, lu selon le type : `3,5`, `vrai`, une liste en JSON). L'Application accepte des pages **et** des variables. Le rendu ignore les composants non visuels ; ils n'ont ni taille ni rotation.
- **Alternative** : un champ `variables` au niveau du document. Ce serait une nouvelle forme de document, avec ses commandes, son historique, ses schémas et son format imbriqué à écrire.
- **Arguments** : tout ce qui existe pour les nœuds sert tel quel. Le même principe a servi pour les pages (D104).

### D164 — Un langage d'expressions propre, sûr
- **Décision** : `expressions.ts` (noyau), écrit à la main par descente récursive :
  - nombres, textes, `vrai` / `faux` / `nul`, variables ;
  - membres `a.b` et indices `a[0]` ;
  - listes `[…]` ;
  - opérateurs `+ - * / %`, `== != < <= > >=`, `&& || !`, `? :` ;
  - fonctions `longueur`, `majuscules`, `minuscules`, `arrondi`, `nombre`, `texte`, `contient`, `joindre`, `somme`.
- **Sémantique** :
  - `+` additionne deux nombres, sinon met les textes bout à bout ;
  - la lecture d'un membre absent vaut nul ;
  - `afficher` écrit nul comme vide, une liste avec des virgules, un booléen « vrai » / « faux ».
- **Alternatives** :
  - **JavaScript** tel quel, avec `eval` : dangereux, propre à une seule cible, impossible à valider ;
  - un langage existant, par exemple CEL, prévu au lot P0 : une bibliothèque de plus, et un langage plus large que le besoin.
- **Arguments** : un langage **petit** se valide entièrement (R11) et se traduit vers n'importe quelle cible. Des messages d'erreur en français (« texte non fermé », « fonction inconnue ») ; des mots-clés lisibles.

### D165 — Les liaisons `{{ … }}` ; version 3 et migration
- **Décision** :
  - une propriété texte peut déclarer `liaison: true` : Texte, Titre, Lien, Bouton, Badge, texte d'une Forme. `{{ expression }}` y est remplacé par sa valeur, et `\{{` affiche « {{ » ;
  - dans un texte riche (phase 15), une liaison est **opaque** : le `*` de `{{ prix * 2 }}` n'est pas de l'italique ;
  - dans la représentation intermédiaire, un texte lié devient `texteLie` (parties fixes et expressions).
- **Pourquoi une version 3** : avant, « {{ » était du texte ordinaire. La démo elle-même contenait `{{ x }}` pour tester l'échappement Vue (P18-01). La migration v2 → v3 échappe les `{{` des textes à liaisons ; un document v1 passe par v2 puis v3 ; le format imbriqué accepte et migre aussi la version 2.

### D166 — Les actions : une par ligne, éditées sans syntaxe
- **Décision** : propriété `actions` du Bouton (`presentation: 'actions'`), texte de lignes `définir variable = expression` et `notifier expression` (les commentaires `#` sont permis). Les actions s'exécutent **dans l'ordre**, chacune voyant l'effet de la précédente, **puis** la navigation (`versPage`). Le panneau montre une ligne par action : un choix « Modifier une variable » ou « Afficher une notification », la variable, l'expression, ↑ ↓ ✕.
- **Argument** : même principe que D132. La valeur reste lisible dans le JSON et dans le format imbriqué ; l'interface évite d'apprendre la syntaxe.

### D167 — R11 : une logique toujours correcte ; une variable utilisée ne se supprime pas
- **Décision** : `verifierLogique` (noyau) vérifie que chaque liaison et chaque action s'analyse et ne cite que des variables existantes, que chaque variable a un nom non réservé et une valeur conforme à son type. Elle est appliquée par `validerDocument` et **après chaque commande**. Supprimer ou renommer une variable encore utilisée est refusé (`VARIABLE_UTILISEE`, avec la liste des nœuds qui l'utilisent).
- **Différence avec les pages (D107)** : supprimer une page **vide** les références vers elle (`ON DELETE SET NULL`). Une expression, elle, ne peut pas être « vidée » sans perdre son sens (`visites + 1` sans `visites` ?). On refuse donc, comme `ON DELETE RESTRICT`.
- **Dans le panneau** : une expression en cours de frappe est refusée avec son message ; le brouillon reste (D114).

### D168 — Le code généré : un petit magasin d'état, des aides communes
- **Décision** :
  - **React** : `src/logique.js` contient un magasin sans bibliothèque (`etat`, `definir`, `useEtat` par `useSyncExternalStore`, `etatActuel`), les notifications et les aides ;
  - **Vue** : un objet `reactive`, `definir`, les notifications et les aides ;
  - les aides du langage (`afficher`, `plus`, `lire`, `nb`, `fn`) sont écrites **une seule fois** (`AIDES_LOGIQUE_JS`, rendu-web) ;
  - `versJs` traduit une expression en appels lisibles : `L.plus(etat.visites, 1)` ;
  - une page importe `* as L` seulement si elle a de la logique ; un document sans logique produit **exactement** le même code qu'avant.
- **Alternatives** :
  - une bibliothèque d'état (Redux, Pinia) : une dépendance de plus pour quelques variables ;
  - embarquer l'interprète et évaluer les textes à l'exécution : du code généré illisible, et une dépendance au noyau.
- **Preuve de la sémantique** : `logique-js.test.ts` exécute les aides et le code produit (22 expressions) et compare aux résultats du noyau. Il a trouvé une différence : une variable **inconnue** vaut `null` pour le noyau et `undefined` en JavaScript. Elle ne peut pas atteindre le générateur (R11 la refuse avant) ; un test le montre.

### D169 — Les notifications
- **Décision** : un message éphémère (4 s), en bas à droite, empilé ; même style pour le canevas et le code généré (`STYLE_NOTIFICATION`, rendu-web). Composant `Notifications` (React, Vue), affiché par `App` au-dessus des pages.

### D170 — Le canevas : valeurs de départ en édition, état vivant en aperçu
- **Décision** : en édition, une liaison montre la valeur de **départ** des variables, donc ce que verra l'utilisateur à l'ouverture. En aperçu, un clic exécute ses actions (même interprète, `executerActions`), et les notifications s'affichent dans le canevas. Chaque passage en aperçu repart des valeurs de départ.
- **Argument** : l'aperçu est un **essai** de l'application, il ne modifie pas le modèle. Changer une variable en aperçu ne change pas sa valeur de départ.

## 5. Problèmes

- **P18-01 — Un texte ancien devenait une expression.** La démo de la phase 2 contient `{{ x }}`, écrit pour vérifier l'échappement dans le code Vue. Avec les liaisons, il désignait une variable inexistante : la démo devenait **invalide**. Cela aurait été le cas de tout document d'un utilisateur. Correction : D165 (échappement, version 3, migration), et la démo s'écrit `\{{ x }}`.
- **P18-02 — Le passage à la version 3.** 45 occurrences de `versionMetamodele: 2` remplacées automatiquement. Pour éviter P10-01, les tests de « mauvaise version » ont d'abord été passés de 3 à 4. Les tests aléatoires ont signalé deux suites oubliées :
  - un document imbriqué v2, migré par l'import mais refusé par le schéma, était compté comme une contradiction. Il est maintenant compté comme « migré par l'import », comme la v1 ;
  - la propriété 3 tirait ses versions entre 0 et **2** : elle ne produisait plus jamais de version valide, et sa catégorie « les deux acceptent » tombait sous le seuil (44 pour 50). Une première tentative (augmenter le nombre d'essais) ne changeait rien ; la vraie cause était la **plage**, portée à 0–3.
- **P18-03 — `null` contre `undefined`.** Le test d'équivalence a montré qu'une variable inconnue n'a pas la même valeur dans les deux implémentations ; voir D168.
- **P18-04 — Le brouillon de l'éditeur d'actions s'effaçait.** En tapant `variable1 * 2`, l'état intermédiaire `variable1 *` est refusé par R11 ; l'éditeur relisait alors le modèle (inchangé) et **effaçait** la frappe. Le test d'interface l'a trouvé. Correction : relire le modèle seulement s'il a changé **ailleurs** (annuler, JSON), c'est-à-dire si sa valeur diffère du texte du brouillon.
- **P18-05 — Tests mis à jour** (comportements voulus) : le catalogue a 27 composants ; un Bouton a `actions: ''` ; une Variable n'a ni taille ni règle de rendu ; la version actuelle est 3 ; dans un test, `{{ age }` (sans la seconde accolade) est du texte accepté, et c'était l'attente du test qui était fausse.
- **P18-06 — Recette** : le champ « Nom » d'une variable est obligatoire, et son libellé est « Nom * » : recherche par expression régulière (déjà vu en P8-07).

## 6. Tests et fichiers

| Paquet | Tests |
|---|---|
| `noyau` (`logique.test.ts`, nouveau, +13 ; migration +3) | Expressions : priorités, textes, logique, membres, fonctions, erreurs ; liaisons ; actions ; valeurs de départ ; site logique valide ; R11 (5 cas) ; commandes : liaison fausse, variable utilisée (suppression, renommage), variable libre ; une variable n'est pas dans une page ; migration v2 → v3 et v1 → v3 |
| `rendu-web` (`logique-js.test.ts`, nouveau, +26) | 22 expressions exécutées en JavaScript = noyau ; `afficher` ; variable inconnue refusée par R11 ; code lisible ; actions et état de départ |
| `generateur-react`, `generateur-vue` (+3 chacun) | `logique.js`, Notifications, App ; liaisons et clics dans les pages ; pas de logique = code inchangé |
| `editeur` (+2 outils, +3 interface) | Texte lié affiché ; actions enchaînées ; le site en aperçu (deux clics, notifications, retour à l'édition) ; « + Variable », insérer une variable, éditeur d'actions ; expression refusée, variable utilisée |

**Recette Chrome P18-1** : un compteur construit à la souris, des actions vérifiées dans le modèle, trois clics en aperçu (« Clics : 3 », notification « Clic n° 3 ») ; captures 45 et 46.

**Recette d'export** : le site a deux variables, un texte lié (dans un passage en gras) et un bouton « Compter ». Deux clics dans le canevas, puis dans chaque application générée : **parité après les clics** et notification « Merci Awa ! », en React et en Vue (**58/58**).

Fichiers :
- **noyau** : `expressions.ts` (**nouveau**), `logique.ts` (**nouveau**), `composant.ts` (`liaison`, `actions`, `nonVisuel`), `composants-base.ts` (Variable, liaisons, actions), `validation.ts` (R11), `commandes.ts` (R11 après chaque commande, `VARIABLE_UTILISEE`), `migration.ts` (v3), `erreur.ts` ;
- **rendu-web** : `logique-js.ts` (**nouveau**), `element-web.ts` (`texteLie`, `actions`), `regles.ts`, `texte-riche.ts`, `arbre-web.ts`, `document-site.ts`, `document-demonstration.ts` ;
- **générateurs** : `jsx.ts`, `template.ts`, `generer.ts` (React et Vue) ;
- **format imbriqué** : accepte et migre la version 2 ;
- **éditeur** : `logique-canevas.ts`, `outils-logique.ts`, `composants/EditeursLogique.tsx` (**nouveaux**), `Canevas.tsx`, `PanneauProprietes.tsx`, `BarrePages.tsx`, `Editeur.tsx`, `editeur.css` ;
- recettes.

Captures :
- [captures/45-p18-actions.png](captures/45-p18-actions.png) : l'éditeur d'actions ;
- [captures/46-p18-apercu.png](captures/46-p18-apercu.png) : l'aperçu après trois clics, avec les notifications.

## 7. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 18 | Révisé en | Lien |
|---|---|---|
| Actions seulement sur un Bouton ; textes seulement | Phase 19 (**D171 à D175**) : champs reliés, « visible si » commun, actions sur des sous-éléments (« ✕ », onglets), styles conditionnels | [phase 19](../19-phase-19-logique-formulaires-modale-onglets/00-objectifs-et-bilan.md) |
| **D164** : un langage sans objets ni opérations sur les listes | Phase 20 (**D180, D181**) : objets `{nom: …}`, `ajouter`, `sans` ; `element` et `index` dans les répétitions | [phase 20](../20-phase-20-listes-repetees/00-objectifs-et-bilan.md) |
| **D166** : deux actions (définir, notifier), au clic seulement | Phase 21 (**D185, D186**) : action « appeler » une requête (API), enchaînement asynchrone ; actions « au chargement » d'une page | [phase 21](../21-phase-21-api/00-objectifs-et-bilan.md) |
