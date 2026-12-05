# Phase 24 — Guide : la conversation et le cahier des charges (LangGraph)

> **Décidée le 04/12/2026**, après la clôture de la phase 23. Modèle local (Ollama, `qwen3-vl:8b-instruct`), 100 % gratuit, comme les phases 22 et 23.

## 0. Pourquoi cette phase

Les phases 22 et 23 traitent **une demande à la fois** : une instruction ou une image donnent un document, puis tout est oublié. Or une interface se construit **en conversation** :

> « Fais une page d'inscription. » → « Ajoute un champ téléphone. » → « Mets les boutons à droite. » → « Non, comme tout à l'heure. »

Le service connaît l'**état** (le document courant lui est envoyé), mais pas l'**intention** des messages précédents. Deux besoins nouveaux :

1. **La conversation** : un fil de discussion qui garde l'historique, où chaque message modifie l'application.
2. **Le cahier des charges** : l'utilisateur dépose un document (PDF, Word, ou un scan), l'IA l'étudie, en tire les exigences, propose les pages, puis les construit.

Le second besoin est un **vrai agent** : le modèle doit **planifier** (quelles pages ?) puis **agir** plusieurs fois (une page par appel). Ce n'est plus le chemin fixe des phases 22 et 23.

## 1. Le principe : une couche au-dessus, pas un duplicata

```
                         ┌──────────────── NOUVEAU (phase 24) ────────────────┐
 éditeur (fil de discussion) ──► graphe LangGraph.js                          │
                         │   • mémoire de conversation (par fil)              │
                         │   • lire le cahier des charges                     │
                         │   • extraire les exigences, planifier les pages    │
                         │   • appeler les OUTILS ci-dessous                  │
                         └───────────────┬────────────────────────────────────┘
                                         │ outils (schémas zod)
          ┌──────────────────────────────┼──────────────────────────────┐
          ▼                              ▼                              ▼
  produireDocument (ph. 22)      executerVision (ph. 23)          le NOYAU (juge)
  inchangé, testé                inchangé, testé                 depuisImbrique, R1–R11
```

- **Rien de l'existant n'est réécrit.** `/agent` et `/vision` restent tels quels, avec leurs tests et leurs évaluations. Le graphe les **appelle** comme outils.
- **Le noyau reste le juge** de tout document, qu'il vienne d'un tour de conversation ou du cahier des charges.
- **LangGraph.js, en TypeScript**, dans `apps/service-ia` : même langue, mêmes tests (vitest), même modèle.
- **Chaque outil a un schéma zod** (nom, description, paramètres typés). C'est la forme d'un outil **MCP** : la phase 25 pourra exposer ces outils à n'importe quelle IA sans les réécrire.

Pourquoi LangGraph ici, et pas aux phases 22 et 23 : là, la boucle « générer → valider → corriger » tenait dans une fonction, et elle demandait un contrôle fin de l'appel au modèle. Ici, il faut un **état qui dure** (la conversation), des **étapes choisies par le modèle** (planifier, appeler un outil, recommencer) et une **reprise** après une interruption. C'est ce que LangGraph apporte : un graphe d'états, une mémoire par fil (*checkpointer*) et des appels d'outils.

## 2. Les étapes prévues

