# 07 — Journal de bord de la phase 5

> 29 octobre 2026, au soir et dans la nuit. Problèmes numérotés `P5-xx`. Aucune nouvelle bibliothèque.

---

## 1. Chronologie

### Préparation
1. Demande de l'auteur : une liste de 28 composants, et un problème : « je veux qu'on puisse déplacer les éléments et qu'ils restent où on s'arrête ». Lecture complète du code concerné : catalogue, règles de rendu, générateurs, canevas, glisser-déposer, recette de parité.
2. Tri de la liste (D79, D80) et choix du mécanisme de position : **propriétés attachées** (D82), après avoir comparé trois possibilités ([04 §2](04-proprietes-attachees-et-zone-libre.md)).

### Étape 2 — Le métamodèle (noyau)
3. `composant.ts` : `categorie`, `variantes`, `proprietesEnfants`, `multiligne` ; le catalogue indexe les propriétés attachées et vérifie noms et variantes ; `proprieteDuNoeud`.
4. `validation.ts` : R5 bis ; `erreur.ts` : `PROPRIETE_ATTACHEE_HORS_CONTEXTE` ; `commandes.ts` : `proprietes` sur `ajouter-noeud` et `deplacer-noeud`, nettoyage en changeant de parent ; `document-initial.ts` : racine Zone libre.
5. 4 tests échouent, **comme prévu** (la racine et la liste des composants ont changé) ; ils sont mis à jour. Ajout de 25 tests. Une erreur dans un test (P5-01).
6. Tests par propriétés : ajout du placement (x / y aléatoires, parfois négatifs) ; la **mesure** montre que tous les cas sont exercés ([08 §3](08-tests-et-recette.md)).

### Étapes 3 et 4 — Catalogue et rendu web
7. 23 définitions (`composants-base.ts`).
8. `rendu-web` : `ElementWeb` enrichi ; 23 règles ; placement ; icônes ; vitrine. Une erreur à la relecture (P5-02), un problème de typage (P5-03), une vitrine invalide trouvée par un test (P5-04).

