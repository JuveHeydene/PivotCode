# Phase 24 bis, étape 0 : PostgreSQL et les migrations

> **Date :** 04/12/2026 · **Statut : terminée ✅**

L'objectif : une base de données qui démarre d'une commande, un schéma décrit dans le code et appliqué de façon sûre, et des tests qui passent **avec ou sans** Docker.

---

## 1. Ce qui a été implémenté

```
compose.yaml                                ← NOUVEAU : PostgreSQL 18 (Docker), sur 127.0.0.1 seulement
package.json                                ← scripts « base » (démarrer) et « migrer »
packages/base-de-donnees/                   ← NOUVEAU paquet @plateforme/base-de-donnees
├── src/base.ts                             ← l'interface Base ; l'adaptateur PostgreSQL (pilote pg)
├── src/memoire.ts                          ← l'adaptateur PGlite (PostgreSQL en mémoire, pour les tests)
├── src/migrations.ts                       ← le schéma (migration n° 1) et migrer()
├── src/migrer.ts                           ← « pnpm migrer »
└── test/migrations.test.ts                 ← 14 tests × 2 moteurs, plus 2
```

### 1.1 Démarrer

```bash
pnpm base       # docker compose up -d --wait : PostgreSQL démarre, « healthy » en 2 s
pnpm migrer     # applique les migrations manquantes
```

La base n'écoute que sur `127.0.0.1:5432`. Le mot de passe par défaut (`pivotcode`) ne sert qu'au développement ; `PIVOT_PG_MOT_DE_PASSE` ou `PIVOT_PG_URL` le remplacent. Les données vivent dans un volume Docker (`pivotcode_donnees`) : elles survivent à `docker compose down`.

### 1.2 L'interface `Base`

```ts
interface Base {
  requete<T>(sql, parametres?): Promise<T[]>;   // toujours paramétrée : $1, $2…
  executer(sql): Promise<void>;                 // plusieurs instructions (migrations)
  transaction<T>(travail): Promise<T>;          // tout ou rien
  fermer(): Promise<void>;
}
```

Deux adaptateurs :

| Adaptateur | Moteur | Usage |
|---|---|---|
| `basePostgres(adresse)` | le vrai PostgreSQL 18.7, par le pilote `pg` (pool de connexions) | les serveurs, les essais |
| `baseMemoire()` (`@plateforme/base-de-donnees/memoire`) | **PGlite** 0.6.1 : PostgreSQL compilé en WebAssembly, dans le processus | les tests : une base neuve par test, sans Docker |

### 1.3 Le schéma (migration n° 1)

| Table | Colonnes | Règles tenues **par la base** |
|---|---|---|
| `utilisateurs` | id (uuid), courriel, nom, mot_de_passe (empreinte), role, actif, cree_le | courriel unique **sans tenir compte des majuscules** (index sur `lower(courriel)`) ; rôle `administrateur` ou `utilisateur` seulement |
| `sessions` | id (empreinte du jeton), utilisateur_id, cree_le, expire_le | supprimées avec le compte |
| `applications` | id, utilisateur_id, nom, document (jsonb), version, cree_le, modifie_le | supprimées avec le compte ; index par utilisateur et par date |
| `migrations` | numero, nom, empreinte, appliquee_le | (tenue par `migrer`) |

### 1.4 `migrer()`

- Applique, dans l'ordre, les migrations absentes de la table `migrations`.
- Fait **tout dans une transaction**, sous un **verrou consultatif** PostgreSQL (`pg_advisory_xact_lock`).
- Garde l'**empreinte** (SHA-256) du SQL de chaque migration. Si le code d'une migration déjà appliquée a changé, il refuse.
- Refuse une base qui contient une migration inconnue du code (un code plus ancien que la base).

## 2. Vérifications faites

**Tests** (`packages/base-de-donnees`, 30 en tout) : les 14 tests de schéma passent sur **les deux moteurs**. Sur PGlite, ils tournent toujours ; sur le vrai PostgreSQL, quand `PIVOT_PG_TEST_URL` est donnée. Dans ce cas, chaque test crée une base jetable (`pivot_essai_<hasard>`) et la supprime ensuite. Les 2 tests restants portent sur l'adresse de la base. Ce que couvrent les 14 tests de schéma :
- une base vide reçoit toutes les migrations ;
- un second passage ne rejoue rien ;
- une nouvelle migration s'applique seule ;
- deux démarrages simultanés n'appliquent qu'une fois ;
- une migration modifiée est refusée ;
- une base plus récente que le code est refusée ;
- une migration qui échoue ne laisse **rien** ;
- des numéros qui ne croissent pas sont refusés ;
- un courriel en double est refusé, même avec d'autres majuscules ;
- un rôle inconnu est refusé ;
- la suppression d'un compte supprime ses sessions et ses applications ;
- un document jsonb revient intact, accents et guillemets compris ;
- une transaction qui échoue n'écrit rien ;
- une valeur piégée (`x'); DROP TABLE utilisateurs; --`) est enregistrée telle quelle.

```
pnpm test                                                            → 16 tests (PGlite)
PIVOT_PG_TEST_URL=postgres://pivotcode:pivotcode@127.0.0.1:5432/pivotcode pnpm test   → 30 tests
```

