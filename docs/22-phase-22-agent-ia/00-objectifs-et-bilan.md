# Phase 22 — L'agent IA local (OG4)

| | |
|---|---|
| **Période** | 31 octobre 2026 (guide) ; 3 et 4 décembre 2026 (réalisation, étapes 0 à 8) |
| **Origine** | Objectif OG4 : une instruction en langage naturel devient une modification **valide** du modèle pivot, éventuellement reliée à une API publique. Le 31/10/2026, l'auteur choisit le **100 % gratuit, avec des modèles locaux** ([01-version-100-pourcent-gratuite.md](01-version-100-pourcent-gratuite.md)). |
| **Révise** | Le guide d'origine ([README.md](README.md)) : Ollama et `qwen3-vl:8b-instruct` au lieu de l'API Claude ; un **workflow à étapes fixes** au lieu d'un agent autonome à outils (D22-5a) |
| **Décisions** | Numérotées par étape : D22-0a à D22-8g (dans chaque document d'étape) |
| **Suite** | Phase 23 : image → modèle pivot (OG5) |

## 1. Ce que l'on peut faire maintenant

Dans l'éditeur, la section **« Assistant (IA locale) »** (en haut à droite) reçoit une demande, par exemple « Affiche la température actuelle de Yaoundé dans ce texte ». En 30 s à 2 min, avec le GPU bridé de la machine :
- le service choisit une API du catalogue, l'essaie pour de vrai et donne au modèle la **forme réelle** de la réponse ;
- le modèle rend le document complet ;
- des réparations sûres sont appliquées, puis le **noyau** valide le document (R1 à R11) ; en cas d'erreur, le modèle corrige, en 3 tours au plus ;
- l'éditeur **revalide** le document et l'applique en **une seule commande** : un Ctrl+Z défait toute la proposition.

Rien ne quitte la machine, sauf les appels aux API publiques choisies.

## 2. Les étapes

| Étape | Document | En bref |
|---|---|---|
| 0 | [02-etape-0-preparer-la-machine.md](02-etape-0-preparer-la-machine.md) | Ollama, modèles sur `/data`, `OLLAMA_HOST=0.0.0.0` gardé |
| 1 | [03-etape-1-creer-le-service.md](03-etape-1-creer-le-service.md) | `apps/service-ia` (Hono, zod), `/sante`, CORS, 127.0.0.1 |
| 2 | [04-etape-2-premier-appel-au-modele.md](04-etape-2-premier-appel-au-modele.md) | `Modele`, mesures de chaque appel, `qwen3-vl:8b-instruct` |
| 3 | [05-etape-3-le-manuel.md](05-etape-3-le-manuel.md) | manuel généré depuis le catalogue, exemples validés, réparations |
| 4 | [06-etape-4-le-catalogue-d-api.md](06-etape-4-le-catalogue-d-api.md) | 9 API sans clé, essai réel, forme en chemins, géocodage |
| 5 | [07-etape-5-le-flux-agent.md](07-etape-5-le-flux-agent.md) | `POST /agent` : choix d'API, document, correction, vraies données |
| 6 | [08-etape-6-le-journal.md](08-etape-6-le-journal.md) | journal JSON Lines, sans documents |
| 7 | [09-etape-7-le-panneau-assistant.md](09-etape-7-le-panneau-assistant.md) | le panneau de l'éditeur, conflit, Arrêter, un seul Ctrl+Z |
| 8 | [10-etape-8-evaluation.md](10-etape-8-evaluation.md) | 30 cas, 4 configurations, re-notation transparente |

## 3. Objectifs et bilan

| Objectif | Résultat |
|---|---|
| Un document proposé est **toujours** validé par le noyau | ✅ Trois fois : dans le service (`depuisImbrique`), dans l'éditeur (revalidation), puis dans `remplacer-document` |
| Une proposition s'annule d'**un seul** Ctrl+Z | ✅ Testé (`Assistant.test.tsx`) et vérifié dans Chrome (`recette:assistant`) |
| Relier un composant à une **API réelle** | ✅ 8 cas difficiles sur 10 réussis en configuration complète, contre 1 sur 10 sans catalogue |
| Mesurer la qualité | ✅ **90 %** des 30 cas réussis, **93 %** de documents valides (une exécution par cas ; voir les limites) |
| 100 % local et gratuit | ✅ Ollama, `qwen3-vl:8b-instruct`, contexte de 32 768 jetons |

## 4. À retenir en 4 phrases

1. Le modèle **propose** et le noyau **décide** : aucune réponse n'est appliquée sans passer par les règles R1 à R11.
2. Un petit modèle local devient utilisable grâce à ce qui l'entoure : les exemples du manuel (90 % → 60 % sans eux), les réparations déterministes (90 % → 73 % sans elles) et le catalogue d'API essayé pour de vrai (8/10 → 1/10 sans lui).
3. Une évaluation automatique trouve aussi les erreurs de l'**évaluateur** : 6 vérifications trop étroites, toutes corrigées **en public**, avec les deux notes.
4. Une seule exécution par cas ne prouve pas un gain global de quelques points ; elle prouve, cas par cas, que chaque défaut corrigé ne se reproduit pas.

## 5. Limites connues

- Le GPU de la machine est bridé à 35 W, soit environ 7 jetons/s au lieu de 62. La cause (plateforme ou température) n'est **pas prouvée**, et les réglages d'alimentation n'ont pas été touchés sans l'accord de l'auteur (étape 5, blocage 2).
- Le cas 26 (`extraire` écrit avec « = ») reste en échec, et l'échec du cas 12 ne se reproduit pas. Les réponses brutes sont maintenant gardées pour les expliquer à la prochaine passe.
- Les mesures n'ont qu'une exécution par cas, et les cas ont été écrits par l'auteur de l'agent (étape 8, §6).

## 6. Tests et fichiers

- `apps/service-ia` : **131 tests**. L'éditeur : **182 tests** (dont 14 pour l'assistant). Tout le dépôt : **784 tests**, sans erreur de `typecheck` ni d'`oxlint`.
- Code : `apps/service-ia/src/` (`agent.ts`, `api.ts`, `manuel.ts`, `reparer.ts`, `journal.ts`, `evaluation.ts`, `modele.ts`, `app.ts`), `apps/service-ia/eval/`, `apps/editeur/src/outils-assistant.ts`, `apps/editeur/src/composants/PanneauAssistant.tsx`.
- Recette réelle : `pnpm --filter @plateforme/editeur recette:assistant`. Capture : [phase22-assistant.png](../reference/captures/phase22-assistant.png).
