# Phase 24 bis, étape 4 : les conversations enregistrées, par utilisateur

> **Date :** 04/12/2026 · **Statut : terminée ✅**

Jusqu'ici, les fils de conversation de la phase 24 vivaient dans la mémoire du service IA (`MemorySaver`). Un redémarrage les effaçait, et n'importe qui pouvait écrire dans n'importe quel fil s'il en connaissait l'identifiant. Après cette étape :
- un fil **appartient** à un compte ;
- il est **gardé dans PostgreSQL**, avec ses messages et les documents nécessaires à l'annulation ;
- il **survit au redémarrage** du service.

---

## 1. Ce qui a été implémenté

```
packages/base-de-donnees/
├── src/migrations.ts            ← migration 2 « fils de conversation » : la table fils
├── src/fils.ts (+ test)         ← NOUVEAU : utiliser (ouvrir ou reprendre MON fil), lister, supprimer
apps/service-ia/
├── src/memoire-postgres.ts      ← NOUVEAU : le PostgresSaver de LangGraph, mis en place sous verrou
├── src/app.ts                   ← /conversation exige la session ; GET /conversations ; DELETE /conversations/:fil
├── src/serveur.ts               ← par défaut : base, migrations, comptes, mémoire PostgreSQL ; SANS_COMPTE=oui : comme avant
├── src/config.ts                ← PIVOT_PG_URL (même variable que le serveur), SANS_COMPTE
├── src/outils-graphe.ts         ← l'annulation compare les documents par leur CONTENU (memeContenu)
└── test/conversation-comptes.test.ts ← NOUVEAU : 7 tests (PGlite) + 2 sur le vrai PostgreSQL
apps/editeur/
├── vite.config.ts               ← proxy /ia → service IA (le cookie de session y passe, même origine)
└── src/main.tsx                 ← en mode plateforme, l'assistant parle à /ia
```

### 1.1 Deux tables, deux rôles

```
 public.fils (à nous)                         langgraph.* (au PostgresSaver de LangGraph)
 ───────────────────────────────              ─────────────────────────────────────────────
 id            'fil-essai'      ── même id ──► thread_id 'fil-essai'
 utilisateur_id → utilisateurs (CASCADE)       checkpoints        : l'état du graphe, point par point
 application_id → applications (SET NULL)      checkpoint_blobs   : les valeurs (messages, document, historique)
 titre         80 premiers caractères          checkpoint_writes  : les écritures en cours de pas
 cree_le, modifie_le                           checkpoint_migrations
```

LangGraph ne connaît qu'un `thread_id`. Il n'a aucune notion de propriétaire. La table `fils` porte donc la **propriété** : à qui est le fil, à quelle application il se rattache, son titre et sa date. Le service vérifie cette table **avant** d'appeler le graphe. Si le fil appartient à un autre compte, la réponse est 404 et le modèle ne reçoit rien.

### 1.2 Le parcours d'un message

```
POST /conversation  {fil, message, document, application?}   (cookie pivot_session)
  │
  ├─ pas de session valide ─────────────────────────────► 401 « Non connecté. »
  ├─ fils.utiliser(moi, fil) :
  │    nouveau → créé à mon nom (rattaché à l'application seulement si elle est À MOI)
  │    à moi   → modifie_le mis à jour
  │    à un autre → ────────────────────────────────────► 404 « Fil de conversation introuvable. »
  └─ graphe LangGraph (thread_id = fil) ; PostgresSaver lit et écrit l'état dans PostgreSQL
```

`fils.utiliser` tient en une requête : `INSERT … SELECT … ON CONFLICT (id) DO NOTHING`, puis, si rien n'a été inséré, `UPDATE … WHERE id = $1 AND utilisateur_id = $2`. Si deux comptes utilisent le même identifiant au même moment, un seul l'obtient (§4, blocage 2).

### 1.3 Les nouvelles routes du service IA

