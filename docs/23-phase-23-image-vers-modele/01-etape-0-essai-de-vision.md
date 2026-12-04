# Phase 23, étape 0 : premier essai de vision, et le plan de la phase

> **Date :** 04/12/2026 · **Statut : terminée ✅**

L'objectif : savoir **avant de coder** si le modèle local voit assez bien une interface pour la reproduire, et ce que coûte une image. Le guide ([README.md](README.md)) a été écrit pour Claude. La version gratuite ([01-version-100-pourcent-gratuite.md](../22-phase-22-agent-ia/01-version-100-pourcent-gratuite.md), §4.4) dit comment passer une image à Ollama, mais rien n'avait encore été mesuré.

---

## 1. L'essai

- **Machine :** la même qu'en phase 22. Ollama 0.40.19, `qwen3-vl:8b-instruct` (le modèle de la phase 22, qui lit aussi les images), `num_ctx` 32 768.
- **Image :** la capture de la vitrine générée en React, [24-p5-vitrine-react.png](../reference/captures/24-p5-vitrine-react.png), 1440 × 1812 px, réduite à **814 × 1024** (`convert -resize 1024x1024`, bord le plus long ≤ 1024 px, comme le conseille la version gratuite).
- **Appel :** `POST http://127.0.0.1:11434/api/chat`, l'image en base64 dans `messages[0].images`, `think: false`, température 0,1. Pas de manuel, seulement la demande : « Liste, de haut en bas, chaque élément visible de cette interface : son type (…) et son texte exact. Une ligne par élément. »

## 2. Ce que le modèle a vu

Sa réponse compte 52 lignes. Comparée à l'image :

| Aspect | Résultat |
|---|---|
| **Textes** | presque tous **exacts**, accents compris (« Écrire le métamodèle », « Développeuse », « J'accepte les conditions », « awa@example.com »). Une faute : « Régles » pour « Réglages ». Un oubli : « ADRIEL S. » à côté de l'avatar |
| **Tableau** | les en-têtes et les 9 cellules sont lus, dans l'ordre |
| **Formulaire** | les libellés (Nom *, Courriel, Message, Pays) et les valeurs sont lus ; les champs sont reconnus comme « champ de saisie » |
| **Composants** | approximatifs : les badges « Nouveau » et « Bêta », les boutons radio et la case à cocher deviennent des « Bouton » ; la barre de progression n'est pas citée |
| **Formes** | toutes reconnues (cercle, triangle, trapèze, cœur, étoile, bulle « Bonjour ! »), avec leur couleur |
| **Ordre** | « Annuler » et « Envoyer » sont remontés juste après le titre, alors qu'ils sont sous le formulaire |

Le modèle **lit** donc très bien, et **classe** moins bien. Le manuel (catalogue des 31 composants) et les exemples devront lui apprendre les noms : Badge, BoutonRadio, CaseACocher, BarreProgression.

## 3. Ce que coûte une image

| Mesure (Ollama) | Valeur |
|---|---|
| Jetons d'entrée (image + demande) | **1 105**, donc environ 1 000 pour l'image : elle tient largement dans le contexte de 32 768 avec le manuel (≈ 6 000) |
| Lecture de l'entrée | 33 s |
| Jetons de sortie | 452 |
| Écriture | 59 s, soit **7,6 jetons/s** |
| Durée totale | 1 min 37 s |
| GPU | 53 °C avant, 66 °C après, 720 MHz pendant l'appel |

Le GPU est **toujours bridé** : 7,6 jetons/s, comme dans la série définitive de la phase 22, contre 62 à l'étape 2 de la phase 22 (voir [l'étape 5 de la phase 22, blocage 2](../22-phase-22-agent-ia/07-etape-5-le-flux-agent.md)). Une liste de 452 jetons prend une minute. Un document imbriqué complet pour cette page ferait 3 000 à 5 000 jetons, soit **7 à 11 minutes** par image.

## 4. Conséquences sur le plan

| N° | Décision | Pourquoi |
|---|---|---|
| D23-0a | Même modèle qu'en phase 22 (`qwen3-vl:8b-instruct`) | Il lit l'image (mesuré ici), il est déjà chargé et réglé, et le mémoire compare ainsi les deux tâches avec le même modèle |
| D23-0b | Image réduite à **1024 px** au plus (bord le plus long) avant l'envoi | Environ 1 000 jetons par image et des textes encore lisibles (mesuré). Plus grand, l'image coûterait plus sans gain visible pour un modèle de 8B |
| D23-0c | Le jeu d'évaluation comptera des **interfaces de taille moyenne** (une section, un formulaire, une carte…), et **environ 40 images** au lieu des 100 du guide | Au débit mesuré (7,6 jetons/s), une page entière coûte 7 à 11 min. 100 pages prendraient environ 15 h de GPU sur une machine qui a déjà surchauffé. Le nombre sera revu si le GPU retrouve sa vitesse |
| D23-0d | **Partie C (affinage QLoRA) : pas avant que A et B soient faites et mesurées**, et seulement avec l'accord de l'auteur | Le guide le dit. En plus, une nuit d'entraînement sur un portable qui s'éteint en surchauffe demande une décision de l'auteur, pas la mienne |

## 5. Le plan de la phase

| Étape | Contenu | Guide |
|---|---|---|
| 1 | `POST /vision` dans le service : l'image est vérifiée (type, taille, dimensions), puis le pipeline de la phase 22 est réutilisé (réparations, noyau, 3 tours de correction) | A1 |
| 2 | Les consignes vision dans le manuel, mesurées sur quelques images | A3 |
| 3 | Le bouton « Depuis une image… » dans l'éditeur | A2 |
| 4 | Le jeu de test **sans annotation** : des documents rendus en vrai par Playwright, donc des couples (image, document vrai) | B1 |
| 5 | Les métriques (validité, composants, textes, structure, visuel) et la campagne | B2, B3 |
| 6 | (facultatif) Le raffinement visuel : l'original et la reproduction montrés au modèle | A4 |
