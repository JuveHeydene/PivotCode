# Phase 11 — Le code généré : un fichier par page

| | |
|---|---|
| **Période** | 30 octobre 2026 |
| **Origine** | Retour de l'auteur : « il est préférable d'adopter une bonne architecture React dès le départ ; la notion de page, c'est plusieurs fichiers `.tsx`, une page par fichier, et non le tout dans un seul fichier ; sinon la navigation se passe comment ? » |
| **Révise** | Phase 8 (D110 : toutes les pages dans `App`) |
| **Première décision** | D127 |

## 1. La réponse à « la navigation se passe comment ? »

```
application-generee-react/
├── index.html, package.json, vite.config.js, README.md
└── src/
    ├── main.jsx              ← démarre React
    ├── index.css             ← feuille commune
    ├── App.jsx               ← la TABLE DES ROUTES : « / » → Accueil, « /services » → Services…
    ├── navigation.js         ← naviguer('/contact') et useChemin() : la page suit l'adresse (#/contact)
    └── pages/
        ├── Accueil.jsx       ← une page = un composant = un fichier
        ├── Services.jsx
        └── Contact.jsx
```

1. **L'adresse** du navigateur dit quelle page afficher : `…/#/services`.
2. `navigation.js` lit cette adresse et prévient React quand elle change (`hashchange`, donc aussi avec le bouton « précédent »).
3. `App.jsx` cherche le chemin dans sa **table des routes** et affiche le composant de la page ; un chemin inconnu affiche l'accueil.
4. Un bouton « Aller à la page Services » appelle `naviguer('/services')`, qui change l'adresse : on revient à l'étape 1. Un lien, lui, a simplement `href="#/services"`.

Le projet Vue a la même organisation : `src/pages/Accueil.vue`…, `src/navigation.js` (un état partagé `chemin`), et `App.vue` avec sa table des routes et `<component :is="Page" />`.

## 2. Objectifs et bilan

| N° | Objectif | Atteint ? | Preuve |
|---|---|---|---|
| O1 | Un **fichier par page**, nommé d'après son titre | ✅ | `src/pages/Accueil.jsx`, `Services.jsx`, `Contact.jsx` (et `.vue`) ; noms sûrs (D128) |
| O2 | `App` = **table des routes** seulement | ✅ | Test : aucune page dans `App` |
| O3 | Navigation dans un **module** dédié, importé par les pages qui en ont besoin | ✅ | `navigation.js` ; seule une page avec un bouton de navigation l'importe |
| O4 | Les projets s'installent, se construisent, **naviguent**, et restent identiques au canevas | ✅ | Recette d'export : 11 fichiers, construction, parité sur les 3 pages après des clics, « précédent » |
| O5 | Un document d'une seule page : code **inchangé** | ✅ | Pas de dossier `pages/` ; anciens tests d'égalité exacte |

**Chiffres** : **473 tests** ; recette d'export **41/41** ; 3 décisions (D127 à D129).

**Pourquoi des fichiers `.jsx` et non `.tsx`** : les projets générés sont en JavaScript depuis la phase 2 (D50), pour rester simples à ouvrir et modifier. Passer à TypeScript est une **option** possible du générateur (types des props, `tsconfig`) ; l'architecture (un fichier par page, table des routes, module de navigation) est la même.

## 3. Décisions

### D127 — Un fichier par page ; App = table des routes ; un module de navigation (révise D110)
- **Décision** : `src/pages/<Nom>.jsx|vue` par page ; `src/navigation.js` (`naviguer`, `useChemin` en React, `chemin` en Vue) ; `App` n'importe que les pages et la navigation, et choisit la page selon le chemin.
- **Alternative** : tout dans `App` (phase 8) : un fichier qui grossit avec chaque page, des pages qui ne peuvent pas être lues ni modifiées séparément.
- **Arguments** : c'est l'organisation habituelle d'un projet React ou Vue ; un développeur retrouve chaque page à sa place ; la navigation est à un seul endroit.

### D128 — Le nom d'une page vient de son titre
- **Décision** : `nomsDeComposantsPages` (rendu-web, partagé) : sans accents, PascalCase (« Nos services » → `NosServices`), jamais vide ni commençant par un chiffre (`Page2024`), jamais `App`, sans doublon (`Accueil2`).
- **Arguments** : un nom de fichier lisible ; le même nom en React et en Vue.

### D129 — Toujours sans bibliothèque de routage (précise D110)
- **Décision** : le module `navigation.js` remplace un routeur (React Router, Vue Router).
- **Arguments** : 20 lignes, aucune dépendance, fonctionne sur tout hébergement statique, et la structure est **la même** que celle d'un projet avec routeur (une table des routes, des pages séparées). Remplacer `navigation.js` par React Router serait une option du générateur, sans toucher aux pages.

## 4. Tests et fichiers
- `rendu-web` : noms de pages (accents, chiffres, vide, « App », doublons).
- `generateur-react`, `generateur-vue` : un fichier par page ; table des routes ; `navigation.js` ; import de `naviguer` seulement si besoin ; thème ; déterminisme ; pas de `pages/` pour un document d'une page.
- Recette d'export : chaque projet a **11 fichiers**, s'installe, se construit, navigue (bouton, lien, « précédent ») avec la parité sur chaque page.
- Fichiers modifiés : `packages/rendu-web/src/{css,arbre-web,index}.ts` (`nomsDeComposantsPages`, `utiliseNavigation`) ; `packages/generateur-react/src/generer.ts` et `packages/generateur-vue/src/generer.ts` (`genererFichiersPages`, `genererAppPages`, modules de navigation).

## 5. Évolutions ultérieures

> Cette section liste ce qui, réalisé dans cette phase, a été **révisé dans une phase suivante**. Le contenu de la phase n'est pas réécrit : on ajoute seulement un lien vers la phase où la révision est documentée.

| Élément de la phase 11 | Révisé en | Lien |
|---|---|---|
| *(aucune révision pour l'instant)* | | |
