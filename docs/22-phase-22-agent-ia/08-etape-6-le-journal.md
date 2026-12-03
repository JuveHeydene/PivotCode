# Phase 22, étape 6 : le journal des demandes

> **Date :** 03/12/2026 · **Statut : terminée ✅**

L'objectif : garder une **trace** de chaque demande faite à `POST /agent`, pour avoir les données brutes du chapitre d'évaluation du mémoire, et pour comprendre après coup un échec vu dans l'éditeur.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── src/
│   ├── journal.ts     ← NOUVEAU : creerJournal, entreeJournal, nomFichier, JOURNAL_MUET
│   ├── app.ts         POST /agent écrit une entrée (succès, échec, ou panne du modèle)
│   ├── config.ts      + journal : dossier (JOURNAL), ou null si JOURNAL=non
│   └── serveur.ts     branche le journal réel ; l'affiche au démarrage
├── test/
│   └── journal.test.ts   ← NOUVEAU : 9 tests
└── .gitignore         journal/ (jamais dans le dépôt)
```

**Le fichier.** `journal/AAAA-MM-JJ.jsonl`, avec **une ligne JSON par demande**. Le nom suit le jour en **heure locale**, pour qu'une session du soir reste dans un seul fichier. Le format JSON Lines se lit ligne par ligne, avec `jq` ou trois lignes de code :

```bash
jq -c '{instruction, succes, tours, dureeMs, sortesReparations}' journal/2026-12-03.jsonl
jq -s 'map(select(.succes)) | length' journal/2026-12-03.jsonl     # nombre de réussites
```

**Une entrée** contient :

| Champ | Contenu |
|---|---|
| `date`, `modele`, `statut` | heure ISO, modèle Ollama, statut HTTP rendu (200 ou 503) |
| `instruction`, `selection` | la demande de l'auteur, et le chemin du nœud sélectionné |
| `succes`, `tours`, `dureeMs` | le résultat, le nombre de tours (1 à 3) et la durée totale |
| `api` | l'API utilisée (`meteo-actuelle`…), ou `null` |
| `jetonsEntree`, `jetonsSortie` | la somme sur **tous** les appels au modèle (choix d'API et chaque tour) |
| `sortesReparations` | les sortes de réparations déterministes appliquées (`couleur`, `actions`…) |
| `erreurs`, `avertissements` | ce qui a fait échouer, ou les doutes restants sur les données |
| `tailleDocumentEntree`, `tailleDocumentSortie` | les tailles, en caractères JSON |
| `etapes` | le déroulé complet, avec les mesures de **chaque** appel (lecture, écriture, chargement…) |

## 2. Vérifications faites

- `pnpm test` (service-ia) : **121 tests passent**, dont les 9 du journal :
  - une ligne ajoutée par entrée, sans réécrire le fichier, avec les dossiers créés au besoin ;
  - un disque en panne (un **fichier** à la place du dossier) : `ecrire` ne lève pas et l'erreur va sur la console ;
  - un succès : modèle, sélection, statut 200, tours ; le total des jetons est égal à la somme des étapes ; **pas** de champ `document` ;
  - un échec en 3 tours : les erreurs, avec `tailleDocumentSortie: null` ;
  - une panne d'Ollama : une ligne avec le statut 503 ;
  - une demande mal formée (400) : **aucune** ligne, parce qu'elle n'a pas atteint l'agent ;
  - `JOURNAL` : `journal` par défaut, un autre dossier si on le donne, désactivé par `JOURNAL=non`.
- `pnpm typecheck` : aucune erreur.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D22-6a | **JSON Lines**, un fichier par jour, en **ajout seulement** (`appendFile`) | Une ligne par demande se lit et se compte avec `jq`. Comme on ne fait qu'ajouter, un arrêt brutal (le portable s'est éteint en surchauffe pendant les essais) perd au plus la ligne en cours |
| D22-6b | Les **documents ne sont pas journalisés**, seulement leurs tailles | Un document peut peser des centaines de Ko (images) et contenir les textes de l'auteur. Pour le mémoire, ce sont le déroulé et les mesures qui comptent. Les documents de l'évaluation (étape 8) sont gardés, eux, dans `eval/resultats/` |
| D22-6c | Un journal en panne **ne fait jamais échouer** la demande | Le journal sert l'analyse, pas l'auteur. `ecrire` attrape toute erreur et la signale sur la console |
| D22-6d | La panne du modèle (503) est journalisée ; la demande mal formée (400) ne l'est pas | Une panne d'Ollama est une donnée sur la fiabilité. Un corps invalide est une erreur de l'appelant, sans intérêt pour l'évaluation |
| D22-6e | Le journal est **injecté** dans `creerApp` ; par défaut, `JOURNAL_MUET` | Les tests existants n'écrivent rien sur le disque ; les tests du journal écrivent dans un dossier temporaire (`mkdtemp`) |
| D22-6f | `journal/` est exclu du dépôt (`.gitignore`) | Ce sont des données locales de l'auteur, pas du code |

## 4. Les blocages rencontrés

Aucun. Le journal était préparé depuis l'étape 2 (D22-2d) : les mesures de chaque appel sont déjà dans `etapes`, il suffisait de les écrire.

## 5. Comment l'utiliser

```bash
pnpm --filter @plateforme/service-ia start            # journal dans apps/service-ia/journal/
JOURNAL=/chemin/ailleurs pnpm --filter @plateforme/service-ia start
JOURNAL=non pnpm --filter @plateforme/service-ia start  # rien n'est écrit
```

## 6. Étape suivante

**Étape 7 : le panneau « Assistant » dans l'éditeur.** L'auteur écrira sa demande directement dans l'éditeur, sans passer par `curl` ni `pnpm essai:agent`.
