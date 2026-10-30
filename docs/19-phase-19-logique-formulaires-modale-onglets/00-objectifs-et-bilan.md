# Phase 19 — La logique (2) : formulaires reliés, affichage conditionnel, modale, onglets

| | |
|---|---|
| **Période** | 30 octobre 2026 |
| **Origine** | Suite du plan validé par l'auteur (D162) : la logique en trois phases, puis les API. |
| **Révise** | Phase 5 (D90 : les champs n'avaient qu'une « valeur de départ » ; Modale et Onglets avaient été reportés à la phase « logique ») ; phase 18 (les actions n'étaient que sur un Bouton) ; D48 / D95 (le CSS de l'éditeur atteignait les sous-éléments du canevas) |
| **Première décision** | D171 |

## 1. Ce que l'on peut faire maintenant

Le site de démonstration (« Charger le site ») le montre sur sa page d'accueil :

| Fonction | Comment | Dans le site |
|---|---|---|
| **Champ relié** | Champ texte, zone de texte, case à cocher, boutons radio, liste déroulante : « **Relié à la variable** » | « Votre prénom » est relié à `prenom` : en tapant « Fatou », le titre de la fenêtre et « Bonjour Fatou » changent aussitôt |
| **Affichage conditionnel** | Tout élément, section « Logique » : « **Visible si** » une expression | Le badge « Cliente fidèle » n'apparaît qu'à partir de `visites >= 3` |
| **Modale** | Rubrique Conteneurs ; « Ouverte quand la variable est vraie » ; ✕ la referme | « Prendre rendez-vous » fait `définir rdv = vrai` ; « Valider » fait `définir rdv = faux` puis notifie |
| **Onglets** | Rubrique Conteneurs ; la liste des onglets ; « Onglet choisi (variable) » ; l'enfant n° i est le contenu de l'onglet n° i | « Couture » / « Retouches », reliés à `onglet` |

**Dans l'éditeur** :
- un élément caché par sa condition reste **visible et estompé** en édition (on peut le modifier), et disparaît en aperçu ;
- une modale fermée n'apparaît en édition que si on la sélectionne (elle ou un élément qu'elle contient), pour ne pas recouvrir la page ; elle est alors dessinée **dans** le canevas.

## 2. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | Les champs de formulaire lisent et écrivent une variable | ✅ | `lieA` (D171) ; React contrôlé, Vue `v-model` ; recette d'export : « Fatou » tapé, parité ensuite |
| O2 | N'importe quel élément peut dépendre d'une condition | ✅ | « Visible si » commun (D172) ; badge à 3 visites, en aperçu et dans le code |
| O3 | Une Modale qui s'ouvre et se ferme | ✅ | D173 ; recette **P19-1** et export (point « modale ouverte ») |
| O4 | Des Onglets | ✅ | D174 ; onglet actif stylé, un seul contenu affiché ; parité après le clic sur « Retouches » |
| O5 | **Même comportement** dans le canevas, React et Vue | ✅ | Recette d'export : un **scénario de 14 étapes** joué dans les trois, parité en **3 points** (D177) : **58/58** |
| O6 | Aucune régression | ✅ | 612 tests ; recette Chrome 47/47 |

**Chiffres** : **612 tests** (597 avant) ; recette Chrome **47/47** ; recette d'export **58/58** ; 7 décisions (D171 à D177) ; 5 problèmes (P19-01 à P19-05).

## 3. À retenir en 4 phrases
1. Un champ relié n'a plus de « valeur de départ » à lui : il **montre** la variable et la **change**. C'est le schéma des formulaires « contrôlés » de React, et de `v-model` en Vue.
2. « Visible si » est une propriété **commune**, comme la taille ou la rotation. La Modale et les Onglets ne sont que des usages particuliers : la modale est visible si sa variable est vraie, et chaque contenu d'onglet est visible si la variable vaut son onglet.
3. Les Onglets montrent un mécanisme général : un **parent** peut imposer une condition à chacun de ses enfants (`visibiliteEnfants`), comme la Zone libre leur impose une position (phase 5).
4. La recette d'export joue maintenant un **scénario** d'utilisateur dans les trois rendus et compare aux étapes clés. Elle a trouvé deux vrais défauts qu'aucun test unitaire ne pouvait voir (P19-02, P19-03).

## 4. Décisions

