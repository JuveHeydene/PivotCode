# Phase 22, étape 4 : le catalogue d'API

> **Date :** 03/12/2026 · **Statut : terminée ✅**

L'objectif : l'agent ne doit **jamais deviner** une API ni le chemin `extraire` (D194). Il dispose d'un catalogue d'API publiques **sans clé**, toutes vérifiées pour de vrai. Le service sait construire leur adresse, les appeler et décrire la **forme réelle** de leur réponse sous forme de chemins à recopier.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── donnees/
│   └── catalogue-api.json   ← NOUVEAU : 9 API publiques sans clé
├── src/
│   ├── api.ts               ← NOUVEAU : lireCatalogueApi, chercherApi, construireAdresse,
│   │                                    resumerForme, essayerApi, trouverLieu
│   ├── essai-api.ts         ← NOUVEAU : `pnpm essai:api`, vérification réelle de tout le catalogue
│   ├── reparer.ts           + 3 réparations (chemin « reponse », noms accentués, propriétés inconnues)
│   ├── manuel.ts            + 2 règles (« reponse » seulement dans extraire ; lieA = une variable simple)
│   └── essai-manuel.ts      la tâche « population » utilise maintenant le catalogue et la forme RÉELLE
└── test/
    ├── api.test.ts          ← NOUVEAU : 27 tests (sans Internet : faux fetch)
    └── reparer.test.ts      + 11 tests
