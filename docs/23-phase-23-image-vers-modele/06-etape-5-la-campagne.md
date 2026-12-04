# Phase 23, étape 5 : la campagne de mesure

> **Date :** 04/12/2026 · **Statut : terminée ✅**

L'objectif : mesurer sur le **jeu de test** (étape 4, douze images jamais vues pendant le réglage) ce que vaut la configuration retenue à l'étape 2 (v5 : le manuel v3 et la forme imposée), face à la ligne de base (v1, le manuel de l'étape 1) et au manuel v3 **sans** la forme imposée. Il fallait aussi compléter les mesures (la **structure**) et décider de la mesure **visuelle**.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── src/mesures-vision.ts         ← distanceArbres (Zhang-Shasha) et ressemblanceStructure : la 4e mesure
├── src/reparer.ts                ← deux réparations : redescendre (« escalier ») et retirerLogique (vision seulement)
├── src/agent.ts                  ← examinerReponse(…, { sansLogique }) : retirerLogique seulement si on le demande
├── src/vision.ts                 ← executerVision demande sansLogique: true
├── eval/vision/regler.ts         ← --jeu test ; sortie dans resultats-vision/campagne-<date>/
├── eval/vision/renoter.ts        ← cherche la vérité dans les deux jeux ; sansLogique comme /vision
├── eval/vision/tableau.ts        ← colonne Structure
└── eval/resultats-vision/campagne-2026-12-04-13h47/   ← les 36 essais, leurs rendus, les deux résumés
```

### 1.1 Les mesures

| Mesure | Calcul | Ce qu'elle dit |
|---|---|---|
| **Valides** | part des documents acceptés par le noyau (`depuisImbrique`) après la boucle (3 tours au plus) | La forme et les règles R1 à R11 sont-elles respectées ? |
| **Composants F1** | précision et rappel sur le multiensemble des composants, **sans** la mise en page (Conteneur, Grille, Section…) | Les bons éléments ont-ils été reconnus ? |
| **Textes retrouvés / inventés** | textes vrais retrouvés (Levenshtein normalisée ≥ 0,9, appariement glouton) ; textes produits sans équivalent | Lecture des textes ; invention |
| **Positions x/y** | part des nœuds placés en coordonnées absolues | Le piège « tout en ZoneLibre » (guide, §3) |
| **Structure** (nouvelle) | 1 − distance d'édition d'arbres / taille du plus grand arbre, sur le sous-arbre de la Page | La **hiérarchie** : qui contient qui |

**La structure.** C'est l'algorithme de **Zhang et Shasha** (1989), écrit en TypeScript (`distanceArbres`, une soixantaine de lignes) plutôt qu'en Python avec `zss` comme le proposait le guide : une seule langue dans le service, et aucune dépendance. Chaque opération (insérer, supprimer, renommer un nœud) coûte 1. L'étiquette d'un nœud est son composant ; pour un Conteneur, c'est `Conteneur:ligne` ou `Conteneur:colonne`, car une ligne lue comme une colonne est une vraie faute de structure. Le test reprend l'exemple classique de l'article (deux arbres à distance **2**) et vérifie que la direction compte.

### 1.2 La mesure visuelle : essayée, puis écartée (preuve)

Le guide proposait un score visuel (SSIM) entre l'image donnée et le rendu de la reproduction. Je l'ai écrit (`visuel.ts`) : SSIM de Wang et al. (2004), calculé **dans Chrome** (déjà ouvert pour les rendus) sur deux `<canvas>`, en niveaux de gris, par fenêtres de F × F pixels, après avoir mis le rendu à la largeur de l'image et posé les deux sur fond blanc.

Avant de m'en servir, je l'ai **vérifié** sur dix paires dont je connaissais l'ordre attendu : une image face à elle-même, face à une **autre** interface (une ressemblance qui doit être basse), et face à des reproductions bonnes ou mauvaises de l'étape 2. Six réglages ont été essayés : pleine taille ou réduite à W px de large, fenêtres de F px, avec ou sans masque (« m » : les fenêtres blanches des deux côtés ne comptent pas).

| Paire | W0 F8 | W0 F8 m | W128 F4 | W128 F4 m | W64 F4 m | W32 F2 m |
|---|---|---|---|---|---|---|
| offres / elle-même | 1,000 | 1,000 | 1,000 | 1,000 | 1,000 | 1,000 |
| offres / connexion (**autre interface**) | 0,795 | 0,367 | 0,684 | 0,333 | 0,331 | 0,369 |
| offres / tableau (**autre interface**) | **0,796** | **0,599** | 0,661 | **0,486** | **0,479** | **0,679** |
| offres / v1 (cartes vides) | 0,815 | 0,380 | 0,743 | 0,471 | 0,382 | 0,510 |
| offres / v5 (bonne reproduction) | 0,764 | 0,299 | 0,681 | 0,372 | 0,411 | 0,508 |
| accueil / v5 empilé | 0,750 | 0,064 | 0,622 | 0,142 | 0,301 | 0,343 |
| accueil / v5 regroupé (meilleur) | 0,751 | 0,048 | 0,631 | 0,117 | 0,380 | 0,597 |
| accueil / v1 | 0,859 | 0,058 | 0,782 | 0,133 | 0,288 | 0,272 |
| profil / v1 (carte dans la carte) | 0,614 | 0,293 | 0,594 | 0,403 | 0,396 | 0,498 |
| profil / v5 (meilleur) | 0,557 | 0,333 | 0,463 | 0,308 | 0,210 | 0,338 |

**Aucun réglage ne range les paires dans le bon ordre.** Une **autre interface** (« tableau ») ressemble plus à « offres » que sa bonne reproduction v5, dans tous les réglages sauf un. La reproduction v1 aux cartes **vides** bat la v5 complète dans 5 réglages sur 6. La cause tient à la nature du SSIM : il compare des pixels alignés. Un texte décalé de 10 px, un titre un peu plus grand ou une police différente coûtent autant qu'un élément absent, alors que de grands fonds blancs se ressemblent toujours.

**Décision (D23-5b).** Pas de score visuel : un score qui classe une autre interface au-dessus d'une bonne reproduction tromperait le lecteur. `visuel.ts` a été supprimé. Les rendus de chaque essai sont gardés, pour que l'œil juge (§2.4), et la **structure** mesure la hiérarchie. Une distance perceptuelle apprise (LPIPS) demanderait Python, PyTorch et un réseau pré-entraîné : c'est une perspective, pas un ajout de fin de phase.

### 1.3 Deux réparations nées de la campagne

Une réparation n'est ajoutée que pour un défaut **vu**, **sans ambiguïté**, et elle est testée et signalée (D23-2h).

- **`escalier`** (cas « article », essai interrompu) : le modèle ferme la Page trop tôt, et les derniers éléments (« Lire la suite ») deviennent des enfants de l'**Application**. Le noyau les refuse : un Lien n'est pas permis dans une Application. La réparation `redescendre` déplace un enfant de l'Application qui n'y est **pas permis** mais **l'est** dans une Page vers la fin de la Page **précédente**. Une Variable (permise dans l'Application) et un élément placé **avant** toute Page ne sont pas touchés. Vérifié sur les 3 réponses réelles de l'essai interrompu : toutes deviennent valides, et « article » v5 obtient 1,00 / 1,00 / 1,00 en un tour.
- **`logique`** (cas « aide », v5 ; vision **seulement**) : voir le blocage 2.

## 2. Les résultats

Modèle `qwen3-vl:8b-instruct`, contexte 32 768, GPU bridé (environ 7,6 jetons/s), pause de 15 s entre deux essais et garde thermique à 80 °C (la température est restée entre 71 et 74 °C). Une exécution par cas et par variante : 36 essais, **80 minutes** de GPU.

### 2.1 Le tableau de la campagne

Les mesures F1, textes, positions et structure portent sur les documents **valides** seulement.

| Variante | Valides | Valides au 1er tour | Composants F1 | Textes retrouvés | Textes inventés | Positions x/y | Structure | Tours moy. | Durée médiane | GPU total |
|---|---|---|---|---|---|---|---|---|---|---|
| **v5** (manuel v3 + forme imposée), origine | 92 % | **11 / 12** | 86 % | 87 % | 4 % | 0 % | 76 % | **1,17** | **70 s** | **906 s** |
| **v5**, re-notée (`logique`) | **100 %** | | 83 % | 84 % | 4 % | 0 % | 73 % | | | |
| v3 (manuel v3, `json`) | 67 % | 7 / 12 | 89 % | 95 % | 4 % | 0 % | 72 % | 1,75 | 100 s | 1 471 s |
| v1 (manuel de l'étape 1, `json`), origine | 83 % | 8 / 12 | 91 % | 92 % | 5 % | 0 % | 78 % | 1,50 | 134 s | 2 441 s |
| v1, re-notée | 83 % | | 92 % | 92 % | 5 % | 0 % | 78 % | | | |

La re-notation (`renoter.ts`, D23-2g) repasse la **dernière** réponse brute de chaque essai par le code actuel. Elle ne change que le cas « aide », pour les trois variantes (la réparation `logique`). Pour v5, les trois réponses d'« aide » ont été rejouées une à une : **la première est déjà valide** avec le code actuel, avec les mêmes mesures. La boucle réelle s'arrêterait donc au **1er tour**.

Une moyenne sur les seuls valides favorise une variante qui échoue sur les cas difficiles. La comparaison juste porte sur les cas **valides des deux côtés** :

| Comparaison | Cas communs | F1 | Textes | Structure |
|---|---|---|---|---|
| v5 / v1 | 9 | 0,87 / **0,91** | 0,84 / **0,91** | 0,77 / **0,80** |
| v5 / v3 | 7 | 0,91 / **0,93** | 0,91 / **0,94** | **0,83** / 0,76 |

### 2.2 Cas par cas (F1 / textes / structure ; tours, durée)

| Cas | Difficulté | v5 | v3 | v1 |
|---|---|---|---|---|
| inscription | moyen | 0,36 / 0,17 / 0,33 (1 t, 38 s) | ❌ 3 t | **1,00 / 0,92 / 0,92** (1 t, 137 s) |
| statistiques | moyen | 0,82 / 1,00 / 0,75 (1 t, 83 s) | 0,82 / 1,00 / 0,75 (1 t, 86 s) | ❌ 3 t |
| article | moyen | **1,00 / 1,00 / 1,00** (1 t, 70 s) | ❌ 3 t | 1,00 / 1,00 / 0,90 (1 t, 107 s) |
| parametres | moyen | **0,88 / 1,00** / 0,54 (1 t, 70 s) | ❌ 3 t | 0,71 / 0,92 / 0,58 (1 t, 130 s) |
| panier | simple | 1 / 1 / 1 (1 t, 50 s) | 1 / 1 / 1 (1 t, 48 s) | 1 / 1 / 1 (1 t, 90 s) |
| equipe | difficile | 0,70 / 0,78 / 0,50 (1 t, 69 s) | **0,82 / 1,00** / 0,50 (1 t, 78 s) | 0,59 / 0,56 / 0,39 (2 t, 307 s) |
| aide (re-noté) | difficile | 0,44 / 0,50 / 0,40 (1 t\*) | 0,63 / 1,00 / 0,45 (2 t, 157 s) | **1,00 / 1,00 / 0,60** (2 t, 219 s) |
| contact | difficile | **0,82 / 1,00 / 0,67** (1 t, 76 s) | ❌ 3 t | ❌ 3 t (boucle) |
| pied | simple | 1,00 / 1,00 / 0,89 (1 t, 58 s) | identique à v5 | 1,00 / 1,00 / 0,78 (1 t, 81 s) |
| evenement | moyen | 0,92 / 0,75 / 0,80 (1 t, 58 s) | identique à v5 | **1,00 / 1,00** / 0,80 (1 t, 104 s) |
| recherche | simple | 1,00 / 0,83 / 0,90 (1 t, 56 s) | identique à v5 | 1,00 / 0,83 / **1,00** (1 t, 83 s) |
| messages | difficile | 0,96 / 1,00 / **0,95** (1 t, 115 s) | 0,96 / 1,00 / 0,48 (1 t, 113 s) | 0,87 / 1,00 / 0,81 (1 t, 217 s) |

\* d'après le rejeu des réponses gardées (§2.1).

### 2.3 Ce que disent ces chiffres

1. **v5 est la plus fiable et la plus rapide, de loin.** 11 documents valides sur 12 **au premier tour** (12 sur 12 avec la réparation `logique`), contre 7 et 8. Elle prend **2,7 fois moins** de temps GPU que v1 (906 s contre 2 441 s), et sa durée médiane (70 s) est celle d'un outil qu'on peut attendre.
2. **La forme imposée est ce qui sauve le manuel v3 sur des images neuves.** Au réglage, v3 sans schéma avait 83 % de valides ; ici, **67 %**. Les **4** échecs de v3 ont **la même** cause, vue dans les réponses brutes : des éléments qui ne sont pas des objets dans une liste `enfants`. Ce sont soit des chaînes parasites (`"enfants"`, `"enfants2"`), soit des nœuds entiers écrits **comme des chaînes**. Le modèle refait la même faute aux trois tours. Le schéma rend ces formes **impossibles** à générer.
3. **Quand v3 et v5 réussissent toutes les deux, elles écrivent souvent le même document.** Sur « statistiques », « pied », « evenement » et « recherche », les mesures sont identiques à deux décimales près. Le schéma ne change rien à une réponse déjà bien formée. Il ne change le résultat qu'à l'endroit où le modèle allait casser la forme.
4. **v1 est plus fidèle quand elle réussit**, de 4 à 7 points sur les cas communs. L'écart vient surtout de deux cas, « inscription » et « aide », où v5 perd du contenu (blocage 1). Ailleurs, v5 est égale ou meilleure (« article », « parametres », « contact », « messages »).
5. **Les composants jamais vus au réglage sont presque tous reconnus** : Section (v5), Onglets (v3, v1), Image (les trois), ZoneTexte (v5, v1). Le manuel, généré depuis le catalogue, suffit à les nommer. **Sauf les icônes** : aucune des 3 Icone de « contact » n'est écrite, par aucune variante. v5 rend les trois lignes « icône + texte » comme trois Textes seuls (rappel des composants 0,70). Une icône de 20 px sans texte est lue comme une décoration.
6. **Aucune position absolue** dans aucun des 36 essais : la règle « tout dans le flux » tient.
7. **Le défaut principal est l'omission, pas l'invention.** Les textes inventés restent rares (4 à 5 %). Les fautes qui coûtent sont du contenu **non écrit**.
8. **Les textes exacts** (promis à l'étape 2, §2.4 « Tâches ») : la tolérance de 0,9 ne cache presque rien. v5 retrouve 81 des 95 textes vrais de ses documents valides, dont **79 à l'identique**. Les 2 autres ne diffèrent que par l'apostrophe typographique (« Chiffre d’affaires » écrit « Chiffre d'affaires »). Même constat pour v3 (62 exacts sur 64) et v1 (77 sur 80) : aucune apostrophe **perdue** comme au réglage, seulement redressée.

### 2.4 Les rendus

Le contenu perdu (blocage 1) : à gauche l'image donnée, au milieu v5, à droite v1.

![contenu perdu : inscription et aide](../reference/captures/phase23-etape5-contenu-perdu.png)

La structure : « messages » (v5 garde la ligne avatar + colonne nom/message, v3 la casse) et « equipe » (v3 lit mieux les textes, mais les badges sortent des cartes).

![structure : messages et equipe](../reference/captures/phase23-etape5-structure.png)

Sur « messages », v5 enveloppe les conversations dans une **Liste**, d'où les puces. La mesure le voit : F1 0,96 et non 1, car la Liste est un composant en trop.

## 3. Le raffinement visuel (étape 6, facultative) : non fait, et pourquoi

Le guide (A4) proposait un second tour où le modèle reçoit **l'original et le rendu de sa reproduction**, et corrige les écarts. Je ne l'ai pas fait. Les raisons, mesurées :

1. **Il n'y a pas de mesure visuelle fiable** pour dire si le raffinement aide (§1.2). Le guide demandait de « mesurer si le score visuel monte vraiment ». Avec un SSIM qui classe une autre interface au-dessus d'une bonne reproduction, cette mesure n'aurait rien prouvé.
2. **Le coût double, au moins.** Un tour de raffinement envoie **deux** images (environ 1 000 jetons d'image chacune, à lire par le GPU bridé) et régénère tout le document. La médiane passerait de 70 s à plus de 140 s par image. Il faudrait aussi un navigateur **dans le service** pour faire le rendu, alors qu'il n'en a besoin que pour l'évaluation aujourd'hui.
3. **Le défaut mesuré est l'omission, et un raffinement n'est pas la seule réponse.** Sur « inscription », le résumé du modèle cite **les quatre champs** que le document ne contient pas. Un contrôle « le résumé annonce plus que le document » coûterait zéro jeton. C'est la première piste à essayer, avant un second passage d'image (perspective, §6 du bilan).

## 4. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D23-5a | Garder **v5** comme configuration par défaut | 12 / 12 valides (11 au 1er tour), 2,7 fois moins de GPU que v1. v1 est plus fidèle sur les cas communs, mais échoue sur 2 cas sur 12 et prend 134 s en médiane |
| D23-5b | **Pas** de score visuel (SSIM) | Vérifié sur 10 paires de référence et 6 réglages : aucun ne les range dans le bon ordre (§1.2) |
| D23-5c | La structure par **Zhang-Shasha**, en TypeScript, avec la direction des Conteneurs dans l'étiquette | Une seule langue, aucune dépendance ; une ligne lue comme une colonne est une faute de structure |
| D23-5d | Comparer les variantes sur les cas **valides des deux côtés** | Une moyenne sur les seuls valides favorise la variante qui échoue sur les cas difficiles |
| D23-5e | `retirerLogique` est réservée à la **vision** (`sansLogique`) | Une reproduction n'a pas de logique (règle 10). Dans l'agent, une variable ou une requête est voulue : la retirer effacerait le travail demandé. Un test le vérifie |
| D23-5f | Pas d'étape 6 (raffinement visuel) | Pas de mesure pour la juger, coût doublé sur un GPU bridé, et une piste moins chère existe pour le défaut mesuré (§3) |

## 5. Les blocages rencontrés

### Blocage 1 : v5 perd du contenu sur « inscription » (**expliqué ; limite connue**)

**Symptôme.** v5 rend un document valide **en 38 s** avec seulement le titre et le texte d'introduction : F1 0,36, textes 0,17. Son résumé, lui, annonce « champs de saisie (nom, téléphone, niveau), un champ texte pour une question, une case à cocher, et deux boutons ». La première campagne, interrompue, avait donné le même résultat : c'est **reproductible**.

**Diagnostic.** J'ai comparé la première réponse de v3 (même manuel, **sans** schéma) sur la même image. Elle commence par **exactement** le même résumé et les mêmes deux nœuds, puis :

```
…{"composant":"Texte",…}},"enfants"]},{"composant":"ChampTexte",…
```

Après le Texte, le modèle écrit la chaîne parasite `"enfants"`, ferme la liste, et continue **hors** du Conteneur. C'est le schéma « fermer trop tôt » déjà vu à l'étape 2. Avec le schéma, cette chaîne est **interdite** dans `enfants`. Au même endroit, la seule suite permise qui suit l'intention du modèle est de **fermer** : il ferme la liste, puis tout le document. Le schéma transforme donc un document **invalide** (v3) en un document **valide mais incomplet** (v5). La réponse v5 d'« aide » montre la même chose : des Onglets sans les questions ni les réponses.

**Ce qui a été essayé, et pourquoi rien n'a été ajouté.** Une réparation ne peut pas **inventer** les champs manquants : ils ne sont dans aucune réponse v5. Une règle de plus dans le manuel a déjà été mesurée comme inutile, voire nuisible (D23-2h). La piste retenue, le contrôle du résumé face au document, est décrite au §3. C'est une limite **mesurée** : 2 cas sur 12.

### Blocage 2 : « aide » échoue en v5 avec une Variable inventée (**résolu par une réparation**)

**Symptôme.** `❌ [v5] aide tours 3 157 s Variable.valeur : un texte est attendu.`

**Diagnostic.** Les trois réponses brutes, lues une à une :
- Tour 1 : `{"composant":"Onglets","proprietes":{"onglets":"Compte\nPaiement\nLivraison","variable":"ongletSelectionne",…}}`. Les onglets sont **liés** à une variable qui n'existe pas, et le noyau refuse cette référence.
- Tour 2 : pour corriger, le modèle **crée** la Variable `ongletSelectionne`, puis ajoute une **Requete** vers `https://api.example.com`, qui référence trois autres variables.
- Tour 3 : il crée ces trois Variables. L'une a `"valeur": false` pour un type texte : refus du noyau.

Chaque correction ajoutait de la **logique**, alors que la règle 10 du manuel vision dit qu'une reproduction n'en a pas. Le message d'erreur du noyau (« variable inconnue ») poussait le modèle à en **créer** une, pas à retirer la liaison.

**Correction.** `retirerLogique`, appelée après les autres réparations, **seulement** pour `/vision` (`sansLogique: true`, D23-5e). Elle retire les propriétés dont la présentation au catalogue est `actions`, `variable` ou `expression`, ainsi que les nœuds Variable et Requete. Chaque retrait est signalé (sorte `logique`). Tests : la forme réelle du 1er tour (liaison, actions d'un Bouton, Variable et Requete retirées, tout le visible gardé, document valide) ; le document reçu n'est pas modifié ; un document sans logique n'est pas touché ; dans `/vision`, les Onglets liés sont valides **au 1er tour** ; dans l'**agent**, la même variable inconnue reste une erreur.

**Vérification sur les vraies réponses.** Les trois réponses gardées, rejouées avec le code actuel, sont toutes valides (F1 0,44, textes 0,50, structure 0,40). Le contenu des onglets reste absent : c'est le blocage 1, pas la logique. La re-notation améliore aussi « aide » en v1 (F1 0,93 → 1,00) et en v3 (0,59 → 0,63), qui avaient fini par inventer une Variable de la même façon.

### Blocage 3 : « article » invalide, l'« escalier » (**résolu par une réparation**)

**Symptôme.** Au premier lancement de la campagne, « article » est refusé : un Lien est un enfant de l'Application.

**Diagnostic.** Le modèle ferme le Conteneur, puis la Page, **avant** le dernier élément. Le Lien « Lire la suite » devient alors un frère de la Page. C'est le même « fermer trop tôt », mais un cran plus haut que le `regroupement` de l'étape 2 (qui traite les frères **dans** la Page).

**Correction.** La réparation `escalier` (§1.3). Vérifiée sur les 3 réponses réelles, avec 3 tests (dont : une Variable et un élément avant toute Page ne sont pas touchés). La campagne a été **relancée** avec ce code : la première, lancée avec l'ancien code, a été arrêtée par son numéro de processus et gardée hors du dépôt.

### Blocage 4 : la première campagne ne s'arrêtait pas (**résolu**)

**Symptôme.** La campagne lancée avec l'ancien code continuait après `kill <pid>`.

**Diagnostic.** `ps` montre une chaîne de quatre processus : `pnpm`, puis un `sh -c` qui installe un `trap … INT` (il ne relaie que SIGINT), puis `tsx`, puis Node. `kill` envoie SIGTERM au premier, et le signal ne descend pas jusqu'au Node qui fait le travail. Je n'ai pas cherché plus loin la raison exacte : il suffisait d'arrêter le bon processus.

**Correction.** SIGINT, puis SIGKILL sur le processus **Node** trouvé par `ps` (son numéro, jamais `pkill -f`, qui pourrait viser d'autres processus du même nom). `ps` a ensuite confirmé qu'il n'en restait aucun. Le dossier de résultats incomplet a été déplacé hors du dépôt avant de relancer.

### Blocage 5 : v1 « contact » tourne en boucle (**non résolu, compté comme un échec**)

**Symptôme.** `❌ [v1] contact tours 3 657 s Le modèle a répété le même texte sans fin (Ollama : « prediction aborted, token repeat limit reached »).`

**Diagnostic.** C'est la boucle de génération déjà vue à l'étape 2 avec le format `json`. Ollama l'arrête lui-même, et chaque arrêt coûte un tour. v5 réussit le même cas en 76 s. Avec une seule exécution, je ne peux pas dire que le schéma **empêche** la boucle : je constate seulement qu'elle n'a pas eu lieu avec lui. Ce n'est pas un défaut du service : il fait ce qu'il doit (un échec lisible après 3 tours). C'est une raison de plus pour la forme imposée (D23-5a).

## 6. Tests et contrôles

- `mesures-vision.test.ts` : la distance de l'exemple classique (2), la direction qui compte, et un document parfait face à lui-même (structure 1).
- `reparer.test.ts` : `escalier` (forme réelle d'« article », cas non touchés) et `retirerLogique` (forme réelle d'« aide », document reçu intact, document sans logique intact).
- `vision.test.ts` : Onglets liés → valides au 1er tour en vision ; la même réponse reste refusée par l'agent.
- Service IA : **215 tests** passent ; `tsc` ne signale rien ; `oxlint` ne signale rien dans le service.

## 7. Comment l'utiliser

```bash
cd apps/service-ia
pnpm eval:vision-regler --jeu test --variante v5,v3,v1 --pause 15 --temp-max 80   # environ 80 min
pnpm eval:vision-renoter eval/resultats-vision/campagne-2026-12-04-13h47           # les deux notes, sans GPU
```

## 8. Étape suivante

La phase est terminée : voir le [bilan](00-objectifs-et-bilan.md).