**Essais sur le vrai serveur** (Docker, PostgreSQL 18.7) :
1. `pnpm migrer` sur la base neuve applique la migration 1, et `\dt` montre les 4 tables. Un second `pnpm migrer` répond « déjà appliquées : 1 · appliquées maintenant : aucune ».
2. Après `docker compose down` puis `up`, `pnpm migrer` répond encore « déjà appliquées : 1 » : **les données ont survécu**.
3. Après les 30 tests, `pg_database` ne contient aucune base `pivot_essai_%` : les bases jetables sont bien supprimées.

Dépôt : les 931 tests passent ; `tsc` et `oxlint` ne signalent rien.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D24b-0a | **PostgreSQL 18, dans Docker** | Choix de l'auteur. C'est le standard pour une plateforme à plusieurs utilisateurs ; LangGraph sait y enregistrer ses conversations (étape 4). Docker fonctionne déjà sur la machine sans sudo, donc rien à installer sur le système |
| D24b-0b | Le pilote **`pg`**, et du **SQL écrit à la main** (pas d'ORM) | `@langchain/langgraph-checkpoint-postgres` (étape 4) dépend lui-même de `pg` (vérifié : `dependencies: { pg: ^8.12.0 }`) : un seul pilote, un seul pool. Le schéma tient en 3 tables : un ORM (Prisma, Drizzle) apporterait un outil de plus pour peu de gain, et le SQL reste lisible pour un jury |
| D24b-0c | **Les migrations en TypeScript** (le SQL dans un tableau), avec une empreinte | Pas de fichiers à retrouver au démarrage (le chemin change entre `tsx`, vitest et un futur paquet compilé). L'empreinte empêche de modifier en douce une migration déjà appliquée |
| D24b-0d | **PGlite** pour les tests | `pnpm test` doit marcher sans Docker. PGlite est un **vrai** PostgreSQL : les mêmes `CHECK`, index, `jsonb` et `gen_random_uuid()`. Un faux en mémoire (pg-mem) aurait imité PostgreSQL, avec ses propres écarts |
| D24b-0e | Les mêmes tests sur le vrai PostgreSQL, à la demande | PGlite est en version 19.0, le serveur en 18.7, et PGlite n'a qu'**une** connexion. Le verrou n'est vraiment éprouvé que sur le serveur (voir le blocage 1) |
| D24b-0f | La base n'écoute que sur **127.0.0.1** | Le mot de passe par défaut n'est pas un secret : la base ne doit pas être joignable depuis le réseau |
| D24b-0g | **L'empreinte** du jeton de session en base, pas le jeton lui-même | Celui qui lirait la table (sauvegarde perdue, fuite) n'obtiendrait aucune session valide. Mis en place à l'étape 1 |

## 4. Les blocages rencontrés

### Blocage 1 : deux migrations simultanées se marchent dessus (**prévenu ; vérifié par l'expérience**)

**Le risque.** Le serveur et le service IA appliqueront tous deux les migrations au démarrage. S'ils démarrent ensemble, ils peuvent créer la même table en même temps.

**Vérification.** J'ai écrit le test « deux démarrages en même temps » (deux `migrer` lancés ensemble, sur deux connexions du pool), puis **retiré le verrou** pour voir si le test le détectait. Sur le vrai PostgreSQL, il échoue :

```
error: duplicate key value violates unique constraint "pg_type_typname_nsp_index"
```

Les deux transactions exécutent `CREATE TABLE IF NOT EXISTS migrations` en même temps : chacune voit que la table n'existe pas encore, et la seconde bute sur le catalogue de PostgreSQL. Avec le verrou (`pg_advisory_xact_lock`, libéré à la fin de la transaction), la seconde attend la première, puis trouve la migration déjà faite. Le test passe. Le code avec le verrou a été remis, et le test repasse.

**Ce que montre l'essai :** sur PGlite, le même test passe **même sans verrou**, car PGlite n'a qu'une connexion et exécute tout à la suite. C'est la raison de la décision D24b-0e : certains défauts ne se voient que sur le vrai serveur.

### Blocage 2 : où PostgreSQL 18 range ses données (**vérifié avant d'écrire le volume**)

Avant la version 18, l'image officielle gardait ses données dans `/var/lib/postgresql/data`. J'ai vérifié dans l'image téléchargée (`docker image inspect postgres:18-alpine`) :
- `PGDATA` vaut `/var/lib/postgresql/18/docker` ;
- le volume déclaré est `/var/lib/postgresql`.

Le volume est donc monté sur `/var/lib/postgresql`. Monter l'ancien chemin aurait laissé les données dans le conteneur, perdues à `docker compose down`. L'essai 2 (§2) montre qu'elles survivent.

### Note : le message `Ignored build scripts: esbuild` à l'installation

Il apparaît à chaque `pnpm add`. Il existait avant cette phase (vu à l'étape 0 de la phase 24, sans effet). Je ne l'ai pas « réglé » : approuver des scripts d'installation ne fait pas partie de cette étape.

## 5. Étape suivante

**Étape 1 : les comptes.** Le serveur `apps/serveur` (Hono, comme le service IA) avec :
- l'inscription, la connexion et la déconnexion ;
- le mot de passe haché ;
- la session dans un cookie httpOnly ;
- les rôles, le premier compte devenant administrateur.
