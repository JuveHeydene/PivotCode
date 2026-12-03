# Phase 22, étape 1 : créer le service `apps/service-ia`

> **Date :** 03/12/2026 · **Statut : terminée ✅**

L'objectif : un petit serveur HTTP en TypeScript, entre l'éditeur et le modèle. À ce stade, il répond seulement `GET /sante`.

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── package.json        @plateforme/service-ia ; scripts dev, start, test, typecheck
├── tsconfig.json       mêmes réglages stricts que les autres paquets, + types Node
├── src/
│   ├── config.ts       lireConfig(env) : port, adresse d'écoute, origines CORS, Ollama, modèle
│   ├── app.ts          creerApp(config) : l'application Hono (CORS + GET /sante)
│   └── serveur.ts      point d'entrée : lit la config, crée l'app, ouvre le port
└── test/
    └── sante.test.ts   4 tests
```

**Dépendances**

| Paquet | Rôle |
|---|---|
| `hono` + `@hono/node-server` | mini-serveur HTTP (l'équivalent de FastAPI en TypeScript) |
| `ollama` | client officiel de l'API d'Ollama (utilisé à l'étape 2) |
| `zod` | validation des corps de requête (étapes 5 et suivantes) |
| `@plateforme/noyau`, `@plateforme/format-imbrique` | le catalogue, `depuisImbrique` et `versImbrique` |
| `tsx` (dev) | exécute directement le TypeScript : les paquets du monodépôt exportent des `.ts` sans extension dans leurs imports, ce que Node seul ne sait pas lire |
| `vitest`, `typescript`, `@types/node` (dev) | tests et typage |

**Configuration** (variables d'environnement, toutes facultatives, sans aucun secret)

| Variable | Défaut | Sens |
|---|---|---|
| `PORT` | `4300` | port du service |
| `HOTE` | `127.0.0.1` | adresse d'écoute |
| `ORIGINES` | `http://localhost:5173,http://127.0.0.1:5173` | qui a le droit d'appeler le service depuis un navigateur |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | serveur Ollama |
| `MODELE` | `qwen3-vl:8b` (devenu `qwen3-vl:8b-instruct` à l'étape 2, décision D22-2a) | modèle par défaut |

## 2. Comment l'utiliser

```bash
cd apps/service-ia
pnpm dev                       # serveur avec rechargement automatique
curl localhost:4300/sante      # → {"ok":true,"service":"service-ia","modele":"qwen3-vl:8b"}
pnpm test                      # 4 tests
pnpm typecheck
```
`pnpm test` à la racine du monodépôt inclut aussi ce paquet (`pnpm -r test`).

## 3. Vérifications faites

- `pnpm test` : **4 tests réussis** (réponse de `/sante`, CORS accepté pour l'éditeur, CORS refusé pour une autre origine, valeurs par défaut de la configuration, lecture des variables).
- `pnpm typecheck` : aucune erreur.
- Serveur réel : `curl localhost:4300/sante` répond `{"ok":true,…}`, et l'en-tête `access-control-allow-origin: http://localhost:5173` est présent quand l'origine est l'éditeur.

## 4. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D22-1a | **Pas de `.env` ni de `dotenv`**, contrairement au guide d'origine | Le modèle est local : il n'y a aucune clé secrète. Les quelques réglages passent par des variables d'environnement facultatives |
| D22-1b | Séparer `creerApp` (dans `app.ts`) du démarrage (dans `serveur.ts`) | Les tests appellent `app.request('/sante')` **sans ouvrir de port** : c'est plus rapide, et il n'y a pas de conflit de port |
| D22-1c | `lireConfig(env)` prend l'environnement **en paramètre** | C'est une fonction pure, testable sans modifier `process.env` (même idée que les « ports injectés » du noyau) |
| D22-1d | Écoute sur **`127.0.0.1`** par défaut | Le service n'est pas joignable depuis le réseau : seul l'éditeur de cet ordinateur peut l'appeler |
| D22-1e | CORS limité à l'origine de l'éditeur | Une autre page web ouverte dans le navigateur ne peut pas utiliser le service (un test le vérifie) |

## 5. Les blocages rencontrés

- **Avertissement pnpm « Ignored build scripts: esbuild ».** pnpm 12 n'exécute plus les scripts d'installation sans autorisation. Sans conséquence ici : `tsx` fonctionne (le binaire d'esbuild arrive par un paquet propre à la plateforme). Si un jour `tsx` se plaint d'esbuild : `pnpm approve-builds`.
- Aucun autre blocage.

## 6. Étape suivante

**Étape 2 : le premier appel au modèle** depuis le service (`num_ctx: 32768`), et `/sante` qui indiquera aussi si le modèle est disponible. Elle demande que l'étape 0 soit finie (la mise à jour d'Ollama, puis `qwen3-vl:8b`).
