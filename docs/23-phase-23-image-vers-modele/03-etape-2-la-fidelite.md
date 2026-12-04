# Phase 23, étape 2 : la fidélité des reproductions

> **Date :** 04/12/2026 · **Statut : terminée**

L'objectif : que la reproduction **ressemble** à l'image, et pas seulement qu'elle soit valide. À l'étape 1, le formulaire de la vitrine était valide et tous ses textes étaient justes. Mais ses champs étaient étroits, l'espace vertical trop grand, les boutons empilés, et le libellé affichait « Nom * * ». Ici, chaque changement des consignes est **mesuré** sur des images dont la bonne réponse est connue, au lieu d'être jugé à l'œil.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── src/mesures-vision.ts         ← NOUVEAU : composants (F1), textes (Levenshtein), positions absolues
├── src/json-reponse.ts           ← NOUVEAU : lecture JSON qui met bout à bout les "enfants" en double
├── src/agent.ts                  ← examinerReponse (partagée avec la re-notation) ; une génération de plus de 5 min = un tour perdu
├── src/reparer.ts                ← + "propriete" (singulier), numéros recopiés dans une Liste, regroupement dans la Page
├── src/vision.ts                 ← manuel v3 (règles 1 à 17 + un exemple) et SCHEMA_VISION par défaut (= v5)
├── eval/gpu.ts                   ← garde thermique, sortie de lancer.ts pour être partagée
├── eval/vision/
│   ├── mise-au-point.ts          ← NOUVEAU : 6 interfaces écrites à la main (la réponse attendue)
│   ├── images/                   ← leurs rendus PNG (l'entrée du modèle), produits par rendu.ts
│   ├── variantes.ts              ← NOUVEAU : les variantes (manuel et format), FIGÉES (v1 à v5)
│   ├── regler.ts                 ← NOUVEAU : pnpm eval:vision-regler --variante v1,v2
│   └── renoter.ts                ← NOUVEAU : pnpm eval:vision-renoter <dossier> (sans rappeler le modèle)
├── eval/resultats-vision/<date>/ ← une ligne par essai (avec les réponses brutes), les rendus, le résumé
└── test/                        ← json-reponse (22), mesures-vision (8), reparer (+7), agent (+2), vision (+6)
```

### 1.1 Le jeu de mise au point : des images dont la réponse est connue

Six interfaces courantes sont écrites au format imbriqué : connexion, carte de profil, en-tête d'accueil, tableau de notes, grille de trois offres, liste de tâches. Chacune est **rendue** en PNG avec les mêmes règles que le canevas et les générateurs (`rendu.ts`, D23-1g), puis la capture est rognée au contenu. L'image part au modèle, et le document écrit à la main est la réponse attendue. C'est la méthode B1 du guide : rien n'est annoté à la main.

Ce jeu sert à **régler** les consignes. Le jeu de **test** de l'étape 4 sera fait d'autres images. Régler et évaluer sur les mêmes images surestimerait le résultat. Pour la même raison, l'exemple ajouté au manuel (v3) décrit une interface absente de ce jeu, et un test le vérifie.

### 1.2 Les mesures (`mesures-vision.ts`)

| Mesure | Calcul | Pourquoi ainsi |
|---|---|---|
| **Composants** : précision, rappel, F1 | sur le **multiensemble** des composants visibles, sans la mise en page (Application, Page, Conteneur, Section, Grille, ZoneLibre, Espace) | Plusieurs structures sont justes pour une même image (un Conteneur de plus ou de moins). Ce qui compte ici, c'est d'avoir reconnu chaque élément : un Badge et pas un Bouton |
| **Textes retrouvés** | part des textes vrais appariés à un texte produit de **ressemblance ≥ 0,9** (1 − distance de Levenshtein / longueur) | Le seuil du guide (B2). « Developper » pour « Développer » passe, « Régles » pour « Réglages » (0,75) ne passe pas |
| **Textes inventés** | part des textes produits qui n'apparient aucun texte vrai | Un texte inventé est pire qu'un texte oublié : l'utilisateur doit le trouver pour l'effacer |
| **Positions x/y** | part des nœuds visibles placés en `x` / `y`, sauf l'enfant de la Page | Le piège n° 1 du guide : des coordonnées partout « ressemblent » à l'image, mais le document devient inutilisable |

Les textes visibles sont lus propriété par propriété : `contenu`, `libelle`, `texte`, `indication`, `valeur`, les options **ligne par ligne**, les cellules d'un Tableau… En revanche, `Application.nom`, `Page.titre` et `Image.description` ne se voient pas à l'écran et ne comptent pas. L'appariement est **glouton**, et un texte produit ne sert qu'une fois : un seul « Choisir » ne compte pas pour les deux boutons « Choisir » de la grille d'offres.

**Contrôle de la mesure elle-même :** chacun des six documents vrais, mesuré contre **lui-même**, obtient F1 = 1, rappel des textes = 1, 0 texte inventé et 0 position absolue (test).

## 2. Vérifications faites

### 2.1 Les variantes comparées

| Variante | Contenu | Ce qu'elle vise |
|---|---|---|
| **v1** | les 12 règles de l'étape 1, copie figée | la référence |
| **v2** | v1 + 5 règles (13 à 17) : seulement les propriétés visibles ; ni `largeur` ni `hauteur` sauf Image et Forme, `pleineLargeur` pour ce qui occupe toute la largeur ; `indication` (texte gris) contre `valeur` ; « * » → `requis` ; Carte sans titre → `"titre": ""` ; boutons côte à côte dans un Conteneur en ligne | les défauts vus sur le formulaire de l'étape 1 |
| **v3** | v2 + **un exemple** : une carte d'inscription **décrite** en mots, puis le document attendu | montrer la forme exacte au lieu de la décrire |
| **v4** | v3 + règle 18 : pas de « 1. » ni de « • » dans les Texte d'une Liste | le défaut « 1. 1. » vu sur le cas « taches » |
| **v5** | le manuel de v3, et la **forme** imposée à la génération par un schéma JSON (`SCHEMA_VISION`) | les réponses cassées de « accueil » (blocage 5) |

Chaque passage : 6 images × chaque variante, modèle `qwen3-vl:8b-instruct`, température 0,1, au plus 3 tours, une pause de 15 s entre deux essais, et un GPU sous 80 °C avant chaque essai (`eval/gpu.ts`). Les températures relevées vont de 62 à 72 °C. v1 à v4 utilisent `format: 'json'`.

### 2.2 Premier passage : v1, v2, v3 (`eval/resultats-vision/2026-12-04-11h07`)

Notes **d'origine**, puis **re-notées** avec le code de la fin de l'étape (`pnpm eval:vision-renoter`) : les mêmes réponses brutes, sans rappeler le modèle (D23-2g).

| Variante | Valides | Composants F1 | Textes retrouvés | Textes inventés | Tours moy. | Durée médiane | Jetons de sortie moy. |
|---|---|---|---|---|---|---|---|
| v1, origine | 100 % | 84 % | 65 % | 11 % | 1,17 | 103 s | 715 |
| v1, re-notée | 100 % | 92 % | 90 % | 0 % | | | |
| v2, origine | 33 % | 79 % | 70 % | 6 % | 2,33 | 176 s | 1 149 |
| v2, re-notée | 83 % | 72 % | 68 % | 5 % | | | |
| v3, origine | 83 % | 96 % | 88 % | 12 % | 1,33 | 66 s | 325 |
| **v3, re-notée** | **83 %** | **96 %** | **100 %** | **2 %** | | | |

Les mesures portent sur les documents **valides** seulement. Durées et jetons ne changent pas à la re-notation : ils viennent de l'appel au modèle.

Ce que chaque changement de note doit au code (sortie de `renoter.ts`) :

| Essai | Origine → re-notée | Cause |
|---|---|---|
| v1 profil | F1 0,50, textes 0,20 → 1,00 / 1,00 | 3 clés `"enfants"` sur la Carte : `JSON.parse` n'en gardait qu'une (blocage 1) |
| v1 taches, v3 taches | textes 0,30 / 0,40 → 1,00 | « 1. Choisir le sujet » dans une Liste numérotée (blocage 6) |
| v2 profil, accueil, taches | invalide → valide | `"propriete"` au singulier sur **chaque** nœud (blocage 2) |

### 2.3 Second passage : v3 de nouveau, et v4 (`eval/resultats-vision/2026-12-04-11h54`)

| Variante | Valides | Composants F1 | Textes retrouvés (re-notée) | Textes inventés | Tours moy. | Durée médiane | Jetons de sortie moy. |
|---|---|---|---|---|---|---|---|
| v3 | 83 % | 96 % | 100 % | 2 % | 1,00 | 78 s | 320 |
| v4 | 83 % | 90 % | 90 % | 2 % | 1,67 | 78 s | 469 |

- **v3 est reproductible** : sur les 5 cas valides, les deux passages donnent exactement les mêmes F1 (1 / 0,83 / 1 / 1 / 0,95) et les mêmes textes. La température est de 0,1, donc proche du déterministe.
- **v4 n'apporte rien** : la règle 18 n'a pas changé le cas « taches » (le modèle écrit toujours « 1. Choisir le sujet »). En revanche, elle a coïncidé avec une réponse illisible sur « connexion » (blocage 7) et une perte de contenu sur « accueil » (F1 0,71 : le titre, le texte et les boutons manquent dans le document final, rendu au 3e tour). Une règle de plus n'est pas gratuite.

### 2.4 Ce que la mesure ne voit pas : les captures

Les rendus re-notés, côte à côte (image donnée | v1 | v3) :

![profil](../reference/captures/phase23-etape2-profil.png)

*Profil :* v1 retrouve tout, avec une carte dans une carte et beaucoup de blanc. v3 garde une seule carte et la bonne largeur, mais empile l'avatar, le nom et le badge, qui sont côte à côte dans l'image. Le F1 de 0,83 vient de « Marie Ngo », écrit en Texte alors que c'est un Titre (niveau 3) : Avatar, Texte, Badge, Texte, Bouton, contre Avatar, Titre, Badge, Texte, Bouton. Il n'y a pas non plus le Conteneur en ligne de l'image.

![offres](../reference/captures/phase23-etape2-offres.png)

*Offres :* v1 met les trois Cartes dans un Conteneur, **sans aucun enfant** : leurs prix et leurs boutons manquent (F1 0,57). v3 reproduit les trois cartes avec leur contenu, et le bouton à bordure « Essayer ».

![taches](../reference/captures/phase23-etape2-taches.png)

*Tâches :* v3 a perdu les **apostrophes** : « Projet de fin détudes », « Écrire létat de léart ». La mesure les compte quand même comme retrouvés, car la ressemblance (1 − 2/22 ≈ 0,91) dépasse le seuil de 0,9. C'est une **limite connue de la mesure** : le seuil tolère une lettre mal lue par mot long, et donc aussi une ponctuation perdue. On la garde (le guide fixe 0,9), mais l'étape 4 (jeu de test) relèvera à part les textes **exacts**. v3 ajoute aussi un Titre « Statut » au-dessus du champ « Statut » : c'est le seul texte inventé (0,11 sur ce cas).

### 2.5 Le meilleur manuel : v3

v3 a le meilleur F1 (96 %), retrouve tous les textes après re-notation, et écrit **2 fois moins de jetons** que v1 (325 contre 715). C'est l'effet de l'exemple : la réponse ne recopie plus les valeurs par défaut. Elle est aussi la plus rapide (médiane 66 à 78 s contre 103 s). `REGLES_VISION` contient désormais les règles 1 à 17, et `MANUEL_VISION` y ajoute l'exemple.

Son point faible : « accueil » échoue aux **deux** passages (blocages 4 et 5).

### 2.6 Troisième passage : v5, le manuel v3 et la forme imposée (`eval/resultats-vision/2026-12-04-12h31`)

| Variante | Valides | Composants F1 | Textes retrouvés | Textes inventés | Positions absolues | Tours moy. | Durée médiane | Jetons de sortie moy. |
|---|---|---|---|---|---|---|---|---|
| v3 (second passage, re-notée) | 83 % | 96 % | 100 % | 2 % | 0 % | 1,00 | 78 s | 320 |
| **v5, origine** | **100 %** | **95 %** | **100 %** | **2 %** | 9 % ¹ | **1,00** | **63 s** | 414 |
| v5, re-notée (regroupement) | 100 % | 95 % | 100 % | 2 % | 0 % | | | |

¹ Avec la mesure corrigée au blocage 5 : 0,56 sur « accueil », 0 ailleurs. La mesure d'origine affichait 0 %.

Par cas, v5 donne : connexion 1 / 1, profil 0,83 / 1, **accueil 0,89 / 1** (raté deux fois avec v3), tableau 1 / 1, offres 1 / 1, taches 0,95 / 1 (F1 / textes). Sur les 5 cas que v3 réussissait, les F1 et les textes sont **identiques** : le schéma n'a rien changé au contenu, il a seulement rendu « accueil » possible. Les jetons moyens montent (414 contre 320) parce qu'« accueil », le plus long, compte désormais dans la moyenne. Toutes les réponses arrivent en un appel, sans coupure, entre 47 et 92 s.

**Le choix : v5** (le manuel v3 + `SCHEMA_VISION`) devient le défaut de `/vision`. Un test vérifie que `MANUEL_VISION` est **exactement** la variante v3/v5 figée, que `REGLES_VISION` est exactement `REGLES_V2`, et que l'appel au modèle part avec `format: SCHEMA_VISION`.

### 2.7 Tests et contrôles

- Service IA : **204 tests** passent (`vitest`), et **857** sur tout le dépôt (`pnpm test`) ; `tsc` ne signale rien ; `pnpm typecheck` passe sur tout le dépôt ; `oxlint` : 0 erreur (2 avertissements anciens, dans l'éditeur).
- Nouveaux tests : `json-reponse.test.ts` (22) ; `mesures-vision.test.ts` (8) ; `reparer.test.ts` (+7 : `propriete`, numéros de liste, regroupement, et à chaque fois les cas ambigus laissés intacts) ; `agent.test.ts` (+2 : la génération de plus de 5 minutes) ; `vision.test.ts` (+6 : variantes et défaut v5, « enfants » en double, `SCHEMA_VISION` avec `ajv`).

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D23-2a | Régler sur un **jeu de mise au point** distinct du jeu de test | Un réglage fait sur les images de test mesurerait la mémoire du réglage, pas la qualité |
| D23-2b | Des documents écrits à la main, **rendus** en image : la réponse attendue est connue exactement | Mesurer la fidélité demande une vérité. L'annotation à la main de captures réelles serait lente et discutable (guide, B1) |
| D23-2c | Mesurer les composants **sans la mise en page** et les textes avec une **tolérance** (≥ 0,9) | Pour ne pas compter comme des fautes des structures équivalentes ou une lettre mal lue |
| D23-2d | Chaque variante du manuel est **figée** sous un nom (`variantes.ts`) | Un résultat doit pouvoir se rejouer après un changement du manuel par défaut. v1 est la copie exacte du manuel de l'étape 1 (test) |
| D23-2e | L'exemple de la v3 est une image **décrite**, pas une image | Une image d'exemple coûterait environ 1 000 jetons et du temps de lecture à **chaque** appel, sur un GPU bridé |
| D23-2f | La capture est rognée au **contenu** de la page | Une Page a une hauteur minimale de 512 px. Le blanc en dessous ne correspond à rien dans le document, et il coûterait des jetons d'image pour rien |
| D23-2g | **Re-noter** un réglage avec le code du moment (`renoter.ts`), sans rappeler le modèle, et donner les **deux** notes | Une correction de la lecture ou des réparations change la note de réponses déjà payées en temps GPU (5 à 6 min par cas raté). Limite : seule la **dernière** réponse est re-notée. Les tours de correction qu'une meilleure lecture aurait évités ne sont pas rejoués (v2 « tableau » : sa **première** réponse est valide avec le code actuel, mais pas sa dernière) |
| D23-2h | Un défaut **systématique** et sans ambiguïté se corrige par une **réparation**, pas par une règle de plus | Mesuré : la règle 18 (v4) n'a rien changé aux numéros, et les 5 règles de v2 sans exemple ont fait **baisser** le F1 (92 → 72 %). La réparation, elle, est testée et signalée |
| D23-2i | Le manuel v3 devient le manuel par défaut ; v1 à v5 restent figées dans `variantes.ts` (manuel **et** format) | Meilleur F1, textes, durée et jetons parmi les manuels. Un test vérifie l'égalité exacte |
| D23-2j | Une génération de plus de 5 minutes coûte **un tour**, comme une boucle ; la limite de 5 minutes d'undici est gardée | Vérifié par expérience (blocage 4). Ce n'est pas une panne d'Ollama, donc ce n'est pas un 503 |
| D23-2k | `/vision` impose la **forme** du document à la génération (`SCHEMA_VISION`, `format` d'Ollama) ; `/agent` garde `'json'` | Mesuré : 6 sur 6 valides en 1 tour (contre 5 sur 6 et des boucles). Le schéma ne décrit que la forme (quelques lignes), pas le catalogue : les règles restent jugées par le noyau, et les messages d'erreur restent les siens. L'agent n'a pas été mesuré avec : il n'en change pas sans évaluation |
| D23-2l | Une réparation de plus, `regroupement`, ramène dans le flux les enfants de Page sans position | Le seul défaut de forme que le schéma laisse passer (blocage 5). Sans ambiguïté, testé, signalé |

## 4. Les blocages rencontrés

### Blocage 1 : la carte de profil perd l'avatar, le nom, le badge et le texte (**résolu**)

**Symptôme.** v1 sur « profil » : le document est valide, mais la Carte ne contient plus que le bouton « Contacter » (F1 0,50, textes 0,20).

**Diagnostic.** La réponse brute contient tout. La Carte y a **trois** clés `"enfants"` : `{"enfants": [ligne avatar, nom, badge], "enfants": [texte], "enfants": [bouton]}`. `JSON.parse` garde la **dernière** clé en double, sans erreur (c'est la règle d'ECMAScript). Les autres enfants disparaissaient donc avant même la validation, et le noyau ne pouvait rien signaler.

**Correction.** `lireJsonReponse` (`src/json-reponse.ts`) est un analyseur JSON complet. Il fait comme `JSON.parse` (même `SyntaxError` sur un texte invalide, la dernière clé gagne), **sauf** pour `"enfants"` : des listes en double sont mises **bout à bout**, dans l'ordre. C'est la seule lecture possible d'une liste d'enfants écrite en morceaux. Chaque fusion est signalée comme réparation (`sorte: 'enfants'`). Sans réparations (`reparations: false`, pour l'évaluation), c'est `JSON.parse` qui lit, comme avant. 22 tests : les échappements, les nombres, les erreurs aux mêmes endroits que `JSON.parse`, la fusion à plusieurs niveaux. Un test d'intégration rejoue la forme exacte de la réponse.

### Blocage 2 : v2 invalide sur 4 cas sur 6 (**résolu**)

**Symptôme.** v2 : « Application : la propriété obligatoire « nom » est absente », puis la même erreur pour chaque nœud, 3 tours de suite.

**Diagnostic.** Les réponses brutes rangent les propriétés sous `"propriete"` (au **singulier**), sur **chaque** nœud. C'est le motif du blocage 1 de l'étape 1 : une clé inconnue est ignorée par le format imbriqué. Mais `"propriete"` n'était pas dans la liste des autres noms connus (`properties`, `props`…), qui avait été écrite sans l'avoir vu.

**Correction.** `propriete` ajouté à `AUTRES_CLES_PROPRIETES`, avec un test sur la forme réelle. Re-notée, v2 passe de 33 % à 83 % de documents valides. Elle reste pourtant **moins bonne que v1** (F1 72 % contre 92 %) et 2 fois plus lente : seules, ses 5 règles de plus n'ont pas aidé. Ce sont les mêmes règles, **avec un exemple** (v3), qui donnent le meilleur résultat.

### Blocage 3 : la mesure comptait des textes qui ne s'affichent pas (**résolu**)

**Symptôme.** Sur « taches », **toutes** les variantes « oubliaient » les mêmes textes : « 60 » et « 3 tâches sur 5 ». Pourtant, ils n'apparaissent nulle part sur l'image vraie.

**Diagnostic.** Ce sont la `valeur` et la `description` de la BarreProgression. J'ai lu son rendu (`rendu-web/src/regles.ts`, lignes 819 à 825) : la valeur fixe la largeur de la barre et `aria-valuenow`, et la description n'est qu'un `aria-label`. Aucune des deux n'est écrite à l'écran : le modèle ne peut pas les lire sur l'image.

**Correction.** `TEXTES_VISIBLES` ne compte la `valeur` que pour ChampTexte et ZoneTexte (le texte saisi s'affiche), et plus la description de la barre. Un test le fixe (« ce qui ne s'affiche PAS ne compte pas »). Les notes d'origine des deux passages ont été recalculées avec cette mesure.

### Blocage 4 : « panne : fetch failed » après 381 s (v3, « accueil », second passage) (**résolu**)

**Symptôme.** L'essai ne rend ni document ni erreur du modèle : `executerVision` lève « fetch failed » après 381 s. Le service aurait répondu 503 (Ollama injoignable), alors qu'Ollama tournait.

**Diagnostic.**
1. Le journal d'Ollama montre deux appels pour cet essai. À 11:59:16, `500 | 1m10s` : le tour 1, coupé pour répétition. À 12:04:17, `500 | 5m0s` : le tour 2. 70 s + 300 s + la lecture de l'image font bien les 381 s. Les autres 500 de la série tombent après environ 1 min : un appel de **5 minutes pile** fait penser à un délai fixe côté client.
2. Hypothèse : `fetch` de Node (undici) abandonne une requête dont les **en-têtes** ne sont pas arrivés à temps (`headersTimeout`, 300 s par défaut). Avec `stream: false`, Ollama n'envoie ses en-têtes qu'**une fois la réponse finie**.
3. Je l'ai vérifiée par une expérience isolée : un serveur HTTP local qui accepte la requête et ne répond jamais, puis un `fetch` vers lui. Résultat : `après 300.8 s : TypeError: fetch failed | cause : HeadersTimeoutError UND_ERR_HEADERS_TIMEOUT` (Node 24.12.0, undici 7.16.0).
4. J'ai lu `ollama-js` (`fetchWithHeaders`) : il fait `return fetch(url, options)`, donc l'erreur remonte telle quelle, avec sa `cause`. Le polyfill `whatwg-fetch` qu'il importe ne remplace `fetch` que s'il manque, ce qui n'est pas le cas sous Node 24.
5. Côté Ollama, le client parti, la génération est arrêtée (le `500` du journal) : le GPU ne reste pas occupé.

**Correction.** `estTropLongue(e)` (dans `agent.ts`) reconnaît **exactement** cette cause (`e.cause.code === 'UND_ERR_HEADERS_TIMEOUT'`). Comme une boucle, l'appel coûte **un tour**, et non une panne : le modèle reçoit « au bout de 5 minutes, elle n'était pas finie. Recommence… », et l'étape est journalisée (`boucle`, « génération de plus de 5 minutes »). Un autre « fetch failed » (Ollama arrêté : `ECONNREFUSED`) reste une panne, donc un 503 (testé). La limite de 5 minutes est **gardée** : à 7,6 jetons/s, cela fait environ 2 300 jetons, 7 fois la moyenne de v3. Attendre plus longtemps ferait patienter l'utilisateur pour une génération qui a peu de chances d'aboutir.

### Blocage 5 : « accueil » échoue avec v3 aux deux passages ; la cause commune des réponses cassées (**résolu par un schéma de forme**)

**Symptôme.** Premier passage : 3 générations coupées par Ollama (« token repeat limit reached »). Second passage : une coupure, puis la génération de 5 minutes du blocage 4. Aucune réponse complète n'a jamais été vue : `reponsesBrutes` est vide.

**Diagnostic.**
1. Pour **voir** ce que le modèle écrit avant d'être coupé, j'ai rejoué ce cas en **flux** (`stream: true`), avec le même manuel v3 et la même image, en affichant le texte toutes les 30 s. Ollama le coupe à 80 s, et la fin du texte est :
   `…{"composant":"Lien",…"texte":"Contact"…}]}],"enfants":[{"composant":"Separateur",…}]},"enfants [{","composant"`
2. Lecture : après l'en-tête, le modèle **ferme** la liste d'enfants du Conteneur principal, puis ouvre une **deuxième** clé `"enfants"` sur le même objet (pour le Séparateur). Il ferme le Conteneur et se retrouve dans la liste d'enfants de la Page. Là, il écrit des **textes** (`"enfants [{"`, `"composant"`…) au lieu d'objets, et recommence jusqu'à la coupure.
3. C'est **le même geste** que dans deux autres réponses ratées. Sur « profil » v1 (blocage 1), trois clés `"enfants"` sur une Carte : là, le texte restait du JSON valide. Sur « connexion » v4 (blocage 7), des textes au lieu de nœuds dans `enfants`. Et `"propriete"` au singulier (blocage 2) est aussi une clé hors de la forme. Avec `format: 'json'`, Ollama garantit seulement **du JSON**, pas **cette** forme.
4. Ollama accepte aussi, dans `format`, un **schéma JSON** : la génération ne peut alors écrire que ce qu'il permet. La phase 22 l'a écarté pour le document (D22, schéma complet de 373 Ko). Mais un schéma de la **forme** seule est minuscule : un nœud a exactement `composant` (texte), `proprietes` (objet) et `enfants` (liste de **nœuds**, par une référence récursive `$ref`), et rien d'autre (`additionalProperties: false`). Ni les composants ni leurs propriétés n'y sont : le noyau les juge après, comme avant.

**Vérification.**
- Le même cas rejoué en flux **avec** ce schéma : Ollama l'accepte (la référence récursive aussi). La réponse finit normalement (`done_reason: stop`) en **87 s** et 587 jetons. Elle est valide (5 couleurs réparées), avec F1 0,89 et 100 % des textes.
- Puis le jeu complet, en variante **v5** (le manuel de v3 + le schéma), dans `eval/resultats-vision/2026-12-04-12h31` : **6 sur 6 valides, chacun en 1 seul tour**, sans aucune coupure (tableau du §2.6). Dans les 6 réponses brutes, aucune clé en double (vérifié en relisant chaque objet avec `object_pairs_hook`).
- Des tests (`ajv`) vérifient que le schéma **accepte** les 6 documents vrais et l'exemple du manuel, et qu'il **refuse** `"propriete"` et des textes dans `enfants`.

**Le défaut restant, vu sur la capture (pas par la mesure).** Sur « accueil », v5 a encore fermé le Conteneur trop tôt. Ne pouvant plus rouvrir `"enfants"`, il a écrit la suite comme **enfants directs de la Page** : document valide, mais une Page place ses enfants en absolu, donc tout s'est empilé en (0, 0) (capture ci-dessous, au milieu). La mesure n'a rien vu : elle ne comptait que les `x` / `y` **écrits**.
- **Mesure corrigée** : les enfants d'une Page autres que le premier, et tout ce qu'ils contiennent, comptent comme placés en absolu (testé). Recalculée sur **toutes** les réponses des trois passages, avant ce correctif : seul v5 « accueil » a ce défaut (0,56 de ses nœuds hors du flux).
- **Réparation `regroupement`** : si le premier enfant de la Page est un Conteneur en (0, 0) et qu'**aucun** des suivants n'a de position, ils vont, dans l'ordre, à la fin de ce Conteneur. Un enfant placé (comme ceux de l'agent de la phase 22), ou un premier enfant ailleurs qu'en (0, 0), ne déclenche rien (testé ; les tests de l'agent de la phase 22 passent sans changement).

![accueil](../reference/captures/phase23-etape2-accueil.png)

*De haut en bas : l'image donnée ; la réponse v5 telle quelle (tout en (0, 0)) ; la même réponse après le regroupement.* Il reste des écarts de taille : un titre de niveau 2 au lieu de 1, un texte de taille normale au lieu de « grand », et des marges de 16 px ajoutées.

### Blocage 6 : « 1. 1. Choisir le sujet » (**résolu par une réparation**)

**Symptôme.** Sur « taches », v1, v3 et v4 retrouvent 30 à 40 % des textes seulement, et 60 à 67 % de leurs textes sont « inventés ».

**Diagnostic.** Dans **toutes** les réponses, la Liste est bien `"numerotee": true`, mais ses Texte sont « 1. Choisir le sujet », « 2. Écrire l'état de l'art »… La liste affiche déjà ses numéros : l'écran montre « 1. 1. Choisir le sujet », et aucun texte n'atteint 0,9 de ressemblance. Une règle du manuel (v4, règle 18) n'y a **rien** changé : les 5 Texte ont gardé leur numéro.

**Correction.** Une réparation déterministe (`retirerNumeros`, `sorte: 'numero'`). Elle n'agit que si c'est **sans ambiguïté** :
- dans une Liste numérotée, **chaque** Texte commence par **son** numéro, dans l'ordre (« 1. », « 2) »…) ;
- dans une liste à puces, chacun commence par la **même** puce (•, -, *).

Sinon, rien n'est touché : numéros dans le désordre, un seul Texte sans numéro, une année (« 2024 en bref »), des puces mélangées… (testé). Un piège trouvé par la re-notation : sur v2, la Liste était encore invisible pour la réparation, car les propriétés de ses Texte étaient sous `"propriete"` et le parcours traite les enfants **après** le parent. Elles sont donc ramenées dans `proprietes` avant la vérification. Un test sur la forme réelle s'assure que chaque nœud n'est réparé qu'une fois. Résultat : 100 % des textes sur « taches » pour v1, v2, v3 et v4.

### Blocage 7 : « un nœud doit être un objet » (v4, « connexion ») (**expliqué : voir le blocage 5**)

**Symptôme.** v4 échoue sur « connexion » après 3 tours : `racine.enfants[0].enfants[0].enfants[4] : un nœud doit être un objet`.

**Diagnostic.** Dans la réponse brute, la liste d'enfants contient des **textes** au lieu d'objets : `"{", "composant", "Bouton", "proprietes", "libelle", "Se connecter", …`. Le modèle a recopié la forme d'un nœud mot par mot, chaque mot en chaîne. Ce n'est pas réparable sans deviner. La cause, commune avec les blocages 1 et 5, est au blocage 5, ainsi que la correction : un schéma de forme rend cette écriture impossible. Avec lui (v5), « connexion » est valide au premier tour (F1 1, textes 1).

## 5. Comment l'utiliser

```bash
cd apps/service-ia
pnpm eval:vision-regler --variante v3,v5 [--cas accueil,profil] [--pause 15] [--temp-max 80]
pnpm eval:vision-renoter eval/resultats-vision/<date-heure>   # re-note avec le code actuel, sans GPU
pnpm eval:rejouer-vision <image.png> ["précision"]             # un essai, réponses brutes affichées
```

Un passage complet (6 cas, une variante) prend 6 à 10 minutes sur le GPU bridé (7,6 jetons/s). La garde thermique attend que le GPU soit sous 80 °C avant chaque essai.

## 6. Étape suivante

**Étape 3 : le bouton « Depuis une image… » dans l'éditeur.** L'utilisateur choisit une image, voit l'attente (une à deux minutes), puis le document reproduit. La forme imposée rend l'attente plus prévisible : un seul appel sur les 6 cas, entre 47 et 92 s. Les écarts de **taille** restants (niveaux de titre, tailles de texte, marges ajoutées) seront mesurés sur le jeu de test de l'étape 4, qui n'a pas servi au réglage.