### Étape 5 — Générateurs
9. React : `attributsReact`, sous-éléments, enveloppes, éléments vides. Vue : idem, avec les noms HTML. **L'ancienne sortie reste identique à l'octet** (les tests d'égalité exacte de la phase 2 passent sans changement). Mes premières expressions régulières de test étaient trop strictes (P5-10).

### Étape 6 — JSON Schema
10. Propriétés attachées dans les deux schémas. Le test de cohérence imbriqué dépasse le délai : coût **exponentiel** de `oneOf` (P5-07). Aiguillage `if` / `then` (D93) : il passe de 56 s à moins d'une seconde. Deux de mes valeurs attendues étaient fausses (P5-10).
11. Les tests de cohérence partent désormais de la **vitrine** (23 composants), avec x / y dans les corruptions : 0 contradiction dans les deux formats.

### Étape 7 — Éditeur
12. Règles pures du placement libre ; hook réécrit (prise, repère, zone libre) ; canevas générique ; palette par rubriques ; panneau (position, multiligne) ; flèches ; « Charger la vitrine ».
13. Les 65 anciens tests passent tels quels. 19 tests ajoutés ; deux échecs : une position `NaN` (P5-08) et un nom de fonction de test inexistant (corrigé). Une erreur de calcul dans un de mes tests (P5-10).

### Étape 8 — Recettes dans Chrome
14. Trois scénarios anciens échouent : « + Bouton » désigne aussi « + Boutons radio » (P5-09).
15. 5 scénarios ajoutés, avec une **vraie souris** : 26/26. Sur les captures : titres du canevas déformés par le CSS de l'éditeur (P5-05) ; noms de la palette coupés (P5-11).
16. Recette d'export étendue à la vitrine : **la parité trouve 6 écarts** (P5-06). Corrigés : 87 éléments × 40 critères, 0 écart, en React et en Vue.
17. Lint : un faux positif (P5-12).

### Étape 9 — Documentation
18. Ce dossier ; diagrammes ; « Évolutions ultérieures » des phases 1 à 4 ; `reference/` ; plan du projet (la phase « plugin » devient la phase 6).

---

## 2. Problèmes rencontrés et corrections

### P5-01 — Mon erreur : un test placé hors de son bloc
- **Symptôme** : `Cannot find name 'catalogue'` dans `catalogue.test.ts`.
- **Cause** : en insérant de nouveaux blocs `describe`, j'ai fermé le premier bloc trop tôt. Les anciens tests qui suivaient se sont retrouvés dans un bloc sans la variable `catalogue`.
- **Correction** : `catalogue` déclaré une fois, en tête du fichier.

### P5-02 — Mon erreur : recopier une instance de classe à champs privés
- **Constat**, à la relecture avant les tests : dans la règle de la Carte, j'avais écrit `{ ...lecteur, booleen: () => false }` pour réutiliser une fonction de décor. La copie d'un objet avec `...` **perd les champs privés** (`#noeud`) : le « lecteur » copié aurait planté.
- **Correction** : la Carte écrit son fond et son arrondi directement.
- **Leçon** : `{ ...objet }` ne copie que les propriétés **publiques et propres** d'un objet ; une instance de classe n'est pas un simple dictionnaire.

### P5-03 — Typage d'un tableau de sous-éléments
- **Symptôme** : TypeScript refuse un tableau littéral `[ { … input … }, { … span … } ]` comme `ElementWeb[]` : il en déduit un type commun où `style.margin` vaut `string | undefined`. Un transtypage `<ElementWeb[]>` est refusé par `erasableSyntaxOnly`.
- **Correction** : deux constantes typées (`const caseACocher: ElementWeb = …`), puis `[caseACocher, texte]`.

### P5-04 — La vitrine était invalide
- **Symptôme** : le test « la vitrine est valide pour le noyau » échoue : `PROPRIETE_MANQUANTE : Image.source`.
- **Cause** : dans la vitrine écrite à la main, j'avais omis la propriété **obligatoire** `source` de l'image (la palette, elle, la remplit toujours).
- **Correction** : `source: IMAGE_PAR_DEFAUT`. **C'est exactement pour cela que ce test existe.**

### P5-05 — Le CSS de l'éditeur déformait les titres du canevas
- **Constat** sur une capture : le titre « Formulaire » d'une Section apparaissait en **petites majuscules grises**, aussi en aperçu.
- **Cause** : la règle générale `h2 { text-transform: uppercase; color: … }` de l'éditeur, écrite pour les titres de ses colonnes, s'appliquait aussi aux `h2` **du canevas**, qui n'existaient pas avant cette phase.
- **Correction** : `.colonne > section > h2`, `.entete-canevas h2`, `.barre h1` (D95).

### P5-06 — La parité a trouvé un second débordement du CSS
- **Symptôme** : `[vitrine] React : parité — 6 écart(s)`, par exemple `fieldset > label > input.fontSize : 16px ≠ 13.3333px`, aussi en Vue.
- **Cause** : la règle de l'éditeur `button, input, select, textarea { font: inherit }` donnait la police de la page aux **cases à cocher et boutons radio** du canevas. Dans l'application exportée, ils gardent la police par défaut du navigateur. Les champs texte n'étaient pas touchés : leur règle fixe la police en ligne.
- **Correction** : `:is(button, input, select, textarea):not(.canevas *)` (D95). Puis 87 éléments × 40 critères, 0 écart.
- **Leçon** : un défaut **invisible à l'œil** (13 px contre 16 px dans une case à cocher) ; seule une mesure automatique dans un vrai navigateur pouvait le trouver. C'est la valeur de la recette de parité (D51).

### P5-07 — Validation exponentielle avec `oneOf`
- **Symptôme** : `Test timed out in 5000ms` ; le test de cohérence imbriqué prend **56 s**. Il n'y a aucune contradiction : c'est un problème de **temps**.
- **Cause** : `Noeud = oneOf(23 définitions)`. Avec `allErrors`, Ajv évalue **toutes** les branches, y compris le champ `enfants` d'une branche dont le `composant` ne correspond pas déjà. Chaque enfant est donc validé 23 fois, ses enfants 23 × 23 fois… soit 23^profondeur. Avec 3 composants (phases 3 et 4), ce n'était pas visible ; avec 23 et la vitrine (profondeur 5), oui.
- **Correction** : aiguillage `if: { composant = X } then: { $ref: X }` (D93). Seule la bonne branche est évaluée : coût linéaire.
- **Leçon** : un schéma est aussi un **programme**, avec un coût. Ce défaut aurait frappé une IA validant ses sorties sur de vraies interfaces.

### P5-08 — Une position `NaN` dans les tests jsdom
- **Symptôme** : repère « NaN, NaN ».
- **Cause** : un `dragstart` simulé n'a pas de `clientX`. Le calcul de la prise donnait `NaN`.
- **Correction** : sans position de souris connue, on tient l'élément par son coin. Ce défaut aurait aussi pu apparaître avec un glissement lancé au clavier ou par un outil d'accessibilité.

### P5-09 — « + Bouton » désignait aussi « + Boutons radio »
- **Symptôme** : 3 scénarios Chrome anciens échouent : `strict mode violation: getByRole('button', { name: '+ Bouton' }) resolved to 2 elements`.
- **Cause** : Playwright compare les noms **par sous-chaîne** par défaut.
- **Correction** : `exact: true` pour toutes les entrées de palette de la recette.

### P5-10 — Mes erreurs dans des valeurs attendues de tests
- **Deux erreurs au lieu d'une** : `x` **et** `y` hors contexte donnent deux erreurs ; j'en attendais une. Le code avait raison.
- **Arrondi** : 116 / 8 = 14,5, arrondi à 15, donc y = 120 ; j'avais écrit 112.
- **Expressions régulières** trop strictes sur le code généré : un `<option value>` est légitime en React ; une balise longue est écrite sur plusieurs lignes.
- **Leçon** : quand un test échoue, il faut vérifier **qui a raison**, le code ou le test. Ici, c'était le code, quatre fois.

### P5-11 — Noms de la palette coupés
- **Constat** sur une capture : « Zone de te… », « Liste dérou… » (deux entrées par ligne dans une colonne étroite).
- **Correction** : les noms passent à la ligne, avec une police un peu plus petite.

### P5-12 — Un faux positif du lint
- **Symptôme** : `unicorn(no-thenable): Do not add 'then' to an object`.
- **Cause** : la règle protège des objets pris par erreur pour des promesses. Ici, `then` est le **mot-clé de JSON Schema**.
- **Correction** : commentaire de désactivation ciblé, avec l'explication.

---

## 3. Limites connues (non corrigées)

- **Zone libre et petits écrans** : les positions sont absolues ; voir [04 §5](04-proprietes-attachees-et-zone-libre.md).
- **La hauteur d'une zone libre ne suit pas son contenu** : un élément posé sous la hauteur minimale déborde.
- **Espace** n'agit que dans un parent en ligne ou en colonne (flexbox).
- **Zone de texte** : un retour à la ligne **au tout début** de la valeur de départ est supprimé par le HTML (règle du `<textarea>`).
- **Firefox, Safari, tactile** : toujours non testés (P3-10).
