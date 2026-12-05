# Phase 24, étape 4 : planifier et construire

> **Date :** 05/12/2026 · **Statut : terminée ✅**

D'après le cahier des charges joint, ou une simple demande (« fais-moi le site de ma boutique »), l'assistant **propose un plan** : les pages, leurs chemins, et ce que chacune contient. L'auteur le lit et dit oui. L'assistant **construit** alors l'application, **une page après l'autre** : chaque page passe par l'agent des phases 22 et 23, puis le **noyau juge l'application entière**. Pendant ce temps, le panneau montre « page 2 sur 4 (« Catalogue ») ». À la fin, toute la construction est **une seule modification** : un « annule » ou un Ctrl+Z la défait d'un coup.

Preuve attendue : *un cahier des charges court donne une application valide de plusieurs pages.* Sur le cahier `wax-awa.pdf`, l'application obtenue a **4 pages valides pour le noyau**. Elle contient les **18 éléments demandés sur 18**, ses liens entre pages sont justes, et le modèle n'a appelé que le service local (§4).

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── src/construction.ts            ← NOUVEAU : proposer_plan, construire_application ; plan vérifié ; retouches
├── src/app.ts                     ← les deux outils ; GET /conversations/:fil/progression
├── src/conversation.ts            ← le plan dans l'état du fil ; la consigne « plan d'abord, accord, puis construire »
├── src/outils-graphe.ts           ← ContexteOutil : plan, signal ; ResultatOutil : plan
├── src/essai-construction.ts      ← NOUVEAU : essai réel (pnpm essai:construction) ; réponses dans eval/resultats-construction/
└── test/construction.test.ts      ← NOUVEAU : 20 tests (agent doublé, VRAI noyau)
apps/editeur/
├── src/outils-conversation.ts     ← lireProgression
├── src/composants/PanneauConversation.tsx ← « construction : page X sur N (« Titre ») » pendant l'attente, visible
├── src/Construction.test.tsx      ← NOUVEAU : plan, construction, progression, une commande, Ctrl+Z
├── recette/construction.mjs       ← NOUVEAU : recette Chrome avec le VRAI modèle (pnpm recette:construction)
└── recette/progression.mjs        ← NOUVEAU : recette Chrome rapide, service doublé : la progression est VISIBLE
```

### 1.1 Deux outils, et le plan gardé dans le fil

| Outil | Ce qu'il fait | Change l'application ? |
|---|---|---|
| `proposer_plan` | Reçoit `{ pages: [{ titre, chemin, contenu }] }` (8 pages au plus). Le **code** vérifie le plan : au moins **2** pages (pour une seule, c'est `modifier_document` : blocage 9), chemins de la forme `/catalogue`, pas de chemin ni de titre en double, une page d'accueil `/`. Un bon plan est **gardé dans l'état du fil**, puis rendu au modèle avec la consigne de le montrer et d'attendre l'accord. Si une page existante a déjà du contenu, le résultat le dit : il sera remplacé. | Non |
| `construire_application` | Suit le **dernier plan** du fil. `{ pages: [2] }` reconstruit seulement la page 2. | Oui, en une seule modification |

Une nouvelle ligne de la consigne de conversation fixe l'ordre : pour plusieurs pages, `proposer_plan` d'abord, montrer le plan, attendre l'accord, puis `construire_application`. Pour une seule page ou un changement, `modifier_document` (étape 1). À chaque message, le plan du fil est rappelé dans le message système (les titres et les chemins).

### 1.2 La boucle de construction est dans le CODE

Pour chaque page du plan, le code :

1. publie la progression (`page`, `total`, `titre`, pages faites) ;
2. regarde si « Arrêter » a été demandé ; si oui, il s'arrête là ;
3. fabrique un **petit document** : les variables et requêtes de l'application, la page à construire (**vide, en premier**), et les autres pages du plan, vides elles aussi, pour que les liens aient une cible ;
4. envoie à l'agent des phases 22 et 23 (`executerAgent`) une consigne courte, par exemple :
   ```
   Remplis la page « Catalogue » (id "page-catalogue", chemin "/catalogue") : <le contenu du plan>
   Garde les textes EXACTS. Ne mets rien dans les AUTRES pages : elles sont construites à part.
   Seulement si CETTE page montre des fiches répétées (des produits, des personnes…) : UNE Carte par fiche, avec ses éléments dedans ; TOUTES les Cartes dans la Grille.
   Une photo sans adresse donnée : "source": "IMAGE".
   Un bouton ou un lien vers une autre page écrit son id dans "versPage" : « Accueil » → "n2", « Commande » → "page-commande", …
   ```
5. **retouche** la page rendue (§1.3) ;
6. remet la page à sa place dans la **vraie** application (`fusionnerPage`). Les variables nouvelles sont ajoutées avant les pages ; une variable déjà connue n'est pas ajoutée deux fois ;
7. fait juger **l'application entière** par le noyau (`depuisImbrique`). Si elle est refusée, la page est notée « ratée » avec la raison, et la construction **continue** avec la page suivante.

Le résultat dit au modèle ce qui a été fait (ici, les comptes de l'essai 3) :

```
FAIT : 4 page(s) construite(s) sur 4.
Construites :
- 1. Accueil (4 éléments, 1 image(s) d'exemple à remplacer par l'auteur)
- 2. Catalogue (15 éléments, 3 image(s) d'exemple à remplacer par l'auteur)
…
```

Si une page est ratée, elle est listée sous « Ratées (l'auteur peut demander de les reconstruire) ». Le modèle peut ensuite appeler `construire_application({ pages: [2] })`.

Les identifiants des pages sont choisis par le code. Une page qui existe déjà avec le même chemin garde son id : l'accueil `n2` du document de départ reste `n2`. Une nouvelle page reçoit `page-<chemin>`, par exemple `page-catalogue`, ou `accueil` pour `/` ; en cas de doublon, un suffixe `-2` est ajouté.

### 1.3 Les retouches du code

Ce sont trois défauts **vus dans les essais réels** (§3), que le code corrige seul, avant le jugement du noyau :

| Retouche | Ce qu'elle fait |
|---|---|
| `remplacerImagesInventees` | Une image dont la source n'apparaît **ni dans le plan, ni dans le cahier** reçoit l'image d'exemple de l'éditeur. Cela couvre une adresse inventée, le jeton « IMAGE », un nom de fichier… Une image intégrée (`data:`) est gardée. |
| `rangerCartes` | Une Carte posée **juste après** une Grille qui contient déjà des Cartes entre dans cette Grille. Comme pour un déplacement dans l'éditeur, elle perd alors les propriétés que la Grille ne fournit pas (`x`, `y`). |
| `retirerDestinationsVides` | Un `"versPage": ""` (le modèle voulait un lien sans savoir vers où) est relié à la page du plan dont le titre **répond au libellé**, si elle est **la seule** : « Commander » → Commande. Le résultat le dit (« lien(s) déduit(s) du libellé : « Commander » → Commande »). Sinon, la valeur vide est retirée et le résultat nomme le bouton (« bouton(s) sans page de destination »). Un bouton sans `versPage` (un « Envoyer ») n'est pas touché. |

### 1.4 Le panneau

Pendant l'attente, l'éditeur demande toutes les **3 secondes** `GET /conversations/:fil/progression`, et l'affiche : « … — construction : page 2 sur 4 (« Catalogue ») ». La réponse vaut `null` quand rien n'est en cours. Une erreur de cette demande est ignorée : le chronomètre continue. La réponse finale arrive comme à l'étape 2 : elle est revalidée par le noyau de l'éditeur, puis appliquée en **une** commande `remplacer-document`, ce qui permet de tout défaire d'un Ctrl+Z.

---

## 2. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D24-4a | Le modèle **propose** un plan, et ne construit **qu'après l'accord** de l'auteur | Construire 4 pages prend 10 à 25 minutes : l'auteur doit pouvoir corriger le plan avant, pas après |
| D24-4b | Le plan est **vérifié par le code** (schéma zod, puis `verifierPlan`), et **gardé dans l'état du fil** | Le modèle n'a pas à recopier le plan dans `construire_application` : il ne peut donc ni l'abîmer, ni l'oublier d'un message à l'autre (le fil est enregistré dans PostgreSQL) |
| D24-4c | La boucle « une page après l'autre » est faite par le **code**, pas par le modèle | À l'étape 3 (blocage 6), le modèle s'arrêtait après la première partie lue. Ici, il faudrait 4 à 8 appels d'outil dans un même message ; le code les fait tous, et toujours dans l'ordre |
| D24-4d | Chaque page est construite dans un **petit document** : la page vide en premier, les autres pages vides | L'agent de la phase 22 voit une page à la fois, comme pour une demande ordinaire ; les pages vides donnent leurs **id** aux liens (`versPage`), que le noyau vérifie |
| D24-4e | Le **noyau juge l'application entière** après chaque page | Une page valide seule peut casser l'ensemble, par exemple avec un lien vers une page qui n'existe pas (test « lien cassé ») |
| D24-4f | Une page ratée **n'arrête pas** la construction ; elle peut être reconstruite seule (`{ pages: [n] }`) | 3 minutes de modèle par page : refaire toute l'application pour une page coûterait 10 minutes |
| D24-4g | Toute la construction est **une seule modification** | Un « annule » dans la conversation, ou un Ctrl+Z dans l'éditeur, rend l'application d'avant, d'un seul coup |
| D24-4h | La progression passe par une **route lue toutes les 3 s**, pas par un flux | `/conversation` reste une requête JSON simple (étape 2) ; une page dure 1 à 4 minutes, donc 3 s de retard ne se voient pas |
| D24-4i | « Arrêter » est vu **entre deux pages** | Même limite qu'à l'étape 3 : la page en cours va au bout sur le GPU |
| D24-4j | Ce que le code peut corriger **sûrement** est corrigé par le code (§1.3) ; le reste est demandé au modèle par la consigne | Un réglage de consigne ne marche qu'en moyenne (§3, essais 2 et 3) ; une retouche du code marche à chaque fois, et un test le prouve |

---

## 3. Les blocages, et comment ils ont été levés

Pour chaque retouche, un test a été écrit à partir de ce que le modèle a **vraiment** rendu. Puis la retouche a été **retirée**, pour vérifier que ce test échoue alors.

### Blocage 1 : des images à des adresses inventées (essai 1)

**Constat.** L'application du premier essai réel (`eval/resultats-construction/2026-12-05-03h09/application.json`) était valide, avec 18 éléments sur 18. Mais ses images pointaient vers `https://example.com/wax-awa.jpg` et `https://via.placeholder.com/150`. Ce sont des images qui n'existent pas, et une application qui appellerait des serveurs extérieurs à chaque affichage (critère O5).

