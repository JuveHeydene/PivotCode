# Phase 24, étape 2 : le panneau de conversation dans l'éditeur

> **Date :** 04/12/2026 · **Statut : terminée ✅**

Jusqu'ici, la conversation de l'étape 1 ne se pratiquait qu'en ligne de commande (`curl`, `essai-conversation`). L'auteur a maintenant, dans l'éditeur, un **fil de discussion** avec l'IA locale :
- il écrit « fais une page… », puis « mets le bouton en vert », puis « annule » ;
- chaque réponse qui change l'application est appliquée en **une** commande, qu'un Ctrl+Z défait ;
- sur la plateforme (phase 24 bis), les fils de chaque application sont **gardés en base** : il les retrouve en revenant.

---

## 1. Ce qui a été implémenté

```
apps/editeur/
├── src/composants/PanneauConversation.tsx ← NOUVEAU : le fil (messages, outils), choisir / supprimer un fil, Arrêter
├── src/outils-conversation.ts (+ test)    ← NOUVEAU : appels au service, revalidation, jetons d'image stables
├── src/Editeur.tsx                        ← deux onglets : « Conversation » (défaut) et « Une seule demande » (phase 22)
├── src/plateforme/EspaceEdition.tsx       ← passe l'application ouverte à l'éditeur
├── src/outils-assistant.ts                ← masquerImages accepte un fabricant de jetons
├── src/editeur.css                        ← le fil ; la section Assistant passe de 45 % à 55 % de la colonne
├── src/Conversation.test.tsx              ← NOUVEAU : 10 tests (vrai noyau, service doublé)
└── recette/conversation.mjs               ← NOUVEAU : recette Chrome avec le VRAI modèle (pnpm recette:conversation)
apps/service-ia/
├── src/app.ts                             ← GET /conversations/:fil ; le signal de la requête va jusqu'au graphe
├── src/conversation.ts                    ← lireFil (l'historique lisible) ; le signal arrête le graphe et l'appel au modèle
└── src/outils-graphe.ts                   ← memeContenu : un id présent d'un seul côté ne compte pas
packages/base-de-donnees/src/fils.ts       ← fils.lire (MON fil, sinon null)
```

### 1.1 Le panneau

```
┌ ASSISTANT (IA LOCALE) ─────────────────────────┐
│ [Conversation]  Une seule demande              │  ← onglets ; les deux restent montés
│ [Crée la page d'accueil de ma bou… ▾] Supprimer│  ← les fils de CETTE application (plateforme)
│                  ┌ Toi ──────────────────────┐ │
│                  │ Mets le bouton en vert.   │ │
│                  └───────────────────────────┘ │
│ ┌ Assistant ────────────────────────────┐      │
│ │ Le bouton « Commander » est en vert.  │      │
│ │ ✓ Modification : … mis en vert        │      │  ← ce que les outils ont fait
│ └───────────────────────────────────────┘      │
│ [Ex. : ajoute un formulaire de contact      ]  │
│ [Envoyer]  Ctrl+Z défait la dernière réponse…  │
└────────────────────────────────────────────────┘
```

- **Envoyer** (ou Ctrl+Entrée). Le message s'affiche aussitôt, avec un chronomètre pendant l'attente (une modification prend 70 à 95 s sur le GPU bridé).
- **La réponse** est revalidée par le noyau (`depuisImbrique`). Si elle change l'application, elle est appliquée en une commande `remplacer-document`. Une question ou une réponse sans changement ne crée aucune commande.
- **Si l'auteur a modifié l'application pendant l'attente**, rien n'est écrasé : « Appliquer quand même » ou « Ignorer » (même règle que la phase 22).
- **Arrêter** coupe la requête. Le message retourne dans la zone de saisie, et le service s'arrête aussi (§1.3).
- **En cas d'échec** (service éteint, session expirée, document refusé), le message retourne dans la zone de saisie et l'erreur est affichée. Rien n'est appliqué.
- **Sur la plateforme** : la liste des fils de l'application, du plus récent au plus ancien ; rouvrir un fil montre ses échanges ; « Supprimer » demande une confirmation puis efface le fil et son contenu.
- **Hors plateforme** (éditeur seul, `VITE_SANS_COMPTE=oui`) : pas de liste, et le service n'est pas appelé au chargement. Le fil vit le temps de la page ; « Nouvelle conversation » en ouvre un autre.

