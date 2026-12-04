# Phase 24 bis, étape 2 : les applications de chaque utilisateur

> **Date :** 04/12/2026 · **Statut : terminée ✅**

L'objectif : que chaque utilisateur ait **ses** applications en base. Il doit pouvoir les créer, les lister, les ouvrir, les enregistrer et les supprimer, **sans jamais voir celles d'un autre**, et les retrouver à sa prochaine connexion.

---

## 1. Ce qui a été implémenté

```
packages/base-de-donnees/
├── src/applications.ts           ← NOUVEAU : lister, creer, lire, enregistrer (avec version), supprimer
└── test/applications.test.ts     ← NOUVEAU : 8 tests × 2 moteurs
apps/serveur/
├── src/routes-applications.ts    ← NOUVEAU : les routes /applications ; le noyau valide chaque document
├── src/outils-http.ts            ← NOUVEAU : réponses d'erreur et lecture du corps (sortis de app.ts)
├── src/app.ts, src/config.ts     ← les routes branchées ; TAILLE_MAX_APPLICATION_MO (20 par défaut)
└── test/applications.test.ts     ← NOUVEAU : 12 tests de bout en bout
```

### 1.1 Les routes (toutes : 401 si non connecté)

| Route | Réponses |
|---|---|
| `GET /applications` | 200 : **mes** applications (id, nom, version, dates), la plus récemment modifiée d'abord, **sans** les documents |
| `POST /applications` `{document}` | 201 : l'application, en version 1 ; 400 si le noyau refuse le document ; 413 si elle est trop lourde |
| `GET /applications/:id` | 200 : l'application et son document ; 404 |
| `PUT /applications/:id` `{document, version}` | 200 : nouvelle version ; 400 ; 404 ; **409** si `version` n'est plus la version actuelle (la réponse donne `versionActuelle`) |
| `DELETE /applications/:id` | 200 ; 404 |

### 1.2 L'isolation entre comptes

Chaque requête SQL du module porte `utilisateur_id = $…`. Il n'existe **aucune** requête qui lise une application par son seul identifiant. L'application d'un autre compte est donc introuvable, et la réponse (404 « Application introuvable. ») est **identique** à celle d'une application qui n'existe pas. On ne révèle même pas son existence.

### 1.3 Le noyau est le juge

Avant toute écriture, le document passe par `depuisImbrique`, qui contrôle la structure, le catalogue et les règles du noyau. Il est ensuite **réécrit sous sa forme canonique** (`versImbrique` du document lu), avec un identifiant sur chaque nœud. La base ne contient donc que des documents que le noyau sait relire. Le **nom** de l'application vient de la racine (`Application.nom`) : il ne peut pas diverger du document.

### 1.4 Deux onglets : la version

Chaque application a une `version`. Un enregistrement envoie la version qu'il a lue, et une **seule instruction SQL** vérifie la version et écrit :

```sql
UPDATE applications SET document = $4, version = version + 1, …
WHERE id = $1 AND utilisateur_id = $2 AND version = $5
```

Si un autre onglet a enregistré entre-temps, aucune ligne ne correspond : la réponse est 409, et rien n'est écrasé. L'éditeur (étape 3) proposera alors de recharger.

### 1.5 La taille

Une image téléversée est **dans** le document (adresse `data:`, phase 13) : une application peut donc peser plusieurs Mo. Au-delà de `TAILLE_MAX_APPLICATION_MO` (20 Mo par défaut), le serveur répond 413 **avant** d'avoir lu tout le corps (middleware `bodyLimit` de Hono).

## 2. Vérifications faites

### 2.1 Les tests

**`packages/base-de-donnees`** : 8 tests, sur PGlite et sur le vrai PostgreSQL. Ils couvrent :
- le document relu intact, accents et `data:` compris ;
- la liste limitée à mes applications, triée et sans documents ;
- **l'isolation** : un autre compte ne peut ni lire, ni enregistrer, ni supprimer ;
- la version qui augmente, et le conflit sans écrasement ;
- **trois enregistrements simultanés** de la même version, dont un seul passe ;
- la suppression ;
- les identifiants mal formés ;
- l'ordre des clés dans `jsonb` (voir la décision D24b-2d).

**`apps/serveur`** : 12 tests, de bout en bout. Ils couvrent :
- 401 partout sans session ;
- la forme canonique et le nom tiré du document ;
- un document refusé par le noyau, qui n'est **pas** écrit ;
- un document absent ou qui n'est pas un objet ;
- **l'isolation**, où la réponse est égale octet pour octet à celle d'une application inexistante ;
- le conflit (409 avec `versionActuelle`) ;
- un enregistrement invalide, qui laisse l'ancien document en place ;
- la suppression sans corps ;
- 413 au-delà de la limite ;
- une image `data:` gardée telle quelle ;
- **se déconnecter, se reconnecter : tout revient**.

Dépôt : les 996 tests passent (87 dans `base-de-donnees` sur le vrai PostgreSQL) ; `tsc` et `oxlint` ne signalent rien.

### 2.2 L'essai réel

