# Phase 23 — Image → modèle pivot (OG5)

| | |
|---|---|
| **Période** | 31 octobre 2026 (guide) ; 4 décembre 2026 (réalisation, étapes 0 à 5) |
| **Origine** | Objectif OG5 : une capture d'écran, une maquette ou un croquis devient un **document pivot valide**, modifiable à la souris et exportable. Comme en phase 22, avec un modèle **local et gratuit** (Ollama). |
| **Révise** | Le guide d'origine ([README.md](README.md)), écrit pour l'API Claude : `qwen3-vl:8b-instruct` en local ; 18 images au lieu de 100 (D23-0c) ; pas de score visuel (D23-5b) ; pas de raffinement visuel (D23-5f) ni d'affinage (D23-0d) |
| **Décisions** | Numérotées par étape : D23-0a à D23-5f (dans chaque document d'étape) |
| **Suite** | Dernière phase prévue du projet |

## 1. Ce que l'on peut faire maintenant

Dans l'éditeur, section **« Assistant (IA locale) »**, le bouton **« Depuis une image… »** reçoit une capture (PNG, JPEG, WebP, GIF, AVIF), avec une précision facultative (« c'est une page de connexion »). En une à deux minutes environ, sur le GPU bridé de la machine :
- l'image est réduite dans le navigateur (1 024 px au plus) et envoyée au service ;
- le modèle écrit le document **dans une forme imposée** (un schéma JSON donné à Ollama) ;
- des réparations sûres sont appliquées, puis le **noyau** valide le document ; en cas d'erreur, le modèle corrige, en 3 tours au plus ;
- l'éditeur revalide, puis **ajoute** la page reproduite à l'application (sans rien écraser), en **une** commande : un Ctrl+Z la retire.

La page reçue se modifie à la souris comme les autres, et s'exporte en React ou en Vue avec les générateurs existants. Rien ne quitte la machine, et le journal ne garde jamais l'image (seulement son type, sa taille et son poids).

## 2. Les étapes

| Étape | Document | En bref |
|---|---|---|
| 0 | [01-etape-0-essai-de-vision.md](01-etape-0-essai-de-vision.md) | le modèle local lit-il une interface ? coût d'une image ; plan de la phase |
| 1 | [02-etape-1-la-route-vision.md](02-etape-1-la-route-vision.md) | `POST /vision` : image vérifiée dans ses octets, manuel vision, même boucle que l'agent |
| 2 | [03-etape-2-la-fidelite.md](03-etape-2-la-fidelite.md) | jeu de mise au point (6 images), mesures, variantes v1 à v5, forme imposée (schéma) |
| 3 | [04-etape-3-le-bouton-de-l-editeur.md](04-etape-3-le-bouton-de-l-editeur.md) | « Depuis une image… », la page ajoutée sans rien écraser, essai réel dans Chrome |
| 4 | [05-etape-4-le-jeu-de-test.md](05-etape-4-le-jeu-de-test.md) | 12 images neuves, écrites après le réglage, avec leur réponse exacte |
| 5 | [06-etape-5-la-campagne.md](06-etape-5-la-campagne.md) | structure (Zhang-Shasha), SSIM écarté (preuve), campagne v5 / v3 / v1, deux réparations |
| 6 | (facultative) | **non faite**, justifiée dans [06-etape-5-la-campagne.md](06-etape-5-la-campagne.md), §3 |

## 3. Objectifs et bilan

Les critères de clôture du guide (§4) :

| N° | Objectif | Résultat |
|---|---|---|
| O1 | Une capture déposée donne un document valide, modifiable et exportable | ✅ Essai réel (`recette:vision`) : vraie image, vrai navigateur, vrai modèle ; la page est ajoutée, affichée, et un Ctrl+Z la retire. L'export passe par les générateurs existants, sans changement |
| O2 | Validation par le noyau et correction automatique | ✅ Jeu de test, v5 : **11 / 12** valides au 1er tour, **12 / 12** avec la réparation `logique` (rejeu des réponses gardées) |
| O3 | Mesures sur environ 100 images (synthétiques, réelles, croquis) | ⚠️ **Partiel** : 18 images synthétiques (6 de réglage, 12 de test), 4 mesures + validité + durée. Ni captures de vrais sites ni croquis (§5) |
| O4 | (facultatif) Raffinement visuel mesuré | ❌ Non fait, par décision (D23-5f) : pas de mesure visuelle fiable pour le juger, coût doublé |
| O5 | (facultatif) Modèle ouvert affiné | ❌ Non fait (D23-0d) : GPU bridé, machine qui surchauffe ; le guide dit de s'arrêter à B si les résultats sont bons |
| O6 | Aucune régression | ✅ **883 tests** dans le dépôt, `typecheck` sans erreur |

