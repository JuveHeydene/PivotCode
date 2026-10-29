# 02 — Journal, tests et code de la phase 9

## 1. Chronologie
1. **Noyau** : `PALETTE_PAR_DEFAUT`, `proprieteDeTheme`, 8 propriétés de thème sur l'Application ; `presentation: 'couleur'`.
2. **Rendu** : `PALETTE` reprend le catalogue ; `ContexteRendu.palette` ; `Lecteur.couleur` remplace la fonction `couleur` aux 11 endroits qui l’utilisaient ; `contexteDu` lit le thème ; le site reçoit un thème (prune, rose pâle).
3. Tests : un test du noyau et les deux schémas publiés à mettre à jour (P9-01, P9-02) ; 9 tests ajoutés.
4. **Éditeur** : sélecteur de couleur ; bouton « 🎨 Thème » ; 2 tests d'interface.
5. **Recettes** : P9-1 ; un sélecteur ambigu dans la recette (P9-03). Chrome 35/35 ; export 41/41 (le site exporté **avec son thème**, parité sur chaque page).

## 2. Problèmes
- **P9-01** — Le test du document initial attendait une Application avec le seul `nom` : elle a maintenant aussi les 8 couleurs par défaut. Mis à jour (valeurs calculées à partir de `PALETTE_PAR_DEFAUT`).
- **P9-02** — Les deux schémas publiés n'étaient plus à jour (8 propriétés de plus, avec leur `pattern`) : régénérés par `ECRIRE_SCHEMA=1`. C'est le rôle du test « fichier publié à jour ».
- **P9-03** — Recette : `page.locator('h1')` trouvait **deux** titres, celui de l'éditeur et le titre « Bienvenue » du site (un `h1` du canevas). Les 5 appels visent maintenant `.barre h1`. C'est le même genre de confusion entre l'éditeur et le canevas que P5-05, cette fois dans la recette.

## 3. Tests ajoutés (+9)

| Paquet | Tests |
|---|---|
| `noyau` | Forme `#rrggbb` (accepte `#AbCdEf`, refuse « rouge » et `#fff`) ; propriétés de thème présentées comme couleurs |
| `rendu-web` | `PALETTE` = `PALETTE_PAR_DEFAUT` ; le site a son thème (fond, bouton) ; un document sans Application garde la palette par défaut |
| `generateur-react`, `generateur-vue` | Les couleurs du thème sont écrites dans le code |
| `editeur` | « 🎨 Thème » : l'application sélectionnée, 8 sélecteurs, la page reste affichée ; changer la couleur primaire recolore le bouton |

Recette Chrome **P9-1** : couleur primaire changée par le sélecteur ; le bouton **et** le bandeau changent ; Ctrl+Z rend le thème précédent.

## 4. Fichiers

| Fichier | Changement |
|---|---|
| `packages/noyau/src/domaine/composants-base.ts` | `PALETTE_PAR_DEFAUT`, `proprieteDeTheme`, thème de l'Application |
| `packages/noyau/src/domaine/composant.ts` | `presentation?: 'couleur'` |
| `packages/rendu-web/src/palette.ts` | `PALETTE` = `PALETTE_PAR_DEFAUT` |
| `packages/rendu-web/src/regles.ts` | `ContexteRendu.palette`, `Lecteur.couleur` |
| `packages/rendu-web/src/arbre-web.ts` | `contexteDu` : thème de l'Application |
| `packages/rendu-web/src/document-site.ts` | Thème du site |
| `apps/editeur/src/composants/PanneauProprietes.tsx` | Sélecteur de couleur |
| `apps/editeur/src/composants/BarrePages.tsx`, `Editeur.tsx` | Bouton « 🎨 Thème » |
| `apps/editeur/src/editeur.css` | Styles du bouton et du sélecteur |
| `apps/editeur/recette/recette.mjs` | P9-1 ; `.barre h1` |
