# Phase 24, étape 1 : la conversation

> **Date :** 04/12/2026 · **Statut : terminée ✅**

L'objectif : que l'auteur construise son application **en conversation**, chaque message s'appuyant sur les précédents :

> « Crée la page d'accueil… » → « Ajoute un champ pour le téléphone. » → « Mets le bouton en vert. » → « Non, plutôt en rouge. » → « Annule ce dernier changement. »

Le service connaissait l'état (le document), mais pas l'intention des messages précédents. Ici, un **fil** garde son historique, et le modèle traduit chaque message en une instruction **complète**, exécutée par la boucle de la phase 22.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── src/conversation.ts          ← NOUVEAU : le graphe LangGraph, le plan de l'application, les garde-fous, converser()
├── src/outils-graphe.ts         ← outils « modifier_document » et « annuler_derniere_modification » ; changements()
├── src/app.ts                   ← POST /conversation ; le traçage LangSmith coupé au démarrage
├── src/journal.ts               ← route « conversation » et fil dans le journal
├── src/essai-conversation.ts    ← NOUVEAU : un vrai fil de 6 messages (pnpm essai:conversation)
├── test/conversation.test.ts    ← NOUVEAU : 28 tests, sans GPU
└── eval/resultats-conversation/ ← les 6 séries de l'essai : chaque document rendu, et le journal de l'essai
```

`/agent` et `/vision` n'ont pas changé : leurs tests passent sans modification (critère O4).

### 1.1 Le graphe

```
START → modele ──(appels d'outils ?)──► outils ──► modele … ──► END
```

| Élément | Rôle |
|---|---|
| **État d'un fil** | les messages (`MessagesAnnotation`), le **document courant**, les actions faites, l'**historique** des modifications (avant / après) |
| **Mémoire** | `MemorySaver`, injectable (`memoire`) : une base de données la remplacera sans toucher au graphe |
| **Nœud `modele`** | le modèle reçoit le message système, le **plan** de l'application et les 24 derniers messages du fil |
| **Nœud `outils`** | exécute les appels **un par un**, chacun sur le document laissé par le précédent ; vérifie les paramètres (zod) et les nombres inventés |
| **Garde-fous** | 4 tours d'outils au plus par message (au-delà : « REFUSÉ », et le modèle conclut) ; limite de récursion de LangGraph en dernier recours (le travail fait est gardé) |

**Le plan, pas le JSON.** Le modèle ne voit jamais le document JSON. Il voit un plan court, calculé par le code (`planDocument`) :

```
Application « Wax Awa »
- Page « Accueil » (/) — 4 élément(s)
  - Titre « Bienvenue chez Wax Awa »
  - Texte « Découvrez nos pagnes traditionnels africains, uniques et … »
  - ChampTexte « Numéro de téléphone »
  - Bouton « Commander » (couleur #ff0000)
```

Il répond aux questions avec ce plan, sans outil (en environ 11 s). Il ne recopie jamais le document (D24-0d).

### 1.2 Les deux outils

| Outil | Paramètres (zod) | Ce qu'il fait |
|---|---|---|
| `modifier_document` | `{ instruction }` : UNE modification, autonome | appelle `executerAgent` (la boucle de la phase 22 : choix d'API, document, réparations, **noyau**, correction) sur le document **de l'état** ; rend « FAIT : … » avec la liste des **changements calculés**, ou « ÉCHEC : … » avec les erreurs du noyau |
| `annuler_derniere_modification` | `{}` | remet **exactement** le document d'avant la dernière modification du fil, sans modèle (instantané). Refuse si l'application a changé depuis dans l'éditeur |

**Les changements calculés** (`changements`) : le document d'avant et celui d'après sont comparés, et le résultat donne des lignes comme `Bouton « Commander » : couleur #008000 → #ff0000`, `ajouté : ChampTexte « Téléphone »` ou `retiré : …`. Les nœuds sont appariés par composant et texte, pas par position : une insertion ne fait donc pas croire que tous les éléments suivants ont été remplacés. Écrire la valeur **par défaut** d'une propriété n'est pas un changement. Ces lignes vont au modèle (dans la réponse de l'outil) et à l'éditeur (`actions[].changements`).

### 1.3 `POST /conversation`

```
POST /conversation   { "fil"?: "…", "message": "…", "document": {…} }
→ 200 { succes, fil, reponse, document, modifie, actions: [{ outil, instruction, succes, resume, erreurs, tours, dureeMs, api, changements }], dureeMs }
```

- **Sans `fil`**, un nouveau fil est ouvert (UUID). Le fil n'accepte que lettres, chiffres, `-` et `_`.
- **Le document envoyé est la vérité.** L'auteur a pu le modifier à la souris entre deux messages : ce document remplace celui du fil. Il doit être valide pour le noyau (sinon 400).
- **Les codes** : 400 pour une demande mal formée, 503 si le modèle ne répond pas, 200 sinon (un échec de modification est un résultat, comme pour `/agent`).
- **Le journal** : chaque appel de `modifier_document` y est écrit comme une demande à `/agent`, avec `route: "conversation"` et le fil. On y trouve l'instruction **écrite par le modèle**, jamais le document.

### 1.4 Rien ne quitte la machine

`couperTracage()` force à `"false"` les quatre variables qui activent le traçage LangSmith, au démarrage du service, même si la machine les définit. J'ai lu le code des deux bibliothèques pour connaître ces noms :
- `langsmith` 0.14.3 : `lib/env.js` et `lib/utils/env.js` ;
- `@langchain/core` 1.5.1 : `dist/utils/callbacks.js`.

Les deux activent le traçage seulement si `LANGSMITH_TRACING(_V2)` ou `LANGCHAIN_TRACING(_V2)` vaut `"true"`. Un test le vérifie, et l'essai relève chaque adresse appelée.

## 2. Vérifications faites

### 2.1 L'essai réel : 6 séries (`pnpm essai:conversation`)

Un vrai fil, envoyé à la vraie route avec le vrai modèle, la vraie boucle de `/agent` et le vrai Ollama. Pause de 15 s entre deux messages, garde à 80 °C (le GPU est resté entre 58 et 71 °C). Chaque série a été lancée après une correction, et chaque correction répond à un échec **lu dans les documents gardés** (§4).

| Série | Ce qui changeait | Vérifications | Échecs |
|---|---|---|---|
| 1 | première version (5 messages ; documents non gardés) | 17 / 19 | « un champ pour le téléphone » récrit en « un champ de texte avec le texte « Téléphone : +221 77 123 45 67 » » : numéro inventé, pas de champ de saisie |
| 2 | règle « garde les mots de l'auteur, n'invente rien » ; essai en 6 messages (vert, puis rouge, puis « d'avant ») ; documents gardés | 22 / 23 | « la couleur qu'il avait avant » → la couleur **actuelle** |
| 3 | les **changements calculés** dans la réponse de l'outil | 19 / 23 (re-notée : voir le blocage 3) | numéro d'exemple inventé ; « en vert » appliqué à la couleur **du thème** de toute l'application |
| 4 | plan « couleur du thème « primaire » » ; règle de portée ; essai : couleur **affichée**, « seul le bouton a changé » | 23 / 26 | numéro d'exemple inventé ; « avant » compris comme « à l'origine » (phrase ambiguë) ; un faux échec de l'essai (valeurs par défaut écrites) |
| 5 | **refus des nombres inventés** par le code ; défauts ignorés ; message 6 sans ambiguïté (« Annule ce dernier changement de couleur. ») ; compte vérifié | **26 / 27** | « annule » → la couleur d'origine, et non le vert |
| 6 | outil **`annuler_derniere_modification`** | **26 / 27** | le compte des éléments (« 3 » pour 4) |

Série 6, message par message (durée de la réponse à l'auteur) :

| # | Message de l'auteur | Instruction écrite par le modèle | Durée |
|---|---|---|---|
| 1 | Crée la page d'accueil de ma boutique de pagnes « Wax Awa » : un titre, une phrase de présentation et un bouton « Commander ». | « Ajoute une page nommée « Accueil » avec un titre « Bienvenue chez Wax Awa », une phrase de présentation « Découvrez nos pagnes traditionnels africains, uniques et colorés. », et un bouton « Commander » en bas de la page. » | 52 s |
| 2 | Ajoute sous la phrase un champ pour le numéro de téléphone. | « Sur la page « Accueil », ajoute un champ de saisie pour le numéro de téléphone juste sous la phrase de présentation : « Découvrez nos pagnes… ». » | 56 s |
| 3 | Mets le bouton en vert. | « Sur la page « Accueil », change la couleur du bouton « Commander » en vert (couleur hexadécimale #008000). » | 54 s |
| 4 | Non, plutôt en rouge. | « … change la couleur du bouton « Commander » en rouge (couleur hexadécimale #FF0000). » | 54 s |
| 5 | Combien d'éléments y a-t-il sur la page, et quel est le texte du bouton ? | (aucun outil) « … 3 éléments … Le texte du bouton est bien « Commander ». » | 11 s |
| 6 | Annule ce dernier changement de couleur. | outil `annuler_derniere_modification` | **11 s** |

Ce que montrent les six séries :
1. **La conversation fonctionne.** « Le bouton », « Non, plutôt en rouge » et « Annule ce dernier changement » sont compris d'après l'historique, et l'instruction écrite nomme toujours l'élément exact (« le bouton « Commander » sur la page « Accueil » »). Les 6 × 6 documents rendus sont tous **valides** pour le noyau.
2. **Chaque modification passe en 1 tour** de la boucle de la phase 22 (environ 40 s), plus 10 à 15 s pour le modèle de la conversation. Une question ou une annulation prend environ 11 s.
3. **Rien ne quitte la machine** : 13 à 16 appels par série, tous vers `127.0.0.1:11434`.
4. **Ce qui a été corrigé l'a été par le code, chaque fois que c'était possible** : les nombres inventés (refus), l'annulation (outil déterministe), les changements (calculés) et le compte (calculé). Les consignes seules n'ont pas suffi : la règle « n'invente rien » a laissé passer l'exemple « 06 12 34 56 78 » deux séries sur trois.

**Le compte des éléments** a échoué deux fois sur quatre (séries 4 et 6 : « 3 » pour 4), alors que le plan montrait les 4 éléments. Le nombre est maintenant calculé par le code et écrit dans le plan (« — 4 élément(s) »). Ce dernier changement est vérifié par un test, mais **pas encore par un essai réel**. Il sera mesuré à l'évaluation (étape 5).

### 2.2 Les tests (sans GPU)

`test/conversation.test.ts` (28 tests), qui couvrent :
- **le plan** : forme, couleur du thème ou couleur libre, compte des éléments, taille bornée ;
- **la fenêtre de messages** : elle ne coupe jamais un appel d'outil de sa réponse ;
- **les appels d'outils** : deux modifications demandées ensemble sont appliquées **l'une après l'autre** ;
- **la mémoire** : un fil garde son historique, et un autre fil part de zéro ;
- **ce que voit le modèle** : le plan, jamais le JSON ;
- **le document de l'éditeur** : il remplace celui du fil ;
- **les appels invalides** : un outil inconnu ou des paramètres invalides donnent une erreur lisible ;
- **les garde-fous** : la limite de 4 tours, et un modèle qui ne s'arrête jamais ;
- **`modifier_document`** : FAIT avec les changements, ÉCHEC, et le document de l'état (jamais celui écrit par le modèle) ;
- **`changements`** : propriété, insertion au milieu, retrait, valeur par défaut, liste bornée ;
- **les nombres inventés** : refusés avant l'outil, puis l'appel refait ;
- **l'annulation** : deux annulations de suite, rien à annuler, refus si l'éditeur a changé l'application ;
- **la route** : 200, fil ouvert ou gardé, journal sans document, 400 et 503 ;
- **`couperTracage`**.

Service IA : **247 tests** passent ; `tsc` et `oxlint` ne signalent rien.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D24-1a | Le modèle de la conversation **récrit** chaque demande en une instruction autonome ; la boucle de la phase 22 l'exécute | La conversation sert à résoudre « ça », « le bouton », « plutôt en rouge ». La partie difficile (document, noyau, correction) existe déjà et est mesurée (phase 22, 90 %) |
| D24-1b | Le modèle voit un **plan** de l'application, pas le JSON | Court (quelques centaines de jetons au lieu de milliers), lisible, et le modèle ne peut pas le recopier de travers (D24-0d) |
| D24-1c | Un nœud d'outils **séquentiel**, à la place du `ToolNode` de LangGraph | `ToolNode` lance les appels d'un même message en parallèle (`Promise.all`, `tool_node.js`, ligne 247), tous sur le même état : la seconde modification aurait effacé la première. Testé |
| D24-1d | Le document **envoyé par l'éditeur** remplace celui du fil | L'auteur peut modifier à la souris entre deux messages : l'éditeur a la vérité |
| D24-1e | Corriger par le **code** plutôt que par une consigne, chaque fois que c'est possible | Mesuré : les règles du message système réduisent un défaut sans le supprimer (le numéro inventé, 2 séries sur 3 malgré la règle). Le code, lui, ne varie pas. C'est le principe du projet : le modèle propose, le code décide |
| D24-1f | Refuser les **nombres** inventés (4 chiffres ou plus), mais pas les textes | Un téléphone, un prix ou une date inventés sont faux et passent inaperçus. Un titre inventé, lui, est souvent ce que l'auteur demande (« un titre, une phrase de présentation ») |
| D24-1g | L'annulation est un **outil déterministe** | Le modèle n'a pas su « refaire l'ancien état », même avec la ligne `#008000 → #ff0000` sous les yeux (série 5). Choisir le bon outil, il le fait (série 6). Remettre le document gardé est exact et instantané |
| D24-1h | Les **changements calculés** vont au modèle et à l'éditeur | Ils disent ce qui a vraiment changé, pas ce que le modèle croit avoir fait. Sans eux, le débordement sur le thème (blocage 3) serait passé inaperçu |
| D24-1i | La mémoire des fils reste **en mémoire vive** à cette étape | Une base de données arrive avec les comptes utilisateurs (demandés par l'auteur le 04/12/2026). Le `checkpointer` est injectable : rien à changer dans le graphe |

## 4. Les blocages rencontrés

### Blocage 1 : « un champ pour le téléphone » devient un numéro inventé (**résolu par le code**)

**Symptôme.** Série 1, message 2 : l'instruction écrite est « ajoute un champ de texte […] avec le texte « Téléphone : +221 77 123 45 67 » ». Il n'y a pas de champ de saisie, et le numéro est inventé.

**Diagnostic.** C'est l'étape de **récriture** de la conversation qui a déformé la demande : la boucle de la phase 22 a exécuté fidèlement une mauvaise instruction. J'ai d'abord ajouté une règle au message système, avec un exemple **différent** de l'essai pour ne pas régler le système sur son propre test : « une case pour accepter les conditions » reste « une case à cocher pour accepter les conditions ». Le champ a bien été créé aux séries 2 à 6. Mais aux séries 3 et 4, le modèle a ajouté l'indication « Ex. : 06 12 34 56 78 » : la règle ne suffit pas.

**Correction.** `nombresInventes` : avant d'exécuter un outil, le code cherche dans l'instruction les nombres de 4 chiffres ou plus. Un nombre qui n'apparaît ni dans les messages de l'auteur ni dans le plan provoque le refus de l'appel, et le modèle doit le refaire sans ce nombre. Les couleurs `#rrggbb` et les petits nombres (niveau 2, 3 colonnes) ne sont pas concernés. Testé, y compris le refus suivi du nouvel appel. Aux séries 5 et 6, aucun nombre n'a été inventé.

### Blocage 2 : « la couleur qu'il avait avant » (**résolu par un outil**)

**Symptôme.** Série 2 : la couleur **actuelle** (danger) est « remise ». Série 4 : la couleur **d'origine** (bleu). Série 5 : encore la couleur d'origine, au lieu du vert.

**Diagnostic, en trois temps.**
1. **Série 2 : l'information manquait.** Les documents gardés montrent que le résumé du message 4 disait seulement « mis en rouge, comme demandé » : la couleur quittée n'était dans aucun message récent. J'ai donc ajouté les **changements calculés** à la réponse de l'outil.
2. **Série 4 : ma phrase était ambiguë.** « Remets le bouton de la couleur qu'il avait avant » peut vouloir dire « avant le rouge » ou « avant mes modifications ». La série 3 avait choisi le vert, la série 4 l'origine : les deux se défendent. J'ai remplacé ce message par « Annule ce dernier changement de couleur. », qui n'a qu'un sens.
3. **Série 5 : une limite du modèle.** Le dernier échange contenait exactement `Bouton « Commander » : couleur #008000 → #ff0000` (vérifié dans `04.json`), et le modèle a quand même remis la couleur d'origine. Ce n'est plus un manque d'information, c'est une limite de raisonnement d'un modèle de 8B.

**Correction.** Annuler n'a pas besoin d'être deviné : le graphe garde, pour chaque modification du fil, le document d'avant et celui d'après. L'outil `annuler_derniere_modification` remet le document d'avant. Série 6 : le modèle a choisi cet outil, et le bouton est revenu au vert en **11 s**, au lieu d'environ 55 s pour une modification.

### Blocage 3 : « Mets le bouton en vert » a changé le thème de toute l'application (**résolu ; trouvé grâce aux changements calculés**)

**Symptôme.** Série 3, messages 3 et 4 : l'essai dit « le bouton n'est pas vert », puis « pas rouge ».

**Diagnostic.** Les changements calculés de la série 3 montrent ce qui s'est passé :
- **Message 1** : l'agent a écrit `couleur: "primaire"` sur le bouton, et le plan l'affichait « (couleur primaire) ».
- **Message 3** : le modèle a récrit la demande en « en vert (couleur primaire verte) », et l'agent a changé `couleurPrimaire` **dans le thème de l'Application**. Le bouton était bien vert à l'écran, mais **tous** les éléments de couleur primaire aussi.

Deux défauts se cumulaient :
- **dans le service**, un débordement réel : l'auteur n'avait demandé que le bouton ;
- **dans l'essai**, une mauvaise mesure : il lisait la propriété `couleur` du bouton au lieu de la couleur **affichée**.

**Corrections.**
- **Le plan** écrit « (couleur du thème « primaire ») » au lieu de « (couleur primaire) ».
- **Une règle de portée** : une couleur demandée pour un élément se change sur cet élément, pas dans le thème.
- **L'essai** calcule la couleur affichée (thème de l'application, sinon `PALETTE_PAR_DEFAUT` du noyau) et vérifie que **seul le bouton** a changé.

Le plan et la règle ont été changés **ensemble**, donc je ne peux pas dire lequel des deux a servi. Le résultat, lui, est mesuré : aux séries 4 à 6, seul le bouton a changé aux messages 3 et 4.

Re-notée avec la couleur affichée (calculée sur les documents gardés du dossier `2026-12-04-17h37`), la série 3 donne un vert correct au message 3, un rouge correct au message 4, et un retour correct au vert (#1f9d55) au message 6. Le débordement sur le thème, lui, reste un échec.

### Blocage 4 : un faux « seul le bouton n'a pas changé » (**résolu**)

**Symptôme.** Série 4, message 6 : « seul le bouton a changé » échoue.

**Diagnostic.** Dans les changements de ce message, l'agent a écrit les 8 couleurs du thème avec leur **valeur par défaut** (`couleurPrimaire (par défaut) → #2f6fde`…). Rien ne change à l'écran, mais `changements` le comptait.

**Correction.** Une valeur absente vaut la valeur par défaut du catalogue (`trouverPropriete(…).defaut`) : écrire le défaut n'est plus un changement. Testé.

### Blocage 5 : le faux modèle de test « oubliait » des messages (**résolu ; cause prouvée**)

**Symptôme.** Le test « un modèle qui ne s'arrête jamais » attendait le message du garde-fou, mais il a reçu « FAIT : sans fin ».

**Diagnostic.** Avec un faux modèle qui rend un **nouveau** message à chaque appel, LangGraph lève bien `GraphRecursionError`, et `converser` l'attrape. Mon faux modèle, lui, rendait le **même objet** à chaque appel. Je l'ai vérifié directement sur `messagesStateReducer` :
- la première fois, le réducteur donne un identifiant au message ;
- rendu une seconde fois, le même objet **remplace** l'ancien (2 messages au lieu de 3) ;
- une copie neuve, elle, s'ajoute normalement.

**Correction.** Le faux modèle rend une copie neuve à chaque appel. Le vrai `ChatOllama` crée un nouveau message à chaque réponse : le service n'est pas concerné.

## 5. Comment l'utiliser

```bash
cd apps/service-ia
pnpm start                                   # le service (port 4300)
curl -s localhost:4300/conversation -H 'Content-Type: application/json' \
  -d '{"message":"Ajoute un titre « Bienvenue »","document":{…}}'     # → {fil, reponse, document, actions…}
pnpm essai:conversation                      # un vrai fil de 6 messages (environ 5 min) ; documents dans eval/resultats-conversation/
```

## 6. Étape suivante

Deux chantiers sont possibles :
- **Étape 2 de cette phase : le panneau de l'éditeur devient un fil de discussion.** Il afficherait les changements de chaque message (`actions[].changements`), et chaque réponse appliquée resterait annulable d'un Ctrl+Z.
- **Les comptes utilisateurs et la base de données**, demandés par l'auteur le 04/12/2026 : inscription, connexion, rôles (administrateur, utilisateur), applications et fils de conversation enregistrés par utilisateur.

Le second change ce que le panneau doit savoir (qui est connecté, quels fils lui appartiennent). L'ordre est à décider avec l'auteur.
