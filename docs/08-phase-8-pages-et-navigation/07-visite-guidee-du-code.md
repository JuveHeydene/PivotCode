# 07 — Visite guidée du code (phase 8)

## 1. Noyau

| Fichier | Changement |
|---|---|
| `src/domaine/composant.ts` | Type `reference` (`cible`) ; `motif`, `unique` sur le texte ; `enfantsPermis`, `parentsPermis` ; **`enfantPermis`**, **`racinePermise`** ; catégorie `application` ; vérification des noms cités |
| `src/domaine/composants-base.ts` | **Application**, **Page** ; `versPage` (Bouton, Lien) |
| `src/domaine/document-initial.ts` | `COMPOSANT_RACINE = 'Application'`, `COMPOSANT_PAGE` ; document initial : application + page « Accueil » |
| `src/domaine/validation.ts` | R3 bis, R6 bis, **R9**, **R10** |
| `src/domaine/erreur.ts` | `ENFANT_NON_PERMIS`, `RACINE_NON_PERMISE`, `REFERENCE_INVALIDE`, `VALEUR_EN_DOUBLE` |
| `src/domaine/commandes.ts` | Imbrication dans `ajouter-noeud` et `deplacer-noeud` ; **`verifierReferencesEtUnicite`** ; vidage des références dans `supprimer-noeud` |
| `src/domaine/pages.ts` | **Nouveau** : `pagesDuDocument`, `pageDuNoeud` |

**Le vidage des références, dans `supprimerNoeud`** :

```ts
for (const [cle, n] of Object.entries(noeuds)) {                 // les nœuds qui RESTENT
  for (const [nom, valeur] of Object.entries(n.proprietes)) {
    if (typeof valeur !== 'string' || !aSupprimer.has(valeur)) continue;     // vise-t-il un nœud supprimé ?
    if (catalogue.trouverPropriete(n.composant, nom)?.type !== 'reference') continue; // est-ce une référence ?
    noeuds[cle] = { ...n, proprietes: { ...noeuds[cle]!.proprietes, [nom]: '' } }; // ON DELETE SET NULL
    evenements.push({ type: 'propriete-modifiee', id: cle, nom });
  }
}
```

## 2. Rendu et générateurs

| Fichier | Changement |
|---|---|
| `rendu-web/src/element-web.ts` | Champ `navigation` |
| `rendu-web/src/regles.ts` | `ContexteRendu` ; `Lecteur.cheminVise` ; règles **Application**, **Page** ; Bouton et Lien : navigation ; placement libre partagé (`placementLibre`) |
| `rendu-web/src/arbre-web.ts` | **`arbreWebPage`** ; `contexteDu(document)` |
| `rendu-web/src/document-site.ts` | **Nouveau** : le site de trois pages |
| `generateur-react/src/generer.ts` | `genererAppPages` : `cheminActuel`, `App` (état, `hashchange`, `naviguer`, `switch`), une fonction `PageN` par page |
| `generateur-react/src/jsx.ts` | `onClick={() => naviguer('…')}` pour un élément avec `navigation` (sauf un lien) |
| `generateur-vue/src/generer.ts` | `genererAppPages` : `<script setup>` et chaîne `v-if` |
| `generateur-vue/src/template.ts` | `@click="naviguer('…')"` ; directives en plus sur l'élément racine d'une page |
| `schema-json/src/generer-schema.ts` | `pattern` ; type référence ; `enfantsParticuliers`, `Racine`, `Noeud_dans_<Parent>` restreint aux enfants permis |

## 3. Éditeur

| Fichier | Changement |
|---|---|
| `src/composants/BarrePages.tsx` | **Nouveau** : onglets des pages, « + Page » |
| `src/Editeur.tsx` | `pageChoisie`, **`pageCourante`**, `choisirPage`, `ajouterPage`, `naviguer`, `cibles` ; « Charger le site » ; `cibleAjout` avec le composant et la page courante |
| `src/composants/Canevas.tsx` | `pageId` (affiche une page) ; `onNaviguer` en aperçu |
| `src/composants/Palette.tsx` | Sans les composants à parent imposé |
| `src/composants/PanneauProprietes.tsx` | Champ **référence** (liste des pages) ; `supprimable` ; **`ChampTexte`** à brouillon |
| `src/outils-editeur.ts` | `cibleAjout(…, { composant, racine })` avec `enfantPermis` ; `documentVide(index, id, idPage)` ; `nouvellePage` |
| `src/glisser-deposer/regles-depot.ts` | `depotPermis` applique `enfantPermis` |
| `src/editeur.css` | Barre des pages ; barre d'outils plus compacte |
| `recette/recette.mjs`, `recette/export.mjs` | P8-1 à P8-4 ; `pageDe` ; parcours de navigation et « précédent » |

## 4. Un clic de navigation, du modèle au navigateur

**Modèle** : le bouton `a-bouton` porte `versPage: 'p-services'` (une **référence**, vérifiée par R9).

1. **Rendu** : `arbreWebPage(site, catalogue, 'p-accueil')` construit le contexte (`cheminDePage`). La règle du Bouton appelle `l.cheminVise('versPage')`, soit `'/services'`, et produit `{ balise: 'button', texte: 'Découvrir nos services', navigation: '/services', … }`.
2. **Dans l'éditeur, en aperçu** : le clic appelle `onNaviguer('/services')` ; `Editeur.naviguer` trouve la page de ce chemin et l'affiche. En **édition**, le même clic sélectionne le bouton.
3. **React généré** : `<button type="button" onClick={() => naviguer('/services')} …>`, et `naviguer` écrit `window.location.hash = '/services'`. L'événement `hashchange` met à jour `chemin`, et le `switch` affiche `<Page2 />`.
4. **Vue généré** : `<button … @click="naviguer('/services')">`, et `chemin.value` passe à `'/services'`, ce qui affiche la `<div v-if="chemin === '/services'">`.
5. **« Précédent »** : le navigateur revient à `#/`, `hashchange` remet le chemin à `'/'`, et la page d'accueil s'affiche, sans aucun code de plus.
