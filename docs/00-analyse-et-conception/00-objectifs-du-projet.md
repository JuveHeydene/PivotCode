# 00 — Objectifs du projet

> Synthèse de l'analyse. Les détails sont dans les documents de ce dossier :
> - [01-etude-de-l-existant/](01-etude-de-l-existant/) : **ce qui existe**, avec ses limites ;
> - [02-proposition-de-conception-et-phases.md](02-proposition-de-conception-et-phases.md) : **la destination**, c'est-à-dire la plateforme complète et ses lots P0 à P10 ;
> - [03-guide-de-demarrage.md](03-guide-de-demarrage.md) : **la méthode**, c'est-à-dire la feuille de route par tranches.

---

## 1. La vision en une phrase

> Une plateforme où l'on **conçoit une application complète** (interface, logique, données, connexions) **visuellement ou en langage naturel**, dont la **seule source de vérité** est un **modèle pivot indépendant des technologies**. À partir de ce modèle, on **génère du code propre** dans le framework frontend et le framework backend de son choix.

---

## 2. Le problème : les limites de l'existant

L'étude de dizaines de plateformes (Bubble, WeWeb, Retool, Appsmith, FlutterFlow, Lovable, Bolt.new, JHipster, Mitosis…) fait ressortir des **limites communes** (détails dans [03-etude-existant-et-positionnement.md §8](01-etude-de-l-existant/03-etude-existant-et-positionnement.md)) :

