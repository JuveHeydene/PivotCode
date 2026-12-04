# Phase 23, étape 1 : la route `POST /vision`

> **Date :** 04/12/2026 · **Statut : terminée ✅**

L'objectif : qu'une image d'interface envoyée au service donne un **document pivot valide** qui la reproduit, en réutilisant tout ce que la phase 22 a construit : modèle, réparations, juge (le noyau), boucle de correction et journal.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── src/image.ts          ← NOUVEAU : l'image vérifiée dans ses OCTETS (type, dimensions, poids)
├── src/vision.ts         ← NOUVEAU : le manuel vision, executerVision, completerImages
├── src/agent.ts          + produireDocument : la boucle de correction, PARTAGÉE par /agent et /vision
├── src/manuel.ts         + options intro / regles / logique (MANUEL de l'agent inchangé, octet pour octet)
├── src/reparer.ts        + 3 réparations : « choix », « proprietes », « liste »
├── src/journal.ts        + entreeJournalVision : la taille de l'image, jamais l'image
├── src/app.ts            + POST /vision
├── eval/rejouer-vision.ts  ← NOUVEAU : pnpm eval:rejouer-vision <image> (réponses BRUTES du modèle)
├── eval/vision/rendu.ts    ← NOUVEAU : document → HTML statique → capture PNG (Playwright)
└── test/image.test.ts, test/vision.test.ts  ← NOUVEAUX (11 + 10 tests) ; reparer.test.ts : + 7
```

**Le trajet d'une demande :**

```
POST /vision { image: "<base64 ou data:…>", consigne?: "…" }
  → lireImage           signature et en-tête : PNG, JPEG, WebP, GIF ; ≤ 1024 px ; ≤ 5 Mo ; sinon 400
  → messages            [système : MANUEL_VISION] [utilisateur : « Reproduis… (L × H px) » + images: [base64]]
  → produireDocument    modèle → réparations → depuisImbrique (R1…R11) → correction (≤ 3 tours)
  → completerImages     source « IMAGE » → IMAGE_PAR_DEFAUT (pour qu'elle s'affiche)
  ← { succes, document, resume, reparations, imagesRemplacees, tours, image: {type, largeur, hauteur}, etapes, dureeMs }
```

Codes HTTP : les mêmes que pour `/agent`. **400** quand la demande ou l'image est mal formée, **503** quand le modèle ne répond pas, **200** sinon, y compris quand la reproduction échoue : c'est un résultat (`succes: false`).

## 2. Vérifications faites

- **Tests :** `apps/service-ia` en compte **159** (131 avant). Tout le dépôt en compte **812**. `typecheck` et `oxlint` ne signalent aucune erreur.
- **`image.test.ts` :** 7 **vraies** images de 37 × 23 px, fabriquées par ImageMagick : PNG, GIF, JPEG simple et **progressif**, WebP avec pertes (VP8), sans pertes (VP8L) et étendu avec transparence (VP8X). Pour chacune, le type et les dimensions sont lus dans les octets. 37 et 23 sont différents : une largeur et une hauteur inversées se verraient. Un JPEG annoncé comme `data:image/png` reste reconnu comme un JPEG.
- **`vision.test.ts` :**
  - l'image part dans le message ;
  - au 2e tour, elle est **toujours** dans la conversation ;
  - `niveau: 1` est réparé, la source `IMAGE` devient l'image par défaut, et le document est revalidé ;
  - le journal ne contient pas l'image ;
  - les cas 400 et 503 sont couverts ;
  - **chaque composant cité dans les règles de la vision existe dans le catalogue**, écrit exactement (voir le blocage 4).
- **Essai réel par HTTP** (service et modèle réels) sur la carte « Formulaire » de la vitrine, 1024 × 416 px :
  - **succès en 1 tour, 114 s** ; 4 464 jetons lus, 784 écrits ;
  - 3 réparations : `options` ×2 (sorte `liste`) et `Titre.niveau` (sorte `choix`). Sans elles, il aurait fallu au moins un tour de plus, soit environ 2 min.
  - L'entrée du journal pèse 1,3 Ko : `route: "vision"`, `image: {png, 1024 × 416, 37 746 octets}`, sans l'image.

**L'original (en haut) et la reproduction rendue (en bas)**, [phase23-etape1-formulaire.png](../reference/captures/phase23-etape1-formulaire.png) :

- ✅ les 9 composants dans l'ordre, tous les textes exacts, « Pro » choisi, la case cochée, « Envoyer » en bleu et « Annuler » en contour ;
- ❌ des champs de 300 px au lieu de pleine largeur, beaucoup d'espace vertical, les deux boutons empilés au lieu d'être côte à côte à droite, « Nom * * » (l'astérisque recopié, **plus** `requis: true` qui en ajoute un), et « Votre nom » en `valeur` au lieu d'`indication` (le texte gris d'aide).

Ces défauts de **fidélité** sont le sujet de l'étape 2 : consignes et exemples, mesurés.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D23-1a | L'image est vérifiée dans ses **octets** (signature, en-tête), sans dépendance (pas de `sharp`) | Ce que le client annonce (`data:image/png`) peut être faux. Une image refusée ici reçoit un message clair, au lieu d'une erreur obscure d'Ollama. Lire un en-tête prend quelques lignes, alors que décoder une image demanderait un module natif |
| D23-1b | PNG, JPEG, WebP et GIF ; **1024 px au plus** sur le plus grand côté ; 5 Mo au plus | Les quatre formats ont été essayés sur Ollama 0.40.19 (une image « Bonjour » en WebP et en GIF : le mot est lu). Pour 1024 px, voir D23-0b. Le service **refuse** une image plus grande au lieu de la réduire : c'est le client (l'éditeur, le jeu de test) qui la réduit, et le coût en jetons reste prévisible |
| D23-1c | Une **seule boucle** pour `/agent` et `/vision` (`produireDocument`) | Mêmes réparations, même juge, même protection contre la génération en boucle (D22-8f). Une correction faite pour l'une profite à l'autre. Les 131 tests de la phase 22 passent sans changement après l'extraction |
| D23-1d | Un **manuel vision** à part : catalogue complet, 12 règles de reproduction, **sans** la partie logique ni les exemples de l'agent | La vision reproduit l'apparence (règle 10). Les exemples de l'agent (météo, compteur) montrent des variables et des requêtes, ce que la vision ne doit pas produire. Les exemples propres à la vision sont l'étape 2 |
| D23-1e | Une Image a `"source": "IMAGE"`, remplacée **après** validation par l'image par défaut | `IMAGE_PAR_DEFAUT` fait plusieurs centaines de caractères (un SVG en `data:`). La faire recopier coûterait des jetons et des fautes de recopie |
| D23-1f | Le journal garde le type, la taille et le poids de l'image, **jamais l'image** | Une capture peut contenir des données personnelles (guide, « Pièges connus ») |
| D23-1g | Le rendu pour comparer : l'arbre de `rendu-web` écrit en **HTML statique**, capturé par Playwright | Ce sont les mêmes règles que le canevas et les générateurs. Il faut moins d'une seconde par document, contre plusieurs minutes pour construire une application React. La logique n'est pas exécutée, mais la vision n'en produit pas |

## 4. Les blocages rencontrés

### Blocage 1 : « propriété obligatoire absente » sur TOUS les nœuds, 3 tours de suite (**résolu**)

**Symptôme.** Le premier essai par HTTP échoue après 3 tours et 5 min 48 s. La **structure** est juste : un Titre, 2 ChampTexte, une ZoneTexte, une ListeDeroulante, un GroupeRadio, une CaseACocher et 2 Boutons, dans l'ordre de l'image. Mais **chaque** propriété obligatoire est « absente » : `Application.nom`, `Page.titre`, `ChampTexte.libelle`… Les 3 tours donnent les mêmes 14 erreurs.

**Diagnostic.**
1. La réponse brute de cet essai n'était pas gardée : je ne l'ai donc **pas vue**. Je l'ai rejouée avec `eval:rejouer-vision`, qui affiche les réponses brutes. Cette fois, le modèle range bien ses propriétés dans `"proprietes"` (il n'est pas déterministe) et réussit en 2 tours.
2. J'ai donc cherché quelles formes de réponse donnent **exactement** ce motif d'erreurs. J'ai fait l'expérience sur `depuisImbrique` avec des propriétés rangées sous `"properties"`, sous `"props"`, ou posées à côté de `"composant"`. Les trois donnent seulement « la propriété obligatoire … est absente », **rien d'autre**. Le format imbriqué **ignore** une clé de nœud qu'il ne connaît pas.
3. Cela explique aussi pourquoi la correction n'a rien changé : le message dit « absente », alors que le modèle croit l'avoir écrite.

**Correction.** Une réparation `proprietes` (dans `reparer.ts`) remet les propriétés dans `"proprietes"` quand c'est sans ambiguïté :
- une clé connue (`properties`, `props`, `propriétés`, `attributs`…) qui contient un objet ;
- ou une clé posée sur le nœud qui est une propriété de **ce** composant, ou une position donnée par son parent.

Ce qui est déjà dans `"proprietes"` garde la priorité, et une clé qui n'est pas une propriété reste où elle est. Un test vérifie les trois formes : sans la réparation, chacune donne bien le motif observé ; avec elle, le document est valide.

**Ce qui reste incertain.** Je ne sais pas laquelle des trois formes le modèle a écrite ce jour-là. La réparation couvre les trois, et les réponses brutes se voient maintenant avec `eval:rejouer-vision`.

### Blocage 2 : des listes écrites en tableau JSON (**résolu**)

**Symptôme**, vu dans la réponse brute du rejeu : `"options": ["Gratuite", "Pro"]` et `"options": ["Cameroun"]`, alors que le catalogue dit « texte, une valeur par ligne ».

**Correction.** La réparation `liste` remplace un tableau de valeurs simples par une valeur par ligne (`"Gratuite\nPro"`), pour les propriétés de présentation `liste` (options). Elle remplace aussi un tableau de rangées par des cellules séparées par `;`, une rangée par ligne, pour les `lignes` d'un Tableau. Un test reprend les valeurs **exactes** de la réponse brute. Dans l'essai par HTTP, cette réparation s'est appliquée deux fois.

### Blocage 3 : `"niveau": 1` refusé (**résolu, prévu avant l'essai**)

Le catalogue donne `niveau` comme un **choix** parmi les textes `"1"` à `"6"`. La phase 22 avait déjà vu ce refus (cas 28, sans exemples), et le manuel vision n'a pas d'exemples. La réparation `choix` remplace un nombre par son texte quand ce texte est l'un des choix. Un nombre hors des choix (`9`) n'est pas touché. L'essai par HTTP l'a utilisée.

### Blocage 4 : le test d'intégrité du manuel laissait passer un nom (**résolu**)

Le test qui vérifie que chaque composant cité dans les règles existe extrayait les noms avec `\b([A-Z][a-z]+(?:[A-Z][a-z]+)*)\b`. Cette expression exige une minuscule après chaque majuscule, donc `CaseACocher` (« A » suivi de « C ») n'était **pas extrait**, et donc pas vérifié. Je l'ai vu en affichant la liste extraite. L'expression est maintenant `\b([A-Z][A-Za-z]+)\b`, en ignorant les mots tout en capitales (« UNIQUEMENT »). Le test exige explicitement `CaseACocher` dans la liste.

## 5. Comment l'utiliser

```bash
cd apps/service-ia
pnpm start                                                   # le service (Ollama doit tourner)
base64 -w0 capture.png | jq -Rs '{image: .}' | curl -s -X POST http://127.0.0.1:4300/vision -H 'Content-Type: application/json' -d @-
pnpm eval:rejouer-vision capture.png "consigne facultative"   # voir les réponses brutes
```

L'image doit déjà mesurer 1024 px au plus : `convert capture.png -resize 1024x1024 capture-1024.png`.

## 6. Étape suivante

**Étape 2 : la fidélité.** Il s'agit de corriger les consignes et d'ajouter des exemples propres à la vision, en **mesurant** l'effet sur quelques images au lieu de le juger à l'œil. Les défauts de départ sont ceux du §2.
