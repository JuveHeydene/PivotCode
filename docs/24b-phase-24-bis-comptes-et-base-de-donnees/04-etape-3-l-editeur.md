# Phase 24 bis, étape 3 : l'éditeur devient une plateforme

> **Date :** 04/12/2026 · **Statut : terminée ✅**

L'objectif, dans les mots de l'auteur : « un individu crée son compte, il se login, il atterrit sur son interface […] les pages d'un individu doivent être sauvées en base ; quand il se reconnecte, on récupère tout ».

---

## 1. Ce qui a été implémenté

```
apps/editeur/
├── src/main.tsx                       ← choisit le mode : plateforme (défaut) ou éditeur seul (VITE_SANS_COMPTE=oui)
├── vite.config.ts                     ← proxy /api → apps/serveur (dev et preview)
├── src/Editeur.tsx                    ← une seule prop en plus : enTete (la barre de l'application ouverte)
├── src/adaptateurs/
│   ├── client-serveur.ts (+ test)     ← NOUVEAU : les appels au serveur, erreurs en français
│   └── depot-serveur.ts (+ test)      ← NOUVEAU : le port DepotDocument du noyau, branché sur le serveur
├── src/plateforme/
│   ├── Plateforme.tsx (+ test)        ← NOUVEAU : connexion → mes applications → éditeur / administration
│   ├── Connexion.tsx                  ← se connecter, créer un compte
│   ├── MesApplications.tsx            ← la liste ; créer, ouvrir, supprimer (confirmation) ; importer
│   ├── EspaceEdition.tsx              ← une application dans l'éditeur ; état de l'enregistrement ; conflit
│   ├── Administration.tsx             ← les comptes : rôle, désactiver / réactiver
│   └── plateforme.css
└── recette/comptes.mjs                ← NOUVEAU : recette dans un vrai Chrome (pnpm recette:comptes)
apps/serveur, packages/base-de-donnees ← le nom d'une application suit le document s'il en porte un, sinon il est gardé
```

### 1.1 Le parcours

```
 ┌───────────────┐  connexion /    ┌────────────────────┐  ouvrir   ┌──────────────────────────────────┐
 │ Se connecter  │ ─ inscription ─►│ Mes applications   │ ────────► │ ← Mes applications  Atelier Awa  │
 │ (ou créer un  │                 │ + Nouvelle         │           │ Enregistré          [éditeur]    │
 │  compte)      │ ◄─ déconnexion ─│ ▸ Atelier Awa  ✕   │ ◄──────── │                                  │
 └───────────────┘                 └────────────────────┘  retour   └──────────────────────────────────┘
                                        │ (administrateur)
                                        ▼
                                   Administration : comptes, rôle, désactiver
```

L'adresse garde l'endroit où l'on se trouve (`#/`, `#/app/<id>`, `#/admin`). Recharger la page, ou revenir le lendemain (la session dure 7 jours), ramène au même endroit, toujours connecté.

### 1.2 L'éditeur ne change presque pas : un adaptateur de plus

Le noyau définit depuis la phase 1 un **port** `DepotDocument` (`charger`, `enregistrer`). L'éditeur l'utilisait avec `DepotLocalStorage`. Cette étape ajoute un second adaptateur, **`DepotServeur`**, sans toucher au noyau. Dans `Editeur.tsx`, une seule ligne change : la barre du haut accepte un contenu (`enTete`).

`DepotServeur` :
- **regroupe** les changements : après 800 ms sans changement, un seul envoi part. Une frappe au clavier ne déclenche donc pas un envoi de plusieurs Mo ;
- n'envoie **qu'une chose à la fois**, et toujours le document le plus récent, avec la **version** lue ;
- **en cas de conflit** (409 : un autre onglet a enregistré), s'arrête et laisse l'auteur choisir : « Recharger (perdre mes dernières modifications) » ou « Garder les miennes (écraser) » ;
- **en cas de panne** (réseau coupé, serveur arrêté), réessaie seul toutes les 5 s. Une demande refusée (trop lourde, 413) n'est pas réessayée : le message est affiché ;
- **si la session a expiré** (401), garde les modifications et propose « Réessayer » après une reconnexion ;
- **au retour à la liste**, envoie tout de suite ce qui attend ; si c'est impossible, il demande confirmation. Le navigateur prévient aussi avant de fermer un onglet qui a des modifications non envoyées.

