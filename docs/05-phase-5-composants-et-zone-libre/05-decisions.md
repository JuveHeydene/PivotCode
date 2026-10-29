# 05 — Registre des décisions de la phase 5 (D79 à D95)

> Format ADR : contexte, décision, alternatives écartées, arguments, conséquences, où, preuve. La phase 4 s'arrête à D78.

## Récapitulatif

| N° | Décision |
|---|---|
| D79 | 23 composants retenus ; Modale, Notification, Onglets reportés ; Étiquette fusionnée dans chaque champ ; Bouton radio → groupe |
| D80 | Ligne et Colonne = **variantes** du Conteneur, pas de nouveaux composants |
| D81 | Une **rubrique** (`categorie`) par composant ; palette par rubriques |
| D82 | **Propriétés attachées** (`proprietesEnfants`) ; règle R5 bis ; code `PROPRIETE_ATTACHEE_HORS_CONTEXTE` |
| D83 | Placement libre = composant **Zone libre** ; racine des nouveaux documents ; D35 nuancée |
| D84 | `ajouter-noeud` et `deplacer-noeud` acceptent des `proprietes` ; propriétés attachées retirées en changeant de parent ; rang conservé dans la même zone |
| D85 | Glisser libre : prise mémorisée, grille de 8 px, jamais négatif, repère avec coordonnées ; cascade sans souris ; flèches du clavier |
| D86 | Représentation intermédiaire enrichie : attributs, sous-éléments internes, enveloppe ; règle de placement |
| D87 | Traduction React des attributs écrite **une fois** (`attributsReact`), partagée par le générateur et le canevas ; champs non contrôlés |
| D88 | Canevas en édition : sous-éléments inertes, clic sans action par défaut ; un lien ne quitte jamais l'éditeur |
| D89 | Icônes : 14 tracés SVG intégrés, le modèle ne contient que leur nom |
| D90 | Données saisies en texte (une option par ligne, cellules séparées par `;`) ; propriété texte `multiligne` |
| D91 | Image par défaut intégrée (SVG en `data:`), sans réseau |
| D92 | JSON Schema : propriétés attachées permises partout à plat, **exactes** en imbriqué |
| D93 | Aiguillage `if` / `then` au lieu de `oneOf` (révise D65) |
| D94 | Document **vitrine** ; parité étendue (état des champs, 9 propriétés CSS de plus) |
| D95 | Le CSS de l'éditeur n'atteint **jamais** le canevas (D48 généralisée) |

---

