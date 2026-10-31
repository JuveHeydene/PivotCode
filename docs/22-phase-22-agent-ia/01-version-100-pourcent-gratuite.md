# Phases 22 et 23 — La version 100 % gratuite, avec des modèles locaux

> **Décision de l'auteur (31/10/2026)** : aucune API payante. Les modèles sont **téléchargés et exécutés sur la machine**. Ce fichier **remplace** les parties « Claude » des deux guides ([README de la phase 22](README.md), [README de la phase 23](../23-phase-23-image-vers-modele/README.md)). Tout le reste de ces guides reste valable : architecture, manuel compact, validation par le noyau, boucle de correction, évaluation, pièges.

---

## 1. Ta machine (mesurée le 31/10/2026)

| Élément | Valeur | Conséquence |
|---|---|---|
| GPU | NVIDIA RTX A5000 Laptop, **16 Go de VRAM** | Modèles de **7 à 14 milliards** de paramètres (quantifiés en 4 bits) entièrement sur le GPU, donc rapides |
| RAM | 62 Go | Un modèle plus gros peut déborder du GPU sur la RAM : ça marche, mais 5 à 10 fois plus lentement |
| Ollama | **0.16.2, déjà installé** | Rien à installer pour exécuter les modèles |
| Disque `/home` | **14 Go libres seulement** | ⚠️ Un modèle pèse 5 à 10 Go. Libère de la place : `ollama rm llama3` (4,7 Go, inutile ici) ; l'affinage de la partie C demandera environ 40 Go. |

---

## 2. « TypeScript pour l'IA ? Comment ? » : le point clé

**Le modèle ne tourne pas « en Python ».** Il tourne dans **Ollama**, un programme (écrit en Go et C++, sur la base de llama.cpp) qui charge le modèle sur ton GPU et ouvre un **serveur HTTP** sur `http://127.0.0.1:11434`.

N'importe quel langage parle à ce serveur avec des requêtes HTTP, comme ton éditeur parle déjà aux API publiques en phase 21 :

```
 Éditeur (navigateur) ──HTTP──▶ apps/service-ia (TypeScript, Node) ──HTTP──▶ Ollama :11434 ──▶ GPU
                                  │ importe depuisImbrique + R1…R11
                                  └ c'est LUI qui valide
```

Python n'est indispensable que pour **entraîner** un modèle (partie C du guide 23), car les bibliothèques d'entraînement (PyTorch, Unsloth) sont en Python. Pour **utiliser** un modèle, TypeScript suffit, et il te permet de réutiliser ta validation telle quelle.

Essaie tout de suite :
```bash
ollama pull qwen3-vl:8b
curl http://127.0.0.1:11434/api/chat -d '{"model":"qwen3-vl:8b","messages":[{"role":"user","content":"Dis bonjour"}],"stream":false}'
```
Ce `curl` est exactement ce que fera ton code TypeScript.

---

## 3. Quels modèles télécharger

Un seul modèle peut faire **les deux phases** : un modèle de vision-langage récent sait aussi lire du texte, appeler des outils et produire du JSON.

| Rôle | Modèle (Ollama) | Taille | Pourquoi |
|---|---|---|---|
| **Principal (phases 22 et 23)** | **`qwen3-vl:8b`** | ~6 Go | Vision, appels d'outils, JSON, multilingue ; tient sur le GPU avec un grand contexte |
| Comparaison pour le mémoire | `gemma3:12b` | ~8 Go | Une autre famille (Google), avec vision ; utile pour le tableau comparatif |
| Base d'affinage (partie C) | `qwen2.5vl:7b` | ~6 Go | Le VLM le mieux pris en charge par les outils d'affinage (Unsloth) |
| Agent texte seul, si le VLM est trop faible pour la phase 22 | `qwen3:14b` | ~9 Go | Meilleur raisonnement et meilleurs appels d'outils que le 8B |

Si un nom n'existe pas ou a changé, cherche-le sur **ollama.com/library**. Vérifie que le modèle est bien sur le GPU avec `ollama ps` : la colonne PROCESSOR doit indiquer « 100% GPU ».

**À dire honnêtement dans le mémoire** : un modèle local de 8B est **nettement moins fort** qu'un grand modèle commercial. C'est justement pour cela que ton architecture (manuel compact, validation par le noyau, boucle de correction) compte autant : elle compense la faiblesse du modèle. C'est un très bon argument de recherche : « l'architecture rend un petit modèle gratuit utilisable ».

