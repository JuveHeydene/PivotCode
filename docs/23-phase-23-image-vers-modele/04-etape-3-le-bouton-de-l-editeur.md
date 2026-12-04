# Phase 23, étape 3 : le bouton « Depuis une image… » dans l'éditeur

> **Date :** 04/12/2026 · **Statut : terminée ✅**

L'objectif : que l'auteur puisse, **depuis l'éditeur**, donner une capture d'écran, une maquette ou un croquis, et obtenir une page modifiable à la souris. La route `POST /vision` (étapes 1 et 2) existe déjà. Il reste l'interface, la préparation de l'image dans le navigateur, et surtout la question : **où va la page reproduite** sans écraser le travail de l'auteur ?

---

## 1. Ce qui a été implémenté

```
apps/editeur/
├── src/outils-vision.ts                     ← NOUVEAU (pur) : demanderVision, integrerReproduction, dimensionsVision, cheminDepuisTitre
├── src/adaptateurs/preparer-image-vision.ts ← NOUVEAU (navigateur) : l'image redessinée en PNG, côté le plus long ≤ 1 024 px
├── src/composants/PanneauVision.tsx         ← NOUVEAU : le bouton, la précision facultative, l'attente, le résultat
├── src/Editeur.tsx                          ← le panneau sous l'Assistant ; la page reproduite est affichée
├── src/editeur.css                          ← .assistant.vision
├── src/outils-vision.test.ts                ← NOUVEAU : 11 tests (règles pures)
├── src/Vision.test.tsx                      ← NOUVEAU : 4 tests (l'éditeur entier, le vrai noyau, une doublure du service)
└── recette/vision.mjs                       ← NOUVEAU : pnpm recette:vision (vrai navigateur, vrai service, vrai modèle)
```

### 1.1 Le parcours

1. Dans la section **Assistant (IA locale)**, sous la demande en texte : une **précision** facultative (« c'est une page de connexion ») et le bouton **Depuis une image…**, qui ouvre le choix de fichier (PNG, JPEG, WebP, GIF, AVIF).
2. L'image est **préparée dans le navigateur** (`preparerImageVision`). Elle est redessinée dans un `<canvas>` sur fond blanc, son côté le plus long ramené à **1 024 px** (la limite du service, `COTE_MAX` de `image.ts`), puis encodée en **PNG**. Le PNG garde le texte net, et c'est le texte que le modèle doit lire. Une image de moins de 16 px est refusée avant tout envoi.
3. Pendant l'attente : un chronomètre (« Reproduction de « offres.png »… 42 s »), le bouton **Arrêter**, et un rappel : on peut continuer à travailler.
4. La réponse est **revérifiée** par le noyau de l'éditeur (`depuisImbrique`, comme pour l'Assistant : on ne croit pas le réseau, D9). La page reproduite est ensuite **intégrée** au document (§1.2) en **une** commande `remplacer-document`, donc un seul Ctrl+Z la retire. La page est affichée et sélectionnée.
5. Le message dit ce qui a été fait (« Page « Formules » ajoutée. »), le résumé du modèle, les tours, la durée, les réparations, et les images à remplacer (une photo devient l'image par défaut, étape 1).

### 1.2 Où va la page reproduite (`integrerReproduction`)

| Document courant | Ce qui se passe | Pourquoi |
|---|---|---|
| Une Application de plusieurs pages, ou d'une page non vide | La page est **ajoutée** après la dernière page. Son chemin vient de son titre (« Nos formules » → `/nos-formules`), et il est rendu unique (`/nos-formules-2`…) | Rien n'est écrasé. Une capture reproduite est une page **de plus** dans l'application de l'auteur |
| « Nouveau document » : une seule page, **vide** | La page vide est **remplacée** ; elle garde son identifiant et son chemin `/` | Ajouter une page à côté d'une page vide n'aurait aucun sens. Un lien qui visait cette page reste juste |
| Une racine qui n'est pas une Application (l'exemple de l'étape 2 de la phase 1) | Le document reproduit **remplace** le tout | Il n'y a pas de place pour une page. Ctrl+Z rend l'ancien document |

Dans tous les cas, le **thème** et le **nom** de l'application courante sont gardés. La page prend donc les couleurs de l'application de l'auteur (le bordeaux du site, sur la capture du §2.2), et non celles que le modèle a devinées. Les identifiants éventuels écrits par le modèle sont **retirés** avant l'intégration : ils pourraient heurter ceux du document (testé avec les identifiants **mêmes** du document courant).

### 1.3 Le document le plus récent

La réponse arrive une à deux minutes après l'envoi. L'auteur a pu changer le document entre-temps. La page est donc intégrée au document lu **dans le service de l'éditeur au moment de la réponse** (`lireDocument={() => service.lireDocument()}`), et non à celui de l'envoi. Ajouter une page ne détruit rien : il n'y a pas besoin du « conflit » du panneau Assistant (qui, lui, remplace tout le document). Un test le vérifie : le nom de l'application est changé pendant l'attente, et il est toujours là après l'ajout.

## 2. Vérifications faites

### 2.1 Tests

- `outils-vision.test.ts` (11) : les dimensions (2048 × 1024 → 1024 × 512, jamais agrandies) ; les chemins (« Réservez — dès maintenant ! » → `/reservez-des-maintenant`) ; les trois cas d'intégration du §1.2 ; deux fois la même image (`/nos-formules` puis `/nos-formules-2`) ; les pages existantes **identiques** après l'ajout ; le thème gardé ; des identifiants du modèle en collision ; une reproduction sans page ; l'appel (adresse `/vision`, corps `{image, consigne}`, pas de `consigne` vide) ; les échecs (service, document refusé par l'éditeur, service injoignable).
- `Vision.test.tsx` (4), dans l'**éditeur entier** avec le vrai noyau : la page est ajoutée, affichée dans le canevas, et Ctrl+Z la retire ; le travail fait pendant l'attente est gardé ; « Arrêter » ; une image refusée par la préparation n'appelle pas le service.
- Éditeur : **197 tests** passent. `tsc -b` ne signale rien.