### D171 — Un champ relié à une variable
- **Décision** : propriété `lieA` (présentation `variable` : une liste des variables, ou « (aucune) ») sur les cinq champs de formulaire. Dans la représentation intermédiaire, le contrôle (`input`, `textarea`, `select`) porte `champLie { variable, sorte, valeur? }`, et plus de valeur de départ.
  - **React** : un champ **contrôlé** : `value={L.afficher(etat.prenom)}` et `onChange={(ev) => L.definir("prenom", ev.target.value)}`. Une case : `checked` / `ev.target.checked` ; un bouton radio : `checked={etat.x === "A"}` ; un champ nombre : `L.nb(…)`.
  - **Vue** : `v-model="L.etat.prenom"` (`v-model.number` pour un nombre). L'état est réactif, et `v-model` fait le reste.
  - **Canevas** : contrôlé par l'état de l'aperçu ; en édition, il montre la valeur de départ, en lecture seule.
- **Vérification** : R11 vérifie que la variable existe.

### D172 — « Visible si », commun à tout élément
- **Décision** : propriété commune `visibleSi` (une expression ; vide = toujours), groupe « Logique », sauf pour une page (toujours affichée). React écrit `{cond ? (…) : null}` ; Vue écrit `v-if="cond"`.
- **Pourquoi pas `cond && …` en React** : une condition qui vaut `0` afficherait « 0 ».
- **Dans l'éditeur** : l'élément est estompé en édition, retiré en aperçu.

### D173 — La Modale
- **Décision** :
  - un conteneur **fixe**, centré (`top/left: 50 %`, `translate(-50 %, -50 %)`), visible quand sa variable d'ouverture est vraie ;
  - le **voile** sur la page est une ombre immense (`box-shadow: 0 0 0 100vmax …`) : un seul élément, sans calque supplémentaire ;
  - un en-tête : le titre (avec liaisons) et « ✕ », un sous-élément qui porte l'action `définir ouverture = faux`. Depuis cette phase, un sous-élément peut avoir des actions ;
  - une modale n'est pas **placée** par sa page (un élément fixe est au-dessus de tout) et n'a pas de rotation (elle est centrée par une translation) ;
  - fond blanc et largeur 420 px par défaut.
- **Dans le canevas** : en édition, l'élément fixe devient `absolute` (il reste dans le canevas) et une modale fermée n'apparaît que si on la sélectionne. En aperçu, elle est **fixe**, comme dans l'application, ce qui permet de mesurer la parité.

### D174 — Les Onglets
- **Décision** : une barre d'onglets (`role="tablist"`, `role="tab"`), reliée à une variable. Chaque onglet porte :
  - l'action `définir variable = "Nom de l'onglet"` ;
  - un **style conditionnel** (actif : couleur et soulignement).

  L'enfant n° i du modèle reçoit la condition `variable == "onglet i"`. Sans variable, le premier onglet est marqué actif et tous les contenus restent affichés.
- **Alternative** : un état propre à chaque composant Onglets (`useState` en React). Il serait invisible dans le modèle, impossible à lier à d'autres éléments, et demanderait un état local par composant dans le code généré.

### D175 — Deux mécanismes généraux dans la représentation intermédiaire
- **Décision** :
  - `styleSi` : des styles appliqués si leur condition est vraie. React les étale dans l'objet `style` ; Vue les met dans `:style` ; le canevas les évalue ;
  - `visibiliteEnfants` : une condition que le parent impose à chaque enfant, réunie (« et ») avec celle de l'enfant.
- **Argument** : la règle des Onglets n'est pas un cas particulier dans les générateurs. Ces deux mécanismes serviront à d'autres composants.

### D176 — Le CSS de l'éditeur n'atteint aucun bouton du canevas (renforce D48, D95)
- **Décision** : les règles des boutons de l'éditeur excluent tout le canevas : `button:not([data-noeud-id]):not(:where(.canevas button))`. `:where()` ne compte pas dans la spécificité, qui reste celle d'avant.
- **Contexte** : P19-02 et P19-04.

### D177 — La recette d'export joue un scénario
- **Décision** : un document peut décrire un **scénario** (clics, saisies, cases, attentes, notifications attendues, points de comparaison). Il est joué identiquement dans le canevas (aperçu) et dans chaque application générée, et les pages sont comparées à chaque point. L'application générée a la même fenêtre que l'éditeur (1440 × 900), parce qu'un élément fixe se place par rapport à la fenêtre.
- **Argument** : la parité « au repos » ne suffit plus quand l'application change d'état. Il faut la vérifier **après** les gestes de l'utilisateur.

