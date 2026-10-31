# Phase 23 — Guide pratique : d'une image d'interface au modèle pivot

> ⚠️ **31/10/2026 : l'auteur choisit le 100 % gratuit, avec des modèles locaux (Ollama).** Lire d'abord [la version gratuite](../22-phase-22-agent-ia/01-version-100-pourcent-gratuite.md) : modèle `qwen3-vl:8b`, appel en TypeScript, et affinage QLoRA sur le GPU de 16 Go (la partie C devient le levier principal).

> **But** : l'utilisateur dépose une capture d'écran, une maquette Figma exportée ou une photo d'un croquis. L'IA l'examine et produit un **document pivot valide** qui reproduit l'interface, modifiable ensuite à la souris et exportable en React ou en Vue.
>
> **Prérequis** : la phase 22 (le service `apps/service-ia`, la clé, le manuel compact, la boucle de validation). Cette phase **réutilise** tout cela : elle ajoute une route, une image en entrée et une évaluation visuelle.

---

## 0. Les réponses courtes

| Question | Réponse |
|---|---|
| Quel modèle ? | Un **modèle de vision-langage** (VLM) : il lit une image et écrit du texte. **`claude-opus-5-5`** (le meilleur en vision et pour respecter un format long) ; **`claude-sonnet-5-5`** pour développer à moindre coût. Aucun autre service n'est nécessaire : la même API et le même SDK que la phase 22. |
| Faut-il un modèle « entraîné sur nos règles » ? | **Pas au départ.** Nos règles sont dans le **manuel** (prompt) et sont vérifiées par le **noyau**. La boucle « proposer → valider → corriger » fait respecter les règles sans entraînement. |
| Faut-il entraîner un jour ? | **Seulement si** tu veux un modèle **ouvert**, local et gratuit à l'usage, ou si ton mémoire veut comparer « prompt seul » et « modèle affiné ». C'est la **partie C**, facultative, environ 1 à 2 semaines et un GPU loué. On ne peut pas affiner Claude soi-même : l'affinage concerne un modèle ouvert (Qwen2.5-VL, par exemple). |
| LangChain ou CrewAI ? | **Non**, pour les mêmes raisons qu'en phase 22. Le pipeline est fixe (image → document → validation → correction) : c'est un **workflow**, pas une équipe d'agents. |
| Python ? | Pas pour le service (TypeScript, comme en phase 22). **Oui** pour la partie C (entraînement) : tout l'écosystème d'affinage est en Python. |

---

## 1. Le principe (le schéma du chapitre)

```
 image (png/jpg ≤ 5 Mo)
   │
   ▼
 [1] Prétraitement : redimensionner (bord le plus long ≤ 1568 px), mesurer largeur × hauteur
   │
   ▼
 [2] VLM + MANUEL (catalogue + règles + exemples) ──▶ document imbriqué (outil proposer_document)
   │                                                     │
   │                          ┌──── INVALIDE (erreurs R1…R11) ◀─┤ depuisImbrique
   │                          └──── le modèle corrige (≤ 3)     │
   ▼                                                            ▼ VALIDE
 [3] (facultatif) Raffinement VISUEL : rendre le document → capture → montrer au modèle
     « original | ta reproduction », et lui demander de corriger les écarts (1 ou 2 tours)
   │
   ▼
 éditeur : remplacer-document (un seul Annuler)
```

**Décisions à documenter** (elles continueront la numérotation après la phase 22) :
- **Sortie = format imbriqué complet**, comme en phase 22 (même validation, même Annuler).
- **Mise en page** : demander d'abord une structure en **flux** (Colonne, Ligne, Grille, Section), qui reste propre quand on la modifie et s'adapte à la taille de l'écran. Demander une `ZoneLibre` avec x / y seulement si l'image est une affiche ou une composition libre. C'est le choix le plus important de la phase : un modèle qui place tout en coordonnées absolues « ressemble » à l'image, mais donne un document inutilisable.
- **Textes** : recopiés tels quels depuis l'image. Les images contenues dans la capture (photos, logos) sont remplacées par `IMAGE_PAR_DEFAUT` et un `alt` descriptif. On ne découpe pas l'image en v1.
- **Couleurs** : les plus proches de la palette du thème (`PALETTE_PAR_DEFAUT`, `COULEURS`) ; une couleur libre seulement si elle est dominante (fond, bouton principal).
- **Pas de logique devinée** : la v1 reproduit l'**apparence**. L'utilisateur ajoute ensuite la logique, éventuellement avec l'agent de la phase 22. On peut chaîner les deux plus tard.

