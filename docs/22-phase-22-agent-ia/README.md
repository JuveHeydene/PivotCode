# Phase 22 — Guide pratique : l'agent IA (OG4)

> ⚠️ **31/10/2026 : l'auteur choisit le 100 % gratuit, avec des modèles locaux (Ollama).** Les parties « Claude » de ce guide (clé, SDK, prix, choix du modèle) sont remplacées par [01-version-100-pourcent-gratuite.md](01-version-100-pourcent-gratuite.md). Le reste (architecture, manuel, validation, évaluation, prompts) reste valable.

> **But de la phase** : l'utilisateur sélectionne un composant et écrit, par exemple, « affiche la météo de Douala dans ce texte ». L'IA ajoute les variables et la requête, puis relie le composant. Le résultat est un **modèle pivot valide**, qu'un seul « Annuler » efface.
>
> Ce guide est écrit **avant** la phase (il en est le `01-guide-de-la-phase.md`). Il dit quoi installer, quoi apprendre, quoi coder et dans quel ordre. La première décision de la phase sera **D191**.

---

## 0. Les réponses courtes à tes questions

| Question | Réponse | Pourquoi |
|---|---|---|
| Faut-il un dossier à part ? | **Oui** : `apps/service-ia/` | La clé d'API ne doit **jamais** aller dans le navigateur. Un petit serveur la garde et appelle le modèle. |
| Python + FastAPI ? | **Non, recommandé : TypeScript (Node 24, déjà installé)** | Toute ta validation (R1 à R11, `depuisImbrique`, le catalogue) est en TypeScript. En TS, le service **importe directement** `@plateforme/format-imbrique` et `@plateforme/noyau` : zéro réécriture. En Python, il faudrait réécrire les règles, ou appeler Node depuis Python. Python ne sert que pour l'entraînement facultatif (guide de la phase 23, partie C). |
| LangChain ? CrewAI ? | **Ni l'un ni l'autre** | Tu as **un** agent avec **trois** outils. Le SDK officiel fait déjà la boucle d'outils (`toolRunner`). CrewAI sert à faire collaborer **plusieurs** agents : ce n'est pas ton cas. LangChain ajoute une couche à apprendre et à justifier dans le mémoire, sans rien apporter ici. Le code direct est plus court et plus facile à expliquer. |
| Quel modèle ? | **`claude-sonnet-5-5`** pour développer, **`claude-opus-5-5`** pour la démo finale et les mesures du mémoire | Sonnet coûte la moitié d'Opus (2 $ / 10 $ par million de jetons, contre 4 $ / 20 $) et suffit pour mettre au point. Les deux lisent aussi les images (phase 23). `claude-haiku-5-5` (0,10 $ / 0,50 $) sert aux tests automatiques qui tournent souvent. |
| Faut-il entraîner un modèle ? | **Non** | Les règles sont vérifiées par **ton code** (R1 à R11), pas par le modèle. Le modèle propose, le noyau valide, et en cas d'erreur on renvoie le message au modèle (boucle de correction, au plus 3 essais). On ne peut de toute façon pas entraîner Claude soi-même. |

> **Si ton directeur exige Python** : voir l'annexe A. Même architecture, avec FastAPI, et la validation reste faite par Node.

---

## 1. Ce que tu dois apprendre (dans cet ordre, environ 2 jours)

1. **L'API Messages** : un appel = `model` + `max_tokens` + `system` + `messages`. La réponse contient des **blocs** (`text`, `tool_use`). Lis la page « Messages » de la documentation (docs.claude.com).
2. **Le tool use** (outils) : tu décris un outil (nom, description, schéma JSON des paramètres). Le modèle répond « appelle `essayer_api` avec {…} », ton code l'exécute, et tu renvoies le résultat. Le `toolRunner` du SDK fait cette boucle pour toi.
3. **Les sorties structurées** (`strict: true` sur un outil) : la réponse **respecte** le schéma de l'outil.
4. **Le prompt caching** (`cache_control`) : le long texte fixe (règles, catalogue) est facturé environ 10 fois moins cher à partir du 2e appel.
5. **Zod** (bibliothèque de schémas TypeScript) : 30 minutes suffisent.
6. **Évaluer un système à LLM** : un jeu de cas, un taux de réussite, et on compare les versions du prompt (section 7). C'est le cœur scientifique du chapitre IA du mémoire.