---

## 4. Ce qui change dans le code

### 4.1 L'installation (au lieu de `@anthropic-ai/sdk`)

```bash
cd apps/service-ia
pnpm add ollama zod hono @hono/node-server
pnpm add -D tsx
```
Pas de `.env` ni de clé : rien de secret.

### 4.2 Le premier appel

```ts
import { Ollama } from 'ollama';
const ia = new Ollama({ host: 'http://127.0.0.1:11434' });

const r = await ia.chat({
  model: 'qwen3-vl:8b',
  messages: [{ role: 'user', content: 'Dis bonjour en une phrase.' }],
  options: { num_ctx: 32768, temperature: 0.2 },
});
console.log(r.message.content, r.prompt_eval_count, r.eval_count); // jetons d'entrée et de sortie
```

> ⚠️ **Le piège n° 1 : `num_ctx`.** Par défaut, Ollama utilise un contexte court. Le manuel et le document seraient alors **coupés en silence**, et le modèle répondrait n'importe quoi. Mets toujours `num_ctx` (32 768 tient sur 16 Go avec un 8B). Fixe-le une fois pour toutes dans le service.

### 4.3 Un workflow plutôt qu'un agent libre (changement important pour la phase 22)

Un modèle de 8B se perd facilement dans une boucle d'outils libre. On découpe donc le travail en **étapes fixes**, chacune simple ; c'est **ton code** qui enchaîne les étapes :

```
 Étape 1 (modèle) : « Quelle API du catalogue répond à cette instruction ? »
                    → JSON { "api": "open-meteo", "parametres": { "ville": "Douala" } }
 Étape 2 (CODE)   : construire l'adresse, faire le vrai GET, résumer la FORME du JSON reçu
 Étape 3 (modèle) : « Voici l'instruction, le document, la forme de la réponse :
                     rends le document complet modifié » → JSON (document imbriqué)
 Étape 4 (CODE)   : depuisImbrique + R1…R11 → si erreurs, on les renvoie à l'étape 3 (≤ 3 fois)
```

**Décision à documenter (D191 bis)** : « workflow à étapes fixes plutôt qu'agent autonome, parce que le modèle local est petit ». Tu pourras mesurer les deux : c'est une expérience intéressante pour le mémoire.

Le JSON garanti : Ollama accepte `format`, soit `'json'`, soit un **schéma JSON** que la sortie respecte alors obligatoirement :

```ts
const choix = await ia.chat({
  model: 'qwen3-vl:8b',
  messages: [{ role: 'system', content: PROMPT_CHOIX_API }, { role: 'user', content: instruction }],
  format: { type: 'object', properties: { api: { type: 'string', enum: IDS_DU_CATALOGUE }, parametres: { type: 'object' } }, required: ['api', 'parametres'] },
  options: { num_ctx: 32768, temperature: 0 },
});
const { api, parametres } = JSON.parse(choix.message.content);
```

- Étape 1 : petit schéma (ci-dessus), donc très fiable.
- Étape 3 : `format: 'json'` seulement. Le schéma imbriqué publié fait 373 Ko, trop gros pour contraindre la génération. La forme exacte est vérifiée **après**, par `depuisImbrique`.

### 4.4 La vision (phase 23)

Les images passent en **base64**, dans le champ `images` du message :

```ts
const r = await ia.chat({
  model: 'qwen3-vl:8b',
  messages: [
    { role: 'system', content: MANUEL + CONSIGNES_VISION },
    { role: 'user', content: `Reproduis cette interface (${l}×${h} px).`, images: [base64] },
  ],
  format: 'json',
  options: { num_ctx: 32768, temperature: 0.1 },
});
```

Pour la correction, ajoute à `messages` la réponse du modèle (`r.message`), puis `{ role: 'user', content: 'INVALIDE :\n- …erreurs…\nCorrige et rends le document complet.' }`, et rappelle `chat`.

Redimensionne l'image (bord le plus long ≤ 1024 px avec `sharp`) : les petits modèles voient mieux une image de taille modérée, et c'est plus rapide.

### 4.5 Le manuel : encore plus court, avec plus d'exemples

Un petit modèle lit mal un long texte de règles, et imite bien des exemples. Pour le manuel :
- garde **seulement** les composants courants (environ 15) dans un premier temps ;
- mets **3 à 5 exemples** complets, courts, très proches de la tâche ;
- écris les règles en **liste numérotée courte** (les prompts des guides sont valables ; raccourcis-les) ;
- `temperature` basse (0 à 0,2) : on veut de la régularité, pas de la créativité.

