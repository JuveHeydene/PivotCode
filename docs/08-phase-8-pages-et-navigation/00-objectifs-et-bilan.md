# Phase 8 — Plusieurs pages et la navigation : objectifs et bilan

| | |
|---|---|
| **Période** | Nuit du 29 au 30 octobre 2026 (close le 30/10/2026) |
| **Origine** | Décision de l'auteur, après ma recommandation : « vas-y pour les multipages, désormais la navigation ». |
| **Correspond à** | Lots **P1** (métamodèle : imbrication, références, unicité), **P2** (éditeur : barre des pages) et **P4** (générateurs : navigation) de la [proposition de conception](../00-analyse-et-conception/02-proposition-de-conception-et-phases.md) |
| **Objectifs du projet servis** | **OG1** (construire une vraie application), **OG2** (même navigation en React et en Vue), OQ2, OQ3 |
| **Plan suivi** | [01-guide-de-la-phase.md](01-guide-de-la-phase.md) |
| **Première décision de la phase** | D104 |

---

## 1. Objectifs

### Objectif principal
> **Construire une application de plusieurs pages, reliées par des boutons et des liens, et l'exporter en React et en Vue avec une navigation qui fonctionne.**

| N° | Objectif | Critère de réussite |
|---|---|---|
| O1 | Le métamodèle sait ce qu'est une **page** et une **application** | Sans changer la forme du document ; les anciens documents restent valides |
| O2 | **Règles d'imbrication** : une application ne contient que des pages ; une page n'est que dans une application | Validation, commandes et glisser-déposer les respectent |
| O3 | Une propriété peut **désigner un autre nœud** (un bouton → une page) | La référence est vérifiée ; supprimer la page vide la référence |
| O4 | Deux pages ne peuvent pas avoir le **même chemin** ; un chemin a une forme imposée | Refus clair, avec un message |
| O5 | Dans l'éditeur : **onglets** des pages, « + Page », page affichée, propriétés | Tests d'interface ; recette Chrome |
| O6 | En **aperçu**, les boutons et les liens mènent aux pages | Recette Chrome |
| O7 | **Code exporté** : navigation qui fonctionne, sans bibliothèque, bouton « précédent » compris | Recette d'export : clics réels dans les applications générées |
| O8 | **Parité** sur chaque page atteinte | Canevas = React = Vue après chaque clic |
| O9 | JSON Schema à jour, et cohérent avec le noyau | 1 000 corruptions du site, 0 contradiction |
| O10 | Aucune régression | Toutes les recettes |

---

## 2. Bilan

| N° | Atteint ? | Preuve |
|---|---|---|
| O1 | ✅ | Composants **Application** et **Page** (D104) ; `versionMetamodele` reste 1 ; les tests des phases 1 à 7 passent |
| O2 | ✅ | `enfantsPermis`, `parentsPermis` (D105), règles **R3 bis** et **R6 bis** ; 6 tests du noyau, 2 des règles de dépôt |
| O3 | ✅ | Type de propriété **référence** (D106), règle **R9** ; suppression = **vidage** des références (D107) ; tests |
| O4 | ✅ | `unique` (R10) et `motif` (D108) ; tests ; recette P8-4 |
| O5 | ✅ | Barre des pages (D112) ; 13 tests d'interface ; recette P8-1, P8-3 |
| O6 | ✅ | Recette **P8-2** : bouton → Services, bouton → Contact, lien → Accueil |
| O7 | ✅ | Navigation par l'adresse `#/chemin` (D110) ; recette d'export : clics réels, puis **« précédent »** |
| O8 | ✅ | **Accueil 9, Services 13, Contact 11 éléments × 40 critères**, en React et en Vue, 0 écart |
| O9 | ✅ | Site corrompu 1 000 fois : à plat 684 / 111 / 205 / **0 contradiction** ; schéma imbriqué **exact** pour l'imbrication (D115) |
| O10 | ✅ | Recette Chrome **34/34** ; recette d’export **41/41** |

**Chiffres** : **452 tests** (400 avant) ; recette Chrome 34/34 ; recette d’export 41/41 ; 13 décisions (D104 à D116) ; 8 problèmes (P8-01 à P8-08).