---

## PARTIE A — La version qui marche (environ 4 jours)

### A1. La route `/vision` (½ journée)

Entrée : `multipart/form-data` (champ `image`), ou du JSON `{ image: "<base64>", typeMime }`. Côté serveur :

```ts
const r = await client.beta.messages.toolRunner({
  model: 'claude-opus-5-5',
  max_tokens: 32000,
  system: [{ type: 'text', text: MANUEL + CONSIGNES_VISION, cache_control: { type: 'ephemeral' } }],
  tools: [proposerDocument],            // le MÊME outil qu'en phase 22 (il valide)
  messages: [{
    role: 'user',
    content: [
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: base64 } },
      { type: 'text', text: `Reproduis cette interface. Taille de l'image : ${l}×${h} px.` },
    ],
  }],
});
```

- Formats acceptés : png, jpeg, webp, gif. Refuse le reste, ainsi que les fichiers de plus de 5 Mo.
- Redimensionne avec `sharp` (`pnpm add sharp`) : une image plus grande n'apporte rien et coûte plus de jetons.
- Pour une sortie longue, passe en **streaming** (`stream: true`), sinon la requête peut expirer.

### A2. Le côté éditeur (½ journée)

Un bouton « Depuis une image… » : choisir ou déposer un fichier, l'afficher en miniature, « Reproduire », attendre, puis `depuisImbrique` et `remplacer-document`. Le glisser-déposer d'images existe déjà (phase 13) : réutilise sa lecture de fichier.

### A3. Les consignes vision (1 journée) : les prompts qu'il te manque

```
=== CONSIGNES POUR REPRODUIRE UNE IMAGE ===
Tu reçois l'image d'une interface (capture, maquette ou croquis). Produis un document
pivot qui la reproduit, en appelant proposer_document.

