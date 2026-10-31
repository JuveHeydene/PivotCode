# Phase 20 — La logique (3) : listes répétées et données

| | |
|---|---|
| **Période** | 30–31 octobre 2026 |
| **Origine** | Suite du plan validé par l'auteur (D162) : la dernière phase de logique avant les API. |
| **Révise** | Phase 5 (D90 : un tableau n'avait que des lignes écrites à la main) ; phase 18 (D164 : le langage n'avait ni objets ni opérations sur les listes) |
| **Première décision** | D178 |

## 1. Ce que l'on peut faire maintenant

Afficher des **données** : une variable de type liste (par exemple `[{"nom": "Ourlet", "prix": 15}, …]`) peut alimenter :
- un **conteneur répété** (Conteneur, Ligne, Colonne, Liste, Grille) : section « Logique », « **Répéter pour chaque élément de** ». Ses enfants deviennent un **modèle**, affiché une fois par élément ; dans ce modèle, `element` est l'élément courant et `index` son rang (0, 1…) : `{{ index + 1 }}. **{{ element.nom }}** : {{ element.prix }} €` ;
- un **tableau** : « **Données** » ; chaque colonne lit le champ qui porte le nom de son en-tête ; les rayures suivent les lignes.

Et **modifier** ces données avec les actions :
- `définir prestations = ajouter(prestations, {nom: nouvelle, prix: 0})` (bouton « Ajouter ») ;
- `définir prestations = sans(prestations, index)` (bouton « Retirer » dans le modèle : `index` désigne SA ligne).

Le site de démonstration le montre : un tableau des tarifs, un champ et « Ajouter », une liste répétée avec « Retirer » sur chaque ligne, et un titre « Nos tarifs ({{ longueur(prestations) }}) ».

## 2. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | Répéter un conteneur pour chaque élément d'une liste | ✅ | « Répéter pour » (D178) ; recette **P20-1** construite à la souris (« 1. Pain », « 2. Lait ») |
| O2 | Un tableau alimenté par des données | ✅ | « Données » (D179) ; tests ; parité |
| O3 | Ajouter et retirer des éléments | ✅ | Objets, `ajouter`, `sans` (D180) ; test d'interface (ajout, retrait de la PREMIÈRE ligne grâce à `index`) |
| O4 | `element` et `index` vérifiés | ✅ | R11 : permis seulement dans une répétition, réservés comme noms de variables (D181) |
| O5 | Même comportement dans le canevas, React et Vue | ✅ | Scénario d'export prolongé (ajout, retrait) : **parité aux 4 points** ; 5 expressions de plus comparées au noyau |
| O6 | Aucune régression | ✅ | 624 tests ; recette Chrome 48/48 ; recette d'export 58/58 |

**Chiffres** : **624 tests** (612 avant) ; recette Chrome **48/48** ; recette d'export **58/58** ; 6 décisions (D178 à D183) ; 5 problèmes (P20-01 à P20-05).

## 3. À retenir en 4 phrases
1. Une répétition n'ajoute **aucun nœud** au modèle : les enfants du conteneur sont un **modèle**, et c'est le rendu (canevas, React, Vue) qui le multiplie.
2. `element` et `index` sont des noms **locaux** : `.map((element, index) => …)` en React, `v-for="(element, index) in …"` en Vue, des valeurs ajoutées au contexte dans le canevas. Ce sont les mêmes noms partout.
3. Les listes ne sont jamais modifiées sur place : `ajouter` et `sans` rendent une **nouvelle** liste, que `définir` range dans la variable. C'est ce qui fait se réafficher React, et c'est plus sûr pour l'historique.
4. Un test de validation sur un arbre de **50 000 niveaux** a montré un coût quadratique caché. La vérification des noms locaux est maintenant **linéaire**, grâce à la mémorisation (P20-01).

## 4. Décisions

### D178 — « Répéter pour » : les enfants d'un conteneur sont un modèle
- **Décision** : propriété `repeterPour` (une expression qui donne une liste) sur le Conteneur, la Liste et la Grille. Dans la représentation intermédiaire, l'élément porte `repeter` ; son contenu (sous-éléments puis enfants) est répété. Une valeur qui n'est pas une liste ne répète rien (`L.liste`).
- **Alternative** : créer un nœud par élément dans le modèle. Le modèle grossirait avec les données, et il faudrait le refaire à chaque changement.

### D179 — Un tableau alimenté par des données
- **Décision** : propriété `donnees` du Tableau. S'il est rempli, le corps du tableau est **une** ligne modèle, répétée. La cellule de la colonne « prix » vaut `element["prix"]`, et la rayure est un style conditionnel `index % 2 == 1` (D175). Vide : les lignes écrites à la main (phase 12).
- **Choix** : l'en-tête **est** le nom du champ (un en-tête « nom » lit `element.nom`). C'est simple, mais les en-têtes affichés sont alors les noms des champs. Des en-têtes distincts des champs pourront venir avec les API.

### D180 — Des objets, `ajouter` et `sans` (étend D164)
- **Décision** : objets littéraux `{nom: "Pain", "prix TTC": 2}` ; `ajouter(liste, valeur)` et `sans(liste, rang)`, qui rendent une **nouvelle** liste.
- **Pourquoi pas de modification en place** : `définir` remplace la valeur d'une variable, et les deux rendus réagissent à un **remplacement** : en React, `useSyncExternalStore` compare les références ; en Vue, l'affectation déclenche la réactivité.