**Levée.** `remplacerImagesInventees` (§1.3). La consigne demande aussi `"source": "IMAGE"` pour une photo sans adresse, et le code remplace ce jeton de la même façon. Le résultat dit « k image(s) d'exemple à remplacer par l'auteur ».

**Preuve.** Le test unitaire couvre une adresse inventée, le jeton `IMAGE`, une adresse donnée par le cahier et une image `data:`. Le test de construction fait rendre à l'agent doublé l'adresse `https://example.com/pagne.jpg`. Avec la retouche **retirée** de la boucle, ce test échoue (« expected 'FAIT : 3 page(s) construite(s) sur 3.…' to match … »). Dans les essais 2 et 3, aucune image n'a d'adresse extérieure.

### Blocage 2 : les produits mis à plat dans la Grille (essai 1)

**Constat.** Le catalogue était **une** Grille de 3 colonnes avec 12 enfants : image, nom, prix, bouton, trois fois. Chaque rangée de la grille mélangeait les morceaux de plusieurs produits.

**Levée.** Une ligne de consigne : une Carte par fiche, les Cartes dans la Grille. C'est un réglage de consigne, donc **non déterministe**. L'essai 2 l'a confirmé : il y avait des Cartes, mais deux sur trois **hors** de la Grille (blocage 3).