L'onglet « Une seule demande » est l'assistant de la phase 22, inchangé : il sait viser l'élément sélectionné, ce que la conversation ne fait pas encore.

### 1.2 Relire un fil : `GET /conversations/:fil`

La réponse contient le fil et ses messages, dans une forme lisible :

```json
{ "succes": true, "fil": { "id": "…", "titre": "Crée la page d’accueil…", … },
  "messages": [
    { "role": "auteur", "texte": "Mets le bouton en vert." },
    { "role": "assistant", "texte": "Le bouton « Commander » est en vert.",
      "outils": [{ "outil": "modifier_document", "succes": true, "resume": "Le bouton … mis en vert" }] } ] }
```

`lireFil` parcourt les messages gardés par LangGraph :
- les consignes système et les appels bruts du modèle ne sont pas montrés ;
- chaque retour d'outil (« FAIT : … », « REFUSÉ : … ») est rattaché à la réponse qui suit.

Avec les comptes, seul **mon** fil est lisible : celui d'un autre donne 404, et l'absence de session 401. Sans comptes, la route reste ouverte comme `POST /conversation` : il faut connaître l'identifiant.

### 1.3 Arrêter vraiment

Le bouton « Arrêter » coupe la requête du navigateur. Jusqu'ici, côté service, rien ne suivait : le graphe continuait, appelait le modèle et **gardait sa réponse** dans le fil. Maintenant :
1. `@hono/node-server` interrompt le signal de la requête quand le client ferme la connexion avant la réponse. Je l'ai lu dans son code (`makeCloseHandler`, version 2.1.11).
2. `POST /conversation` passe `c.req.raw.signal` à `converser`, qui le donne à LangGraph (`invoke(…, { signal })`). LangGraph ne lance plus d'étape après l'arrêt.
3. Le nœud « modèle » transmet aussi ce signal à ChatOllama : l'appel en cours au modèle de conversation est coupé.

La boucle de `/agent` (l'outil `modifier_document`) ne reçoit pas le signal : elle termine son tour, mais le graphe s'arrête ensuite. Cette boucle reste inchangée (critère O4).

### 1.4 Les images

Les images téléversées sont remplacées par un jeton court avant l'envoi, comme pour `/agent`. Mais ici, une annulation rend le document d'un message **précédent**. Avec des jetons numérotés (`IMAGE1`, `IMAGE2`…), `IMAGE1` pouvait désigner une autre image d'un message à l'autre. Les jetons sont maintenant **dérivés de l'image** (`IMG-` suivi de 16 chiffres hexadécimaux, FNV-1a sur 2 × 32 bits). Le panneau garde, d'un message à l'autre, la correspondance entre jetons et images.

Si une réponse contient un jeton que le navigateur ne connaît plus (fil rouvert après un rechargement, puis « annule »), **rien n'est appliqué**, avec un message clair.

---

## 2. Vérifications faites

### 2.1 Les tests

| Fichier | Tests | Ce qu'ils montrent |
|---|---|---|
| `editeur/src/Conversation.test.tsx` | 10 | onglet par défaut, **aucun appel au service au chargement** ; un message : le fil s'affiche (toi, l'assistant, ✓ Modification) ; le document change en **une** commande (Ctrl+Z) ; le 2ᵉ message garde le fil ; le document part sans identifiants ; une question ne change rien ; échec 503 et 401 ; Arrêter ; conflit pendant l'attente ; document refusé par le noyau ; sur la plateforme : liste, réouverture, envoi avec `fil` et `application`, suppression avec confirmation |
| `editeur/src/outils-conversation.test.ts` | 4 | jetons stables et distincts ; **l'annulation retrouve l'image d'avant** alors que l'auteur l'a remplacée ; jeton inconnu refusé ; 404 → pas de liste, 502 du proxy → « injoignable » |
| `service-ia/test/conversation.test.ts` | +3 | un id ajouté par l'import : annulation acceptée, deux id différents : refusée ; le signal arrive jusqu'au modèle ; **arrêtée pendant un outil : le modèle n'est plus rappelé** |
| `service-ia/test/conversation-comptes.test.ts` | +1 (+ un cas ajouté au test « sans comptes ») | relire MON fil (messages, réponses, outils) ; Moussa : 404 ; sans session : 401 ; fil inconnu : 404 ; sans comptes, la relecture reste possible |
| `base-de-donnees/test/fils.test.ts` | (assertions ajoutées) | `fils.lire` : le mien, pas celui d'un autre, pas un inconnu, pas une injection |