**Hors objectifs, mais fait** : un **champ texte à brouillon** dans le panneau (D114). Sans lui, on ne pouvait pas taper un nouveau chemin, parce que la saisie passe forcément par des valeurs refusées (« / » est déjà pris par l'accueil).

**Reporté** : le titre de la page dans l'onglet du navigateur (`document.title`) ; une page « introuvable » pour un chemin inconnu (on revient à l'accueil) ; des pages avec paramètres (`/produit/:id`), qui viendront avec les données.

### Ce qu'il faut retenir de la phase en 5 phrases
1. **Une page est un nœud.** L'application est la racine, les pages sont ses enfants : arbre, commandes, historique, format imbriqué et validation ont fonctionné **sans changer la forme du document**.
2. Le métamodèle sait maintenant dire **qui peut contenir qui** (règles d'imbrication), **qui désigne qui** (références) et **ce qui doit être unique** (chemins).
3. Ces trois règles sont de trois **natures** : l'imbrication et la référence relient **deux nœuds**, l'unicité compare **tous** les nœuds. JSON Schema n'exprime aucune des trois à plat ; en imbriqué, il exprime **l'imbrication**, mais toujours pas la référence ni l'unicité ([03](03-theorie-imbrication-references-unicite.md)).
4. Supprimer une page **vide** les références vers elle, comme `ON DELETE SET NULL` en base de données : le document reste valide.
5. La navigation exportée passe par **l'adresse** (`#/contact`) : aucune bibliothèque, le bouton « précédent » fonctionne, et la parité est vérifiée **après de vrais clics**.

---

## 3. Les documents de la phase, dans l'ordre de lecture

| N° | Document | Contenu | Temps |
|---|---|---|---|
| 01 | [01-guide-de-la-phase.md](01-guide-de-la-phase.md) | Le plan, en 8 étapes | 5 min |
| 02 | [02-conception-architecture.md](02-conception-architecture.md) | Le modèle des pages, ce qui change dans chaque paquet, la navigation générée, l'éditeur | 20 min |
| 03 | [03-theorie-imbrication-references-unicite.md](03-theorie-imbrication-references-unicite.md) | **La théorie** : trois natures de contraintes, ce que JSON Schema exprime (à plat, imbriqué), l'analogie avec les bases de données | 20 min |
| 04 | [04-decisions.md](04-decisions.md) | D104 à D116, argumentées | 25 min |
| 05 | [05-journal-de-bord.md](05-journal-de-bord.md) | Chronologie et **8 problèmes** | 15 min |
| 06 | [06-tests-et-recette.md](06-tests-et-recette.md) | 452 tests, répartitions, recette Chrome, parité avec navigation | 10 min |
| 07 | [07-visite-guidee-du-code.md](07-visite-guidee-du-code.md) | Fichiers ajoutés et modifiés ; un clic de navigation suivi dans le code | 15 min |

**Images** : [captures/](captures/) : le site dans l'éditeur, le chemin en double refusé, et le site exporté en React et en Vue.

---

## 4. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 8 | Révisé en | Lien |
|---|---|---|
| Le contexte de rendu : le chemin des pages | Phase 9 (**D119**) : il transmet aussi le **thème** (la palette de l'application) | [phase 9 › 01](../09-phase-9-theme/01-conception-et-decisions.md) |
| **D110** : toutes les pages dans `App` (une fonction par page) | Phase 11 (**D127 à D129**) : **un fichier par page** (`src/pages/…`), `App` = table des routes, module `navigation.js` | [phase 11](../11-phase-11-un-fichier-par-page/00-objectifs-et-bilan.md) |
| **D109** : la page place librement ses enfants | Phase 12 (**D135**) : placé à x, un élément « pleine largeur » s'arrête au bord droit (il débordait de x pixels) | [phase 12 › 01 D135](../12-phase-12-ergonomie/01-conception-et-decisions.md) |
| L'Application ne contient que des pages ; un bouton ne fait qu'aller à une page | Phase 18 (**D163, D166**) : l'Application contient aussi des **variables** ; un bouton exécute des **actions** avant d'aller à la page | [phase 18](../18-phase-18-logique-variables-actions/00-objectifs-et-bilan.md) |
