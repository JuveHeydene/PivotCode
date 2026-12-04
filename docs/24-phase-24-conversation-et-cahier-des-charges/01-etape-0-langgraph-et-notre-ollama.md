# Phase 24, étape 0 : LangGraph.js, notre Ollama, et ce que le modèle sait faire

> **Date :** 04/12/2026 · **Statut : terminée ✅**

L'objectif : savoir **avant de construire** si LangGraph.js fonctionne avec notre modèle local, si une conversation garde sa mémoire, si le modèle sait **appeler un outil**, et si rien ne quitte la machine. Le guide ([README.md](README.md)) en fait la condition des étapes suivantes.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── package.json             ← @langchain/core 1.5.1, @langchain/langgraph 1.7.7, @langchain/ollama 1.3.1 ; script essai:graphe
├── src/outils-graphe.ts     ← NOUVEAU : le premier outil, « valider_document » (le noyau), avec son schéma zod
├── src/essai-graphe.ts      ← NOUVEAU : l'essai réel (mémoire, outils, adresses appelées)
└── test/graphe.test.ts      ← NOUVEAU : 4 tests, sans GPU
```

Rien d'autre n'a changé : `/agent`, `/vision` et leurs tests sont intacts.

### 1.1 Les paquets

| Paquet | Version | Rôle |
|---|---|---|
| `@langchain/langgraph` | 1.7.7 | le graphe d'états, la mémoire par fil (`MemorySaver`), `ToolNode` |
| `@langchain/core` | 1.5.1 | messages, outils (`tool`), interfaces communes |
| `@langchain/ollama` | 1.3.1 | `ChatOllama` : le modèle, appelé sur **notre** Ollama |

Les dépendances requises par ces paquets sont compatibles avec le service, vérifié dans le registre avant l'installation :
- **zod** : LangGraph accepte `^4.2.0`, et le service a 4.6.7 ;
- **ollama** : `@langchain/ollama` utilise la même bibliothèque que le service (0.6.4) ;
- **Node** : 20 au minimum, et la machine a la 24.

`ChatOllama` reçoit les mêmes réglages que le service (`lireConfig`) : modèle `qwen3-vl:8b-instruct`, `numCtx` 32 768, `think: false`, température 0,2.

### 1.2 Le premier outil : `valider_document`

`outilValiderDocument(catalogue)` enveloppe le **noyau** (`depuisImbrique`) dans un outil LangChain :
- un nom (`valider_document`) ;
- une description ;
- un schéma zod (`{ document: string }`).

Il rend « VALIDE. », ou les erreurs **du noyau** avec ses propres messages, ou une erreur lisible si l'argument n'est pas du JSON. Il n'ajoute **aucune règle** : le noyau reste le seul juge. Cette forme (nom, description, schéma) est celle d'un outil MCP, pour la phase 25.

## 2. Vérifications faites

### 2.1 L'essai réel (`pnpm essai:graphe`)

Vrai modèle, vrai Ollama. Trois séries, le 04/12/2026, GPU entre 57 et 71 °C.

**A. La mémoire par fil.** Un graphe à un nœud, avec `MemorySaver` comme mémoire. On envoie deux messages dans le fil 1, puis la même question dans le fil 2 :

```
[fil-1] « Je m’appelle Awa et je construis une boutique de pagnes à Douala. Réponds en une phrase. »
        → Bienvenue à ta boutique de pagnes à Douala, Awa — […]                         (9,4 s, 2 messages)
[fil-1] « Rappelle-moi mon prénom et ce que je construis, en une phrase. »
        → Awa, tu construis une boutique de pagnes à Douala — […]                       (5,0 s, 4 messages)
[fil-2] « Rappelle-moi mon prénom et ce que je construis, en une phrase. »
        → Ton prénom est [ton prénom], et tu construis [ce que tu construis] — […]      (8,5 s, 2 messages)