Dépôt : **1 060 tests** passent sans Docker (2 ignorés : ceux du vrai PostgreSQL ; avec `PIVOT_PG_TEST_URL`, `base-de-donnees` 101 et `conversation-comptes` 10 sur 10). `tsc` ne signale rien. `oxlint` ne signale rien dans les fichiers de l'étape.

Les recettes existantes repassent :
- `recette` : 49 ✅ ;
- `recette:comptes` : 8 sur 8, console propre ;
- `recette:assistant` : avec le vrai modèle, par l'onglet « Une seule demande », réponse en 52 s, un seul Ctrl+Z défait tout.

### 2.2 La recette avec le vrai modèle (`pnpm recette:conversation`)

Le vrai Chrome passe par le vrai proxy (`vite preview`) vers le vrai serveur et le vrai service IA (fils dans PostgreSQL), sur une base d'essai neuve. Modèle `qwen3-vl:8b-instruct`, avec une pause entre les messages si le GPU dépasse 80 °C. Il est resté entre 63 et 73 °C.

| # | Scénario | Résultat (3ᵉ exécution) |
|---|---|---|
| 1 | Compte, application ; l'onglet « Conversation » est ouvert par défaut ; aucun fil | ✅ |
| 2 | « Crée la page d'accueil de ma boutique de pagnes « Wax Awa » : un titre, une phrase de présentation et un bouton « Commander ». » | ✅ 77 s ; bouton `Commander` (`#2f6fde`) **enregistré sur le serveur** |
| 3 | « Mets le bouton en vert. » | ✅ 71 s ; `#2f6fde` → `#008000` |
| 4 | « Annule ce dernier changement. » (le document vient de l'**éditeur**, après import et réenregistrement) | ✅ 8 s ; ✓ Annulation ; `#2f6fde` revient (lu sur le serveur) |
| 5 | Ctrl+Z dans l'éditeur | ✅ défait la dernière réponse appliquée : le bouton redevient vert |
| 6 | Recharger la page (F5) ; ouvrir le fil dans la liste | ✅ les 6 messages (3 échanges) reviennent |
| 7 | Un 4ᵉ message, « Arrêter » après 4 s, puis attendre 90 s et lire le fil **côté service** | ✅ le message est dans le fil, mais **aucune réponse** après lui : le service s'est arrêté (l'arrêt traverse aussi le proxy de Vite) |

Aucune erreur dans la console. Captures : [01](captures/01-conversation-premier-message.png), [02](captures/02-conversation-annulation.png), [03](captures/03-conversation-rouverte.png) (prise après la correction du blocage 4).

