# Phase 24 bis — Comptes et base de données

| | |
|---|---|
| **Période** | 4 décembre 2026 (décidée, puis réalisée : étapes 0 à 4) |
| **Origine** | La demande de l'auteur, au milieu de la phase 24 : « chaque utilisateur devra créer son app […] il crée son compte, il se login, il atterrit sur son interface ; des rôles, administrateur et simple utilisateur ; les pages d'un individu doivent être sauvées en base ; quand il se reconnecte, on récupère tout ». Choix de l'auteur : PostgreSQL dans Docker, tout de suite |
| **Guide** | [README.md](README.md) |
| **Décisions** | Numérotées par étape : D24b-0a à D24b-4i (dans chaque document d'étape) |
| **Suite** | Reprise de la phase 24 à son étape 2 (le panneau de conversation) |

## 1. Ce que l'on peut faire maintenant

Ouvrir l'éditeur mène à **« Se connecter »**. On peut aussi y **créer un compte** : le premier compte créé sur une base devient administrateur, les suivants sont de simples utilisateurs. Une fois connecté, on arrive sur **« Mes applications »** :
- créer une application, l'ouvrir dans l'éditeur, la supprimer ;
- tout est **enregistré automatiquement sur le serveur**, dans PostgreSQL ;
- l'état de l'enregistrement s'affiche à côté du nom ;
- se déconnecter, revenir le lendemain, ou depuis un autre navigateur : **tout revient**.

Personne ne voit les applications d'un autre, pas même l'administrateur. L'administrateur a une page **« Administration »** : il y change les rôles et désactive ou réactive des comptes. Il ne peut pas retirer le dernier administrateur.

Les **fils de conversation** avec l'IA appartiennent eux aussi à un compte. Ils sont gardés dans PostgreSQL et **survivent au redémarrage** du service : « annule ce dernier changement » fonctionne même après un arrêt.

```
 éditeur ──/api──► apps/serveur (4400) : comptes, sessions, applications ─┐
    │                                                                      ├─► @plateforme/base-de-donnees ─► PostgreSQL 18 (Docker)
    └────/ia───► apps/service-ia (4300) : /conversation, fils par compte ──┘     migrations, requêtes            public.* + langgraph.*
```

## 2. Les étapes

| Étape | Document | En bref |
|---|---|---|
| 0 | [01-etape-0-postgresql-et-migrations.md](01-etape-0-postgresql-et-migrations.md) | PostgreSQL dans Docker ; le paquet `base-de-donnees` ; migrations sous verrou, avec empreinte ; PGlite pour les tests |
| 1 | [02-etape-1-les-comptes.md](02-etape-1-les-comptes.md) | inscription, connexion, sessions (cookie HttpOnly, empreinte en base), scrypt, rôles, limiteur, `apps/serveur` |
| 2 | [03-etape-2-les-applications.md](03-etape-2-les-applications.md) | les applications de chaque compte : isolation, version (conflit 409), validation par le noyau, 20 Mo |
| 3 | [04-etape-3-l-editeur.md](04-etape-3-l-editeur.md) | l'éditeur devient une plateforme : connexion, mes applications, `DepotServeur`, administration ; recette Chrome |
| 4 | [05-etape-4-les-conversations.md](05-etape-4-les-conversations.md) | les fils par compte ; le PostgresSaver de LangGraph ; essai réel avec redémarrage |

## 3. Objectifs et bilan

Les critères de clôture du guide (§4) :

| N° | Objectif | Résultat |
|---|---|---|
| B1 | Créer un compte, se connecter, se déconnecter | ✅ Tests du serveur et des comptes (sur les deux moteurs) ; essai réel `curl` (étape 1) ; recette Chrome, scénarios 1 et 4 (étape 3) |
| B2 | Deux rôles : l'administrateur gère les comptes, l'utilisateur ne voit que son espace | ✅ 403 « Réservé aux administrateurs. » (tests, essai, recette 5) ; désactivation qui coupe la connexion (recette 7) ; jamais zéro administrateur (recette 8) |
| B3 | Les applications sont en base et reviennent à la reconnexion, même après un redémarrage | ✅ Essai réel de l'étape 2 (serveur redémarré : version 2 retrouvée, image identique octet pour octet) ; recette 3 et 4 (F5, puis déconnexion et reconnexion : 3 pages) |
| B4 | Aucun compte ne voit ni ne modifie les applications d'un autre | ✅ Tests d'isolation (réponse égale octet pour octet à celle d'une application inexistante) ; recette 5, dans deux navigateurs séparés. Même règle pour les fils (étape 4) |
| B5 | Les fils de conversation sont enregistrés par utilisateur et survivent au redémarrage | ✅ Essai réel, avec le vrai modèle : 2 messages, service arrêté puis relancé, « Annule ce dernier changement. » → le document d'avant, à l'identique. Le fil d'un autre compte est refusé (404, et le modèle ne reçoit rien) |
| B6 | Ni mot de passe ni jeton de session en clair, en base comme dans les journaux | ✅ Lu avec `psql` : `scrypt$32768$8$3$…`, et des empreintes SHA-256 pour les sessions (le jeton du cookie n'est pas trouvé en base) ; `grep` des journaux : aucun mot de passe. Le service IA masque le mot de passe de la base dans son message de démarrage |

Aucune régression : **1 042 tests** dans le dépôt sans Docker (contre 883 à la fin de la phase 23 et 1 026 à l'étape 3), plus ceux du vrai PostgreSQL à la demande ; `tsc` sans erreur ; les recettes historiques passent en mode `VITE_SANS_COMPTE=oui`.

## 4. À retenir en 4 phrases

1. Une protection contre la concurrence **se prouve en la retirant** : sans le verrou des migrations, de l'inscription ou de la mise en place de LangGraph, ou sans `ON CONFLICT`, les tests échouent, et l'erreur exacte est notée dans les documents d'étape.
2. L'architecture hexagonale du début a payé : passer du `localStorage` au serveur a demandé **un adaptateur** du port `DepotDocument`, sans changer le noyau, et LangGraph a gardé ses fils dans PostgreSQL en changeant **un** objet (`MemorySaver` → `PostgresSaver`).
3. Une base de données réordonne ce qu'on lui confie (`jsonb`) : il faut comparer des **contenus**, pas des textes. C'est un test qui a montré que l'annulation l'ignorait.
4. Un même code de test sur **PGlite et sur le vrai PostgreSQL** garde `pnpm test` sans Docker tout en vérifiant le vrai moteur. Les conflits de concurrence, eux, ne se voient que sur le vrai.

## 5. Limites connues

- **Pas de mot de passe oublié** ni de changement de mot de passe : il faudrait envoyer des courriels.
- **Conflit entre deux onglets** : on recharge ou on écrase, on ne fusionne pas.
- **Le limiteur de connexions est en mémoire** : il repart de zéro au redémarrage, et ne serait pas partagé entre plusieurs instances du serveur.
- **Les points de reprise de LangGraph s'accumulent** (15 pour 3 messages, 264 ko), et rien ne les purge.
- **`/agent` et `/vision` ne demandent pas de session**, et le service n'écoute que sur `127.0.0.1`. Avant une mise en ligne, elles devront l'exiger.
- Un compte supprimé **à la main** en base laisse le contenu LangGraph de ses fils (pas de clé étrangère entre schémas). L'application, elle, désactive les comptes et ne les supprime pas.
- **Pas de HTTPS en développement** : le cookie passe en `Secure` avec `COOKIE_SECURISE=oui`, à mettre derrière un vrai certificat.

## 6. Perspectives

- Le **panneau de conversation** dans l'éditeur (phase 24, étape 2), avec la liste des fils de l'application ouverte (`GET /conversations?application=`).
- Une **purge** des anciens points de reprise de chaque fil (garder les N derniers).
- Le changement de mot de passe (connecté), puis le mot de passe oublié si un envoi de courriel est prévu.
- Le partage d'une application entre comptes (lecture seule, puis édition), qui demanderait une table de droits.

## 7. Tests et fichiers

| Paquet | Tests (sans Docker) | Nouveau dans cette phase |
|---|---|---|
| `packages/base-de-donnees` | 54 (101 avec le vrai PostgreSQL) | tout le paquet : base, migrations, mots de passe, comptes, applications, fils |
| `apps/serveur` | 35 | tout le serveur : comptes, administration, applications |
| `apps/editeur` | 225 | client et dépôt serveur, plateforme ; recette `recette:comptes` (8 scénarios) |
| `apps/service-ia` | 257 (dont 2 sur le vrai PostgreSQL) | mémoire PostgreSQL, fils par compte, `memeContenu` |
| Racine | — | `compose.yaml` ; scripts `base`, `migrer`, `serveur` |