### D79 — Les composants retenus
- **Contexte** : 28 composants proposés, avec permission de retirer et d'ajouter.
- **Décision** : 23 composants. Ajoutés : 18 de la liste, plus la Zone libre. Ligne et Colonne deviennent des variantes (D80). Bouton radio devient un groupe. Étiquette est fusionnée dans le `libelle` de chaque champ. Modale, Notification et Onglets sont reportés.
- **Alternatives** : (a) tout faire, y compris Modale, Notification et Onglets, de façon **statique** (des onglets non cliquables dans l'application exportée) ; (b) leur générer un **état** (`useState` en React, `ref` en Vue) en dehors du modèle.
- **Arguments** : (a) tromperait l'utilisateur ; (b) casserait le principe « tout est dans le modèle » et la représentation commune (la parité ne serait plus garantie par construction). Ces trois composants viendront avec la phase « logique » (variables, événements). Pour l'Étiquette : une étiquette séparée devrait **référencer** son champ, ce qui ajoute une règle entre deux nœuds de plus et se casse au premier déplacement. Un `<label>` qui **enveloppe** son champ garantit l'association, par construction.
- **Où** : `noyau/src/domaine/composants-base.ts`. Détail : [03](03-catalogue-des-composants.md).

### D80 — Ligne et Colonne : des variantes, pas des composants
- **Décision** : `DefinitionComposant.variantes` : des entrées de palette supplémentaires pour un même composant, avec des valeurs de départ (`{ libelle: 'Ligne', proprietes: { direction: 'ligne' } }`).
- **Alternative** : deux composants `Ligne` et `Colonne`.
- **Arguments** : une notion = un composant. Sinon le modèle aurait deux écritures pour la même chose (`Ligne` ou `Conteneur` + `direction: ligne`), et les générateurs, les schémas, la validation, et plus tard l'IA, devraient traiter les deux. L'utilisateur, lui, voit bien « + Ligne » dans la palette.
- **Conséquences** : le constructeur du catalogue vérifie les valeurs des variantes ; `ajouter-noeud` accepte des valeurs de départ (D84), et un ajout par variante reste **une seule** étape d'annulation.

### D81 — Une rubrique par composant
- **Décision** : champ obligatoire `categorie` (`conteneurs`, `typographie`, `formulaires`, `actions`, `donnees`, `structure`). La palette affiche une section par rubrique, sur deux colonnes.
- **Alternative** : une liste à plat de 25 entrées, ou des rubriques décidées par l'éditeur.
- **Arguments** : la rubrique est une information **sur le composant** : elle appartient au catalogue (M2), comme son libellé. L'éditeur ne connaît que le **titre** de chaque rubrique.

### D82 — Propriétés attachées
- **Contexte** : il faut stocker une position x / y, mais seulement pour les enfants d'une zone libre ([04 §2](04-proprietes-attachees-et-zone-libre.md)).
- **Décision** : `DefinitionComposant.proprietesEnfants` : des propriétés que le composant **attache** à chacun de ses enfants. Elles sont stockées dans les `proprietes` de l'enfant. `Catalogue.proprieteDuNoeud(composant, parent, nom)` donne la définition propre, sinon attachée. R5 devient R5 bis. Un code d'erreur spécifique est créé : `PROPRIETE_ATTACHEE_HORS_CONTEXTE`. Les noms des propriétés attachées doivent être distincts de toutes les propriétés propres.
- **Alternatives** : x / y sur tous les composants ; un champ `position` dans le nœud, ce qui demande `versionMetamodele: 2` et une migration.
- **Arguments** : le modèle ne contient **jamais** de valeur dénuée de sens ; aucune migration (D37 tient : les anciens documents restent valides) ; le mécanisme est **général** (une future Grille pourrait attacher `colonne` et `ligne`).
- **Preuve** : 7 tests du catalogue, 4 de validation, 14 des commandes ; tests par propriétés.

### D83 — La Zone libre, et la racine des nouveaux documents
- **Contexte** : D35 (phase 2) avait écarté les coordonnées absolues. L'auteur demande que l'élément « reste où on s'arrête ».
- **Décision** : un **composant** Zone libre (`position: relative`, hauteur minimale) dont les enfants sont en `position: absolute; left: x; top: y`. La **racine d'un nouveau document** est une Zone libre (`COMPOSANT_RACINE`). Les autres conteneurs restent en flux.
- **Alternatives** : (a) une option `disposition: libre` sur le Conteneur, mais en passant de « libre » à « flux », les x / y des enfants deviendraient invalides, et dans l'autre sens ils n'existeraient pas : il faudrait les deviner ; (b) tout le document en absolu (perte de tout ce que D35 apportait).
- **Arguments** : un composant à part rend l'état toujours cohérent (ses enfants ont **toujours** une position) et laisse chaque partie de la page choisir son mode. La racine libre répond à la demande pour l'expérience de départ.
- **Conséquence** : **D35 est nuancée**, pas annulée. Ses arguments (adaptation à l'écran, code propre) restent vrais et sont rappelés en [04 §5](04-proprietes-attachees-et-zone-libre.md). Le code exporté contient `position: absolute`, ce qui est **honnête** (et vérifié par la parité).

### D84 — Commandes et valeurs fournies
- **Décision** : `ajouter-noeud.proprietes` (valeurs de départ : propres ou attachées) ; `deplacer-noeud.proprietes` (seulement des propriétés **attachées par le nouveau parent**). En changeant de parent, le nœud **perd** les propriétés attachées que le nouveau parent ne fournit pas. Dans la même zone, le **rang est conservé**. Même rang et mêmes valeurs = même document.
- **Alternatives** : ajouter, puis modifier x, puis modifier y : trois commandes, donc trois Ctrl+Z, et un état intermédiaire en (0, 0). Ou mettre l'élément au premier plan à chaque déplacement libre.
- **Arguments** : un geste de l'utilisateur = **une** commande = **un** Ctrl+Z. Garder le rang évite qu'un simple déplacement change l'ordre de superposition (que l'arbre et Monter / Descendre permettent de régler).
- **Preuve** : 14 tests de commandes ; tests par propriétés avec placement (236 placements acceptés, 796 refusés hors contexte sur 300 suites).

### D85 — Le geste de placement libre
- **Décision** : la **prise** (où l'élément est tenu, marge comprise) est mémorisée au début du glissement ; la position est arrondie à une **grille de 8 px** et jamais négative ; un **repère** en pointillés, avec ses coordonnées, montre l'emplacement pendant le survol, et la zone s'allume. Sans souris : position **en cascade** (16 px, puis 44 px plus bas à chaque élément) ; saisie dans le panneau ; **flèches** (8 px, Maj : 1 px).
- **Alternatives** : pas de grille (positions au pixel près, difficiles à aligner) ; pas de prise (l'élément saute) ; une image fantôme personnalisée (la souris native suffit).
- **Arguments** : précision, prévisibilité, et une alternative clavier, comme D61 pour l'ordre.
- **Preuve** : recette P5-3 (au pixel, à l’écran), P5-4, P5-5 ; 4 tests des règles pures ; 8 tests d’interface de la zone libre.

### D86 — Représentation intermédiaire enrichie
- **Décision** : `ElementWeb` gagne `attributs` (noms HTML), `interne` (sous-éléments produits par la règle) et `enveloppe` (élément autour de chaque enfant du modèle). `BALISES_VIDES` liste les éléments sans contenu. Une table `placements` permet à un parent de placer ses enfants.
- **Alternative** : un nœud du modèle par élément HTML (un nœud « Étiquette », un nœud « Cellule »…). Le modèle serait pollué de détails HTML et ne serait plus indépendant de la technologie.
- **Arguments** : le modèle reste au niveau de l'**intention** (« un champ texte avec un libellé »), et la règle décide de sa traduction en HTML.

### D87 — Une seule traduction des attributs pour React
- **Décision** : `attributsReact(element)` (`generateur-react`) traduit les attributs HTML pour React : `defaultValue`, `defaultChecked`, `defaultValue` d'un `<select>` à partir de l'option choisie, texte d'un `<textarea>`, camelCase des attributs SVG. Le générateur **et** le canevas l'utilisent.
- **Alternatives** : (a) des champs **contrôlés** (`value` + `onChange` + état), ce qui demande du code d'état, hors du modèle (voir D79) ; (b) une traduction dans le canevas et une autre dans le générateur, au risque qu'elles divergent.
- **Arguments** : une seule source de vérité. La parité est vérifiée dans le navigateur, y compris l'**état** des champs.

### D88 — Un canevas d'édition inerte
- **Décision** : en édition, les sous-éléments ont `pointer-events: none` (classe `interne`) et le clic sur un nœud fait `preventDefault()`. Un lien ne fait jamais quitter l'éditeur, même en aperçu.
- **Alternative** : désactiver les champs (`disabled`), mais l'aspect changerait et ne correspondrait plus à l'aperçu.
- **Arguments** : en édition, on **sélectionne** ; en aperçu, on **utilise**.
- **Preuve** : test « en édition, un champ est inerte » ; test du lien ; recette P5-2.

### D89 — Des icônes intégrées
- **Décision** : 14 icônes dessinées au trait (`icones.ts`), sur une grille de 24 × 24, inspirées du jeu libre Feather (MIT). Le modèle contient le **nom** (`'cloche'`), la règle contient le dessin, comme pour les couleurs (D36).
- **Alternatives** : une bibliothèque d'icônes (une dépendance dans les projets générés, et une version de plus à suivre) ; des emojis (rendu différent selon le système).
- **Arguments** : aucune dépendance ; même rendu partout ; SVG net à toute taille, coloré par `currentColor`.

### D90 — Les données saisies en texte
- **Décision** : options (liste déroulante, boutons radio) : une par ligne ; tableau : une ligne par ligne, cellules séparées par `;`. Une propriété texte peut être `multiligne` : le panneau affiche alors une zone de texte.
- **Alternative** : de vrais tableaux dans le modèle (`ValeurPropriete` = liste ou objet), ce qui demande de changer le métamodèle, le panneau et les schémas.
- **Arguments** : simple, suffisant pour des données fixes, sans changer `ValeurPropriete`. La liaison de données viendra avec la phase « données ».
- **Limite** : une cellule ne peut pas contenir `;`.

### D91 — Une image par défaut intégrée
- **Décision** : `IMAGE_PAR_DEFAUT` : un petit dessin SVG en adresse `data:`.
- **Alternative** : une adresse d'image sur Internet, qui échouerait sans réseau, dépendrait d'un tiers et rendrait les tests fragiles.

### D92 — JSON Schema et propriétés attachées
- **Décision** : à plat, chaque composant accepte x et y (avec leurs bornes), et le noyau vérifie le contexte (R5 bis). En imbriqué, `Noeud_dans_ZoneLibre` et des définitions `X_dans_ZoneLibre` rendent la règle **exacte**.
- **Arguments** : à plat, la règle est **contextuelle** : elle relie deux nœuds, donc elle est inexprimable localement. En imbriqué, le contexte est **visible**. C'est une confirmation de la phase 4.
- **Coût** : le schéma imbriqué double ses définitions (111 Ko, produit automatiquement et vérifié par un test).

### D93 — L'aiguillage `if` / `then` (révise D65)
- **Contexte** : le test de cohérence imbriqué prenait 56 s (P5-07).
- **Décision** : `Noeud = { required: [composant], properties: { composant: { enum } }, allOf: [ { if: { composant = X }, then: { $ref: X } }, … ] }`.
- **Alternatives** : `oneOf` (D65) ; le mot-clé `discriminator` (OpenAPI, connu d'Ajv), qui n'est pas du JSON Schema standard.
- **Arguments** : standard (2020-12), même sens que `oneOf` ici (les `const` sont exclusifs), et **coût linéaire** : seule la définition qui correspond est évaluée. Les messages d'erreur sont aussi plus précis (une seule branche).

### D94 — Le document vitrine
- **Décision** : `documentVitrine` (`rendu-web`) utilise les **23** composants, dont une Zone libre avec 4 éléments posés. Bouton « Charger la vitrine ». La recette de parité compare la démo **et** la vitrine, avec l'**état** des champs et 9 propriétés CSS de plus (`position`, `left`, `top`, `textDecorationLine`, `objectFit`, `borderCollapse`, `boxShadow`, `listStyleType`, `flexBasis`).
- **Preuve** : 87 éléments × 40 critères, React et Vue, 0 écart.

### D95 — Le CSS de l'éditeur n'atteint jamais le canevas (D48 généralisée)
- **Contexte** : D48 avait protégé les **boutons** du canevas. Deux autres règles générales débordaient : `h2 { … }` (titres en majuscules grises dans le canevas) et `input, select, textarea { font: inherit }` (police des cases et boutons radio). Voir P5-05 et P5-06.
- **Décision** : toute règle de l'éditeur vise **ses propres** éléments : `.colonne > section > h2`, `.barre h1`, `:is(button, input, select, textarea):not(.canevas *)`.
- **Alternative** : isoler le canevas dans un `<iframe>` ou un *Shadow DOM* (déjà écartée par D48 : événements, sélection et mesures compliqués).
- **Preuve** : la recette de parité, qui a trouvé le second débordement.