L'état s'affiche à côté du nom : « Enregistré », « Modifications en attente… », « Enregistrement… », « Modifiée ailleurs », « Non enregistré », « Session expirée ».

### 1.3 Le cookie de session passe par la même origine (proxy `/api`)

L'éditeur appelle `/api/…` sur **sa propre origine**, et Vite (en développement comme en `preview`) transmet ces appels au serveur (`vite.config.ts`). Pour le navigateur, le cookie de session est donc un cookie **du site** : aucun cookie tiers, aucune règle CORS. En production, un proxy inverse (nginx, Caddy…) fait la même chose.

### 1.4 Les deux modes

| Mode | Comment | Pour quoi |
|---|---|---|
| **Plateforme** (par défaut) | `pnpm base`, `pnpm serveur`, `pnpm dev`, puis http://localhost:5173 | l'usage normal : comptes, applications en base |
| **Éditeur seul** | `VITE_SANS_COMPTE=oui` | les recettes historiques (`pnpm recette`…) et les démonstrations hors ligne ; le document reste dans le navigateur, comme avant |

**L'application d'avant les comptes n'est pas perdue.** Si ce navigateur garde une application dans son `localStorage` et qu'elle est valide pour le noyau, « Mes applications » propose de « L'importer dans mon compte ».

## 2. Vérifications faites

### 2.1 Les tests (sans serveur ni navigateur)

- **`client-serveur.test.ts`** (6 tests) :
  - les adresses `/api/…`, avec `credentials: 'same-origin'` et du JSON ;
  - les messages du serveur, rendus tels quels ;
  - un serveur arrêté : le proxy répond 502 sans JSON, ou le réseau est coupé ;
  - le 409, qui devient un conflit avec la version actuelle ;
  - un identifiant encodé dans l'adresse (`a/../b` devient `a%2F..%2Fb`).
- **`depot-serveur.test.ts`** (9 tests, minuteurs simulés) :
  - la lecture du document par le noyau, et un document illisible ;
  - le regroupement de trois changements en un seul envoi ;
  - un seul envoi à la fois, le suivant partant avec la nouvelle version ;
  - le conflit puis l'écrasement (la suite d'états est vérifiée) ;
  - une panne suivie d'un nouvel essai à 5 s exactement ;
  - un 413 sans nouvel essai ;
  - l'expiration de session puis la reprise ;
  - `vider`.
- **`Plateforme.test.tsx`** (13 tests, le vrai noyau et une doublure du serveur) :
  - la connexion, avec le message d'erreur du serveur ;
  - l'inscription, puis la déconnexion ;
  - l'arrivée directe quand la session existe déjà ;
  - la création, qui ouvre l'éditeur, et un changement **enregistré** sur le serveur ;
  - le retour à la liste, puis le **rechargement de la page**, après lequel le document revient ;
  - la suppression avec confirmation ;
  - l'import de l'application locale, ou son refus si elle est invalide ;
  - le **conflit**, puis « Garder les miennes » ;
  - l'adresse d'une application d'un autre compte, qui donne « introuvable » ;
  - l'administration : changer un rôle, désactiver un compte, et le refus de retirer le dernier administrateur ;
  - un simple utilisateur, qui ne voit pas le lien d'administration et que `#/admin` ramène à sa liste.

Dépôt : les **1 026** tests passent ; `tsc` et `oxlint` ne signalent rien.

### 2.2 La recette dans un vrai Chrome (`pnpm recette:comptes`)

Elle réunit tous les vrais éléments, sans doublure :
- le **vrai** serveur, sur le PostgreSQL de Docker, dans une base d'essai neuve, supprimée ensuite ;
- l'éditeur **construit**, servi par `vite preview` avec son proxy ;
- Chrome (headless) et **deux personnes**, chacune dans un contexte de navigateur séparé (cookies séparés).