```

### Le catalogue (`donnees/catalogue-api.json`)

| id | API | Ce qu'elle donne | Paramètres |
|---|---|---|---|
| `meteo-actuelle` | Open-Meteo | température, vent, humidité actuels | latitude, longitude |
| `previsions-meteo` | Open-Meteo | min, max et pluie sur 7 jours | latitude, longitude |
| `geocodage` | Open-Meteo | une ville → latitude, longitude, pays | ville |
| `population-pays` | Banque mondiale | population totale la plus récente | pays (code ISO, ex. CM) |
| `infos-pays` | Banque mondiale | capitale, région, niveau de revenu | pays |
| `taux-de-change` | Frankfurter (BCE) | taux du jour | base (EUR, USD…) |
| `utilisateurs-fictifs`, `articles-fictifs`, `taches-fictives` | JSONPlaceholder | des listes pour tester tableaux et répétitions | – |

Chaque entrée a un id, un nom, une description, des **mots-clés**, une adresse modèle (`…?latitude={latitude}…`), ses paramètres (avec un exemple), et un **essai** : des paramètres réels, un chemin `extraire` et le type attendu.

### Les fonctions (`src/api.ts`)

| Fonction | Rôle |
|---|---|
| `lireCatalogueApi(texte)` | lit le JSON et le **vérifie** (zod) au démarrage : forme, identifiants uniques, paramètres de l'adresse = paramètres déclarés |
| `chercherApi(besoin)` | les 3 API les plus pertinentes : un mot-clé vaut 3 points, un mot du nom ou de la description 1 point. Les mots sont comparés sans accents ni majuscules, et sur leurs 5 premières lettres (« températures » ≈ « temperature »). Le **choix final** reviendra au modèle (étape 5) |
| `construireAdresse(api, parametres)` | remplit `{nom}`, **encode** chaque valeur (« Yaoundé » → `Yaound%C3%A9`), refuse un paramètre manquant ou inconnu |
| `essayerApi(adresse)` | un vrai GET : délai maximal de 8 s, en-tête `Origin` de l'éditeur, puis le **CORS** et la forme de la réponse. Ne lève jamais d'exception |
| `resumerForme(json)` | la **forme** d'une réponse, en chemins prêts pour `extraire` (voir ci-dessous) |
| `trouverLieu(ville)` | « Douala » → latitude et longitude, pour que le modèle n'ait pas à connaître les coordonnées des villes |

### Ce que `resumerForme` donne au modèle

Pour la Banque mondiale, dont la réponse est `[métadonnées, [données]]` :

```
reponse : liste de 2 élément(s) de formes DIFFÉRENTES
reponse[0].page : nombre (ex. 1)
…
reponse[1] : liste de 1 élément(s), chacun de la forme de reponse[1][0]
reponse[1][0].country.value : texte (ex. "Cameroon")
reponse[1][0].date : texte (ex. "2025")
reponse[1][0].value : nombre (ex. 29879337)
```

Un chemin comme `reponse[1][0].value` est **impossible à deviner**. Avec cette forme, il n'y a plus qu'à le recopier.

Règles de `resumerForme` :
- une liste **homogène** est décrite par son premier élément ; une liste de **formes différentes**, élément par élément (5 au plus) ;
- une liste de valeurs simples est donnée avec 3 exemples ;
- au plus 15 clés par objet, 40 lignes et 6 niveaux de profondeur ; les textes sont coupés à 40 caractères ;
- une clé avec un tiret est écrite `reponse["temperature-max"]` ;
- le parcours se fait avec une **pile explicite** : il tient sur 10 000 niveaux de profondeur, un test le vérifie.

## 2. Vérifications faites

- `pnpm test` : **81 tests réussis**. Il y en avait 43 à la fin de l'étape 3 : 27 s'ajoutent pour `api.ts` et 11 pour les nouvelles réparations. Ils tournent **sans Internet** (faux `fetch` injecté) et sans GPU.
- `pnpm typecheck` : aucune erreur.
- **`pnpm essai:api`, en réel** :

```
✅ meteo-actuelle           637 ms  CORS oui  reponse.current.temperature_2m = 28.4
✅ previsions-meteo         292 ms  CORS oui  reponse.daily.temperature_2m_max = [32.7,31.4,…]
✅ geocodage               1126 ms  CORS oui  reponse.results[0].latitude = 4.04827
✅ population-pays          613 ms  CORS oui  reponse[1][0].value = 29879337
✅ infos-pays               156 ms  CORS oui  reponse[1][0].capitalCity = "Yaounde"
✅ taux-de-change           459 ms  CORS oui  reponse.rates.USD = 1.0856
✅ utilisateurs-fictifs     298 ms  CORS oui  reponse[0].name = "Leanne Graham"
✅ articles-fictifs         101 ms  CORS oui  reponse[0].title = "sunt aut facere…"
✅ taches-fictives          111 ms  CORS oui  reponse[0].completed = false
trouverLieu("Yaoundé") → {"nom":"Yaoundé","pays":"Cameroun","latitude":3.86667,"longitude":11.51667}
9 / 9 API vérifiées.
```

Le chemin de chaque exemple est évalué par le **vrai évaluateur d'expressions du noyau** (`evaluer`), celui qu'utilisent l'aperçu et les applications générées.

- **De bout en bout, avec le modèle.** Pour la tâche « Affiche la population du Cameroun » :
  - l'API vient du catalogue et sa forme d'un vrai appel ;
  - le modèle écrit `extraire: "reponse[1][0].value"`, ce qui est **exact**, et le document est **valide** (2 passages sur 2, avec une réparation, voir le blocage 4).

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D22-4a | **REST Countries est retirée** du catalogue, et remplacée par la **Banque mondiale** | Elle était recommandée par le guide, mais elle est abandonnée (voir le blocage 1). La v5 exige une clé envoyée dans un en-tête `Authorization`, or le composant Requete n'a pas d'en-têtes et la phase n'utilise que des API sans clé |
| D22-4b | Le catalogue est un **fichier JSON vérifié au démarrage** (zod), et non du code | On ajoute une API sans toucher au code. Une erreur dans le fichier arrête le service tout de suite, au lieu d'échouer pendant une demande |
| D22-4c | Chaque API a un **essai** (paramètres, chemin, type) et `pnpm essai:api` les vérifie **toutes**, CORS compris | Une API publique peut disparaître du jour au lendemain : c'est arrivé ici. Le CORS est vérifié parce que **les applications générées appellent l'API depuis le navigateur** : une API sans CORS marcherait dans le service, mais pas chez l'utilisateur |
| D22-4d | La forme est donnée en **chemins complets** (`reponse[1][0].value : nombre (ex. …)`), et non en schéma JSON | Le modèle doit écrire un chemin : on lui donne des chemins à recopier. C'est aussi plus court qu'un schéma |
| D22-4e | `chercherApi` est un **score simple** (mots-clés 3 points, texte 1 point), sans modèle ni plongements (*embeddings*) | 9 API : un score explicable suffit, il est testé sur 6 phrases réelles et il est instantané. Le modèle fera le choix final parmi les candidates, avec un schéma JSON qui n'autorise que leurs id (étape 5) |
| D22-4f | Le **service** fait le géocodage (`trouverLieu`), pas l'application générée | Sinon, l'application devrait enchaîner deux requêtes (ville → coordonnées → météo), ce qui est plus fragile et plus lent. Les coordonnées sont fixées une fois, dans l'adresse |
| D22-4g | Délai de connexion de Node porté de 250 ms à **2 s** par adresse (`net.setDefaultAutoSelectFamilyAttemptTimeout(2000)`) | Voir le blocage 2 : sans cela, le géocodage échoue sur cette machine |
| D22-4h | Trois réparations de plus (`src/reparer.ts`), toujours **sans ambiguïté et signalées** : (1) un chemin `reponse…` hors d'`extraire`, **identique mot pour mot** à l'`extraire` d'une requête, devient sa variable résultat ; (2) un nom de variable accentué (`prénom`) devient valide (`prenom`) **partout où il est cité**, mais jamais dans un texte entre guillemets ni dans un champ d'objet ; (3) une propriété qu'un composant **connu** n'a pas est retirée (`requis` sur une ListeDeroulante), ce qui couvre aussi les `x`/`y` d'un enfant de Conteneur | Ce sont les erreurs **répétées** des essais réels (blocages 4 et 5). La boucle de correction les règle mal : en corrigeant, le modèle a parfois **perdu** ses variables |
| D22-4i | **Pas** de réparation pour `lieA: "etudiant.nom"` (un champ relié au champ d'un objet) : une règle a été ajoutée au manuel à la place | La réparer obligerait à transformer un objet en plusieurs variables, ce qui changerait le sens d'un `corps: etudiant` envoyé à une API. C'est deviner |

## 4. Les blocages rencontrés

### Blocage 1 : REST Countries est abandonnée (trouvé en vérifiant, **résolu** par D22-4a)

**Constat.** `https://restcountries.com/v3.1/name/cameroon` répond par une redirection **301**, puis par :