### 2.2 L'essai réel (`pnpm recette:vision`)

Vrai navigateur (Chrome, Playwright), vraie préparation de l'image (`<canvas>`), vrai service, vrai modèle. Image : `offres.png` du jeu de mise au point. Document de départ : « Charger le site » (3 pages).

```
   pages au départ : Accueil (/), Services (/services), Contact (/contact)
✅ le chronomètre s'affiche pendant l'attente
   réponse en 75 s : ✅ Page « Formules » ajoutée. Interface de sélection de formules avec un titre « Nos formules »
   et trois cartes côte à côte […] 1 tour, 75 s, 2 réparations automatiques. Ctrl+Z pour tout défaire.
✅ la reproduction a réussi
   pages après : Accueil (/), Services (/services), Contact (/contact), Formules (/formules)
✅ une page de plus
✅ les pages existantes sont toutes là, inchangées (titre, chemin)
✅ la page affichée est la reproduction (« Nos formules » dans le canevas)
✅ le message de résultat est sous les yeux (dans la partie visible de la section)
✅ un seul Ctrl+Z retire la page reproduite
✅ aucune erreur dans la console
```

![l'éditeur après « Depuis une image… »](../reference/captures/phase23-etape3-depuis-une-image.png)

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D23-3a | La page reproduite est **ajoutée** à l'application, pas substituée au document | L'auteur garde son travail. Le remplacement n'a lieu que quand il n'y a rien à perdre (une page vide) ou pas de place pour une page |
| D23-3b | L'image est redessinée en **PNG** au plus 1 024 px **dans le navigateur** | Le service refuse plus de 1 024 px (étape 1) : réduire avant l'envoi évite un aller-retour et un refus. Le PNG garde le texte net |
| D23-3c | Le thème et le nom de l'application courante sont **gardés** | Une page ajoutée doit ressembler au reste de l'application. Les couleurs devinées par le modèle n'en sont qu'une approximation |
| D23-3d | Intégrer au document lu **au moment de la réponse**, dans le service | Une à deux minutes d'attente : l'auteur continue à travailler, et son travail n'est pas écrasé |
| D23-3e | Le panneau est **dans la section Assistant**, sous la demande en texte | Même service, même attente, même façon d'annuler : l'auteur trouve les deux outils au même endroit |

## 4. Les blocages rencontrés

### Blocage 1 : trois anciens tests cassés par le nouveau champ (**résolu**)

**Symptôme.** Trois tests de la phase 13 échouent : `Found multiple elements with the text of: /^Image/`.

**Diagnostic.** Ils cherchent le champ de téléversement d'image par `getByLabelText(/^Image/)`. Mon champ de fichier s'appelait « Image à reproduire » : il commence aussi par « Image ».

**Correction.** Le champ s'appelle « Capture à reproduire ». C'est d'ailleurs plus juste : on donne une capture, pas une image à ranger dans le document.

### Blocage 2 : un test « travail gardé pendant l'attente » qui échouait pour une mauvaise raison (**résolu**)

**Symptôme.** Le test qui change le nom de l'application pendant l'attente trouve l'ancien nom (« Atelier Awa ») après l'ajout.

**Diagnostic.** J'ai d'abord pensé que la page était intégrée à un document **périmé** : le panneau gardait le document du dernier rendu React dans une référence. J'ai donc fait lire le document directement dans le service. Le test échouait toujours, et le compilateur a donné la vraie cause : `'noeudId' does not exist in type … modifier-propriete`. Ma commande de test était mal écrite (`noeudId` / `propriete` au lieu de `id` / `nom`), et le service la refusait **sans exception** (il renvoie `succes: false`). Le changement n'avait donc jamais eu lieu.

**Correction.** La commande est corrigée, et le test vérifie maintenant qu'elle **réussit** (`expect(…succes).toBe(true)`) avant de vérifier qu'elle est gardée. La lecture dans le service est **gardée** comme choix (D23-3d), mais elle ne « corrigeait » rien : elle ne dépend simplement pas du moment du rendu.

### Blocage 3 : le message de résultat caché (**résolu, vu sur la capture de l'essai réel**)

**Symptôme.** Sur la première capture de l'essai réel, le message « ✅ Page « Formules » ajoutée… » est coupé en bas de la section Assistant.

**Diagnostic.** La section a une hauteur maximale de 45 % et défile (`.section-assistant`, `max-height: 45%; overflow: auto`). Le message existait, mais en dessous de la partie visible. Le test Playwright `isVisible()` ne l'aurait pas vu : il dit si un élément est affiché, pas s'il est **dans** la zone visible de son parent.

**Correction.** À la fin (réussite ou échec), le panneau fait défiler la section jusqu'au message (`scrollIntoView({ block: 'nearest' })`). L'essai réel vérifie la position du message par rapport à la section (`getBoundingClientRect`), pas `isVisible()`.

### Blocage 4 : « le chronomètre s'affiche » échouait dans l'essai réel (**résolu**)

**Symptôme.** Le seul point rouge du premier essai réel, alors que la reproduction a réussi.

**Diagnostic.** L'essai vérifiait le chronomètre **aussitôt** le fichier choisi. Mais l'image est d'abord redessinée dans un `<canvas>` (quelques millisecondes, asynchrone), et l'attente ne commence qu'ensuite.

**Correction.** L'essai **attend** le chronomètre (5 s au plus) au lieu de le chercher une seule fois.

## 5. Comment l'utiliser

```bash
pnpm --filter @plateforme/service-ia start         # le service (Ollama doit tourner)
pnpm --filter @plateforme/editeur dev               # l'éditeur : Assistant → « Depuis une image… »
pnpm --filter @plateforme/editeur recette:vision   # l'essai réel ; IMAGE=… ATTENDU=… pour une autre image
```

## 6. Étape suivante

**Étape 4 : le jeu de test.** Douze images neuves, jamais vues pendant le réglage, pour mesurer à l'étape 5 ce que vaut vraiment le pipeline.
