# 06 — Tests et recette de la phase 8

## 1. Vue d'ensemble

| Niveau | Fin de phase 7 | **Fin de phase 8** |
|---|---|---|
| Tests automatisés (`pnpm test`) | 400 | **452** |
| Recette dans Chrome (`pnpm recette`) | 30 / 30 | **34 / 34** |
| Recette d'export et de parité (`pnpm recette:export`) | 23 / 23 | **41 / 41** (démo, vitrine, **site avec navigation**) |

## 2. Les tests ajoutés (+52)

| Paquet | Nombre | Contenu |
|---|---|---|
| `noyau` (`pages.test.ts`, nouveau) | +12 | `enfantPermis`, `racinePermise` ; site valide ; Page comme racine, Page dans un Conteneur, Texte dans l'Application, déplacements interdits ; réordonner les pages ; références (absente, mauvais composant, `''`) ; commandes et références ; **vidage** à la suppression ; chemin en double (validation, modification, ajout) ; ajout au chemin libre ; forme du chemin ; `pagesDuDocument`, `pageDuNoeud` |
| `noyau` (`proprietes.test.ts`) | (0) | Document de départ à deux pages ; intentions « nouvelle page » et « lier » (§3) |
| `rendu-web` | +7 | Application et Page ont une règle (2) ; site valide ; Page en placement libre ; `arbreWebPage` et `navigation` d'un bouton ; lien interne `#/contact` ; pas de navigation sans page visée ; vitrine = 23 composants de la palette |
| `generateur-react` | +4 | Une fonction par page, accueil par défaut ; `hashchange` sans bibliothèque ; `onClick` / `href` ; déterminisme |
| `generateur-vue` | +4 | `<script setup>` ; chaîne `v-if` / `v-else-if` / `v-else` ; `@click` / `href` ; déterminisme |
| `format-imbrique` | +2 | Aller-retour exact du site ; sans identifiants, les références sont refusées |
| `schema-json` | +8 | À plat : site accepté, `pattern`, trois **nouvelles limites** (imbrication, référence, unicité). Imbriqué : site accepté, imbrication **exacte**, `pattern`, deux limites (référence, unicité). Cohérence sur le site |
| `editeur` | +15 | Pas de barre sans pages ; un onglet par page ; onglet = page affichée et sélectionnée ; « + Page » ; palette dans la page courante, sans Application ni Page ; arbre → page ; aperçu : bouton et lien ; édition : sélection ; liste des pages dans le panneau ; suppression (vidage, dernière page) ; chemin en double ; **brouillon** (2) ; règles de dépôt (2) |

## 3. Ce que les tests aléatoires exercent (D67)

Noyau, 300 suites (extrait des nouveautés) :

| Intention | Acceptée | Refusée |
|---|---|---|
| Nouvelle page (chemin parmi 5) | **120** | **98** `VALEUR_EN_DOUBLE` |
| Lier un bouton à un nœud au hasard | **41** (+ 7 sans effet) | **202** `REFERENCE_INVALIDE`, 12 sur un nœud sans `versPage` |
| Supprimer | 241 | 1 (racine) ; **22 références vidées** au passage |

Cohérence JSON Schema ↔ noyau sur 1 000 corruptions du **site** (format à plat) : **684** refusés par les deux, **111** acceptés par les deux, **205** refusés par le noyau seul (imbrication, référence, unicité : les limites prévues), **0 contradiction**.

## 4. Recette dans Chrome

| N° | Scénario | Résultat |
|---|---|---|
| P8-1 | « Charger le site » : 3 onglets ; seule la page d'accueil est affichée ; l'onglet Services affiche et sélectionne sa page | ✅ |
| P8-2 | En aperçu : bouton → Services, bouton → Contact, lien → Accueil ; l'adresse de l'éditeur ne change pas | ✅ |
| P8-3 | « + Page » ; un Titre ajouté **dans** la nouvelle page ; un bouton de l'accueil relié à elle par la liste du panneau | ✅ |
| P8-4 | Taper « /equipe » en passant par des valeurs refusées ; « /contact » refusé avec un message ; en quittant, la valeur du modèle revient | ✅ |

Les anciens scénarios ont été adaptés : une page est maintenant entre la racine et les éléments (P8-04). **34 / 34.**

## 5. Recette d'export : la parité avec navigation (D116)

Pour le **site** :
1. Dans l'éditeur, en aperçu : signature de l'**accueil** ; clic sur « Découvrir nos services », signature de **Services** ; clic sur le lien « Contact », signature de **Contact** ; retour à l'accueil.
2. Export React, puis Vue : téléchargement, installation, construction, lancement.
3. Dans chaque application générée : comparaison de l'accueil ; **mêmes clics**, attente de l'adresse (`#/services`, `#/contact`) **et** du rendu (P8-06), comparaison de chaque page ; puis **« précédent »** du navigateur, qui doit ramener à `#/services`.

| Page | Éléments | React | Vue |
|---|---|---|---|
| Accueil | 9 | ✅ | ✅ |
| Services (après un clic sur un bouton) | 13 | ✅ | ✅ |
| Contact (après un clic sur un lien) | 11 | ✅ | ✅ |
| « Précédent » | — | ✅ | ✅ |

Avec la démo et la vitrine (inchangées) : **41 / 41**.

## 6. Captures

| Fichier | Contenu |
|---|---|
| `28-p8-site-edition.png` | Le site dans l'éditeur : onglets des pages, bandeau de navigation, arbre Application → Pages |
| `29-p8-chemin-en-double.png` | Un chemin déjà pris : message `VALEUR_EN_DOUBLE`, le brouillon reste affiché |
| `30-p8-site-canevas.png` | L'accueil du site en aperçu (référence de la parité) |
| `31-p8-site-react.png`, `32-p8-site-vue.png` | Les applications **générées**, après navigation et « précédent » |
