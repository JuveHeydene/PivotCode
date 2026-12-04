# Phase 24 bis, étape 1 : les comptes

> **Date :** 04/12/2026 · **Statut : terminée ✅**

L'objectif : qu'une personne puisse **créer son compte**, **se connecter**, rester connectée d'une visite à l'autre et **se déconnecter**, avec deux rôles (`administrateur`, `utilisateur`), sans qu'aucun mot de passe ni jeton de session ne soit gardé en clair.

---

## 1. Ce qui a été implémenté

```
packages/base-de-donnees/
├── src/mots-de-passe.ts          ← NOUVEAU : hachage scrypt (node:crypto), vérification en temps constant
├── src/comptes.ts                ← NOUVEAU : inscrire, verifier, sessions, lister, modifier (rôle, actif)
├── test/moteurs.ts               ← NOUVEAU : PGlite toujours, le vrai PostgreSQL sur demande (sorti des tests de migration)
└── test/comptes.test.ts          ← NOUVEAU : 5 tests du hachage + 18 tests × 2 moteurs
apps/serveur/                     ← NOUVEAU serveur (Hono), port 4400
├── src/app.ts                    ← les routes, le cookie de session, CORS, CSRF, le contrôle des rôles
├── src/limiteur.ts               ← 5 échecs de connexion en 15 min → 429
├── src/config.ts, src/serveur.ts ← réglages ; démarrage (migrations, purge des sessions expirées)
└── test/app.test.ts              ← 22 tests, de bout en bout (HTTP → Hono → PostgreSQL en mémoire)
```

### 1.1 Les routes