| Étape | Contenu | Preuve attendue |
|---|---|---|
| 0 | Installer `@langchain/langgraph`, `@langchain/core`, `@langchain/ollama` ; vérifier qu'ils parlent à **notre** Ollama ; un graphe minimal à mémoire ; un premier outil (le noyau) ; le modèle sait-il appeler un outil ? | Un essai réel, mesuré ; aucun envoi de données hors de la machine |
| 1 | **La conversation** : `POST /conversation` ; un fil = un historique ; chaque tour modifie le document par l'outil « modifier » (la boucle de la phase 22) | Tests ; un fil de 3 à 5 messages qui s'appuient sur les précédents |
| 2 | **Le panneau** de l'éditeur devient un fil de discussion ; chaque réponse appliquée reste annulable d'un Ctrl+Z | ✅ Faite ([03-etape-2-le-panneau-de-conversation.md](03-etape-2-le-panneau-de-conversation.md)) : 14 tests de l'éditeur, 4 du service ; recette Chrome avec le vrai modèle 7/7 (fil gardé en base, « annule », Ctrl+Z, Arrêter) |
| 3 | **Lire le cahier des charges** : texte des PDF et Word ; scans lus par `qwen3-vl` (pas d'OCR à part) ; découpage si le texte dépasse le contexte | ✅ Faite ([04-etape-3-lire-le-cahier-des-charges.md](04-etape-3-lire-le-cahier-des-charges.md)) : 41 tests sur de vrais fichiers (PDF, Word, scans) ; scans simulés lus à 99,9–100 % ; cahier long découpé : recherche par le code, 6/6 ; recette Chrome 4/4. Pas encore de scan papier réel |
| 4 | **Planifier et construire** : exigences → liste de pages → une page par appel d'outil → application complète, validée par le noyau | ✅ Faite ([05-etape-4-planifier-et-construire.md](05-etape-4-planifier-et-construire.md)) : `wax-awa.pdf` → plan de 4 pages (43 s) → 4 pages construites (695 s), **valides pour le noyau**, 18/18 éléments demandés, liens justes ; 3 retouches du code prouvées par retrait ; 20 tests ; non-régression des étapes 2 et 3 rétablie (plan d'une page refusé, sommaire sans numéros de section) ; recettes Chrome 5/5 avec le vrai modèle (progression, 4 pages enregistrées, Ctrl+Z) et 2/2 pour la progression visible |
| 5 | **Évaluation** : des fils de conversation et des cahiers des charges écrits à l'avance ; validité, respect des demandes, durée | Le tableau, les échecs expliqués à partir des réponses brutes |

Le découpage sera revu après l'étape 0, selon ce que le modèle sait vraiment faire.

> **04/12/2026, après l'étape 1 :** la [phase 24 bis](../24b-phase-24-bis-comptes-et-base-de-donnees/README.md) (comptes, base PostgreSQL) s'intercale ici. L'étape 2 (le panneau) reprendra ensuite, avec un utilisateur connecté et des fils enregistrés en base. La phase 24 bis est **close** le même jour ([bilan](../24b-phase-24-bis-comptes-et-base-de-donnees/00-objectifs-et-bilan.md)) : `/conversation` exige désormais une session, et `GET /conversations` liste les fils d'un compte.

## 3. Pièges connus d'avance

- **Un petit modèle appelle mal les outils.** 8B paramètres : mauvais choix d'outil, paramètres inventés. Contre-mesures : peu d'outils, des schémas stricts, et une validation de chaque appel. À **mesurer** dès l'étape 0.
- **La lenteur.** Environ 7,6 jetons/s (GPU bridé) : une page prend 1 à 2 minutes. Un cahier des charges de 5 pages prendra 10 minutes ou plus. L'attente doit être **visible** (étapes affichées) et **interruptible**.
- **Le contexte (32 768 jetons).** Un historique long, plus le manuel et le document, peuvent le dépasser : Ollama couperait **en silence**. Il faudra compter les jetons et résumer l'ancien historique.
- **La confidentialité.** Un cahier des charges est souvent confidentiel. Le traçage LangSmith (envoi des appels chez LangChain) reste **désactivé** : aucune variable `LANGSMITH_*`, et un test le vérifie. Le journal ne garde pas le document déposé.
- **La machine chauffe.** Garde thermique pendant les évaluations, comme en phase 23.

## 4. Critères pour clore la phase

| N° | Objectif | Preuve |
|---|---|---|
| O1 | Une conversation de plusieurs messages construit une interface, chaque message s'appuyant sur les précédents | Essai réel ; évaluation |
| O2 | ✅ Faite ([05-etape-4-planifier-et-construire.md](05-etape-4-planifier-et-construire.md)) : `wax-awa.pdf` → plan de 4 pages (43 s) → 4 pages construites (695 s), **valides pour le noyau**, 18/18 éléments demandés, liens justes ; 3 retouches du code prouvées par retrait ; 20 tests ; non-régression des étapes 2 et 3 rétablie (plan d'une page refusé, sommaire sans numéros de section) ; recettes Chrome 5/5 avec le vrai modèle (progression, 4 pages enregistrées, Ctrl+Z) et 2/2 pour la progression visible | Essai réel ; captures |
| O3 | Tout document passe par le noyau ; tout changement s'annule | Tests |
| O4 | `/agent` et `/vision` inchangés | Leurs tests et évaluations passent sans modification |
| O5 | Rien ne quitte la machine | Test : traçage désactivé ; aucune adresse externe appelée hors catalogue d'API |
| O6 | Les outils sont prêts pour MCP (phase 25) | Chaque outil a un schéma zod, un nom et une description |