À lire en priorité : *Tool use*, *Structured outputs*, *Prompt caching*, *Prompt engineering overview* (docs.claude.com), et le README du SDK `@anthropic-ai/sdk` sur GitHub.

---

## 2. Ce que tu dois aller chercher

| Quoi | Où | Note |
|---|---|---|
| Une **clé d'API** | console.anthropic.com → API Keys | Ajoute 5 à 10 $ de crédit : largement assez pour toute la phase. Fixe une **limite de dépense** dans la console. |
| Le SDK | `pnpm add @anthropic-ai/sdk zod` | Dans `apps/service-ia` |
| Un **catalogue d'API publiques sans clé** | à écrire toi-même : `apps/service-ia/donnees/catalogue-api.json` | Exemples : Open-Meteo (météo), REST Countries (pays), JSONPlaceholder (faux utilisateurs et articles), Frankfurter (taux de change), le serveur local de la recette (127.0.0.1:4190). |

> **Sécurité** : la clé va dans `apps/service-ia/.env` (`ANTHROPIC_API_KEY=…`), et `.env` va dans `.gitignore` **avant** le premier commit. Ne la colle jamais dans le code ni dans le navigateur.

---

## 3. L'architecture (à mettre dans le mémoire)

```
 Éditeur (navigateur, :5173)                 Service IA (Node, :4300)                 API Claude
 ───────────────────────────                 ────────────────────────                 ──────────
 sélection + instruction ──POST /agent──────▶ 1. versImbrique déjà fait par l'éditeur
 + document imbriqué                          2. toolRunner (modèle + 3 outils) ──────▶ claude-sonnet-5-5
                                                 ├─ chercher_api   (catalogue local)
                                                 ├─ essayer_api    (vrai GET, forme du JSON)
                                                 └─ proposer_document (document complet)
                                              3. depuisImbrique + R1…R11
                                                 ├─ erreurs → renvoyées au modèle (≤ 3 fois)
                                                 └─ valide  → réponse
 remplacer-document (UN seul Annuler) ◀───────
 + résumé « ce que l'IA a fait »
```

**Choix à documenter (D191 et suivantes)** :
- **D191 — Le modèle rend le document imbriqué COMPLET, pas une liste de commandes.** Le format imbriqué n'a pas d'identifiants : c'est le format le plus simple à écrire pour un LLM (phase 4, D71). On réutilise `depuisImbrique` (validation complète, jamais d'exception) et `remplacer-document` (un seul Annuler). *Alternative* : des commandes `ajouter-noeud`… Elles demandent des identifiants et un ordre exact, avec plus d'erreurs. Elles seront utiles plus tard pour de très gros documents.
- **D192 — Le noyau reste le juge.** Le modèle n'est jamais cru : tout passe par les mêmes règles qu'une édition à la souris (D9).
- **D193 — Boucle de correction bornée** : au plus 3 essais. Les messages d'erreur du noyau (déjà en français) sont renvoyés tels quels.
- **D194 — L'agent teste les API avant de les utiliser** (`essayer_api`). Sans cela, il devinerait `extraire` (le chemin dans la réponse) et se tromperait souvent.
- **D195 — Le service est sans état** : l'éditeur envoie tout le document à chaque demande.

---

## 4. Étape par étape

### Étape 1 — Créer le service (½ journée)

```bash
cd apps && mkdir service-ia && cd service-ia
pnpm init
pnpm add @anthropic-ai/sdk zod hono @hono/node-server dotenv
pnpm add -D tsx
pnpm add @plateforme/noyau@workspace:* @plateforme/format-imbrique@workspace:*
echo "ANTHROPIC_API_KEY=sk-ant-..." > .env
echo ".env" >> ../../.gitignore
```

`package.json` : `"type": "module"`, script `"dev": "tsx watch src/serveur.ts"`. `tsx` est nécessaire parce que les paquets du monodépôt exportent leurs fichiers `.ts` directement. **Hono** est un mini-serveur HTTP, l'équivalent de FastAPI en TypeScript.