Les chiffres du jeu de test (v5, la configuration par défaut, documents valides) : composants F1 **86 %**, textes retrouvés **87 %** (dont 79 sur 81 à l'identique), textes inventés 4 %, positions absolues **0 %**, structure **76 %**, durée médiane **70 s**.

## 4. À retenir en 4 phrases

1. Pour un petit modèle local, **imposer la forme** de la sortie compte plus que bien écrire les consignes : sur des images neuves, le même manuel passe de 67 % de documents valides (v3) à 92 % (v5), en 1,6 fois moins de temps GPU.
2. Une forme imposée ne rend pas le modèle plus intelligent : là où il allait casser la forme, il **ferme** le document au lieu de le casser. Le défaut qui reste est l'**omission** (2 cas sur 12), pas l'invention.
3. Une mesure se **vérifie** avant de servir : le SSIM classait une autre interface au-dessus d'une bonne reproduction, il a été écarté, preuve à l'appui.
4. Régler sur un jeu et mesurer sur un autre change la conclusion : v3 semblait presque aussi bonne que v5 au réglage, mais pas sur le jeu de test.

## 5. Limites connues

- **Des rendus de notre propre moteur seulement.** Les 18 images sont nettes et faites de nos composants. Une capture d'un autre site (autres polices, ombres, éléments sans équivalent) sera plus difficile, et ce n'est **pas mesuré**.
- **18 images, une exécution chacune**, au lieu des 40 prévues à l'étape 0 et des 100 du guide. Une campagne de 36 essais prend 80 min de GPU bridé (environ 7,6 jetons/s), avec une pause pour la température. Les écarts de quelques points entre variantes ne sont pas significatifs ; les échecs, eux, sont expliqués cas par cas à partir des réponses brutes.
- **Le contenu perdu** (« inscription », « aide ») : le résumé du modèle annonce des éléments que le document ne contient pas. Non corrigé.
- **Les icônes** ne sont pas reconnues (« contact » : 0 sur 3, toutes variantes).
- Le GPU reste bridé à 35 W, et les réglages d'alimentation n'ont pas été touchés sans l'accord de l'auteur (phase 22).

## 6. Perspectives

- **Contrôler le résumé face au document** : si le résumé cite des éléments absents du document, demander un tour de plus en les nommant. Aucun jeton d'image de plus, et c'est le défaut mesuré.
- Un jeu « **captures réelles** » et un jeu « **croquis** », jugés sur la validité et à l'œil, faute de document vrai.
- Une mesure visuelle **apprise** (LPIPS), qui tolère les petits décalages, à vérifier sur les mêmes 10 paires de référence avant de s'en servir.
- L'affinage d'un modèle ouvert (partie C du guide), sur une machine qui ne surchauffe pas : les couples (image, document) se fabriquent sans annotation (méthode des étapes 2 et 4).

## 7. Tests et fichiers

- `apps/service-ia` : **215 tests** ; l'éditeur : **197 tests** ; tout le dépôt : **883 tests**, sans erreur de `typecheck`. `oxlint` ne signale qu'un ancien avertissement de l'éditeur (`PanneauAssistant.tsx`, phase 22).
- Service : `src/vision.ts` (manuel vision, `SCHEMA_VISION`, `executerVision`), `src/image.ts`, `src/mesures-vision.ts`, `src/reparer.ts` (`regroupement`, `escalier`, `logique`), `src/json-reponse.ts`.
- Évaluation : `eval/vision/` (`mise-au-point.ts`, `jeu-de-test.ts`, `variantes.ts`, `regler.ts`, `renoter.ts`, `rendu.ts`) et `eval/resultats-vision/` (toutes les réponses brutes, les rendus, les deux notes).
- Éditeur : `src/outils-vision.ts`, `src/adaptateurs/preparer-image-vision.ts`, `src/composants/PanneauVision.tsx`.
- Recette réelle : `pnpm --filter @plateforme/editeur recette:vision`. Captures : [phase23-etape3-depuis-une-image.png](../reference/captures/phase23-etape3-depuis-une-image.png), [phase23-etape5-contenu-perdu.png](../reference/captures/phase23-etape5-contenu-perdu.png), [phase23-etape5-structure.png](../reference/captures/phase23-etape5-structure.png).