---

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D24-2a | La conversation devient l'onglet **par défaut** ; « Une seule demande » reste à côté | Le guide demande que le panneau devienne un fil. L'assistant de la phase 22 sait viser l'élément sélectionné, ce que la conversation ne sait pas encore : le retirer ferait perdre une fonction. Les deux restent montés : changer d'onglet ne coupe rien |
| D24-2b | Chaque réponse est appliquée en **une** commande | Même règle que les phases 22 et 23 : un Ctrl+Z défait toute la réponse (recette 5) |
| D24-2c | « Annule » (l'outil du service) et Ctrl+Z (l'éditeur) **coexistent** | Ctrl+Z défait ce que l'éditeur a appliqué, y compris les clics. « Annule » défait la dernière modification **du fil**, et le service refuse si l'application a changé depuis : les deux ne se marchent pas dessus |
| D24-2d | Un `id` présent d'**un seul** côté ne compte pas dans la comparaison de l'annulation | Le modèle crée des nœuds sans identifiant, et l'éditeur leur en donne un à l'import. Ce n'est pas un changement de l'auteur. Deux `id` **différents** comptent toujours (blocage 1) |
| D24-2e | La liste des fils n'est demandée **que sur la plateforme** | Hors plateforme, il n'y a ni comptes ni liste. Ne pas appeler le service au chargement garde l'éditeur silencieux quand l'IA est éteinte, et laisse les tests existants inchangés (blocage 3) |
| D24-2f | « Arrêter » arrête aussi le **service** | Sinon, le modèle continuait sur le GPU et sa réponse restait dans le fil, sans que l'auteur l'ait vue (§1.3) |
| D24-2g | Les jetons d'image sont **dérivés de l'image** | Une annulation rend un document d'un message précédent (§1.4) |
| D24-2h | Un échec rend le message à la **zone de saisie** | L'auteur le renvoie ou le corrige sans le retaper |
| D24-2i | La section Assistant passe de 45 % à **55 %** de la colonne | Mesuré dans Chrome : à 45 %, « Envoyer » sortait de la zone visible (blocage 4) |

---

## 4. Les blocages rencontrés

### Blocage 1 : « Annule » aurait été refusé pour tout document venu de l'éditeur (**essai avant le code, puis test en échec, puis recette réelle**)

**Constat.** Avant d'écrire le panneau, j'ai fait l'aller-retour de l'éditeur sur les 3 documents **produits par le vrai modèle** à l'étape 4 de la phase 24 bis : `depuisImbrique`, puis `documentPourLeModele`. Les 3 étaient refusés par `memeContenu` :

```
modèle :  {"composant":"Page","proprietes":{"titre":"Accueil",…
éditeur : {"id":"n2","composant":"Page","proprietes":{"titre":"Accueil",…
```

Le contenu était identique, mais la Page revenait avec l'identifiant que l'import lui avait donné. L'outil d'annulation aurait répondu « l'application a été modifiée depuis » à **chaque** « annule » envoyé depuis l'éditeur. L'essai de l'étape 4 n'avait pas pu le voir, puisqu'il renvoyait le texte exact du service.