Résultat : **8 scénarios sur 8**, aucune erreur dans la console.

| # | Scénario | Ce qui est vérifié | Durée |
|---|---|---|---|
| 1 | Premier compte | page de connexion ; compte créé, **administrateur** ; le cookie est `HttpOnly` et `SameSite=Lax`, et `document.cookie` est vide (le JavaScript de la page ne le voit pas) | 3,0 s |
| 2 | Créer « Boutique Wax Awa », charger le site de démonstration | l'éditeur s'ouvre ; **le serveur** a la version 2 et les 3 pages ; le nom devient « Atelier Awa », celui du document (voir le blocage 1) | 1,2 s |
| 3 | Retour, puis **F5** | toujours connecté ; l'application est dans la liste | 0,2 s |
| 4 | Se déconnecter, se reconnecter, rouvrir | le cookie est effacé ; après reconnexion, les 3 pages reviennent | 1,0 s |
| 5 | **Isolation** : Awa, dans un autre navigateur | liste vide ; pas de lien Administration ; l'adresse de l'application de l'admin donne « Application introuvable. » ; `/admin/utilisateurs` donne « Réservé aux administrateurs. » | 1,2 s |
| 6 | **Deux onglets** sur la même application | l'onglet 1 enregistre (version 3) ; l'onglet 2 est **arrêté** (« Modifiée ailleurs », le serveur reste en version 3) ; « Garder les miennes » donne la version 4 | 2,3 s |
| 7 | **Administration** : l'admin désactive Awa | le compte passe à « Réactiver » ; dans le navigateur d'Awa, la session est tombée (page de connexion) ; sa connexion est refusée : « Ce compte est désactivé. » | 0,6 s |
| 8 | Le dernier administrateur se rétrograde | refusé, avec le message affiché ; le serveur confirme qu'il est toujours administrateur | 0,05 s |

Captures : [captures/](captures/) (`01-connexion`, `02-editeur-enregistre`, `03-mes-applications`, `04-isolation`, `05-conflit`, `06-administration`).

**La recette historique passe toujours** (`pnpm recette`, mode éditeur seul) : 49 scénarios réussis, aucun échec. Elle régénère les captures de `docs/reference/captures` ; je les ai remises dans leur état commité, car cette étape ne les concerne pas.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D24b-3a | Un **proxy `/api`** sur l'origine de l'éditeur | L'éditeur était servi sur `localhost:5173` et le serveur sur `127.0.0.1:4400`. Pour un navigateur, ce sont deux **sites** différents : un cookie `SameSite=Lax` n'y serait pas envoyé par `fetch`, et Chrome bloque les cookies tiers. Le proxy supprime le problème au lieu de l'assouplir (pas de `SameSite=None`). *Raisonnement sur les règles du navigateur : je n'ai pas lancé l'essai sans proxy.* La recette 1 vérifie la solution retenue |
| D24b-3b | Un **adaptateur** du port `DepotDocument`, pas une réécriture de l'éditeur | C'est la raison d'être de l'architecture hexagonale (phase 1) : on a changé le lieu d'enregistrement sans toucher au noyau, et avec une seule prop de plus dans l'éditeur |
| D24b-3c | Enregistrement **automatique**, regroupé (800 ms) | L'éditeur enregistrait déjà à chaque changement (`localStorage`) : l'auteur n'a pas de bouton « Enregistrer » à découvrir. Le regroupement évite d'envoyer plusieurs Mo par frappe |
| D24b-3d | Au conflit, **l'auteur choisit** (recharger ou écraser) | Fusionner deux versions d'un document serait une fonction à part entière. L'important ici est que **rien ne soit écrasé en silence** (recette 6) |
| D24b-3e | **Pas de bibliothèque de routage** : l'adresse `#/…` | Trois écrans. `hashchange` suffit, et rien n'est à configurer côté serveur |
| D24b-3f | Le mode **éditeur seul** reste, sur demande | Les 4 recettes existantes (phases 1 à 23) et les démonstrations hors ligne en dépendent. Il est activé par `VITE_SANS_COMPTE=oui`, déjà mis dans leurs scripts |
| D24b-3g | Le nom suit le document, sauf s'il n'en porte pas | Un document dont la racine est un `Conteneur` (comme l'exemple de l'éditeur) n'a pas de nom : le serveur **garde** alors l'ancien nom au lieu d'écrire « Sans nom ». Testé (serveur, et base sur les deux moteurs) |
| D24b-3h | L'application du `localStorage` est **proposée à l'import** | Ceux qui utilisaient l'éditeur avant les comptes ne perdent rien. Elle n'est importée que si le noyau la valide |

