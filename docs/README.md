# Documentation du projet — Plateforme low-code / no-code fondée sur un modèle pivot

> **Tout ce qui concerne le projet est ici**, sauf le mémoire LaTeX et les livres de référence (dans `Latex/Memoire_Juve_recherche/`).

## 1. La carte

```
docs/
├── README.md                              ← CE FICHIER : carte, conventions, avancement
├── 00-analyse-et-conception/              ← POURQUOI et QUOI : besoins, existant, vision, plan
├── 01-phase-1-modele-pivot-et-editeur/    ← COMMENT on a réalisé la phase 1 (historique, figé)
├── 02-phase-2-generateurs-react-vue/      ← COMMENT on a réalisé la phase 2 (historique, figé)
├── 03-phase-3-deplacement-et-json-schema/ ← COMMENT on a réalisé la phase 3 (historique, figé)
├── 04-phase-4-format-d-echange-imbrique/  ← COMMENT on a réalisé la phase 4 (historique, figé)
├── 05-phase-5-composants-et-zone-libre/   ← COMMENT on a réalisé la phase 5 (historique, figé)
├── 06-phase-6-placement-fin/              ← COMMENT on a réalisé la phase 6 (historique, figé)
├── 07-phase-7-redimensionnement/          ← COMMENT on a réalisé la phase 7 (historique, figé)
├── 08-phase-8-pages-et-navigation/        ← COMMENT on a réalisé la phase 8 (historique, figé)
├── 09-phase-9-theme/                      ← COMMENT on a réalisé la phase 9 (historique, figé)
├── 10-phase-10-proprietes-communes/       ← COMMENT on a réalisé la phase 10 (historique, figé)
├── 11-phase-11-un-fichier-par-page/       ← COMMENT on a réalisé la phase 11 (historique, figé)
├── 12-phase-12-ergonomie/                 ← COMMENT on a réalisé la phase 12 (historique, figé)
├── 13-phase-13-images/                    ← COMMENT on a réalisé la phase 13 (historique, figé)
├── 14-phase-14-poignees-sur-tous-les-cotes/ ← COMMENT on a réalisé la phase 14 (historique, figé)
├── 15-phase-15-mise-en-forme-du-texte/    ← COMMENT on a réalisé la phase 15 (historique, figé)
├── 16-phase-16-formes/                    ← COMMENT on a réalisé la phase 16 (historique, figé)
├── 17-phase-17-rotation/                  ← COMMENT on a réalisé la phase 17 (historique, figé)
├── 18-phase-18-logique-variables-actions/ ← COMMENT on a réalisé la phase 18 (historique, figé)
├── 19-phase-19-logique-formulaires-modale-onglets/ ← COMMENT on a réalisé la phase 19 (historique, figé)
├── 20-phase-20-listes-repetees/           ← COMMENT on a réalisé la phase 20 (historique, figé)
├── 21-phase-21-api/                       ← COMMENT on a réalisé la phase 21 (historique, figé)
├── 0N-phase-N-…/                          ← les phases suivantes, même ossature
└── reference/                             ← L'ÉTAT ACTUEL du système (toujours à jour)
```

| Dossier | Nature | Question à laquelle il répond | Évolue ? |
|---|---|---|---|
| [00-analyse-et-conception/](00-analyse-et-conception/) | Analyse | Quels besoins ? Que fait l'existant ? Que veut-on construire, dans quel ordre ? | Rarement (à chaque changement de cap) |
| [01-phase-1-…/](01-phase-1-modele-pivot-et-editeur/), [02-phase-2-…/](02-phase-2-generateurs-react-vue/), [03-phase-3-…/](03-phase-3-deplacement-et-json-schema/), [04-phase-4-…/](04-phase-4-format-d-echange-imbrique/), [05-phase-5-…/](05-phase-5-composants-et-zone-libre/), [06-phase-6-…/](06-phase-6-placement-fin/), [07-phase-7-…/](07-phase-7-redimensionnement/), [08-phase-8-…/](08-phase-8-pages-et-navigation/), [09-phase-9-…/](09-phase-9-theme/), [10-phase-10-…/](10-phase-10-proprietes-communes/), [11-phase-11-…/](11-phase-11-un-fichier-par-page/), [12-phase-12-…/](12-phase-12-ergonomie/), [13-phase-13-…/](13-phase-13-images/), [14-phase-14-…/](14-phase-14-poignees-sur-tous-les-cotes/), [15-phase-15-…/](15-phase-15-mise-en-forme-du-texte/), [16-phase-16-…/](16-phase-16-formes/), [17-phase-17-…/](17-phase-17-rotation/), [18-phase-18-…/](18-phase-18-logique-variables-actions/), [19-phase-19-…/](19-phase-19-logique-formulaires-modale-onglets/), [20-phase-20-…/](20-phase-20-listes-repetees/), [21-phase-21-…/](21-phase-21-api/) | **Historique** | Qu'a-t-on fait dans chaque phase, comment, avec quels problèmes, quelle architecture **à ce moment-là** ? | **Non**, une fois la phase close (on n'ajoute que des liens « Évolutions ultérieures ») |
| [reference/](reference/) | **Vivant** | Comment le système fonctionne-t-il **aujourd'hui** ? | **Oui**, à la fin de chaque phase |

