# Phase 22, étape 3 : le manuel du modèle

> **Date :** 03/12/2026 · **Statut : terminée ✅**

L'objectif : un texte **fixe** (le « prompt système ») qui apprend au modèle ce qu'est un document pivot : les composants, les règles de réponse, la logique (variables, expressions, actions, requêtes) et des exemples complets. C'est l'étape qui compte le plus pour la qualité des réponses.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── src/
│   ├── manuel.ts         ← NOUVEAU : genererManuel(), MANUEL (le texte fixe)
│   ├── exemples.ts       ← NOUVEAU : 3 exemples complets (instruction, avant, après, résumé)
│   └── essai-manuel.ts   ← NOUVEAU : `pnpm essai:manuel`, l'essai réel avec le modèle
└── test/
    └── manuel.test.ts    ← NOUVEAU : 12 tests
```

### Les trois parties du manuel

| Partie | Taille | Écrite comment |
|---|---|---|
| Règles de réponse (9 règles numérotées) | 1,1 Ko | à la main |
| **Catalogue des 31 composants** | 7,6 Ko | **généré** depuis `composantsDeBase` du noyau |
| Logique : variables, expressions, actions, requêtes, répétition | 2,6 Ko | à la main, mais la liste des fonctions est **générée** depuis `FONCTIONS` |
| 3 exemples complets | 3,9 Ko | données dans `exemples.ts`, **validées par le noyau** |
| **Total** | **15,7 Ko ≈ 5 200 jetons** | |

Le manuel commence par une phrase de rôle (« Tu es l'assistant d'un éditeur d'applications sans code… »), puis les parties dans cet ordre : règles, catalogue, logique, exemples.

### Comment le catalogue est généré

Une ligne par composant, par exemple :

```
- Texte (sans enfants) : contenu*: texte ({{ }} permis) ; taille: petit|moyen|grand ; couleur: couleur ; … ; + mise en forme du texte ; + communes
- Requete (sans enfants ; parent : Application seulement ; non affiché) : nom*: texte (forme ^[A-Za-z_][A-Za-z0-9_]*$, unique) ; methode: GET|POST|… ; adresse*: texte ({{ }} permis) ; extraire: expression ; …
```

- `*` marque une propriété **obligatoire**.
- Chaque type devient quelques mots : `expression`, `nom de variable`, `actions`, `texte, une valeur par ligne`, les choix `a|b|c`, les bornes `nombre 1..12`, la forme imposée (`motif`) et l'unicité.
- **Ce qui se répète n'est écrit qu'une fois.** Les 5 propriétés « communes » (largeur, hauteur, fond, rotation, visibleSi) et les 10 de « mise en forme du texte » sont décrites en tête. Ensuite, chaque composant dit juste `+ communes` ou `+ mise en forme du texte`. Un composant qui n'a qu'une **partie** des communes, comme la Modale, les liste lui-même. Un test le vérifie.
- Les règles d'imbrication (`enfantsPermis`, `parentsPermis`) et les propriétés que donne un parent (les `x`, `y` des enfants d'une Page) sont écrites dans la ligne.

### Les 3 exemples

| N° | Ce qu'il montre | Pourquoi celui-là |
|---|---|---|
| 1 | « Affiche la température actuelle de Douala dans ce texte » : Requete Open-Meteo, 2 variables, `auChargement`, liaison avec `? :` | C'est **la tâche principale** de l'agent. L'adresse et le chemin `reponse.current.temperature_2m` ont été vérifiés sur la vraie API |
| 2 | Un bouton qui compte les clics : Variable, `définir`, liaison | La logique sans API |
| 3 | Une liste de produits répétée (`repeterPour`, `element`, `index`) | La répétition, le piège le plus fréquent (`element` hors répétition) |

Chaque exemple a la forme exacte d'un échange : instruction, composant sélectionné, document actuel, puis la réponse attendue `{"resume", "document"}`.

## 2. Vérifications faites

- `pnpm test` : **22 tests réussis** (10 avant, plus 12 pour le manuel). Ce que les tests garantissent :
  - avant et après de chaque exemple passent `depuisImbrique` **sans erreur** : un exemple faux n'arrive jamais au modèle ;
  - chaque bout de code cité dans les règles (`prix * quantite`, `définir compteur = compteur + 1`…) est accepté par le **vrai analyseur** du noyau ;
  - chaque composant du noyau a sa ligne, et **chaque propriété** de chaque composant est nommée quelque part ;
  - un composant **ajouté** au catalogue apparaît dans le manuel sans le toucher (avec un faux composant « Horloge ») ;
  - la table du sens des couleurs suit exactement la palette du noyau ;
  - le manuel reste sous 20 000 caractères (garde-fou).
- `pnpm typecheck` : aucune erreur.
- **Essai réel** (`pnpm essai:manuel`, `qwen3-vl:8b-instruct`, température 0,1). Trois tâches **différentes des exemples**, sur un document « Vitrine ». Chaque réponse est validée par le noyau.

### Résultats de l'essai réel

**1er passage (manuel v1)**

| Tâche | Résultat | Défaut constaté |
|---|---|---|
| « Mets ce titre en rouge et centré » | ❌ invalide | `couleurTexte: "rouge"` : la palette n'a que des noms de rôle (`danger`…) |
| « Ajoute un champ pour le prénom et un texte Bonjour + prénom » | ✅ valide | mais `prenom` démarre à `"0"` : la page afficherait « Bonjour 0 ! » |
| « Affiche la population du Cameroun » (forme de l'API donnée) | ✅ valide | requête et variable portent le même nom `populationCameroon` |

**2e passage (manuel v2, après les corrections D22-3f à D22-3h)**

| Tâche | Résultat | Durée |
|---|---|---|
| Titre rouge et centré | ❌ toujours `"rouge"` | 6,2 s |
| Champ prénom | ✅ valide, et `prenom` démarre bien à `""` | 5,7 s |
| Population | ✅ valide, requête `chargerPopulation`, variable `populationCameroon`, `extraire: reponse[0].population` (exact) | 6,6 s |

**Essai de correction** (un aperçu de l'étape 5). L'erreur du noyau est renvoyée au modèle **telle quelle** : « Titre.couleurTexte : couleur non reconnue (un nom : primaire, …, ou #rrggbb) ». Au 2e essai, le modèle écrit `"#c4352b"` (le rouge `danger`) : **valide**, en 4,1 s.

### Les mesures

| Mesure | Valeur | Ce que ça veut dire |
|---|---|---|
| Jetons d'entrée | ≈ 5 200 (manuel + document) | 16 % du contexte de 32 768 : il reste de la place pour de gros documents |
| Lecture, 1er appel | 2,4 à 2,5 s | le modèle lit tout le manuel |
| Lecture, appels suivants | **105 à 130 ms** | Ollama a **gardé en mémoire** le calcul du manuel (début identique) : ce que le guide annonçait est vérifié |
| Écriture | 3 à 6,5 s, à environ 50 jetons/s | **c'est l'écriture qui coûte**, parce que le modèle réécrit le document **complet** |

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D22-3a | Le catalogue est **généré** depuis `composantsDeBase`, pas écrit à la main | Un composant ajouté au noyau apparaît dans le manuel sans rien toucher (même idée que le schéma JSON, D58). Un test le prouve |
| D22-3b | Les **31 composants**, et non les 15 plus courants comme le suggérait le guide | Le manuel complet tient en ≈ 5 200 jetons, soit 16 % du contexte, et sa lecture est mise en cache. Surtout, si un composant manque au manuel, le modèle ne sait pas le **recopier** correctement quand il est déjà dans le document de l'utilisateur. L'option `garder` permet quand même un manuel court : on comparera les deux à l'étape 8 |
| D22-3c | Les communes et la mise en forme du texte sont écrites **une seule fois** | Sans cela, les 10 propriétés de texte se répètent dans 6 composants : le catalogue ferait environ deux fois sa taille |
| D22-3d | Les exemples sont des **données validées par le noyau** (test), au format imbriqué **sans `id`** | Un petit modèle imite les exemples : un exemple faux enseignerait une erreur. Sans `id`, c'est le format le plus simple à écrire (D71) |
| D22-3e | La réponse attendue est `{"resume", "document"}`, avec le JSON **compact** dans les exemples | Une forme fixe, facile à vérifier à l'étape 5. Le JSON compact coûte moins de jetons que le JSON indenté |
| D22-3f | Le **sens des couleurs** de la palette est écrit dans le manuel (`danger = rouge #c4352b`…), à partir de `PALETTE_PAR_DEFAUT` | Essai réel : le modèle écrivait `"rouge"`. Un test vérifie que la table suit la palette du noyau |
| D22-3g | Règle n° 6 précisée : la valeur de départ d'une Variable dépend de son type (texte `""`, nombre `"0"`, booléen `"faux"`, liste `"[]"`) | Essai réel : le modèle avait copié le `"0"` de l'ancienne règle dans une variable texte |
| D22-3h | Une requête porte un **nom d'action**, différent de sa variable (`chargerPays` / `listePays`), y compris dans l'exemple 1 (`chargerMeteo`) | Essai réel : la requête et la variable avaient le même nom. Ce n'est pas un bug (le code généré range les requêtes dans un objet à part, [logique-js.ts:133](../../packages/rendu-web/src/logique-js.ts)), mais c'est illisible pour l'utilisateur. L'exemple a été changé aussi, parce que le modèle imite les exemples plus que les règles |
| D22-3i | **Pas** de 4e exemple sur les couleurs | Le défaut « rouge » est corrigé en **un** tour de la boucle de correction (essai ci-dessus). Un exemple de plus coûterait des jetons à chaque appel pour un cas que la boucle règle déjà. À remesurer à l'étape 8 |
| D22-3j | Le manuel parle de « composant sélectionné » par son **chemin** (`racine.enfants[0].enfants[1]`) | C'est la notation des messages d'erreur de `depuisImbrique` : le modèle voit la même notation partout. Le message réel sera construit à l'étape 5 |