## 5. Problèmes

- **P19-01 — Tests mis à jour** (comportements voulus) : 29 composants ; la palette a 39 entrées ; la vitrine en utilise 25 (les Onglets, sans variable) ; un Bouton a `visibleSi: ''` ; le composant Onglets a des `role="tab"`, et les tests des onglets de **pages** cherchent maintenant dans la barre des pages ; le site a déjà un badge ; « visites » est utilisée aussi par le badge.
- **P19-02 — Le CSS de l'éditeur dans le canevas** (trouvé par la recette d'export) : les boutons des onglets avaient des coins arrondis (6 px) dans le canevas, et pas dans les applications générées. La règle `button:not([data-noeud-id])` de l'éditeur excluait les **nœuds** du canevas, mais pas leurs **sous-éléments**. Le Bouton ne l'avait jamais révélé parce qu'il fixe lui-même son arrondi. Correction : D176.
- **P19-03 — Vue : l'onglet actif n'avait pas sa couleur** (trouvé par la recette d'export). Vue fusionne `style` et `:style` **dans l'ordre des attributs**, et le dernier l'emporte. Le `:style` conditionnel était écrit avant le style fixe, qui le recouvrait. Correction : `:style` en dernier.
- **P19-04 — Un effet de bord vu sur une capture** : avec `:not(.canevas button)`, la règle des boutons de l'éditeur devenait plus **spécifique** et l'emportait sur les réglages compacts de la barre d'outils, qui passait sur deux lignes. Correction : `:where()`. La recette passait ; seule la capture le montrait.
- **P19-05** — Les schémas publiés n'étaient plus à jour (nouveaux composants et propriétés) ; régénérés. Un test aléatoire du format imbriqué échouait pour cette seule raison.

## 6. Tests et fichiers

| Paquet | Tests |
|---|---|
| `noyau` (+3) | Champ relié, condition, modale : valides ; variable inconnue, condition fausse : refusées ; une page n'a pas de condition |
| `rendu-web` (`logique-ui.test.ts`, nouveau, +4 ; +2 règles) | Condition commune ; liaison sur le contrôle (texte, nombre, radios) ; modale (fixe, condition, « ✕ », non placée, conditions réunies) ; onglets (actions, style actif, condition de chaque enfant) |
| `generateur-react` (+3), `generateur-vue` (+1) | `cond ? (…) : null` / `v-if` ; champ contrôlé / `v-model` ; style conditionnel / `:style` |
| `editeur` (+2) | Scénario complet en aperçu (modale, champ relié, case, Valider, onglets, badge) ; modale affichée en édition quand on la sélectionne, choix de la variable |

**Recette Chrome P19-1** : modale fixe en aperçu, prénom tapé, titre et texte à jour, onglet, badge ; captures 47 et 48.

**Recette d'export** : le scénario du site (14 étapes, 3 points de comparaison, 3 notifications attendues), en React et en Vue : **parité à chaque point**.

Fichiers :
- **noyau** : `composant.ts` (présentations `variable`, `expression`), `composants-base.ts` (`lieA`, Modale, Onglets, `visibleSi` commun), `logique.ts` (R11) ;
- **rendu-web** : `element-web.ts` (`visibleSi`, `champLie`, `styleSi`, `visibiliteEnfants`), `regles.ts`, `arbre-web.ts`, `logique-js.ts`, `document-site.ts`, `document-vitrine.ts` ;
- **générateurs** : `jsx.ts`, `generer.ts`, `template.ts` ;
- **éditeur** : `Canevas.tsx`, `PanneauProprietes.tsx`, `logique-canevas.ts`, `Editeur.tsx`, `editeur.css` ;
- recettes.

Captures :
- [captures/47-p19-modale.png](captures/47-p19-modale.png) : la modale ouverte en aperçu, avec son champ relié ;
- [captures/48-p19-onglets-badge.png](captures/48-p19-onglets-badge.png) : après le scénario : onglet « Retouches », badge, notifications.

## 7. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 19 | Révisé en | Lien |
|---|---|---|
| *(aucune révision pour l'instant)* | | |