Méthode (fais-la dans ta tête, n'écris que le résultat) :
1. Découpe l'image en grandes bandes de haut en bas (en-tête, contenu, pied de page),
   puis chaque bande en colonnes. Chaque bande devient une Section ou une Ligne ;
   chaque colonne, une Colonne.
2. Reconnais chaque élément et choisis le composant le plus proche du catalogue :
   texte gros et gras → Titre (niveau 1 à 3 selon la taille) ; rectangle cliquable avec
   un mot → Bouton ; cadre de saisie → ChampTexte ; liste à puces → Liste ; grille de
   cartes → Grille de Carte ; trait horizontal → Separateur ; rond avec des initiales
   ou une photo → Avatar ; pastille colorée → Badge.
3. Recopie les textes EXACTEMENT (accents, majuscules, ponctuation). Texte illisible →
   « … ».
4. Photo ou illustration → Image avec la source par défaut et un « alt » qui la décrit.
5. Couleurs : celle de la palette la plus proche ; une couleur hexadécimale seulement
   pour un fond ou un bouton dominant.
6. Mise en page EN FLUX par défaut (Section, Ligne, Colonne, Grille, espacements).
   ZoneLibre avec positions seulement si les éléments se chevauchent ou sont posés
   librement (affiche, bannière).
7. N'invente rien qui ne soit pas visible : pas de variables, de requêtes ni d'actions.
8. Une seule Page, sauf si l'image montre clairement plusieurs écrans côte à côte
   (une Page par écran).

« resume » : ce que tu as reconnu, et ce que tu n'as pas pu reproduire (par exemple
« le graphique a été remplacé par une image »).
```

Ajoute **2 exemples** (*few-shot*) : une capture d'un site de démonstration et son document. Tu les fabriques en A4 : une image plus son document.

### A4. Le raffinement visuel (1 journée, facultatif mais très bon pour le mémoire)

1. Rends le document proposé en HTML : `rendu-web` sait déjà le faire, et la recette d'export le fait avec `playwright-core`.
2. Fais une capture du rendu, à la même taille que l'original.
3. Renvoie au modèle les **deux images** : « Image 1 : l'original. Image 2 : ta reproduction actuelle. Liste les 5 plus gros écarts (structure, textes, couleurs, espacements) et propose le document corrigé. »
4. Fais un ou deux tours au plus. Mesure si le score visuel (B2) **monte vraiment** : c'est une question de recherche en soi.

---

## PARTIE B — Mesurer (2 à 3 jours) : le cœur scientifique

### B1. Fabriquer le jeu de test SANS rien annoter à la main

L'astuce : tu possèdes déjà le chemin **document → image**. Donc :
1. Prends des documents : les démonstrations existantes, ceux des recettes, et des documents **générés au hasard** mais réalistes. Le générateur aléatoire des tests du format imbriqué (fast-check) est un bon point de départ ; contrains-le à des mises en page plausibles.
2. Rends chaque document avec `playwright-core` et fais sa capture.
3. Tu obtiens des couples **(image, document vrai)** : la réponse attendue est connue exactement.
4. Ajoute **20 vraies captures** de sites réels (le jeu « difficile ») et **10 croquis** à la main, photographiés. Pour ceux-là, il n'y a pas de document vrai : on les juge sur le score visuel et la validité.

Taille : environ 100 couples pour l'évaluation. C'est suffisant et peu coûteux (environ 100 × 0,05 à 0,15 $ avec Opus, soit 5 à 15 $ ; avec Sonnet, la moitié).

### B2. Les métriques

| Métrique | Calcul | Ce qu'elle dit |
|---|---|---|
| **Validité** | % de documents acceptés par `depuisImbrique` (au 1er essai, et après correction) | Le modèle respecte-t-il nos règles ? |
| **Composants** | précision et rappel sur le multiensemble des composants (nombre de Bouton, de Titre…) | A-t-il reconnu les bons éléments ? |
| **Textes** | % des textes vrais retrouvés (distance de Levenshtein normalisée ≥ 0,9) | Lecture des textes (OCR) |
| **Structure** | distance d'édition d'arbres (algorithme de Zhang-Shasha, paquet `zss` en Python) entre l'arbre vrai et l'arbre produit, normalisée | La hiérarchie est-elle juste ? |
| **Visuel** | SSIM, ou mieux une distance perceptuelle (LPIPS), entre la capture originale et la capture du rendu produit | Est-ce que « ça ressemble » ? |
| **Coût, durée** | `usage` × prix ; chronomètre | Est-ce utilisable ? |

Les métriques Structure et Visuel se calculent plus facilement en Python (`zss`, `scikit-image` pour SSIM, `lpips`) : c'est là que Python devient utile. Le script `eval/mesurer.py` lit les fichiers produits par le service, qui reste en TypeScript.

### B3. Les expériences à mener (le tableau du mémoire)

1. Sonnet contre Opus.
2. Avec ou sans exemples (*few-shot*).
3. Avec ou sans raffinement visuel (A4).
4. Captures synthétiques, puis sites réels, puis croquis.

---

## PARTIE C — Entraîner (facultatif ; seulement si A et B sont faites)

### Faut-il le faire ?
Seulement pour l'une de ces raisons : **(a)** un modèle local et gratuit à l'usage (confidentialité, hors ligne), **(b)** une contribution de recherche « affinage contre prompt ». Si les résultats de la partie B sont bons, **arrête-toi à B**. Un mémoire qui compare proprement les prompts vaut mieux qu'un affinage bâclé.

### Ce qu'il faut
| Quoi | Choix pragmatique |
|---|---|
| Modèle ouvert | **Qwen2.5-VL-7B-Instruct** (ou le Qwen-VL le plus récent de taille 7B ou moins), sur Hugging Face |
| Méthode | **QLoRA** : on n'entraîne que de petites matrices ajoutées au modèle, qui lui-même reste quantifié en 4 bits. Cela tient sur un seul GPU. |
| Outils | Python 3.11+, `uv`, **Unsloth** (le plus simple) ou `transformers` + `peft` + `trl` (`SFTTrainer`) |
| Matériel | Un GPU de 24 Go (RTX 4090, L4, A10) loué sur RunPod, Vast.ai ou Colab Pro : environ 0,4 à 1 $ de l'heure ; quelques heures suffisent |
| Données | **2 000 à 5 000 couples** (image, document), produits automatiquement avec la méthode B1 (rien à annoter). Garde 10 % de côté pour l'évaluation, et n'y touche **jamais** pendant l'entraînement. |
| Essai local avant de payer | `ollama pull qwen2.5vl:7b`, puis tester le modèle **non** entraîné avec le même prompt : c'est ta ligne de base « modèle ouvert sans affinage » |

### Les étapes
1. **Ligne de base** : le Qwen non entraîné, plus ton prompt, sur le jeu de test de la partie B.
2. **Données** : un fichier JSONL, une ligne par exemple, au format conversation : `{"messages":[{"role":"user","content":[{"type":"image","image":"img/0001.png"},{"type":"text","text":"Reproduis…"}]},{"role":"assistant","content":"{…document imbriqué…}"}]}`. Mets un manuel **court** dans le prompt : l'entraînement apprend le reste.
3. **Entraînement** : partir d'un notebook Unsloth « Qwen2.5-VL vision fine-tuning » et remplacer le jeu de données. Hyperparamètres de départ : LoRA r = 16, alpha = 16, taux d'apprentissage 2e-4, 1 à 2 époques. Surveille la perte sur les 10 % mis de côté.
4. **Évaluation** : exactement les métriques de B2, sur le même jeu de test.
5. **Servir** le modèle : vLLM (`vllm serve …`, une API compatible OpenAI) ou export GGUF vers Ollama. Le service TypeScript reçoit un second « fournisseur » ; le reste du pipeline, et surtout la **validation**, ne change pas.

### Le résultat attendu, à écrire honnêtement
Le 7B affiné sera probablement **meilleur en validité** (il a appris le format) mais **moins bon sur les vraies captures** que Claude (moins de « culture visuelle »). Montrer cela avec des chiffres est une très bonne conclusion de mémoire.

---

## 2. Ce que tu dois apprendre pour cette phase

| Sujet | Pour | Temps |
|---|---|---|
| Les entrées image de l'API (blocs `image`, base64, limites de taille) | A1 | 1 h |
| Le streaming (`stream: true`, `finalMessage()`) | A1 | 1 h |
| Playwright : ouvrir une page, `page.screenshot()` | A4, B1 | 2 h (déjà utilisé dans tes recettes) |
| SSIM, LPIPS, distance d'édition d'arbres : les **idées**, pas les maths | B2 | ½ j |
| Python de base avec `uv`, numpy, Pillow | B2, C | 1 à 2 j si tu débutes |
| LoRA et QLoRA : l'idée ; le notebook Unsloth | C | 2 j |
| Lecture conseillée : les travaux « screenshot-to-code » (pix2code, Design2Code, WebSight), à citer dans l'état de l'art | mémoire | 1 j |

---

## 3. Pièges connus

- **Coordonnées absolues partout** : le document ressemble à l'image mais est inutilisable. Contre-mesure : la règle 6 des consignes, plus une métrique « % de nœuds dans une ZoneLibre » à suivre.
- **Textes inventés** quand l'image est floue : règle 3 (« … ») ; ne pas accepter une image de moins de 600 px de large.
- **Sortie coupée** sur une page longue : streaming, `max_tokens` élevé, ou découper l'image en bandes et assembler (v2).
- **Données de l'utilisateur** : une capture peut contenir des informations personnelles. Dis-le dans l'interface, et ne conserve pas les images dans le journal sans accord.
- **Surapprentissage (partie C)** : si le modèle affiné est excellent sur les captures synthétiques mais mauvais sur les vraies, il a appris *ton* rendu, pas les interfaces. D'où le jeu « sites réels » de B1, à garder.

---

## 4. Critères pour clore la phase

| N° | Objectif | Preuve |
|---|---|---|
| O1 | Une capture déposée donne un document valide, modifiable et exportable | Capture : image, puis éditeur, puis React |
| O2 | La validation par le noyau et la correction automatique | Taux de validité avant et après correction |
| O3 | Mesures sur environ 100 images (synthétiques, réelles, croquis) | Le tableau de B3 |
| O4 | (facultatif) Le raffinement visuel mesuré | Score visuel avant et après |
| O5 | (facultatif) Un modèle ouvert affiné comparé | Le même tableau, une ligne de plus |
| O6 | Aucune régression | Tests et recettes verts |