| Route | Qui | Réponses |
|---|---|---|
| `POST /comptes/inscription` `{courriel, nom, motDePasse}` | tout le monde | 201 + cookie ; 400 (courriel invalide, mot de passe de moins de 8 caractères…) ; 409 (courriel déjà pris) |
| `POST /comptes/connexion` `{courriel, motDePasse}` | tout le monde | 200 + cookie ; 401 « Courriel ou mot de passe incorrect. » ; 403 (compte désactivé) ; 429 (trop d'essais) |
| `POST /comptes/deconnexion` | tout le monde | 200 ; la session est supprimée en base et le cookie effacé |
| `GET /comptes/moi` | connecté | 200 `{utilisateur}` ; 401 |
| `GET /admin/utilisateurs` | administrateur | 200 la liste ; 401 si non connecté ; 403 si simple utilisateur |
| `PATCH /admin/utilisateurs/:id` `{role?, actif?}` | administrateur | 200 ; 400 ; 404 ; 409 (ce serait retirer le dernier administrateur actif) |
| `GET /sante` | tout le monde | `{ok, service, base}` : la base répond-elle ? |

Les règles des rôles :
- **Le premier compte créé** devient administrateur ; les suivants sont de simples utilisateurs.
- **Un administrateur** peut promouvoir un compte, le rétrograder, le désactiver ou le réactiver.
- **Désactiver un compte** ferme toutes ses sessions, sur-le-champ.
- **La plateforme ne reste jamais sans administrateur actif** : retirer le dernier est refusé (409).

### 1.2 Comment un mot de passe est gardé

```
« Awa-Essai-2026 »  ──scrypt (N=2^15, r=8, p=3, sel aléatoire de 16 octets)──►  scrypt$32768$8$3$<sel>$<clé>
```

- **Seule l'empreinte va en base**, jamais le mot de passe.
- **Les paramètres voyagent avec l'empreinte** : on pourra durcir le réglage plus tard sans casser les comptes existants.
- **La comparaison se fait en temps constant** (`timingSafeEqual`).
- **Les accents sont normalisés** (NFC) : « café » tapé sur deux claviers différents donne la même empreinte.

### 1.3 Comment une session est tenue

1. À la connexion, le serveur tire **32 octets au hasard** : c'est le jeton.
2. Le navigateur reçoit ce jeton dans le cookie `pivot_session` : `HttpOnly` (le JavaScript de la page ne peut pas le lire), `SameSite=Lax`, `Path=/`, 7 jours, et `Secure` en production (`COOKIE_SECURISE=oui`).
3. La base, elle, ne garde que **l'empreinte SHA-256 du jeton**. Lire la table `sessions` ne permet d'ouvrir aucune session.
4. À chaque requête, le serveur calcule l'empreinte du cookie et la cherche en base. Une session expirée est supprimée ; un compte désactivé ne vaut plus rien.

### 1.4 Les requêtes d'autres sites (CSRF)

Le cookie part avec chaque requête vers le serveur, même si cette requête est déclenchée par un autre site. Trois défenses :
- **Toute requête qui modifie doit être du JSON** (sinon 415). Un formulaire HTML ne sait pas en envoyer.
- **CORS** : un `fetch` en JSON depuis un autre site doit d'abord demander la permission au serveur, qui ne l'accorde qu'aux origines de l'éditeur (`credentials: true`).
- **Le middleware `csrf` de Hono** refuse les formulaires venus d'une autre origine (403).

## 2. Vérifications faites

### 2.1 Les tests

**`packages/base-de-donnees`.** 5 tests portent sur le hachage :
- sel différent à chaque empreinte ;
- bon et mauvais mot de passe ;
- paramètres lus dans l'empreinte ;
- empreintes mal formées ;
- accents normalisés.

18 tests portent sur les comptes, **sur les deux moteurs**. Ils couvrent :
- le premier compte administrateur ;
- deux inscriptions simultanées (§4, blocage 2) ;
- un courriel en double, quelles que soient les majuscules ;
- l'empreinte en base ;
- la même réponse pour un courriel inconnu et un mauvais mot de passe ;
- l'empreinte du jeton en base ;
- l'expiration à 7 jours, à la seconde près ;
- la déconnexion d'une seule session ;
- la purge des sessions expirées ;
- la désactivation et la réactivation ;
- la promotion d'un compte, et le refus de retirer le dernier administrateur ;
- un identifiant mal formé (`1' OR '1'='1`), qui donne « introuvable ».

**`apps/serveur`** (22 tests) : de bout en bout, des requêtes HTTP jusqu'à PostgreSQL en mémoire, cookies compris. En plus de ce qui précède, ils couvrent :
- les attributs du cookie ;
- l'ancien cookie, qui ne vaut plus rien après la déconnexion ;
- le blocage après 5 échecs (`Retry-After: 900`), levé après 15 minutes ;
- le compteur d'échecs remis à zéro par une connexion réussie ;
- le formulaire d'un autre site (403), le `text/plain` (415), CORS ;
- l'utilisateur qui essaie de se promouvoir lui-même (403) ;
- la session d'un compte désactivé, qui tombe ;
- un rôle inconnu ou un champ en trop dans un `PATCH` (400) ;
- la réponse, qui ne contient jamais ni mot de passe ni empreinte.

### 2.2 L'essai réel

Le vrai serveur a été lancé (`pnpm start`, port 4401) sur le PostgreSQL de Docker, dans une base à part (`pivot_essai_comptes`), supprimée ensuite. Ta base de développement est restée vide : **ton premier compte sera l'administrateur**. Le parcours a été joué avec `curl`, qui garde les cookies comme un navigateur :

| Demande | Réponse | Durée |
|---|---|---|
| inscription `admin@essai.sn` | 201, rôle `administrateur` | 0,32 s |
| inscription `awa@essai.sn` | 201, rôle `utilisateur` ; cookie `pivot_session` HttpOnly | 0,31 s |
| `GET /comptes/moi` (Awa) | 200, Awa | 0,006 s |
| `GET /admin/utilisateurs` (Awa) | 403 « Réservé aux administrateurs. » | 0,004 s |
| `GET /admin/utilisateurs` (admin) | 200, les 2 comptes | 0,005 s |
| connexion, mauvais mot de passe | 401 « Courriel ou mot de passe incorrect. » | 0,31 s |
| connexion, courriel inconnu | 401, **même message** | ~~0,60 s~~ → 0,31 s après correction (§4, blocage 1) |
| connexion `AWA@essai.sn` (majuscules), bon mot de passe | 200 | 0,30 s |
| formulaire d'un autre site | 403 Forbidden | 0,003 s |
| déconnexion, puis `/comptes/moi` avec l'ancien cookie | 200, puis **401** | — |
| **serveur redémarré**, puis `/comptes/moi` (admin) | 200 : la session a survécu (elle est en base) | — |
| 6 mauvais mots de passe de suite sur Awa | 401 ×5, puis **429** ; le bon mot de passe est alors refusé aussi (`retry-after: 899`) | — |

**Ce que contient la base** (lu avec `psql`) :
- `utilisateurs.mot_de_passe` vaut `scrypt$32768$8$3$WJm_N…` : aucun mot de passe en clair.
- `sessions.id` contient des empreintes de 64 caractères hexadécimaux, et `SELECT … WHERE id = '<jeton du cookie>'` ne trouve rien : le jeton lui-même n'est pas en base.
- La durée d'une session (`expire_le − cree_le`) est de 7 jours.
- Les journaux du serveur ne contiennent aucun des deux mots de passe de l'essai (`grep`).

Dépôt : les 976 tests passent (71 aussi sur le vrai PostgreSQL) ; `tsc` et `oxlint` ne signalent rien.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D24b-1a | **scrypt** (`node:crypto`), N=2¹⁵, r=8, p=3 | L'OWASP (*Password Storage Cheat Sheet*, lue à la source) recommande Argon2id, puis « *If Argon2id is not available, use scrypt* ». Argon2 demande un paquet natif (scripts d'installation, que pnpm bloque ici) ; scrypt est dans Node. Parmi les réglages équivalents de l'OWASP, celui-ci prend **32 Mio** par calcul, contre 128 Mio pour N=2¹⁷, p=1. Mesuré sur la machine : 303 ms (contre 466 ms) |
| D24b-1b | Un **jeton aléatoire en cookie**, son empreinte en base (pas de JWT) | Une session en base se **révoque** immédiatement (déconnexion, compte désactivé), ce qu'un JWT ne permet pas sans liste noire. Le service IA lira la même table à l'étape 4 |
| D24b-1c | Un serveur **à part** (`apps/serveur`, port 4400) | Les comptes ne sont pas de l'IA. Le service IA reste consacré au modèle, et partage seulement le paquet `base-de-donnees` |
| D24b-1d | **Le même message** pour « courriel inconnu » et « mauvais mot de passe », **et le même temps** (empreinte factice) | Sinon, on pourrait tester une liste de courriels pour savoir qui a un compte |
| D24b-1e | L'inscription **dit** « courriel déjà pris » (409) | Sans courriel de confirmation (pas de serveur de courriel à cette étape), on ne peut pas faire autrement sans dérouter un vrai utilisateur. Limite connue, notée pour plus tard |
| D24b-1f | « Compte désactivé » n'est dit **qu'après le bon mot de passe** | Ne rien révéler à qui ne connaît pas le mot de passe |
| D24b-1g | Le limiteur compte par **courriel**, en mémoire | Il protège un compte précis contre les essais en série. Limite assumée : un tiers peut bloquer un compte 15 minutes, et le compteur repart à zéro au redémarrage du serveur |
| D24b-1h | Le premier compte est administrateur, sous **verrou** | Pas de compte administrateur écrit en dur ni de mot de passe par défaut. Le verrou garantit un seul administrateur même si deux inscriptions arrivent ensemble |
| D24b-1i | Jamais **zéro** administrateur actif | Sinon, plus personne ne pourrait gérer les comptes |