### Blocage 3 : des Cartes à côté de la Grille, et une Grille en trop (essai 2)

**Constat.** Les réponses brutes de `eval/resultats-construction/2026-12-05-03h24/` montrent deux défauts :
- au catalogue, la première Carte est dans la Grille, et les deux suivantes **sous** la Grille ;
- à l'**accueil**, qui n'en demande pas, le modèle a ajouté une Grille avec une Carte « Produit 1 ». Cause probable : la ligne de consigne sur les fiches était envoyée pour toutes les pages, sans condition.

**Levée.**
1. `rangerCartes` (§1.3). En écrivant son test, un **second** piège est apparu : déplacée dans la Grille, la Carte garde ses `x` et `y`, et le noyau refuse la page (« Carte : la propriété « x » n'a de sens que dans un parent qui la fournit (ici : Grille) »). La Carte perd donc les propriétés que la Grille ne fournit pas, avec la règle même du noyau (`catalogue.proprieteDuNoeud`).
2. La ligne de consigne commence maintenant par « Seulement si CETTE page montre des fiches répétées ».

**Preuve.** Le test unitaire couvre deux Cartes égarées, qui sont rangées. Une Carte séparée de la Grille par un Texte reste en place, et une Grille sans Carte ne prend rien. Le test de construction fait rendre à l'agent doublé une Carte à côté de la Grille. Avec `rangerCartes` **retiré**, ce test échoue (`['Titre', 'Image', 'Grille', 'Carte']` au lieu de `['Titre', 'Image', 'Grille']`). Pour la consigne « Seulement si », la preuve tient à un **seul** essai : dans l'essai 3, l'accueil n'a plus de Grille. C'est une amélioration constatée, pas une garantie.

### Blocage 4 : des boutons « Commander » qui ne mènent nulle part (essai 2, puis recette 1)

**Constat.** Dans l'essai 2, les trois boutons avaient `"versPage": ""`. Le noyau l'accepte, car une chaîne vide ne désigne aucune page. Le contrôle des liens de l'essai l'a vu (❌). Dans les essais 1 et 3, les mêmes boutons menaient bien à `page-commande` : c'est une variation du modèle. Le journal de l'essai 3 en donne la raison : le plan reprend le cahier mot pour mot, et le cahier ne dit pas où mène « Commander » (blocage 7).

**Première levée, insuffisante.** Au début, le code ne faisait que retirer la valeur vide et **nommer** les boutons dans le résultat, pour que l'assistant le dise à l'auteur. La **recette 1** (§4.2) a montré que cela ne suffisait pas. Le défaut est revenu (« Catalogue (15 éléments, …, bouton(s) sans page de destination : « Commander ») », lu dans le fil enregistré dans PostgreSQL). La réponse finale du modèle ne l'a **pas** dit à l'auteur : elle affirmait au contraire que « tout » était construit selon le cahier. La recette ne l'a pas vu non plus : elle vérifiait seulement que chaque lien existant mène à une page existante.

**Levée.** Sur 4 constructions, le défaut est apparu 2 fois : c'est trop fréquent pour le laisser au modèle. Une valeur vide montre que le modèle **voulait** un lien. Le code relie donc le bouton à la page du plan dont le titre répond au libellé : mots égaux, ou un même début d'au moins 6 lettres (« command »), accents ignorés. Il ne le fait que si **une seule** page répond ; s'il en trouve deux (« Commande » et « Commandes passées »), il ne choisit pas, et nomme le bouton comme avant. Le résultat dit les liens déduits. La recette vérifie maintenant aussi les boutons « Commander », comme l'essai.

**Preuve.** Les tests unitaires couvrent quatre cas :
- « Commander » → Commande ;
- « Retour à l'accueil » → Accueil ;
- « Payer » n'a pas de page qui répond : la valeur est retirée et le bouton nommé ;
- un « Envoyer » sans `versPage` n'est pas touché ;
- et, si deux pages répondent, rien n'est choisi.

Le test de construction fait rendre à l'agent doublé un « Nous contacter » avec `""`, qui doit mener à `page-contact`. Avec la déduction **retirée**, ces deux tests échouent.

### Blocage 5 : un lien vers une page qui n'existe pas

**Constat.** C'est un risque prévu, pas un défaut vu. Une page construite seule peut être valide, alors que son bouton mène vers un id absent de l'application.

**Levée.** Le noyau juge l'application **entière** après chaque page (D24-4e). La page fautive est notée « refusée par le noyau (…) », et les autres sont gardées.

**Preuve.** C'est le test « lien cassé » : l'agent doublé fait mener le bouton de l'accueil vers une page absente. L'accueil est refusé, et les deux autres pages sont gardées. Avec le jugement **retiré**, ce test échoue.

### Blocage 6 : « Arrêter » pendant une construction de 10 minutes

**Levée.** Le signal est regardé avant chaque page. La progression est effacée dans un `finally`, même en cas d'arrêt ou d'erreur.

**Preuve.** C'est le test « progression / Arrêter » : l'arrêt est déclenché pendant la page 2 sur 3, et la page 3 n'est jamais demandée (l'agent est appelé 2 fois). La progression vue était « page 1 sur 3 », puis « page 2 sur 3 », et elle est vide à la fin. Avec le contrôle du signal **retiré**, ce test échoue.