✅ le fil 1 se souvient (Awa, pagnes)
✅ le fil 2 ne sait rien
```

Au second message, le fil 1 contient 4 messages : le modèle a reçu l'historique. Le fil 2 n’en contient que 2. Même résultat à la 2e série (la 3e n’affichait que B et C).

**B. L'appel d'outil.** Un graphe modèle → outil → modèle (`bindTools`, `ToolNode`, `toolsCondition`). On donne un document où un Titre a le niveau « 9 » (invalide) et on demande s'il est valide, avec la consigne d'utiliser l'outil.

| Série | Outil appelé | Document recopié exactement dans l'appel | Réponse finale qui nomme le « niveau » | Durée par essai |
|---|---|---|---|---|
| 1 | 5 / 5 | 5 / 5 | 5 / 5 | 18,6 à 19,7 s |
| 2 | 5 / 5 | **4 / 5** | **4 / 5** | 17,9 à 18,8 s |
| 3 | 5 / 5 | 5 / 5 | 5 / 5 | 18,8 à 18,9 s |
| **Total** | **15 / 15** | **14 / 15** | **14 / 15** | environ 19 s |

Réponse type : « Le niveau du titre est invalide : il ne peut pas être 9, seulement 1 à 6. » C'est le message du noyau, reformulé. Chaque essai fait 5 messages : système, question, appel d'outil, réponse de l'outil, conclusion. Le modèle a donc toujours appelé l'outil **une seule fois**, puis conclu.

**C. La confidentialité.** Pendant l'essai, `fetch` est enveloppé et chaque adresse appelée est comptée :

```
http://127.0.0.1:11434/api/chat × 13
✅ aucune adresse hors d’Ollama (http://127.0.0.1:11434)
```

13 appels, aux trois séries : 3 pour la mémoire et 10 pour les outils (2 par essai). Aucun appel à LangSmith ni ailleurs. Aucune variable `LANGSMITH_*` ou `LANGCHAIN_*` n'est définie sur la machine (vérifié avec `env`).

### 2.2 Les tests (sans GPU)

`test/graphe.test.ts` (4 tests) :
- l'outil a la forme d'un outil MCP : un nom, une description mentionnant le noyau, un schéma qui refuse un appel sans `document` ;
- l'outil rend « VALIDE. », les erreurs du noyau, ou « n'est pas du JSON » ;
- la mémoire par fil : au 2e message du fil 1, le nœud voit 3 messages ; dans le fil 2, il n'en voit qu'un ;
- le graphe à outils : l'appel part vers l'outil, le noyau répond « INVALIDE », et au 2e passage le modèle voit les messages `human`, `ai` et `tool` avant de conclure.

Service IA : **219 tests** passent (215 + 4) ; `tsc` ne signale rien.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D24-0a | LangGraph.js **en TypeScript**, dans `apps/service-ia`, au-dessus de l'existant | Même langue, mêmes tests, même modèle. Les boucles des phases 22 et 23 deviennent des outils, sans réécriture (guide, §1) |
| D24-0b | `@langchain/core` **1.5.1**, et non la 1.5.2 proposée par défaut | La 1.5.2 avait moins d'un jour : pnpm l'a refusée par sa règle d'âge minimal (protection contre un paquet piégé) et a **ajouté de lui-même** une exception dans `pnpm-workspace.yaml`. J'ai retiré l'exception et pris la version précédente (10 jours), qui convient à LangGraph (`^1.3.4`) |
| D24-0c | Les outils se testent **sans GPU**, avec des messages écrits d'avance | Comme `fauxOllama` pour le reste du service. Le faux modèle de LangChain ne convient pas (blocage 1) |
| D24-0d | **Le document vit dans l'état du graphe** ; le modèle ne le recopie pas dans les appels d'outils (règle pour l'étape 1) | 1 recopie sur 15 a été **altérée** (§2.1, B), et l'outil a jugé un autre document que celui de l'utilisateur. Recopier coûte aussi du temps : un document d'une page fait en moyenne 470 jetons (phase 23, v5), soit environ **60 s** d'écriture à 7,6 jetons/s, pour rien |
| D24-0e | Le traçage LangSmith reste **désactivé**, et c'est vérifié par l'essai (adresses relevées) | Un cahier des charges peut être confidentiel. La vérification deviendra un test à l'étape 1 (critère O5) |

## 4. Les blocages rencontrés

### Blocage 1 : le faux modèle de LangChain perd les appels d'outils (**contourné**)

**Symptôme.** Le test du graphe à outils échoue : `.toMatch() expects to receive a string, but got undefined`. Aucun message d'outil n'existe dans le résultat.

**Diagnostic.** J'ai appelé `FakeStreamingChatModel` seul, avec une réponse contenant un `tool_calls`. Il rend un message `ai` dont `tool_calls` vaut `[]` et dont le contenu est vide : l'appel d'outil est **perdu**. Le graphe voit donc une réponse sans outil et s'arrête. `FakeListChatModel` ne prend que du texte.

**Correction.** Dans le test, le nœud « modele » rend directement les messages écrits d'avance (l'appel d'outil, puis la conclusion). On teste ce qui nous appartient : le câblage du graphe, le `ToolNode` et notre outil. Le vrai modèle, lui, est vérifié par l'essai réel.

### Blocage 2 : une recopie altérée sur 15 (**non expliqué ; conséquence prise en compte**)

**Symptôme.** Série 2, essai 5 : `document modifié ou illisible`. La réponse finale ne nomme pas le niveau.

**Diagnostic.** L'essai ne gardait pas l'argument envoyé à l'outil. Je l'ai ajouté à l'affichage, puis j'ai relancé une série de 5 : les 5 recopies sont exactes, l'écart ne s'est **pas reproduit**. Une hypothèse plausible est que le modèle a « corrigé » le niveau en recopiant, et que l'outil a alors répondu « VALIDE ». Mais je ne l'ai **pas vérifié**, et je ne l'écris donc pas comme une cause. La variabilité est attendue : la température est de 0,2, comme dans le reste du service.

**Ce qui est fait.** L'essai affiche maintenant l'argument et la réponse de l'outil dès qu'une recopie diffère. Surtout, la conception ne dépend plus de cette recopie (D24-0d) : à l'étape 1, les outils liront le document **dans l'état du graphe**, et le modèle ne transmettra que des **instructions**.

### Blocage 3 : `ERR_PNPM_IGNORED_BUILDS` (esbuild) à l'installation (**préexistant, sans effet**)

**Symptôme.** `pnpm add` se termine par « Ignored build scripts: esbuild@0.28.2 », avec le code de sortie 1.

**Diagnostic.** J'ai mis mes changements de côté (`git stash`) et lancé `pnpm install --frozen-lockfile` sur le dernier commit : même message, même code 1. Il existait donc **avant** la phase 24 et ne vient pas des paquets LangChain. Le binaire d'esbuild fonctionne (`esbuild --version` → 0.28.2), et `tsx` s'en sert depuis la phase 22.

**Décision.** Ne rien changer ici. Autoriser un script d'installation (`pnpm approve-builds`) est une décision de sécurité qui dépasse cette étape.

## 5. Comment l'utiliser

```bash
cd apps/service-ia
pnpm essai:graphe            # mémoire, outils (5 essais), adresses appelées ; ESSAIS=10 pour plus
pnpm vitest run test/graphe.test.ts
```

## 6. Étape suivante

**Étape 1 : la conversation.**
- `POST /conversation` : un fil, son historique, et le document courant **dans l'état du graphe** (D24-0d).
- Un outil « modifier » qui appelle la boucle de la phase 22 avec une instruction.
- Un test vérifiant que rien ne part hors de la machine.