```json
{ "success": false, "errors": [{ "message": "This API version has been deprecated. Please visit … to migrate to our new version (v5).", "code": "countries.version_deprecated" }] }
```

**Vérification.** J'ai lu la page d'abandon (`/docs/countries/legacy-api-deprecation`) : v1 à v4 sont coupées, et la v5 demande un compte et `Authorization: Bearer CLÉ`.

**Conséquence sur l'étape 3.** La tâche « population du Cameroun » y donnait un document **valide**, mais avec une API morte : l'application générée n'aurait jamais rien affiché. C'est l'argument le plus fort pour D194 et D22-4c : **un document valide n'est pas une application qui marche**. Il faut essayer l'API.

**Remplaçant.** La Banque mondiale (`api.worldbank.org`) : sans clé, `access-control-allow-origin: *`, vérifiée.

### Blocage 2 : « fetch failed » sur le géocodage, alors que curl réussit (**résolu** par D22-4g)

**Constat.** `essayerApi` échoue sur `geocoding-api.open-meteo.com` avec « fetch failed », 8 API sur 9. Pourtant, `curl` sur la même adresse répond 200.

**Diagnostic, étape par étape :**
1. La cause cachée de l'erreur (`e.cause`) donne `ETIMEDOUT 202.61.206.6` (IPv4), puis `ENETUNREACH 2a03:4000:…` (IPv6, injoignable depuis cette machine).
2. **Hypothèse** : depuis Node 20, une connexion essaie chaque adresse pendant **250 ms** seulement (« happy eyeballs »). Si le serveur met plus de temps, Node abandonne l'IPv4, passe à l'IPv6, et échoue.
3. **Mesure** avec `curl -w "%{time_connect}"`, 3 fois : connexion en **0,261 à 0,280 s**, donc juste au-dessus de 250 ms.
4. **Test de l'hypothèse** sur la même adresse :

| Délai par adresse | Résultat |
|---|---|
| 250 ms (défaut de Node) | ÉCHEC `ETIMEDOUT` en 317 ms |
| 2 000 ms | HTTP 200 en 1 142 ms |

**Correction.** `net.setDefaultAutoSelectFamilyAttemptTimeout(2000)` au chargement de `api.ts` (D22-4g). Résultat : 9 API sur 9.

### Blocage 3 : `resumerForme` cachait justement le bon chemin (**résolu**, trouvé par un test)

**Constat.** Première version : « une liste est décrite par son premier élément ». Le test écrit avec la vraie réponse de la Banque mondiale **a échoué**. La forme ne montrait que `reponse[0].page`, `reponse[0].total`… et **pas du tout** `reponse[1][0].value`.