**Correction.** D24-2d. Le nouveau test échoue si l'on remet la règle stricte (`expected 'REFUSÉ : l'application a été modifiée…' to match /^FAIT/`) et passe avec la correction. La recette réelle le confirme (scénario 4).

### Blocage 2 : le bouton « Arrêter » n'arrêtait que le navigateur (**lu dans le code ; test en échec sans la correction ; recette réelle**)

Le service ignorait la fermeture de la connexion. J'ai d'abord vérifié que `@hono/node-server` interrompt bien `c.req.raw.signal` à la fermeture (§1.3). Puis j'ai écrit le test « arrêtée pendant un outil » et lancé ce test **sans** passer le signal à LangGraph : il a échoué (`promise resolved "{ succes: true, … }" instead of rejecting`). Avec le signal, il passe. Dans la recette réelle, 90 s après l'arrêt, le fil ne contient aucune réponse au message arrêté (scénario 7).

### Blocage 3 : 4 tests existants cassés par un appel en trop (**résolu par une décision**)

Dès l'ajout du panneau, 2 tests de l'assistant et 2 de la vision ont échoué :
- `expected "vi.fn()" to be called 1 times, but got 2 times` ;
- `expected 'http://ia/conversations' to be 'http://ia/vision'`.

Le panneau demandait la liste des fils à son affichage, donc à **chaque** ouverture de l'éditeur. Plutôt que d'adapter les tests, j'ai changé le comportement (D24-2e) : la liste n'est demandée qu'avec une application ouverte. Sur la plateforme, la même cause donnait 2 lignes `502 (Bad Gateway)` dans la console de `recette:comptes`, qui ne lance pas le service IA. Le panneau gère déjà ce cas (pas de liste), et un 502 du proxy est maintenant traduit en « service IA injoignable » (testé). La recette des comptes ignore ce 502, avec un commentaire qui explique pourquoi.

### Blocage 4 : la zone de saisie sortait de l'écran (**vu sur la capture de la recette ; corrigé et mesuré**)

La capture du scénario 6 montrait le fil rouvert, mais la zone de saisie et « Envoyer » étaient hors de la zone visible, et le sélecteur de fil à moitié caché. Il y avait deux causes :
- `scrollIntoView` sur le dernier message faisait aussi défiler la section entière ;
- la liste (260 px) ne tenait pas dans 45 % de la colonne.

La liste défile maintenant seule (`scrollTop`), elle mesure au plus 150 px, et la section passe à 55 %. Un script Chrome a **mesuré** la position des éléments par rapport à la section : sélecteur, saisie et « Envoyer » sont visibles en 1440 × 900 **et** en 1280 × 720.

### Blocage 5 : trois échecs de la recette, dus à la recette (**causes vérifiées**)

- **1ʳᵉ exécution, scénario 6.** `getByRole('heading', { name: 'Wax Awa' })` trouvait 2 éléments. La capture d'échec montre pourquoi : le titre « Bienvenue chez Wax Awa » du canevas correspond aussi, car la recherche est partielle par défaut. Corrigé avec `exact: true`. Le scénario 7 échouait par contrecoup (aucun fil ouvert).
- **2ᵉ exécution, scénario 3.** Le modèle a choisi `#4CAF50`, qui est bien un vert. Ma liste de verts acceptés était trop étroite : elle est remplacée par un test « le vert domine » (`v > r + 30` et `v > b + 30`), vérifié sur 7 couleurs.
- **2ᵉ exécution, scénario 7.** `getByLabel('Conversation')` trouvait aussi la liste « Messages de la **conversation** ». Corrigé avec `exact: true`.

La 3ᵉ exécution, sur une base neuve, passe 7 sur 7. Les scénarios 1 à 5 avaient déjà réussi dans les 3 exécutions, sauf le scénario 3 de la 2ᵉ (`#4CAF50`, ci-dessus).

---

## 5. Comment l'utiliser

```bash
pnpm base && pnpm serveur                       # PostgreSQL, comptes et applications
pnpm --filter @plateforme/service-ia start      # IA : fils dans PostgreSQL
pnpm dev                                        # éditeur → Mes applications → une application → « Conversation »

# la recette avec le vrai modèle (≈ 5 min ; serveur 4401 et service IA 4301 sur une base d'ESSAI vide) :
PIVOT_SERVEUR=http://127.0.0.1:4401 PIVOT_SERVICE_IA=http://127.0.0.1:4301 pnpm --filter @plateforme/editeur recette:conversation
```

## 6. Limites connues

- **La conversation ne vise pas l'élément sélectionné.** « Mets CE texte en rouge » marche dans l'onglet « Une seule demande », pas encore dans la conversation.
- **Un message arrêté reste dans le fil côté service** (sans réponse). Le modèle le verra au message suivant. C'est rarement gênant, mais c'est visible à la réouverture.
- **La boucle de `/agent` termine son tour** après un arrêt (≈ 40 s de GPU au plus) : elle n'a pas de signal, pour rester inchangée (O4).
- **Images et rechargement** : après un rechargement, « annule » vers un document qui contenait une image **supprimée depuis** est refusé, car le navigateur n'a plus l'image.
- **Le contexte du modèle** : la fenêtre des derniers messages (étape 1) limite ce qu'il voit d'un long fil.

## 7. Étape suivante

**Étape 3 : lire le cahier des charges.** Il s'agit de tirer le texte des PDF et des documents Word, de faire lire les scans par `qwen3-vl` (sans OCR à part) et de découper un texte trop long pour le contexte. Le panneau de conversation accueillera le document déposé.
