# Phase 22, étape 0 : préparer la machine

> **Date :** 03/12/2026 · **Statut : terminée ✅**

L'objectif : Ollama range ses modèles sur une partition qui a de la place, puis `qwen3-vl:8b` est téléchargé, répond et tourne entièrement sur le GPU.

---

## 1. Ce qu'on a constaté (état des disques)

| Partition | Monté sur | Taille | Libre | Remarque |
|---|---|---|---|---|
| nvme0n1p7 | `/` | 110 Go | 51 Go | système, **et anciens modèles Ollama** (`/usr/share/ollama/.ollama/models`) |
| nvme0n1p10 | `/data` | 103 Go | 65 Go → 59 Go | partition de données (Docker y est déjà) |
| nvme0n1p9 | `/home` | 71 Go | 6 Go | presque pleine (dont environ 18 Go de caches dans `~/.cache`) |
| nvme0n1p3 et p4 | (non montées) | 462 Go et 189 Go | – | NTFS (Windows) : on ne les utilise pas (lentes sous Linux, problèmes de droits) |

**Correction du guide.** La section « Ta machine » de [01-version-100-pourcent-gratuite.md](01-version-100-pourcent-gratuite.md) parlait de « 14 Go libres sur `/home` » comme limite pour les modèles. C'était faux. Ollama tourne en **service système** (utilisateur `ollama`), donc ses modèles n'ont jamais été sur `/home`.

## 2. Ce qui a été fait

1. **Les modèles déplacés sur `/data`**
   ```bash
   sudo mkdir -p /data/ollama/models
   sudo rsync -a /usr/share/ollama/.ollama/models/ /data/ollama/models/
   sudo chown -R ollama:ollama /data/ollama
   ```
2. **Le service configuré par un fichier « drop-in »** (un complément qui ne touche pas au fichier principal du service) : `/etc/systemd/system/ollama.service.d/modeles.conf`
   ```ini
   [Service]
   Environment="OLLAMA_MODELS=/data/ollama/models"
   ```
   puis `sudo systemctl daemon-reload && sudo systemctl restart ollama`.
3. **Vérification.** `ollama list` affiche bien les 3 anciens modèles (`granite3.3:2b`, `nomic-embed-text`, `llama3`), et le processus `ollama serve` a bien `OLLAMA_MODELS=/data/ollama/models`.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D22-0a | Modèles Ollama sur **`/data`**, par `OLLAMA_MODELS` dans un drop-in systemd | C'est la plus grande partition libre (65 Go), elle est séparée du système, et un drop-in survit aux mises à jour d'Ollama (le script d'installation réécrit `ollama.service`, mais pas `ollama.service.d/`) |
| D22-0b | **Garder** `OLLAMA_HOST=0.0.0.0` (confirmé par l'auteur le 03/12/2026) | Il existait déjà un drop-in `host.conf` (`OLLAMA_HOST=0.0.0.0:11434`, posé en août 2026). Il sert peut-être à un conteneur Docker ou à un autre outil. Le restreindre à `127.0.0.1` est **plus sûr** (sinon, toute machine du même réseau peut utiliser le GPU), mais c'est à décider en connaissance de cause. Commande, si tu le veux : `sudo sed -i 's/0.0.0.0/127.0.0.1/' /etc/systemd/system/ollama.service.d/host.conf && sudo systemctl daemon-reload && sudo systemctl restart ollama` |
| D22-0c | L'ancienne copie des modèles (6 Go sur `/`) et `llama3` sont **gardés pour l'instant** | La suppression demande une confirmation explicite. Voir §5 |

## 4. Les blocages rencontrés

### Blocage 1 : le premier fichier drop-in était vide

`echo MOT_DE_PASSE | sudo -S tee fichier` : `sudo -S` lit le mot de passe **sur l'entrée standard**, donc il a « mangé » le contenu destiné à `tee`, et le fichier a été créé vide. **Correction :** écrire le fichier avec `sudo sh -c 'printf … > fichier'`. Leçon : avec `sudo -S`, l'entrée standard est réservée au mot de passe.

### Blocage 2 : `qwen3-vl:8b` exige un Ollama plus récent (**résolu**)

```
Error: pull model manifest: 412:
The model you are attempting to pull requires a newer version of Ollama.
```
La version installée est la **0.16.2**. Le script d'installation officiel (`https://ollama.com/install.sh`) a été lu : il remplace le programme dans `/usr/local`, réécrit `ollama.service` (sans toucher aux drop-ins, donc nos réglages restent), puis redémarre le service. Il a besoin de `zstd` (présent, via miniconda).

Le lancement en administrateur par l'assistant a été **refusé par le garde-fou de sécurité** de Claude Code. **À faire par toi, dans un terminal :**
```bash
curl -fsSL https://ollama.com/install.sh | sh
ollama --version                    # doit être > 0.16.2
systemctl show ollama -p Environment   # doit toujours contenir OLLAMA_MODELS=/data/ollama/models
ollama pull qwen3-vl:8b
```

**Résolu par l'auteur** : `curl -fsSL https://ollama.com/install.sh | sh`. Ollama est passé de **0.16.2 à 0.40.19**, et le drop-in `modeles.conf` a bien survécu (le serveur redémarré lit toujours `OLLAMA_MODELS=/data/ollama/models`). Puis `ollama pull qwen3-vl:8b` (6,2 Go, sur `/data`).

## 5. Vérifications finales

| Vérification | Résultat |
|---|---|
| `ollama list` | `qwen3-vl:8b` (6,2 Go) présent |
| `curl …/api/chat` « Dis bonjour en une phrase. » | répond « Bonjour ! » |
| `ollama ps` pendant l'appel | **100% GPU**, contexte 32 768, 10 Go de VRAM utilisés (modèle + contexte) |
| Espace sur `/data` | 53 Go libres après le téléchargement |

**Une découverte qui change le choix du modèle** (traitée à l'étape 2) : `qwen3-vl:8b` est la variante **« thinking »**. Elle écrit une longue réflexion cachée avant chaque réponse, et `think: false` ne l'arrête pas :

| « Dis bonjour en une phrase. » | Jetons produits | Durée |
|---|---|---|
| réflexion activée | 1 292 | 29 s |
| `think: false` (ignoré) | 1 832 | 36 s |

## 6. Ménage facultatif (à faire plus tard, à la main)

- `sudo rm -rf /usr/share/ollama/.ollama/models` : l'ancienne copie (6 Go sur `/`), devenue inutile.
- `ollama rm llama3` : 4,7 Go.
- Pour l'affinage (partie C) : `sudo mkdir -p /data/juve && sudo chown juve:juve /data/juve`, puis `echo 'export HF_HOME=/data/juve/huggingface' >> ~/.bashrc`.