### Blocage 7 : les réponses brutes ne permettaient pas d'expliquer un défaut

**Constat.** Après l'essai 2, ni le plan détaillé ni les consignes envoyées page par page n'étaient gardés : `01.json` ne contenait que le résumé « plan de 4 page(s) ». On ne pouvait donc pas savoir si le plan disait où mène « Commander ».

**Levée.** L'essai donne au service un journal propre, `DOSSIER/pages/*.jsonl` : pour chaque page, la consigne entière (avec le contenu du plan), le nombre de tours, les erreurs du noyau à chaque tour et les durées. Le journal ne garde pas le document rendu : c'est un choix de la phase 22. Le document final est dans `application.json`.

**Ce que le journal de l'essai 3 montre.** Le contenu des 4 pages du plan reprend le cahier **mot pour mot** (catalogue : « Les pagnes en grille de trois colonnes. Chaque pagne a une photo, un nom, un prix en francs CFA et un bouton « Commander ». »). Le plan ne dit donc pas où mène « Commander » : le modèle le déduit, ce qui explique la variation du blocage 4. Les pages Commande et Contact ont demandé **2 tours** chacune : au premier, le noyau a refusé des champs liés (`lieA`) à des variables qui n'existaient pas encore. L'agent a corrigé au second tour, par la boucle de la phase 22.