| Route | Rôle |
|---|---|
| `POST /conversation` | comme à la phase 24, avec en plus la session obligatoire et un champ facultatif `application` |
| `GET /conversations?application=<id>` | **mes** fils (ceux d'une application, si elle est donnée), les plus récents d'abord |
| `DELETE /conversations/:fil` | supprime **mon** fil et **tout son contenu** (`deleteThread` de LangGraph) |

Sans comptes (`SANS_COMPTE=oui`, essais en ligne de commande, tests), `/conversation` reste ouverte comme à la phase 24, et les deux routes de liste et de suppression répondent 404.

---

## 2. Vérifications faites

### 2.1 Les tests

| Fichier | Tests | Ce qu'ils montrent |
|---|---|---|
| `base-de-donnees/test/fils.test.ts` | 6 × 2 moteurs (PGlite, PostgreSQL) | fil créé à mon nom ; **isolation** (le fil d'Awa est « introuvable » pour Moussa) ; **premier usage simultané** par deux comptes : un seul l'obtient ; rattachement à MON application seulement ; suppression de l'application (fil détaché) et du compte (fils supprimés) |
| `service-ia/test/conversation-comptes.test.ts` | 7 (PGlite, mémoire vive) | sans session : 401 et **rien demandé au modèle** ; fil ouvert à mon nom ; Moussa refusé dans le fil d'Awa, et le modèle ne reçoit rien de lui ; deux messages dans le même fil ; supprimer efface aussi le contenu ; liste par application ; sans comptes, rien ne change |
| idem, sur le vrai PostgreSQL | 2 | **message 1, service arrêté puis relancé (nouveau pool, nouveau saver), message 2 « annule »** : l'annulation retrouve le document d'avant ; **deux services qui démarrent ensemble** : la mise en place de LangGraph ne se marche pas dessus |
| `service-ia/test/conversation.test.ts` | +1 | le même document, clés dans un autre ordre : l'annulation est acceptée ; enfants dans un autre ordre : refusée |

Dépôt : **1 042 tests** passent sans Docker (2 ignorés, ceux du vrai PostgreSQL). Avec `PIVOT_PG_TEST_URL`, `base-de-donnees` en passe 101 et `conversation-comptes` 9 sur 9. `tsc` ne signale rien. `oxlint` ne signale rien dans les fichiers de l'étape ; il garde 2 avertissements plus anciens, ailleurs (`noyau`, `generateur-vue`).

### 2.2 L'essai réel : vrai modèle, vrai PostgreSQL, vrai redémarrage

Serveur sur le port 4401 et service IA sur le port 4301, sur une base d'essai neuve (`pivot_essai_editeur`). Modèle `qwen3-vl:8b-instruct`, GPU bridé, avec une pause dès que la température dépasse 80 °C (elle est restée entre 61 et 65 °C). Le compte d'Awa a été créé par `curl` sur le serveur, et le cookie a été réutilisé pour le service IA.

| # | Demande | Résultat |
|---|---|---|
| 0 | `POST /conversation` **sans cookie** | **401** `Non connecté.` |
| 1 | « Crée la page d'accueil de ma boutique de pagnes « Wax Awa » : un titre, une phrase de présentation et un bouton « Commander ». » | 200 en 69,5 s ; `modifier_document` ✓ ; bouton `Commander` couleur `primaire` |
| 2 | « Mets le bouton en vert. » | 200 en 42,8 s ; bouton `Commander` couleur `succes` |
| — | **service IA arrêté** (port fermé, vérifié), puis relancé | `comptes actifs — fils dans PostgreSQL` |
| 3 | « Annule ce dernier changement. » | 200 en 10,7 s ; `annuler_derniere_modification` ✓ ; bouton revenu à `primaire` ; **document identique à celui d'avant « vert » : `True`** |

Le modèle a compris « ce dernier changement » après le redémarrage : il a retrouvé dans PostgreSQL les messages du fil **et** l'historique des modifications.

En base, après ces 3 messages :

| Table | Contenu |
|---|---|
| `fils` | 1 ligne : `fil-essai`, titre = début du 1er message, propriétaire renseigné |
| `langgraph.checkpoints` | 15 points de reprise |
| `langgraph.checkpoint_blobs` | 48 valeurs, **63 ko** |
| tout le schéma `langgraph` (index compris) | **264 ko** |

La base d'essai a ensuite été supprimée, et les deux processus arrêtés par leur PID.

---

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D24b-4a | Le **PostgresSaver officiel** de LangGraph (`@langchain/langgraph-checkpoint-postgres` 1.2.0), dans un **schéma à part** (`langgraph`) | C'est l'adaptateur prévu par LangGraph pour la même interface que `MemorySaver` : le graphe ne change pas. Le schéma à part garde ses 4 tables hors des nôtres. Elles passent par ses propres migrations, pas par les nôtres |
| D24b-4b | Une table **`fils` à nous** pour la propriété | LangGraph n'a pas de propriétaire de fil (§1.1). Vérifier avant le graphe évite aussi de dépenser du GPU pour une demande refusée |
| D24b-4c | **404**, pas 403, pour le fil d'un autre | Même règle que les applications (étape 2) : on ne révèle pas qu'un identifiant existe ailleurs |
| D24b-4d | Le service IA **lit la même session** que le serveur (même cookie, même table, `lireSession`) | Pas de second système de connexion. Un compte désactivé perd l'IA en même temps que ses applications, puisque `lireSession` ne rend rien pour un compte inactif |
| D24b-4e | Un **proxy `/ia`** dans l'éditeur, comme `/api` | Même raison que D24b-3a : le cookie `SameSite=Lax` n'est envoyé qu'à la même origine |
| D24b-4f | Supprimer un fil supprime **aussi** son contenu LangGraph (`deleteThread`) | Sinon, les messages resteraient en base sans propriétaire, et le même identifiant reprendrait l'ancienne conversation. C'est testé |
| D24b-4g | L'annulation compare les documents par leur **contenu** (`memeContenu`), et non plus par leur texte JSON | `jsonb` réordonne les clés (D24b-2d), et l'éditeur réécrit le document à sa façon. Avec `JSON.stringify`, une annulation légitime aurait été refusée (« modifiée depuis »). L'ordre des **listes** compte toujours, car l'ordre des enfants est l'ordre à l'écran |
| D24b-4h | `SANS_COMPTE=oui` garde le service **ouvert et en mémoire** | Les essais en ligne de commande et les campagnes des phases 22 à 24 ne demandent ni base ni compte |
| D24b-4i | `/agent` et `/vision` restent **ouvertes** | Elles ne gardent rien : rien n'y appartient à un compte. Voir les limites (§6) |

---

## 4. Les blocages rencontrés

### Blocage 1 : `setup()` de LangGraph n'a pas de verrou (**lu dans son code ; échec reproduit 3 fois sur 3 sans verrou**)

**Constat.** Dans le code du paquet (`dist/index.js`, `async setup()`), la méthode lit la version du schéma, puis applique les migrations qui manquent, **sans verrou**. Le service IA lance cette mise en place à chaque démarrage, et deux instances peuvent démarrer ensemble.

**Vérification.** Le test « deux services qui démarrent ENSEMBLE » lance deux `memoirePostgres` en parallèle sur une base neuve. Je l'ai lancé **après avoir retiré le verrou** : il a échoué **3 fois sur 3**, avec `duplicate key value violates unique constraint "pg_namespace_nspname_index"` ou `"pg_type_typname_nsp_index"` (les deux créent le même schéma ou la même table en même temps).

**Correction.** `memoirePostgres` prend un verrou consultatif de session (`pg_advisory_lock(2_424_003)`) sur une connexion à part, appelle `setup()`, puis le relâche dans un `finally`. Avec le verrou, le test passe.

### Blocage 2 : deux comptes, un même identifiant de fil, au même moment (**garde vérifiée en la retirant**)

Si l'`INSERT` n'avait pas de `ON CONFLICT (id) DO NOTHING`, le second compte recevrait une erreur de clé dupliquée, donc une erreur 500, au lieu de « introuvable ». J'ai retiré la clause. **3 tests échouent sur chacun des deux moteurs** (6 en tout) avec `duplicate key value violates unique constraint "fils_pkey"`. Clause remise : 12 sur 12.

### Blocage 3 : une ligne de test dangereuse (**trouvée à la relecture, avant tout lancement contre la base de développement**)

Pour repartir d'un schéma `langgraph` vide, un premier jet du test PostgreSQL faisait `DROP SCHEMA langgraph CASCADE` sur l'adresse donnée. Ce n'était pas une base jetable. Lancé contre la base de développement, il aurait effacé **toutes** les conversations. La ligne a été retirée : chaque test crée sa propre base jetable, comme `test/moteurs.ts`. J'ai vérifié que la base de développement n'avait pas de schéma `langgraph`, donc rien n'avait été perdu.

### Blocage 4 : l'annulation aurait refusé un document relu de PostgreSQL (**trouvé à la relecture ; test en échec avant la correction**)

L'outil d'annulation de la phase 24 compare le document reçu au document qu'il avait produit, pour refuser d'annuler si l'auteur a modifié l'application entre-temps. Il les comparait par `JSON.stringify`. L'essai réel passait, mais seulement parce que j'avais renvoyé **le texte exact** produit par le service. Le nouveau test (« clés dans un autre ordre ») a d'abord **échoué** : `expected 'REFUSÉ : l'application a été modifiée…' to match /^FAIT/`. Il passe avec `memeContenu` (D24b-4g).

### Blocage 5 : deux erreurs de type (**résolues**)

- `conversation.checkpointer?.deleteThread` : le `checkpointer` d'un graphe compilé est typé de façon trop large. Le service garde désormais **lui-même** la mémoire (`memoire`) et appelle `memoire.deleteThread`.
- `import type { Pool } from 'pg'` dans le service IA aurait demandé une dépendance de plus. Le type est **dérivé** du paquet commun : `ReturnType<typeof basePostgres>['pool']`.

---

## 5. Comment l'utiliser

```bash
pnpm base                  # PostgreSQL (Docker)
pnpm serveur               # comptes, applications : 127.0.0.1:4400
pnpm --filter @plateforme/service-ia start   # IA : 4300 ; migrations et tables LangGraph au démarrage
pnpm dev                   # l'éditeur : /api et /ia passent par le même proxy

# sans base ni compte, comme à la phase 24 :
SANS_COMPTE=oui pnpm --filter @plateforme/service-ia start

# les tests sur le vrai PostgreSQL (une base jetable par test) :
PIVOT_PG_TEST_URL=postgres://pivotcode:pivotcode@127.0.0.1:5432/pivotcode pnpm --filter @plateforme/service-ia test
```

## 6. Limites connues

- **Les points de reprise s'accumulent.** LangGraph garde un point par pas du graphe, soit 15 pour 3 messages ici, et chacun peut porter une copie du document. Ça fait 264 ko pour un petit document. Rien ne purge les anciens points d'un fil. Une purge (garder les N derniers) sera nécessaire si les fils deviennent longs.
- **Un compte supprimé directement en base** emporte ses lignes `fils` (`CASCADE`), mais pas leur contenu LangGraph : il n'y a pas de clé étrangère entre les schémas. L'application ne supprime jamais de compte (elle les désactive), donc ce cas ne se produit qu'à la main.
- **`/agent` et `/vision` ne demandent pas de session.** Elles ne gardent rien, mais elles consomment du GPU. Le service n'écoute que sur `127.0.0.1` par défaut. Avant une mise en ligne, elles devront exiger la session elles aussi.
- **L'éditeur n'a pas encore de panneau de conversation** : c'est l'étape 2 de la phase 24, qui s'appuiera sur `GET /conversations`.

## 7. Suite

La phase 24 bis est close : voir le bilan [00-objectifs-et-bilan.md](00-objectifs-et-bilan.md). On reprend la **phase 24 à son étape 2** : le panneau de conversation dans l'éditeur, qui liste les fils de l'application ouverte.