## 4. Les blocages rencontrés

### Blocage 1 : la première demande avec un courriel inconnu prenait deux fois plus de temps (**trouvé à l'essai réel ; résolu, cause mesurée**)

**Symptôme.** À l'essai, la connexion d'un courriel inconnu a pris **0,60 s**, contre **0,31 s** pour un mauvais mot de passe. Un tel écart permet de savoir qu'un courriel n'a pas de compte.

**Diagnostic.** Le code calculait l'empreinte factice à la **première** demande qui en avait besoin : cette demande-là payait deux hachages (créer l'empreinte factice, puis la vérifier). Vérifié en répétant la mesure 5 fois de chaque côté : courriel inconnu entre 0,30 et 0,32 s, mauvais mot de passe entre 0,30 et 0,31 s. **Seule la première demande** était lente.

**Correction.** L'empreinte factice est calculée **dès le démarrage** (`creerComptes`). Serveur relancé, la **toute première** demande avec un courriel inconnu prend 0,308 s, et un mauvais mot de passe 0,300 s.

Les tests ne pouvaient pas le voir : ils utilisent un coût de hachage minuscule (`COUT_ESSAI`) pour aller vite. C'est le vrai réglage, sur la vraie machine, qui l'a révélé.

### Blocage 2 : un test de concurrence qui ne prouvait rien (**résolu**)

