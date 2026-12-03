# Phase 22, étape 2 : le premier appel au modèle

> **Date :** 03/12/2026 · **Statut : terminée ✅**

L'objectif : le service appelle le modèle local avec les bons réglages, fixés une fois pour toutes, et il **mesure** chaque appel. `/sante` dit aussi si le modèle est prêt.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── src/
│   ├── modele.ts     ← NOUVEAU : la classe Modele (discuter, etat) et le type ClientOllama
│   ├── essai.ts      ← NOUVEAU : `pnpm essai "question"` pour essayer et mesurer depuis le terminal
│   ├── config.ts     + numCtx (NUM_CTX, 32 768 par défaut) ; modèle par défaut : qwen3-vl:8b-instruct
│   ├── app.ts        /sante indique maintenant l'état d'Ollama et du modèle
│   └── serveur.ts    crée le vrai client Ollama et le passe à l'app
└── test/
    ├── outils.ts         ← NOUVEAU : fauxOllama(), un faux client pour les tests
    ├── modele.test.ts    ← NOUVEAU : 4 tests
    └── sante.test.ts     6 tests (au lieu de 4)
```

### `Modele.discuter(appel)`

Entrée : `{ messages, format?, temperature? }`. Sortie : `{ texte, mesures }`.

Chaque appel envoie **toujours** :

| Réglage | Valeur | Pourquoi |
|---|---|---|
| `options.num_ctx` | 32 768 | Le piège n° 1 : sans lui, le contexte est court, et le manuel et le document sont **coupés en silence** |
| `think` | `false` | Pas de réflexion cachée (voir §3) |
| `stream` | `false` | La réponse sera validée **en entier** par le noyau : inutile de la recevoir morceau par morceau |
| `keep_alive` | `10m` | Le modèle reste sur le GPU 10 minutes, ce qui évite de le recharger à chaque appel (6 à 7 s) |
| `options.temperature` | 0,2 par défaut | Des réponses stables, mais pas figées |
| `format` | seulement s'il est demandé | `'json'`, ou un schéma JSON (utilisé à l'étape 5 pour le choix de l'API) |

### Les mesures (les colonnes du futur tableau du mémoire)

| Mesure | Sens |
|---|---|
| `jetonsEntree`, `jetonsSortie` | taille de la consigne et de la réponse, en jetons |
| `dureeMs` | durée totale |
| `chargementMs` | chargement du modèle sur le GPU (≈ 0 s'il est déjà chargé) |
| `lectureMs` | temps de lecture de l'entrée : il grandira avec le manuel et le document |
| `jetonsParSeconde` | vitesse d'écriture |
| `coupee` | `done_reason === 'length'` : réponse tronquée, donc **un échec** à compter |
| `reflexionCaracteres` | longueur d'une éventuelle réflexion cachée (doit rester à 0) |

### `GET /sante`

```json
{ "ok": true, "service": "service-ia", "pret": true,
  "ollama": { "joignable": true, "version": "0.40.19", "modele": "qwen3-vl:8b-instruct", "disponible": true } }
```
`ok` = le service est en vie. `pret` = Ollama répond **et** le modèle est téléchargé. Si Ollama est arrêté, le service répond quand même (`ok: true`, `pret: false`, avec le message d'erreur) : `etat()` ne lève jamais d'exception.

## 2. Vérifications faites

- `pnpm test` : **10 tests réussis**. Ils utilisent le faux client : aucun test ne demande de GPU, et ils durent 0,3 s.
- `pnpm typecheck` : aucune erreur.
- En réel, `curl localhost:4300/sante` donne `pret: true` (la sortie ci-dessus).
- En réel, `pnpm essai "…"` :

| Question | Réponse | Jetons (entrée / sortie) | Durée |
|---|---|---|---|
| « Dis bonjour en une phrase. » (1er appel, modèle à charger) | « Bonjour ! Je suis ravi de vous rencontrer. » | 15 / 11 | 6,8 s, dont 6,6 s de chargement |
| « Réponds uniquement par un objet JSON avec les clés nom et ville… » (modèle déjà chargé, 3 essais) | `{ "nom": "Awa Mba", "ville": "Douala" }` | 33 / 23 à 26 | **0,4 à 0,5 s** |

Vitesse d'écriture : **62 à 66 jetons par seconde**, à 100 % sur le GPU (10 Go de VRAM avec un contexte de 32 768 jetons).

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D22-2a | **Modèle par défaut : `qwen3-vl:8b-instruct`**, et non `qwen3-vl:8b` comme dans le guide | `qwen3-vl:8b` est la variante **« thinking »** (`ollama show` affiche `renderer qwen3-vl-thinking`, avec la réflexion activée par défaut). Elle écrit une longue réflexion cachée avant chaque réponse, et `think: false` **ne l'arrête pas** : 1 832 jetons et 36 s pour « Bonjour ! », contre 11 jetons et moins d'une seconde avec `-instruct`. Pour produire des documents complets, la réflexion coûterait des minutes. Elle pourra être **comparée** dans l'évaluation (étape 8) : « avec ou sans réflexion » est une vraie question de mémoire |
| D22-2b | Tous les réglages sensibles sont dans `Modele`, à **un seul endroit** | Impossible d'oublier `num_ctx` dans un appel |
| D22-2c | Un type `ClientOllama` minimal (`chat`, `list`, `version`) au lieu de la classe `Ollama` | Les tests passent un faux client : ils sont rapides, se répètent à l'identique, et tournent sans GPU. Même idée que les « ports » du noyau |
| D22-2d | Mesurer **chaque** appel dès maintenant | Ce sont les données du chapitre d'évaluation. Elles seront écrites dans le journal à l'étape 6 |
| D22-2e | Pas de route HTTP « chat libre » | Le service n'expose que ce dont l'éditeur a besoin (`/agent`, à l'étape 5). Pour essayer, il y a le script `pnpm essai` |

## 4. Les blocages rencontrés

1. **La réflexion cachée qu'on ne peut pas couper**, sur `qwen3-vl:8b`. Résolu par D22-2a : téléchargement de `qwen3-vl:8b-instruct` (6,2 Go, sur `/data`). J'ai vérifié avant que l'étiquette existe dans le registre d'Ollama (`8b-instruct`, `8b-thinking`).
2. **Un appel de 41 s pour 21 jetons**, juste après le changement de modèle. Il n'a pas pu être reproduit : les 3 appels suivants ont pris 0,4 à 0,5 s. La cause la plus probable : l'ancien modèle « thinking » occupait encore la carte graphique au moment du changement. C'est à retenir pour l'évaluation : **ne pas mélanger deux modèles dans une même série de mesures**, et faire un appel « à vide » pour charger le modèle avant de mesurer.

## 5. Ménage facultatif

`ollama rm qwen3-vl:8b` libère 6,2 Go, si tu ne veux pas comparer avec ou sans réflexion. Sinon, garde-le pour l'étape 8.

## 6. Étape suivante

**Étape 3 : le manuel**, `src/manuel.ts`. C'est un texte court, **généré** depuis `composantsDeBase`, plus les règles de logique et 2 ou 3 exemples complets. C'est l'étape la plus importante pour la qualité des réponses.