### Blocage 8 : la progression était dans la page, mais cachée (recette 2)

**Constat.** La recette avec le vrai modèle trouvait le texte « construction : page 1 sur 4 », car Playwright cherche dans le DOM. Mais la capture `07-construction-progression.png` montrait une bulle coupée : « L'assistant travaille… 6 s — construction : », et rien de plus. La liste des messages défilait jusqu'en bas quand le **nombre** de messages changeait, pas quand la bulle d'attente **grandissait**.

**Levée.** Le défilement suit aussi la progression (`PanneauConversation.tsx`).

**Preuve.** `pnpm recette:progression` est une recette Chrome rapide, sans modèle. Playwright double le service IA : un plan, puis une construction qui ne répond jamais, avec la progression « page 2 sur 4 ». La recette mesure la bulle et la liste avec `getBoundingClientRect`, à 1440 × 900 et à 1280 × 720.
- **Avant** la correction : `❌ 1440 × 900 : … COUPÉE (bulle 277–325 px, liste 156–306 px)` et `❌ 1280 × 720 : … COUPÉE (bulle 304–352 px, liste 189–333 px)`.
- **Après** : 2/2, « visible en entier ».

La même mesure a été ajoutée à `recette:construction`.

### Blocage 9 : un « plan » d'une seule page (non-régression de l'étape 2)

**Constat.** Après l'ajout des deux outils, `pnpm recette:conversation` (étape 2) est tombée à **2/7**. À « Crée la page d'accueil de ma boutique… », le modèle a appelé `proposer_plan` avec **une** page, montré ce plan, puis attendu l'accord : la page n'a jamais été créée (« ✓ Plan : plan de 1 page(s) : Accueil. »). Les scénarios suivants en dépendaient. La consigne disait pourtant : « Pour une seule page ou un changement, utilise modifier_document ».

