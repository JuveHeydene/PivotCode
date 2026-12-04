# Phase 24 bis — Guide : les comptes et la base de données

> **Close le 04/12/2026** : bilan dans [00-objectifs-et-bilan.md](00-objectifs-et-bilan.md).
>
> **Décidée le 04/12/2026**, au milieu de la phase 24, juste après son étape 1. Le choix de l'auteur : PostgreSQL dans Docker, **tout de suite**, pour que le panneau de conversation (étape 2 de la phase 24) sache déjà qui est connecté.

## 0. Pourquoi cette phase

Jusqu'ici, PivotCode n'a qu'**un seul utilisateur** : l'application en cours est rangée dans le navigateur (`localStorage`), et les fils de conversation restent en mémoire vive dans le service IA. Changer de navigateur fait tout perdre, et redémarrer le service aussi.

Une plateforme low-code, elle, a des **utilisateurs** :
1. une personne **crée son compte**, puis **se connecte** ;
2. elle arrive sur **son** espace : **ses** applications, et personne d'autre ne les voit ;
3. tout ce qu'elle construit est **enregistré dans une base de données** ;
4. quand elle se reconnecte, **tout revient** : ses applications, ses pages, ses conversations ;
5. un **administrateur** voit les comptes et peut en désactiver un.

## 1. Le principe

```
 éditeur (navigateur) ──cookie de session──► apps/serveur (NOUVEAU) ─┐
        │                                     comptes, sessions,     │
        │                                     applications           ├──► @plateforme/base-de-donnees ──► PostgreSQL
        └──────────────────────────────────► apps/service-ia ────────┘    (NOUVEAU : connexion,          (Docker)
                                              /conversation : les fils     migrations, requêtes)
                                              enregistrés par utilisateur
```

- **Un paquet commun, `@plateforme/base-de-donnees`.** Il contient la connexion, les migrations et les requêtes. Le serveur et le service IA s'en servent tous les deux, sans dupliquer le schéma.
- **Un nouveau serveur, `apps/serveur`**, pour les comptes et les applications. Le service IA reste consacré à l'IA : il lira seulement la session pour savoir à qui appartient un fil.
- **L'éditeur ne change presque pas.** Il enregistre déjà par une interface du noyau, prévue pour être remplacée (`DepotDocument`, architecture hexagonale). On ajoute un adaptateur « serveur » à côté de l'adaptateur `localStorage`.
- **Le noyau reste le juge.** Un document est validé par le noyau avant d'être écrit en base, comme partout ailleurs.

## 2. Les étapes

| Étape | Contenu | Preuve attendue |
|---|---|---|
| 0 | PostgreSQL dans Docker (`compose.yaml`) ; le paquet `@plateforme/base-de-donnees` (connexion, migrations) ; le schéma : utilisateurs, sessions, applications | ✅ Faite : les mêmes tests passent sur PGlite (en mémoire) et sur le vrai PostgreSQL |
| 1 | **Comptes** : inscription, connexion, déconnexion ; mot de passe haché ; session dans un cookie httpOnly ; rôles `administrateur` et `utilisateur` (le premier compte est administrateur) | ✅ Faite : 22 tests du serveur, 18 × 2 des comptes ; essai réel (curl, vrai PostgreSQL) |
| 2 | **Les applications de chaque utilisateur** : créer, lister, ouvrir, enregistrer et supprimer, chacune validée par le noyau ; isolation stricte entre comptes | ✅ Faite : 12 tests du serveur, 8 × 2 en base ; essai réel (vrai document, image de 2 Mo, deux comptes, redémarrage) |
| 3 | **L'éditeur** : connexion, inscription, page « Mes applications », enregistrement sur le serveur, rechargement à la reconnexion ; espace administrateur | ✅ Faite : 28 tests de l'éditeur ; recette Chrome 8/8 (deux personnes, deux onglets, administration) |
| 4 | **Les conversations enregistrées** : la mémoire de LangGraph dans PostgreSQL, par utilisateur ; `/conversation` exige d'être connecté | ✅ Faite : 6 × 2 tests des fils, 9 du service IA (dont 2 sur le vrai PostgreSQL) ; essai réel avec le vrai modèle : un fil survit au redémarrage du service, le fil d'un autre est refusé |

## 3. Pièges connus d'avance

- **Les mots de passe.** Ils ne sont jamais gardés, ni écrits dans un journal : la base ne garde que leur empreinte (fonction lente, avec un sel). Le même message d'erreur répond à « compte inconnu » et à « mauvais mot de passe », pour ne pas révéler quels courriels ont un compte.
- **Les sessions.** Le cookie est `httpOnly` (inaccessible au JavaScript de la page) et `SameSite=Lax`. La base ne garde que l'empreinte du jeton.
- **L'isolation entre comptes.** Chaque requête sur une application filtre sur l'utilisateur connecté. Un test essaie d'ouvrir l'application d'un autre compte.
- **Deux onglets.** Le même document est enregistré depuis deux onglets : la colonne `version` refuse l'enregistrement périmé au lieu d'écraser en silence.
- **Les tests sans Docker.** `pnpm test` doit passer sur une machine sans base de données. D'où PGlite, un vrai PostgreSQL en mémoire. Les tests sur le vrai serveur sont lancés en plus, à la demande.

## 4. Critères pour clore la phase

| N° | Objectif | Preuve |
|---|---|---|
| B1 | Créer un compte, se connecter, se déconnecter | Tests ; essai réel |
| B2 | Deux rôles : l'administrateur gère les comptes, l'utilisateur ne voit que son espace | Tests (refus avec le mauvais rôle) |
| B3 | Les applications sont enregistrées en base et reviennent à la reconnexion, même après un redémarrage | Essai réel avec Docker |
| B4 | Aucun compte ne voit ni ne modifie les applications d'un autre | Tests d'isolation |
| B5 | Les fils de conversation sont enregistrés par utilisateur et survivent au redémarrage | Essai réel |
| B6 | Ni mot de passe ni jeton de session en clair, en base comme dans les journaux | Tests ; lecture de la base |