**Cause.** Une hypothèse fausse : la Banque mondiale rend une liste dont les deux éléments ont des formes **différentes** (`[métadonnées, données]`).

**Correction.** On compare la « signature » des éléments : leur type, et leurs clés pour un objet. Une liste homogène est décrite par son premier élément ; sinon, chaque élément est décrit (5 au plus). Le test vérifie maintenant les deux cas.

### Blocage 4 : le modèle écrit le chemin dans le texte affiché (**résolu**, D22-4h (1))

**Constat.** Avec la vraie forme, le modèle écrit bien `extraire: "reponse[1][0].value"`. Mais dans le Texte, il écrit aussi `{{ chargementPopulation ? "…" : reponse[1][0].value }}`. Le noyau refuse : `reponse` n'existe que dans `extraire`.

**Ce qui n'a pas suffi.** Une règle ajoutée au manuel, avec un exemple, puis la formulation « chemins à recopier dans le champ extraire de la Requete, et nulle part ailleurs ». Le résultat est resté identique sur 2 essais : le modèle imite la liaison de l'exemple 1 et remplace la variable par le chemin.

**Correction.** Une réparation sans ambiguïté : le chemin du texte est **exactement** l'`extraire` de la requête `chargerPopulation`, dont la valeur va dans `populationCameroun`. On remplace donc l'un par l'autre. Un chemin différent (`reponse[1][0].date`) ou plus long (`….value.x`) n'est **pas** touché. Résultat : 2 passages sur 2 valides.

### Blocage 5 : la demande de l'auteur (formulaire étudiant), essayée en série

La demande : « Je veux une page toute grise avec un formulaire pour obtenir les informations utiles d'un étudiant d'université, avec un bouton Valider de couleur noire. »

Elle a été jouée **en série**, avec la boucle de correction de l'étape 5 simulée (au plus 3 tours, l'erreur du noyau renvoyée telle quelle). Le modèle n'est pas déterministe, même à température 0,1 : chaque série est différente.

| Version | Valides | Au 1er tour | Erreurs observées |
|---|---|---|---|
| Réparations de l'étape 3 seulement | 2 / 3 | 0 | noms accentués (`prénom`), `requis` sur une ListeDeroulante ; une série **empire** en corrigeant (elle perd ses variables) |
| + noms accentués et propriétés inconnues (D22-4h (2) et (3)) | 2 / 4 | 2 | `lieA: "etudiant.nom"` : la correction ne l'aide pas (3 tours bloqués) |
| + règle « lieA = une variable simple » (D22-4i) | **5 / 6** | **5** | 1 série invente une Requete (envoi du formulaire), avec une variable résultat non déclarée |

Les 5 formulaires valides ont tous Nom, Prénom, Courriel, Téléphone et Mention (ou Âge), plus le bouton Valider noir, sur une page grise. Durée : **16 à 28 s**, presque tout en écriture.

**À retenir pour l'étape 5.**
- La boucle de correction **ne suffit pas seule** : sur un petit modèle, un tour de correction peut empirer le document. Les réparations déterministes passent **avant**, et sont gratuites.
- Le message de correction devra dire **quoi faire**, pas seulement ce qui est faux. Par exemple : « la variable resultat n'existe pas : ajoute une Variable resultat, ou mets le nom d'une variable existante ».

## 5. Comment l'utiliser

```bash
cd apps/service-ia
pnpm test                                   # 81 tests, sans Internet ni GPU
pnpm essai:api                              # vérifie les 9 API pour de vrai
pnpm essai:api "combien d'habitants au Sénégal"   # API proposées + forme de la réponse
pnpm essai:manuel                           # 3 tâches de référence avec le modèle
pnpm essai:manuel "ta demande"              # ta demande, sur une application vide
```

## 6. Étape suivante

**Étape 5 : le flux `/agent`.** C'est la route HTTP qui assemble tout :
1. choix de l'API parmi les candidates de `chercherApi`, avec un schéma JSON qui n'autorise que leurs id ;
2. vrai appel (`essayerApi`) et géocodage si besoin ;
3. le document complet, généré avec le manuel ;
4. réparations, puis `depuisImbrique` ;
5. au plus 3 tours de correction, avec des messages qui disent **quoi faire**.