**Levée.** Ce n'est pas une nouvelle consigne : c'est le **code** qui refuse. `verifierPlan` rejette un plan de moins de 2 pages avec ce message : « un plan sert à construire PLUSIEURS pages ; pour une seule page, appelle modifier_document (sans plan, sans attendre d'accord) ». La phrase « Corrige-le et appelle de nouveau proposer_plan », qui aurait contredit ce message, n'est pas ajoutée dans ce cas.

**Preuve.**
- Un test vérifie qu'un plan d'une page est refusé, et qu'aucun plan n'est gardé. Avec le refus **retiré**, ce test échoue.
- Après la correction, `recette:conversation` repasse à **7/7**. Le fil montre exactement le chemin prévu : « ✗ Plan | ✓ Modification ». Le modèle a encore tenté un plan, l'a vu refusé, puis a créé la page par `modifier_document`, dans le même message.

### Blocage 10 : « section 3 » ou « partie 3 », de nouveau (non-régression de l'étape 3)

**Constat.** `pnpm essai:cahier` (étape 3) a raté une question sur le cahier long : « Quelles pages demande le cahier des charges ? ». Le sommaire disait :

```
- PARTIE 1 contient : « Cahier des charges … », « 1. Contexte », « 2. Objectifs », « 3. Les pages demandées », …
```

Le modèle a lu la **partie 3**, puis s'est arrêté sur « je vais chercher les pages demandées dans la PARTIE 3 ». Sur 3 nouvelles répétitions, il a lu la partie 3 **d'abord, 3 fois sur 3**. Deux fois, il a ensuite lu la partie 1 et répondu juste. À l'étape 3, il lisait la partie 1 directement, **10 fois sur 10**. C'est le blocage 7 de l'étape 3, que le mot « contient » avait suffi à lever. Avec deux outils de plus dans la consigne, il ne suffit plus.

**Levée.** Le sommaire n'a plus de numéros de section : « 3. Les pages demandées » devient « Les pages demandées ». Les formes retirées sont `3.`, `3)`, `3.2` et `III.`. Un « L Offre » reste tel quel, car un chiffre romain doit être suivi d'un point ou d'une parenthèse. Aucun nombre du sommaire ne peut donc plus être pris pour un numéro de partie.

**Preuve.** Avec le sommaire sans numéros, **3 fois sur 3** le modèle a lu la partie 1 directement et cité les 4 pages. Le prix du « Kente Royal » a été trouvé 3 fois sur 3. Les réponses brutes sont dans `eval/resultats-cahier/2026-12-05-05h05`, et celles d'avant la correction dans `…/04h48` et `…/04h54`. Un test vérifie que le sommaire ne contient plus aucun « « 3. ».

### Petits pièges

- Le test de l'éditeur comparait l'application d'après Ctrl+Z à une application « vide ». Or `documentExemple` n'a aucune Page : le test compare maintenant au document **de départ**.

---

## 4. Les essais réels

`pnpm essai:construction` passe par les vraies routes du service, avec le vrai modèle et le vrai Ollama :
1. `POST /cahier` avec `wax-awa.pdf` ;
2. « Propose-moi le plan de l'application d'après ce cahier des charges. » ;
3. « C'est bon, construis-la. ».

L'application rendue est jugée par le noyau. Puis chaque page est comparée à ce que le cahier demande, élément par élément, textes compris : 3 + 4 + 6 + 5 = **18 éléments**. Une garde thermique s'applique : pause de 15 s, et attente tant que le GPU dépasse 80 °C.

### 4.1 Les trois essais

| Essai | Changement avant l'essai | Plan | Construction | Valide | Éléments | Liens | Défauts vus dans l'application |
|---|---|---|---|---|---|---|---|
| 1 (`03h09`) | — | 54 s, 4 pages | 558 s, 4/4 | ✅ | 18/18 | ✅ | images à des adresses inventées ; produits à plat dans la Grille |
| 2 (`03h24`) | retouche des images ; consigne « une Carte par fiche » | 43 s, 4 pages | 829 s, 4/4 | ✅ | 18/18 | ❌ « Commander » → `""` | 2 Cartes sur 3 hors de la Grille ; une Grille en trop à l'accueil |
| 3 (`03h43`) | `rangerCartes`, `retirerDestinationsVides` ; « Seulement si CETTE page » | 43 s, 4 pages | **695 s, 4/4** | ✅ | **18/18** | ✅ | aucun des défauts précédents |

Bilan de l'essai 3, tel qu'il est écrit dans `bilan.txt` :

```
✅ plan proposé (plan de 4 page(s) : Accueil, Catalogue, Commande, Contact.) ; application inchangée : true
✅ construction : 4 page(s) construite(s) sur 4. en 695 s
✅ l'application rendue est VALIDE pour le noyau
✅ 4 pages : Accueil (/), Catalogue (/catalogue), Commande (/commande), Contact (/contact)
✅ page Accueil : 3/3 · Catalogue : 4/4 · Commande : 6/6 · Contact : 5/5
✅ liens entre pages : « Voir le catalogue » → page-catalogue, « Commander » → page-commande (×3), « Envoyer » → n2
✅ les 3 bouton(s) « Commander » mènent à la page Commande
✅ fiches (Cartes) hors de leur Grille : 0 ; pages avec une Grille de Cartes : Catalogue
✅ images à une adresse inventée : 0
Adresses : http://127.0.0.1:11434/api/chat
```

Durée par page (essai 3, journal) : Accueil 83 s (1 tour), Catalogue 226 s (1 tour), Commande 182 s (2 tours), Contact 204 s (2 tours). Pendant toute la construction, la seule adresse appelée a été `127.0.0.1:11434`.

### 4.2 Recette Chrome (`pnpm recette:construction`)

La recette utilise un vrai Chrome, le vrai serveur (comptes, enregistrement), le vrai service IA (fils dans PostgreSQL) et le vrai modèle. Le scénario :
1. créer un compte et une application ;
2. joindre `wax-awa.pdf` et demander le plan : le plan est montré, et la version de l'application ne change pas ;
3. « C'est bon, construis-la. » : la progression doit être vue à **au moins deux** valeurs. À la fin, l'application est relue **sur le serveur**, et la recette vérifie : 4 pages ou plus, des liens qui mènent à des pages existantes, les « Commander » vers la page Commande (depuis la recette 2), aucune Carte hors de sa Grille, aucune image extérieure ;
4. chaque page est ouverte dans l'éditeur, et capturée ;
5. **un** Ctrl+Z, qui doit rendre le nombre de pages d'avant, sur le serveur.

| Recette | Plan | Construction | Progression vue | Résultat |
|---|---|---|---|---|
| 1 | 44 s | 1 468 s | page 1, 2, 3, 4 sur 4, puis page 1 sur 1 | 5/5, mais voir ci-dessous |
| 2 (après la déduction des liens) | 45 s | 960 s | page 1, 2, 3, 4 sur 4 | **5/5**, aucune erreur dans la console |

**Ce que la recette 1 a montré, d'après le fil enregistré dans PostgreSQL :**
- **La reprise d'une page ratée a marché avec le vrai modèle (D24-4f).** Le premier appel a rendu « 3 page(s) construite(s) sur 4, 1 ratée(s) ». La page 3, Commande, avait été refusée parce que le modèle avait rendu un nœud mal formé, à chaque tour (« racine.enfants[0].enfants[1].enfants[2] : un nœud a composant (texte), … »). Le modèle a alors appelé **de lui-même** `construire_application` pour la page 3 seule (« 1 page(s) construite(s) sur 1 »), et la progression est passée à « page 1 sur 1 ». Les deux appels faisaient partie du même message, donc d'une seule modification : le Ctrl+Z a tout défait.
- **Les boutons « Commander » ne menaient nulle part.** Le résultat le disait, la réponse finale non (blocage 4).

Dans la recette 2, le modèle a mis lui-même les liens justes : la déduction n'a **pas eu à servir** dans une recette réelle. Seuls les tests la prouvent.

Les captures :
- `06-construction-plan.png` ;
- `07-construction-progression.png`, refaite par `recette:progression` après le blocage 8 ;
- `08-construction-page-1-accueil.png` à `08-construction-page-4-contact.png`.

Le catalogue y montre trois Cartes dans une Grille de 3 colonnes, chacune avec l'image d'exemple, « Produit n », un prix en FCFA et un bouton « Commander ».

`pnpm recette:progression` (sans modèle, quelques secondes) : 2/2 (blocage 8).

### 4.3 Non-régression

Les deux outils et la ligne de consigne s'ajoutent à **chaque** conversation. Les essais des étapes 2 et 3 ont donc été rejoués :

| Essai | Avant les corrections | Après |
|---|---|---|
| `recette:conversation` (étape 2) | **2/7** : un plan d'une page au lieu de créer la page (blocage 9) | **7/7** |
| `essai:cahier` (étape 3) | 12/13 : la partie 3 lue pour la section 3 (blocage 10) | cahier long : **6/6** sur 3 répétitions ; les lectures (PDF, Word, scans) sont toujours à 100 % |
| `recette:cahier` (étape 3, Chrome) | — | **4/4** : le scan lu, les 4 pages dites, l'application inchangée, le fil rouvert |

`recette:construction` n'a pas été rejouée après ces deux corrections. Elles touchent un plan d'**une** page et le sommaire d'un cahier **long**, alors que cette recette construit un plan de 4 pages d'après un cahier court. La mesure de la progression visible (blocage 8) y a été ajoutée après sa dernière exécution : elle tourne dans `recette:progression`.

### 4.4 Les tests

| Où | Tests | Ce qu'ils prouvent |
|---|---|---|
| `service-ia/test/construction.test.ts` | 20 | Plan vérifié par le code (chemins, doublons, accueil, au moins 2 pages). Ids des pages et fusion. Les trois retouches, dont la déduction des liens. Plan gardé, rien de construit avant l'accord. Construction page par page, avec une application valide et des liens justes. Une page ratée, signalée puis reconstruite seule. Un lien cassé refusé par le noyau. Progression et « Arrêter ». Dans la conversation : proposer, construire, puis « annule » qui défait tout. La route de progression. |
| `editeur/src/Construction.test.tsx` | 1 | La progression s'affiche pendant l'attente, les pages arrivent en **une** commande, et un Ctrl+Z rend l'application d'avant |

Ensemble du dépôt : **1 119 tests** réussis (3 ignorés, qui demandent un vrai PostgreSQL).

---

## 5. Limites connues

- **Des contenus d'exemple inventés.** Le cahier ne nomme aucun pagne et ne donne aucun prix. Le modèle a donc écrit « Produit 1 », « 1500 FCFA »… Ces valeurs sont plausibles, mais **rien ne les signale** à l'auteur comme des exemples, alors que les images d'exemple, elles, sont signalées.
- **La destination d'un bouton** est déduite du libellé seulement si **une** page répond (blocage 4). « Acheter » vers une page « Commande » ne répond pas : le bouton est alors seulement nommé dans le résultat.
- **La réponse finale peut dire plus que ce qui a été fait.** Dans la recette 1, l'assistant a affirmé que « les couleurs rappellent le wax (orange et vert) » et que « le site s'affiche bien sur téléphone ». Rien de cela n'a été construit : le plan ne parle que des pages, pas du thème. L'étape 5 mesurera ces affirmations sans fondement.
- **Les réglages de consigne** (« une Carte par fiche », « Seulement si CETTE page ») ont été vérifiés sur **un** essai chacun. L'étape 5 les mesurera sur plusieurs cahiers.
- **10 à 25 minutes** pour 4 pages (GPU bridé, garde thermique) : 695 s dans l'essai 3, et 1 468 s dans la recette 1, à cause d'une page refaite. La progression et « Arrêter » rendent l'attente supportable, mais pas plus courte. « Arrêter » est vu entre deux pages.
- **Le journal** garde les consignes et les erreurs, pas le document rendu à chaque tour : un défaut de mise en page se lit dans `application.json`, et non tour par tour.
- **Un plan de 8 pages au plus.** Au-delà, il faut construire en plusieurs fois (`{ pages: [...] }`), ce qui n'a pas été essayé avec le vrai modèle.
- **Une seule mise en page par page** : celle que l'agent de la phase 22 choisit. Le plan ne dit pas « deux colonnes » ou « bandeau en haut ».

---

## 6. Prochaine étape

**Étape 5 : l'évaluation.** Des fils de conversation et des cahiers des charges écrits à l'avance. Pour chacun, on mesure la validité, le respect des demandes et la durée. Chaque échec est expliqué à partir des réponses brutes. Puis la phase 24 sera close, avec le bilan des objectifs O1 à O6.