### D181 — `element` et `index` : permis dans une répétition, réservés ailleurs (étend R11)
- **Décision** : R11 accepte `element` et `index` pour un nœud qui a un ancêtre répété. La source de la répétition, elle, est évaluée **hors** de sa propre répétition. Ces deux noms sont interdits comme noms de variables. Hors d'une répétition, le message dit pourquoi : « « element » n'existe que dans un conteneur répété ».
- **Mise en œuvre** : la réponse « dans une répétition ? » est calculée une fois pour tout le document et mémorisée (P20-01).

### D182 — La répétition dans le code généré
- **Décision** :
  - **React** : `{L.liste(etat.prestations).map((element, index) => (<Fragment key={index}>…</Fragment>))}`. `Fragment` porte la clé, parce que le modèle peut avoir plusieurs éléments. Il est importé seulement si la page répète ;
  - **Vue** : `<template v-for="(element, index) in L.liste(L.etat.prestations)" :key="index">` ;
  - `versJs` écrit `element` et `index` tels quels : ce sont des noms locaux, pas des variables de l'état.
- **Limite** : la clé est le **rang**. Si l'on retire un élément du milieu, React réutilise les éléments suivants. C'est sans conséquence pour des affichages, mais un champ **non relié** dans un modèle répété garderait sa saisie au mauvais rang. Une clé tirée des données (`element.id`) pourra être proposée plus tard.

### D183 — La répétition dans le canevas
- **Décision** : le contenu est rendu une fois par élément, chacun avec un contexte de logique où `element` et `index` sont ajoutés aux valeurs (le même interprète que pour le reste). En édition, une liste **vide** montre quand même le modèle une fois, sinon on ne pourrait pas le sélectionner. Chaque copie porte l'identifiant du nœud du modèle : cliquer sur n'importe quelle copie sélectionne ce nœud.

## 5. Problèmes

- **P20-01 — Les tests du noyau ne finissaient plus.** En cherchant fichier par fichier, puis groupe par groupe, j'ai trouvé le test « un arbre très profond » (50 000 niveaux). Pour savoir si un nœud est dans une répétition, je remontais **tous** ses ancêtres, avec en plus un `Object.keys` à chaque fois : environ 50 000 × 50 000 opérations. Correction : un calcul mémorisé, linéaire (0,7 s). **Leçon** : la règle R11 tourne après **chaque** commande et sur des documents arbitraires ; son coût compte autant que sa justesse. Le test de profondeur, écrit en phase 1 pour la pile d'appels, a aussi servi pour le temps de calcul.
- **P20-02 — Un test aléatoire du format imbriqué échouait parfois.** Contre-exemple : `visibleSi = "primaire"` sur la racine. Le schéma l'accepte (c'est un texte), l'import le refuse (variable inconnue). Ce n'est pas une contradiction : **R11 n'est pas exprimable** en JSON Schema, puisqu'elle analyse un langage et relie des nœuds. Ses codes ont rejoint la liste des règles non exprimables du test, à côté des références et de l'unicité. Le test ne le trouvait qu'occasionnellement, parce qu'il tire au hasard le nom de la propriété corrompue.
- **P20-03 — Une enveloppe inutile, retirée avant d'être livrée.** Pour estomper le modèle d'une liste vide, j'avais entouré le contenu d'un `div` en `display: contents`. Mais l'opacité ne s'applique pas à un élément sans boîte, et un `div` dans un `tbody` n'est pas du HTML valide. Le modèle est maintenant rendu tel quel.
- **P20-04** — Le tableau de démonstration n'avait pas la propriété obligatoire `lignes` (même vide) : le site devenait invalide. Le test « le site est valide » l'a signalé.
- **P20-05 — Tests mis à jour** (comportements voulus) : la liste des variables proposées a deux noms de plus.

## 6. Tests et fichiers

| Paquet | Tests |
|---|---|
| `noyau` (+2) | Objets, `ajouter`, `sans`, clé invalide ; R11 : `element` et `index` dans une répétition, hors d'une répétition, dans la source, comme nom de variable |
| `rendu-web` (+7) | 5 expressions de plus exécutées en JavaScript et comparées au noyau ; noms locaux traduits et exécutés ; « répéter pour » et tableau à données dans la représentation intermédiaire |
| `generateur-react`, `generateur-vue` (+1 chacun) | `.map` avec Fragment ; `<template v-for>` |
| `editeur` (+1) | Le site en aperçu : tableau et liste alimentés, « Ajouter » (champ remis à vide), « Retirer » de la première ligne |

**Recette Chrome P20-1** : une variable liste, une colonne répétée, `{{ index + 1 }}. {{ element.nom }}`, deux copies en édition et en aperçu ; capture 49.

**Recette d'export** : le scénario du site a 20 étapes ; le 4e point de comparaison vient après un ajout et un retrait ; parité en React et en Vue.

Fichiers :
- **noyau** : `expressions.ts` (objets, `ajouter`, `sans`, `NOMS_LOCAUX`), `logique.ts` (R11 avec noms locaux, calcul mémorisé), `composants-base.ts` (`repeterPour`, `donnees`) ;
- **rendu-web** : `element-web.ts` (`repeter`), `regles.ts` (Tableau à données, `repeter` commun), `logique-js.ts` (`liste`, objets, noms locaux), `document-site.ts` ;
- **générateurs** : `jsx.ts`, `generer.ts` (Fragment), `template.ts` (`v-for`) ;
- **éditeur** : `Canevas.tsx` (`repeter`) ;
- recettes ; test aléatoire du format imbriqué.

Capture : [captures/49-p20-liste-repetee.png](captures/49-p20-liste-repetee.png) : une colonne répétée, construite à la souris, et son texte modèle.

## 7. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 20 | Révisé en | Lien |
|---|---|---|
| *(aucune révision pour l'instant)* | | |
