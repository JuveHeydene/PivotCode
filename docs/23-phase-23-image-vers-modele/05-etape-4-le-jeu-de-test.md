# Phase 23, étape 4 : le jeu de test

> **Date :** 04/12/2026 · **Statut : terminée ✅**

L'objectif : des images **neuves**, avec leur bonne réponse connue, pour mesurer à l'étape 5 ce que vaut le pipeline sur autre chose que les six images qui ont servi à le régler (étape 2). Une note obtenue sur les images du réglage mesurerait la mémoire du réglage, pas la qualité (D23-2a).

---

## 1. Ce qui a été implémenté

```
apps/service-ia/
├── eval/vision/jeu-de-test.ts     ← NOUVEAU : 12 interfaces écrites à la main, avec leur difficulté
├── eval/vision/images-test/       ← NOUVEAU : leurs rendus PNG (l'entrée du modèle)
├── eval/vision/mise-au-point.ts   ← exporte ses aides n() et page() (les mêmes règles d'écriture)
├── eval/vision/regler.ts          ← --jeu test : le même outil mesure le jeu de test (étape 5)
└── test/jeu-de-test.test.ts       ← NOUVEAU : 3 tests (valide, neuf, couvrant)
```

### 1.1 La méthode : des couples (image, document vrai) sans annotation

C'est la méthode B1 du guide, déjà utilisée pour le réglage. Chaque cas est un **document pivot écrit à la main**. Il est **rendu** en image avec les règles du canevas et des générateurs (`rendu.ts` : `rendu-web` en HTML statique, capture Playwright rognée au contenu), et l'image part au modèle. Le document écrit à la main est donc la réponse attendue, **exacte** : personne n'a à annoter quoi que ce soit, et le jeu se régénère à l'identique.

La limite, dite franchement : ces images sont des **rendus de notre propre moteur**. Elles sont nettes et sans bruit, et chaque élément y existe dans le catalogue. Une vraie capture d'un autre site (polices, ombres, éléments sans équivalent) sera plus difficile. Le jeu mesure donc la capacité à **relire** une interface faite de nos composants, pas la reproduction de n'importe quel site.

### 1.2 Les douze cas

| Cas | Ce qu'il montre | Difficulté | Ce qu'il met à l'épreuve |
|---|---|---|---|
| inscription | un formulaire : 2 champs, une liste, une zone de texte, une case cochée, 2 boutons à droite | moyen | la longueur (14 éléments) ; ZoneTexte |
| statistiques | 4 indicateurs dans une Grille de 4 cartes | moyen | une grille de **4** colonnes ; petits textes gris |
| article | 2 badges (dont un en **contour**), titre, signature, photo, paragraphe, lien | moyen | Image ; Badge contour |
| parametres | 2 **Sections** encadrées (cases, liste, boutons radio en ligne), un bouton | moyen | Section (jamais vue au réglage) |
| panier | un Tableau **sans rayures**, un total aligné à droite, un bouton pleine largeur | simple | Tableau ; alignement |
| equipe | une Grille de 2 cartes, chacune avec une **ligne** avatar + (nom, rôle) et un badge | difficile | l'imbrication : grille → carte → ligne → colonne |
| aide | des **Onglets** dont le premier contient questions et réponses séparées | difficile | Onglets (jamais vus au réglage) |
| contact | **deux colonnes** : coordonnées avec **icônes** à gauche, formulaire à droite | difficile | Icone ; deux colonnes côte à côte |
| pied | un pied de page : séparateur, puis copyright à gauche et 3 liens à droite | simple | la justification « espace » |
| evenement | une carte : photo, titre + badge rouge sur une ligne, date, barre de progression, bouton | moyen | une ligne dans une carte ; la barre |
| recherche | un champ sans libellé + bouton sur une ligne, un texte, une liste à puces | simple | un champ **sans** libellé ; Liste à puces |
| messages | 3 conversations : avatar, (nom en gras, message en gris), badge de non-lus | difficile | lignes répétées ; Texte gras ou gris |

Les rendus (planches de contrôle, chacune regardée avant la campagne) :

![jeu de test, cas 1 à 6](../reference/captures/phase23-etape4-jeu-de-test-1.png)

![jeu de test, cas 7 à 12](../reference/captures/phase23-etape4-jeu-de-test-2.png)

## 2. Vérifications faites

`test/jeu-de-test.test.ts` (3 tests) :
- **valide et mesurable** : 12 cas, identifiants uniques, chacun accepté par le noyau, et **parfait face à lui-même** (F1 = 1, textes = 1, 0 inventé, 0 position absolue). Le test a d'abord vérifié que le champ **sans** libellé (`recherche`) et les Titre de niveau 4 sont acceptés ;
- **neuf** : aucun identifiant du réglage, et aucun texte visible de 4 caractères ou plus commun avec le jeu de mise au point **ni avec l'exemple du manuel** ;
- **couvrant** : il contient des composants que le réglage n'a jamais vus, au moins Icone, Image, Onglets et ZoneTexte (avec aussi Section).

Service IA : tous les tests passent (**215** à la fin de la phase) ; `tsc` ne signale rien.

## 3. Les décisions

| N° | Décision | Pourquoi |
|---|---|---|
| D23-4a | Écrire le jeu de test **après** le réglage, et ne plus toucher aux consignes ensuite | Sinon le réglage verrait le test, et la note serait trop belle |
| D23-4b | Couvrir des composants **absents** du réglage | Le manuel décrit tout le catalogue : le test dit si cela suffit sans exemple ni réglage |
| D23-4c | Garder la **même méthode de rendu** que le réglage | Les deux jeux se comparent : un écart vient des interfaces, pas d'un rendu différent |
| D23-4d | Douze cas, pas plus | Un cas coûte 40 à 100 s de GPU bridé, et une campagne en compare plusieurs configurations (environ 15 à 20 min chacune avec la garde thermique) |

## 4. Les blocages rencontrés

### Blocage 1 : un texte commun avec le réglage, « 2 » (**résolu : règle précisée**)

**Symptôme.** Le test « aucun texte du réglage » échoue sur « panier » : `expected [ '2' ] to deeply equal []`.

**Diagnostic.** « 2 » est une quantité du panier. C'est aussi un coefficient du tableau de notes du réglage (et le badge de non-lus de « messages »). Un chiffre seul ne fait pas « reconnaître » une interface, et l'interdire empêcherait d'écrire des nombres.

**Correction.** La règle porte sur les textes d'au moins 4 caractères, et le test le dit en commentaire. Avec elle, aucun texte n'est commun.

## 5. Comment l'utiliser

```bash
cd apps/service-ia
pnpm eval:vision-regler --jeu test --variante v5          # rend les images (une fois), puis mesure
```

## 6. Étape suivante

**Étape 5 : la campagne.** Mesurer sur ce jeu la ligne de base (v1, le manuel de l'étape 1) et la configuration retenue (v5).
