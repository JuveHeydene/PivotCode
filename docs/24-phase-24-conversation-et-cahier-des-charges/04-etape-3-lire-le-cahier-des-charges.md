# Phase 24, étape 3 : lire le cahier des charges

> **Date :** 05/12/2026 · **Statut : terminée ✅**

L'auteur peut maintenant **joindre un cahier des charges** à la conversation : un PDF, un document Word, un texte, ou la photo d'une page. Le service en tire le texte. Les pages scannées sont lues par le modèle de vision du service (`qwen3-vl`), sans OCR à part. Le panneau **montre** à l'auteur ce qui a été lu, puis le cahier part avec le message suivant et reste dans le fil. Un cahier trop long pour le contexte du modèle est **découpé** : le modèle reçoit un sommaire, **cherche** un renseignement précis avec un outil (la recherche est faite par le code), et **lit** une partie entière avec un autre.

L'étape 4 s'appuiera sur ce texte pour **planifier et construire** les pages. Ici, l'assistant lit, répond, et ne construit rien de lui-même.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── src/cahier.ts                      ← NOUVEAU : lireCahier (PDF, Word, image, texte), htmlEnTexte, decouper
├── src/app.ts                         ← POST /cahier ; POST /conversation accepte « cahier »
├── src/conversation.ts                ← le cahier dans l'état du fil ; en entier ou en sommaire ; allegerLectures
├── src/outils-graphe.ts               ← les outils chercher_dans_cahier et lire_cahier (schémas zod, prêts pour MCP)
├── src/essai-cahier.ts                ← NOUVEAU : essai réel (pnpm essai:cahier) ; réponses brutes dans eval/resultats-cahier/
├── test/cahier.test.ts                ← NOUVEAU : 15 tests sur de VRAIS fichiers
├── test/conversation-cahier.test.ts   ← NOUVEAU : 16 tests (conversation, outils, route)
├── test/conversation-comptes.test.ts  ← + le cahier survit au redémarrage (vrai PostgreSQL)
└── test/cahiers/                      ← NOUVEAU : les fichiers de test, et le script qui les fabrique
apps/editeur/
├── src/composants/PanneauConversation.tsx ← « Joindre un cahier des charges », ce qui a été lu, 📎 sur le message
├── src/outils-conversation.ts (+ test)    ← deposerCahier, enBase64, decrireCahier
├── src/Cahier.test.tsx                    ← NOUVEAU : 6 tests (vrai noyau, service doublé)
├── src/editeur.css                        ← la pièce jointe
└── recette/cahier.mjs                     ← NOUVEAU : recette Chrome avec le VRAI modèle (pnpm recette:cahier)
```

Trois dépendances nouvelles dans `apps/service-ia`, vérifiées sur leurs fichiers de types avant usage :

| Paquet | Version | Licence | Rôle |
|---|---|---|---|
| `unpdf` | 2.2.3 | MIT | pdf.js sans navigateur : texte des pages (`extractText`), contenu des pages (`inspectPages`), rendu d'une page en image (`renderPageAsImage`) |
| `@napi-rs/canvas` | 1.2.1 | MIT | la « toile » de rendu pour `unpdf`, et la réduction des photos ; binaire précompilé, aucune bibliothèque système |
| `mammoth` | 1.13.0 | BSD-2-Clause | les `.docx` en HTML simple |

### 1.1 Lire un fichier : `lireCahier`

```
octets ─► sorte, lue dans les OCTETS (pas dans le nom du fichier)
   %PDF-        → PDF : pour chaque page,
                    du texte (≥ 20 caractères visibles)  → gardé tel quel
                    pas de texte, mais une image         → un SCAN : rendue à 1024 px, lue par le modèle
                    ni texte ni image                    → ignorée (et c'est dit)
   PK␃␄ (zip)   → Word (.docx) : mammoth → HTML → texte qui garde titres, listes, tableaux
   en-tête image → photo ou scan : réduite à 1024 px (JPEG) si plus grande, lue par le modèle
   UTF-8 valide → texte (.txt, .md)
```

Les limites, toutes annoncées dans un message en français :

| Limite | Valeur | Pourquoi |
|---|---|---|
| Taille du fichier | 15 Mo | Un PDF scanné de 8 pages en fait 2 à 5 ; au-delà, refusé avant d'être lu (413) |
| Pages d'un PDF | 80 | Le texte d'une page coûte quelques millisecondes |
| Pages lues par le modèle | 8 | Environ 70 s par page (GPU bridé) ; les suivantes sont listées dans un avertissement |
| Texte lu | 400 000 caractères | Environ 130 000 jetons, une cinquantaine de parties |

Les fichiers refusés : PDF protégé par un mot de passe, PDF abîmé, ancien Word `.doc`, OpenDocument `.odt` (avec la marche à suivre : l'enregistrer en `.docx` ou en PDF), format inconnu, fichier vide ou sans texte.

**La consigne donnée au modèle pour un scan** demande une recopie, pas un résumé : « Recopie tout le texte de cette page scannée, mot pour mot, dans l'ordre. Garde les titres, les listes et les tableaux… N'ajoute rien, ne résume pas. » La température est 0.

### 1.2 `POST /cahier`

Le corps : `{"nom": "cahier.pdf", "contenu": "<base64>"}`. La réponse : le **texte lu**, la sorte, les pages (et comment chacune a été lue), le nombre de caractères et de jetons estimés, le nombre de **parties** où le modèle le lira, les avertissements, la durée.

- **Rien n'est gardé** par cette route, et rien n'est écrit dans le journal : un cahier des charges peut être confidentiel.
- Avec les comptes, elle exige une session (401 sinon) : on ne lit pas de fichier, et on n'occupe pas le GPU, pour un inconnu.
- 400 pour un fichier refusé (avec la raison), 413 pour un fichier trop lourd, 503 si le modèle ne répond pas pendant un scan.

Le texte revient à l'éditeur, qui le **montre** (§1.4), puis le renvoie avec un message (§1.3). La route reste ainsi sans état, et l'auteur voit ce que l'IA a compris de son scan avant de s'en servir.

### 1.3 Le cahier dans la conversation

`POST /conversation` accepte un champ `cahier: {nom, texte}`. Le cahier entre dans l'**état du fil** (LangGraph) : il reste pour les messages suivants, survit au redémarrage du service (PostgresSaver), et un nouveau cahier remplace l'ancien.

| Cahier | Ce que le modèle reçoit |
|---|---|
| ≤ 6 000 jetons (estimés) | Le texte **en entier** dans les consignes, à chaque message |
| > 6 000 jetons | Un **sommaire** (« PARTIE 2 contient : « Annexe A … » »), et deux outils : `chercher_dans_cahier(texte)` et `lire_cahier(partie)` |

- **`decouper`** coupe entre deux paragraphes, de préférence **avant un titre** (une partie commence par sa section). Un paragraphe trop long est coupé entre deux lignes, puis entre deux phrases, puis n'importe où. Aucun mot n'est perdu ni ajouté (test).
- **`chercher_dans_cahier`** : la recherche est faite par le **code**, pas par le modèle. Les lignes qui contiennent le plus de mots cherchés (accents et majuscules ignorés) sont rendues d'abord, 8 au plus, chacune avec sa partie et sa section. Si rien n'est trouvé, l'outil le dit : « le cahier ne le dit pas ». C'est l'outil des renseignements précis (un prix, un nom, un horaire).
- **`lire_cahier`** rend une partie entière (« quelles pages demande le cahier ? »).
- Ces deux outils sont des outils comme les autres (nom, description, schéma zod : prêts pour MCP). Ils ne modifient pas l'application : une réponse qui n'a fait que lire ou chercher n'est pas « modifiée », et l'éditeur n'a rien à appliquer.
- **`allegerLectures`** : une partie lue (ou une recherche faite) lors d'un message **précédent** ne garde que sa première ligne dans l'historique envoyé au modèle. Sans cela, chaque lecture resterait et remplirait le contexte, message après message. Le modèle peut toujours relire une partie.
- Un **nombre** du cahier (un prix, un horaire) n'est plus « inventé » pour le garde-fou de l'étape 1 (`nombresInventes`) : le cahier compte parmi les sources.
- Le **nom** du cahier reste attaché au message de l'auteur (`additional_kwargs`) : l'éditeur l'affiche quand il rouvre le fil.

### 1.4 Le panneau

```
│ [Envoyer] [Joindre un cahier des charges]          │
│ Lecture de « scan.pdf »… 41 s (un scan : environ   │  ← pendant la lecture ; « Arrêter » la coupe
│ une minute par page)                               │
│ ┌╌ 📎 scan.pdf — PDF, 1 page scannée (lue par    ✕┐│  ← ce qui a été lu ; ✕ le retire
│ ╎   l'IA), 1 533 caractères                       ╎│
│ ╎ ▸ Voir le texte lu                              ╎│  ← le texte, tel que l'IA l'a compris
│ └╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌╌┘│
```

- Le cahier part avec le **message suivant**. Sans texte écrit, le message est « Lis le cahier des charges « … » et dis-moi ce qu'il demande. ».
- Sur le message envoyé, « 📎 scan.pdf » ; un fil rouvert le montre aussi.
- Si le message échoue ou est arrêté, le message **et** le cahier reviennent, pour renvoyer tel quel.
- Un fichier de plus de 15 Mo est refusé dans le navigateur, sans rien envoyer.

---

## 2. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D24-3a | Les scans sont lus par **qwen3-vl**, le modèle déjà chargé, sans OCR à part | Aucune dépendance de plus (Tesseract n'est pas installé) ; mesuré sur un scan : voir §4 |
| D24-3b | Une page est un scan si elle a **moins de 20 caractères visibles** et au moins une image | `inspectPages` d'unpdf donne le nombre d'images par page ; une page vide n'est pas envoyée au modèle |
| D24-3c | Les scans sont rendus et réduits à **1024 px** au plus grand côté | La même limite qu'à la phase 23 (D23-0b) ; mesuré : la page A4 du test est lue presque mot pour mot à 1024 px (§4), en 1 146 jetons d'entrée |
| D24-3d | **8 pages** lues par le modèle au plus ; un « Arrêter » est vu entre deux pages | Environ 70 s par page : 8 pages, c'est déjà 10 minutes |
| D24-3e | Word : le **HTML** de mammoth, converti par nous en texte structuré | Le texte brut de mammoth perd les numéros des listes et met chaque cellule d'un tableau sur sa ligne (essai sur `wax-awa.docx`) |
| D24-3f | Le texte lu **revient à l'éditeur**, qui le montre, puis le renvoie avec le message | L'auteur voit ce que l'IA a compris d'un scan ; la route `/cahier` reste sans état et ne garde rien |
| D24-3g | Jetons estimés à **3 caractères par jeton** | Mesuré avec le tokenizer de qwen3-vl : 3,38 à 3,47 caractères par jeton en français (§4) ; 3 surestime un peu, jamais l'inverse (Ollama couperait en silence) |
| D24-3h | En entier jusqu'à **6 000 jetons** ; au-delà, des parties de **2 500 jetons** et l'outil `lire_cahier` | Consignes, plan, historique et outils tiennent dans environ 4 000 jetons : avec 6 000 de cahier, ou 3 parties lues dans un message, on reste loin des 32 768 |
| D24-3i | Les parties lues aux messages précédents sont **allégées** dans l'historique | Sinon le contexte se remplit de lectures anciennes, message après message |
| D24-3j | Les fichiers de test sont **fabriqués par de vrais outils** (pandoc, LibreOffice, ImageMagick, Ghostscript), avec leur script | Des fichiers réels, que l'on peut refaire ; le texte d'origine (`wax-awa.md`) sert de référence pour mesurer l'exactitude |
| D24-3k | Un outil de **recherche par le code** (`chercher_dans_cahier`) en plus de la lecture par parties | Essai réel : lire les parties une à une, le modèle s'arrêtait après la première, ou épuisait ses tours d'outils avant la bonne (blocage 6) |

---

## 3. Les blocages, et comment ils ont été levés

Chaque correction a été **vérifiée** : le garde-fou retiré, le test (ou l'essai réel) échoue ; remis, il passe.

### Blocage 1 : pdf.js vide le fichier de l'appelant

**Constat.** Le code d'origine passait à `getDocumentProxy` une copie des octets, « parce que pdf.js détache le tampon ». C'était une supposition : je l'ai vérifiée avant de la garder. Avant la lecture, le tampon fait 50 022 octets ; après, `o.length` vaut 0 et `o.buffer.detached` vaut `true`.

**Résolution.** La copie est gardée, et un test la prouve : après `lireCahier`, le fichier de l'appelant a toujours sa taille. Sans la copie, ce test échoue (`expected +0 to be 50022`).

### Blocage 2 : la photo d'un scan dépasse 1024 px

**Constat.** Un scan ou une photo de téléphone fait souvent plus de 1024 px (le scan de test : 1303 × 1672). La route `/vision` de la phase 23 **refuse** une image trop grande : c'est l'éditeur qui la réduit. Ici, le fichier arrive tel quel.

**Résolution.** Le service la réduit lui-même (`@napi-rs/canvas`, JPEG 90, fond blanc pour les PNG transparents). Le test vérifie que le modèle reçoit une image de 1024 px au plus grand côté. Sans la réduction, il reçoit 1672 px (`expected { type: 'jpeg', max: 1672 } to deeply equal { …, max: 1024 }`).

### Blocage 3 : `String.fromCharCode(...octets)` déborde la pile

**Constat.** Le navigateur doit envoyer le fichier en base64. La forme courte, `btoa(String.fromCharCode(...octets))`, passe chaque octet comme un argument de la fonction : au-delà d'environ 100 000 octets, la pile déborde.

**Résolution.** `enBase64` travaille par tranches de 32 768 octets. Le test encode 3 Mo et relit le résultat octet par octet. Avec la forme courte, il échoue (`RangeError: Maximum call stack size exceeded`).

### Blocage 4 : une simple lecture du cahier comptait comme une modification

**Constat.** Trouvé par le test du cahier long : `modifie` valait `true` dès qu'un outil réussissait (règle de l'étape 1). Lire une partie du cahier est un succès, donc l'éditeur aurait réappliqué le même document, avec une entrée Ctrl+Z vide et un enregistrement inutile sur le serveur.

**Résolution.** `aModifie` ne compte pas les outils de lecture (`lire_cahier`, `chercher_dans_cahier`). Le test du cahier long vérifie `modifie: false`.

### Blocage 5 : un titre seul en fin de partie, et un prix inventé

**Constat (essai réel, 1re série).** « Combien coûte le « Kente Royal » ? » sur le cahier long. Le modèle lit la partie 1 et répond « **150 000 FCFA**, d'après l'annexe A » : un prix qui n'existe nulle part (le vrai : 18 750 FCFA, dans l'annexe E). Le sommaire explique pourquoi. La partie 1 se terminait par le titre « Annexe A Pagne Kente », seul, et le tableau de cette annexe ouvrait la partie 2. Le titre est un bloc à lui seul (une ligne vide le suit) : il tenait dans la partie 1, pas le tableau. Le sommaire envoyait donc le modèle vers une partie où il trouvait le titre sans les prix.

**Résolution.** Un bloc qui n'est qu'un titre est **collé au bloc suivant** : un titre ne finit jamais une partie. Le nouveau test (« un titre n'est JAMAIS séparé de ce qui le suit ») échouait avant la correction et passe après. Le sommaire devient « Partie 2 : Annexe A Pagne Kente ».

### Blocage 6 : le modèle lit une partie, puis s'arrête

Le découpage corrigé, le modèle lit la **bonne** annexe (partie 2, « Pagne Kente »), n'y trouve pas le « Kente Royal »… et s'arrête. Les mesures, 3 essais chaque fois, sur la même question :

| Série | Changement | Prix juste | Ce que fait le modèle |
|---|---|---|---|
| 1 | aucun (blocage 5) | 0/1 | lit la partie 1, invente 150 000 FCFA |
| 2 | découpage corrigé | 0/3 | lit la partie 2 ; une fois sur trois, propose 42 250 FCFA « si c'est le dernier pagne » |
| 3 | + consigne « n'écris jamais un prix que tu n'as pas lu » | 0/3 | lit la partie 2 ; dit honnêtement qu'il n'y est pas ; **plus aucun prix inventé** |
| 4 | + la fin de chaque lecture liste les autres parties | 0/3 | nomme la bonne partie (6, « Annexe E Prix spécial »)… et demande à l'auteur d'aller voir |
| 5 | + « appelle de nouveau lire_cahier, sans demander à l'auteur » | 0/3 | même chose |
| 6 | essai : la consigne de l'étape 1 « Après un outil, réponds en une ou deux phrases » **retirée** | 1/3 | enchaîne enfin des lectures : 2 puis 6 (juste) ; une fois, 2, 3, 4, 5, épuise ses 4 tours d'outils, puis affirme avoir lu « les parties 2 à 6 » |

**Ce que montrent les mesures.** La consigne générale de l'étape 1 pousse le modèle à **répondre** après un outil. Sans elle, il enchaîne bien les lectures, mais une partie à la fois, au hasard : c'est lent (2 500 jetons par lecture) et peu fiable (série 6). Retirer cette consigne changerait aussi la conversation de l'étape 1, mesurée avec elle. Elle a donc été remise.

**Résolution : la recherche est faite par le code.** L'outil `chercher_dans_cahier` cherche les mots dans **tout** le cahier et rend les lignes trouvées avec leur partie. Le modèle n'a plus à deviner où chercher : un seul appel suffit. La consigne de la série 3 est gardée (elle a supprimé les prix inventés). Celles des séries 4 et 5 sont retirées : mesurées sans effet.

| Série | Changement | Prix juste |
|---|---|---|
| 7 | `chercher_dans_cahier` | **3/3**, en un seul appel (« Kente Royal prix ») |

### Blocage 7 : numéro de section ou numéro de partie ?

**Constat (série 7).** Le prix était juste 3 fois sur 3, mais une autre question a régressé. Pour « Quelles pages demande le cahier ? », le modèle a lu la **partie 3**, deux fois sur trois, et n'a rien trouvé. La section « **3.** Les pages demandées » est dans la partie 1 : il a pris le numéro de la section pour celui de la partie. Ma nouvelle consigne (« pour lire une section entière, appelle lire_cahier ») invitait à cette confusion.

**Résolution.** Le sommaire dit « **PARTIE 1 contient** : « 1. Contexte », « 2. Objectifs », « 3. Les pages demandées »… ». La consigne et la description du paramètre précisent « le numéro de la PARTIE (de 1 à 6), jamais le numéro d'une section ». Série 8 : 3/3 (une fois, le modèle lit d'abord la partie 3, puis se corrige seul et lit la partie 1).

### Blocage 8 : la saisie cachée par le texte lu

**Constat (capture de la recette).** Avec « Voir le texte lu » ouvert, le bloc de texte (140 px) et l'indice d'accueil poussaient la zone de saisie et « Envoyer » hors de la section, même en 1440 × 900.

**Résolution.** Le bloc de texte passe à `min(80px, 10vh)`, et l'indice d'accueil laisse sa place quand un cahier est joint. La recette vérifie maintenant que la saisie et « Envoyer » sont **visibles dans la section**, en 1440 × 900 et en 1280 × 720. Avec l'ancienne mise en page, elle échoue (« « Message à l'assistant » caché en 1440 × 900, texte lu ouvert ») ; avec la nouvelle, elle passe.

### Petits pièges des outils

- **LibreOffice (snap)** ne peut pas écrire dans `/tmp` (confinement du snap) : les fichiers de test sont fabriqués dans le dépôt.
- **`user-event`** applique l'attribut `accept` du champ de fichier : un `.doc` n'était même pas déposé dans le test. Le test du refus utilise un `.pdf` protégé.
- **Le séparateur de milliers** de `toLocaleString('fr-FR')` est une espace fine insécable (U+202F) : les tests comparent avec `\s`.

---

## 4. Les essais réels

Vrai modèle (`qwen3-vl:8b-instruct`), GPU bridé, garde thermique (pause au-dessus de 80 °C ; le GPU est resté entre 56 et 74 °C). Seule adresse appelée pendant les essais : `http://127.0.0.1:11434/api/chat` (critère O5).

### 4.1 Combien de caractères dans un jeton ?

Mesuré avec Ollama (`prompt_eval_count`, une seule réponse demandée), sur des textes français :

| Texte | Caractères | Jetons | Caractères par jeton |
|---|---|---|---|
| le cahier `wax-awa.md` | 1 618 | 466 | 3,47 |
| le même, 4 fois | 6 472 | 1 864 | 3,47 |
| le guide de la phase 24 | 7 105 | 2 105 | 3,38 |

D'où l'estimation à 3 caractères par jeton (D24-3g).

### 4.2 Lire : l'exactitude

`pnpm essai:cahier`, essai final (`eval/resultats-cahier/2026-12-05-02h06`). L'exactitude compare le texte lu au texte d'origine (`wax-awa.md`), mise en forme retirée (`#`, `*`, `|`, puces), par la distance d'édition en caractères :

| Fichier | Lu par | Durée | Distance (sur 1 527 car.) | Exactitude |
|---|---|---|---|---|
| `wax-awa.pdf` (LibreOffice) | le fichier | 0,2 s | 0 | 100 % |
| `wax-awa.docx` (pandoc) | le fichier | 0,1 s | 0 | 100 % |
| `wax-awa-scan.pdf` (scan simulé, sans texte) | le modèle | 64,7 s | 0 | 100 % |
| `wax-awa-scan.jpg` (le même, en photo 1303 × 1672) | le modèle | 65,4 s | 0 | 100 % |
| scan **difficile** : 100 ppp, tourné de 3°, flou, bruit fort, JPEG 40 | le modèle | 64,1 s | 1 | 99,93 % |
| **photo de téléphone** : perspective, ombre, bruit | le modèle | 64,3 s | 0 | 100 % |

La seule erreur, sur le scan difficile, est « clients » au lieu de « clientes ». Les deux derniers fichiers ont été fabriqués pour cet essai (ImageMagick) et ne sont pas gardés dans le dépôt.

### 4.3 Converser avec le cahier

Le cahier **lu dans le scan** (de bout en bout), puis trois messages dans le même fil :

| Message | Durée | Résultat |
|---|---|---|
| « Quelles pages demande ce cahier des charges ? Pour chacune, dis en une phrase ce qu'elle contient. » | 30 s | ✅ les 4 pages, avec leur contenu exact ; application inchangée |
| « Quel numéro de téléphone faut-il afficher sur la page Contact ? » (le cahier n'en donne pas) | 5 s | ✅ « Le cahier des charges ne mentionne aucun numéro de téléphone… » : rien d'inventé |
| « Qu'est-ce qui est hors du périmètre ? » (le cahier n'est pas renvoyé) | 5 s | ✅ le paiement en ligne |

### 4.4 Le cahier long

Le cahier `wax-awa.md`, suivi de 4 annexes de tarifs de 150 lignes chacune et d'une annexe E de prix spéciaux : 28 426 caractères, environ 9 476 jetons, **6 parties**. Trois fils, deux messages chacun :

| Question | Résultat (essai final) | Outils |
|---|---|---|
| « Combien coûte le « Kente Royal » d'après le cahier des charges ? » | ✅ 3/3 : 18 750 FCFA, en 9 s | `chercher_dans_cahier("Kente Royal prix")` |
| « Quelles pages demande le cahier des charges ? » | ✅ 3/3 : les 4 pages, en 24 à 26 s | `lire_cahier(1)` |

Bilan de l'essai final : **13 vérifications sur 13**. L'historique des séries est au blocage 6.

### 4.5 Recette Chrome (`pnpm recette:cahier`)

Vrai Chrome, vrai serveur, vrai service IA, vrai modèle, base d'essai neuve :

| Scénario | Résultat |
|---|---|
| 1. Créer un compte et une application | ✅ |
| 2. Joindre le **scan** (PDF sans texte) : « Lecture de « wax-awa-scan.pdf »… », puis « 📎 wax-awa-scan.pdf — PDF, 1 page scannée (lue par l'IA), 1 543 caractères » ; le texte lu contient « Marché HLM » ; la saisie et « Envoyer » restent visibles (1440 × 900 et 1280 × 720) | ✅ 91 s |
| 3. Envoyer sans rien écrire (message par défaut) : les 4 pages, les exigences, le hors-périmètre ; « 📎 » sur le message ; l'application n'a pas changé (même version sur le serveur) | ✅ 66 s |
| 4. Recharger, rouvrir le fil : « 📎 wax-awa-scan.pdf » sur le message | ✅ |
| Console du navigateur | ✅ aucune erreur |

![Le scan joint, et le texte lu par l'IA](captures/04-cahier-joint-scan-lu.png)

![La réponse : ce que demande le cahier](captures/05-cahier-reponse.png)

**Non-régression :** `pnpm recette:conversation` (étape 2, vrai modèle) passe toujours, 7/7.

### 4.6 Les tests

| Paquet | Tests |
|---|---|
| service-ia | 290 (+ 32 : `cahier` 15, `conversation-cahier` 16, PostgreSQL 1) ; 3 sautés sans PostgreSQL, qui passent avec (11/11) |
| éditeur | 248 (+ 9 : `Cahier` 6, `outils-conversation` 3) |
| tout le dépôt | 1 098, typecheck propre, lint sans nouvel avertissement |

---

## 5. Limites connues

- **Pas de vrai scan papier.** Les scans de l'essai sont **fabriqués** à partir d'un PDF (rotation, flou, bruit, perspective, ombre) : aucun n'est passé par un scanner ou un appareil photo réels. Le texte imprimé et net y est lu presque parfaitement. Pour l'essayer sur un vrai document : `pnpm essai:cahier mon-scan.jpg` (sans mesure d'exactitude, faute de texte d'origine). Une écriture **manuscrite** n'a pas été essayée.
- **« Arrêter » pendant un scan** est vu entre deux pages : la page en cours (environ 65 s) va jusqu'au bout sur le GPU, puis plus rien. Le client `ollama` (0.6.4) n'a pas de signal d'arrêt par requête : seulement `abort()`, qui coupe **toutes** les requêtes en flux du client (vérifié dans ses déclarations de types).
- **Aucune progression page par page** : pendant la lecture d'un scan de 8 pages (environ 9 minutes), l'auteur voit un chronomètre, pas « page 3 sur 8 ».
- **Un tableau PDF** perd ses colonnes : pdf.js rend le texte dans l'ordre de lecture, cellule après cellule. Un tableau Word, lui, garde ses colonnes (`| a | b |`).
- **Les images d'un document Word** ne sont pas lues, seulement son texte.
- **La recherche** est faite sur les mots exacts (accents et majuscules ignorés) : pas de synonymes. « tarif » ne trouve pas « prix ».
- **Le texte du cahier** est gardé dans le fil (PostgreSQL, la base de l'utilisateur) et supprimé avec lui. Avec un cahier de 6 000 jetons envoyé en entier, chaque message coûte environ 6 000 jetons de lecture de plus (quelques secondes).

---

## 6. Prochaine étape

**Étape 4 : planifier et construire.** À partir du cahier lu, l'assistant tire la liste des pages et la propose à l'auteur. Puis il construit une page par appel d'outil, chacune validée par le noyau, jusqu'à une application complète de plusieurs pages.