| N° | Limite |
|---|---|
| L1 | Il faut choisir entre **édition visuelle** et **propriété du code** |
| L2 | **Pas d'export multi-frameworks** pour une application construite visuellement |
| L3 | **Backend non exportable**, ou limité à des piles imposées |
| L4 | **IA orientée « application entière »** : l'assistance ciblée sur **un composant** est rare |
| L5 | L'IA produit du **code brut**, qui échappe au contrôle visuel |
| L6 | **Coûts** difficiles à prévoir |
| L7 | **Dépendance au fournisseur** (hébergement, moteur d'exécution) |
| L8 | **Licences restrictives** pour la plupart des solutions open source |

---

## 3. Les objectifs

### 3.1 Objectifs généraux (ce que la plateforme doit permettre)

| N° | Objectif | Limites adressées |
|---|---|---|
| **OG1** | Concevoir une interface **visuellement**, sur un **modèle pivot indépendant des frameworks** | L1, L7 |
| **OG2** | **Exporter le frontend** vers **plusieurs** frameworks (au moins React et Vue) à partir du **même** modèle | L1, L2 |
| **OG3** | **Générer un backend** (Spring Boot en premier) à partir du modèle de données | L3 |
| **OG4** | Un **agent IA contextuel** qui connecte **un composant** à l'API la plus adaptée, à partir d'une instruction en langage naturel | L4 |
| **OG5** | Une IA qui produit **le modèle** (et non du code brut), pour que le résultat reste éditable et exportable | L1, L5 |
| **OG6** | Une **architecture extensible par plugins** (composants, générateurs, connecteurs), sous licence permissive | L2, L8 |

### 3.2 Objectifs de qualité (comment elle doit être construite)

| N° | Objectif | Moyen prévu |
|---|---|---|
| **OQ1** | Le modèle pivot ne dépend d'**aucune** technologie | Architecture hexagonale ; noyau sans dépendance ; frontière vérifiée par le compilateur |
| **OQ2** | Le modèle est **toujours valide** | Validation complète de toute entrée externe ; modifications uniquement par commandes |
| **OQ3** | Chaque modification est **traçable, annulable et rejouable** | Commandes sous forme de données ; documents immuables |
| **OQ4** | On peut **ajouter** un composant, un générateur ou une cible **sans modifier le noyau** | Catalogue de données (Type Object), ports, plugins |
| **OQ5** | Les algorithmes sont **efficaces** et leur complexité est connue | Structures adaptées (tables de hachage, stockage à plat, parcours linéaires) |
| **OQ6** | Le travail est **vérifiable** | Tests automatisés à chaque couche ; recette de bout en bout reproductible |

### 3.3 Objectifs du mémoire (périmètre retenu)

D'après [02-proposition…, §6.2](02-proposition-de-conception-et-phases.md) et [03-guide-de-demarrage.md §5](03-guide-de-demarrage.md) :

| Priorité | Contenu |
|---|---|
| **Socle obligatoire** | Modèle pivot + éditeur visuel (OG1), noyau robuste (OQ1 à OQ3), une logique applicative minimale |
| **Contribution principale 1** | Export frontend vers **deux** cibles, React et Vue (OG2) |
| **Contribution principale 2 (IA)** | Agent de connexion composant ↔ API (OG4) |
| **Contribution complémentaire** | Backend CRUD généré (OG3, réduit) |
| **Perspectives** | OG5, plugins complets, import de code existant, collaboration |

---

## 4. Le plan de réalisation (les phases)

Une **phase** correspond à une **tranche verticale** : elle traverse toutes les couches, sur un petit périmètre, et se termine par **quelque chose qui marche et qu'on peut montrer**.

> Mise à jour du 29/10/2026 : les générateurs ont été avancés en phase 2 et le glisser-déposer repoussé en phase 3 (décision [D34](../02-phase-2-generateurs-react-vue/04-decisions.md)).
>
> Mise à jour du 29/10/2026 (bis) : une phase 4 courte, **non prévue**, a été insérée : le format d'échange imbriqué (décision [D71](../04-phase-4-format-d-echange-imbrique/03-decisions.md)). Les phases suivantes sont décalées d'un numéro.
>
> Mise à jour du 29/10/2026 (ter) : une phase 5, demandée par l'auteur, a été insérée : 23 composants et la zone libre ([D79 à D95](../05-phase-5-composants-et-zone-libre/05-decisions.md)). Les phases suivantes sont de nouveau décalées. Modale, Notification et Onglets sont reportés à la phase « logique » (D79).
>
> Mise à jour du 29/10/2026 (quater) : une phase 6 courte corrige le placement fin dans la zone libre ([D96 à D99](../06-phase-6-placement-fin/01-conception-et-decisions.md)). Les phases suivantes sont décalées d'un numéro.
>
> Mise à jour du 30/10/2026 : à la demande de l'auteur, la phase 7 traite le **redimensionnement** et la phase 8 **plusieurs pages et la navigation** (avancée avant les plugins, comme recommandé le 29/10). Les plugins passent en phase 9.
>
> Mise à jour du 30/10/2026 (bis) : la phase 9 traite le **thème** (prévu avec les pages dans la proposition du 29/10). Plugins : phase 10 ; logique : phase 11.
>
> Mise à jour du 30/10/2026 (ter) : retours de l'auteur sur l'éditeur : phases 10 (propriétés communes), 11 (un fichier par page), 12 (ergonomie), 13 (images). Plugins : phase 14 ; logique : phase 15.
>
> Mise à jour du 30/10/2026 (quater) : une phase 14 courte ajoute les poignées gauche et haut ([D146, D147](../14-phase-14-poignees-sur-tous-les-cotes/00-objectifs-et-bilan.md)). Plugins : phase 15 ; logique : phase 16.
>
> Mise à jour du 30/10/2026 (quinquies) : à la demande de l'auteur, la phase 15 traite la **mise en forme du texte** ([D148 à D153](../15-phase-15-mise-en-forme-du-texte/00-objectifs-et-bilan.md)). Plugins : phase 16 ; logique : phase 17.
>
> Mise à jour du 30/10/2026 (sexies) : à la demande de l'auteur, la phase 16 ajoute les **formes** ([D154 à D158](../16-phase-16-formes/00-objectifs-et-bilan.md)). Plugins : phase 17 ; logique : phase 18.
>
> Mise à jour du 30/10/2026 (septies) : à la demande de l'auteur, la phase 17 ajoute la **rotation** de tout élément ([D159 à D161](../17-phase-17-rotation/00-objectifs-et-bilan.md)). Plugins : phase 18 ; logique : phase 19.
>
> Mise à jour du 30/10/2026 (octies) : **la logique passe avant les plugins** (décision de l'auteur, [D162](../18-phase-18-logique-variables-actions/00-objectifs-et-bilan.md)) : c'est la partie manquante du socle, et l'agent IA (OG4) en a besoin. Phases 18 à 20 : logique ; 21 : API ; puis l'agent IA, dont les modèles seront choisis avec l'auteur ; les plugins ensuite.

> Mise à jour du 31/10/2026 : l'auteur réalisera lui-même la partie IA, à partir de deux guides pratiques : la phase 22 traite l'**agent IA** (OG4), et la phase 23, demandée par l'auteur, **une image d'interface transformée en modèle pivot** (OG5, qui passe des perspectives au périmètre). Plugins : phase 24.

| Phase | Résultat démontrable | Objectifs servis | Lots du doc de proposition | Dossier |
|---|---|---|---|---|
| **1** | **Poser un composant dans l'éditeur et le voir dans le modèle pivot, et inversement** | OG1, OQ1–OQ3, OQ5, OQ6 | P1 (partie), P2 (début) | [01-phase-1-modele-pivot-et-editeur/](../01-phase-1-modele-pivot-et-editeur/) ✅ |
| **2** | **Mise en page et style ; exporter le même modèle en projet React et en projet Vue** (parité mesurée) | **OG1, OG2**, OQ1, OQ4, OQ6 | P2, P4 (début) | [02-phase-2-generateurs-react-vue/](../02-phase-2-generateurs-react-vue/) ✅ |
| **3** | **Déplacer des nœuds, glisser-déposer, métamodèle en JSON Schema** | OG1, OQ2, OQ3 ; prépare OG4, OG5 | P1, P2 | [03-phase-3-deplacement-et-json-schema/](../03-phase-3-deplacement-et-json-schema/) ✅ |
| **4** | **Échanger une interface dans un format imbriqué que JSON Schema vérifie presque entièrement** | OQ2, OQ3 ; prépare OG4, OG5 | P1 | [04-phase-4-format-d-echange-imbrique/](../04-phase-4-format-d-echange-imbrique/) ✅ |
| **5** | **23 composants par rubriques ; zone libre (l'élément reste où on le lâche)** | OG1, OG2, OQ2–OQ4 | P1, P2 | [05-phase-5-composants-et-zone-libre/](../05-phase-5-composants-et-zone-libre/) ✅ |
| **6** | **Placement fin dans la zone libre** (au pixel, grille en option) | OG1, OQ3 | P2 | [06-phase-6-placement-fin/](../06-phase-6-placement-fin/) ✅ |
| **7** | **Redimensionner un élément en le tirant** | OG1, OQ3 | P2 | [07-phase-7-redimensionnement/](../07-phase-7-redimensionnement/) ✅ |
| **8** | **Plusieurs pages et navigation** | OG1, OG2 | P1, P2, P4 | [08-phase-8-pages-et-navigation/](../08-phase-8-pages-et-navigation/) ✅ |
| **9** | **Thème de l'application** (couleurs) | OG1, OG2 | P1, P2 | [09-phase-9-theme/](../09-phase-9-theme/) ✅ |
| **10** | **Propriétés communes** (taille et fond de tout élément) ; métamodèle v2 | OG1 | P1, P2 | [10-phase-10-proprietes-communes/](../10-phase-10-proprietes-communes/) ✅ |
| **11** | **Architecture du code généré** : un fichier par page | OG2 | P4 | [11-phase-11-un-fichier-par-page/](../11-phase-11-un-fichier-par-page/) ✅ |
| **12** | **Ergonomie de l'éditeur** : panneaux redimensionnables, éditeurs de listes et de tableaux | OG1 | P2 | [12-phase-12-ergonomie/](../12-phase-12-ergonomie/) ✅ |
| **13** | **Images** : téléversement, recadrage, export | OG1, OG2 | P2, P4 | [13-phase-13-images/](../13-phase-13-images/) ✅ |
| **14** | **Poignées sur tous les côtés** (redimensionner par la gauche et le haut) | OG1 | P2 | [14-phase-14-poignees-sur-tous-les-cotes/](../14-phase-14-poignees-sur-tous-les-cotes/) ✅ |
| **15** | **Mise en forme du texte** : polices, gras, italique, souligné, barré, casse ; passages mis en forme | OG1 | P2 | [15-phase-15-mise-en-forme-du-texte/](../15-phase-15-mise-en-forme-du-texte/) ✅ |
| **16** | **Formes** : 26 formes, dégradés (dont conique), contour, ombre, rotation | OG1 | P2 | [16-phase-16-formes/](../16-phase-16-formes/) ✅ |
| **17** | **Rotation** de tout élément (poignée, Maj par 15°, redimensionner tourné) | OG1 | P2 | [17-phase-17-rotation/](../17-phase-17-rotation/) ✅ |
| **18** | **Logique (1)** : variables, expressions, liaisons, actions au clic, notifications ; métamodèle v3 | OG1, OG2 | P3, P4 | [18-phase-18-logique-variables-actions/](../18-phase-18-logique-variables-actions/) ✅ |
| **19** | **Logique (2)** : formulaires reliés aux variables, affichage conditionnel, Modale, Onglets | OG1, OG2 | P3 | [19-phase-19-logique-formulaires-modale-onglets/](../19-phase-19-logique-formulaires-modale-onglets/) ✅ |
| **20** | **Logique (3)** : listes répétées à partir de données | OG1, OG2 | P3 | [20-phase-20-listes-repetees/](../20-phase-20-listes-repetees/) ✅ |
| **21** | **Connexion aux API** : requêtes, au chargement ou au clic, résultat dans une variable | OG1, OG2 ; prépare **OG4** | P6 | [21-phase-21-api/](../21-phase-21-api/) ✅ |
| 22 | **Agent IA** (OG4) : relier un composant à une API à partir d'une instruction ; service `apps/service-ia`, modèles Claude, validation par le noyau | **OG4** | P7 | guide prêt : [22-phase-22-agent-ia/README.md](../22-phase-22-agent-ia/README.md) |
| 23 | **D'une image au modèle pivot** (OG5) : une capture devient un document valide ; mesures ; affinage facultatif d'un modèle ouvert | **OG5** | P7 | guide prêt : [23-phase-23-image-vers-modele/README.md](../23-phase-23-image-vers-modele/README.md) |
| 24 | Ajouter un composant **par un plugin**, sans modifier le noyau | OG6, OQ4 | P1, P2 | à venir |
| 25+ | Backend généré | OG3 | P5 | à venir |