## 4. Les blocages rencontrés

### Blocage 1 : « rouge » malgré la règle écrite (**contourné, pas résolu dans le manuel**)

**Constat.** Après D22-3f, le manuel dit en toutes lettres « danger = rouge #c4352b … Jamais un nom comme "rouge" ». Pourtant, au 2e passage, le modèle écrit encore `couleurTexte: "rouge"`.

**Analyse.** Le mot « rouge » de l'instruction est copié tel quel. Avec un modèle de 8 milliards de paramètres, une règle perdue dans 5 200 jetons pèse moins que le mot de l'instruction. Le guide l'annonçait : un petit modèle lit mal les règles et imite les exemples.

**Ce qui a été testé.** Le tour de correction de l'étape 5, simulé : l'erreur du noyau est renvoyée telle quelle.
- **Résultat :** réponse valide au 2e essai (`#c4352b`).

**Décision.** On s'appuie sur la boucle de correction (D193) plutôt que d'alourdir le manuel (D22-3i). À mesurer à l'étape 8 : le taux de réussite **au 1er essai** et **après correction**, avec et sans un exemple sur les couleurs.

### Blocage 2 : la vérification de l'exemple météo

Le chemin `reponse.current.temperature_2m` n'a pas été écrit de mémoire. Je l'ai **vérifié** par un vrai appel :