Premier fichier `src/serveur.ts` : une route `GET /sante` qui répond `{ ok: true }`, et le CORS ouvert à `http://localhost:5173`. Vérifie avec `curl localhost:4300/sante`.

### Étape 2 — Le premier appel au modèle (1 heure)

```ts
import Anthropic from '@anthropic-ai/sdk';
const client = new Anthropic(); // lit ANTHROPIC_API_KEY
const r = await client.messages.create({
  model: 'claude-sonnet-5-5',
  max_tokens: 2000,
  messages: [{ role: 'user', content: 'Dis bonjour en une phrase.' }],
});
console.log(r.content, r.usage);
```

Note `r.usage` : les jetons d'entrée et de sortie, ce que tu paies. Ce sera une colonne de tes mesures.

### Étape 3 — Le « manuel » du modèle : un catalogue COMPACT (1 journée, l'étape la plus importante)

Le schéma imbriqué publié fait **373 Ko** : c'est trop gros et trop bavard pour un prompt. Écris `src/manuel.ts`, qui **génère** à partir de `composantsDeBase` (paquet `@plateforme/noyau`) un texte court (environ 3 à 6 Ko) :

```
Texte — propriétés : contenu (texte, liaisons {{ }} permises), taille (petite|normale|grande), …
       enfants : aucun
Bouton — propriétés : libelle, variante (primaire|secondaire|…), auClic (actions) …
Conteneur — … repeterPour (expression → liste) … enfants : tous sauf Application
```

Ajoute à la main les règles de logique (reprends `docs/reference/` et les bilans des phases 18 à 21) :
- variables et requêtes : des nœuds `Variable` et `Requete` sous `Application` ;
- expressions : la syntaxe, `{{ }}`, l'échappement `\{{`, `element` et `index` seulement dans une répétition ;
- actions, une par ligne : `définir x = …`, `notifier …`, `appeler requete` ;
- une requête : `methode`, `adresse`, `corps`, `resultat`, `extraire` (avec `reponse`), `chargement`, `erreur` ;
- `auChargement` de la Page.

Ajoute enfin **2 exemples complets** (*few-shot*) : le document « api » de la recette d'export en est un excellent.

Ce texte est **fixe** : il est mis en cache (`cache_control`) et ne coûte presque rien à partir du 2e appel.

**Pourquoi générer le manuel plutôt que l'écrire** : si tu ajoutes un composant, le manuel suit tout seul, comme le schéma JSON (D58). C'est un bon argument pour le mémoire.

### Étape 4 — Les trois outils (1 journée)

```ts
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

const chercherApi = betaZodTool({
  name: 'chercher_api',
  description: "Cherche dans le catalogue d'API publiques celles qui correspondent à un besoin (météo, pays…).",
  inputSchema: z.object({ besoin: z.string() }),
  run: async ({ besoin }) => JSON.stringify(chercherDansCatalogue(besoin)),
});

const essayerApi = betaZodTool({
  name: 'essayer_api',
  description: "Fait un vrai GET sur une adresse et rend la FORME du JSON reçu (clés et types, 2 exemples par liste). À utiliser avant d'écrire « extraire ».",
  inputSchema: z.object({ adresse: z.string().url() }),
  run: async ({ adresse }) => resumerForme(await (await fetch(adresse)).json()),
});

const proposerDocument = betaZodTool({
  name: 'proposer_document',
  description: 'Rend le document imbriqué COMPLET modifié, et un résumé en français de ce qui a changé.',
  inputSchema: z.object({ document: z.unknown(), resume: z.string() }),
  run: async ({ document }) => {
    const r = depuisImbrique(document, catalogue);
    if (r.succes) { dernierValide = r; return 'VALIDE'; }
    return 'INVALIDE, corrige et propose à nouveau :\n' + r.erreurs.map((e) => `- ${e.code} : ${e.message}`).join('\n');
  },
});
```

**L'astuce** : c'est l'outil `proposer_document` qui valide. Si le document est invalide, le modèle reçoit les erreurs comme résultat d'outil et se corrige **tout seul** dans la même boucle. Compte les appels : au 3e échec, arrête et renvoie les erreurs à l'éditeur.

