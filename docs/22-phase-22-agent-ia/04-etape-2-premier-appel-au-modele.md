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
| `ecritureMs`, `autreMs`, `horlogeMs` | découpage complet du temps, ajouté après l'enquête de l'annexe A |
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
2. **Un appel de 41 s pour 21 jetons**, juste après le changement de modèle : **cause non trouvée, mais l'outil de diagnostic manquant a été ajouté.** L'enquête détaillée est dans l'annexe A, en bas du document.

## Annexe A : enquête sur l'appel de 41 s (refaite le 03/12/2026 après-midi)

Une première version de ce document disait : « la cause la plus probable : l'ancien modèle "thinking" occupait encore la carte graphique ». **C'était une supposition, pas une vérification.** Voici l'enquête refaite, méthodiquement.

### A.1 Les faits (relus dans le journal de la session)

| Mesure | Appel de 41 s | Appel normal |
|---|---|---|
| `dureeMs` (compté par Ollama) | **41 261** | ≈ 400 |
| `chargementMs` | **1** | 1 |
| `jetonsParSeconde` | 62 | 62 |
| `lectureMs` | *(n'existait pas encore)* | ≈ 15 |

Ce que ça prouve :
- **Ce n'était pas un chargement** (1 ms) : le modèle était déjà sur le GPU, chargé par l'appel « Bonjour » juste avant.
- **Ce n'était pas l'écriture** : 21 jetons à 62 jetons/s, ça fait environ 0,34 s.
- Il reste **≈ 40,9 s** dans la lecture de l'entrée ou « ailleurs ». Impossible de trancher, **parce que la mesure qui l'aurait dit n'existait pas.**

### A.2 Les hypothèses, testées une par une

| # | Hypothèse | Expérience | Résultat |
|---|---|---|---|
| H1 | Le modèle n'était pas chaud | Modèle déchargé, puis « Bonjour », puis 3 appels JSON (comme le jour J) | 4,7 s (dont 4,4 s de chargement), puis **0,39 à 0,48 s**. **Non reproduit** |
| H2 | L'ancien modèle « thinking » occupait encore le GPU | `qwen3-vl:8b` chargé et gardé (`keep_alive: 10m`), puis appels à `-instruct` | Ollama décharge l'un et charge l'autre proprement (un seul modèle dans `ollama ps`, 11 Go de VRAM). Le changement coûte **5,6 s, comptées dans `chargementMs`**, puis 0,44 s. **Réfutée** : un changement de modèle se voit dans `chargementMs`, pas ailleurs |
| H3 | Le téléchargement (`ollama pull`) n'était pas fini et vérifiait l'empreinte SHA-256 des 6 Go | Un `pull` lancé en parallèle de 3 appels | Appels à 0,39–0,44 s. **Non reproduit**, mais l'expérience est imparfaite : un re-`pull` d'un modèle déjà présent finit en 2 s et ne refait pas toute la vérification |

**Une erreur trouvée dans ma propre vérification.** Le jour J, la commande `pgrep -f "ollama pull"` avait répondu « pull encore actif ». Or `pgrep -f` cherche le texte dans la ligne de commande de **tous** les processus, y compris le terminal qui lance `pgrep`, dont la commande contient elle-même « ollama pull ». Elle se trouve donc **elle-même** : pendant H3, elle affiche encore « actif » alors que le pull est fini. Ce « pull encore actif » était donc très probablement un **faux positif**, et H3 perd son principal indice. (Une commande correcte : `pgrep -x ollama -a | grep pull`, ou `ps -C ollama -o args | grep pull`.)

### A.3 Conclusion

**Cause non déterminée**, et elle ne peut plus l'être : il manquait des mesures. Plutôt que de garder une supposition, **c'est l'instrument de mesure qui a été corrigé**, pour que la prochaine anomalie s'explique d'elle-même.

### A.4 Ce qui a été implémenté : le temps de chaque appel, découpé

`Modele.discuter` rend maintenant trois mesures de plus (dans `src/modele.ts`) :

| Mesure | Calcul | Ce qu'elle révèle |
|---|---|---|
| `ecritureMs` | `eval_duration` | temps d'écriture de la réponse |
| `autreMs` | `total − chargement − lecture − écriture` | le temps qu'Ollama compte mais **qu'aucune étape n'explique**. Normalement ≈ 0 |
| `horlogeMs` | `performance.now()` avant et après l'appel, **côté service** | ce qu'Ollama ne compte **pas** : attente dans sa file (une autre requête en cours), réseau |

Comment lire une anomalie la prochaine fois :
- un gros `lectureMs` : le modèle a été lent à lire l'entrée (GPU ralenti, partagé, ou bridé) ;
- un gros `autreMs` : le temps est perdu **dans Ollama**, hors des étapes connues ;
- `horlogeMs` beaucoup plus grand que `dureeMs` : le temps est perdu **avant** qu'Ollama commence (file d'attente).

Vérifié en réel : `1 + 27 + 353 + 3 = 384 ms` (= `dureeMs`), et `horlogeMs` = 388 ms. Tout le temps est expliqué. Le test unitaire vérifie le calcul avec le faux client : `2000 − 500 − 100 − 1000 = 400 ms` d'« autre ».

### A.5 Ce qu'on retient pour l'évaluation (étape 8)

- **Un appel de chauffe** avant chaque série de mesures, non compté.
- Un seul modèle par série.
- Répéter chaque mesure (par exemple 5 fois) et donner la **médiane** : elle n'est pas faussée par un appel aberrant comme celui de 41 s, alors que la moyenne le serait.
- Garder les valeurs aberrantes dans le journal, avec leur découpage, au lieu de les effacer.

## 5. Ménage facultatif

`ollama rm qwen3-vl:8b` libère 6,2 Go, si tu ne veux pas comparer avec ou sans réflexion. Sinon, garde-le pour l'étape 8.

## 6. Étape suivante

**Étape 3 : le manuel**, `src/manuel.ts`. C'est un texte court, **généré** depuis `composantsDeBase`, plus les règles de logique et 2 ou 3 exemples complets. C'est l'étape la plus importante pour la qualité des réponses.