```bash
curl 'https://api.open-meteo.com/v1/forecast?latitude=4.05&longitude=9.7&current=temperature_2m'
# → {…,"current":{"time":"2026-12-03T13:30","interval":900,"temperature_2m":30.2}}
```

Ce n'est pas un vrai blocage, mais c'est la règle : **un exemple du manuel n'invente aucun chemin**, sinon le modèle apprendrait à en inventer.

### Remarque : l'écriture coûte plus que la lecture

Avec le document complet réécrit à chaque fois (D191), le temps d'écriture grandit avec la taille du document (≈ 50 jetons/s). Pour un document de 3 000 jetons, cela ferait environ 1 minute. Ce n'est pas un problème pour les documents de la recette, mais c'est **la limite connue** de D191. Le guide prévoyait déjà la solution « commandes » pour les très gros documents. À mesurer à l'étape 8.

## 5. Comment l'utiliser

```bash
cd apps/service-ia
pnpm test               # 22 tests, sans GPU
pnpm essai:manuel       # essai réel : 3 tâches, validées par le noyau (≈ 20 s)
```

Pour lire le manuel en entier :
```bash
npx tsx -e "import('./src/manuel.ts').then(m => console.log(m.MANUEL))"
```

## 6. Étape suivante

**Étape 4 : le catalogue d'API.**
- Fichier `donnees/catalogue-api.json` : Open-Meteo, REST Countries, JSONPlaceholder, Frankfurter et la fausse API de la recette.
- `chercherApi(besoin)` choisit l'API.
- `resumerForme(json)` fait un vrai GET et rend la **forme** de la réponse (clés et types). C'est elle qui donne au modèle les vraies clés pour `extraire`, comme « Forme de sa réponse : … » dans l'essai de la population.

---

## 7. Suite : la demande de l'auteur et les réparations (03/12/2026, après-midi)

### 7.1 Où l'utilisateur écrit-il sa demande ?

**Pas encore dans l'éditeur.** Il y a trois morceaux :
- le manuel (cette étape, faite) ;
- la route `/agent` avec la boucle de correction (étape 5) ;
- **le panneau de l'éditeur** où l'on tape sa demande (étape 7).