## 2. État d'avancement

| Phase | Contenu | État | Bilan |
|---|---|---|---|
| 0 | Analyse des besoins, étude de l'existant, proposition de conception | ✅ Faite | [00-analyse-et-conception/00-objectifs-du-projet.md](00-analyse-et-conception/00-objectifs-du-projet.md) |
| **1** | **Modèle pivot + éditeur visuel, synchronisés dans les deux sens** | ✅ **Close le 20/10/2026** | [01-phase-1…/00-objectifs-et-bilan.md](01-phase-1-modele-pivot-et-editeur/00-objectifs-et-bilan.md) |
| **2** | **Mise en page et style ; générateurs React et Vue ; export ; parité mesurée** | ✅ **Close le 29/10/2026** | [02-phase-2…/00-objectifs-et-bilan.md](02-phase-2-generateurs-react-vue/00-objectifs-et-bilan.md) |
| **3** | **Déplacer, glisser-déposer, Monter / Descendre ; métamodèle en JSON Schema ; tests par propriétés** | ✅ **Close le 29/10/2026** | [03-phase…/00-objectifs-et-bilan.md](03-phase-3-deplacement-et-json-schema/00-objectifs-et-bilan.md) |
| **4** | **Format d'échange imbriqué** (à plat ↔ imbriqué), son JSON Schema récursif, import dans l'éditeur | ✅ **Close le 29/10/2026** | [04-phase…/00-objectifs-et-bilan.md](04-phase-4-format-d-echange-imbrique/00-objectifs-et-bilan.md) |
| **5** | **23 composants** par rubriques ; **zone libre** (l'élément reste où on le lâche) ; propriétés attachées ; parité sur tous les composants | ✅ **Close le 29/10/2026** | [05-phase…/00-objectifs-et-bilan.md](05-phase-5-composants-et-zone-libre/00-objectifs-et-bilan.md) |
| **6** | **Placement fin** : au pixel près, grille de 8 px en option (Alt), flèches 1 px | ✅ **Close le 29/10/2026** | [06-phase…/00-objectifs-et-bilan.md](06-phase-6-placement-fin/00-objectifs-et-bilan.md) |
| **7** | **Redimensionner en tirant** (poignées, une commande, un Ctrl+Z) | ✅ **Close le 30/10/2026** | [07-phase…/00-objectifs-et-bilan.md](07-phase-7-redimensionnement/00-objectifs-et-bilan.md) |
| **8** | **Plusieurs pages et navigation** (imbrication, références, unicité ; navigation `#/chemin` en React et Vue) | ✅ **Close le 30/10/2026** | [08-phase…/00-objectifs-et-bilan.md](08-phase-8-pages-et-navigation/00-objectifs-et-bilan.md) |
| **9** | **Thème de l'application** (8 couleurs, recolore canevas et code exporté) | ✅ **Close le 30/10/2026** | [09-phase…/00-objectifs-et-bilan.md](09-phase-9-theme/00-objectifs-et-bilan.md) |
| **10** | **Propriétés communes** : taille et fond de tout élément, couleurs libres ; métamodèle **version 2** et migration | ✅ **Close le 30/10/2026** | [10-phase…/00-objectifs-et-bilan.md](10-phase-10-proprietes-communes/00-objectifs-et-bilan.md) |
| **11** | **Code généré : un fichier par page**, `App` = table des routes, `navigation.js` | ✅ **Close le 30/10/2026** | [11-phase…/00-objectifs-et-bilan.md](11-phase-11-un-fichier-par-page/00-objectifs-et-bilan.md) |
| **12** | **Ergonomie** : panneaux à étirer (palette, propriétés, JSON), éditeur de listes d'options, éditeur de tableaux (lignes et colonnes sans limite) | ✅ **Close le 30/10/2026** | [12-phase…/00-objectifs-et-bilan.md](12-phase-12-ergonomie/00-objectifs-et-bilan.md) |
| **13** | **Images** : téléverser (bouton ou fichier lâché), cadrer (point visible, zoom), exporter en fichiers `src/assets/` | ✅ **Close le 30/10/2026** | [13-phase…/00-objectifs-et-bilan.md](13-phase-13-images/00-objectifs-et-bilan.md) |
| **14** | **Poignées sur tous les côtés** : huit poignées ; le bord gauche ou haut déplace aussi x / y | ✅ **Close le 30/10/2026** | [14-phase…/00-objectifs-et-bilan.md](14-phase-14-poignees-sur-tous-les-cotes/00-objectifs-et-bilan.md) |
| **15** | **Mise en forme du texte** : polices, G I S ab, taille, couleur, interligne, casse ; passages mis en forme (sélection + G, Ctrl+B…) | ✅ **Close le 30/10/2026** | [15-phase…/00-objectifs-et-bilan.md](15-phase-15-mise-en-forme-du-texte/00-objectifs-et-bilan.md) |
| **16** | **Formes** : 26 formes choisies sur aperçu, dégradés linéaire / radial / conique, contour, ombre, rotation, opacité, texte | ✅ **Close le 30/10/2026** | [16-phase…/00-objectifs-et-bilan.md](16-phase-16-formes/00-objectifs-et-bilan.md) |
| **17** | **Rotation** de tout élément : poignée (Maj : 15°), chiffres, redimensionner un élément tourné dans ses axes | ✅ **Close le 30/10/2026** | [17-phase…/00-objectifs-et-bilan.md](17-phase-17-rotation/00-objectifs-et-bilan.md) |
| **18** | **Logique (1)** : variables, langage d'expressions, liaisons `{{ … }}`, actions au clic, notifications ; métamodèle v3 | ✅ **Close le 30/10/2026** | [18-phase…/00-objectifs-et-bilan.md](18-phase-18-logique-variables-actions/00-objectifs-et-bilan.md) |
| **19** | **Logique (2)** : champs reliés aux variables, « visible si », Modale, Onglets ; scénario joué dans la recette d'export | ✅ **Close le 30/10/2026** | [19-phase…/00-objectifs-et-bilan.md](19-phase-19-logique-formulaires-modale-onglets/00-objectifs-et-bilan.md) |
| **20** | **Logique (3)** : conteneurs répétés, tableaux alimentés par des données, objets, `ajouter` / `sans` | ✅ **Close le 31/10/2026** | [20-phase…/00-objectifs-et-bilan.md](20-phase-20-listes-repetees/00-objectifs-et-bilan.md) |
| **21** | **Connexion aux API** : requêtes (adresse liée, corps, extraction, « en cours », erreur), « appeler », « au chargement » d'une page | ✅ **Close le 31/10/2026** | [21-phase…/00-objectifs-et-bilan.md](21-phase-21-api/00-objectifs-et-bilan.md) |
| **22** | **Agent IA local** (OG4) : instruction en langage naturel → document valide, relié à une API ; Ollama, 30 cas évalués (90 %) | ✅ **Close le 04/12/2026** | [22-phase…/00-objectifs-et-bilan.md](22-phase-22-agent-ia/00-objectifs-et-bilan.md) |
| **23** | **Image → modèle pivot** (OG5) : une capture devient une page valide de l'éditeur ; sur 12 images de test, 11 valides au 1er tour (v5) | ✅ **Close le 04/12/2026** | [23-phase…/00-objectifs-et-bilan.md](23-phase-23-image-vers-modele/00-objectifs-et-bilan.md) |
| **24** | **Conversation et cahier des charges** (LangGraph.js) : un fil de discussion qui construit l'interface ; un cahier des charges → une application | 🚧 **En cours** (étapes 0 et 1 faites) | [24-phase…/README.md](24-phase-24-conversation-et-cahier-des-charges/README.md) |
| **24 bis** | **Comptes et base de données** (PostgreSQL) : inscription, connexion, rôles ; les applications et les conversations de chaque utilisateur enregistrées en base | ✅ **Close** (étapes 0 à 4) | [24b-phase…/00-objectifs-et-bilan.md](24b-phase-24-bis-comptes-et-base-de-donnees/00-objectifs-et-bilan.md) |

## 3. Conventions

### 3.1 Numérotation
- Chaque dossier et chaque fichier commence par un **numéro à deux chiffres**. L'ordre alphabétique est donc l'ordre de lecture.
- Les noms sont en minuscules, avec des tirets et **sans accents**, pour éviter les soucis de chemins dans le terminal, dans Git et dans LaTeX.

### 3.2 L'ossature d'une phase (identique pour toutes)

| N° | Fichier | Contenu |
|---|---|---|
| `00` | `objectifs-et-bilan.md` | **Objectifs** listés au début, bilan ✅ / ❌ à la fin, ordre de lecture, section **« Évolutions ultérieures »** |
| `01` | `guide-de-la-phase.md` | Le plan de travail, étape par étape (rédigé **avant** la phase) |
| `02`… | fiches, conception, métamodèle, décisions, structures de données, patrons | La conception **telle qu'elle était dans cette phase** |
| puis | `journal-de-bord.md` | Ce qui a été fait, les **erreurs** rencontrées et **comment elles ont été corrigées** |
| puis | `tests-et-recette.md`, `visite-guidee-du-code.md`… | Les preuves, et le code de la phase |
| dossiers | `captures/`, `diagrammes/` | Les images **de cette phase** (figées) |

### 3.3 La règle des améliorations ultérieures

Quand on améliore en phase N quelque chose qui avait été fait en phase M (avec M < N) :

1. **L'amélioration est documentée dans la phase N**, celle où elle est réellement faite. C'est fidèle au déroulement : le mémoire raconte une démarche, et une démarche a une chronologie. La phase N indique « révise phase M, D19 », avec un lien vers la décision.
2. **La phase M n'est pas réécrite.** On ajoute seulement une ligne dans sa section « Évolutions ultérieures » de `00-objectifs-et-bilan.md` : « D19 révisée en phase N → lien ». Sinon, un lecteur de la phase M croirait que c'est encore l'état actuel.
3. **`reference/` est mis à jour** pour décrire le nouvel état.

> Ainsi, chaque phase montre l'architecture **de son époque**, et la comparaison de phases successives montre l'**évolution** du système, ce qui est utile pour le mémoire. `reference/` montre où l'on en est.

### 3.4 Les numéros de décisions et de problèmes
- Les décisions sont numérotées **en continu** sur tout le projet : D1 à D32 en phase 1, D33 lors de la restructuration du 21/10/2026, D34 à D52 en phase 2, D53 à D70 en phase 3, D71 à D78 en phase 4, D79 à D95 en phase 5, D96 à D99 en phase 6, D100 à D103 en phase 7, D104 à D116 en phase 8, D117 à D120 en phase 9, D121 à D126 en phase 10, D127 à D129 en phase 11, D130 à D136 en phase 12, D137 à D145 en phase 13, D146 et D147 en phase 14, D148 à D153 en phase 15, D154 à D158 en phase 16, D159 à D161 en phase 17, D162 à D170 en phase 18, D171 à D177 en phase 19, D178 à D183 en phase 20, D184 à D190 en phase 21 ; la phase 22 numérote ses décisions par étape (D22-0a à D22-8g), la phase 23 aussi (D23-0a à D23-5f). Une décision garde son numéro pour toujours, même si elle est révisée plus tard.
- Les problèmes du journal sont préfixés par la phase : `P1-07` désigne le problème 7 de la phase 1 (noté simplement P7 dans le journal de la phase 1).
- [reference/05-decisions-en-vigueur.md](reference/05-decisions-en-vigueur.md) indique, pour chaque décision, si elle est **en vigueur** ou **révisée**, et où.

## 4. Correspondance des vocabulaires (important)

Trois découpages coexistent dans les documents. Ne pas les confondre :

| Terme | Où | Signification |
|---|---|---|
| **Phase 1, 2, 3…** (nos dossiers) | `docs/0N-phase-…` | Une **étape de réalisation** = une **tranche** du guide de démarrage |
| **Tranche T1, T2…** | [03-guide-de-demarrage.md §5](00-analyse-et-conception/03-guide-de-demarrage.md) | Une partie du plan d'origine. **Correspondance réelle** : phase 1 = T1 ; **phase 2 = T3** (générateurs) + une partie de T5 (styles) ; **phase 3 = T2** (glisser-déposer, JSON Schema). L'ordre a été changé par la décision D34. La **phase 4** (format d'échange imbriqué) n'était dans aucune tranche : c'est un complément de la phase 3. La **phase 5** (composants, zone libre) répond à une demande de l'auteur ; elle complète T2 (éditeur) et une partie de T5 |
| **Phase P0 à P10** | [02-proposition-de-conception-et-phases.md §5](00-analyse-et-conception/02-proposition-de-conception-et-phases.md) | Les **lots fonctionnels** de la plateforme complète (noyau, éditeur, générateurs, IA…). Une tranche en touche souvent plusieurs : la phase 1 couvre une partie de P1 et le début de P2 |

### Anciens noms des documents de conception

Les documents de conception se citent entre eux par leurs anciens numéros (« le document `01` », « le document `03` »). Voici la correspondance :

| Ancien nom (dans `Memoire_Juve_recherche/ref_files/`) | Nouvel emplacement |
|---|---|
| `etude_de_lexistant/critere_de_comparaison.md` | [00-analyse-et-conception/01-etude-de-l-existant/01-criteres-de-comparaison.md](00-analyse-et-conception/01-etude-de-l-existant/01-criteres-de-comparaison.md) |
| `etude_de_lexistant/etat_de_lart_complet.md` | […/02-etat-de-l-art-complet.md](00-analyse-et-conception/01-etude-de-l-existant/02-etat-de-l-art-complet.md) |
| `etude_de_lexistant/etude_existant_et_positionnement.md` | […/03-etude-existant-et-positionnement.md](00-analyse-et-conception/01-etude-de-l-existant/03-etude-existant-et-positionnement.md) (le `.pdf` est resté dans le dépôt du mémoire) |
| `conception_plateforme/01_proposition_conception_et_phases.md` (« doc `01` ») | [00-analyse-et-conception/02-proposition-de-conception-et-phases.md](00-analyse-et-conception/02-proposition-de-conception-et-phases.md) |
| `conception_plateforme/02_guide_de_demarrage.md` (« doc `02` ») | [00-analyse-et-conception/03-guide-de-demarrage.md](00-analyse-et-conception/03-guide-de-demarrage.md) |
| `conception_plateforme/03_tranche_1_editeur_et_modele_pivot.md` (« doc `03` ») | [01-phase-1-modele-pivot-et-editeur/01-guide-de-la-phase.md](01-phase-1-modele-pivot-et-editeur/01-guide-de-la-phase.md) |
| `guides/etape_02_types_modele_pivot.md` (racine du projet) | [01-phase-1-modele-pivot-et-editeur/02-fiche-etape-02-types-modele-pivot.md](01-phase-1-modele-pivot-et-editeur/02-fiche-etape-02-types-modele-pivot.md) |

## 5. Historique de l'organisation de la documentation

| Date | Changement |
|---|---|
| 19–20/10/2026 | Documentation de la phase 1 écrite à plat dans `docs/` (01 à 10) |
| 21/10/2026 | **Restructuration** : un seul dossier `docs/` ; l'analyse, la conception et les guides sont rapatriés depuis le dépôt du mémoire (fichiers `.md` uniquement) ; dossiers par phase avec ossature commune ; création de `reference/`. Seuls des chemins et des liens ont été corrigés dans les documents de la phase 1, sans changement de contenu. Une archive de l'organisation précédente a été faite avant le déplacement |

## 6. Lancer le projet

```bash
pnpm install     # une fois
pnpm dev         # éditeur sur http://localhost:5173
pnpm test        # tous les tests (639)
pnpm recette          # recettes des phases 1, 3, 4 et 5 dans Chrome (49 scénarios, dont le glisser-déposer, la zone libre, le redimensionnement, les pages, le thème, les panneaux à étirer, les éditeurs de données, les images et le format imbriqué) ; captures → docs/reference/captures/
pnpm recette:export   # recette des phases 2, 5, 8, 13, 18 à 21 : export React et Vue de la démo, de la vitrine, du site (navigation, scénario logique) et d'images téléversées ; document « api » avec une fausse API locale ; installation, construction, parité
```