**Symptôme.** Le test « quatre inscriptions simultanées : un seul administrateur » passait sur le vrai PostgreSQL… **même après avoir retiré le verrou** (3 essais sur 3).

**Diagnostic.** Les transactions d'inscription durent quelques millisecondes : en pratique, elles ne se chevauchaient jamais. Le test ne provoquait pas la situation qu'il prétendait vérifier.

**Correction.** J'ai écrit un test **déterministe** :
1. une transaction prend le verrou, insère un compte et attend ;
2. pendant ce temps, une inscription est lancée ;
3. le test vérifie qu'elle **attend** (300 ms) ;
4. une fois le verrou libéré, elle reçoit le rôle `utilisateur`.

Ce test échoue sans le verrou (`expected true to be false` : l'inscription n'a pas attendu) et passe avec lui. Comme pour les migrations, PGlite le passe même sans verrou, car il n'a qu'une connexion. Seul le vrai serveur le prouve.

### Blocage 3 : une base jetable oubliée après un test en échec (**résolu, cause vérifiée**)

**Symptôme.** Après les essais, `pg_database` contenait encore `pivot_essai_a124a926bf34`.

**Diagnostic.** Son contenu (`second@x.sn`, administrateur) désigne l'essai volontaire **sans verrou** du blocage 2. Le test avait échoué **avant** de libérer la transaction qui tenait le verrou. Cette transaction restait ouverte, et PostgreSQL refuse de supprimer une base encore utilisée.

**Correction.**
- Le test libère la transaction dans un `finally`. Revérifié : sans verrou, le test échoue toujours, et cette fois aucune base ne reste.
- La base oubliée a été supprimée à la main.

## 5. Comment l'utiliser

```bash
pnpm base                                  # PostgreSQL (Docker)
pnpm serveur                               # serveur sur http://127.0.0.1:4400 (migrations appliquées au démarrage)

curl -c jar -H 'Origin: http://localhost:5173' -H 'Content-Type: application/json' \
  -d '{"courriel":"moi@exemple.sn","nom":"Moi","motDePasse":"un-mot-de-passe"}' localhost:4400/comptes/inscription
curl -b jar -H 'Origin: http://localhost:5173' localhost:4400/comptes/moi
```

## 6. Étape suivante

**Étape 2 : les applications de chaque utilisateur.** Créer, lister, ouvrir, enregistrer et supprimer. Chaque document sera validé par le noyau avant d'être écrit, et la colonne `version` refusera un enregistrement périmé (deux onglets). Un test vérifiera qu'un compte ne peut ni lire ni modifier l'application d'un autre.