> **Sécurité d'`essayer_api`** : n'accepte que `https://` et les domaines du catalogue (plus `127.0.0.1:4190` en développement), sinon n'importe qui pourrait faire appeler ton serveur vers ton réseau local (une faille appelée SSRF). Limite la réponse à environ 200 Ko et le délai à 5 s.

### Étape 5 — La route `/agent` (½ journée)

```ts
const fin = await client.beta.messages.toolRunner({
  model: 'claude-sonnet-5-5',
  max_tokens: 16000,
  system: [{ type: 'text', text: MANUEL, cache_control: { type: 'ephemeral' } }],
  tools: [chercherApi, essayerApi, proposerDocument],
  messages: [{ role: 'user', content: messageUtilisateur(instruction, documentImbrique, cheminDuNoeud) }],
});
```

- Entrée (JSON) : `{ instruction, document /* imbriqué */, selection /* chemin du nœud, ex. "racine.enfants[0].enfants[2]" */ }`.
- Sortie : `{ succes, document?, resume, erreurs?, usage }`.
- Vérifie `fin.stop_reason` : `max_tokens` signifie une réponse coupée, donc un échec ; `refusal` signifie que le modèle a refusé.
- **Journalise** chaque demande dans `journal/AAAA-MM-JJ.jsonl` : instruction, nombre d'essais, durée, jetons, succès. Ce sont tes données pour le mémoire.

### Étape 6 — Le côté éditeur (1 journée)

- Un panneau « Assistant » : une zone de texte, « Envoyer », et le résumé de l'IA.
- Envoi : `versImbrique(document)`, plus le chemin du nœud sélectionné (la fonction qui calcule le chemin existe déjà dans `format-imbrique.ts`, vers la ligne 100).
- Réception : `depuisImbrique` **encore une fois** côté éditeur (ne jamais croire le réseau), puis `remplacer-document` : un seul Annuler.
- Pendant l'attente : un indicateur, et le bouton désactivé.

### Étape 7 — Évaluer (1 à 2 jours) : ce qui fait le chapitre du mémoire

Crée `apps/service-ia/eval/cas.json` avec **30 cas** : un document de départ, une sélection, une instruction, et ce qui doit être vrai à la fin. Exemples :

| Cas | Instruction | Vérification automatique |
|---|---|---|
| 1 | « affiche la température actuelle de Douala dans ce texte » | une Requete vers open-meteo, `appeler` dans `auChargement`, le texte contient `{{` |
| 2 | « remplis ce tableau avec la liste des pays d'Afrique » | `donnees` du Tableau = une variable remplie par une requête restcountries |
| 3 | « quand on clique, charge 10 utilisateurs dans la liste » | `auClic` contient `appeler`, et la liste a `repeterPour` |
| … | (10 faciles, 10 moyens, 10 difficiles) | |

Un script `eval/lancer.ts` exécute les 30 cas et produit un tableau : **taux de validité** (le document passe R1 à R11), **taux de réussite** (les vérifications du cas passent), **nombre moyen d'essais**, **jetons**, **coût**, **durée**. Lance-le **avec et sans** les exemples, **avec et sans** `essayer_api`, et en **Sonnet contre Opus** : ces comparaisons forment le tableau principal du chapitre.

Coût indicatif : 30 cas × environ 20 000 jetons ≈ 600 000 jetons ≈ **1 à 3 $** par passage avec Sonnet.

---

## 5. Les prompts qu'il te manque

### 5.1 Le prompt système (début de `MANUEL`)