## 4. Les blocages rencontrés

### Blocage 1 : la recette ne retrouvait plus l'application après la reconnexion (**cause vérifiée sur capture : comportement voulu, scénario corrigé**)

**Symptôme.** Scénario 4 : `locator.click: Timeout` sur le bouton « Boutique Wax Awa ». Les scénarios 6 à 8 échouaient ensuite en cascade.

**Diagnostic.** J'ai ajouté à la recette une capture d'écran prise au moment de chaque échec. Elle montre la liste avec une application nommée **« Atelier Awa »**. Le scénario 2 avait chargé le site de démonstration, dont l'`Application` s'appelle « Atelier Awa ». Or le nom suit le document (D24b-2e) : le serveur avait donc bien renommé l'application. **Ce n'est pas un défaut** : c'est la règle voulue, appliquée par le serveur. Le scénario présumait à tort que le nom restait celui donné à la création.

**Correction.** Le scénario 2 vérifie maintenant ce comportement **explicitement** : le serveur donne le nom du document, et la barre de l'éditeur l'affiche. La suite utilise ce nom. Un second essai a ensuite échoué pour une autre raison : le sélecteur `/Atelier Awa/` désignait aussi le bouton « Supprimer « Atelier Awa » ». Il est maintenant ancré (`^Atelier Awa`). Résultat : 8 sur 8.

### Blocage 2 : un test qui pouvait réussir trop tôt (**trouvé à la relecture ; corrigé**)

Le test « un changement est enregistré » attendait le texte « Enregistré ». Or c'est **aussi l'état de départ**, avant tout changement : l'attente pouvait réussir avant l'envoi. Il passait, parce que les vérifications suivantes sur le serveur doublé tombaient juste, mais par chance. Le test attend désormais que la **version du serveur** passe à 2, puis l'état « Enregistré ».

### Blocage 3 : `toHaveTextContent` inconnu (**résolu**)

Cinq tests ont échoué : `Invalid Chai property: toHaveTextContent`. Le dépôt n'utilise pas `@testing-library/jest-dom`, et les autres tests de l'éditeur lisent `textContent`. J'ai fait de même plutôt que d'ajouter une dépendance.

## 5. Comment l'utiliser

```bash
pnpm base          # PostgreSQL (Docker)
pnpm serveur       # le serveur (comptes, applications) : http://127.0.0.1:4400
pnpm dev           # l'éditeur : http://localhost:5173 → page de connexion
# le premier compte créé sur cette base est l'administrateur

# la recette dans Chrome (sur un serveur lancé avec une base d'ESSAI, port 4401) :
PIVOT_SERVEUR=http://127.0.0.1:4401 pnpm --filter @plateforme/editeur recette:comptes
```

## 6. Limites connues

- **Le service IA ne connaît pas encore les comptes.** L'assistant et la conversation fonctionnent sur le document ouvert, mais les fils de conversation restent en mémoire du service : c'est l'étape 4.
- **Pas de mot de passe oublié** ni de changement de mot de passe : il faudrait un envoi de courriel.
- **Conflit :** on recharge ou on écrase ; on ne fusionne pas.

## 7. Étape suivante

**Étape 4 : les conversations enregistrées.**
- La mémoire de LangGraph est rangée dans PostgreSQL, et chaque fil appartient à un utilisateur.
- `/conversation` exige d'être connecté. Le service IA passe par le même proxy et lit la même session.
- L'outil d'annulation de la phase 24 compare les documents par leur contenu, et non plus par leur texte JSON (`jsonb` réordonne les clés : voir D24b-2d).
