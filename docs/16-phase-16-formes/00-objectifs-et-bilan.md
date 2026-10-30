# Phase 16 — Les formes

| | |
|---|---|
| **Période** | 30 octobre 2026 |
| **Origine** | Demande de l'auteur : « ajoute des formes : cercle, triangle, trapèze, cône… ajoute plein de formes. » |
| **Révise** | Phase 15 (le texte sur plusieurs lignes perdait ses retours à la ligne dans le code **Vue**) ; phase 2 (la signature de parité ne comptait pas les lignes affichées) |
| **Première décision** | D154 |
| **Note** | Les plugins passent en phase 17, la logique en phase 18 ([plan](../00-analyse-et-conception/00-objectifs-du-projet.md)). |

## 1. Ce que l'on peut faire maintenant

Une nouvelle rubrique **« Formes »** dans la palette :
- « + Forme » ;
- onze raccourcis déjà réglés : Cercle, Triangle, Losange, Trapèze, Hexagone, Étoile, Cœur, Flèche, Bulle, Cône, Disque conique.

**26 formes**, choisies dans le panneau sur leur **aperçu** :

| Famille | Formes |
|---|---|
| Rectangles | rectangle, rectangle arrondi |
| Courbes | cercle (ou ellipse, si le cadre n'est pas carré), demi-cercle, cœur, lune, goutte |
| Triangles et quadrilatères | triangle, triangle rectangle, losange, trapèze, parallélogramme |
| Polygones | pentagone, hexagone, octogone |
| Étoiles et signes | étoile, étoile à 6 branches, croix, éclair |
| Flèches | flèche droite, gauche, haut, bas, chevron |
| Divers | bulle (de dialogue), cône |

Pour chaque forme :
- **remplissage** uni, **dégradé linéaire**, **dégradé radial** ou **dégradé conique**, avec une seconde couleur et un angle ;
- **contour** (épaisseur et couleur) et **ombre portée** ;
- **rotation** (−180° à 180°) et **opacité** ;
- un **texte** centré dans la forme, avec toute la mise en forme du texte de la phase 15 (police, gras…) ;
- la taille aux poignées ou par les chiffres. Une forme de taille choisie garde ses **proportions** : un cercle reste un cercle, même dans une ligne trop étroite.

## 2. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | Beaucoup de formes, dont cercle, triangle, trapèze, cône | ✅ | 26 formes ; test : chaque nom du métamodèle a un dessin, et chaque point est dans le cadre |
| O2 | Une forme **vraiment** découpée (pas un rectangle peint) | ✅ | Recette **P16-1** : sous le coin d'un triangle, le navigateur ne trouve **pas** la forme ; sous son centre, si |
| O3 | Remplissages, dont le dégradé **conique** ; contour ; ombre ; rotation ; opacité | ✅ | Tests de rendu ; P16-1 (`conic-gradient`, `drop-shadow` mesurés) |
| O4 | Choisir la forme sur son aperçu | ✅ | Test d'interface (26 boutons radio, état coché) ; capture 43 |
| O5 | Même rendu dans le canevas, en React et en Vue | ✅ | Vitrine : 8 formes ; recette d'export **55/55**, `clipPath`, `backgroundImage` et `filter` comparés |
| O6 | Aucune régression | ✅ | 535 tests ; recette Chrome 44/44 |

**Chiffres** : **535 tests** (525 avant) ; recette Chrome **44/44** ; recette d'export **55/55** (52 critères par élément) ; 5 décisions (D154 à D158) ; 4 problèmes (P16-01 à P16-04).

**Trouvé en chemin** : un défaut de la phase 15 dans le code **Vue** (un texte sur deux lignes s'affichait sur une seule), et le **trou** de la parité qui l'avait laissé passer. Les deux sont corrigés (D158, P16-04).

## 3. À retenir en 4 phrases
1. **Une seule** composante Forme, avec un choix de forme et des **variantes** de palette : le métamodèle reste petit, et une nouvelle forme ne demande qu'un nom et un dessin.
2. Le modèle contient le **nom** de la forme ; son **dessin** (un `clip-path` en pourcentages) est une règle de rendu, comme les icônes (D89). La forme s'étire avec son cadre.
3. Le contour et l'ombre sont posés sur le **cadre**, et non sur la forme découpée : le navigateur applique les filtres **avant** la découpe, donc sur la forme elle-même ils seraient coupés avec elle.
4. Une parité qui compare un texte « normalisé » ne voit pas un retour à la ligne perdu. On a ajouté le **nombre de lignes affichées**, et on a **vérifié** que ce critère détecte bien le défaut, en remettant volontairement l'ancien comportement.

## 4. Décisions

### D154 — Une composante Forme, des variantes de palette
- **Décision** : un composant `Forme` (rubrique « Formes ») avec une propriété `forme` parmi `NOMS_FORMES` (noyau), et onze **variantes** (« + Cercle », « + Étoile »…), selon le mécanisme de la phase 5 (D80).
- **Alternative** : un composant par forme (Cercle, Triangle…). Cela ferait 26 composants presque identiques, et on ne pourrait pas changer un triangle en losange sans le supprimer.
- **Argument** : changer de forme est un simple changement de propriété (un Ctrl+Z) ; les réglages (couleur, contour…) sont gardés.

### D155 — Le dessin : `clip-path` en pourcentages, calculé
- **Décision** : `DESSINS_FORMES` (rendu-web, `formes.ts`).
  - Les polygones réguliers, les étoiles et les courbes (cœur d'après sa courbe paramétrique, cône, lune, goutte, demi-cercle) sont **calculés**, puis arrondis au centième : le résultat est déterministe.
  - Le cercle est une `ellipse()`, le rectangle arrondi un `inset(… round …)`.
  - Un nom inconnu donne un rectangle, par exemple un document d'une version future.
- **Alternative** : un dessin SVG (`<path>`). Il aurait un vrai contour, mais un dégradé y demande des définitions avec un identifiant unique (`<linearGradient id>`), et le SVG n'a **pas** de dégradé conique.
- **Arguments** : du CSS standard, une seule propriété, identique dans le canevas, React et Vue ; les quatre remplissages sont des fonds CSS ; la découpe vaut aussi pour la **souris** (on ne sélectionne pas une forme en cliquant à côté d'elle).

### D156 — Le cadre porte le contour, l'ombre, la rotation et l'opacité ; pas de « fond »
- **Décision** : la règle produit un **cadre** (taille, `filter`, `transform: rotate`, `opacity`) et, dedans, la **forme** découpée (remplissage, texte centré).
  - Le contour est fait de quatre `drop-shadow` sans flou (droite, gauche, bas, haut) ; l'ombre portée en est un cinquième.
  - La Forme n'a **pas** la propriété commune « fond » (`sansFond`) : un rectangle de couleur derrière la forme n'aurait pas de sens.
  - La Forme reçoit la mise en forme du texte (phase 15).
  - Une forme de largeur choisie ne se laisse pas **comprimer** (`flex-shrink: 0`).
- **Limite** : un contour fait d'ombres est un peu plus fin dans les angles très aigus (pointes d'étoile). Un vrai trait demanderait le SVG (D155).

### D157 — Choisir une forme sur son aperçu
- **Décision** : une propriété `choix` peut déclarer `presentation: 'formes'` ; le panneau affiche alors une grille de boutons radio, chacun découpé par le **même** `dessinDeForme` que le rendu.
- **Argument** : on choisit une forme en la voyant, pas par son nom ; et l'aperçu ne peut pas différer du résultat, puisqu'il vient de la même source.

### D158 — Vue garde les retours à la ligne ; la parité compte les lignes affichées (corrige la phase 15)
- **Décision** :
  - dans le template Vue, un retour à la ligne d'un texte est écrit `{{ '\n' }}`. Le compilateur de Vue **fond** les blancs du template (option `whitespace: 'condense'`), mais garde le texte d'une interpolation. Le contenu d'un `<textarea>` n'est pas concerné ;
  - la signature de parité compte les **lignes affichées** de chaque élément qui a un texte (`innerText`, qui suit `white-space`).
- **Pourquoi React n'avait pas le défaut** : le générateur React écrit un texte qui contient un retour à la ligne comme une **chaîne** JavaScript (`{'…\n…'}`), et non comme du texte JSX.

## 5. Problèmes

- **P16-01** — Plusieurs tests comptaient les composants (25 dans le catalogue, 23 dans la palette et la vitrine, 25 entrées de palette), ou supposaient que tout composant a un « fond ». Ils ont été mis à jour (26, 24, 37 ; la Forme sans fond), et le test du fond vérifie maintenant **aussi** que la Forme n'en a pas.
- **P16-02** — Dans la recette, `getByLabel('Remplissage')` trouvait aussi « Couleur de remplissage » : recherche **exacte**. C'est le même problème que P15-05.
- **P16-03** — **Constat sur la capture** : dans la vitrine, les cercles étaient des ellipses, et le texte de la bulle passait à la ligne. Cause : une ligne (flex) **comprime** les éléments qui ne tiennent pas, ici huit formes dans une ligne trop étroite. Correction : une forme de largeur choisie ne se comprime pas (D156) ; la vitrine range ses formes dans une **Grille** de 4 colonnes.
- **P16-04** — **Constat sur la capture de la vitrine générée en Vue** : la citation de la phase 15, écrite sur deux lignes, s'affichait sur **une** ligne. La recette d'export passait pourtant.
  - **Deux causes** :
    1. le compilateur de Vue condense les blancs du template, y compris les retours à la ligne ;
    2. la signature de parité normalisait le texte (`\s+` → une espace), donc un retour perdu était **invisible** pour elle.
  - **Correction** : D158.
  - **Preuve que le nouveau critère sert** : en remettant volontairement l'ancien code Vue, la recette signale `racine>p[2].lignes : 2 ≠ 1` (54 ✅ / 1 ❌). Avec la correction : 55/55.
  - **Leçon** (déjà vue en phase 12) : regarder les captures. Et quand un test laisse passer un défaut, **corriger le test** et vérifier qu'il l'aurait vu.

## 6. Tests et fichiers

| Paquet | Tests |
|---|---|
| `noyau` | Catalogue de 26 composants, rubrique « formes » ; la Forme n'a pas de fond |
| `rendu-web` (`formes.test.ts`, nouveau, +6 ; +1 règle) | Une seule liste de noms ; points dans le cadre ; cadre et forme découpée ; nom inconnu ; quatre remplissages ; contour, ombre, rotation, opacité ; texte mis en forme, pas de fond, pas de compression |
| `generateur-vue` (+1) | Retours à la ligne `{{ '\n' }}`, pas dans un textarea, échappement intact |
| `editeur` (+2) | « + Étoile » ; changer de forme sur les aperçus ; `clip-path` dans le canevas ; disque conique ; contour |

**Recette Chrome P16-1** :
- un triangle : le navigateur trouve la forme sous son centre, mais **pas** sous le coin de son cadre ;
- passage à l'étoile, dégradé conique, contour de 3 px : rendu mesuré ;
- captures 42 et 43.

**Recette d'export** :
- la vitrine a huit formes (les quatre remplissages, un contour, une ombre, une rotation, une opacité, un texte) ;
- `clipPath`, `backgroundImage`, `filter` et le **nombre de lignes** sont comparés ;
- parité sur 117 éléments × 52 critères, en React et en Vue.

Fichiers :
- `packages/noyau/src/domaine/{composant,composants-base}.ts` (`Forme`, `NOMS_FORMES`, catégorie `formes`, `presentation: 'formes'`, `sansFond`) ;
- `packages/rendu-web/src/formes.ts` (**nouveau**), `regles.ts` (règle Forme), `document-vitrine.ts` ;
- `packages/generateur-vue/src/template.ts` (`texteVue`) ;
- `apps/editeur/src/composants/ChoixForme.tsx` (**nouveau**), `PanneauProprietes.tsx`, `Palette.tsx`, `editeur.css` ;
- `recette/recette.mjs`, `recette/export.mjs` (critère `lignes`).

Captures :
- [captures/42-p16-formes.png](captures/42-p16-formes.png) : les formes de la vitrine ;
- [captures/43-p16-choix-forme.png](captures/43-p16-choix-forme.png) : le choix sur aperçus, la rubrique « Formes » ;
- [captures/25-p5-vitrine-vue.png](captures/25-p5-vitrine-vue.png) : la vitrine **générée en Vue**, formes comprises.

## 7. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 16 | Révisé en | Lien |
|---|---|---|
| **D156** : rotation propre aux formes | Phase 17 (**D159**) : la rotation est **commune** à tout élément (sauf une page), même nom | [phase 17](../17-phase-17-rotation/00-objectifs-et-bilan.md) |
