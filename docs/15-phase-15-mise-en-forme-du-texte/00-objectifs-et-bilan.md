# Phase 15 — La mise en forme du texte

| | |
|---|---|
| **Période** | 30 octobre 2026 |
| **Origine** | Demande de l'auteur : « j'ai besoin de l'édition de texte : les différentes polices, italique, gras, toutes ces manipulations de texte. » |
| **Révise** | Phase 5 (D90 et les règles du Texte et du Lien : `gras` du Texte et `souligne` du Lien étaient des propriétés isolées ; un texte était affiché d'un seul bloc) |
| **Première décision** | D148 |
| **Note** | Les plugins passent en phase 16, la logique en phase 17 ([plan](../00-analyse-et-conception/00-objectifs-du-projet.md)). |

## 1. Ce que l'on peut faire maintenant

Deux niveaux, comme dans un traitement de texte.

**1. Mettre en forme TOUT l'élément.** Pour un Texte, un Titre, un Lien, un Bouton ou un Badge, le panneau a une section « Mise en forme du texte » :

| Réglage | Valeurs |
|---|---|
| **G I S ab** (barre d'outils) | Gras, italique, souligné, barré : des boutons bascules, qui montrent leur état |
| Police | défaut, Arial, Verdana, Trebuchet MS, Georgia, Times New Roman, Courier New, Monospace, Manuscrite |
| Taille du texte | En pixels (0 = la taille du composant) |
| Couleur du texte | Palette, couleur libre, ou « aucun » (celle du composant) |
| Interligne | En % (150 = une ligne et demie ; 0 = celui du composant) |
| Espacement des lettres | En pixels, de −5 à 40 |
| Casse | normale, majuscules, minuscules, capitales initiales |
| Alignement (Texte, Titre) | gauche, centre, droite, **justifié** (nouveau) |

**2. Mettre en forme un PASSAGE.** Dans le contenu d'un Texte, on **sélectionne des mots**, puis on clique **G**, **I**, **S** ou **ab** au-dessus du champ, ou on tape **Ctrl+B**, **Ctrl+I**, **Ctrl+U** (Ctrl+Maj+X pour barré). Un second clic retire la mise en forme. Le texte reçoit des marqueurs, comme en Markdown : `**gras**`, `*italique*`, `__souligné__`, `~~barré~~`. On peut aussi les taper directement, et `\*` donne une étoile. Les **retours à la ligne** tapés dans le texte sont maintenant gardés.

## 2. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | Gras, italique, souligné, barré pour tout l'élément, avec des boutons qui montrent leur état | ✅ | Test d'interface ; recette **P15-1** |
| O2 | Polices, taille, couleur, interligne, espacement, casse | ✅ | Tests de rendu (tous les réglages) ; P15-1 (Georgia, majuscules, mesurés à l'écran) |
| O3 | Gras, italique… sur un **passage** sélectionné ; boutons et raccourcis | ✅ | 4 tests de la fonction pure ; test d'interface ; P15-1 (sélection au clavier, G, Ctrl+I) |
| O4 | Le canevas, React et Vue montrent la même chose | ✅ | Vitrine enrichie (passages, citation en Georgia sur deux lignes, titre en majuscules) ; recette d'export **55/55**, 4 propriétés de plus comparées |
| O5 | Aucun document existant à migrer ; un texte sans marqueur donne le même code | ✅ | Propriétés facultatives ; `gras` et `souligne` gardent leur nom ; tests des générateurs |
| O6 | Aucune régression | ✅ | 525 tests ; recette Chrome 43/43 |

**Chiffres** : **525 tests** (509 avant) ; recette Chrome **43/43** ; recette d'export **55/55** (48 critères par élément au lieu de 44) ; 6 décisions (D148 à D153) ; 5 problèmes (P15-01 à P15-05).

## 3. À retenir en 4 phrases
1. La mise en forme de l'élément est un **groupe de propriétés** déclaré une fois (`typographie()`), ajouté aux composants qui affichent un texte, et rendu par **une** fonction (`styleTypographie`), comme les propriétés communes de la phase 10.
2. Une valeur **neutre** (police « défaut », taille 0…) n'écrit **rien** : le composant garde son propre style, et le code généré ne grossit pas pour rien.
3. Le texte riche suit le principe de la phase 12 : **on stocke un texte** (avec des marqueurs lisibles), **on montre** une barre d'outils et des passages mis en forme. Pas de nouvelle forme de document, donc pas de migration.
4. Chaque passage devient un élément qui dit son **sens** (`<strong>` : important, `<em>` : accentué) et porte un style **explicite**. Les combinaisons (gras ET italique) et la parité entre le canevas, React et Vue sont ainsi assurées.

## 4. Décisions

### D148 — La mise en forme du texte, un groupe de propriétés par composant (complète D121)
- **Décision** :
  - `typographie()` (noyau) ajoute dix propriétés facultatives, groupe « Mise en forme du texte », aux composants listés dans `TYPOGRAPHIE` : Texte, Titre, Lien, Bouton, Badge ;
  - certaines valeurs par défaut sont propres au composant : un Titre et un Badge sont gras, un Lien est souligné ;
  - `styleTypographie` (rendu-web) est appliqué après la règle propre, et seulement pour un composant qui a la propriété `police` ;
  - il n'écrit que ce qui **change** le rendu : le gras garde le poids du composant (600 d'un Badge), et un lien « non souligné » écrit `none`, parce que le navigateur le soulignerait.
- **Compatibilité** : `gras` (Texte) et `souligne` (Lien) existaient ; ils sont repris sous le même nom, donc les anciens documents restent valides, sans migration.
- **Alternative** : ces propriétés sur **tous** les composants (comme la taille et le fond). Écartée : une Image, une Grille ou une Zone libre n'ont pas de texte à mettre en forme ; la liste s'allonge facilement (Section, Carte…).

### D149 — Des polices présentes partout, avec des polices de secours
- **Décision** : neuf choix, chacun traduit en une **pile** CSS (`Georgia, 'Times New Roman', serif`). Aucune police n'est téléchargée.
- **Alternative** : des polices web (Google Fonts). Écartée pour l'instant : un téléchargement chez un tiers dans l'éditeur et dans chaque application générée, un rendu qui dépend du réseau, et des recettes moins sûres. Ce pourra être une option du générateur (polices rangées dans `src/assets/`, comme les images de la phase 13).

### D150 — Un booléen peut être un bouton bascule (`bouton`)
- **Décision** : une propriété booléenne peut déclarer `bouton: 'G'`. Le panneau réunit ces propriétés dans une **barre d'outils** (`role="toolbar"`) de boutons `aria-pressed`, au lieu de cases à cocher.
- **Argument** : c'est la présentation attendue (traitement de texte), toujours **pilotée par le métamodèle** : le panneau ne connaît ni « gras » ni « italique ».

### D151 — Le texte riche : des marqueurs dans le texte (précise D90)
- **Décision** : `presentation: 'texte-riche'` (contenu du Texte). Marqueurs `**` `*` `__` `~~`, échappement `\`. L'analyse est une fonction **pure** de rendu-web (`analyserTexteRiche`) :
  - un marqueur **resté seul** est du texte (« 5 * 3 = 15 » reste intact) ;
  - les passages voisins de même forme sont fusionnés.
- **Alternatives** :
  - du **HTML** dans le texte : il faudrait le nettoyer (sécurité), et React comme Vue devraient l'injecter tel quel ;
  - une **structure** de passages dans le modèle (liste d'objets) : nouvelle forme de document, migration, schémas, comme pour les tableaux (D132).
- **Arguments** : le texte reste lisible dans le JSON et dans le format imbriqué ; la syntaxe est connue (Markdown) ; aucune migration.

### D152 — Un passage : la balise dit le sens, le style dit la forme
- **Décision** :
  - `strong` (gras), `em` (italique), `u`, `s`, ou `span`, chacun avec un style explicite (`fontWeight: '700'`, `fontStyle: 'italic'`, `textDecorationLine`) ;
  - un texte **sans** marqueur reste un simple texte : le code généré pour les documents existants ne change pas.
- **Arguments** : des balises **sémantiques**, pour l'accessibilité et le sens ; un style explicite pour les combinaisons et pour un rendu identique partout.

### D153 — Retours à la ligne et texte justifié
- **Décision** : le Texte a `white-space: pre-line` (un retour à la ligne tapé est gardé, les espaces multiples non) ; l'alignement accepte `justifie`.
- **Pourquoi maintenant** : le contenu d'un Texte se saisit désormais dans une zone de plusieurs lignes ; une ligne tapée doit se voir.

## 5. Problèmes

- **P15-01** — Le test « ajouter un nœud avec ses valeurs par défaut » attendait l'ancienne liste des propriétés d'un Bouton : il reçoit maintenant aussi les dix propriétés de mise en forme. Test mis à jour : c'est le comportement voulu.
- **P15-02** — Première version de `styleTypographie` : `textDecorationLine: 'none'` et `fontWeight` étaient écrits pour **tous** les textes, même sans réglage. Le code généré grossissait sans rien changer à l'écran. Correction : seules les valeurs qui changent le rendu sont écrites (D148).
- **P15-03** — Un test supposait qu'aucune police n'est écrite pour un Bouton neutre. Or la règle du Bouton écrit `fontFamily: 'inherit'` (un bouton n'hérite pas de la police par défaut). C'est le style propre du composant, qui est **gardé** : le test était faux.
- **P15-04** — Un test du générateur React cherchait la police entre guillemets doubles. Le générateur l'écrit entre apostrophes, en échappant celles de la pile (`'Georgia, \'Times New Roman\', serif'`), ce qui est correct. L'attente a été corrigée.
- **P15-05** — Le scénario Chrome « construire une interface à la souris » (phase 2) cherchait le champ « Taille » ; « Taille du texte (px) » le contient aussi. La recherche est maintenant **exacte**.

## 6. Tests et fichiers

| Paquet | Tests |
|---|---|
| `rendu-web` (`texte.test.ts`, nouveau, +8) | Passages et combinaisons ; marqueur seul ; échappement ; Texte sans / avec marqueurs (balises et styles) ; tous les réglages ; valeurs neutres ; gras d'un Titre, d'un Badge, d'un Bouton ; lien non souligné ; justifié |
| `generateur-react`, `generateur-vue` (+1 chacun) | `<strong>`, `<em>` dans le code ; police écrite ; aucun marqueur |
| `editeur` (`outils-texte.test.ts`, nouveau, +4) | Entourer la sélection ; bascule (retirer) ; gras puis italique ; espaces au bord ; sans sélection |
| `editeur` (`Editeur.test.tsx`, +2) | Barre G I S ab et police sur un bouton ; passage par le bouton G et par Ctrl+I, `<strong>` et `<em>` dans le canevas, arbre sans marqueurs |

**Recette Chrome P15-1** : un texte saisi ; « important » sélectionné au clavier (Fin, Ctrl+Maj+←), puis G ; « vraiment » sélectionné, puis Ctrl+I ; le modèle vaut `Un mot *vraiment* **important**` ; `<strong>` et `<em>` sont dans le canevas (italique mesuré) ; puis souligné, Georgia et majuscules sur tout l'élément, mesurés à l'écran.

**Recette d'export** :
- la vitrine contient maintenant des passages mis en forme, une citation (Georgia, italique, 18 px, interligne 150 %, deux lignes, centrée) et un titre en majuscules ;
- `fontStyle`, `letterSpacing`, `textTransform` et `whiteSpace` sont comparés en plus ;
- résultat : parité en React et en Vue.

Fichiers :
- `packages/noyau/src/domaine/{composant,composants-base}.ts` (`bouton`, `texte-riche`, `typographie()`, `POLICES`, `TYPOGRAPHIE`, justifié) ;
- `packages/rendu-web/src/texte-riche.ts` (**nouveau**), `regles.ts` (`styleTypographie`, `PILES_POLICES`, Texte, Lien), `element-web.ts` (balises `strong`, `em`, `u`, `s`), `document-vitrine.ts` ;
- `packages/schema-json/src/generer-schema.ts` (description du texte riche) ;
- `apps/editeur/src/outils-texte.ts` (**nouveau**), `composants/EditeursTexte.tsx` (**nouveau** : `BarreMiseEnForme`, `ChampTexteRiche`), `composants/PanneauProprietes.tsx`, `outils-editeur.ts` (résumé sans marqueurs), `editeur.css` ;
- `recette/recette.mjs`, `recette/export.mjs`.

Captures :
- [captures/41-p15-mise-en-forme.png](captures/41-p15-mise-en-forme.png) : la barre G I S ab (S actif), la police Georgia, le texte dans le canevas ;
- [captures/24-p5-vitrine-react.png](captures/24-p5-vitrine-react.png) : la vitrine **générée en React**, avec ses passages et sa citation.

## 7. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 15 | Révisé en | Lien |
|---|---|---|
| **D153** : retours à la ligne gardés… sauf dans le code **Vue** (non vu : la parité normalisait le texte) | Phase 16 (**D158**) : `{{ '\n' }}` dans le template Vue ; la parité compte les lignes affichées | [phase 16](../16-phase-16-formes/00-objectifs-et-bilan.md) |