Comme le manuel est fixe, Ollama garde son calcul en mémoire entre deux appels, tant que le modèle reste chargé. Le 2e appel démarre donc plus vite.

---

## 5. L'entraînement devient intéressant (et il est gratuit chez toi)

Avec un modèle commercial, l'affinage était facultatif. **Avec un modèle local, c'est le levier le plus fort** : un 7B affiné sur *tes* documents peut dépasser un 8B non affiné sur ta tâche précise.

Mais l'ordre ne change pas : **d'abord** la partie A (prompt + validation) et la partie B (mesures) du guide 23. Elles te donnent la ligne de base. **Ensuite** l'affinage, mesuré sur le même jeu de test.

Avec 16 Go de VRAM, c'est faisable en **QLoRA avec Unsloth** :

```bash
mkdir -p ~/ia-entrainement && cd ~/ia-entrainement   # HORS du dépôt (poids et données lourds)
curl -LsSf https://astral.sh/uv/install.sh | sh        # gestionnaire Python
uv init && uv add unsloth datasets pillow               # installe aussi PyTorch avec CUDA
```

| Réglage de départ | Valeur | Pourquoi |
|---|---|---|
| Modèle | `unsloth/Qwen2.5-VL-7B-Instruct-bnb-4bit` (Hugging Face) | Déjà quantifié en 4 bits, donc tient en 16 Go |
| LoRA | r = 16, alpha = 16 | Le point de départ habituel |
| Lot | 1, accumulation des gradients 8 | La VRAM est limitée |
| Images | ≤ 768 px | Limite la mémoire |
| Taux d'apprentissage, époques | 2e-4, 1 à 2 | Au-delà, il risque d'apprendre par cœur |
| Données | 2 000 à 5 000 couples (image, document), fabriqués par ta recette Playwright (guide 23, B1) | Rien à annoter à la main |
| Durée | Quelques heures à une nuit | Laisse le portable branché, et surveille sa température |

Pars du **notebook officiel Unsloth « Qwen2.5-VL (vision) »** (sur github.com/unslothai/notebooks) et remplace seulement le chargement des données.

**Après l'entraînement**, deux façons de servir le modèle :
1. **Export GGUF vers Ollama** (Unsloth sait exporter : `save_pretrained_gguf`). Ensuite, `ollama create mon-pivot -f Modelfile`, et ton service TypeScript n'a qu'à changer le **nom du modèle**. Pour les modèles de vision, l'export doit inclure la partie « image » (le projecteur, *mmproj*). Si l'export ne fonctionne pas pour ton modèle, utilise l'option 2.
2. **Un petit serveur Python** (FastAPI + `transformers` + l'adaptateur LoRA, chargé en 4 bits), qui expose la même forme de requête. Le service TypeScript l'appelle à la place d'Ollama.

Dans les deux cas, la validation par le noyau reste dans le service TypeScript et ne change pas.

---

## 6. Ton plan, dans l'ordre

1. `ollama rm llama3`, puis `ollama pull qwen3-vl:8b`, puis le `curl` de la section 2. **(10 min)**
2. Le service TypeScript avec `/sante`, puis le premier `chat` (4.2). **(½ jour)**
3. Le manuel compact, généré depuis `composantsDeBase`, plus 3 exemples. **(1 jour)**
4. Phase 22 : le workflow en 4 étapes (4.3), puis le panneau de l'éditeur. **(2 jours)**
5. Phase 23 : la route vision (4.4), puis le bouton « Depuis une image… ». **(1 jour)**
6. Le jeu de test automatique avec Playwright, et les mesures (guide 23, partie B). **(2 jours)**
7. Comparer `qwen3-vl:8b` et `gemma3:12b` : premier tableau du mémoire.
8. Affinage QLoRA (section 5), puis la même mesure : second tableau du mémoire.

À apprendre, par ordre d'utilité : l'API d'Ollama (`/api/chat` : `messages`, `images`, `format`, `tools`, `options`) dans la documentation sur github.com/ollama/ollama ; la notion de quantification (Q4, Q8) ; la notion de contexte (`num_ctx`) ; puis, pour la partie 5 seulement, LoRA et QLoRA et le notebook Unsloth.