En attendant, on peut essayer n'importe quelle demande depuis le terminal, sur une application vide :

```bash
pnpm essai:manuel "Je veux une page toute grise avec un formulaire pour obtenir les informations utiles d'un étudiant d'université, avec un bouton Valider de couleur noire."
```

### 7.2 Ce que la demande de l'auteur a révélé

| Essai | Ce que le modèle a fait | Problème |
|---|---|---|
| 1 (manuel v2) | Structure juste : la Page dans l'Application, 4 variables à côté de la page, chaque champ relié par `lieA`, `genre: email / telephone`, la page en `gris` | `"couleur": "noir"` : invalide. Et les champs étaient posés dans une Zone libre tous les 32 px : ils se seraient **chevauchés**, un champ avec son libellé faisant environ 70 px |
| 2 (manuel v3, exemple « formulaire ») | Titre, puis **Conteneur en colonne** avec 4 champs et le bouton `#000000` : mise en page correcte | `auChargement: "définir nom = \"\" ; définir prenom = \"\" ; …"` : plusieurs actions sur une ligne, séparées par « ; ». Le langage exige une action par ligne |
| 3 (avec réparations) | **Valide ✅**, avec 1 réparation signalée | – |

Le modèle a donc bien appris **la structure** du modèle pivot. Ses erreurs sont des **détails de syntaxe** (le nom d'une couleur, le séparateur d'actions), pas des erreurs d'architecture.

### 7.3 Les décisions ajoutées

| N° | Décision | Pourquoi |
|---|---|---|
| D22-3k | **Les noms de rôle du thème ne sont PAS renommés** (`danger` ne devient pas `rouge`) | `primaire`, `danger`… sont des **rôles** : si l'utilisateur change son thème, `primaire` peut devenir vert. Un nom « rouge » doit rester rouge : ce serait un mensonge dans le modèle |
| D22-3l | **Réparations déterministes** dans le service (`src/reparer.ts`), avant le noyau, et **toutes signalées** | Deux essais sur deux, le modèle a recopié le mot de l'utilisateur (« rouge », « noir ») malgré la règle. Les traduire coûte 0 ms, contre environ 4 s pour un tour de correction. Le noyau n'est pas modifié : accepter « rouge » dans le métamodèle toucherait 5 paquets (validation, schéma JSON, rendu, 2 générateurs), pour un besoin qui vient du langage naturel |
| D22-3m | Trois réparations seulement, toutes **sans ambiguïté** : couleurs (19 noms et leurs accords : noire, vertes…, plus `#000` → `#000000` et `Danger` → `danger`), actions séparées par « ; » (découpées **hors des guillemets**, et seulement si le **vrai analyseur** accepte le résultat), `x`/`y` retirés là où le parent ne les fournit pas (aucun effet) | Ce qu'il faudrait **deviner** n'est pas réparé : le noyau le refuse, et la boucle de correction s'en charge (D192, D193) |
| D22-3n | L'exemple 2 (compteur) devient **un formulaire** dans un Conteneur en colonne, avec un bouton `#000000` qui notifie, et la règle 7 explique quand utiliser un Conteneur | Le modèle imite les exemples. Après ce changement, il a choisi seul la bonne mise en page |
| D22-3o | Dans le manuel, la ligne « Jamais un nom comme rouge » est remplacée par des exemples de `#rrggbb` (noir, rouge, jaune, orange) | Une règle négative n'avait pas marché. Des valeurs à copier sont plus utiles à un petit modèle |

### 7.4 Résultat final de l'étape 3

| Tâche | Résultat | Réparation |
|---|---|---|
| Page grise + formulaire étudiant + bouton noir (demande de l'auteur) | ✅ | actions « ; » → une par ligne |
| Titre en rouge et centré | ✅ | `rouge` → `#e03131` |
| Champ prénom + Bonjour | ✅ | `x`/`y` retirés de 1 texte placé dans un Conteneur |
| Population du Cameroun | ✅ | aucune |

**4 sur 4 valides**, entre 3,7 et 10,6 s. Tests : **43 réussis**, dont 13 pour les réparations.

> **Suite à l'étape 4.** La demande de l'auteur, jouée en série (6 fois), était parfois invalide pour d'autres raisons : noms accentués, `requis` sur une ListeDeroulante, `lieA: "etudiant.nom"`. Trois réparations et une règle de plus ont été ajoutées. Résultat : **5 valides sur 6, toutes au 1er tour**. Voir [06-etape-4-le-catalogue-d-api.md](06-etape-4-le-catalogue-d-api.md), blocage 5.