Le vrai serveur tournait sur le PostgreSQL de Docker, dans une base à part (`pivot_essai_applications`), supprimée ensuite. Les requêtes ont été envoyées avec `curl`. Le document est un **vrai** document produit par la conversation de la phase 24 : la page « Wax Awa » de la série du `2026-12-04-18h01`, avec ses 4 éléments.

| Demande | Réponse | Durée |
|---|---|---|
| Awa crée « Wax Awa » | 201, nom « Wax Awa » (tiré du document), version 1 | 15 ms |
| Awa enregistre en ajoutant une image de 2 Mo (2,7 Mo en base64) | 200, version 2 | 110 ms |
| le même enregistrement, avec la version 1, depuis un « autre onglet » | **409**, `versionActuelle: 2` | — |
| Awa envoie une application de 21 Mo | **413** « Application trop lourde (20 Mo au plus). » | 4 ms |
| Moussa : sa liste | `[]` | — |
| Moussa : ouvrir, puis supprimer l'application d'Awa | **404**, 404 | — |
| Awa ouvre son application | 200, 2,8 Mo ; **l'image est identique** octet pour octet ; Titre, Texte, ChampTexte, Bouton, Image | 44 ms |
| **serveur redémarré** ; Awa, avec le même cookie | « Wax Awa », version 2 | — |

En base (`pg_column_size`), le document pèse 2 732 kB, autant que son texte JSON. PostgreSQL n'a rien gagné à le compresser : une image est déjà compressée, et l'essai utilisait des octets aléatoires pour la simuler.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D24b-2a | Le serveur garde le **format imbriqué**, sous forme **canonique** | C'est le format d'échange du projet (phase 4), celui que reçoit déjà le service IA, et `depuisImbrique` le valide. Le réécrire après lecture garantit que la base ne contient que ce que le noyau accepte. Le format interne de l'éditeur (`DocumentPivot`) reste un détail de l'éditeur |
| D24b-2b | L'application d'un autre compte donne **404**, pas 403 | Un 403 dirait « elle existe, mais elle n'est pas à vous » |
| D24b-2c | Le **conflit de version** est vérifié dans l'instruction `UPDATE` elle-même | Lire la version puis écrire laisserait une fenêtre où deux onglets passent. Testé avec trois enregistrements simultanés |
| D24b-2d | `jsonb` plutôt que `json` | `jsonb` est le type courant de PostgreSQL pour du JSON (validé, indexable). **Conséquence vérifiée par un test** : il ne garde pas l'ordre des clés (`format`, `racine`, `versionMetamodele` reviennent triés). Le contenu est le même, mais `JSON.stringify` donne un autre texte. Cela comptera à l'étape 4 : l'outil d'annulation de la phase 24 compare des documents avec `JSON.stringify` |
| D24b-2e | Le **nom** vient du document | Un seul endroit pour le nom ; renommer l'application dans l'éditeur la renomme dans la liste |
| D24b-2f | **20 Mo** au plus par application | Assez pour quelques images téléversées. Au-delà, chaque enregistrement réécrirait un document énorme |
| D24b-2g | Un administrateur **ne voit pas** les applications des autres | Rien ne le demandait, et c'est le choix le plus protecteur. Un accès d'assistance, s'il en faut un, sera une décision explicite |

## 4. Les blocages rencontrés

### Blocage 1 : un document sans `document` donnait un message en anglais (**résolu**)

**Symptôme.** Un test attendait `document : obligatoire` et a reçu `document : Invalid input: expected nonoptional, received undefined`.

**Diagnostic.** Avec zod 4, une clé `z.unknown()` dans un objet est **obligatoire** : zod rejetait lui-même la demande, avec son message par défaut, avant notre contrôle.

**Correction.** `document: z.unknown().optional()`. L'absence est ensuite traitée par `normaliser`, qui répond « document : obligatoire ». Testé.

### Blocage 2 : le document avec image était refusé (**erreur du test, pas du serveur**)

**Symptôme.** Le test « une image téléversée est gardée telle quelle » n'obtenait pas d'application.

**Diagnostic.** Le message du noyau, obtenu en appelant `depuisImbrique` directement : `Image : la propriété obligatoire « description » est absente.` Le noyau exige un texte alternatif sur toute image, pour l'accessibilité. Le serveur a fait exactement ce qu'il devait.

**Correction.** Le test donne une `description` à l'image.

## 5. Limites connues

- **Les images sont dans le document.** Chaque enregistrement renvoie et réécrit toutes les images de l'application (2,7 Mo dans l'essai, en 110 ms). Si les applications grossissent, il faudra ranger les images à part (une table ou un stockage de fichiers) et ne garder que leur adresse dans le document.
- **Pas de corbeille.** Une application supprimée l'est définitivement ; l'éditeur demandera confirmation.

## 6. Étape suivante

**Étape 3 : l'éditeur.**
- Les écrans de connexion et d'inscription.
- La page « Mes applications ».
- Un adaptateur `DepotDocument` qui enregistre sur le serveur au lieu du `localStorage`, avec reprise sur conflit.
- Tout est rechargé à la reconnexion.
- L'espace administrateur.
- Un essai réel dans Chrome, avec deux comptes.
