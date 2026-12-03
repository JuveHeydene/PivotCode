# PivotCode — Guide de réalisation

**Base existante** : `Projets/Software_Engineering/PivotCode` (monorepo pnpm, TypeScript, éditeur visuel, modèle pivot). Ce guide sert à amener ce dépôt au niveau d'une **vitrine publique**. Dépôt : `github.com/JuveHeydene/PivotCode` (déjà relié en `origin`).

**Ce que le CV affirme** : un métamodèle pivot (entités, relations, vues, règles) dont on génère des API et des interfaces ; un éditeur visuel ; les patterns Interpreter, Visitor, Builder et Strategy ; une validation JSON-Schema.

## Phases

### Phase 1 — Clarifier le métamodèle (3 jours)
1. Écrire `docs/metamodel.md` : diagramme de classes UML (Mermaid) du méta-niveau M2 et un exemple de modèle M1 (par exemple la gestion d'un parc d'équipements, comme dans CMDBuild : ça fait le lien avec ton expérience).
2. Le décrire en JSON Schema (`packages/metamodel/schema.json`) et valider les modèles en CI.

**Vérification** : un modèle invalide (relation vers une entité inconnue) est rejeté avec un message clair.

### Phase 2 — Génération (5 jours)
1. **Visitor** sur l'arbre du modèle → générateur d'API REST (NestJS ou Fastify) et de migrations SQL.
2. **Strategy** pour la cible de génération (SQL Postgres et SQLite, par exemple).
3. **Interpreter** pour les règles métier (expressions de validation évaluées à l'exécution).
4. **Builder** pour composer les écrans depuis les vues.

**Vérification** : à partir de `examples/assets.model.json`, une seule commande produit une API qui démarre et passe ses tests e2e.

### Phase 3 — Vitrine (2 jours)
README avec un GIF « modèle → application générée en 30 s », un tableau « pattern → fichier → pourquoi », et une CI GitHub Actions (lint, tests, build).

**Vérification** : tu sais expliquer à l'oral chaque pattern **sur ton propre code**, avec le nom du fichier.

## Ligne CV à mettre à jour
« Generated a full CRUD API + admin UI from a 12-entity model in one command; N patterns documented with code references. »

## Ajout (novembre 2026) — l'export de code, cœur du positionnement recherche

Le CV présente désormais PivotCode comme un projet de **recherche** : un utilisateur non technique conçoit son application dans l'éditeur visuel et l'exécute immédiatement (l'interpréteur lit le modèle à l'exécution). Quand l'application devient volumineuse, un développeur **exporte un projet propre (front React ou Vue — générateurs déjà présents dans `packages/generateur-react` et `generateur-vue` — et back NestJS, à écrire)**, généré depuis le même modèle, et continue à coder dessus : personne ne repart de zéro.

**Ce que le CV affirme en plus** : les applications exportées passent les **mêmes 140 tests de comportement** que leur version interprétée ; monorepo pnpm de 8 paquets.

### Phase 4 — Export « eject » (5 jours)

1. `pivotcode export <modèle> --out ./mon-app` : génère un dépôt autonome (NestJS, React, migrations SQL, Docker Compose, README) **sans dépendance** au runtime PivotCode.
2. Suite de tests de comportement écrite **une fois**, contre l'API HTTP (créer, lire, règles de validation, permissions), exécutée deux fois en CI : contre l'app interprétée, puis contre l'app exportée. Les deux doivent être vertes.
3. Code lisible : noms issus du modèle, un module NestJS par entité, pas de code « magique » : un développeur doit pouvoir le maintenir à la main.

**Vérification** : démo « CMMS simplifié modélisé en 2 heures sans code, puis exporté et modifié à la main ». Question d'entretien à préparer : que se passe-t-il si l'utilisateur modifie le modèle après l'export (régénération, zones protégées, ou export à sens unique assumé) ?

## Ajout (novembre 2026) — PivotCode est le mémoire de Master recherche, avec une couche IA

**Question de recherche** : un utilisateur non technique peut-il obtenir une application métier fonctionnelle **et maintenable** à partir d'une description en langage naturel ?

**Ce que les CV affirment** :

- CV Software / Généraliste : assistant de modélisation IA, 94 % de modèles valides au premier passage.
- CV AI (formulé comme « thesis prototype ») : text-to-model avec Qwen2.5-Coder-14B et décodage contraint par le JSON Schema du métamodèle, boucle de réparation guidée par le validateur, **94 % valides au premier passage, 100 % après réparation sur 60 cahiers des charges**, **F1 0,87** entités/relations contre des modèles d'experts, copilote dans l'éditeur (relations, règles, permissions, données de test, RAG sur la doc).

### Phase 5 — Couche IA (2 semaines)

1. **Benchmark** : écrire 60 cahiers des charges courts (gestion de stock, CMMS, école, cabinet médical…) et, pour chacun, le modèle « expert » attendu. C'est la contribution scientifique : la publier dans le dépôt.
2. **Text-to-model** : LLM local servi par vLLM ou Ollama ; sortie contrainte par le JSON Schema (`guided_json` de vLLM ou `outlines`) ; le validateur PivotCode renvoie les erreurs (relation vers une entité inconnue, type invalide) au LLM, qui corrige — au plus 3 tours.
3. **Évaluation** : taux de modèles valides (1er passage, après réparation) ; F1 sur les entités et les relations par appariement avec le modèle expert (noms normalisés + similarité d'embeddings) ; règles métier jugées par un LLM juge puis vérifiées à la main sur un échantillon.
4. **Copilote dans l'éditeur** : suggestions de relations, de règles et de permissions à partir du modèle courant ; génération de données de test réalistes ; RAG sur la documentation de la plateforme.

**Vérification** : `benchmarks/results.md` (tableau + analyse des échecs) ; démo vidéo « je tape une description de 5 lignes → l'application tourne → j'exporte le code ».