```
Tu es l'assistant d'un éditeur low-code. Tu modifies un « document pivot » au format
imbriqué (JSON) qui décrit une application : pages, composants, variables, requêtes.

Règles absolues :
1. Tu ne réponds QUE par des appels d'outils. Ton dernier appel est toujours proposer_document.
2. Tu rends le document COMPLET. Tout ce que l'instruction ne demande pas de changer
   reste identique, au caractère près (propriétés, ordre des enfants, textes).
3. Tu n'utilises que les composants et propriétés du catalogue ci-dessous.
4. Avant d'écrire « extraire » pour une API, appelle essayer_api pour voir la vraie forme
   de la réponse. N'invente jamais un chemin.
5. Noms de variables et de requêtes : en minuscules, sans accents, parlants
   (temperatureDouala, listePays). Jamais « element » ni « index ».
6. Si proposer_document répond INVALIDE, lis chaque erreur, corrige uniquement ce qui
   est signalé et propose à nouveau.
7. Si l'instruction est impossible avec ce catalogue, propose le document inchangé et
   explique pourquoi dans « resume ».

« resume » : 1 à 3 phrases en français, pour un utilisateur non informaticien.

=== CATALOGUE DES COMPOSANTS ===
{généré par manuel.ts}

=== LOGIQUE : VARIABLES, EXPRESSIONS, ACTIONS, REQUÊTES ===
{règles des phases 18 à 21}

=== EXEMPLE 1 ===
{instruction, document avant (extrait), document après (extrait)}
```

### 5.2 Le message utilisateur (construit par `messageUtilisateur`)

```
Instruction : « {instruction} »
Composant sélectionné : {chemin} ({composant}, {propriétés principales})
Document actuel :
```json
{document imbriqué}
```
```

### 5.3 Le prompt de correction (inutile si `proposer_document` valide lui-même)

Le résultat d'outil `INVALIDE, corrige …` + la liste des erreurs suffit. N'ajoute **pas** de reproches (« tu t'es trompé ») : donne seulement des faits.

---

## 6. Pièges connus

- **Le modèle « réécrit » des parties non demandées** (il change un texte, remet des propriétés par défaut). Contre-mesure : la règle 2 du prompt, plus un test dans l'évaluation qui compare, par une différence d'arbres, les nœuds hors de la sélection.
- **Documents très gros** (plus de 50 nœuds) : la sortie devient longue et chère. Pour la v1, accepte-le ; plus tard, n'envoie que la page courante.
- **Réponse coupée** (`stop_reason == "max_tokens"`) : augmente `max_tokens` (jusqu'à 64 000 en streaming), sinon c'est un échec propre.
- **API qui exigent une clé** : hors du périmètre en v1. Le catalogue ne contient que des API sans clé.
- **CORS** : certaines API publiques refusent l'appel depuis le navigateur ; l'aperçu de l'éditeur échouera alors, même si le modèle est juste. Note-le dans le catalogue (`"cors": false`) et dis au modèle de les éviter.

---

## 7. Critères pour clore la phase

| N° | Objectif | Preuve attendue |
|---|---|---|
| O1 | Le service tourne, la clé n'est jamais dans le navigateur | `curl /sante` ; recherche de `sk-ant` dans `apps/editeur/dist` : aucun résultat |
| O2 | L'instruction « météo » fonctionne de bout en bout | Capture : avant / après, aperçu affichant la température |
| O3 | Tout résultat est validé par le noyau | Test : un document invalide forcé est refusé |
| O4 | Un seul Annuler annule tout | Test d'interface |
| O5 | Évaluation sur 30 cas | Tableau : validité, réussite, essais, coût (Sonnet contre Opus, avec ou sans `essayer_api`) |
| O6 | Aucune régression | 639 tests et plus, recettes vertes |

---

## Annexe A — Variante Python (si elle est imposée)

```bash
cd apps && mkdir service-ia-py && cd service-ia-py
uv init && uv add fastapi uvicorn anthropic python-dotenv httpx
uv run uvicorn main:app --reload --port 4300
```

- La boucle d'outils : `client.beta.messages.tool_runner(...)`, avec les outils déclarés par `@beta_tool`. C'est la même logique que l'étape 4.
- **La validation reste en TypeScript** : écris `apps/service-ia/valider.ts` (lit un JSON sur l'entrée standard, appelle `depuisImbrique`, écrit `{succes, erreurs}`), et appelle-le depuis Python avec `subprocess.run(["pnpm","exec","tsx","valider.ts"], input=json_doc, ...)`. Ne réécris **jamais** R1 à R11 en Python : deux versions des règles finiraient par diverger.
- Coût : deux langages à maintenir. C'est pourquoi la variante TypeScript est recommandée.
